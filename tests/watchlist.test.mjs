import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWatchlistEntry, addWatchlistEntry, removeWatchlistEntry, MAX_WATCHLIST_ITEMS } from "../worker/watchlist.mjs";

test("normalizes EVM watchlist entries and deduplicates by network plus address", () => {
  const entry = normalizeWatchlistEntry({ chainId: "1", address: "0x0000000000000000000000000000000000000001", label: "Example" });
  assert.equal(entry.kind, "evm");
  assert.equal(entry.chainId, "1");
  assert.equal(entry.label, "Example");
  const added = addWatchlistEntry([], entry);
  assert.equal(added.added, true);
  assert.equal(addWatchlistEntry(added.items, entry).added, false);
});

test("normalizes supported native-chain assets", () => {
  const tron = normalizeWatchlistEntry({ chain: "tron", address: "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn" });
  const btc = normalizeWatchlistEntry({ chain: "bitcoin", address: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT" });
  const ton = normalizeWatchlistEntry({ chain: "ton", address: "0:" + "a".repeat(64) });
  const sol = normalizeWatchlistEntry({ chain: "solana", address: "So11111111111111111111111111111111111111112" });
  const xrpl = normalizeWatchlistEntry({ chain: "xrpl", address: "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn:USD" });
  const sui = normalizeWatchlistEntry({ chain: "sui", address: "0x2::sui::SUI" });
  assert.deepEqual([tron.chain, btc.chain, ton.chain, sol.chain, xrpl.chain, sui.chain], ["tron","bitcoin","ton","solana","xrpl","sui"]);
});

test("rejects malformed or unsupported addresses and chains", () => {
  assert.throws(() => normalizeWatchlistEntry({ chain: "tron", address: "0x1234" }));
  assert.throws(() => normalizeWatchlistEntry({ chain: "bitcoin", address: "not-an-address" }));
  assert.throws(() => normalizeWatchlistEntry({ chainId: "999", address: "0x0000000000000000000000000000000000000001" }));
  assert.throws(() => normalizeWatchlistEntry({ chain: "sui", address: "0xabc" }));
});

test("enforces the per-user five-asset limit and supports removal", () => {
  let list = [];
  for (let i=1;i<=MAX_WATCHLIST_ITEMS;i++) {
    const entry = normalizeWatchlistEntry({ chainId: "1", address: "0x" + String(i).padStart(40,"0") });
    list = addWatchlistEntry(list, entry).items;
  }
  assert.equal(list.length, 5);
  const extra = normalizeWatchlistEntry({ chainId: "56", address: "0x" + "f".repeat(40) });
  assert.throws(() => addWatchlistEntry(list, extra), /limit/);
  const removed = removeWatchlistEntry(list, list[0].id);
  assert.equal(removed.length, 4);
  assert.ok(!removed.some(item => item.id === list[0].id));
});

test("case-sensitive base58 addresses remain distinct while bech32 addresses canonicalize", () => {
  const solUpper = normalizeWatchlistEntry({ chain: "solana", address: "So11111111111111111111111111111111111111112" });
  const solLower = normalizeWatchlistEntry({ chain: "solana", address: "so11111111111111111111111111111111111111112" });
  assert.notEqual(solUpper.id, solLower.id);
  const btcLower = normalizeWatchlistEntry({ chain: "bitcoin", address: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh" });
  const btcUpper = normalizeWatchlistEntry({ chain: "bitcoin", address: "BC1QXY2KGDYGJRSQTZQ2N0YRF2493P83KKFJHX0WLH" });
  assert.equal(btcLower.id, btcUpper.id);
});
