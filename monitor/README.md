# CRYPTALIS automated monitoring

CRYPTALIS has two separate monitoring paths:

1. **Global repository watchlist** — GitHub Actions reads `monitor/watchlist.json` every 15 minutes (subject to GitHub schedule delays) and checks only the assets explicitly listed there.
2. **Personal watchlists** — the Cloudflare Worker Cron trigger checks users' own saved assets in rotating batches. See [PERSONAL_WATCHLISTS.md](../docs/PERSONAL_WATCHLISTS.md).

These are separate systems with separate state and delivery behavior. A successful global monitor run does not prove that every supported network or every personal watchlist asset was checked.

## Current global watchlist

The current `monitor/watchlist.json` contains **one configured asset: DIAToken on Ethereum**. The global monitor is therefore not a 13-network market-wide monitor. Add only assets that have been deliberately selected and whose contract/address has been verified.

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

Replace the example address with a real token contract before using it. Supported EVM chain IDs: Ethereum `1`, BNB Chain `56`, Polygon `137`, Arbitrum `42161`, Base `8453`, Optimism `10`, Avalanche `43114`, zkSync Era `324`, Linea `59144`.

## Global monitor native-chain entries

The global monitor also accepts native-chain entries using these `chain` values: `tron`, `bitcoin`, `solana`, `ton`, `xrpl`, `sui`, `aptos`, `cosmos-hub`, `near`, `polkadot`, and `cardano`. An adapter being present does not mean an asset is currently monitored; add a valid asset entry intentionally and configure its provider.

Example only — replace with a verified token contract:

```json
{
  "label": "Your TRON token",
  "chain": "tron",
  "address": "T..."
}
```

Bitcoin entries are address-activity checks only and do not produce fraud alerts without a separate attribution source. TON entries must be Jetton master addresses. Solana entries must be SPL Token mint addresses. Other chains must use the exact asset identifier expected by their adapter.

Provider configuration for GitHub Actions repository secrets:
- `TRONSCAN_API_KEY` — required for TRON security data.
- `SOLANA_RPC_URL` — required HTTPS RPC endpoint supporting token mint, supply, and largest-token-account methods.
- `XRPL_RPC_URL` — required HTTPS XRPL JSON-RPC endpoint.
- `TONCENTER_API_KEY` — recommended; unauthenticated requests are paced.
- `APTOS_RPC_URL`, `COSMOS_HUB_LCD_URL`, `NEAR_RPC_URL`, `POLKADOT_ASSET_HUB_SIDECAR_URL`, and `CARDANO_KOIOS_URL` — required by the corresponding configured native adapters.
- Bitcoin uses mempool.space public REST endpoints. Sui uses GoPlus.

## Notification service setup

Follow [worker/README.md](../worker/README.md) to deploy the Cloudflare Worker, create its KV namespace, and connect the Mini App.

Add these GitHub Actions repository secrets under **Settings → Secrets and variables → Actions**:
- `MONITOR_SECRET` — the same long random secret configured in the Worker.
- `TRONSCAN_API_KEY`, `SOLANA_RPC_URL`, `XRPL_RPC_URL`, and other provider credentials only when enabling assets that require them.

The Worker URL is configured as `NOTIFICATION_API_URL` in the workflow.

## Subscriber language

- Each user must open `@CryptalisAI_bot` and press **Start**, then open the Mini App.
- The Mini App sends Telegram's signed `initData` and the selected language to the Worker.
- The Worker validates the signed data and stores that user's Telegram chat ID and language independently.
- Changing the language in the Mini App updates that user's notification language.
- Supported languages: English, Russian, Spanish, German, French, Portuguese, Turkish, Chinese, Arabic, and Hindi.

## Run a Telegram delivery test

After the Worker is deployed, the Mini App is connected, and at least one subscriber has opened the bot and Mini App:

1. Open **GitHub → Actions → CRYPTALIS 24/7 Token Monitor**.
2. Press **Run workflow**.
3. Enable **Send a one-time Telegram delivery test**.
4. Press **Run workflow** again.

This sends a localized test to all registered subscribers. Do not enable this option casually on a live audience: it is a broadcast test, not a private test to the repository owner.

## Alert behavior and limitations

- The global monitor checks the exact token contract returned by GoPlus; mismatched responses are rejected.
- It sends an alert when a new supported risk-signal combination appears.
- It compares DEX liquidity with the previous successful snapshot and flags a drop of 30% or more.
- It persists comparison state in `monitor/state.json`.
- Missing GoPlus fields remain unknown; they are not treated as safe.
- A signal is an indicator, not proof of fraud. No automated scan guarantees token safety.
- GoPlus availability, API limits, Telegram delivery, Cloudflare KV, provider configuration, and GitHub scheduled-run delays can affect coverage.
- The schedule requests checks every 15 minutes; GitHub may delay scheduled starts. This is not guaranteed real-time or uninterrupted 24/7 delivery.
- A green workflow run means configured entries completed; it does not mean every supported chain was checked.
