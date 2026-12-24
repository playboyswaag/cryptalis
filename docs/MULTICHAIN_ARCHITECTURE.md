# CRYPTALIS multichain architecture

## Product target

The recovered roadmap names 20 networks and sets a stretch target of approximately 22. The two remaining network slots are deliberately not guessed: they should be selected only after evaluating data-provider coverage, security-signal quality, operating cost, and licensing.

## Scanner modules

- **EVM Scanner** — currently available for Ethereum, BNB Chain, Polygon, Arbitrum, Base, Optimism, Avalanche, zkSync Era, and Linea. The existing GoPlus token-security adapter is EVM-specific.
- **TRON Scanner** — planned as a separate TRON-native adapter. EVM contract addresses and GoPlus chain IDs must never be reused for TRON.
- **Non-EVM Scanner** — planned adapters for Bitcoin, Solana, TON, Sui, Aptos, Cosmos Hub, NEAR, Polkadot, Cardano, and XRP Ledger.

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

The machine-readable registry in `networks/registry.json` is a roadmap/catalog, not a claim that all listed networks are already scannable. Only the nine EVM entries are currently wired to the existing scanner. TRON and all non-EVM entries remain planned.
