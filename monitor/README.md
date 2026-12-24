# CRYPTALIS automated monitoring

The GitHub Actions monitor checks the configured token watchlist against GoPlus every 15 minutes (subject to GitHub schedule delays). New risk-signal combinations are sent through the CRYPTALIS notification Worker, which delivers each message in each subscriber's Mini App language.

## Configuration

Edit `monitor/watchlist.json`:

```json
{
  "tokens": [
    {
      "label": "Example token",
      "chainId": "1",
      "address": "0x0000000000000000000000000000000000000000"
    }
  ]
}
```

Replace the example address with the real token contract. Supported chain IDs: Ethereum `1`, BNB Chain `56`, Polygon `137`, Arbitrum `42161`, Base `8453`, Optimism `10`, Avalanche `43114`, zkSync Era `324`, Linea `59144`.

## Notification service setup

Follow **[worker/README.md](../worker/README.md)** to deploy the Cloudflare Worker, create its KV namespace, and connect the Mini App.

Add these GitHub Actions repository secrets under **Settings → Secrets and variables → Actions**:

- `NOTIFICATION_API_URL`: deployed Worker URL, without a trailing slash.
- `MONITOR_SECRET`: the same long random secret configured in the Worker.

The Telegram bot token is stored as a secret in Cloudflare Worker settings. The old `TELEGRAM_CHAT_ID` secret is not used by this version.

## Subscriber language

- Each user must open `@CryptalisAI_bot` and press **Start**, then open the Mini App.
- The Mini App sends Telegram's signed `initData` and the selected language to the Worker.
- The Worker validates the signed data and stores that user's Telegram chat ID and language independently.
- Changing the language in the Mini App updates the subscriber's notification language.
- Supported languages: English, Russian, Spanish, German, French, Portuguese, Turkish, Chinese, Arabic, and Hindi.
- The current monitor sends watchlist alerts to all registered subscribers. Per-user token watchlists and opt-out controls are not included yet.

## Run a Telegram delivery test

After the Worker is deployed, the Worker URL is configured in `index.html`, GitHub secrets are added, and at least one subscriber has opened the bot and Mini App:

1. Open **GitHub → Actions → CRYPTALIS 24/7 Token Monitor**.
2. Press **Run workflow**.
3. Enable **Send a one-time Telegram delivery test**.
4. Press **Run workflow** again.

The test is localized separately for every registered subscriber. Zero registered recipients or a failed delivery causes the workflow to fail.

## Alert behavior and limitations

- Checks the exact contract address returned by GoPlus; mismatched responses are rejected.
- Sends an alert when a new supported risk-signal combination appears.
- Compares DEX liquidity with the previous successful snapshot and flags a drop of 30% or more.
- Persists comparison state in `monitor/state.json`.
- Missing GoPlus fields remain unknown; they are not treated as safe.
- A signal is an indicator, not proof of fraud. No automated scan guarantees token safety.
- GoPlus availability, API limits, Telegram delivery, Cloudflare KV, and GitHub scheduled-run delays can affect coverage.
- This is hosted scheduled monitoring, not guaranteed real-time or 24/7 delivery.

## Native-chain monitoring

The scheduled monitor can also accept native-chain watchlist records. Add an entry only for an asset you intentionally want to monitor; do not copy the placeholder below as a real asset:

```json
{
  "label": "Your TRON token",
  "chain": "tron",
  "address": "T..."
}
```

Supported native `chain` values: `tron`, `bitcoin`, `solana`, `ton`, and `xrpl`. Bitcoin entries are address-activity checks only and do not produce fraud alerts without a separate attribution source. TON entries must be Jetton master addresses; Solana entries must be SPL Token mint addresses.

For native checks, the monitor imports the same chain-native adapters used by the Mini App. Add the corresponding GitHub Actions repository secrets when enabling assets that need them:

- `TRONSCAN_API_KEY` — required for TRON mainnet security data.
- `SOLANA_RPC_URL` — required HTTPS RPC endpoint supporting token mint, supply, and largest-token-account methods.
- `XRPL_RPC_URL` — required HTTPS XRPL JSON-RPC endpoint for issuer flags and trust-line data.
- `TONCENTER_API_KEY` — recommended; without it, the Worker adapter and monitor honor a one-request-per-second public API cooldown.
- Bitcoin uses mempool.space public REST endpoints.

Native monitor alerts are generated only for medium/high/critical findings. Informational-only observations (including Bitcoin transaction counts) do not create fraud alerts. Repeated signal fingerprints are deduplicated. A reported TRON liquidity drop of 30% or more is also alertable.

## Personal watchlists

Personal watchlists are monitored by a separate Cloudflare Worker Cron trigger, not by this repository-wide GitHub Actions watchlist. Users can add/remove up to five assets from the Mini App. Alerts are sent only to the matching subscriber and localized to their selected language. See [PERSONAL_WATCHLISTS.md](../docs/PERSONAL_WATCHLISTS.md) for storage, limits, and provider requirements.
