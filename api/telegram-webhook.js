const { requiredEnv, redis, telegram, orderKey } = require("../lib/runtime");

const ORDER_TTL_SECONDS = 60 * 60 * 24 * 7;

function getBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch (_) { return {}; }
  }
  return {};
}

async function loadOrder(id) {
  const value = await redis("GET", orderKey(id));
  return value ? JSON.parse(value) : null;
}

async function saveOrder(order) {
  await redis("SET", orderKey(order.id), JSON.stringify(order), "EX", ORDER_TTL_SECONDS);
}

async function answer(callbackId, text) {
  try { await telegram("answerCallbackQuery", { callback_query_id: callbackId, text: text || "" }); }
  catch (_) {}
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).send("Method not allowed");
  }

  let secret;
  try { secret = requiredEnv("TELEGRAM_WEBHOOK_SECRET"); }
  catch (_) { return res.status(503).send("Webhook is not configured"); }
  if (req.headers["x-telegram-bot-api-secret-token"] !== secret) {
    return res.status(401).send("Unauthorized");
  }

  const update = getBody(req);
  try {
    if (update.message) {
      const message = update.message;
      const chatId = message.chat && message.chat.id;
      const text = String(message.text || "").trim();
      const adminChatId = process.env.ADMIN_CHAT_ID;

      if (text === "/start" || text === "/id") {
        if (message.chat.type !== "private") {
          await telegram("sendMessage", { chat_id: chatId, text: "Botni adminning shaxsiy chatida oching." });
        } else {
          await telegram("sendMessage", {
            chat_id: chatId,
            text: "Admin chat ID: " + chatId + "\nBu raqamni Vercel sozlamalaridagi ADMIN_CHAT_ID qiymatiga kiriting. Keyin botga /start yuboring.",
          });
        }
        return res.status(200).json({ ok: true });
      }

      if (!adminChatId || String(chatId) !== String(adminChatId)) {
        return res.status(200).json({ ok: true });
      }

      const repliedText = message.reply_to_message && String(message.reply_to_message.text || "");
      const match = repliedText.match(/(SK-[A-F0-9]{8})/i);
      if (match && /^\d{1,5}$/.test(text)) {
        const minutes = Number(text);
        if (minutes < 1 || minutes > 10080) {
          await telegram("sendMessage", { chat_id: chatId, text: "1 dan 10080 gacha daqiqada kiriting." });
          return res.status(200).json({ ok: true });
        }
        const id = await redis("GET", "sk:order-number:" + match[1].toUpperCase());
        const order = id ? await loadOrder(id) : null;
        if (!order || order.status !== "accepted") {
          await telegram("sendMessage", { chat_id: chatId, text: "Bu buyurtma topilmadi yoki hali qabul qilinmagan." });
          return res.status(200).json({ ok: true });
        }
        order.etaMinutes = minutes;
        order.readyAt = Date.now() + minutes * 60 * 1000;
        await saveOrder(order);
        await telegram("sendMessage", {
          chat_id: chatId,
          text: "⏱ " + order.number + " — taxminan " + minutes + " daqiqada tayyor bo‘ladi. Saytdagi holat yangilandi.",
        });
        return res.status(200).json({ ok: true });
      }

      if (message.reply_to_message) {
        await telegram("sendMessage", {
          chat_id: chatId,
          text: "Tayyor bo‘lish vaqtini buyurtma xabariga javob qilib, faqat daqiqalar sonida yuboring. Masalan: 45",
        });
      }
      return res.status(200).json({ ok: true });
    }

    if (update.callback_query) {
      const query = update.callback_query;
      const chatId = query.message && query.message.chat && query.message.chat.id;
      if (!process.env.ADMIN_CHAT_ID || String(chatId) !== String(process.env.ADMIN_CHAT_ID)) {
        await answer(query.id, "Admin ruxsati yo‘q");
        return res.status(200).json({ ok: true });
      }

      const parts = String(query.data || "").split(":");
      const action = parts[0];
      const id = parts[1] || "";
      if (!/^[0-9a-f-]{36}$/i.test(id) || (action !== "accept" && action !== "reject")) {
        await answer(query.id, "Buyurtma tugmasi yaroqsiz");
        return res.status(200).json({ ok: true });
      }

      const order = await loadOrder(id);
      if (!order || order.status !== "pending") {
        await answer(query.id, "Bu buyurtma allaqachon ko‘rib chiqilgan");
        return res.status(200).json({ ok: true });
      }

      if (action === "reject") {
        order.status = "rejected";
        order.rejectedAt = Date.now();
        await saveOrder(order);
        await answer(query.id, "Buyurtma rad etildi");
        await telegram("editMessageText", {
          chat_id: chatId,
          message_id: query.message.message_id,
          text: "❌ " + order.number + " — buyurtma rad etildi.",
        });
        return res.status(200).json({ ok: true });
      }

      order.status = "accepted";
      order.acceptedAt = Date.now();
      await saveOrder(order);
      await answer(query.id, "Buyurtma qabul qilindi");
      try {
        await telegram("sendMessage", {
          chat_id: chatId,
          text: "Buyurtma " + order.number + " necha daqiqada tayyor bo‘ladi? Faqat raqam yuboring, masalan 45.",
          reply_markup: { force_reply: true, selective: true },
        });
      } catch (error) {
        order.status = "pending";
        delete order.acceptedAt;
        await saveOrder(order);
        throw error;
      }
      await telegram("editMessageText", {
        chat_id: chatId,
        message_id: query.message.message_id,
        text: "✅ " + order.number + " — qabul qilindi. Tayyor bo‘lish vaqtini kiriting.",
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook failed:", error.message);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
};
