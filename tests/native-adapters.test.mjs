import test from "node:test";
import assert from "node:assert/strict";
import { scanNativeAsset } from "../worker/native-adapters.mjs";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

test("upstream JSON reader cancels oversized streamed responses before buffering them fully", async () => {
  let cancelled = false;
  const oversizedResponse = () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1_000_001));
      controller.enqueue(new Uint8Array(1_000_001));
    },
    cancel() { cancelled = true; }
  }), { headers: { "content-type": "application/json" } });
  await assert.rejects(
    () => scanNativeAsset("bitcoin", "1BoatSLRHtKNngkdXEeobR76b53LETtpyT", {}, async url => {
      if (String(url).includes("validate-address")) return jsonResponse({ isvalid: true, address: "1BoatSLRHtKNngkdXEeobR76b53LETtpyT" });
      return oversizedResponse();
    }),
    error => error.status === 502 && /size limit/.test(error.message)
  );
  assert.equal(cancelled, true);
});

test("TRON scanner uses TRONSCAN-native security fields and exposes unknown defaults", async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url: String(url), init });
    return jsonResponse({
      token_level: "4",
      black_list_type: 1,
      increase_total_supply: 2,
      has_url: false,
      swap_token: true,
      sun_liquidity: "125000",
      open_source: true,
      is_proxy: false
    });
  };
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, fetchMock);
  assert.equal(out.provider, "TRONSCAN");
  assert.equal(out.providerClassification, "unsafe");
  assert.equal(out.score, 85);
  assert.equal(out.signals.find(x => x.key === "blacklist").value, true);
  assert.equal(calls.length, 1);
  assert.equal(new Headers(calls[0].init.headers).get("TRON-PRO-API-KEY"), "test-key");
});

test("TRON scanner treats negative provider liquidity as unknown", async () => {
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, async () => jsonResponse({
    token_level: "2",
    black_list_type: 2,
    increase_total_supply: 2,
    has_url: false,
    swap_token: true,
    sun_liquidity: "-100",
    open_source: true,
    is_proxy: false
  }));
  assert.equal(out.signals.find(x => x.key === "liquidityUsd").value, null);
});

test("TRON default security response does not become a clean bill of health", async () => {
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, async () => jsonResponse({
    token_level: "0", black_list_type: 0, increase_total_supply: 0,
    has_url: false, swap_token: false, sun_liquidity: "0", open_source: false, is_proxy: false
  }));
  assert.equal(out.score, null);
  assert.ok(out.coverage < 50);
  assert.equal(out.signals.find(x => x.key === "providerTokenLevel").value, null);
});

test("Bitcoin scanner returns address activity without inventing a fraud score", async () => {
  const address = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
  const fetchMock = async url => {
    const value = String(url);
    if (value.includes("validate-address")) return jsonResponse({ isvalid: true, address });
    if (value.endsWith("/utxo")) return jsonResponse([{ value: 1200 }, { value: 800 }]);
    return jsonResponse({ address, chain_stats: { tx_count: 7, funded_txo_sum: 5000, spent_txo_sum: 3000 }, mempool_stats: { tx_count: 1 } });
  };
  const out = await scanNativeAsset("bitcoin", address, {}, fetchMock);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.informational, true);
  assert.equal(out.unspentValueSats, 2000);
  assert.match(out.assessment, /No fraud attribution/);
});

test("Bitcoin scanner canonicalizes all-uppercase Bech32 and rejects mixed case", async () => {
  const address = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080";
  const requested = [];
  const fetchMock = async url => {
    const value = String(url);
    requested.push(value);
    if (value.includes("validate-address")) return jsonResponse({ isvalid: true, address });
    if (value.endsWith("/utxo")) return jsonResponse([]);
    return jsonResponse({ address, chain_stats: {}, mempool_stats: {} });
  };
  const out = await scanNativeAsset("bitcoin", address.toUpperCase(), {}, fetchMock);
  assert.equal(out.assetId, address);
  assert.equal(requested.length, 3);
  assert.ok(requested.every(url => url.includes(encodeURIComponent(address))));
  let called = false;
  await assert.rejects(
    () => scanNativeAsset("bitcoin", "bc1Qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080", {}, async () => {
      called = true;
      throw new Error("must not call");
    }),
    error => error.status === 400
  );
  assert.equal(called, false);
});

test("Bitcoin scanner rejects malformed transaction counters from provider", async () => {
  const address = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
  for (const chain_stats of [{ tx_count: -1 }, { funded_txo_sum: 1.5 }, { spent_txo_sum: "100" }]) {
    await assert.rejects(
      () => scanNativeAsset("bitcoin", address, {}, async url => {
        const value = String(url);
        if (value.includes("validate-address")) return jsonResponse({ isvalid: true, address });
        if (value.endsWith("/utxo")) return jsonResponse([]);
        return jsonResponse({ address, chain_stats, mempool_stats: {} });
      }),
      error => error.status === 502 && /malformed address statistics/.test(error.message)
    );
  }
});

test("Bitcoin scanner rejects malformed UTXO records instead of crashing or reporting a partial balance", async () => {
  const address = "1BoatSLRHtKNngkdXEeobR76b53LETtpyT";
  for (const utxos of [[null], [{ value: "1200" }], [{ value: -1 }], [{ value: 1.5 }]]) {
    await assert.rejects(
      () => scanNativeAsset("bitcoin", address, {}, async url => {
        const value = String(url);
        if (value.includes("validate-address")) return jsonResponse({ isvalid: true, address });
        if (value.endsWith("/utxo")) return jsonResponse(utxos);
        return jsonResponse({ address, chain_stats: {}, mempool_stats: {} });
      }),
      error => error.status === 502 && /malformed UTXO/.test(error.message)
    );
  }
});

test("Bitcoin Base58 addresses preserve their case when sent to the provider", async () => {
  const address = "1boatSLRHtKNngkdXEeobR76b53LETtpyT";
  const requested = [];
  const fetchMock = async url => {
    const value = String(url);
    requested.push(value);
    if (value.includes("validate-address")) return jsonResponse({ isvalid: true, address });
    if (value.endsWith("/utxo")) return jsonResponse([]);
    return jsonResponse({ address, chain_stats: {}, mempool_stats: {} });
  };
  const out = await scanNativeAsset("bitcoin", address, {}, fetchMock);
  assert.equal(out.assetId, address);
  assert.equal(requested.length, 3);
  assert.ok(requested.every(url => url.includes(encodeURIComponent(address))));
});

