# Native scanner deployment configuration

The Mini App exposes TRON, Bitcoin, Solana SPL Token, TON Jetton, and XRP Ledger issued-token scanners. Their Worker adapters are implemented. TRON and Solana require production provider credentials; XRP Ledger has a rate-limited public fallback, with a dedicated endpoint recommended for production traffic. This is intentionally reflected as `implemented_unconfigured` in the network registry.

## Cloudflare Worker secrets

Set these as **Worker runtime secrets**, not GitHub Pages variables and not frontend constants:

- `TRONSCAN_API_KEY` — required for TRONSCAN mainnet security checks. Obtain it from the official TRONSCAN developer portal.
- `SOLANA_RPC_URL` — required HTTPS URL for a production Solana RPC provider that supports `getAccountInfo`, `getTokenSupply`, and `getTokenLargestAccounts`. Public Solana RPC endpoints are not suitable for this workload.
- `XRPL_RPC_URL` — required HTTPS XRP Ledger JSON-RPC endpoint supporting `account_info` and `account_lines`.
- `TONCENTER_API_KEY` — recommended. TON Center permits only 1 request per second without an API key; the Worker also enforces a global cooldown when no key is configured.

Example commands from a trusted local Wrangler environment:

```sh
npx wrangler secret put TRONSCAN_API_KEY
npx wrangler secret put SOLANA_RPC_URL
npx wrangler secret put XRPL_RPC_URL
npx wrangler secret put TONCENTER_API_KEY
```

Wrangler prompts for each value interactively. Do not paste credentials into GitHub commits, frontend code, issue comments, or ChatGPT.

## Bitcoin

Bitcoin address activity uses the public mempool.space REST API. It is intentionally an informational scanner: transaction counts, received/spent values, and UTXOs are not a fraud attribution service and do not produce a safety score. The Worker caches identical scans briefly and enforces a per-Telegram-user request budget.

## Request protection

- Native scan endpoints require a valid Telegram Mini App `initData` signature.
- Per-user limit: 12 requests per five-minute bucket.
- Identical scan responses are cached in KV for 20 seconds.
- TON requests without a key have a global 1.1-second cooldown.
- Provider calls have a 12-second timeout and a bounded response size.
- Native provider secrets are only read by the Worker.

## Data interpretation

- TRONSCAN's all-default response is treated as unknown, not as a clean security result, because the provider documents that invalid token addresses can return default fields.
- TON only accepts Jetton master contracts; a Jetton wallet or NFT address is rejected.
- Solana only accepts SPL Token / Token-2022 mint accounts. The largest-account metric is explicitly a token-account share, not beneficial-owner concentration.
- Bitcoin is address intelligence, not token-contract analysis.
- XRP Ledger assets must be entered as issuer-address:CURRENCY. The adapter checks issuer global-freeze, clawback, authorization, trust-line freeze, and matching trust-line data. These are issuer controls, not proof of fraud.
- A scanner is not a guarantee of safety. Risk scores are heuristic and depend on provider coverage and freshness.

## Release state

- EVM Scanner: existing nine EVM networks remain the only `available` networks.
- TRON, Bitcoin, Solana, TON, XRP Ledger: adapter and Mini App integration implemented; provider configuration and live end-to-end checks remain.
- Sui, Aptos, Cosmos Hub, NEAR, Polkadot, Cardano: remain planned.
