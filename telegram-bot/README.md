# Pocket tools: a paid Telegram bot

One bot, six tools: voice note to text and summary (also recordings sent as files: MP3, M4A, OGG/OPUS, WAV, so a WhatsApp voice note shared into Telegram works too; the bot reads the length from the file and charges the same as a voice note of that length), document summary, translation, writing help, quizzes from notes, reminders. English, Arabic, Brazilian Portuguese, Indonesian, Spanish, Turkish and German (picked from each person's Telegram language; /lang shows a button for each language, or type `/lang es` or the name, such as `/lang Español`, `/lang Deutsch` or `/lang عربي`; Portuguese, Indonesian, Spanish, Turkish and German speakers get "To <their language>" and "To English" buttons; Indonesian texts give reset times in UTC and Jakarta time, Spanish ones in UTC and Mexico City time, and Spanish speakers start on Mexico City time unless their Telegram language names another country; German texts give reset times in UTC and German winter and summer time, German speakers start on UTC+1 and `/tz +2` sets summer time, and `/remind` understands `20 Min.`, `in einer halben Stunde`, `täglich`, `morgen`, `um 18:30` and `18 Uhr`; in every language `/remind` also takes "today" (`today 17:00`, `hoy`, `hoje`, `hari ini`, `bugün`, `heute`, `اليوم`) for later the same day, and refuses a time already past instead of moving it to tomorrow). People pay with Telegram Stars inside the chat.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Pele360/opportunity-radar/tree/main/telegram-bot)

## Set it up
1. In Telegram, open [@BotFather](https://t.me/BotFather), send `/newbot`, choose a name and a username ending in `bot`. Copy the token. Telegram search looks at the name and username, so start with what people search for most, for example the name `Voice to Text & Summary | صوت إلى نص` and a username like `VoiceToTextArabicBot` (any free one).
2. Press the button above, sign in to Cloudflare (a free account is enough) and paste the token into `BOT_TOKEN`. Never paste it anywhere else.
3. When it finishes, open the address it shows (`….workers.dev`). The page says "Your bot is live". Open the bot and press Start **at once**: the first person to write to the bot in a private chat becomes the owner (people who only use it in a group never do).

The bot gives itself a profile picture ([`preview/icon.png`](preview/icon.png): a voice note turning into text, cobalt) the first time it connects, so it doesn't look unfinished in search and directories. It never replaces a picture you set yourself in @BotFather (`/setuserpic`); to use your own, set it there at any time.

## Show it in Telegram's Apps tab (optional, 2 min)
The bot has a small Mini App at `https://<your worker>.workers.dev/app`: the six tools, uses left today and one-tap buying with Stars. Telegram shows bots that have a **main Mini App** in the Apps tab of search for people who opened them, and says that successful bots which have a main Mini App and accept Stars "may be featured" ([Telegram](https://core.telegram.org/bots/webapps)).
The bot sets this up by itself in every private chat: a `Tools · الأدوات` button beside the message box opens the page (commands still show when people type `/`). The steps below only add the Apps tab.

1. @BotFather → `/mybots` → your bot → Bot Settings → Configure Mini App → Enable, then send the `/app` address above. (If the words differ, look for "Mini App".)
2. Optional: in the same place, add the seven pictures in [`preview/`](preview/) as media previews (`app-en.png`, `app-ar.png`, `app-pt.png`, `app-id.png`, `app-es.png`, `app-tr.png`, `app-de.png`: English, Arabic, Portuguese, Indonesian, Spanish, Turkish, German).

The page only trusts the data Telegram signs (initData, checked with the bot token on the Worker) and sells the same three invoices as the chat (Pro for 30 days, Pro for a year, extra uses), after showing the terms.

## Prices (change them in `wrangler.jsonc`)
Free: 3 uses a day. Pro: 250 Stars every 30 days, 40 uses a day. Pro for a year: 2,000 Stars in one payment, no renewal (33% less than 12 months; offered only to people without Pro, so nobody pays for a year on top of a running monthly renewal). Extra: 40 uses for 100 Stars.
Recordings are limited to 10 MB (about 10 minutes of MP3); a bigger file gets a short note on sending it as a voice note instead, and nothing is taken. If the speech model gets stuck writing the same words over and over (it can on silence or music), the run of repeats is kept once before the text is sent.
Cloudflare's free plan gives 10,000 AI units a day. The bot keeps 35% of that for people who paid, stops before the end, gives uses back when something fails and tells the owner.

## How it spreads
- **Groups:** add the bot to any group. Anyone there replies `/text` to a voice note and the bot writes it out under it, from that person's own uses. Everyone in the group sees the bot at work, which is how the big voice bots grow. Telegram's default privacy mode stays on, so the bot only gets commands meant for it. Notes meant for one person (out of uses, too long, how to use `/text`, "that didn't work") go as Telegram ephemeral messages that only that person sees, so the group is not filled with the bot's notices; if Telegram refuses that form, the note is a normal reply as before. When someone runs out, the note only links to the bot: prices and payment stay in the private chat.
- **Any chat (guest mode, Telegram May 2026):** anyone replies to a voice note **in any chat, even a private chat with a friend**, with `@yourbot`, and the bot writes it out right there, once, without being a member (a long text gets a summary; add "translate"/"ترجم" to translate it). Uses come from the person who mentioned the bot; out of uses → one "Open the bot" link, never an invoice. Setup switches this on by itself (`setMySettings supports_guest_queries`, Bot API 10.x); if Telegram refuses it, turn on **Guest Mode** in @BotFather's Mini App → your bot → settings. Telegram allows one message per mention, so a very long transcript is cut and points to the bot. Untested on live Telegram before launch: after launch, reply `@yourbot` to a short voice note in a private chat once; if no answer comes, check the Worker log for `guest`. New users who arrive this way show as `guest` in the daily report's Links line.
- Every person has an invite link: both sides get 5 uses, up to 20 friends.
- The owner makes a public channel and adds the bot as admin: it posts one tip a day for 10 days.
- Telegram's affiliate program (bot profile → Edit → Affiliate program): others promote the bot for a share you choose.
- For ads and partners, `https://t.me/<your bot>?start=pro` opens the prices straight away.
- **Tracked links:** give each directory or ad its own link, `https://t.me/<your bot>?start=s_<tag>` (letters, digits or dashes, up to 20), for example `s_tapps`, `s_allbots`, `s_ad1`. New people who come through it get the normal welcome, and your daily report and /stats add a line such as `Links (all time): ad1 3 users, 350 Stars · tapps 12 users, 100 Stars`. Only the first link a person uses counts. Ready texts for directories and ads: `opportunities/work/telegram-pocket-tools/LISTING_KIT.md` in the studio repo.
- When someone runs out of free uses, the same message shows the prices, the terms and the buy buttons, so paying takes one tap.

## Getting paid (checked 27 Dec 2026)
- **What a Star is worth to you:** Telegram's own terms give about USD 0.013 a Star ([content creator terms](https://telegram.org/tos/content-creator-rewards)). Pro at 250 Stars is about USD 3.25 to you; 100 Stars is about USD 1.30; a year at 2,000 Stars is about USD 26, and one such sale alone passes the 1,000 Stars Telegram needs before your first withdrawal. Rivals charge more: Vox2Text Pro is 1,000 Stars for 30 days (vox2text.com), Voicy asks 300 to 1,000 Stars once per chat (voicybot.com). Change prices with PRO_STARS, YEAR_STARS, PACK_STARS in wrangler.jsonc. The bot's daily report shows the total in USD.
- **When:** each payment can be withdrawn 21 days after it arrives, and the first withdrawal needs 1,000 Stars (about USD 13, so about 4 Pro months). The report counts the Stars that are older than 21 days.
- **How:** withdrawals go through Fragment, paid as Toncoin (a cryptocurrency) to a wallet. Fragment asks bot owners for an identity check (Sumsub) before a withdrawal ([report of 4 Nov 2026](https://forklog.com/en/fragment-removes-mandatory-verification-for-purchases/)).
- **Saudi Arabia:** Saudi regulators say no crypto platform is licensed in the kingdom and warn against them ([CMA statement](https://cma.gov.sa/en/MediaCenter/PR/Pages/Virtual_Currencies.aspx)). Check how you would turn Toncoin into riyals before relying on it. This is not legal advice.
- **Telegram's own ads (nothing to set up, checked 29 Dec 2026):** Telegram can show a small sponsored line above the chat in bots, and says channel and bot owners "can now receive 50% of the revenue from ads displayed in their channels and bots" ([ad revenue](https://core.telegram.org/api/revenue), [sponsored messages](https://core.telegram.org/api/sponsored-messages)). Withdrawal goes the same way as Stars; when ads start for a bot is not stated, so count on it only once your bot's profile shows ad revenue.
- **No-crypto option:** Stars can pay for Telegram Ads for the bot at USD 0.02 a Star, more than the USD 0.013 cash value ([same terms](https://telegram.org/tos/content-creator-rewards); [Stars payments](https://core.telegram.org/bots/payments-stars)). Early Stars can buy ads that bring more users.

## Telegram's checklist before taking money ([source](https://core.telegram.org/bots/payments-stars))
- Turn on two-step verification on the Telegram account that owns the bot (Settings → Privacy and Security → Two-Step Verification).
- Buyers agree to the terms before paying: the price message says so and links /terms (built in).
- /paysupport answers payment questions and says that Telegram support can't help with purchases in the bot (built in). You answer by replying to the support note.
- You handle refunds yourself: /refund, as shown in each payment note.

## What it stores
Telegram ID, counts, payments, language, time zone, the tag of the first tracked link a person used, and pending reminders. Never messages, recordings or files.

Tests: `npm i && npm test` (real D1 database, stand-in Telegram and AI). The AI answers themselves are only tested once the bot is live.
The Mini App page in a real browser (needs Playwright with Chromium): `node test/app-browser.mjs` (English, Arabic, Portuguese, Indonesian, Spanish, Turkish and German, 390 and 320 px, buy buttons open the same invoices as the chat). `--preview` redraws the seven pictures in `preview/` after a text change.