test("TON scanner accepts raw addresses and requires a Jetton master", async () => {
  const address = "0:" + "a".repeat(64);
  const out = await scanNativeAsset("ton", address, {}, async (url, init) => {
    assert.match(String(url), /getTokenData$/);
    assert.equal(JSON.parse(init.body).address, address);
    return jsonResponse({ ok: true, result: {
      contract_type: "jetton_master", total_supply: "1000000", mintable: true,
      admin_address: "0:" + "b".repeat(64), jetton_content: { type: "onchain" }
    }});
  });
  assert.equal(out.score, 25);
  assert.equal(out.coverage, 100);
  assert.equal(out.knownSignals, 2);
  assert.equal(out.totalSignals, 2);
  assert.equal(out.signals.find(x => x.key === "mintable").value, true);
  await assert.rejects(
    () => scanNativeAsset("ton", address, {}, async () => jsonResponse({ ok: true, result: { contract_type: "jetton_wallet" } })),
    error => error.status === 422
  );
});

test("TON scanner accepts bounceable, non-bounceable, and testnet friendly prefixes", async () => {
  for (const prefix of ["EQ", "UQ", "kQ", "0Q"]) {
    const address = prefix + "A".repeat(46);
    let requested = false;
    await scanNativeAsset("ton", address, {}, async (url, init) => {
      requested = true;
      assert.equal(JSON.parse(init.body).address, address);
      return jsonResponse({ ok: true, result: {
        contract_type: "jetton_master", mintable: false, admin_address: null
      }});
    });
    assert.equal(requested, true, prefix + " address should reach TON Center");
  }
});

test("TON scanner removes pasted whitespace before calling TON Center", async () => {
  const canonical = "0:" + "a".repeat(64);
  const pasted = "0:" + "a".repeat(32) + " " + "a".repeat(32);
  const out = await scanNativeAsset("ton", pasted, {}, async (url, init) => {
    assert.equal(JSON.parse(init.body).address, canonical);
    return jsonResponse({ ok: true, result: {
      contract_type: "jetton_master", mintable: false, admin_address: null
    }});
  });
  assert.equal(out.assetId, canonical);
});

test("Solana scanner reads SPL mint authorities and reports token-account share distinctly", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const bytes = Buffer.alloc(82);
  bytes.writeUInt32LE(1, 0);
  bytes.writeUInt32LE(1, 46);
  bytes[45] = 1;
  const encoded = bytes.toString("base64");
  const fetchMock = async (url, init) => {
    const req = JSON.parse(init.body);
    if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
      owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: [encoded, "base64"]
    }}});
    if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 }}});
    if (req.method === "getTokenLargestAccounts") return jsonResponse({ result: { value: [
      { amount: "500000" }, { amount: "250000" }
    ]}});
    throw new Error("Unexpected RPC method");
  };
  const out = await scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, fetchMock);
  assert.equal(out.score, 40);
  assert.equal(out.signals.find(x => x.key === "mintAuthority").value, true);
  assert.equal(out.signals.find(x => x.key === "freezeAuthority").value, true);
  assert.equal(out.signals.find(x => x.key === "largestTokenAccountShare").value, 50);
  assert.equal(out.signals.find(x => x.key === "largestTokenAccountShare").severity, "medium");
});

test("TRON scanner withholds a low-risk score when security coverage is incomplete", async () => {
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, async () => jsonResponse({
    token_level: "2"
  }));
  assert.ok(out.coverage < 70);
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
});

test("TON scanner does not treat metadata fields as security coverage", async () => {
  const address = "0:" + "a".repeat(64);
  const out = await scanNativeAsset("ton", address, {}, async () => jsonResponse({ ok: true, result: {
    contract_type: "jetton_master", total_supply: "1000000",
    admin_address: "0:" + "b".repeat(64), jetton_content: { type: "onchain" }
  }}));
  assert.equal(out.coverage, 50);
  assert.equal(out.knownSignals, 1);
  assert.equal(out.totalSignals, 2);
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
});

test("Solana Token-2022 scanner analyzes supported mint extensions and flags active controls", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const base = Buffer.alloc(82);
  base.writeUInt32LE(1, 0);
  base.writeUInt32LE(1, 46);
  base[45] = 1;
  const entries = [
    [6, Buffer.from([2])],
    [12, Buffer.alloc(32, 7)],
    [14, Buffer.concat([Buffer.alloc(32), Buffer.alloc(32, 9)])]
  ];
  const total = 166 + entries.reduce((sum, [type, data]) => sum + 4 + data.length, 0);
  const bytes = Buffer.alloc(total);
  base.copy(bytes);
  bytes[165] = 1; // Token-2022 mint account type
  let offset = 166;
  for (const [type, data] of entries) {
    bytes.writeUInt16LE(type, offset);
    bytes.writeUInt16LE(data.length, offset + 2);
    data.copy(bytes, offset + 4);
    offset += 4 + data.length;
  }
  const encoded = bytes.toString("base64");
  const out = await scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
    const req = JSON.parse(init.body);
    if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
      owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", data: [encoded, "base64"]
    }}});
    if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 } } });
    if (req.method === "getTokenLargestAccounts") return jsonResponse({ result: { value: [{ amount: "500000" }] } });
    throw new Error("Unexpected RPC method");
  });
  assert.equal(out.status, "assessed");
  assert.equal(out.extensionAnalysis, "supported-subset");
  assert.equal(out.signals.find(x => x.key === "token2022PermanentDelegate").severity, "high");
  assert.equal(out.signals.find(x => x.key === "token2022TransferHook").severity, "medium");
  assert.equal(out.signals.find(x => x.key === "token2022DefaultFrozen").value, true);
  assert.equal(out.score, 60);
});

