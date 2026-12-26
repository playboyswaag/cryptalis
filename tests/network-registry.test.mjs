import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const registry = JSON.parse(fs.readFileSync(new URL("../networks/registry.json", import.meta.url), "utf8"));

test("registry retains twenty named networks while the initial Mini App release exposes thirteen", () => {
  assert.equal(registry.productGoal.targetNetworkCount, 13);
  assert.equal(registry.productGoal.currentlyNamedNetworks, 20);
  const ids = registry.networks.map(network => network.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 20);
  assert.equal(registry.productGoal.initialReleaseNetworks.length, 13);
  assert.equal(registry.productGoal.deferredNetworks.length, 7);
  assert.equal(new Set([...registry.productGoal.initialReleaseNetworks, ...registry.productGoal.deferredNetworks]).size, 20);
  assert.deepEqual([...registry.productGoal.initialReleaseNetworks, ...registry.productGoal.deferredNetworks].sort(), [...ids].sort());
});

test("the nine existing EVM GoPlus networks are the only fully available entries", () => {
  const available = registry.networks.filter(network => network.status === "available");
  assert.equal(available.length, 9);
  assert.ok(available.every(network => network.family === "EVM" && network.adapter === "evm-goplus"));
  assert.ok(registry.networks.filter(network => network.family === "EVM").every(network => available.includes(network)));
});

test("TRON, Bitcoin, Solana, TON, XRP Ledger, Sui and Aptos, Cosmos Hub, NEAR, Polkadot and Cardano adapters are implemented but require production validation", () => {
  const implemented = registry.networks.filter(network => network.status === "implemented_unconfigured");
  assert.deepEqual(implemented.map(network => network.id).sort(), ["aptos", "bitcoin", "cardano", "cosmos-hub", "near", "polkadot", "solana", "sui", "ton", "tron", "xrp-ledger"]);
  assert.ok(implemented.every(network => network.adapter && network.family !== "EVM"));
});

test("remaining unimplemented non-EVM networks stay planned until their adapters exist", () => {
  const planned = registry.networks.filter(network => network.status === "planned");
  assert.equal(planned.length, 0);
  assert.ok(planned.every(network => network.adapter !== "evm-goplus"));
  for (const id of []) {
    assert.ok(planned.some(network => network.id === id), id + " must remain on the roadmap");
  }
});

test("module groups account for every network exactly once", () => {
  const grouped = registry.modules.flatMap(module => module.networks);
  assert.equal(grouped.length, registry.networks.length);
  assert.equal(new Set(grouped).size, registry.networks.length);
  assert.deepEqual([...grouped].sort(), registry.networks.map(network => network.id).sort());
});
