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

**Native-asset naming (December 2026):** The blockchain identifier remains **TON**. The network's native coin is **Gram (GRAM)**, formerly Toncoin/TON; this is a rename, not a new chain or a token migration. **Jetton** remains the standard for separately issued fungible tokens. CRYPTALIS's current TON native adapter calls TON Center `getTokenData` and requires `contract_type = jetton_master`, so its input is a Jetton master contract address—not a native GRAM wallet address. Keep these concepts separate in UI labels, validation, risk logic, and watchlist identifiers. Do not invent a GRAM Jetton contract to represent the native coin.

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

## XRP Ledger — issued trust-line token scanning

**Primary candidate: an authenticated or dedicated XRPL JSON-RPC endpoint** configured as the Worker secret `XRPL_RPC_URL`.

- Asset identifier is a pair: `issuerClassicAddress:CURRENCY`. The issuer address alone is not enough to distinguish a particular issued currency.
- `account_info` returns the issuer's AccountRoot flags. Relevant controls include:
  - `lsfGlobalFreeze`: all trust-line tokens issued by the account are frozen.
  - `lsfAllowTrustLineClawback`: the issuer can claw back issued IOUs; this is a control capability and can have legitimate compliance uses.
  - `lsfRequireAuth`: holders need explicit issuer authorization.
  - `lsfNoFreeze`: issuer permanently gave up the ability to freeze trust lines; this is a protective restriction.
  - `lsfDefaultRipple`: common/required configuration for issuers, not a fraud indicator.
- `account_lines` returns the issuer's trust lines, including balances and freeze/deep-freeze flags. The adapter filters by exact currency, pages up to three 400-line pages, and marks coverage limited if a marker remains.
- Largest trust-line balance share is not beneficial-owner concentration; the same owner may use multiple accounts and trust lines.
- A three-character currency code or a 40-hex currency code must be paired with the exact issuer address. Verify the pair with the project's official issuer documentation; a familiar currency code alone does not establish authenticity.

**Risk model:** global freeze is a critical operational restriction; clawback and required authorization are moderate issuer-control risks; trust-line freeze activity is a warning. None of these alone proves fraud. No EVM honeypot or ERC-20 tax concepts apply.

Primary docs:
- AccountRoot flags: https://xrpl.org/docs/references/protocol/ledger-data/ledger-entry-types/accountroot
- account_info: https://xrpl.org/docs/references/http-websocket-apis/public-api-methods/account-methods/account_info
- account_lines: https://xrpl.org/docs/references/http-websocket-apis/public-api-methods/account-methods/account_lines
- Trust-line tokens: https://xrpl.org/docs/concepts/tokens/fungible-tokens/trust-line-tokens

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


## Remaining six networks — provider selection and implementation constraints

These six entries complete the fixed 20-network product scope. They are research targets only; none should be marked live until a chain-native adapter, fixtures, and production-provider checks are merged.

### Sui

- Use a provider-backed **GraphQL RPC or gRPC** endpoint. Do not build a new mainnet adapter around Sui JSON-RPC: Sui Foundation mainnet full nodes disabled JSON-RPC in July 2026 and the official docs direct new integrations to GraphQL/gRPC.
- GraphQL exposes coin metadata and address/object/balance queries; gRPC is the recommended high-performance backend interface.
- Public Foundation endpoints are development-only and rate-limited. Configure a production provider endpoint server-side as `SUI_GRAPHQL_URL` or a gRPC service adapter.
- Risk evidence should include coin metadata, supply, package/object ownership and upgrade/capability controls only where the provider exposes them. Do not assume every Move coin has ERC-20-like owner or mint fields.

### Aptos

- Use an Aptos fullnode REST endpoint for account/resource and fungible-asset metadata reads; use Indexer/GraphQL where holder distribution and richer asset queries are required.
- Aptos Fungible Asset (FA) is object-based and is the modern standard; legacy Coin assets remain relevant. Normalize both standards explicitly rather than assuming a single token identifier format.
- Metadata objects include creator, name, symbol and decimals; supply and mint/freeze controls must be read from the corresponding on-chain object/resource or indexed fields, not guessed from metadata alone.
- Production configuration should be a server-side `APTOS_NODE_URL`, with optional separately configured indexer endpoint. Bound pagination and provider quotas.