test("Solana Token-2022 scanner withholds score for extension types it does not analyze", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const base = Buffer.alloc(82);
  base[45] = 1;
  const bytes = Buffer.alloc(166 + 4 + 108);
  base.copy(bytes);
  bytes[165] = 1;
  bytes.writeUInt16LE(1, 166); // TransferFeeConfig is intentionally not yet interpreted.
  bytes.writeUInt16LE(108, 168);
  const encoded = bytes.toString("base64");
  const out = await scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
    const req = JSON.parse(init.body);
    if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
      owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", data: [encoded, "base64"]
    }}});
    if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 } } });
    if (req.method === "getTokenLargestAccounts") return jsonResponse({ result: { value: [{ amount: "500000" }] } });
    throw new Error("Unexpected RPC method");
  });
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
  assert.equal(out.extensionAnalysis, "partial");
  assert.match(out.signals.find(x => x.key === "token2022Extensions").detail, /type IDs: 1/);
});

test("Solana Token-2022 scanner rejects malformed extension TLV lengths", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const bytes = Buffer.alloc(170);
  bytes[45] = 1;
  bytes[165] = 1;
  bytes.writeUInt16LE(12, 166);
  bytes.writeUInt16LE(32, 168); // Claims 32 bytes but only 2 are present.
  const encoded = bytes.toString("base64");
  await assert.rejects(
    () => scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
      const req = JSON.parse(init.body);
      if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
        owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", data: [encoded, "base64"]
      }}});
      if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 } } });
      if (req.method === "getTokenLargestAccounts") return jsonResponse({ result: { value: [{ amount: "500000" }] } });
      throw new Error("Unexpected RPC method");
    }),
    error => error.status === 422 && /truncated/.test(error.message)
  );
});

test("Solana scanner withholds a score when largest-account data is unavailable", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const bytes = Buffer.alloc(82);
  bytes.writeUInt32LE(1, 0);
  bytes.writeUInt32LE(1, 46);
  bytes[45] = 1;
  const encoded = bytes.toString("base64");
  const out = await scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
    const req = JSON.parse(init.body);
    if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
      owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: [encoded, "base64"]
    }}});
    if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 }}});
    if (req.method === "getTokenLargestAccounts") throw new Error("largest-account provider unavailable");
    throw new Error("Unexpected RPC method");
  });
  assert.ok(Math.abs(out.coverage - 200 / 3) < 1e-10);
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
});

test("Solana refuses missing production RPC configuration instead of using public RPC", async () => {
  await assert.rejects(
    () => scanNativeAsset("solana", "So11111111111111111111111111111111111111112", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("native scanner rejects invalid addresses and unsupported chains", async () => {
  await assert.rejects(() => scanNativeAsset("tron", "0x1234", { TRONSCAN_API_KEY: "x" }), error => error.status === 400);
  await assert.rejects(() => scanNativeAsset("not-a-chain", "anything", {}), error => error.status === 400);
});

test("XRP Ledger scanner checks issuer flags and matching trust lines", async () => {
  const issuer = "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn";
  const asset = issuer + ":USD";
  const calls = [];
  const fetchMock = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    if (body.method === "account_info") return jsonResponse({ result: {
      account_data: { Account: issuer, Flags: 4194304 | 262144, Balance: "1000000" },
      account_flags: {
        lsfGlobalFreeze: true, lsfAllowTrustLineClawback: false, lsfRequireAuth: true,
        lsfNoFreeze: false, lsfDefaultRipple: true
      },
      ledger_index: 123
    }});
    if (body.method === "account_lines") return jsonResponse({ result: { lines: [
      { currency: "USD", balance: "-60", freeze: true },
      { currency: "USD", balance: "-40", freeze: false },
      { currency: "EUR", balance: "-500", freeze: false }
    ]}});
    throw new Error("Unexpected XRPL method");
  };
  const out = await scanNativeAsset("xrpl", asset, { XRPL_RPC_URL: "https://xrpl-rpc.example.test" }, fetchMock);
  assert.equal(out.provider, "Configured XRPL RPC");
  assert.equal(out.score, 85);
  assert.equal(out.signals.find(x => x.key === "globalFreeze").value, true);
  assert.equal(out.signals.find(x => x.key === "clawback").value, false);
  assert.equal(out.signals.find(x => x.key === "trustlineCount").value, 2);
  assert.equal(out.signals.find(x => x.key === "trustlineScanComplete").value, true);
  assert.equal(out.signals.find(x => x.key === "frozenTrustlines").value, 1);
  assert.equal(out.signals.find(x => x.key === "largestTrustlineShare").value, 0.6);
  assert.deepEqual(calls.map(x => x.method), ["account_info", "account_lines"]);
});

test("XRP Ledger scanner rejects malformed issuer/currency identifiers", async () => {
  await assert.rejects(() => scanNativeAsset("xrpl", "rBad:USD", { XRPL_RPC_URL: "https://rpc.example.test" }), error => error.status === 400);
  await assert.rejects(() => scanNativeAsset("xrpl", "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn:USD", {}), error => error.status === 503);
});

test("XRPL clawback capability is a moderate control warning, not a fraud verdict", async () => {
  const issuer = "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn";
  const out = await scanNativeAsset("xrpl", issuer + ":USD", { XRPL_RPC_URL: "https://xrpl-rpc.example.test" }, async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.method === "account_info") return jsonResponse({ result: {
      account_data: { Account: issuer, Flags: 2147483648 },
      account_flags: { lsfAllowTrustLineClawback: true }
    }});
    return jsonResponse({ result: { lines: [] }});
  });
  assert.equal(out.score, 35);
  assert.equal(out.signals.find(x => x.key === "clawback").severity, "medium");
});


test("XRPL scanner rejects malformed trust-line balances instead of calculating partial concentration", async () => {
  const issuer = "rG1QQv2nh2gr7RCZ1P8YYcBUKCCN633jCn";
  for (const badLine of [
    { currency: "USD", balance: "not-a-number" },
    { currency: "USD", balance: "1e9" },
    { currency: "USD", balance: "Infinity" },
    { currency: "USD", balance: 100 },
    { currency: "USD", balance: "10", freeze: "true" },
    null
  ]) {
    await assert.rejects(
      () => scanNativeAsset("xrpl", issuer + ":USD", { XRPL_RPC_URL: "https://xrpl-rpc.example.test" }, async (url, init) => {
        const body = JSON.parse(init.body);
        if (body.method === "account_info") return jsonResponse({ result: {
          account_data: { Account: issuer, Flags: 0 },
          account_flags: { lsfGlobalFreeze: false, lsfAllowTrustLineClawback: false, lsfRequireAuth: false, lsfNoFreeze: true, lsfDefaultRipple: true }
        }});
        return jsonResponse({ result: { lines: [ { currency: "USD", balance: "-60" }, badLine ] }});
      }),
      error => error.status === 502 && /malformed trust-line data/.test(error.message)
    );
  }
});

test("Solana scanner rejects base58 strings that do not decode to a 32-byte public key", async () => {
  await assert.rejects(
    () => scanNativeAsset("solana", "22222222222222222222222222222222", { SOLANA_RPC_URL: "https://rpc.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
});

test("Solana scanner rejects uninitialized SPL mint accounts", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const bytes = Buffer.alloc(82);
  bytes[45] = 0;
  const encoded = bytes.toString("base64");
  await assert.rejects(
    () => scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
      const req = JSON.parse(init.body);
      if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: [encoded, "base64"]
      }}});
      if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 }}});
      throw new Error("Unexpected RPC method");
    }),
    error => error.status === 422 && /not initialized/.test(error.message)
  );
});

