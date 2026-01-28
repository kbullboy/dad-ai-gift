import express from "express";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "1mb" }));

// ===== ENV =====
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY env var.");
  process.exit(1);
}

const APP_TOKEN = process.env.APP_TOKEN || crypto.randomBytes(12).toString("hex");
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 20);
const RPM_LIMIT = Number(process.env.RPM_LIMIT || 3);

// ===== In-memory guards (MVP) =====
const perMinute = new Map(); // key: ip+minute => count
const perDay = new Map(); // key: YYYY-MM-DD => count

function getDayKey() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getMinuteKey(ip) {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${ip}:${yyyy}-${mm}-${dd}:${hh}:${mi}`;
}

function getIP(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length > 0) return xf.split(",")[0].trim();
  return req.socket.remoteAddress || "unknown";
}

// Block indexing
app.get("/robots.txt", (req, res) => {
  res.type("text/plain").send("User-agent: *\nDisallow: /\n");
});
app.use((req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  next();
});

// Serve app only at /app/<token>/
app.use(`/app/${APP_TOKEN}`, express.static(path.join(__dirname, "public")));

// Hide root
app.get("/", (req, res) => res.status(404).type("text/plain").send("Not Found"));

app.post("/api/generate", async (req, res) => {
  try {
    // Only allow calls from the secret app path (simple referrer gate)
    const referer = req.headers.referer || "";
    const allowedPrefix = `${req.protocol}://${req.get("host")}/app/${APP_TOKEN}`;
    if (!referer.startsWith(allowedPrefix)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    // Rate limit per minute
    const ip = getIP(req);
    const mKey = getMinuteKey(ip);
    const mCount = (perMinute.get(mKey) || 0) + 1;
    perMinute.set(mKey, mCount);
    if (mCount > RPM_LIMIT) {
      return res.status(429).json({ error: `Rate limit exceeded (max ${RPM_LIMIT}/min).` });
    }

    // Daily limit
    const dayKey = getDayKey();
    const dCount = (perDay.get(dayKey) || 0) + 1;
    perDay.set(dayKey, dCount);
    if (dCount > DAILY_LIMIT) {
      return res.status(429).json({ error: `Daily limit reached (max ${DAILY_LIMIT}/day).` });
    }

    const { prompt, systemInstruction } = req.body || {};
    if (!prompt || !systemInstruction) {
      return res.status(400).json({ error: "Missing prompt/systemInstruction" });
    }

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(
        GEMINI_API_KEY
      )}`;

    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        system_instruction: { parts: [{ text: systemInstruction }] }
      })
    });

    const data = await r.json();

    if (!r.ok) {
      return res.status(500).json({ error: "Gemini API error", details: data });
    }

    return res.status(200).json(data);
  } catch (e) {
    return res.status(500).json({ error: String(e?.message || e) });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => {
  console.log(`Open this URL: http://localhost:${PORT}/app/${APP_TOKEN}/`);
});
