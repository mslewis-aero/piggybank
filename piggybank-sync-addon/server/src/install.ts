import path from "path";
import { Router } from "express";

// The APK lives on GitHub Releases rather than in the add-on: it is large, and
// Chrome warns about APKs that are downloaded over plain HTTP.
const APK_URL =
  process.env.APK_URL ||
  "https://github.com/mslewis-aero/piggybank/releases/latest/download/piggybank.apk";
const PACKAGE = "com.piggybank.app";
const CHECK_TTL_MS = 60_000;

let lastCheck = { at: 0, available: false };

async function isApkAvailable(): Promise<boolean> {
  if (Date.now() - lastCheck.at < CHECK_TTL_MS) return lastCheck.available;
  let available = false;
  try {
    const res = await fetch(APK_URL, {
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
    });
    available = res.ok;
  } catch {
    // No internet access, or GitHub is down: treat as unavailable.
  }
  lastCheck = { at: Date.now(), available };
  return available;
}

function renderPage(userAgent: string, available: boolean): string {
  const isAndroid = /android/i.test(userAgent);
  let action: string;
  if (!isAndroid) {
    action = `<p class="note">Piggy Bank is an Android app. Open this page on your Android phone to install it.</p>`;
  } else if (!available) {
    action = `<p class="note">The installer can't be reached right now. Check the internet connection and reload this page.</p>`;
  } else {
    action = `<a class="btn" href="/download">Install app</a>
    <ol>
      <li>Tap <b>Install app</b>, then open the download when it finishes.</li>
      <li>If Android asks, allow your browser to install apps.</li>
      <li>Tap <b>Install</b>, then open Piggy Bank on your home Wi-Fi. Your family's data loads by itself.</li>
    </ol>`;
  }
  const open = isAndroid
    ? `<a class="open" href="intent://#Intent;scheme=piggybank;package=${PACKAGE};end">Already installed? Open Piggy Bank</a>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Install Piggy Bank</title>
<link rel="icon" href="/icon.png">
<style>
  :root { color-scheme: light dark; --bg: #F8F9FA; --card: #FFFFFF; --text: #2D3436; --muted: #636E72; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #1A1A2E; --card: #16213E; --text: #EAEAEA; --muted: #A0A0B0; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
    background: var(--bg); color: var(--text); font: 16px/1.5 system-ui, sans-serif; }
  main { width: 100%; max-width: 380px; background: var(--card); border-radius: 20px; padding: 32px 24px; text-align: center; }
  img { width: 96px; height: 96px; border-radius: 22px; }
  h1 { margin: 16px 0 4px; font-size: 24px; }
  p { margin: 0 0 24px; color: var(--muted); }
  .note { margin: 0; color: var(--text); }
  .btn { display: block; padding: 14px; border-radius: 12px; background: #4ECDC4; color: #12312F; font-weight: 700; text-decoration: none; }
  ol { margin: 24px 0 0; padding-left: 20px; text-align: left; font-size: 14px; color: var(--muted); }
  li + li { margin-top: 8px; }
  .open { display: inline-block; margin-top: 24px; padding: 8px; color: var(--text); font-size: 14px; }
</style>
</head>
<body>
<main>
  <img src="/icon.png" alt="">
  <h1>Piggy Bank</h1>
  <p>The family piggy bank app</p>
  ${action}
  ${open}
</main>
</body>
</html>`;
}

export const installRouter = Router();

installRouter.get("/", async (req, res) => {
  const available = await isApkAvailable();
  res.set("Cache-Control", "no-store");
  res.type("html").send(renderPage(req.get("user-agent") || "", available));
});

installRouter.get("/download", (_req, res) => {
  res.redirect(302, APK_URL);
});

installRouter.get("/icon.png", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "icon.png"));
});
