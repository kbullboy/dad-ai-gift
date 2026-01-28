# Dad AI Gift (Secure Gemini Proxy)

## What this is
- Your existing infographic web page (mobile-friendly)
- AI button works
- Gemini API key is **NOT** in the HTML (safe)
- The server calls Gemini and returns the result
- Basic safety guards: secret URL + per-minute + daily limits

## Run locally (Windows)
1) Install Node.js (LTS)
2) Open PowerShell in this folder
3) Set your Gemini key (new key recommended):
   - PowerShell:
     setx GEMINI_API_KEY "PASTE_YOUR_NEW_KEY_HERE"
   Close and reopen PowerShell after setx.

4) Install and run:
   npm install
   npm start

5) Open the URL shown in the console:
   http://localhost:8787/app/<token>/

## Deploy later
Deploy as a Node web service (Render/Fly/Cloud Run).
Set env vars:
- GEMINI_API_KEY
- DAILY_LIMIT=20
- RPM_LIMIT=3
- APP_TOKEN=<your chosen long random string>
