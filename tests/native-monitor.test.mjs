import test from "node:test";
import assert from "node:assert/strict";
import { createNativeMonitorSnapshot, SUPPORTED_NATIVE_CHAINS } from "../monitor/native-monitor.mjs";

test("Bitcoin activity-only scans never create a fraud alert", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "addressValid", label: "Address validity", value: true, severity: "info" },
    { key: "confirmedTransactions", label: "Confirmed transactions", value: 12, severity: "info" }
  ]});
  assert.equal(snapshot.shouldAlert, false);
  assert.equal(snapshot.fingerprint, "");
  assert.equal(snapshot.alertSignals.length, 0);
});

test("native medium and high findings become alert signals", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "mintable", label: "Minting enabled", value: true, severity: "medium" },
    { key: "providerTokenLevel", label: "TRONSCAN token level", value: 4, severity: "critical" },
    { key: "proxy", label: "Proxy contract", value: false, severity: "info" }
  ]});
  assert.equal(snapshot.alertSignals.length, 2);
  assert.ok(snapshot.fingerprint.includes("Minting enabled:MEDIUM"));
  assert.ok(snapshot.fingerprint.includes("TRONSCAN token level:CRITICAL"));
  assert.equal(snapshot.shouldAlert, true);
});

test("identical native findings are deduplicated and changed findings alert again", () => {
  const scan = { signals: [{ key: "freezeAuthority", label: "Freeze authority present", value: true, severity: "medium" }] };
  const first = createNativeMonitorSnapshot(scan);
  const same = createNativeMonitorSnapshot(scan, { fingerprint: first.fingerprint });
  const changed = createNativeMonitorSnapshot({ signals: [
    { key: "freezeAuthority", label: "Freeze authority present", value: true, severity: "medium" },
    { key: "mintAuthority", label: "Mint authority present", value: true, severity: "medium" }
  ]}, { fingerprint: first.fingerprint });
  assert.equal(same.shouldAlert, false);
  assert.equal(changed.shouldAlert, true);
});

test("TRON liquidity is preserved for monitoring state", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "liquidityUsd", label: "Reported Sun liquidity (USD)", value: 12345, severity: "info" }
  ]});
  assert.equal(snapshot.liquidity, 12345);
  assert.equal(snapshot.shouldAlert, false);
});

test("TRON not-listed status clears the liquidity baseline and suppresses false drop alerts", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "dexListed", label: "Listed on Sun.io", value: false, severity: "info" },
    { key: "liquidityUsd", label: "Reported Sun liquidity (USD)", value: 0, severity: "info" }
  ]}, { liquidity: 12000, fingerprint: "" });
  assert.equal(snapshot.liquidity, null);
  assert.equal(snapshot.liquidityBaselineReset, true);
  assert.equal(snapshot.shouldAlert, false);
  assert.equal(snapshot.fingerprint, "");
});

test("TRON listed status keeps valid liquidity eligible for decline monitoring", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "dexListed", label: "Listed on Sun.io", value: true, severity: "info" },
    { key: "liquidityUsd", label: "Reported Sun liquidity (USD)", value: 600, severity: "info" }
  ]}, { liquidity: 1000, fingerprint: "" });
  assert.equal(snapshot.liquidity, 600);
  assert.equal(snapshot.liquidityBaselineReset, false);
  assert.match(snapshot.fingerprint, /DEX liquidity dropped 40.00%/);
});

test("native liquidity decline of 30 percent or more triggers an alert", () => {
  const snapshot = createNativeMonitorSnapshot({ signals: [
    { key: "liquidityUsd", label: "Reported Sun liquidity (USD)", value: 600, severity: "info" }
  ]}, { liquidity: 1000, fingerprint: "" });
  assert.equal(snapshot.shouldAlert, true);
  assert.match(snapshot.fingerprint, /DEX liquidity dropped 40.00%/);
});


test("native monitor supports all eleven non-EVM network adapters", () => {
  assert.deepEqual([...SUPPORTED_NATIVE_CHAINS].sort(), [
    "aptos", "bitcoin", "cardano", "cosmos-hub", "near", "polkadot",
    "solana", "sui", "ton", "tron", "xrpl"
  ]);
});

test("invalid native liquidity values never trigger false drop alerts", () => {
  for (const value of [-1, Infinity, -Infinity, NaN, "600"]) {
    const snapshot = createNativeMonitorSnapshot({ signals: [
      { key: "liquidityUsd", label: "Reported Sun liquidity (USD)", value, severity: "info" }
    ]}, { liquidity: 1000, fingerprint: "" });
    assert.equal(snapshot.liquidity, null, String(value));
    assert.equal(snapshot.shouldAlert, false, String(value));
    assert.equal(snapshot.fingerprint, "", String(value));
  }
});
