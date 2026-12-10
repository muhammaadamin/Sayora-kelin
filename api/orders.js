const { randomUUID } = require("node:crypto");
const { requiredEnv, redis, telegram, orderKey, publicOrder } = require("../lib/runtime");

const ORDER_TTL_SECONDS = 60 * 60 * 24 * 7;

function clean(value, maxLength) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLength);
}

function getBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch (_) { return {}; }
  }
  return {};
}

function getQueryId(req) {
  if (req.query && req.query.id) return String(req.query.id);
  const url = new URL(req.url, "https://local.invalid");
  return url.searchParams.get("id") || "";
}

function orderText(order) {
  const customer = order.customer;
  const lines = order.items.map(function (item) {
    return "• " + item.name + " × " + item.quantity + " = " + item.unitPrice * item.quantity + " so‘m";
  });
  return [
    "🎂 SAYYORA KELIN — YANGI BUYURTMA",
    "Raqam: " + order.number,
    "",
    ...lines,
    "",
    "Jami: " + order.total.toLocaleString("ru-RU") + " so‘m",
    "Ism: " + customer.name,
    "Telefon: " + customer.phone,
    "Turi: " + (customer.deliveryType === "P" ? "Olib ketish" : "Yetkazib berish"),
    customer.address ? "Manzil: " + customer.address : "",
    customer.date ? "Sana va vaqt: " + customer.date + " " + customer.time : "",
    customer.inscription ? "Tortdagi yozuv: " + customer.inscription : "",
    customer.gift ? "Sovg‘a qadoqlash: ha" : "",
    "To‘lov: " + customer.payment,
  ].filter(Boolean).join("\n");
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    const id = getQueryId(req);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Invalid order id" });
    try {
      const stored = await redis("GET", orderKey(id));
      if (!stored) return res.status(404).json({ error: "Order not found" });
      return res.status(200).json({ order: publicOrder(JSON.parse(stored)) });
    } catch (_) {
      return res.status(500).json({ error: "Could not read order status" });
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = getBody(req);
  const inputCustomer = body.customer && typeof body.customer === "object" ? body.customer : {};
  const name = clean(inputCustomer.name, 80);
  const phone = clean(inputCustomer.phone, 40);
  const phoneDigits = phone.replace(/\D/g, "");
  const address = clean(inputCustomer.address, 300);
  const deliveryType = inputCustomer.deliveryType === "P" ? "P" : "D";
  const date = clean(inputCustomer.date, 20);
  const time = clean(inputCustomer.time, 10);
  const inscription = clean(inputCustomer.inscription, 100);
  const gift = inputCustomer.gift === true;
  const payment = clean(inputCustomer.payment || "Naqd", 40);

  if (!name || phoneDigits.length < 7 || phoneDigits.length > 15 || (deliveryType === "D" && !address)) {
    return res.status(400).json({ error: "Please enter a name, valid phone, and delivery address" });
  }
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
    return res.status(400).json({ error: "Invalid order items" });
  }

  const items = [];
  let subtotal = 0;
  for (const item of body.items) {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    const itemName = clean(item.name, 60);
    if (!itemName || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || !Number.isInteger(unitPrice) || unitPrice < 0 || unitPrice > 50000000) {
      return res.status(400).json({ error: "Invalid item details" });
    }
    items.push({ name: itemName, quantity, unitPrice });
    subtotal += quantity * unitPrice;
  }

  const discount = String(body.promoCode || "").trim().toUpperCase() === "KELIN10" ? 0.1 : 0;
  const total = Math.round(subtotal * (1 - discount)) + (gift ? 15000 : 0);
  if (!Number.isSafeInteger(total) || total < 1) return res.status(400).json({ error: "Invalid order total" });

  let adminChatId;
  try { adminChatId = requiredEnv("ADMIN_CHAT_ID"); }
  catch (_) { return res.status(503).json({ error: "Admin bot is not configured" }); }

  const id = randomUUID();
  const order = {
    id,
    number: "SK-" + id.slice(0, 8).toUpperCase(),
    status: "pending",
    etaMinutes: null,
    readyAt: null,
    createdAt: Date.now(),
    total,
    items,
    customer: { name, phone, address, deliveryType, date, time, inscription, gift, payment },
  };

  try {
    await redis("SET", orderKey(id), JSON.stringify(order), "EX", ORDER_TTL_SECONDS);
    await redis("SET", "sk:order-number:" + order.number, id, "EX", ORDER_TTL_SECONDS);
    await telegram("sendMessage", {
      chat_id: adminChatId,
      text: orderText(order),
      reply_markup: {
        inline_keyboard: [[
          { text: "✅ Qabul qilish", callback_data: "accept:" + id },
          { text: "❌ Rad etish", callback_data: "reject:" + id },
        ]],
      },
    });
    return res.status(201).json({ order: publicOrder(order) });
  } catch (error) {
    try {
      await redis("DEL", orderKey(id), "sk:order-number:" + order.number);
    } catch (_) {}
    console.error("Order notification failed:", error.message);
    return res.status(502).json({ error: "Could not send the order to Telegram" });
  }
};