test("Solana scanner rejects invalid SPL mint authority option tags", async () => {
  const address = "So11111111111111111111111111111111111111112";
  const bytes = Buffer.alloc(82);
  bytes.writeUInt32LE(2, 0);
  bytes[45] = 1;
  const encoded = bytes.toString("base64");
  await assert.rejects(
    () => scanNativeAsset("solana", address, { SOLANA_RPC_URL: "https://rpc.example.test" }, async (url, init) => {
      const req = JSON.parse(init.body);
      if (req.method === "getAccountInfo") return jsonResponse({ result: { value: {
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: [encoded, "base64"]
      }}});
      if (req.method === "getTokenSupply") return jsonResponse({ result: { value: { amount: "1000000", decimals: 6 }}});
      throw new Error("Unexpected RPC method");
    }),
    error => error.status === 422 && /authority option tags/.test(error.message)
  );
});

test("Sui scanner uses GoPlus native capability fields and reports capability owners", async () => {
  const coinType = "0x40402a987c2f8a71b755561bfbd16c2cbb991e27e609ad148809491c32bacab9::kui::KUI";
  let requested = "";
  const out = await scanNativeAsset("sui", coinType, {}, async url => {
    requested = String(url);
    return jsonResponse({ code: 1, message: "OK", result: {
      [coinType]: {
        name: { name: "KUI Token", symbol: "KUI" },
        creator: "0xcreator",
        total_supply: "1000000",
        trusted_token: "0",
        metadata_modifiable: { value: "1", cap_owner: "0xmetadata-cap" },
        mintable: { value: "1", cap_owner: "0xmint-cap" },
        blacklist: { value: "0", cap_owner: "Immutable" },
        contract_upgradeable: { value: "1", cap_owner: "Shared" }
      }
    }});
  });
  assert.match(requested, /\/api\/v1\/sui\/token_security/);
  assert.match(decodeURIComponent(requested), /0x40402a.*::kui::KUI/);
  assert.equal(out.provider, "GoPlus Sui Token Security");
  assert.equal(out.coverage, 100);
  assert.equal(out.knownSignals, 4);
  assert.equal(out.totalSignals, 4);
  assert.equal(out.score, 50);
  assert.equal(out.signals.find(x => x.key === "suiUpgradeable").value, true);
  assert.equal(out.capabilityOwners.upgrade, "Shared");
  assert.equal(out.signals.find(x => x.key === "suiUpgradeCapOwner").value, "Shared");
  assert.equal(out.signals.find(x => x.key === "suiSymbol").value, "KUI");
});

test("Sui scanner keeps missing capability fields unknown and withholds an incomplete score", async () => {
  const coinType = "0x2::sui::SUI";
  const out = await scanNativeAsset("sui", coinType, {}, async () => jsonResponse({
    code: 1, result: { [coinType]: { name: "Sui", trusted_token: "1", mintable: { value: "0" } } }
  }));
  assert.equal(out.coverage, 25);
  assert.equal(out.score, null);
  assert.equal(out.signals.find(x => x.key === "suiBlacklist").value, null);
});

test("Sui scanner rejects malformed coin types before provider access", async () => {
  let called = false;
  await assert.rejects(
    scanNativeAsset("sui", "0x2::sui", {}, async () => { called = true; return jsonResponse({}); }),
    /Sui coin type format/
  );
  assert.equal(called, false);
});


test("Aptos FA scanner reads metadata and supply without inventing a security verdict", async () => {
  const metadataAddress = "0x" + "a".repeat(64);
  const out = await scanNativeAsset("aptos", metadataAddress, { APTOS_RPC_URL: "https://aptos-rpc.example.test" }, async url => {
    assert.match(String(url), /\/v1\/accounts\/0x[a-f]+\/resources$/);
    return jsonResponse([
      { type: "0x1::fungible_asset::Metadata", data: { name: "Example Asset", symbol: "EXA", decimals: 8, icon_uri: "", project_uri: "" } },
      { type: "0x1::fungible_asset::Supply", data: { current: "5000000", maximum_supply: { vec: ["10000000"] } } }
    ]);
  });
  assert.equal(out.provider, "Configured Aptos Fullnode REST API");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "aptosName").value, "Example Asset");
  assert.equal(out.signals.find(x => x.key === "aptosCurrentSupply").value, "5000000");
  assert.equal(out.signals.find(x => x.key === "aptosMintCapability").value, null);
  assert.equal(out.capabilityAnalysis, "incomplete");
});

