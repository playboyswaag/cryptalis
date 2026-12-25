# CRYPTALIS native-network provider configuration

The product scope is fixed at **20 networks**. Nine EVM networks use the existing GoPlus EVM adapter. The other eleven have initial chain-specific adapters, but are not production-ready until their providers are configured and live checks pass.

Provider credentials are needed in two separate execution environments:

1. **Cloudflare Worker secrets** power live scans requested from the Telegram Mini App.
2. **GitHub Actions repository secrets** power the scheduled monitor workflow.

Adding a secret in one place does not automatically add it to the other. Use the same variable name and provider value in both places when both features need that provider. Never put credentials in `index.html`, source control, screenshots, or chat messages.

## Cloudflare Worker secrets — live Mini App scans

In Cloudflare, open Workers & Pages → `cryptalis-notifications` → Settings → Variables and Secrets. Add the provider variables below as secrets where they contain API keys or authenticated URLs.

| Network | Variable | Expected value |
|---|---|---|
| TRON | `TRONSCAN_API_KEY` | TRONSCAN API key |
| Bitcoin | — | Uses the current mempool.space public API integration |
| Solana | `SOLANA_RPC_URL` | HTTPS Solana mainnet JSON-RPC endpoint |
| TON | `TONCENTER_API_KEY` | Optional TON Center API key; recommended for reliable limits |
| XRP Ledger | `XRPL_RPC_URL` | HTTPS XRPL mainnet JSON-RPC endpoint |
| Sui | `GOPLUS_ACCESS_TOKEN` | Optional GoPlus API access token |
| Aptos | `APTOS_RPC_URL` | HTTPS Aptos mainnet fullnode REST endpoint; use an authenticated provider for production |
| Cosmos Hub | `COSMOS_HUB_LCD_URL` | HTTPS Cosmos Hub LCD base URL |
| NEAR | `NEAR_RPC_URL` | HTTPS NEAR mainnet JSON-RPC endpoint |
| Polkadot Asset Hub | `POLKADOT_ASSET_HUB_SIDECAR_URL` | HTTPS Polkadot Asset Hub Sidecar base URL |
| Cardano | `CARDANO_KOIOS_URL` | HTTPS Koios mainnet API base URL, including `/api/v1` |

The Worker also requires the existing `TELEGRAM_BOT_TOKEN`, `MONITOR_SECRET`, and `SUBSCRIBERS` KV binding for notification delivery and registration. Do not replace or remove existing working values while adding provider settings.

## GitHub Actions repository secrets — scheduled monitoring

Open the repository settings at **Settings → Secrets and variables → Actions → New repository secret**. Add the following names for the scheduled monitor. `NOTIFICATION_API_URL` is a public endpoint configured in the workflow itself and is not a secret you need to create. Provider secrets are optional until a corresponding asset is added to `monitor/watchlist.json`, but each selected native-chain provider must be configured before that asset can be monitored.

| Secret name | Purpose |
|---|---|
| `MONITOR_SECRET` | Must exactly match the Worker `MONITOR_SECRET` secret |
| `TRONSCAN_API_KEY` | TRON provider |
| `TONCENTER_API_KEY` | Optional TON provider key |
| `SOLANA_RPC_URL` | Solana mainnet RPC |
| `XRPL_RPC_URL` | XRP Ledger mainnet RPC |
| `GOPLUS_ACCESS_TOKEN` | Optional GoPlus access token for Sui |
| `APTOS_RPC_URL` | Aptos mainnet fullnode |
| `COSMOS_HUB_LCD_URL` | Cosmos Hub LCD |
| `NEAR_RPC_URL` | NEAR mainnet RPC |
| `POLKADOT_ASSET_HUB_SIDECAR_URL` | Polkadot Asset Hub Sidecar |
| `CARDANO_KOIOS_URL` | Koios mainnet API |

Bitcoin uses the public mempool.space API and does not require a provider secret. The EVM monitor currently uses the GoPlus public endpoint and does not require an additional key in this workflow.

If a credential or monitor authorization secret was ever pasted into a chat, committed to a repository, or otherwise exposed, rotate it at the provider and update **both** locations that use it. Never reuse an exposed value.

## Current provider requirements

- Required by their respective native adapters: `TRONSCAN_API_KEY`, `SOLANA_RPC_URL`, `XRPL_RPC_URL`, `APTOS_RPC_URL`, `COSMOS_HUB_LCD_URL`, `NEAR_RPC_URL`, `POLKADOT_ASSET_HUB_SIDECAR_URL`, and `CARDANO_KOIOS_URL`.
- `TONCENTER_API_KEY` and `GOPLUS_ACCESS_TOKEN` are optional in code, but recommended for dependable provider limits.
- Bitcoin currently uses mempool.space directly.
- The scheduled workflow passes provider values from GitHub Actions secrets into the monitor process; it does not read Cloudflare Worker secrets. The public notification endpoint URL is configured directly in the workflow, so it does not need to be stored as a GitHub secret. The workflow now fails its configuration check when `MONITOR_SECRET` is missing, instead of reporting a successful monitoring run that cannot deliver Telegram alerts.

## Important release rule

A configured endpoint is not proof that an adapter is production-ready. Before changing a network from `implemented_unconfigured` to `available`, run live integration checks against known public assets, verify negative/unknown responses, confirm provider limits and availability, and complete the chain-specific security analysis.

Several first-stage adapters deliberately return **no risk score**. They expose metadata, supply, roles, or chain activity only. That is safer than inventing an EVM-style honeypot score for a chain whose security controls have not yet been analyzed.
