# Sayyora Kelin — Telegram buyurtmalar

Saytdagi buyurtma Vercel API funksiyasiga yuboriladi. Backend buyurtmani Upstash Redis’da saqlab, Telegram botga yuboradi. Admin botdagi tugma bilan qabul qiladi yoki rad etadi. Qabul qilganda admin buyurtma xabariga javob berib tayyor bo‘lish vaqtini daqiqada yozadi. Saytdagi “Mening buyurtmalarim” bo‘limi holatni va taxminiy vaqtni yangilaydi.

## 1. Telegram bot ochish

1. Telegram’da `@BotFather` ga yozing va `/newbot` buyrug‘ini yuboring.
2. BotFather bergan tokenni saqlang. Uni HTML faylga yoki ommaviy GitHub repozitoriyasiga qo‘ymang.
3. Yangi bot bilan shaxsiy chatni oching. Keyin `/start` yuborasiz.

## 2. Buyurtmalarni saqlash bazasi

Upstash’da Redis bazasi yarating. Bazadan quyidagi ikkita qiymatni oling:

- REST URL — `UPSTASH_REDIS_REST_URL`
- REST token — `UPSTASH_REDIS_REST_TOKEN`

Buyurtma ma’lumotlari 7 kun saqlanadi.

## 3. Vercel sozlamalari

Loyihaning root papkasida `api/`, `lib/` va `scripts/` papkalari bo‘lishi kerak. `index.html` ham shu root papkada tursin.

Vercel Project → Settings → Environment Variables bo‘limiga quyidagilarni kiriting:

- `TELEGRAM_BOT_TOKEN` — BotFather tokeni
- `TELEGRAM_WEBHOOK_SECRET` — uzun, tasodifiy qiymat; faqat harf, raqam, `_` va `-` ishlating
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Qiymatlarni saqlagach loyihani qayta deploy qiling.

## 4. Telegram webhook ulash

Root papkada `.env.local` fayli yarating. `.env.example` ni nusхalab, ichiga `TELEGRAM_BOT_TOKEN` va `TELEGRAM_WEBHOOK_SECRET` qiymatlarini kiriting. `.env.local` GitHub’ga yuklanmaydi.

Terminalda loyiha papkasida quyidagini bajaring, URL o‘rniga o‘z saytingiz manzilini yozing:

`node scripts/set-webhook.mjs https://saytingiz.vercel.app`

Botga Telegram’da `/id` yuboring. Bot qaytargan raqamni Vercel’dagi `ADMIN_CHAT_ID` qiymatiga kiriting va loyihani yana deploy qiling. Admin bot bilan shaxsiy chatdan foydalanadi.

## Ishlash tartibi

1. Mijoz saytdan buyurtma yuboradi.
2. Buyurtma va mijozning aloqa ma’lumotlari admin botiga keladi.
3. Admin `Qabul qilish` yoki `Rad etish` tugmasini bosadi.
4. Qabul qilganda bot tayyor bo‘lish vaqtini daqiqalarda so‘raydi. Admin buyurtma xabariga javob qilib, masalan `45` deb yuboradi.
5. Sayt buyurtma holatini yangilab, “taxminan 45 daqiqada” deb ko‘rsatadi.

Maxfiy kalitlar faqat Vercel Environment Variables va mahalliy `.env.local` faylida saqlanadi. Ularni HTML/JS ichiga yozmang va chatga yubormang.
