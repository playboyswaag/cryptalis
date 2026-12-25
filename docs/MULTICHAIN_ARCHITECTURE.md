# CRYPTALIS multichain architecture

## Product target

The product scope is fixed at exactly 20 named networks. Do not add network slots; prioritize provider configuration, live validation, and chain-specific risk analysis.

Provider variable names and Worker setup requirements are listed in [`NATIVE_PROVIDER_CONFIGURATION.md`](./NATIVE_PROVIDER_CONFIGURATION.md).

## Scanner modules

- **EVM Scanner** — currently available for Ethereum, BNB Chain, Polygon, Arbitrum, Base, Optimism, Avalanche, zkSync Era, and Linea. The existing GoPlus token-security adapter is EVM-specific.
- **TRON Scanner** — a separate TRON-native adapter is implemented but still requires production provider validation. EVM contract addresses and GoPlus chain IDs must never be reused for TRON.
- **Non-EVM Scanner** — initial chain-specific adapters are implemented for Bitcoin, Solana, TON, Sui, Aptos, Cosmos Hub, NEAR, Polkadot Asset Hub, Cardano, and XRP Ledger. Their provider configuration, live validation, and full risk analysis remain incomplete.

## Adapter contract (design rule)

Each network adapter must normalize its own provider data into a common risk-evidence model without pretending unlike chain concepts are equivalent. The normalized model should preserve:

- chain and asset identity, including native-asset versus token distinction;
- provider, retrieval time, source coverage, and explicit unknown/unavailable values;
- chain-specific controls and transaction semantics;
- evidence and confidence for each risk finding.

The shared risk engine may aggregate normalized evidence, but must not infer EVM-only concepts (honeypot flags, owner permissions, ERC-20 taxes) on UTXO, account-based, object, cell, or ledger networks when the source cannot establish them.

## Release gates for each network

1. A documented, permitted data source and rate-limit policy.
2. Exact asset identifier validation and chain-specific address parsing.
3. At least one real integration test using a known public asset and a negative/unknown-data case.
4. Coverage reporting that distinguishes **safe**, **risk detected**, and **unknown**.
5. UI copy that names the data source and limitations.
6. No network is marked available until the adapter, tests, and UI path are live.

## Current implementation status

The machine-readable registry in `networks/registry.json` is the source of truth. All 20 networks now have a first-stage adapter path in code: nine EVM networks are marked `available`, while the other eleven are `implemented_unconfigured` and must not be presented as fully available. Native-chain adapters currently provide chain-specific reads or partial analysis; most intentionally return no fraud score until their security controls are fully inspected and validated with live providers.
