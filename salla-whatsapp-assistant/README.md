An Arabic-first WhatsApp AI sales and support assistant for Salla stores: shoppers message the store's WhatsApp number and get instant answers about products, prices, stock, their orders, shipping and returns, with handover to a person.

# Salla WhatsApp Assistant (مساعد واتساب لمتاجر سلة)

Status: **working prototype**. All flows run end to end in tests against mocked Salla, WhatsApp and Claude APIs. It has not yet been run against the live APIs (that needs the accounts listed in [Steps only the owner can do](#steps-only-the-owner-can-do)).

## What a store owner gets

- **Instant replies, 24/7, in Arabic** (and English when the customer writes in English): "كم سعر عطر العود؟ متوفر؟" gets the real price, stock and product link from the store's Salla catalog in seconds.
- **"Where is my order?" answered automatically**: status, total and tracking number, read live from Salla. Order details are shared only with the phone number that placed the order.
- **Shipping, returns and payment questions** answered in the store's own policy wording.
- **Handover to a person** whenever the customer types "موظف" / "agent", is upset, or asks for a refund, cancellation or complaint. The bot then stays silent in that chat and can notify the store's helpdesk.
- **No setup work for the store** beyond installing the app from the Salla App Store and linking a WhatsApp number.

Why it matters: Salla hosts a large share of Saudi online stores, Saudi shoppers live on WhatsApp, and most store owners answer the same questions by hand, late at night, or not at all.

## Suggested pricing

| Plan | Price (suggestion) | Includes |
|---|---|---|
| Free trial | 14 days free | Full features, one WhatsApp number |
| Basic | **SAR 149 / month** | Up to ~1,000 customer conversations a month, Arabic + English, order tracking, handover |
| Pro | **SAR 299 / month** | Up to ~4,000 conversations, helpdesk webhook, custom policies and store tone |

Comparable Saudi WhatsApp tools charge from about SAR 149 up to about SAR 1,178 a month, so this sits at the low end with an AI advantage. Billing would run through the Salla App Store's own subscription system (`app.subscription.*` events), which the owner sets up in the Salla Partners portal.

Rough running cost per conversation (owner's side): Claude Sonnet 5.5 is $2 per million input tokens and $10 per million output tokens; a typical question with one catalog lookup uses two model calls of a few thousand tokens each, so on the order of 1 to 3 US cents. On the WhatsApp side, this app only sends free-form replies inside the 24-hour customer service window and never sends template (business-initiated) messages, which are the ones Meta charges for per its rate card; confirm the current WhatsApp pricing for Saudi numbers on Meta's pricing page, and Anthropic's prices, before setting final plan prices.

## Rules built in

| Rule | How the code follows it |
|---|---|
| **WhatsApp Business terms (from 15 Jan 2026) bar general-purpose AI assistants**; AI that serves the business's own customers is allowed. | The system prompt (`app/brain.py`) allows only this store's products, the customer's own orders and the store's policies. For anything else the model must call `decline_off_topic`, and the code sends a fixed, reviewed refusal text (`app/texts.py`). A `refusal` stop reason also gets the fixed text. Facts come only from tools backed by the store's Salla data. |
| **Tell customers they're talking to an automated assistant; offer a person.** | The first reply of every conversation starts with the notice "أنا مساعد آلي (ذكاء اصطناعي)… للتحدث مع موظف اكتب: موظف". Handover keywords are checked before any AI call; the model can also hand over. After handover the bot stays silent in that chat for `HANDOVER_TTL_HOURS`. |
| **Marketing/template messages only to opted-in customers; reply only inside the 24-hour window.** | The app only replies to an inbound message, and only if that message is less than 24 hours old (`within_service_window`). There is no code that sends templates or starts a conversation. Duplicate deliveries are answered once. |
| **Saudi PDPL: minimum data, no long-term chat storage, documented handling.** | See [Data handling](#data-handling-pdpl). |
| **Prompt injection.** | The prompt treats customer text as data. Tools are read-only; the assistant cannot change, cancel or refund orders. |

## Data handling (PDPL)

| Data | Where | How long |
|---|---|---|
| Chat messages (customer text, AI replies) | Process RAM only | Forgotten after `MEMORY_TTL_MINUTES` (default 30) of silence, at handover, or on restart. Never written to disk. Max `MEMORY_MAX_TURNS` turns kept. |
| Message text in logs | Not logged | Off by default (`LOG_MESSAGE_TEXT=false`). Phone numbers are logged only as a short hash. |
| Store tokens (Salla access/refresh), store name, policies, linked WhatsApp number id | SQLite file (`DATABASE_PATH`) | Until the store uninstalls: the `app.uninstalled` event deletes the store's row. |
| Salla access scopes | Requested: `offline_access products.read orders.read` | Read-only, minimum needed. |
| Order details | Fetched live from Salla per question | Not stored. Shared only when the order's mobile number matches the WhatsApp sender. |
| Data sent to Anthropic (Claude) | The current conversation and tool results | Processed to produce the reply; see Anthropic's commercial terms and data retention settings for the account. |
| Handover notice | Optional `HANDOVER_WEBHOOK_URL` | Sends merchant id, customer WhatsApp number, profile name and reason, so staff can reply. |

Notes for the owner: tokens in SQLite are not encrypted at rest in this prototype (use an encrypted disk or a managed database for production). Claude and the suggested hosting run outside Saudi Arabia, which is a cross-border transfer under PDPL: have this reviewed, and add a privacy notice to the store's listing and to the first-message text if counsel advises.

## Architecture

```
Shopper (WhatsApp) ──► Meta WhatsApp Cloud API ──► POST /whatsapp/webhook  (X-Hub-Signature-256 checked)
                                                        │  200 returned at once, work runs in a thread
                                                        ▼
                                   store lookup by phone_number_id (SQLite)
                                   24h window check · dedupe · handover check
                                                        │
                                                        ▼
                              Assistant (app/brain.py) ── Claude Messages API (claude-sonnet-5-5)
                                   tools: search_products ─┐     adaptive thinking, effort low,
                                          get_order_status ─┼──► Salla Merchant API (read-only)
                                          get_store_policies│     server-side refusal fallback
                                          decline_off_topic │
                                          handover_to_human ┘
                                                        │
                                                        ▼
                                   POST graph.facebook.com/<ver>/<phone_number_id>/messages

Salla ──► POST /salla/webhook (X-Salla-Signature checked): app.store.authorize (Easy Mode tokens), app.uninstalled
Merchant ──► GET /salla/install ──► Salla consent ──► GET /salla/oauth/callback (Custom Mode, optional)
```

Files:

- `app/server.py`: Flask routes and the message pipeline
- `app/brain.py`: system prompt, tools, Claude tool-use loop, scope guard
- `app/salla.py`: OAuth (Easy + Custom Mode), token refresh, products and orders
- `app/whatsapp.py`: Cloud API payload parsing and sending
- `app/security.py`: HMAC signature checks
- `app/storage.py`: SQLite store records (swap for Postgres by reimplementing `StoreRepo`)
- `app/memory.py`: RAM-only conversation memory with expiry, handover flags, dedupe
- `app/texts.py`: fixed Arabic/English texts and handover keywords
- `app/admin.py`: operator CLI (link a WhatsApp number to a store, set store name and policies)

## Run locally

Requires Python 3.10+.

```bash
cd salla-whatsapp-assistant
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest -q                 # 33 tests, no network, no keys
cp .env.example .env                # fill in your own values; never commit .env
set -a; . ./.env; set +a
gunicorn -w 1 --threads 8 -b 127.0.0.1:8000 "app.server:create_app()"
```

To receive real webhooks on your machine you need a public HTTPS URL (a tunnel such as `cloudflared` or `ngrok`) pointed at port 8000.

After a store installs the app (Easy Mode stores its token automatically), link its WhatsApp number and set its policies:

```bash
python -m app.admin link --merchant <salla_store_id> --phone-number-id <meta_phone_number_id>
python -m app.admin profile --merchant <salla_store_id> --name "متجر الورد" --policies policies.json
```

## Deploy (Render, Docker)

`render.yaml` and `Dockerfile` are included. In Render: New > Blueprint, pick this repository, then enter the secret values in the dashboard (they are marked `sync: false`, never stored in the repo). The blueprint uses a paid instance with a 1 GB persistent disk for the SQLite file; on a free instance without a disk, installed stores would be lost on every restart. The same Dockerfile runs on Fly.io or any container host.

Run exactly one process (`-w 1`): chat memory and handover flags live in that process's RAM. To scale out, move `ConversationMemory` to Redis and `StoreRepo` to Postgres.

Then set these URLs in the two portals:

- Meta app > WhatsApp > Configuration: callback `https://<host>/whatsapp/webhook`, verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`.
- Salla Partners > your app: webhook URL `https://<host>/salla/webhook` with the Signature security strategy; Easy Mode authorization (or Custom Mode with callback `https://<host>/salla/oauth/callback`); scopes: products read, orders read, offline access.

## API details: confirmed vs TODO

Confirmed from the docs listed below:

- Salla OAuth URLs (`accounts.salla.sa/oauth2/auth`, `/oauth2/token`, `/oauth2/user/info`), code exchange parameters, `offline_access` for refresh tokens, 14-day access tokens, single-use refresh tokens (refreshes are serialized with a lock).
- Salla Easy Mode `app.store.authorize` payload (`merchant`, `data.access_token`, `refresh_token`, `expires`, `scope`, `token_type`) and `app.uninstalled`.
- Salla webhook `X-Salla-Signature` = HMAC-SHA256 of the body with the webhook secret, `X-Salla-Security-Strategy`; 30-second timeout and retries.
- Salla Merchant API base `https://api.salla.dev/admin/v2`, Bearer auth; `GET /products?keyword=` (name or SKU, scope `products.read`) with `price.amount/currency`, `sale_price`, `quantity`, `status`, `is_available`, `urls.customer`; `GET /orders?reference_id=` and `?keyword=` (scope `orders.read`) with `reference_id`, `status.name/slug`, `total.amount/currency`, `date.date`, `customer.mobile/mobile_code`; `GET /orders/{order_id}`.
- WhatsApp verification handshake (`hub.mode`, `hub.verify_token`, `hub.challenge`), `X-Hub-Signature-256: sha256=<HMAC-SHA256(raw body, app secret)>`, inbound text payload shape, `POST /<version>/<phone_number_id>/messages` text body.

Still TODO (isolated behind marked functions in `app/salla.py`):

- `_merchant_id_from_user_info`: the user-info response shape is not rendered in the docs; the code assumes `data.merchant.id`. Only used in Custom Mode.
- `orders_for_customer`: the docs say `keyword` matches `customer.mobile` but not the number format; the code sends the local number and re-checks the match.
- `shipment_tracking`: tracking fields are documented only in the deprecated full order response (unsupported from 1 Sept 2026); the code reads them when present and otherwise omits tracking. A supported shipments endpoint needs confirming.
- Salla's `expires` is described both as a timestamp and as seconds; `_normalize_expiry` accepts both.
- The Claude request uses the `server-side-fallback-2026-07-01` and `thinking-binding-controls-2026-08-01` betas; checked against the installed SDK with a mock transport, not yet against the live API.
- Multi-tenant WhatsApp: the prototype uses one platform token for all linked numbers. For many stores, add Meta's Embedded Signup so each store connects its own WhatsApp Business account.

### Docs relied on

- Salla Authorization: https://docs.salla.dev/authorization.md
- Salla Webhooks (security strategies, signature): https://docs.salla.dev/webhooks.md
- Salla App Events (`app.store.authorize`, `app.uninstalled`): https://docs.salla.dev/partner-apis/app-events.md
- Salla List Products: https://docs.salla.dev/product/list-product.md
- Salla List Orders: https://docs.salla.dev/orders/list.md
- Salla Order Details: https://docs.salla.dev/orders/details.md
- Salla docs index: https://docs.salla.dev/llms.txt
- WhatsApp webhook endpoint (verification, signature): https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint
- WhatsApp text message webhook reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/text
- WhatsApp Cloud API messages reference (send): https://developers.facebook.com/docs/whatsapp/cloud-api/reference/messages
- WhatsApp general-purpose chatbot policy change (news coverage): https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/

## Steps only the owner can do

None of these were done by this prototype. Each involves an account, terms or money that only the owner can decide on.

| # | Step | Costs money? |
|---|---|---|
| 1 | Open a **Salla Partners** account, create the app, choose Easy Mode, set scopes (products read, orders read, offline access), webhook URL and secret, and accept Salla's partner terms. | Free to register (check Salla's current partner terms and revenue share). |
| 2 | Create a **Meta Business** account and a **Meta developer app** with WhatsApp; add and verify a phone number (one not already used in the WhatsApp app); complete business verification; accept the WhatsApp Business terms and policies. Create a system-user token. | Account free. Template messages are charged per Meta's rate card; this app sends none. Each store also needs its own number. |
| 3 | Create an **Anthropic Console** account, add billing, accept the commercial terms, and create an API key. | **Yes**: pay per use (see cost estimate above). |
| 4 | Open a **hosting** account (Render, Fly.io or similar), deploy, and add the secrets in its dashboard. | **Yes**: a paid instance plus a small persistent disk (a few US dollars a month; check current prices). |
| 5 | A **domain** (optional) for a branded webhook/install URL. | **Yes**, small yearly fee if used. |
| 6 | **Set prices** and the free trial in the Salla Partners portal. | No (Salla may take a share of revenue). |
| 7 | **List the app in the Salla App Store**: Arabic/English description, screenshots, privacy policy, support contact; submit for Salla's review. | No listing fee known; check Salla's current terms. |
| 8 | Write a **privacy policy** and have the **PDPL** points above (cross-border transfer to Claude and hosting, retention) reviewed. | Possibly, if a lawyer is used. |
| 9 | Test with one friendly store first (Salla offers demo/development stores), then link real stores with `python -m app.admin link`. | No. |
