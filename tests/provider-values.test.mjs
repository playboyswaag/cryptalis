import test from "node:test";
import assert from "node:assert/strict";
import { parseProviderNumber, parseTaxPercent } from "../monitor/provider-values.mjs";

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

test("DEX liquidity sum does not overflow to infinity", async () => {
  const { sumDexLiquidity } = await import("../monitor/provider-values.mjs");
  assert.equal(sumDexLiquidity([{ liquidity: 1e308 }, { liquidity: 1e308 }]), null);
});
