# Pocket tools: a paid Telegram bot

One bot, six tools: voice note to text and summary, document summary, translation, writing help, quizzes from notes, reminders. English and Arabic. People pay with Telegram Stars inside the chat.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Pele360/opportunity-radar/tree/main/telegram-bot)

## Set it up
1. In Telegram, open [@BotFather](https://t.me/BotFather), send `/newbot`, choose a name and a username ending in `bot`. Copy the token.
2. Press the button above, sign in to Cloudflare (a free account is enough) and paste the token into `BOT_TOKEN`. Never paste it anywhere else.
3. When it finishes, open the address it shows (`….workers.dev`). The page says "Your bot is live". Open the bot and press Start **at once**: the first person to press Start becomes the owner.

## Prices (change them in `wrangler.jsonc`)
Free: 3 uses a day. Pro: 250 Stars every 30 days, 40 uses a day. Extra: 40 uses for 100 Stars.
Cloudflare's free plan gives 10,000 AI units a day. The bot keeps 35% of that for people who paid, stops before the end, gives uses back when something fails and tells the owner.

## How it spreads
- Every person has an invite link: both sides get 5 uses, up to 20 friends.
- The owner makes a public channel and adds the bot as admin: it posts one tip a day for 10 days.
- Telegram's affiliate program (bot profile → Edit → Affiliate program): others promote the bot for a share you choose.

## Getting paid
Stars can be withdrawn through Fragment as Toncoin after 21 days, from 1,000 Stars. Check that Fragment works in your country.

## What it stores
Telegram ID, counts, payments, language, time zone and pending reminders. Never messages, recordings or files.

Tests: `npm i && npm test` (real D1 database, stand-in Telegram and AI). The AI answers themselves are only tested once the bot is live.
