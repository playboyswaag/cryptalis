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

test("malformed numeric provider values remain unknown instead of becoming zero", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    buy_tax: " ",
    sell_tax: "0x1",
    transfer_tax: true,
    holders: [{ percent: " " }],
    owner_percent: "0x1",
    creator_percent: false,
    dex: [{ liquidity: "  " }]
  });
  assert.equal(result.buyTax, null);
  assert.equal(result.sellTax, null);
  assert.equal(result.transferTax, null);
  assert.equal(result.holderConcentration, null);
  assert.equal(result.dexLiquidity, null);
  for (const key of ["buyTax", "sellTax", "transferTax", "holderConcentration", "dexLiquidity"]) {
    assert.equal(result.indicators.find(item => item.key === key).weight, 0);
  }
});

test("DEX liquidity is unknown when any returned pool liquidity is malformed", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    dex: [{ liquidity: "50000" }, { liquidity: " " }]
  });
  assert.equal(result.dexLiquidity, null);
  assert.equal(result.indicators.find(item => item.key === "dexLiquidity").value, null);
  assert.equal(result.indicators.find(item => item.key === "dexLiquidity").weight, 0);
});

test("valid decimal and scientific numeric strings remain parseable", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    buy_tax: "0.05",
    sell_tax: "5e-2",
    holders: [{ percent: "0.85" }],
    dex: [{ liquidity: "1.25e4" }]
  });
  assert.equal(result.buyTax, 0.05);
  assert.equal(result.sellTax, 0.05);
  assert.equal(result.holderConcentration, 0.85);
  assert.equal(result.dexLiquidity, 12500);
});

test("holder concentration uses the largest eligible holder, not the sum", () => {
  const holders = Array.from({ length: 10 }, () => ({ percent: "0.1" }));
  const result = analyzeToken({ is_in_dex: "0", holders });
  assert.equal(result.holderConcentration, 0.1);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").weight, 0);
});

test("holder concentration is unknown when any eligible holder percentage is malformed", () => {
  const result = analyzeToken({
    is_in_dex: "0",
    owner_percent: "0.95",
    holders: [{ percent: " " }, { percent: "0.05" }]
  });
  assert.equal(result.holderConcentration, null);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").value, null);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").weight, 0);
});

test("holder concentration is unknown when an eligible holder lock status is missing", () => {
  const result = analyzeToken({
    is_in_dex: "0",
    owner_percent: "0.95",
    holders: [
      { is_locked: false, percent: "0.05" },
      { is_locked: "unknown", percent: "0.9" }
    ]
  });
  assert.equal(result.holderConcentration, null);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").value, null);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").weight, 0);
});

test("LP locked share is unknown when any holder lock status is missing", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    lp_total_supply: "100",
    lp_holders: [
      { is_locked: true, percent: "0.5" },
      { percent: "0.1" }
    ]
  });
  assert.equal(result.lpLockedShare, null);
  assert.equal(result.indicators.find(x => x.key === "lpLockedShare").value, null);
});

test("LP locked share is unknown when one locked detail amount is malformed", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    lp_total_supply: "100",
    lp_holders: [
      { is_locked: true, percent: "0.5", locked_detail: [{ amount: "20", end_time: "9999999999" }] },
      { is_locked: true, percent: "0.2", locked_detail: [{ amount: " ", end_time: "9999999999" }] }
    ]
  });
  assert.equal(result.lpLockedShare, null);
  assert.equal(result.indicators.find(x => x.key === "lpLockedShare").value, null);
  assert.equal(result.lpNextUnlock, null);
});

test("LP locked share uses complete active lock details and excludes expired locks", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    lp_total_supply: "100",
    lp_holders: [
      { is_locked: true, percent: "0.9", locked_detail: [
        { amount: "20", end_time: "9999999999" },
        { amount: "30", end_time: "1" }
      ] },
      { is_locked: false, percent: "0.1" }
    ]
  });
  assert.equal(result.lpLockedShare, 0.2);
  assert.equal(result.lpNextUnlock, 9999999999);
});

test("LP concentration is unknown when an eligible LP holder percentage is malformed", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    lp_holders: [
      { is_locked: false, percent: " " },
      { is_locked: false, percent: "0.05" }
    ]
  });
  assert.equal(result.lpConcentration, null);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").value, null);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").weight, 0);
});

test("LP concentration is unknown when any candidate holder lock status is unknown", () => {
  const result = analyzeToken({
    is_in_dex: "1",
    lp_holders: [
      { is_locked: false, percent: "0.05" },
      { is_locked: "maybe", percent: "0.95" }
    ]
  });
  assert.equal(result.lpConcentration, null);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").value, null);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").weight, 0);
});

