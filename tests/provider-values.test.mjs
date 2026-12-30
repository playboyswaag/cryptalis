import test from "node:test";
import assert from "node:assert/strict";
import { parseProviderFlag, parseProviderNumber, parseTaxPercent, isExplicitlyNotInDex } from "../monitor/provider-values.mjs";

test("provider flag parser matches scanner true/false semantics and preserves unknown values", () => {
  for (const value of [true, 1, "1", "true", " TRUE ", "yes", " YES "]) {
    assert.equal(parseProviderFlag(value), true, String(value));
  }
  for (const value of [false, 0, "0", "false", " FALSE ", "no", " NO "]) {
    assert.equal(parseProviderFlag(value), false, String(value));
  }
  for (const value of [null, undefined, "", "maybe", "0.0", "off", [], {}]) {
    assert.equal(parseProviderFlag(value), null, String(value));
  }
});

test("provider number parser accepts finite numbers and strict decimal strings", () => {
  assert.equal(parseProviderNumber(12), 12);
  assert.equal(parseProviderNumber(" 1.25e2 "), 125);
  assert.equal(parseProviderNumber("0"), 0);
});

test("provider number parser keeps malformed and coercible non-numbers unknown", () => {
  for (const value of [true, false, [], {}, "", "   ", "0x10", "Infinity", "NaN", "1abc", null, undefined]) {
    assert.equal(parseProviderNumber(value), null, String(value));
  }
  assert.equal(parseProviderNumber(-1), -1);
});

test("tax parser accepts documented fractional and percentage representations", () => {
  assert.equal(parseTaxPercent(0.25), 25);
  assert.equal(parseTaxPercent("0.25"), 25);
  assert.equal(parseTaxPercent("25"), 25);
  assert.equal(parseTaxPercent(100), 100);
});

test("tax parser rejects negative, over-100, malformed, and boolean values", () => {
  for (const value of [-0.01, "-1", 100.01, "101", true, false, " ", "0x10", [], {}]) {
    assert.equal(parseTaxPercent(value), null, String(value));
  }
});


test("DEX liquidity sum requires every returned pool value to be valid", async () => {
  const { sumDexLiquidity } = await import("../monitor/provider-values.mjs");
  assert.equal(sumDexLiquidity([{ liquidity: "50000" }, { liquidity: "125.5" }]), 50125.5);
  for (const pools of [
    [{ liquidity: "50000" }, { liquidity: " " }],
    [{ liquidity: 50000 }, { liquidity: true }],
    [{ liquidity: 50000 }, { liquidity: -1 }],
    [{ liquidity: 50000 }, null],
    [],
    null
  ]) assert.equal(sumDexLiquidity(pools), null);
});

test("DEX liquidity remains unknown when GoPlus explicitly says the token is not in a DEX", async () => {
  const { sumDexLiquidity } = await import("../monitor/provider-values.mjs");
  const pools = [{ liquidity: "50000" }];
  for (const notInDex of [false, 0, "0", "false", "FALSE", " no "]) {
    assert.equal(isExplicitlyNotInDex(notInDex), true);
    assert.equal(sumDexLiquidity(pools, notInDex), null);
  }
  for (const unknown of [undefined, null, "", "unknown", true, 1, "1", "0.0", "off"]) {
    assert.equal(isExplicitlyNotInDex(unknown), false);
  }
  assert.equal(sumDexLiquidity(pools, true), 50000);
  assert.equal(sumDexLiquidity(pools, "1"), 50000);
  assert.equal(sumDexLiquidity(pools, undefined), 50000,
    "unknown DEX status follows the scanner's existing pool-data fallback");
});

test("DEX liquidity sum does not overflow to infinity", async () => {
  const { sumDexLiquidity } = await import("../monitor/provider-values.mjs");
  assert.equal(sumDexLiquidity([{ liquidity: 1e308 }, { liquidity: 1e308 }]), null);
});
