# CRYPTALIS Telegram notifications and personal watchlists

The Cloudflare Worker stores each Mini App user's Telegram chat ID and selected language separately. It validates Telegram Mini App `initData` with the bot token before accepting registration or personal-watchlist changes.

The Worker delivers global monitor alerts to registered subscribers and personal-watchlist alerts only to the subscriber who saved the matching asset. Messages use each subscriber's selected language.

## Deploy the Worker

1. In Cloudflare, open **Workers & Pages → Create → Create Worker** and name it `cryptalis-notifications`.
2. Deploy the complete contents of `worker/index.js` (the repository's deploy workflow does this from `main`).
3. Create a KV namespace named `CRYPTALIS_SUBSCRIBERS`.
4. Open Worker **Settings → Bindings**, add a KV namespace binding:
   - Variable name: `SUBSCRIBERS`
   - KV namespace: `CRYPTALIS_SUBSCRIBERS`
5. Under **Settings → Variables and Secrets**, add:
   - `TELEGRAM_BOT_TOKEN`: the token for `@CryptalisAI_bot`.
   - `MONITOR_SECRET`: the same long random secret used by GitHub Actions.
   - Provider secrets only when enabling assets that require them (see below).
6. The deployed Worker URL is `https://cryptalis-notifications.<your-account>.workers.dev`.

The repository's `wrangler.toml` configures a scheduled trigger requesting execution every 15 minutes. Cloudflare scheduling is approximate, not a real-time delivery guarantee.

## Connect the Mini App

The `index.html` meta tag `cryptalis-notification-api` must contain the deployed Worker URL without a trailing slash. When a user opens the Mini App inside Telegram, the app sends Telegram's signed `initData` and selected language to `/register`. A language change updates that user's subscriber record.

The Worker accepts registrations only with valid Telegram-signed data. The user must first open `@CryptalisAI_bot` and press **Start**, otherwise Telegram may reject outgoing messages.

## Connect GitHub Actions

In **GitHub → Settings → Secrets and variables → Actions**, configure:
- `MONITOR_SECRET`: exactly the same secret configured in the Worker.
- Provider credentials required by entries in `monitor/watchlist.json`.

The global GitHub Actions workflow uses the Worker URL already configured in `.github/workflows/cryptalis-monitor.yml`. The Telegram bot token belongs in Cloudflare Worker secrets, not in the repository or `index.html`.

## Personal watchlists

Personal watchlists are implemented. A user can save up to five assets; the Worker validates signed Telegram sessions and stores each list under a per-user KV key. The scheduled Worker trigger rotates through up to 50 saved assets per execution with bounded concurrency.

Supported personal-watchlist identifiers:
- EVM tokens on the nine supported EVM networks.
- TRON, Bitcoin, Solana, TON, XRP Ledger issued assets, and Sui.

Bitcoin checks report address activity only and do not infer fraud. A saved item is verified by its chain adapter during background scans; adding an item is not proof that its provider scan succeeded.

See [PERSONAL_WATCHLISTS.md](../docs/PERSONAL_WATCHLISTS.md) for limits, data behavior, and operational caveats.

## Provider secrets

Add only the secrets required for the chains/assets you actually enable:
- `TRONSCAN_API_KEY`: TRON security data.
- `SOLANA_RPC_URL`: HTTPS Solana RPC endpoint supporting token mint, supply, and largest-token-account methods.
- `XRPL_RPC_URL`: HTTPS XRP Ledger JSON-RPC endpoint.
- `TONCENTER_API_KEY`: recommended for TON; unauthenticated requests are paced.
- Sui uses GoPlus. Bitcoin uses mempool.space public REST endpoints.

The repository-wide monitor also retains adapters for Aptos, Cosmos Hub, NEAR, Polkadot, and Cardano. Those adapters are not the same as personal-watchlist support; their provider configuration is documented in [monitor/README.md](../monitor/README.md).

## Telegram delivery test

A one-time test is available through **GitHub → Actions → CRYPTALIS 24/7 Token Monitor → Run workflow → Send a one-time Telegram delivery test**.

This test is broadcast to all registered subscribers in their selected languages. Do not enable it casually on a live audience. A zero-recipient or partial-delivery result causes the workflow to fail rather than claiming complete delivery.

## API and privacy notes

- `POST /register`: validates Telegram `initData` and stores the Telegram user/chat ID, language, and update timestamp.
- `POST /watchlist/list`, `/watchlist/add`, `/watchlist/remove`: validate Telegram `initData` and operate only on that user's list.
- `POST /scan/{chain}`: validates Telegram `initData`, applies per-user rate limits, and uses short-lived scan caching.
- `POST /notify`: requires `MONITOR_SECRET` and sends a global structured alert to registered subscribers.
- `POST /test`: requires `MONITOR_SECRET` and sends a localized delivery test to registered subscribers.
- Supported languages: `en`, `ru`, `es`, `de`, `fr`, `pt`, `tr`, `zh`, `ar`, `hi`.
- Never publish the bot token or monitor secret. Do not put either in `index.html`.
- Cloudflare KV and Telegram delivery are external dependencies. Delivery can fail if a user has not started the bot, blocked it, or Telegram is unavailable.
