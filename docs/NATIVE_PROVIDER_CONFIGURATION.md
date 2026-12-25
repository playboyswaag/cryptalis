# CRYPTALIS native-network provider configuration

The product scope is fixed at **20 networks**. Nine EVM networks use the existing GoPlus EVM adapter. The other eleven have initial chain-specific adapters, but are not production-ready until their providers are configured and live checks pass.

## Worker environment variables

Set these on the Cloudflare Worker `cryptalis-notifications`. Keep API keys and authenticated RPC URLs in Worker secrets, not in `index.html`, source control, or client-side JavaScript.

| Network | Variable | Expected value |
|---|---|---|
| TRON | `TRONSCAN_API_KEY` | TRONSCAN API key (secret) |
| Bitcoin | — | Uses the current mempool.space public API integration |
| Solana | `SOLANA_RPC_URL` | HTTPS Solana mainnet JSON-RPC endpoint |
| TON | `TONCENTER_API_KEY` | Optional TON Center API key (secret; recommended for reliable limits) |
| XRP Ledger | `XRPL_RPC_URL` | HTTPS XRPL mainnet JSON-RPC endpoint |
| Sui | `GOPLUS_ACCESS_TOKEN` | Optional GoPlus API access token (secret) |
| Aptos | `APTOS_RPC_URL` | HTTPS Aptos mainnet fullnode REST endpoint; use an authenticated provider for production |
| Cosmos Hub | `COSMOS_HUB_LCD_URL` | HTTPS Cosmos Hub LCD base URL |
| NEAR | `NEAR_RPC_URL` | HTTPS NEAR mainnet JSON-RPC endpoint |
| Polkadot | `POLKADOT_ASSET_HUB_SIDECAR_URL` | HTTPS Polkadot Asset Hub Sidecar base URL |
| Cardano | `CARDANO_KOIOS_URL` | HTTPS Koios mainnet API base URL, including `/api/v1` |

The EVM GoPlus adapter uses its existing configuration and is not listed as a native-network provider here.

## Current provider requirements

- `TRONSCAN_API_KEY`, `SOLANA_RPC_URL`, `XRPL_RPC_URL`, `APTOS_RPC_URL`, `COSMOS_HUB_LCD_URL`, `NEAR_RPC_URL`, `POLKADOT_ASSET_HUB_SIDECAR_URL`, and `CARDANO_KOIOS_URL` are required by their respective adapters.
- `TONCENTER_API_KEY` and `GOPLUS_ACCESS_TOKEN` are optional in code, but recommended for dependable provider limits.
- Bitcoin currently uses mempool.space directly and does not require a Worker variable.

## Important release rule

A configured endpoint is not proof that an adapter is production-ready. Before changing a network from `implemented_unconfigured` to `available`, run live integration checks against known public assets, verify negative/unknown responses, confirm provider limits and availability, and complete the chain-specific security analysis.

Several first-stage adapters deliberately return **no risk score**. They expose metadata, supply, roles, or chain activity only. That is safer than inventing an EVM-style honeypot score for a chain whose security controls have not yet been analyzed.