### Cosmos Hub

- Use a Cosmos SDK REST or gRPC endpoint for the Hub. The bank module exposes denom metadata and total supply queries; the denom is the native asset identifier, not an EVM contract address.
- Query `/cosmos/bank/v1beta1/denoms_metadata/{denom}` and `/cosmos/bank/v1beta1/supply/by_denom?denom={denom}` where supported by the node's API version.
- These bank queries provide metadata and supply, not a complete token issuer security model. Cosmos Hub native denomination and IBC vouchers need different treatment; validate the denom trace before associating an IBC denom with an origin chain.
- Configure `COSMOS_REST_URL` or a gRPC gateway endpoint server-side. Do not infer fraud from the mere existence of a denom or governance-controlled supply.

### NEAR

- Use NEAR JSON-RPC `query` with `call_function` for NEP-141 fungible-token view methods.
- Standard methods include `ft_metadata` and `ft_total_supply`; NEP-141 defines total supply as a decimal string representing an unsigned 128-bit integer.
- A contract may not implement NEP-141, and a malicious contract can imitate method names. Confirm method responses and standard compatibility; distinguish contract account IDs from wallet accounts.
- Configure `NEAR_RPC_URL` server-side and enforce request timeouts and strict base64/function-call response parsing.

### Polkadot

- Scope the first adapter specifically to **Polkadot Asset Hub**, not every parachain or every Substrate chain.
- Use an Asset Hub RPC provider and the runtime Assets pallet interfaces to query asset details, metadata, account balances, and admin roles. Asset IDs are chain-local integers and must be paired with the network identifier.
- Administrative roles (owner, issuer, admin, freezer) represent capabilities, not proof of fraud. Report each role explicitly and avoid importing EVM honeypot/tax signals.
- Configure `POLKADOT_ASSETHUB_RPC_URL` server-side. Runtime metadata can change across upgrades; pin/test the metadata version and fail closed on unsupported call shapes.

### Cardano

- Identify native assets by the pair `policy_id + asset_name_hex`; the concatenated subject is not an EVM contract address.
- Use a Cardano node/indexer provider (for example, Koios or another supported provider) for on-chain policy, supply, mint/burn and UTXO data. Resolve human-readable metadata through the Cardano Foundation Token Metadata Server API v2 at `https://v2.tokens.cardano.org/api/v2/subjects/{subject}`.
- Do not select Blockfrost as the sole long-term production dependency: its published notice schedules Cardano mainnet API access to end on 31 January 2027. Provider choice must account for that sunset.
- CIP-26 metadata is off-chain registry data; CIP-68 is on-chain datum metadata. Preserve metadata provenance and validation errors. Metadata presence or a ticker match is not proof of authenticity.
- Configure a separate server-side Cardano data provider URL/key; the public metadata server does not replace a chain indexer.

### Cross-chain readiness gate

For every one of these six adapters, require: (1) documented asset identifier format, (2) production endpoint and secret/configuration plan, (3) provider timeout/size/pagination limits, (4) deterministic fixture tests including malformed and unavailable responses, (5) explicit coverage and unknown values, and (6) user-facing copy that distinguishes informational chain data from a fraud verdict.

### Additional primary documentation

- Sui data access and GraphQL/gRPC migration: https://docs.sui.io/develop/accessing-data/data-serving
- Sui GraphQL migration cookbook: https://docs.sui.io/develop/accessing-data/graphql/graphql-migration-cookbook
- Aptos Fungible Asset standard: https://aptos.dev/build/smart-contracts/fungible-asset
- Aptos Indexer API: https://aptos.dev/build/indexer/indexer-api/indexer-reference
- Cosmos SDK bank module: https://github.com/cosmos/cosmos-sdk/tree/main/x/bank
- NEP-141 standard: https://github.com/near/NEPs/blob/master/neps/nep-0141.md
- Polkadot Hub assets: https://developers.polkadot.com/reference/polkadot-hub/assets/
- Cardano Token Metadata Server v2: https://developers.cardano.org/docs/build/native-tokens/token-registry/cardano-token-registry-server/
- Cardano provider overview: https://developers.cardano.org/docs/developers/onboarding/lectures/beginner/providers-and-explorers/


