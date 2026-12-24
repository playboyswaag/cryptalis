# Native-chain provider research (December 2026)

This is implementation research, not a declaration that these chains are live in CRYPTALIS.

## TRON — first candidate for the separate TRON Scanner

**Primary candidate: TRONSCAN security + token + holder endpoints.**

- Token security: `GET https://apilist.tronscanapi.com/api/security/token/data?address={tokenAddress}`.
- Token metadata: `GET /api/token_trc20?contract={contractAddress}`.
- Holder list: `GET /api/token_trc20/holders?contract_address={contractAddress}&start=0&limit=...`.
- Authentication: `TRON-PRO-API-KEY` header. The official docs' examples use an API key; do not ship a shared key in browser JavaScript.
- The security response exposes token level, blacklist capability, supply-increase capability, source verification, proxy status, and reported Sun liquidity. The docs specify that invalid addresses can return default values rather than an error, so the adapter must independently validate the TRON address and treat all-default responses as inconclusive.
- The holder endpoint returns holder rankings and contract/tag metadata; tagged exchange, pool, burn, vesting, and other system addresses must be excluded only when confidently identified.
- Secondary source: TronGrid for chain-native state, account history, TRC-20 transfers, and contract events. Production use requires an API key and quota/backoff handling.

**Risk model:** TRC-20 contract controls, mint/supply authority, blacklist capability, verified source, holder concentration, liquidity and transfer/contract activity. Do not copy EVM honeypot/tax fields unless a TRON-specific source actually provides equivalent evidence.

## Bitcoin — address and transaction intelligence, not EVM-style token scanning

**Primary candidate: mempool.space REST API.**

- Address summary: `GET https://mempool.space/api/address/{address}`.
- Address transactions: `GET /api/address/{address}/txs`.
- UTXOs: `GET /api/address/{address}/utxo`.
- Address validation: `GET /api/v1/validate-address/{address}`.
- The API documents rate limits and HTTP 429 responses. Add caching, bounded pagination, request budgets, and retry backoff.
- These endpoints expose chain statistics, transaction history, and UTXOs; they do not label an address fraudulent. Any risk scoring must be evidence-based and clearly distinguish raw on-chain patterns from confirmed attribution.

**Risk model:** address validity, UTXO and transaction patterns, concentration of recent flows, suspicious exposure only where a separately licensed/verified attribution source exists. No contract owner, honeypot, minting, or token-tax indicators for native BTC.

## TON — Jetton master scanning

**Primary candidate: TON Center API v2/v3 and/or TonAPI.**

- TON Center `getTokenData` returns Jetton master data including total supply, mintable status, admin address, and metadata.
- TON Center documentation states requests without an API key are limited to 1 request per second for this endpoint; production usage should use a protected server-side key and respect rate limits.
- TonAPI exposes Jetton information, verification status, and holder data. Its documentation describes the Jetton master and holder-related operations.
- TON Jettons use a master contract plus separate per-holder Jetton wallet contracts. The adapter must accept and canonicalize TON raw and user-friendly address forms, and must verify it is scanning a Jetton master rather than a wallet/NFT/account.

**Risk model:** mintability/admin control, metadata integrity, verification/blacklist status, holder distribution, and liquidity/market data from explicit providers. A familiar name or symbol is not proof of authenticity; compare the exact master address with trusted project sources.

## Solana — SPL Token mint scanning

**Primary candidate: a production RPC provider that supports the required token methods, plus an optional specialist risk-data provider.**

- Solana RPC documents `getTokenSupply` and `getTokenLargestAccounts` for SPL Token mints.
- Important production constraint: Solana's current docs state that public mainnet/devnet/testnet RPC endpoints disable `getTokenLargestAccounts` and return HTTP 429 for it. CRYPTALIS must use an RPC provider that explicitly supports this method, not assume the public endpoint works.
- Holder-account concentration is not the same as beneficial-owner concentration: token accounts may share an owner and LP/locker/program accounts need careful treatment.
- A specialist report provider may supplement RPC evidence, but its methodology, freshness, limits, and terms must be reviewed separately before production use.

**Risk model:** mint/freeze authority, metadata/update authority where supported, holder distribution, liquidity/pool evidence, and verified malicious-activity reports. Avoid assigning EVM honeypot or ERC-20 tax scores to SPL assets.

## Common integration rules

1. Keep all provider API keys in Cloudflare Worker secrets or another server-side secret store; never expose them in `index.html`.
2. Normalize evidence into a common schema with `chain`, `assetId`, `provider`, `retrievedAt`, `coverage`, `signals[]`, and explicit `unknown` values.
3. Preserve raw provider fields for audit/debugging, but never let provider-specific booleans silently map to unrelated chain concepts.
4. Distinguish an unavailable API, an unrecognized asset, an unsupported token standard, and a negative security result.
5. Add fixtures and contract tests before enabling any network in the user-facing selector.
6. Respect provider terms, quotas, caching requirements, and attribution requirements.

## Primary documentation

- TRONSCAN token security: https://docs.tronscan.org/en/api/security-service-api/security-token
- TRONSCAN token details: https://docs.tronscan.org/en/api/tokens/token-trc20
- TRONSCAN token holders: https://docs.tronscan.org/en/api/tokens/token-trc20-holders
- TronGrid architecture and quotas: https://developers.tron.network/docs/trongrid
- Bitcoin mempool REST API: https://mempool.space/docs/api/rest
- TON Center getTokenData: https://docs.ton.org/api/v2/rpc/get-token-data
- TON Jettons: https://docs.ton.org/contracts/standard/tokens/jettons/how-it-works
- Solana getTokenLargestAccounts: https://solana.com/developers/docs/rpc/http/gettokenlargestaccounts
- Solana RPC methods: https://solana.com/developers/docs/rpc/http
