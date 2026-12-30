import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const BOT_TOKEN = "123456:unit-test-token";
const enc = new TextEncoder();

async function makeInitData(userId = 987654321, authDate = Math.floor(Date.now() / 1000), extraFields = []) {
  const values = new URLSearchParams({
    auth_date: String(authDate),
    query_id: "AAE-unit-test",
    user: JSON.stringify({ id: userId, first_name: "Test" })
  });
  for (const [key, value] of extraFields) values.append(key, value);
  const check = [...values.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => k + "=" + v).join("\n");
  const key0 = await crypto.subtle.importKey("raw", enc.encode(BOT_TOKEN), { name:"HMAC", hash:"SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", key0, enc.encode("WebAppData"));
  const key = await crypto.subtle.importKey("raw", secret, { name:"HMAC", hash:"SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(check)));
  values.set("hash", [...signature].map(b => b.toString(16).padStart(2,"0")).join(""));
  return values.toString();
}

function createEnv() {
  const store = new Map();
  return {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    },
    store
  };
}

async function post(path, body, env) {
  const request = new Request("https://cryptalis.test" + path, {
    method: "POST",
    headers: { "content-type": "application/json", Origin: "https://playboyswaag.github.io" },
    body: JSON.stringify(body)
  });
  const response = await worker.fetch(request, env);
  return { status: response.status, data: await response.json() };
}

test("Telegram /test and /notify process every subscriber across paginated KV results", async () => {
  const store = new Map([
    ["subscriber:101", JSON.stringify({ chatId: "101", language: "en" })],
    ["subscriber:202", JSON.stringify({ chatId: "202", language: "ru" })],
    ["subscriber:303", JSON.stringify({ chatId: "303", language: "de" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    MONITOR_SECRET: "unit-monitor-secret",
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000, cursor } = {}) {
        const all = [...store.keys()].filter(key => key.startsWith(prefix)).sort();
        const offset = cursor ? Number(cursor) : 0;
        const keys = all.slice(offset, offset + Math.min(limit, 1)).map(name => ({ name }));
        const next = offset + keys.length;
        return { keys, list_complete: next >= all.length, ...(next < all.length ? { cursor: String(next) } : {}) };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  const delivered = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.telegram.org")) {
      delivered.push(JSON.parse(init.body).chat_id);
      return new Response(JSON.stringify({ ok: true, result: { message_id: delivered.length } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  async function authorizedPost(path, body = {}) {
    const request = new Request("https://cryptalis.test" + path, {
      method: "POST",
      headers: { "content-type": "application/json", "Authorization": "Bearer unit-monitor-secret", Origin: "https://playboyswaag.github.io" },
      body: JSON.stringify(body)
    });
    const response = await worker.fetch(request, env);
    return { status: response.status, data: await response.json() };
  }
  try {
    const testResult = await authorizedPost("/test");
    assert.equal(testResult.status, 200);
    assert.equal(testResult.data.sent, 3);
    assert.deepEqual(delivered, ["101", "202", "303"]);

    delivered.length = 0;
    const notifyResult = await authorizedPost("/notify", {
      label: "Test token", chainId: "1", address: "0x" + "ab".repeat(20),
      signals: [{ name: "Honeypot detected", level: "HIGH" }]
    });
    assert.equal(notifyResult.status, 200);
    assert.equal(notifyResult.data.sent, 3);
    assert.deepEqual(delivered, ["101", "202", "303"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("watchlist endpoints reject missing or forged Telegram initData", async () => {
  const env = createEnv();
  const result = await post("/watchlist/list", { initData: "auth_date=1&hash=invalid" }, env);
  assert.equal(result.status, 401);
  assert.equal(result.data.error, "Valid Telegram Mini App session required");
});

test("Telegram initData rejects duplicate optional fields even with a valid signature", async () => {
  const env = createEnv();
  const initData = await makeInitData(987654321, Math.floor(Date.now() / 1000), [["query_id", "duplicate-query"]]);
  const result = await post("/watchlist/list", { initData }, env);
  assert.equal(result.status, 401);
  assert.equal(result.data.error, "Valid Telegram Mini App session required");
});

test("authenticated user can add, list, deduplicate and remove an EVM asset", async () => {
  const env = createEnv();
  const initData = await makeInitData();
  const address = "0x" + "ab".repeat(20);
  const first = await post("/watchlist/add", { initData, chainId: "1", address, label: "Example token", language: "ru" }, env);
  assert.equal(first.status, 200);
  assert.equal(first.data.added, true);
  assert.equal(first.data.items.length, 1);
  assert.equal(env.store.get("subscriber:987654321") !== undefined, true);

  const duplicate = await post("/watchlist/add", { initData, chainId: "1", address: address.toUpperCase().replace("0X","0x") }, env);
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.added, false);
  assert.equal(duplicate.data.items.length, 1);

  const listed = await post("/watchlist/list", { initData }, env);
  assert.equal(listed.status, 200);
  assert.equal(listed.data.items[0].label, "Example token");

  const removed = await post("/watchlist/remove", { initData, id: listed.data.items[0].id }, env);
  assert.equal(removed.status, 200);
  assert.equal(removed.data.items.length, 0);
});

test("authenticated user can add native-chain addresses without lowercasing base58", async () => {
  const env = createEnv();
  const initData = await makeInitData(222333444);
  const address = "So11111111111111111111111111111111111111112";
  const added = await post("/watchlist/add", { initData, chain: "solana", address }, env);
  assert.equal(added.status, 200);
  assert.equal(added.data.items[0].address, address);
  assert.ok(added.data.items[0].id.endsWith(address));
});

test("Worker enforces five assets per user and rejects invalid networks", async () => {
  const env = createEnv();
  const initData = await makeInitData(333444555);
  for (let i=1;i<=5;i++) {
    const address = "0x" + String(i).padStart(40, "0");
    const result = await post("/watchlist/add", { initData, chainId: String(i===1?1:i===2?56:i===3?137:i===4?42161:8453), address }, env);
    assert.equal(result.status, 200);
  }
  const sixth = await post("/watchlist/add", { initData, chainId: "10", address: "0x" + "f".repeat(40) }, env);
  assert.equal(sixth.status, 400);
  assert.match(sixth.data.error, /limit/i);

  const invalid = await post("/watchlist/add", { initData, chain: "sui", address: "0xabc" }, env);
  assert.equal(invalid.status, 400);
});

test("scheduled personal monitor sends localized alerts only for a user's watchlist asset", async () => {
  const store = new Map([
    ["watchlist:user:123", JSON.stringify([{
      id: "evm:1:0x" + "ab".repeat(20), kind: "evm", chain: "evm", chainId: "1",
      address: "0x" + "ab".repeat(20), label: "My token"
    }])],
    ["subscriber:123", JSON.stringify({ chatId: "123", language: "ru" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramMessage = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        ["0x" + "ab".repeat(20)]: { is_honeypot: "1", dex: [] }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramMessage = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.ok(telegramMessage);
    assert.match(telegramMessage.text, /HONEYPOT|ПРЕДУПРЕЖДЕНИЕ/i);
    assert.match(telegramMessage.text, /Honeypot обнаружен|ловушка/i);
    assert.ok([...store.keys()].some(key => key.startsWith("watchlist-state:123:")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("personal EVM monitor aligns alert labels with scanner risk weights and preserves hard-stop alerts", async () => {
  const address = "0x" + "ef".repeat(20);
  const store = new Map([
    ["watchlist:user:777", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Severity calibration token"
    }])],
    ["subscriber:777", JSON.stringify({ chatId: "777", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramMessage = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: {
          is_open_source: "0", is_in_dex: "0", is_honeypot: "1", cannot_sell_all: "1",
          slippage_modifiable: "1", owner_change_balance: "1",
          selfdestruct: "1", gas_abuse: "1", is_blacklisted: "1"
        }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramMessage = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.ok(telegramMessage);
    assert.match(telegramMessage.text, /INFO.*Selling all tokens may be restricted/);
    assert.match(telegramMessage.text, /INFO.*Trading tax can be modified/);
    assert.match(telegramMessage.text, /INFO.*Owner can change token balances/);
    assert.match(telegramMessage.text, /INFO.*Self-destruct capability detected/);
    assert.match(telegramMessage.text, /MEDIUM.*Gas abuse indicator/);
    assert.match(telegramMessage.text, /INFO.*Blacklist function detected/);
    assert.match(telegramMessage.text, /CRITICAL.*Honeypot detected/);
    assert.match(telegramMessage.text, /MEDIUM.*Source code is not verified/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("authenticated user can add an XRP Ledger issuer/currency pair", async () => {
  const env = createEnv();
  const initData = await makeInitData(7654321);
  const asset = "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn:USD";
  const added = await post("/watchlist/add", { initData, chain: "xrpl", address: asset, label: "XRPL USD" }, env);
  assert.equal(added.status, 200);
  assert.equal(added.data.items[0].chain, "xrpl");
  assert.equal(added.data.items[0].address, asset);
});

test("personal EVM monitor ignores DEX-only taxes and LP/locked holder concentration for non-DEX tokens", async () => {
  const address = "0x" + "cd".repeat(20);
  const store = new Map([
    ["watchlist:user:555", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Non-DEX token"
    }])],
    ["subscriber:555", JSON.stringify({ chatId: "555", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramCalls = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: {
          is_in_dex: "0", buy_tax: "0.9", sell_tax: "0.9",
          holders: [
            { percent: "0.95", tag: "Uniswap V2" },
            { percent: "0.9", is_locked: "1", tag: "" },
            { percent: "0.05", tag: "" }
          ],
          dex: [{ liquidity: "1000000" }]
        }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.equal(telegramCalls, 0);
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:555:"));
    assert.ok(stateKey);
    const state = JSON.parse(store.get(stateKey));
    assert.equal(state.fingerprint, "");
    assert.equal(state.liquidity, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("Telegram initData rejects expired and excessively future-dated auth timestamps", async () => {
  const env = createEnv();
  const now = Math.floor(Date.now() / 1000);
  const expired = await makeInitData(987654322, now - 86401);
  const future = await makeInitData(987654323, now + 301);
  const slightClockSkew = await makeInitData(987654324, now + 120);
  assert.equal((await post("/register", { initData: expired }, env)).status, 401);
  assert.equal((await post("/register", { initData: future }, env)).status, 401);
  assert.equal((await post("/register", { initData: slightClockSkew }, env)).status, 200);
});

test("native scan endpoint rejects missing or forged Telegram initData before provider access", async () => {
  const env = createEnv();
  const result = await post("/scan/solana", { address: "So11111111111111111111111111111111111111112" }, env);
  assert.equal(result.status, 401);
  assert.equal(result.data.error, "Valid Telegram Mini App session required");
});

test("Telegram initData rejects duplicate security fields and malformed user identities", async () => {
  const env = createEnv();
  const valid = await makeInitData(987654325);
  const duplicateHash = valid + "&hash=" + "0".repeat(64);
  const duplicateAuthDate = valid + "&auth_date=" + Math.floor(Date.now() / 1000);
  const duplicateUser = valid + "&user=" + encodeURIComponent(JSON.stringify({ id: 987654326 }));
  assert.equal((await post("/register", { initData: duplicateHash }, env)).status, 401);
  assert.equal((await post("/register", { initData: duplicateAuthDate }, env)).status, 401);
  assert.equal((await post("/register", { initData: duplicateUser }, env)).status, 401);

  const unsafeUser = await makeInitData(Number.MAX_SAFE_INTEGER + 1);
  assert.equal((await post("/register", { initData: unsafeUser }, env)).status, 401);
});


test("watchlist mutations are rate-limited per Telegram user", async () => {
  const env = createEnv();
  const userId = 987654327;
  const initData = await makeInitData(userId);
  const bucket = Math.floor(Date.now() / 300000);
  env.store.set("watchlist-rate:" + userId + ":" + bucket, "20");
  const result = await post("/watchlist/add", {
    initData,
    chainId: "1",
    address: "0x" + "ab".repeat(20)
  }, env);
  assert.equal(result.status, 429);
  assert.match(result.data.error, /limit/i);
});

test("native scan endpoint enforces per-user scan rate limit before provider access", async () => {
  const env = createEnv();
  const userId = 987654328;
  const initData = await makeInitData(userId);
  const bucket = Math.floor(Date.now() / 300000);
  env.store.set("native-scan-rate:" + userId + ":" + bucket, "12");
  const originalFetch = globalThis.fetch;
  let providerCalls = 0;
  globalThis.fetch = async () => {
    providerCalls++;
    throw new Error("Provider must not be called after rate limit");
  };
  try {
    const result = await post("/scan/solana", {
      initData,
      address: "So11111111111111111111111111111111111111112"
    }, env);
    assert.equal(result.status, 429);
    assert.match(result.data.error, /limit/i);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("scheduled personal monitor stops when watchlist KV pagination cannot advance", async () => {
  const store = new Map([
    ["watchlist:user:456", JSON.stringify([{
      id: "evm:1:0x" + "ab".repeat(20), kind: "evm", chain: "evm", chainId: "1",
      address: "0x" + "ab".repeat(20), label: "Pagination guard token"
    }])],
    ["subscriber:456", JSON.stringify({ chatId: "456", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "" } = {}) {
        return {
          keys: [...store.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })),
          list_complete: false
        };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  let providerCalls = 0;
  let logged = false;
  globalThis.fetch = async () => {
    providerCalls++;
    throw new Error("Provider must not be called after incomplete KV pagination");
  };
  console.error = () => { logged = true; };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await assert.rejects(pending, /KV list pagination did not advance/);
    assert.equal(providerCalls, 0);
    assert.equal(store.has("watchlist:scan-cursor"), false);
    assert.equal(logged, true);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});



test("scheduled personal monitor safely resets malformed or negative scan cursors", async () => {
  const address = "0x" + "ac".repeat(20);
  const originalFetch = globalThis.fetch;
  try {
    for (const cursor of ["not-a-number", "-1", "Infinity"]) {
      const store = new Map([
        ["watchlist:user:789", JSON.stringify([{
          id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
          address, label: "Cursor recovery token"
        }])],
        ["subscriber:789", JSON.stringify({ chatId: "789", language: "en" })],
        ["watchlist:scan-cursor", cursor]
      ]);
      const env = {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        SUBSCRIBERS: {
          async get(key) { return store.get(key) ?? null; },
          async put(key, value) { store.set(key, String(value)); },
          async list({ prefix = "", limit = 1000 } = {}) {
            return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
          }
        }
      };
      globalThis.fetch = async (url) => {
        if (String(url).includes("gopluslabs.io")) {
          return new Response(JSON.stringify({ code: "1", result: { [address]: { is_in_dex: "0" } } }), {
            status: 200, headers: { "content-type": "application/json" }
          });
        }
        throw new Error("Unexpected fetch " + url);
      };
      let pending;
      await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
      await pending;
      assert.equal(store.get("watchlist:scan-cursor"), "0");
      assert.ok([...store.keys()].some(key => key.startsWith("watchlist-state:789:")), "asset should still be checked for cursor " + cursor);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("scheduled personal monitor retries an alert after Telegram delivery fails", async () => {
  const address = "0x" + "de".repeat(20);
  const store = new Map([
    ["watchlist:user:654", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Delivery retry token"
    }])],
    ["subscriber:654", JSON.stringify({ chatId: "654", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramAttempts = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: { is_honeypot: "1", dex: [] }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramAttempts++;
      if (telegramAttempts === 1) {
        return new Response(JSON.stringify({ ok: false, description: "Too Many Requests: retry later" }), { status: 429 });
      }
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramAttempts } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  async function runScheduled() {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
  }
  try {
    await assert.rejects(runScheduled(), /Personal watchlist asset checks failed: 1\/1/);
    assert.equal(telegramAttempts, 1);
    assert.equal([...store.keys()].some(key => key.startsWith("watchlist-state:654:")), false,
      "failed delivery must not persist the alert fingerprint");

    await runScheduled();
    assert.equal(telegramAttempts, 2);
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:654:"));
    assert.ok(stateKey, "successful retry should persist the watchlist state");
    assert.match(JSON.parse(store.get(stateKey)).fingerprint, /Honeypot detected:CRITICAL/);

    await runScheduled();
    assert.equal(telegramAttempts, 2, "a delivered alert should not be sent again without a signal change");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("scheduled personal monitor reports partial asset failures after checking the whole batch", async () => {
  const failedAddress = "0x" + "fa".repeat(20);
  const successfulAddress = "0x" + "fb".repeat(20);
  const store = new Map([
    ["watchlist:user:852", JSON.stringify([
      { id: "evm:1:" + failedAddress, kind: "evm", chain: "evm", chainId: "1", address: failedAddress, label: "Temporarily unavailable token" },
      { id: "evm:1:" + successfulAddress, kind: "evm", chain: "evm", chainId: "1", address: successfulAddress, label: "Healthy monitor token" }
    ])],
    ["subscriber:852", JSON.stringify({ chatId: "852", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const originalWarn = console.warn;
  let telegramCalls = 0;
  let loggedError = false;
  let loggedAssetFailure = false;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("gopluslabs.io")) {
      if (target.includes(failedAddress)) return new Response("provider unavailable", { status: 503 });
      if (target.includes(successfulAddress)) {
        return new Response(JSON.stringify({ code: "1", result: {
          [successfulAddress]: { is_honeypot: "1", dex: [] }
        }}), { status: 200, headers: { "content-type": "application/json" } });
      }
    }
    if (target.includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  console.error = () => { loggedError = true; };
  console.warn = () => { loggedAssetFailure = true; };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await assert.rejects(pending, /Personal watchlist asset checks failed: 1\/2/);
    assert.equal(telegramCalls, 1, "the healthy asset should still be checked and notified");
    assert.equal(loggedError, true, "the cron-level failure should be logged");
    assert.equal(loggedAssetFailure, true, "the failed asset should be logged");
    const states = [...store.keys()].filter(key => key.startsWith("watchlist-state:852:"));
    assert.equal(states.length, 1, "only the successfully checked asset should persist state");
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
    console.warn = originalWarn;
  }
});


test("scheduled personal monitor times out a stalled Telegram send without persisting alert state", async () => {
  const address = "0x" + "ac".repeat(20);
  const store = new Map([
    ["watchlist:user:853", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Telegram timeout token"
    }])],
    ["subscriber:853", JSON.stringify({ chatId: "853", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let telegramSignal;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: { is_honeypot: "1", dex: [] }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramSignal = init.signal;
      if (telegramSignal?.aborted) throw new DOMException("Aborted", "AbortError");
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  globalThis.setTimeout = (callback, delay, ...args) => {
    if (delay === 10000) callback(...args);
    return { fakeTimer: true };
  };
  globalThis.clearTimeout = () => {};
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await assert.rejects(pending, /Personal watchlist asset checks failed: 1\/1/);
    assert.equal(telegramSignal?.aborted, true, "Telegram request should receive an aborted signal after the deadline");
    assert.equal([...store.keys()].some(key => key.startsWith("watchlist-state:853:")), false,
      "a timed-out alert must remain eligible for retry");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});


test("personal EVM monitor does not infer DEX presence when provider omits is_in_dex", async () => {
  const address = "0x" + "ce".repeat(20);
  const store = new Map([
    ["watchlist:user:856", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Unknown DEX status token"
    }])],
    ["subscriber:856", JSON.stringify({ chatId: "856", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: {
          buy_tax: "0.95", sell_tax: "0.95",
          dex: [{ liquidity: "1000000" }]
        }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.equal(telegramCalls, 0, "unknown DEX status must not trigger DEX-only tax alerts");
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:856:"));
    assert.ok(stateKey);
    const state = JSON.parse(store.get(stateKey));
    assert.equal(state.fingerprint, "");
    assert.equal(state.liquidity, null, "DEX liquidity must remain unknown when DEX presence is not confirmed");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("notify retries failed subscribers without resending to recipients already delivered", async () => {
  const store = new Map([
    ["subscriber:101", JSON.stringify({ chatId: "101", language: "en" })],
    ["subscriber:202", JSON.stringify({ chatId: "202", language: "ru" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    MONITOR_SECRET: "unit-monitor-secret",
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  const delivered = [];
  let fail202 = true;
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes("api.telegram.org")) throw new Error("Unexpected fetch " + url);
    const chatId = String(JSON.parse(init.body).chat_id);
    if (chatId === "202" && fail202) {
      fail202 = false;
      return new Response(JSON.stringify({ ok: false, description: "temporary failure" }), { status: 200 });
    }
    delivered.push(chatId);
    return new Response(JSON.stringify({ ok: true, result: { message_id: delivered.length } }), { status: 200 });
  };
  async function notify(liquidity = 1000) {
    const request = new Request("https://cryptalis.test/notify", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: "Bearer unit-monitor-secret", Origin: "https://playboyswaag.github.io" },
      body: JSON.stringify({
        label: "Retry token", chainId: "1", address: "0x" + "bc".repeat(20), liquidity,
        signals: [{ name: "Honeypot detected", level: "HIGH" }]
      })
    });
    const response = await worker.fetch(request, env);
    return { status: response.status, data: await response.json() };
  }
  try {
    const first = await notify();
    assert.equal(first.status, 200);
    assert.equal(first.data.sent, 1);
    assert.equal(first.data.failed, 1);
    assert.deepEqual(delivered, ["101"]);
    const second = await notify(875.25); // changed display liquidity must not defeat retry deduplication
    assert.equal(second.status, 200);
    assert.equal(second.data.sent, 1);
    assert.equal(second.data.failed, 0);
    assert.equal(second.data.skipped, 1);
    assert.deepEqual(delivered, ["101", "202"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("personal EVM monitor withholds holder concentration when provider sample is incomplete", async () => {
  const address = "0x" + "ad".repeat(20);
  const store = new Map([
    ["watchlist:user:858", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Incomplete holder sample token"
    }])],
    ["subscriber:858", JSON.stringify({ chatId: "858", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: {
          is_in_dex: "0",
          holders: [{ percent: "0.85" }, { percent: " " }]
        }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.equal(telegramCalls, 0, "an incomplete holder sample must not generate a concentration alert");
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:858:"));
    assert.ok(stateKey);
    assert.equal(JSON.parse(store.get(stateKey)).fingerprint, "");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("personal EVM monitor clears a stale liquidity baseline when GoPlus explicitly reports no DEX", async () => {
  const address = "0x" + "ae".repeat(20);
  const store = new Map([
    ["watchlist:user:859", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "DEX status transition token"
    }])],
    ["subscriber:859", JSON.stringify({ chatId: "859", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let providerRecord = { is_in_dex: "1", dex: [{ liquidity: "1000" }] };
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: { [address]: providerRecord } }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  async function runScheduled() {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
  }
  try {
    await runScheduled();
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:859:"));
    assert.ok(stateKey);
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, 1000);

    providerRecord = { is_in_dex: "0", dex: [{ liquidity: "0" }] };
    await runScheduled();
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, null);
    assert.equal(telegramCalls, 0, "leaving DEX status must not create a false 100% liquidity drop alert");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("personal TRON monitor clears a stale liquidity baseline when TRONSCAN says not listed on Sun.io", async () => {
  const address = "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn";
  const store = new Map([
    ["watchlist:user:860", JSON.stringify([{
      id: "native:tron:" + address, kind: "native", chain: "tron",
      address, label: "TRON listing transition token"
    }])],
    ["subscriber:860", JSON.stringify({ chatId: "860", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TRONSCAN_API_KEY: "test-key",
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let providerRecord = {
    token_level: 2, black_list_type: 2, increase_total_supply: 2,
    has_url: false, swap_token: true, sun_liquidity: "1000",
    open_source: true, is_proxy: false
  };
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("tronscanapi.com")) {
      return new Response(JSON.stringify(providerRecord), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  async function runScheduled() {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
  }
  try {
    await runScheduled();
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:860:"));
    assert.ok(stateKey);
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, 1000);

    providerRecord = {
      token_level: 2, black_list_type: 2, increase_total_supply: 2,
      has_url: false, swap_token: false, sun_liquidity: "0",
      open_source: true, is_proxy: false
    };
    await runScheduled();
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, null);
    assert.equal(telegramCalls, 0, "unlisted TRON token must not trigger a false liquidity-drop alert");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("personal EVM monitor does not compare liquidity against a partial pool sample", async () => {
  const address = "0x" + "af".repeat(20);
  const store = new Map([
    ["watchlist:user:861", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Partial DEX sample token"
    }])],
    ["subscriber:861", JSON.stringify({ chatId: "861", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let providerRecord = {
    is_in_dex: "1",
    dex: [{ liquidity: "1000" }, { liquidity: " " }]
  };
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: { [address]: providerRecord } }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  async function runScheduled() {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
  }
  try {
    await runScheduled();
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:861:"));
    assert.ok(stateKey);
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, null,
      "an incomplete pool sample must not establish a liquidity baseline");

    providerRecord = { is_in_dex: "1", dex: [{ liquidity: "400" }] };
    await runScheduled();
    assert.equal(JSON.parse(store.get(stateKey)).liquidity, 400);
    assert.equal(telegramCalls, 0,
      "a valid later sample must not be compared with an earlier partial sample");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("personal EVM watchlist suppresses INFO-only findings instead of sending a risk alert", async () => {
  const address = "0x" + "b1".repeat(20);
  const store = new Map([
    ["watchlist:user:862", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Informational-only token"
    }])],
    ["subscriber:862", JSON.stringify({ chatId: "862", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: { is_in_dex: "0", is_blacklisted: "1" }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.equal(telegramCalls, 0, "an INFO-only finding must not send a standalone risk alert");
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:862:"));
    assert.ok(stateKey);
    const state = JSON.parse(store.get(stateKey));
    assert.equal(state.fingerprint, "");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("personal EVM monitor ignores negative and out-of-range tax values", async () => {
  const address = "0x" + "b2".repeat(20);
  const store = new Map([
    ["watchlist:user:863", JSON.stringify([{
      id: "evm:1:" + address, kind: "evm", chain: "evm", chainId: "1",
      address, label: "Malformed tax values token"
    }])],
    ["subscriber:863", JSON.stringify({ chatId: "863", language: "en" })]
  ]);
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    SUBSCRIBERS: {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value) { store.set(key, String(value)); },
      async list({ prefix = "", limit = 1000 } = {}) {
        return { keys: [...store.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  let telegramCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("gopluslabs.io")) {
      return new Response(JSON.stringify({ code: "1", result: {
        [address]: { is_in_dex: "1", buy_tax: "1000", sell_tax: "-1", dex: [{ liquidity: "50000" }] }
      }}), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.telegram.org")) {
      telegramCalls++;
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramCalls } }), { status: 200 });
    }
    throw new Error("Unexpected fetch " + url);
  };
  try {
    let pending;
    await worker.scheduled({}, env, { waitUntil(promise) { pending = promise; } });
    await pending;
    assert.equal(telegramCalls, 0, "malformed/out-of-range tax values must not produce tax alerts");
    const stateKey = [...store.keys()].find(key => key.startsWith("watchlist-state:863:"));
    assert.ok(stateKey);
    assert.equal(JSON.parse(store.get(stateKey)).fingerprint, "");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("GET /capabilities reports native provider configuration without exposing secrets", async () => {
  const request = new Request("https://cryptalis.test/capabilities", {
    method: "GET",
    headers: { Origin: "https://playboyswaag.github.io" }
  });
  const env = createEnv();
  const response = await worker.fetch(request, env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.deepEqual(data.networks, {
    tron: { configured: false },
    bitcoin: { configured: true },
    solana: { configured: false },
    ton: { configured: true }
  });
  assert.equal(JSON.stringify(data).includes("API_KEY"), false);
  assert.match(response.headers.get("Access-Control-Allow-Methods"), /GET/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("GET /capabilities only marks TRON and HTTPS Solana RPC as configured when present", async () => {
  const request = new Request("https://cryptalis.test/capabilities", {
    method: "GET",
    headers: { Origin: "https://playboyswaag.github.io" }
  });
  const env = { ...createEnv(), TRONSCAN_API_KEY: "configured-test-key", SOLANA_RPC_URL: "https://rpc.example.test" };
  const response = await worker.fetch(request, env);
  const data = await response.json();
  assert.equal(data.networks.tron.configured, true);
  assert.equal(data.networks.solana.configured, true);
  env.SOLANA_RPC_URL = "http://rpc.example.test";
  const insecure = await worker.fetch(request, env);
  assert.equal((await insecure.json()).networks.solana.configured, false);
});
