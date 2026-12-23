# CRYPTALIS per-user Telegram notifications

The Worker stores each Mini App user's Telegram chat ID and selected language separately. It validates Telegram Mini App `initData` with the bot token before accepting a registration. The monitor sends structured alerts to the Worker, which translates and delivers them to each registered user.

## Deploy the Worker

1. In Cloudflare, open **Workers & Pages → Create → Create Worker** and name it `cryptalis-notifications`.
2. Replace the starter code with the complete contents of `worker/index.js`, then deploy.
3. In **Storage & Databases → Workers KV**, create a namespace named `CRYPTALIS_SUBSCRIBERS`.
4. Open the Worker **Settings → Bindings**, add a KV namespace binding:
   - Variable name: `SUBSCRIBERS`
   - KV namespace: `CRYPTALIS_SUBSCRIBERS`
5. Under **Settings → Variables and Secrets**, add these secrets:
   - `TELEGRAM_BOT_TOKEN`: the token for `@CryptalisAI_bot`.
   - `MONITOR_SECRET`: a new long random secret. Generate one with `openssl rand -hex 32` or use a password manager.
6. Copy the deployed Worker URL. It will look like `https://cryptalis-notifications.<your-account>.workers.dev`.

## Connect the Mini App

In `index.html`, set the content of this meta tag to the deployed Worker URL (without a trailing slash):

```html
<meta name="cryptalis-notification-api" content="https://cryptalis-notifications.YOUR-ACCOUNT.workers.dev">
```

Commit and deploy this change to GitHub Pages. When a user opens the Mini App inside Telegram, the app sends Telegram's signed `initData` and the selected language to `/register`. A language change updates that user's record automatically.

The Worker only accepts registrations with valid Telegram-signed data. The user must first open `@CryptalisAI_bot` and press **Start**, otherwise Telegram may reject outgoing messages.

## Connect GitHub Actions

In **GitHub → Settings → Secrets and variables → Actions**, add:

- `NOTIFICATION_API_URL`: the deployed Worker URL, without a trailing slash.
- `MONITOR_SECRET`: exactly the same secret configured in the Worker.

The previous `TELEGRAM_CHAT_ID` secret is no longer used. The bot token belongs in the Cloudflare Worker secret, not in the repository.

## Test

After the Mini App has been deployed with the Worker URL and at least one user has opened the bot and Mini App:

1. Open **GitHub → Actions → CRYPTALIS 24/7 Token Monitor**.
2. Select **Run workflow**.
3. Enable **Send a one-time Telegram delivery test**.
4. Run the workflow.

The test is delivered separately to each registered subscriber in that subscriber's selected language. A run with zero registered recipients fails instead of reporting a successful delivery.

## API and privacy notes

- `POST /register`: validates Telegram `initData` and stores only the Telegram user/chat ID, language, and update timestamp in the Worker KV namespace.
- `POST /notify`: requires the shared monitor secret and sends the structured alert to registered subscribers.
- `POST /test`: requires the shared monitor secret and sends a localized delivery test.
- Supported languages: `en`, `ru`, `es`, `de`, `fr`, `pt`, `tr`, `zh`, `ar`, `hi`.
- Do not publish the bot token or monitor secret. Do not put either in `index.html`.
- This first version delivers alerts for the repository's configured watchlist to all registered subscribers. Per-user token watchlists and opt-out controls are not implemented yet.
- Cloudflare KV and Telegram delivery are external dependencies. Delivery can fail if a user has not started the bot, blocked it, or Telegram is unavailable.
