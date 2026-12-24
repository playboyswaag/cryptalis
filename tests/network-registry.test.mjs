import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const registry = JSON.parse(fs.readFileSync(new URL("../networks/registry.json", import.meta.url), "utf8"));

test("multichain registry has unique network identifiers", () => {
  const ids = registry.networks.map(network => network.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 20);
});

test("the nine existing EVM GoPlus networks are the only available entries", () => {
  const available = registry.networks.filter(network => network.status === "available");
  assert.equal(available.length, 9);
  assert.ok(available.every(network => network.family === "EVM" && network.adapter === "evm-goplus"));
  assert.ok(registry.networks.filter(network => network.family === "EVM").every(network => available.includes(network)));
});

test("planned non-EVM networks have chain-native adapters and no EVM chain IDs", () => {
  const planned = registry.networks.filter(network => network.status === "planned");
  assert.equal(planned.length, 11);
  assert.ok(planned.every(network => !network.chainId && network.adapter !== "evm-goplus"));
  for (const id of ["tron", "bitcoin", "solana", "ton", "sui"]) {
    assert.ok(planned.some(network => network.id === id), id + " must remain on the roadmap");
  }
});

test("module groups account for every network exactly once", () => {
  const grouped = registry.modules.flatMap(module => module.networks);
  assert.equal(grouped.length, registry.networks.length);
  assert.equal(new Set(grouped).size, registry.networks.length);
  assert.deepEqual([...grouped].sort(), registry.networks.map(network => network.id).sort());
});