test("Aptos scanner accepts valid u128 supply values", async () => {
  const metadataAddress = "0x" + "a".repeat(64);
  const maxU128 = "340282366920938463463374607431768211455";
  const out = await scanNativeAsset("aptos", metadataAddress, { APTOS_RPC_URL: "https://aptos-rpc.example.test" }, async () => jsonResponse([
    { type: "0x1::fungible_asset::Metadata", data: { name: "Example", symbol: "EX", decimals: 32 } },
    { type: "0x1::fungible_asset::Supply", data: { current: maxU128, maximum_supply: { vec: [maxU128] } } }
  ]));
  assert.equal(out.signals.find(x => x.key === "aptosCurrentSupply").value, maxU128);
  assert.equal(out.signals.find(x => x.key === "aptosMaximumSupply").value, maxU128);
});

test("Aptos scanner rejects malformed metadata decimals and supply values", async () => {
  const metadataAddress = "0x" + "a".repeat(64);
  const base = [
    { type: "0x1::fungible_asset::Metadata", data: { name: "Example", symbol: "EX", decimals: 8 } },
    { type: "0x1::fungible_asset::Supply", data: { current: "100", maximum_supply: { vec: ["1000"] } } }
  ];
  for (const mutate of [
    resources => { resources[0].data.decimals = -1; },
    resources => { resources[0].data.decimals = 33; },
    resources => { resources[0].data.decimals = 256; },
    resources => { resources[1].data.current = "1.5"; },
    resources => { resources[1].data.current = "1e9"; },
    resources => { resources[1].data.maximum_supply = { vec: ["-1"] }; }
  ]) {
    const resources = structuredClone(base);
    mutate(resources);
    await assert.rejects(
      () => scanNativeAsset("aptos", metadataAddress, { APTOS_RPC_URL: "https://aptos-rpc.example.test" }, async () => jsonResponse(resources)),
      error => error.status === 502 && /malformed fungible-asset metadata or supply/.test(error.message)
    );
  }
});

test("Aptos scanner requires a configured HTTPS fullnode and validates metadata object addresses", async () => {
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("aptos", "0xnot-an-address", { APTOS_RPC_URL: "https://aptos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", { APTOS_RPC_URL: "http://aptos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("Aptos scanner rejects non-FA metadata objects", async () => {
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", { APTOS_RPC_URL: "https://aptos.example.test" }, async () => jsonResponse([])),
    error => error.status === 422
  );
});


test("Cosmos Hub scanner reads denom metadata and supply without inventing a risk score", async () => {
  const calls = [];
  const out = await scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "https://cosmos-lcd.example.test" }, async url => {
    calls.push(String(url));
    if (String(url).includes("/denoms_metadata/")) return jsonResponse({ metadata: {
      description: "The native staking token of Cosmos Hub", base: "uatom",
      display: "atom", name: "Cosmos Hub Atom", symbol: "ATOM"
    }});
    return jsonResponse({ amount: { denom: "uatom", amount: "390000000000000" }});
  });
  assert.equal(out.provider, "Configured Cosmos Hub LCD");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.assetType, "Cosmos Hub native ATOM");
  assert.equal(out.signals.find(x => x.key === "cosmosSymbol").value, "ATOM");
  assert.equal(out.signals.find(x => x.key === "cosmosSupply").value, "390000000000000");
  assert.equal(calls.length, 2);
});

test("Cosmos Hub scanner rejects malformed supply amounts from the LCD", async () => {
  for (const invalidAmount of ["", "-1", "1.5", "1e9", "NaN", "Infinity", "abc", "01"]) {
    await assert.rejects(
      () => scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "https://cosmos-lcd.example.test" }, async url => {
        if (String(url).includes("/denoms_metadata/")) return jsonResponse({ metadata: {
          description: "ATOM", base: "uatom", display: "atom", name: "Cosmos Hub Atom", symbol: "ATOM"
        }});
        return jsonResponse({ amount: { denom: "uatom", amount: invalidAmount }});
      }),
      error => error.status === 502 && /malformed/.test(error.message)
    );
  }
});

test("Cosmos Hub scanner requires HTTPS LCD configuration and rejects unknown denom syntax", async () => {
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "uatom", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "atom", { COSMOS_HUB_LCD_URL: "https://cosmos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "http://cosmos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

 
test("NEAR scanner reads NEP-141 metadata and total supply without inventing a risk score", async () => {
  const calls = [];
  const encode = value => [...Buffer.from(JSON.stringify(value), "utf8")];
  const out = await scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near-rpc.example.test" }, async (url, init) => {
    const req = JSON.parse(init.body);
    calls.push(req.params.method_name);
    const value = req.params.method_name === "ft_metadata"
      ? { spec: "ft-1.0.0", name: "Wrapped NEAR", symbol: "wNEAR", decimals: 24, icon: null }
      : "1234567890000000000000000";
    return jsonResponse({ result: { result: encode(value), logs: [], block_height: 123 } });
  });
  assert.equal(out.provider, "Configured NEAR RPC · NEP-141");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "nearSymbol").value, "wNEAR");
  assert.equal(out.totalSupply, "1234567890000000000000000");
  assert.deepEqual(calls.sort(), ["ft_metadata", "ft_total_supply"]);
});

test("NEAR scanner rejects malformed NEP-141 decimals and supply values", async () => {
  const encode = value => [...Buffer.from(JSON.stringify(value), "utf8")];
  for (const invalid of [
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: -1 }, supply: "100" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 256 }, supply: "100" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "-1" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "01" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "1e9" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "9".repeat(40) }
  ]) {
    await assert.rejects(
      () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near-rpc.example.test" }, async (_url, init) => {
        const method = JSON.parse(init.body).params.method_name;
        const value = method === "ft_metadata" ? invalid.metadata : invalid.supply;
        return jsonResponse({ result: { result: encode(value), logs: [], block_height: 123 } });
      }),
      error => error.status === 422
    );
  }
});

