# Native-chain adapter research and release gates

This document tracks the eleven non-EVM networks in the fixed 20-network product scope. Each section distinguishes an initial adapter from a complete security assessment; a generic wallet/address lookup is not equivalent to token security analysis.

## Sui — GraphQL RPC or gRPC only

- Do not build a new scanner on Sui JSON-RPC. Sui Foundation disabled JSON-RPC on its mainnet full nodes in July 2026; new integrations must use GraphQL RPC or gRPC.
- The official public GraphQL endpoint is `https://graphql.mainnet.sui.io/graphql`, but public GraphQL services are rate-limited and intended for development/public-good use. Production needs a provider endpoint or self-operated indexer.
- Sui assets are identified by Move coin types such as `package::module::Type`, not by EVM-style contract addresses.
- Security research should inspect Move package upgrade capability, TreasuryCap/mint capabilities, deny-list controls, metadata provenance, and holder objects. A simple coin-metadata query is not enough to determine whether a token is safe.
- Adapter status: `implemented_unconfigured` in the registry, but the current adapter is not production-ready. A production GraphQL/gRPC provider and capability-discovery query must be validated against real assets before the network can be marked available.

## Aptos — Fungible Asset metadata objects

- **Initial read-only adapter implemented:** the Worker can read an FA metadata object's on-chain metadata and basic supply from a configured HTTPS Aptos fullnode. It intentionally returns no risk score and labels capability analysis incomplete; this is not yet a security assessment.

- Modern Aptos tokens use the Fungible Asset (FA) standard, which replaces the legacy Coin standard for new work.
- An FA is identified by its metadata object address. Metadata includes name, symbol, decimals, and related properties.
- Aptos FA creation can generate MintRef, TransferRef, and BurnRef capabilities. MintRef permits additional issuance; TransferRef can freeze accounts or bypass an existing freeze.
- These capabilities may be stored in custom Move resources or objects. Metadata-only REST reads cannot prove that the issuer has discarded the capabilities. The scanner needs Move resource/indexer inspection and a distinction between unknown and absent capabilities.
- Adapter status: `implemented_unconfigured` for metadata/supply reads. A production HTTPS fullnode must be configured. Security release remains blocked on MintRef/TransferRef ownership discovery, custom dispatch-function analysis, and live integration tests.

## Cosmos Hub — bank denominations and supply

- **Initial read-only adapter implemented:** the Worker can read a selected Cosmos Hub denomination's bank metadata and on-chain supply from a configured HTTPS LCD endpoint. It returns no risk score; native ATOM monetary policy and token fraud analysis are outside these read-only bank queries.

- Native ATOM uses the `uatom` denomination. Cosmos SDK bank queries expose denomination metadata, total supply, and denomination owners.
- The bank module is not an EVM contract. Native-asset risk analysis should focus on chain governance, supply/issuance rules, validator/staking concentration, and denomination-owner data where available.
- Cosmos SDK chains differ in modules, REST/gRPC endpoints, and governance parameters. Do not assume one Cosmos endpoint or one set of risk fields applies to every Cosmos chain.
- Adapter status: `implemented_unconfigured` for bank metadata/supply reads. A production HTTPS LCD must be configured. This is not a token-risk assessment; CosmWasm assets and chain-level monetary/governance analysis remain separate work.

## NEAR — NEP-141 fungible-token contracts

- **Initial read-only adapter implemented:** the Worker can call NEP-141 `ft_metadata` and `ft_total_supply` view methods through a configured HTTPS NEAR RPC endpoint. It intentionally returns no risk score; metadata and supply do not reveal all contract permissions.

- A NEP-141 asset is identified by its token contract account ID.
- The standard exposes metadata, total supply, balance, and storage methods, but the token contract may implement custom minting, pausing, transfer restrictions, or administrative logic.
- The adapter must call standard view methods and inspect contract code/state for owner and mint controls. Standard compliance alone is not a security certification.
- Adapter status: `implemented_unconfigured` for standard view reads. A production HTTPS RPC must be configured. Security release remains blocked on contract-code/owner analysis, mint and pause controls, and transfer-restriction inspection.

## Polkadot — Asset Hub / pallet-assets

- **Initial read-only adapter implemented:** the Worker reads Asset Hub asset metadata and storage details from the official Sidecar REST API, including total supply and owner/issuer/admin/freezer roles. It returns no risk score; these roles are privileged controls, not a standalone fraud verdict.

- On Asset Hub, fungible assets are identified by numeric asset IDs. Names and symbols are not unique; the asset ID must be verified.
- The Assets pallet exposes metadata, supply, account balances, and role-based permissions.
- Important roles: Owner can manage roles and metadata; Issuer can mint/burn; Admin can force transfers and unfreeze; Freezer can freeze balances or the whole asset class.
- The adapter should inspect each role and any frozen state, while avoiding EVM-only honeypot/tax assumptions. Relay-chain DOT and Asset Hub assets are distinct scan targets.
- Adapter status: `implemented_unconfigured` for Polkadot Asset Hub asset IDs. A production HTTPS Sidecar endpoint must be configured. Other parachains and live role/metadata validation remain outside this first adapter.

## Cardano — native assets and minting policies

- **Initial read-only adapter implemented:** the Worker queries Koios `asset_info` by policy ID and hex asset name, exposing fingerprint, total supply, mint/burn counts and available registry metadata. It returns no risk score because the minting policy script is not yet decoded.

- A Cardano native asset is identified by a pair: 28-byte policy ID (56 hex characters) plus asset name. Asset names alone are not unique.
- The policy script governs minting/burning conditions. Risk analysis must decode the policy script and inspect its time bounds, signer thresholds, and script dependencies; there is no ERC-20 owner or contract.
- Koios provides public REST endpoints and documents asset information and address/holder queries. Public-tier rate limits and data coverage must be measured before production.
- Adapter status: `implemented_unconfigured` for Koios asset-info reads. A production HTTPS Koios mainnet endpoint must be configured. Security release remains blocked on policy-script decoding, signer thresholds, script dependencies, holder distribution and live provider validation.

## Network target

The product scope is fixed at exactly 20 networks: nine EVM networks plus TRON, Bitcoin, Solana, TON, XRP Ledger, Sui, Aptos, Cosmos Hub, NEAR, Polkadot Asset Hub, and Cardano. No additional network slots are planned.

## Shared release gates

1. Exact chain-native asset identifier validation.
2. A documented, production-suitable data provider, auth method, rate limit, and retention policy.
3. Explicit capability/authority signals for the chain's actual asset model.
4. Unknown and partial provider data must never be treated as safe.
5. Tests using known public assets and negative/unknown provider responses.
6. No network is marked available until the scanner, UI, monitor, and live integration checks are deployed.
