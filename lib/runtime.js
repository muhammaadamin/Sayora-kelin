function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error("Missing required environment variable: " + name);
  return value;
}

async function redis(command, ...args) {
  const url = requiredEnv("UPSTASH_REDIS_REST_URL").replace(/\/$/, "");
  const token = requiredEnv("UPSTASH_REDIS_REST_TOKEN");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([command, ...args]),
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error("Redis request failed");
  return result.result;
}

async function telegram(method, payload) {
  const token = requiredEnv("TELEGRAM_BOT_TOKEN");
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error("Telegram API request failed");
  return result.result;
}

function orderKey(id) {
  return "sk:order:" + id;
}

function publicOrder(order) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    total: order.total,
    etaMinutes: order.etaMinutes || null,
    readyAt: order.readyAt || null,
    createdAt: order.createdAt,
  };
}

module.exports = { requiredEnv, redis, telegram, orderKey, publicOrder };