test("NEAR scanner requires HTTPS RPC and validates contract account IDs", async () => {
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("near", "Bad Account", { NEAR_RPC_URL: "https://near.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "http://near.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("NEAR scanner rejects contracts that do not implement valid NEP-141 views", async () => {
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near.example.test" }, async () => jsonResponse({ result: { result: [...Buffer.from("{}")], logs: [] } })),
    error => error.status === 422
  );
});

 
test("Polkadot Asset Hub scanner reads metadata, supply and roles without assigning a fraud score", async () => {
  const calls = [];
  const out = await scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async url => {
    calls.push(String(url));
    if (String(url).includes("/Metadata")) return jsonResponse({
      at: { hash: "0xblock" }, keys: ["1984"],
      value: { name: "0x54657468657220555344", symbol: "0x55534474", decimals: "6", isFrozen: false }
    });
    return jsonResponse({
      at: { hash: "0xblock", height: "12345" }, keys: ["1984"],
      value: { owner: "owner", issuer: "issuer", admin: "admin", freezer: "freezer", supply: "123456", accounts: "42", status: "Live" }
    });
  });
  assert.equal(out.provider, "Configured Polkadot Asset Hub Sidecar");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "polkadotSymbol").value, "USDt");
  assert.equal(out.signals.find(x => x.key === "polkadotIssuer").value, "issuer");
  assert.equal(out.roles.freezer, "freezer");
  assert.equal(calls.length, 2);
});

test("Polkadot scanner rejects malformed decimals and supply values", async () => {
  for (const invalid of [
    { decimals: " ", supply: "100" },
    { decimals: "6.0", supply: "100" },
    { decimals: -1, supply: "100" },
    { decimals: 31, supply: "100" },
    { decimals: 6, supply: "-1" },
    { decimals: 6, supply: "1.5" },
    { decimals: 6, supply: "01" },
    { decimals: 6, supply: "9".repeat(40) }
  ]) {
    await assert.rejects(
      () => scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async url => {
        if (String(url).includes("/Metadata")) return jsonResponse({
          at: { hash: "0xblock" }, keys: ["1984"],
          value: { name: "0x54657374", symbol: "0x54455354", decimals: invalid.decimals, isFrozen: false }
        });
        return jsonResponse({
          at: { hash: "0xblock" }, keys: ["1984"],
          value: { supply: invalid.supply }
        });
      }),
      error => error.status === 502 && /invalid metadata or supply/.test(error.message)
    );
  }
});

test("Polkadot scanner requires HTTPS Sidecar and validates numeric asset IDs", async () => {
  await assert.rejects(
    () => scanNativeAsset("polkadot", "1984", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("polkadot", "DOT", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "http://sidecar.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

 
test("Cardano scanner reads native-asset metadata and supply without assigning a fraud score", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  let requestBody;
  const out = await scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async (url, init) => {
    assert.match(String(url), /\/asset_info$/);
    requestBody = JSON.parse(init.body);
    return jsonResponse([{
      policy_id: policyId, asset_name: assetName, asset_name_ascii: "Cyberia0696",
      fingerprint: "asset1example", total_supply: "1000000", mint_cnt: 2, burn_cnt: 1,
      creation_time: 1665182000, minting_tx_hash: "f17b6fafbd1760d5d9defc0334c6a74926fd61a126842ac640b40ffb9c551a31",
      token_registry_metadata: { ticker: "CYB" }, minting_tx_metadata: { "721": {} }
    }]);
  });
  assert.deepEqual(requestBody, { _asset_list: [policyId + "." + assetName] });
  assert.equal(out.provider, "Configured Koios Cardano API");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "cardanoAssetNameAscii").value, "Cyberia0696");
  assert.equal(out.signals.find(x => x.key === "cardanoSupply").value, "1000000");
  assert.equal(out.signals.find(x => x.key === "cardanoMintCount").value, 2);
});

test("Cardano scanner rejects malformed supply, counters, and metadata types", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  const valid = {
    policy_id: policyId, asset_name: assetName, asset_name_ascii: "Cyberia0696",
    fingerprint: "asset1example", total_supply: "1000000", mint_cnt: 2, burn_cnt: 1,
    creation_time: 1665182000, minting_tx_hash: "f17b6fafbd1760d5d9defc0334c6a74926fd61a126842ac640b40ffb9c551a31",
    token_registry_metadata: { ticker: "CYB" }
  };
  for (const [field, value] of [
    ["total_supply", "-1"], ["total_supply", "1.5"], ["total_supply", "1e9"],
    ["total_supply", "01"], ["mint_cnt", -1], ["mint_cnt", 1.5],
    ["burn_cnt", Number.MAX_SAFE_INTEGER + 1], ["creation_time", -1],
    ["asset_name_ascii", 123], ["fingerprint", {}], ["minting_tx_hash", false],
    ["token_registry_metadata", []]
  ]) {
    const asset = { ...valid, [field]: value };
    await assert.rejects(
      () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([asset])),
      error => error.status === 502 && /invalid Cardano/.test(error.message)
    );
  }
});

test("Cardano scanner rejects malformed provider record shapes and non-string identifiers", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  await assert.rejects(
    () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([null])),
    error => error.status === 502
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([{
      policy_id: 123, asset_name: assetName, total_supply: "100"
    }])),
    error => error.status === 404
  );
});

