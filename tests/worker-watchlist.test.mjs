import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const BOT_TOKEN = "123456:unit-test-token";
const enc = new TextEncoder();

async function makeInitData(userId = 987654321) {
  const values = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "AAE-unit-test",
    user: JSON.stringify({ id: userId, first_name: "Test" })
  });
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

test("watchlist endpoints reject missing or forged Telegram initData", async () => {
  const env = createEnv();
  const result = await post("/watchlist/list", { initData: "auth_date=1&hash=invalid" }, env);
  assert.equal(result.status, 401);
  assert.equal(result.data.error, "Valid Telegram Mini App session required");
});

test("authenticated user can add, list, deduplicate and remove an EVM asset", async () => {
  const env = createEnv();
  const initData = await makeInitData();
  const address = "0x0000000000000000000000000000000000000001";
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
