import fs from "node:fs";
import path from "node:path";

const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const rawLine of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const equals = line.indexOf("=");
    if (equals < 1) continue;
    const name = line.slice(0, equals).trim();
    let value = line.slice(equals + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[name]) process.env[name] = value;
  }
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const siteUrl = process.argv[2] || process.env.SITE_URL;
if (!token || !secret || !siteUrl) {
  console.error(".env.local faylida TELEGRAM_BOT_TOKEN va TELEGRAM_WEBHOOK_SECRET bo‘lsin; sayt URLini argument qilib bering.");
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error("TELEGRAM_WEBHOOK_SECRET faqat harf, raqam, _ va - belgilaridan iborat bo‘lishi kerak.");
  process.exit(1);
}

let origin;
try {
  const parsed = new URL(siteUrl);
  if (parsed.protocol !== "https:") throw new Error("HTTPS is required");
  origin = parsed.origin;
} catch (_) {
  console.error("Sayt manzili HTTPS bilan boshlanishi kerak.");
  process.exit(1);
}

const response = await fetch("https://api.telegram.org/bot" + token + "/setWebhook", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    url: origin + "/api/telegram-webhook",
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  }),
});
const result = await response.json();
if (!response.ok || !result.ok) {
  console.error("Webhook sozlanmadi. Tokenni va sayt URLini tekshiring.");
  process.exit(1);
}
console.log("Telegram webhook saytga ulandi.");