test("Cardano scanner requires HTTPS Koios and validates policy/name identifiers", async () => {
  const valid = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd.";
  await assert.rejects(
    () => scanNativeAsset("cardano", valid, {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", "not-a-policy.name", { CARDANO_KOIOS_URL: "https://koios.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", valid, { CARDANO_KOIOS_URL: "http://koios.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("TRON metadata cannot inflate security coverage or unlock a numeric score", async () => {
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, async () => jsonResponse({
    token_level: "2",
    black_list_type: 0,
    increase_total_supply: 0,
    is_vip: true,
    has_url: false,
    swap_token: true,
    sun_liquidity: "125000",
    open_source: true,
    is_proxy: false
  }));
  assert.ok(out.knownSignals >= 5, "provider metadata should be present for this regression case");
  assert.ok(Math.abs(out.coverage - 100 / 3) < 1e-9);
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
});
, async () => {
  const metadataAddress = "0x" + "a".repeat(64);
  const base = [
    { type: "0x1::fungible_asset::Metadata", data: { name: "Example", symbol: "EX", decimals: 8 } },
    { type: "0x1::fungible_asset::Supply", data: { current: "100", maximum_supply: { vec: ["1000"] } } }
  ];
  for (const mutate of [
    resources => { resources[0].data.decimals = -1; },
    resources => { resources[0].data.decimals = 33; },
    resources => { resources[0].data.decimals = 256; },
    resources => { resources[1].data.current = "1.5"; },
    resources => { resources[1].data.current = "1e9"; },
    resources => { resources[1].data.maximum_supply = { vec: ["-1"] }; }
  ]) {
    const resources = structuredClone(base);
    mutate(resources);
    await assert.rejects(
      () => scanNativeAsset("aptos", metadataAddress, { APTOS_RPC_URL: "https://aptos-rpc.example.test" }, async () => jsonResponse(resources)),
      error => error.status === 502 && /malformed fungible-asset metadata or supply/.test(error.message)
    );
  }
});

test("Aptos scanner requires a configured HTTPS fullnode and validates metadata object addresses", async () => {
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("aptos", "0xnot-an-address", { APTOS_RPC_URL: "https://aptos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", { APTOS_RPC_URL: "http://aptos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("Aptos scanner rejects non-FA metadata objects", async () => {
  await assert.rejects(
    () => scanNativeAsset("aptos", "0x1", { APTOS_RPC_URL: "https://aptos.example.test" }, async () => jsonResponse([])),
    error => error.status === 422
  );
});


test("Cosmos Hub scanner reads denom metadata and supply without inventing a risk score", async () => {
  const calls = [];
  const out = await scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "https://cosmos-lcd.example.test" }, async url => {
    calls.push(String(url));
    if (String(url).includes("/denoms_metadata/")) return jsonResponse({ metadata: {
      description: "The native staking token of Cosmos Hub", base: "uatom",
      display: "atom", name: "Cosmos Hub Atom", symbol: "ATOM"
    }});
    return jsonResponse({ amount: { denom: "uatom", amount: "390000000000000" }});
  });
  assert.equal(out.provider, "Configured Cosmos Hub LCD");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.assetType, "Cosmos Hub native ATOM");
  assert.equal(out.signals.find(x => x.key === "cosmosSymbol").value, "ATOM");
  assert.equal(out.signals.find(x => x.key === "cosmosSupply").value, "390000000000000");
  assert.equal(calls.length, 2);
});

test("Cosmos Hub scanner rejects malformed supply amounts from the LCD", async () => {
  for (const invalidAmount of ["", "-1", "1.5", "1e9", "NaN", "Infinity", "abc", "01"]) {
    await assert.rejects(
      () => scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "https://cosmos-lcd.example.test" }, async url => {
        if (String(url).includes("/denoms_metadata/")) return jsonResponse({ metadata: {
          description: "ATOM", base: "uatom", display: "atom", name: "Cosmos Hub Atom", symbol: "ATOM"
        }});
        return jsonResponse({ amount: { denom: "uatom", amount: invalidAmount }});
      }),
      error => error.status === 502 && /malformed/.test(error.message)
    );
  }
});

test("Cosmos Hub scanner requires HTTPS LCD configuration and rejects unknown denom syntax", async () => {
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "uatom", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "atom", { COSMOS_HUB_LCD_URL: "https://cosmos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("cosmos-hub", "uatom", { COSMOS_HUB_LCD_URL: "http://cosmos.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

 
test("NEAR scanner reads NEP-141 metadata and total supply without inventing a risk score", async () => {
  const calls = [];
  const encode = value => [...Buffer.from(JSON.stringify(value), "utf8")];
  const out = await scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near-rpc.example.test" }, async (url, init) => {
    const req = JSON.parse(init.body);
    calls.push(req.params.method_name);
    const value = req.params.method_name === "ft_metadata"
      ? { spec: "ft-1.0.0", name: "Wrapped NEAR", symbol: "wNEAR", decimals: 24, icon: null }
      : "1234567890000000000000000";
    return jsonResponse({ result: { result: encode(value), logs: [], block_height: 123 } });
  });
  assert.equal(out.provider, "Configured NEAR RPC · NEP-141");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "nearSymbol").value, "wNEAR");
  assert.equal(out.totalSupply, "1234567890000000000000000");
  assert.deepEqual(calls.sort(), ["ft_metadata", "ft_total_supply"]);
});

test("NEAR scanner rejects malformed NEP-141 decimals and supply values", async () => {
  const encode = value => [...Buffer.from(JSON.stringify(value), "utf8")];
  for (const invalid of [
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: -1 }, supply: "100" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 256 }, supply: "100" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "-1" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "01" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "1e9" },
    { metadata: { spec: "ft-1.0.0", name: "Example", symbol: "EX", decimals: 8 }, supply: "9".repeat(40) }
  ]) {
    await assert.rejects(
      () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near-rpc.example.test" }, async (_url, init) => {
        const method = JSON.parse(init.body).params.method_name;
        const value = method === "ft_metadata" ? invalid.metadata : invalid.supply;
        return jsonResponse({ result: { result: encode(value), logs: [], block_height: 123 } });
      }),
      error => error.status === 422
    );
  }
});

test("NEAR scanner requires HTTPS RPC and validates contract account IDs", async () => {
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("near", "Bad Account", { NEAR_RPC_URL: "https://near.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "http://near.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("NEAR scanner rejects contracts that do not implement valid NEP-141 views", async () => {
  await assert.rejects(
    () => scanNativeAsset("near", "wrap.near", { NEAR_RPC_URL: "https://near.example.test" }, async () => jsonResponse({ result: { result: [...Buffer.from("{}")], logs: [] } })),
    error => error.status === 422
  );
});

 
test("Polkadot Asset Hub scanner reads metadata, supply and roles without assigning a fraud score", async () => {
  const calls = [];
  const out = await scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async url => {
    calls.push(String(url));
    if (String(url).includes("/Metadata")) return jsonResponse({
      at: { hash: "0xblock" }, keys: ["1984"],
      value: { name: "0x54657468657220555344", symbol: "0x55534474", decimals: "6", isFrozen: false }
    });
    return jsonResponse({
      at: { hash: "0xblock", height: "12345" }, keys: ["1984"],
      value: { owner: "owner", issuer: "issuer", admin: "admin", freezer: "freezer", supply: "123456", accounts: "42", status: "Live" }
    });
  });
  assert.equal(out.provider, "Configured Polkadot Asset Hub Sidecar");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "polkadotSymbol").value, "USDt");
  assert.equal(out.signals.find(x => x.key === "polkadotIssuer").value, "issuer");
  assert.equal(out.roles.freezer, "freezer");
  assert.equal(calls.length, 2);
});

