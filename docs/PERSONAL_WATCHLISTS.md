# CRYPTALIS personal watchlists

## What users can do

Inside the Telegram Mini App, a user can add the currently selected asset to their personal watchlist and remove it later. Each Telegram user can store up to five assets.

The Worker validates Telegram's signed `initData` before reading or changing a user's list. Watchlist entries are stored under a per-user key in the Cloudflare KV namespace bound as `SUBSCRIBERS`.

## Supported personal-watchlist entries

- EVM tokens on Ethereum, BNB Chain, Polygon, Arbitrum, Base, Optimism, Avalanche, zkSync Era, and Linea.
- TRON addresses accepted by the TRON native adapter.
- Bitcoin mainnet addresses (activity-only; no fraud verdict).
- Solana SPL Token mint addresses.
- TON Jetton master addresses.
- XRP Ledger issued assets using issuer-address plus currency-code identifiers.
- Sui coin types.

This is the personal-watchlist validator's supported set. It is not a statement that all other native adapters (Aptos, Cosmos Hub, NEAR, Polkadot, Cardano) are available in the personal-watchlist UI.

## Background monitoring

The Cloudflare Worker has a scheduled trigger requesting execution every 15 minutes. It rotates through up to 50 personal-watchlist assets per scheduled execution, with bounded concurrency. Each asset has an independent alert fingerprint and liquidity snapshot, so one user's alert state does not affect another user's alerts.

- New medium, high, or critical risk findings can trigger a Telegram alert.
- Repeated unchanged findings are deduplicated.
- A reported liquidity drop of 30% or more can trigger an alert when comparable liquidity data is available.
- Alerts are delivered only to the Telegram user whose watchlist contains that asset.
- Messages use that subscriber's selected Mini App language.
- Bitcoin transaction activity is informational only and never becomes a fraud alert by itself.

The repository-wide `monitor/watchlist.json` workflow is separate and checks only its configured global assets.

## Limits and provider requirements

- Maximum five assets per user.
- Watchlist changes are rate-limited to 20 add/remove operations per five-minute bucket.
- Native scan requests are separately rate-limited.
- TRON requires Cloudflare Worker secret `TRONSCAN_API_KEY`.
- Solana requires Cloudflare Worker secret `SOLANA_RPC_URL`.
- XRP Ledger issued assets require `XRPL_RPC_URL`.
- TON recommends `TONCENTER_API_KEY`; unauthenticated requests are paced to respect the public API limit.
- Bitcoin uses mempool.space public REST endpoints.
- Sui uses GoPlus security data.

## Operational notes

The scheduled trigger is approximate, not guaranteed real-time. Cloudflare scheduling, provider availability, RPC quotas, KV availability, and Telegram delivery can delay or prevent a particular check. Risk findings are indicators, not proof of fraud or a guarantee of safety.

A watchlist entry is not automatically validated against every provider at add time. The background scan verifies the asset using the chain-specific adapter and logs failures without sending a false safety verdict.