test("holder concentration does not fall back when all returned rows are excluded", () => {
  const result = analyzeToken({
    is_in_dex: "0",
    owner_percent: "0.95",
    creator_percent: "0.9",
    holders: [
      { percent: "0.4", tag: "Uniswap V2" },
      { percent: "0.3", tag: "vesting contract" }
    ]
  });
  assert.equal(result.holderConcentration, null);
  assert.equal(result.indicators.find(x => x.key === "holderConcentration").value, null);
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
  assert.doesNotThrow(() => new vm.Script(scripts.at(-1)[1]));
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
  assert.ok(result.indicators.find(x => x.key === "buyTax").weight > 0);
  assert.equal(result.lpConcentration, 0.9);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").value, null);
  assert.equal(result.indicators.find(x => x.key === "lpConcentration").weight, 0);
  assert.ok(result.total < result.indicators.length);
  // Tax fields are still observed inputs even when DEX-only scoring is suppressed.
  assert.equal(result.known, 3);
  assert.equal(result.total, 22);
  assert.equal(result.coverage, 14);
});
test("optional enrichment gaps do not suppress a complete core security assessment", () => {
  const result = analyzeToken({
    is_honeypot: "0",
    cannot_buy: "0",
    cannot_sell_all: "0",
    is_open_source: "1",
    is_proxy: "0",
    is_mintable: "0",
    is_blacklisted: "0",
    hidden_owner: "0",
    buy_tax: "0",
    sell_tax: "0",
    transfer_tax: "0",
    slippage_modifiable: "0",
    transfer_pausable: "0",
    can_take_back_ownership: "0",
    owner_change_balance: "0",
    selfdestruct: "0",
    external_call: "0",
    is_in_dex: "1",
    holders: [{ percent: "0.1" }],
    dex: [{ liquidity: 100000 }],
    is_anti_whale: "0",
    anti_whale_modifiable: "0",
    trading_cooldown: "0",
    personal_slippage_modifiable: "0",
    fake_token: "0",
    honeypot_with_same_creator: "0",
    gas_abuse: "0"
  });
  assert.equal(result.coverage, 100);
  assert.equal(result.known, 27);
  assert.equal(result.total, 27);
  for (const key of ["creatorHistory", "ownerHistory", "lpLockedShare", "lpConcentration", "lpNextUnlock", "liquidityTrend"]) {
    assert.equal(result.indicators.find(item => item.key === key).value, null);
  }
});

test("closed-source contracts are not penalized in coverage for checks GoPlus omits by design", () => {
  const result = analyzeToken({
    is_open_source: "0",
    is_in_dex: "0",
    cannot_buy: "0",
    holders: [{ percent: "0.12" }],
    fake_token: { value: "0" },
    honeypot_with_same_creator: "0",
    gas_abuse: "0"
  });
  assert.equal(result.coverage, 100);
  assert.equal(result.known, 7);
  assert.equal(result.total, 7);
  assert.equal(result.score, 25);
  assert.equal(result.critical, false);
  assert.ok(result.indicators.find(x => x.key === "honeypot").value === null);
});

test("GoPlus omitted fake-token and gas-abuse flags mean no evidence, not missing coverage", () => {
  const result = analyzeToken({
    is_open_source: "1",
    is_in_dex: "0",
    is_honeypot: "0",
    cannot_buy: "0",
    cannot_sell_all: "0",
    fake_token: undefined,
    gas_abuse: undefined
  });
  assert.equal(result.indicators.find(x => x.key === "fakeToken").value, false);
  assert.equal(result.indicators.find(x => x.key === "gasAbuse").value, false);
  assert.equal(result.indicators.find(x => x.key === "fakeToken").weight, 0);
  assert.equal(result.indicators.find(x => x.key === "gasAbuse").weight, 0);
});

test("explicit GoPlus fake-token and gas-abuse flags remain positive findings", () => {
  const result = analyzeToken({
    is_open_source: "1",
    fake_token: { value: "1" },
    gas_abuse: "1"
  });
  assert.equal(result.indicators.find(x => x.key === "fakeToken").value, true);
  assert.equal(result.indicators.find(x => x.key === "gasAbuse").value, true);
  assert.equal(result.indicators.find(x => x.key === "fakeToken").weight, 50);
  assert.equal(result.indicators.find(x => x.key === "gasAbuse").weight, 35);
});
