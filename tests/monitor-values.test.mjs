import test from "node:test";
import assert from "node:assert/strict";
import {
  monitorFlag,
  monitorNumber,
  monitorTaxPercent,
  nativeLiquidityValue,
  nextLiquidityBaseline,
  maxCompleteShare,
  sumCompleteDexLiquidity
} from "../worker/monitor-values.mjs";

test("monitor flags distinguish explicit true, false, and unknown values", () => {
  for (const value of [true, 1, "1", "true", " YES "]) assert.equal(monitorFlag(value), true);
  for (const value of [false, 0, "0", "false", "FALSE", " no "]) assert.equal(monitorFlag(value), false);
  for (const value of [null, undefined, "", "maybe", "0.0", "off", {}, []]) assert.equal(monitorFlag(value), null);
});

test("personal monitor numeric parser rejects coercible malformed values", () => {
  assert.equal(monitorNumber(12), 12);
  assert.equal(monitorNumber(" 1.25e2 "), 125);
  assert.equal(monitorNumber("0"), 0);
  for (const value of [true, false, [], {}, "", "   ", "0x10", "Infinity", "NaN", "1abc", null, undefined]) {
    assert.equal(monitorNumber(value), null, String(value));
  }
});

test("holder concentration is withheld when any eligible holder percentage is incomplete", () => {
  assert.equal(maxCompleteShare(["0.85", "0.05"]), 0.85);
  for (const values of [
    ["0.85", " "],
    ["0.05", true],
    ["0.05", "-0.1"],
    ["0.05", "1.01"],
    [],
    null
  ]) assert.equal(maxCompleteShare(values), null);
});

test("DEX liquidity is summed only when every returned pool is valid", () => {
  assert.equal(sumCompleteDexLiquidity([{ liquidity: "50000" }, { liquidity: "125.5" }]), 50125.5);
  for (const pools of [
    [{ liquidity: "50000" }, { liquidity: " " }],
    [{ liquidity: 50000 }, { liquidity: true }],
    [{ liquidity: 50000 }, { liquidity: -1 }],
    [{ liquidity: 50000 }, null],
    [],
    null
  ]) assert.equal(sumCompleteDexLiquidity(pools), null);
});

test("DEX liquidity aggregate rejects numeric overflow", () => {
  assert.equal(sumCompleteDexLiquidity([{ liquidity: 1e308 }, { liquidity: 1e308 }]), null);
});

test("personal monitor tax parser accepts supported fractions and percentages", () => {
  assert.equal(monitorTaxPercent(0.25), 25);
  assert.equal(monitorTaxPercent("0.25"), 25);
  assert.equal(monitorTaxPercent("25"), 25);
  assert.equal(monitorTaxPercent(100), 100);
  assert.equal(monitorTaxPercent("0"), 0);
});

test("personal monitor tax parser rejects negative, over-range, and malformed values", () => {
  for (const value of [-0.01, "-1", 100.01, "101", 1000, true, false, " ", "0x10", [], {}, null, undefined]) {
    assert.equal(monitorTaxPercent(value), null, String(value));
  }
});

test("native liquidity reader accepts only finite non-negative numeric values", () => {
  assert.equal(nativeLiquidityValue([{ key: "liquidityUsd", value: 123.45 }]), 123.45);
  assert.equal(nativeLiquidityValue([{ key: "liquidityUsd", value: 0 }]), 0);
  for (const value of [-1, Infinity, -Infinity, NaN, "123.45", true, null, undefined]) {
    assert.equal(nativeLiquidityValue([{ key: "liquidityUsd", value }]), null, String(value));
  }
  assert.equal(nativeLiquidityValue([{ key: "other", value: 123 }]), null);
  assert.equal(nativeLiquidityValue(null), null);
});

test("liquidity baselines reset after missing or malformed samples", () => {
  assert.equal(nextLiquidityBaseline(600), 600);
  assert.equal(nextLiquidityBaseline(0), 0);
  for (const value of [null, undefined, "600", -1, Infinity, NaN, true]) {
    assert.equal(nextLiquidityBaseline(value), null, String(value));
  }
  assert.equal(nextLiquidityBaseline(600, true), null, "an explicit no-DEX result clears the baseline");
});