test("Polkadot scanner rejects malformed decimals and supply values", async () => {
  for (const invalid of [
    { decimals: " ", supply: "100" },
    { decimals: "6.0", supply: "100" },
    { decimals: -1, supply: "100" },
    { decimals: 31, supply: "100" },
    { decimals: 6, supply: "-1" },
    { decimals: 6, supply: "1.5" },
    { decimals: 6, supply: "01" },
    { decimals: 6, supply: "9".repeat(40) }
  ]) {
    await assert.rejects(
      () => scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async url => {
        if (String(url).includes("/Metadata")) return jsonResponse({
          at: { hash: "0xblock" }, keys: ["1984"],
          value: { name: "0x54657374", symbol: "0x54455354", decimals: invalid.decimals, isFrozen: false }
        });
        return jsonResponse({
          at: { hash: "0xblock" }, keys: ["1984"],
          value: { supply: invalid.supply }
        });
      }),
      error => error.status === 502 && /invalid metadata or supply/.test(error.message)
    );
  }
});

test("Polkadot scanner requires HTTPS Sidecar and validates numeric asset IDs", async () => {
  await assert.rejects(
    () => scanNativeAsset("polkadot", "1984", {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("polkadot", "DOT", { POLKADOT_ASSET_HUB_SIDECAR_URL: "https://sidecar.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("polkadot", "1984", { POLKADOT_ASSET_HUB_SIDECAR_URL: "http://sidecar.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

 
test("Cardano scanner reads native-asset metadata and supply without assigning a fraud score", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  let requestBody;
  const out = await scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async (url, init) => {
    assert.match(String(url), /\/asset_info$/);
    requestBody = JSON.parse(init.body);
    return jsonResponse([{
      policy_id: policyId, asset_name: assetName, asset_name_ascii: "Cyberia0696",
      fingerprint: "asset1example", total_supply: "1000000", mint_cnt: 2, burn_cnt: 1,
      creation_time: 1665182000, minting_tx_hash: "f17b6fafbd1760d5d9defc0334c6a74926fd61a126842ac640b40ffb9c551a31",
      token_registry_metadata: { ticker: "CYB" }, minting_tx_metadata: { "721": {} }
    }]);
  });
  assert.deepEqual(requestBody, { _asset_list: [policyId + "." + assetName] });
  assert.equal(out.provider, "Configured Koios Cardano API");
  assert.equal(out.informational, true);
  assert.equal(out.score, null);
  assert.equal(out.coverage, 0);
  assert.equal(out.signals.find(x => x.key === "cardanoAssetNameAscii").value, "Cyberia0696");
  assert.equal(out.signals.find(x => x.key === "cardanoSupply").value, "1000000");
  assert.equal(out.signals.find(x => x.key === "cardanoMintCount").value, 2);
});

test("Cardano scanner rejects malformed supply, counters, and metadata types", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  const valid = {
    policy_id: policyId, asset_name: assetName, asset_name_ascii: "Cyberia0696",
    fingerprint: "asset1example", total_supply: "1000000", mint_cnt: 2, burn_cnt: 1,
    creation_time: 1665182000, minting_tx_hash: "f17b6fafbd1760d5d9defc0334c6a74926fd61a126842ac640b40ffb9c551a31",
    token_registry_metadata: { ticker: "CYB" }
  };
  for (const [field, value] of [
    ["total_supply", "-1"], ["total_supply", "1.5"], ["total_supply", "1e9"],
    ["total_supply", "01"], ["mint_cnt", -1], ["mint_cnt", 1.5],
    ["burn_cnt", Number.MAX_SAFE_INTEGER + 1], ["creation_time", -1],
    ["asset_name_ascii", 123], ["fingerprint", {}], ["minting_tx_hash", false],
    ["token_registry_metadata", []]
  ]) {
    const asset = { ...valid, [field]: value };
    await assert.rejects(
      () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([asset])),
      error => error.status === 502 && /invalid Cardano/.test(error.message)
    );
  }
});

test("Cardano scanner rejects malformed provider record shapes and non-string identifiers", async () => {
  const policyId = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd";
  const assetName = "4379626572696130363936";
  await assert.rejects(
    () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([null])),
    error => error.status === 502
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", policyId + "." + assetName, { CARDANO_KOIOS_URL: "https://koios.example.test/api/v1" }, async () => jsonResponse([{
      policy_id: 123, asset_name: assetName, total_supply: "100"
    }])),
    error => error.status === 404
  );
});

test("Cardano scanner requires HTTPS Koios and validates policy/name identifiers", async () => {
  const valid = "07697e6ca1e21777ac76f26d0779c53f7d08e47b9e32d23bd8fed9cd.";
  await assert.rejects(
    () => scanNativeAsset("cardano", valid, {}, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", "not-a-policy.name", { CARDANO_KOIOS_URL: "https://koios.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 400
  );
  await assert.rejects(
    () => scanNativeAsset("cardano", valid, { CARDANO_KOIOS_URL: "http://koios.example.test" }, async () => { throw new Error("must not call"); }),
    error => error.status === 503
  );
});

test("TRON metadata cannot inflate security coverage or unlock a numeric score", async () => {
  const out = await scanNativeAsset("tron", "TPYmHEhy5n8TCEfYGqW2rPxsghSfzghPDn", { TRONSCAN_API_KEY: "test-key" }, async () => jsonResponse({
    token_level: "2",
    black_list_type: 0,
    increase_total_supply: 0,
    is_vip: true,
    has_url: false,
    swap_token: true,
    sun_liquidity: "125000",
    open_source: true,
    is_proxy: false
  }));
  assert.ok(out.knownSignals >= 5, "provider metadata should be present for this regression case");
  assert.ok(Math.abs(out.coverage - 100 / 3) < 1e-9);
  assert.equal(out.status, "limited");
  assert.equal(out.score, null);
});