## Sui — GoPlus token security adapter

GoPlus exposes a dedicated Sui endpoint at `GET https://api.gopluslabs.io/api/v1/sui/token_security?contract_addresses={coin_type}`. The parameter is a Sui coin type such as `0x2::sui::SUI` or `0x40402a987c2f8a71b755561bfbd16c2cbb991e27e609ad148809491c32bacab9::kui::KUI`. The response documents `metadata_modifiable`, `mintable`, `blacklist`, and `contract_upgradeable` capability records with `value` and `cap_owner`, plus `trusted_token`, `creator`, `name`, `symbol`, `decimals`, and `total_supply`. For capability status, GoPlus defines values 1 and 2 as available and 0 as unavailable; `cap_owner` may identify an address or values such as `Shared`, `Immutable`, or `Multiple`.

The adapter treats absent capability fields as unknown, does not interpret absence of the trusted-token marker as malicious, and withholds a risk score below 70% coverage of the four core capability checks. GoPlus access tokens may be supplied server-side as optional `GOPLUS_ACCESS_TOKEN`; never expose them in the Mini App. The Sui Foundation's public GraphQL endpoints are rate-limited and intended for development; production integrations should use a dedicated GraphQL/gRPC provider or operate their own stack. This adapter currently relies on GoPlus's token-security result and remains unconfigured pending live production validation.


## Aptos — FA and legacy Coin data model readiness

Aptos assets must be separated into the legacy Coin standard and the newer Fungible Asset (FA) standard. For FA assets, the metadata object carries `name`, `symbol`, and `decimals`; holder stores are separate objects. The official Indexer exposes current metadata through `fungible_asset_metadata` and asset activity through `fungible_asset_activities`. Use `current_fungible_asset_balances` for current balances; legacy `coin_infos` and `current_coin_balances` tables are deprecated in favor of the newer tables. The Indexer API is GraphQL and should be queried with pagination and bounded result sizes.

The FA framework defines capability references including `MintRef`, `TransferRef`, and `BurnRef`. These references are generated during object creation and can be stored by the asset's package in different resources or objects. A generic metadata or Indexer query does not prove that no such capability exists. Therefore, a scanner must report mint/freeze/transfer control as unknown unless it has actually inspected the relevant on-chain resources and package logic; it must not infer that a token is immutable merely because a capability was not returned by a metadata endpoint.

Supply handling needs special care: FA assets may use `Supply` or `ConcurrentSupply`; migrated Coin assets can represent the same underlying asset through both Coin and FA forms. Avoid double-counting supply. Treat creator concentration, metadata fields, and holder balances as separate signals, and never equate a single store address with a beneficial owner without attribution.

Recommended readiness path:
1. Accept a canonical FA metadata object address or a validated legacy Coin type, keeping the asset standard explicit.
2. Fetch metadata and on-chain resources from a production Aptos REST provider.
3. Query current balances through the Indexer GraphQL API with pagination; compute largest-holder share only from a complete, bounded result and label it as account concentration.
4. Inspect the resource/package paths that can hold capability references before making any claim about minting, freezing, transfer restrictions, or metadata mutability.
5. Keep unavailable controls unknown and do not produce a fraud score from metadata/supply alone.

Official references:
- Aptos Fungible Asset standard: https://aptos.dev/build/smart-contracts/fungible-asset
- Aptos Indexer API reference: https://aptos.dev/build/indexer/indexer-api/indexer-reference
- Aptos Indexer API access: https://aptos.guide/build/indexer/indexer-api
- Aptos framework fungible asset resources: https://aptos-labs.github.io/framework-book/aptos-framework/fungible_asset.html
