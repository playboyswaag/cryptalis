import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("function parseFlag(value)");
const end = html.indexOf("function showError(message)", start);
assert.ok(start >= 0 && end > start, "risk engine source boundaries must exist");
const engineSource = html.slice(start, end);
const context = { Date, Math, Object, Array, Set, String, Number };
vm.createContext(context);
vm.runInContext("function t(key){ return key; }\n" + engineSource + "\nglobalThis.analyzeToken = analyzeToken;", context);
const analyzeToken = context.analyzeToken;

test("holder concentration uses the largest eligible holder, not the sum", () => {
  const holders = Array.from({ length: 10 }, () => ({ percent: "0.1" }));
  const result = analyzeToken({ is_in_dex: "0", holders });
  assert.equal(result.holderConcentration, 0.1);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").weight, 0);
});

test("a genuinely dominant holder receives concentration risk", () => {
  const result = analyzeToken({ is_in_dex: "0", holders: [{ percent: "0.85" }, { percent: "0.05" }] });
  assert.equal(result.holderConcentration, 0.85);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").weight, 25);
});

test("confirmed honeypot is critical even with incomplete data", () => {
  const result = analyzeToken({ is_honeypot: "1" });
  assert.equal(result.critical, true);
  assert.ok(result.score >= 60);
  assert.ok(result.coverage < 80);
});

test("confirmed buy restriction is critical even with incomplete data", () => {
  const result = analyzeToken({ cannot_buy: "1" });
  assert.equal(result.critical, true);
  assert.ok(result.score >= 60);
  assert.ok(result.coverage < 80);
});

test("missing security fields remain unknown and do not become a clean bill of health", () => {
  const result = analyzeToken({});
  assert.equal(result.critical, false);
  assert.ok(result.coverage < 80);
  assert.ok(result.known < 11);
});

test("administrative capabilities alone do not add fraud points", () => {
  const result = analyzeToken({ is_in_dex: "0", is_proxy: "1", is_mintable: "1", is_blacklisted: "1" });
  assert.equal(result.score, 0);
  for (const key of ["proxy", "mintable", "blacklist"]) {
    assert.equal(result.indicators.find(x => x.key === key).weight, 0);
  }
});

test("the complete embedded frontend script parses", () => {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, "frontend script must exist");
  assert.doesNotThrow(() => new Function(scripts.at(-1)[1]));
});

test("DEX-only taxes and LP metrics do not affect non-DEX asset scores", () => {
  const result = analyzeToken({
    is_in_dex: "0",
    buy_tax: "0.9",
    sell_tax: "0.9",
    transfer_tax: "0.9",
    dex: [{ liquidity: 5000 }],
    lp_holders: [{ is_locked: false, percent: "0.9", tag: "" }]
  });
  assert.equal(result.score, 0);
  for (const key of ["buyTax","sellTax","transferTax","dexLiquidity","lpConcentration"]) {
    assert.ok(!result.indicators.find(x => x.key === key) || !result.indicators.find(x => x.key === key).value || result.indicators.find(x => x.key === key).weight > 0);
  }
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").value, 0.9);
});
