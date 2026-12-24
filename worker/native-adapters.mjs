const MAX_RESPONSE_BYTES = 1_000_000;
const REQUEST_TIMEOUT_MS = 12_000;
const TRON_TOKEN_PROGRAM = "TRON";
const SOLANA_TOKEN_PROGRAMS = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
]);

function fail(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

async function fetchJson(url, init = {}, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      headers: { Accept: "application/json", ...(init.headers || {}) }
    });
    if (!response.ok) fail("Upstream provider returned HTTP " + response.status, 502);
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_BYTES) fail("Upstream response exceeded the size limit", 502);
    try { return JSON.parse(raw); } catch { fail("Upstream provider returned invalid JSON", 502); }
  } catch (error) {
    if (error.name === "AbortError") fail("Upstream provider timed out", 504);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function result(chain, assetId, provider, signals, coverage, score = null, extra = {}) {
  const known = signals.filter(signal => signal.value !== null && signal.value !== undefined).length;
  return {
    ok: true,
    chain,
    assetId,
    provider,
    retrievedAt: new Date().toISOString(),
    status: coverage >= 70 ? "assessed" : "limited",
    coverage,
    knownSignals: known,
    totalSignals: signals.length,
    score,
    signals,
    ...extra
  };
}

function signal(key, label, value, severity = "info", detail = "") {
  return { key, label, value: value ?? null, severity, detail };
}

function validateTronAddress(address) {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
}
function validateBitcoinAddress(address) {
  return /^(?:[13][a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[ac-hj-np-z02-9]{11,71})$/i.test(address);
}
function validateTonAddress(address) {
  return /^(?:-?\d+:[0-9a-fA-F]{64}|[EU]Q[ A-Za-z0-9_-]{46})$/.test(address.replace(/ /g, ""));
}
function validateSolanaAddress(address) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
}

async function scanTron(address, env, fetchImpl) {
  if (!validateTronAddress(address)) fail("Invalid TRON address format", 400);
  if (!env.TRONSCAN_API_KEY) fail("TRONSCAN_API_KEY is not configured", 503);
  const url = "https://apilist.tronscanapi.com/api/security/token/data?address=" + encodeURIComponent(address);
  const data = await fetchJson(url, { headers: { "TRON-PRO-API-KEY": env.TRONSCAN_API_KEY } }, fetchImpl);
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("TRONSCAN returned no token security record", 404);
  const level = Number(data.token_level);
  const blacklistType = Number(data.black_list_type);
  const supplyControl = Number(data.increase_total_supply);
  const blacklist = blacklistType === 1 ? true : blacklistType === 2 ? false : null;
  const mintable = supplyControl === 1 ? true : supplyControl === 2 ? false : null;
  const tokenLevel = Number.isFinite(level) && level >= 1 && level <= 4 ? level : null;
  const unsafe = level === 4;
  const suspicious = level === 3;
  const isDefaultStub = tokenLevel === null && blacklist === null && mintable === null &&
    data.is_vip !== true && data.has_url !== true && data.swap_token !== true &&
    !(Number(data.sun_liquidity) > 0) && data.open_source !== true && data.is_proxy !== true;
  const signals = [
    signal("providerTokenLevel", "TRONSCAN token level", tokenLevel, unsafe ? "critical" : suspicious ? "high" : "info", "Provider classification; not an independent proof of fraud."),
    signal("mintable", "Supply can be increased", mintable, mintable === true ? "medium" : "info", "TRONSCAN reports whether total supply can be increased."),
    signal("blacklist", "Blacklist capability", blacklist, blacklist === true ? "medium" : "info", "A blacklist mechanism is a control capability, not proof that an address is blocked."),
    signal("openSource", "Source code open", isDefaultStub ? null : typeof data.open_source === "boolean" ? data.open_source : null, data.open_source === false && !isDefaultStub ? "medium" : "info"),
    signal("proxy", "Proxy contract", isDefaultStub ? null : typeof data.is_proxy === "boolean" ? data.is_proxy : null, "info", "Proxy architecture is not automatically malicious."),
    signal("nameContainsUrl", "Name or symbol contains URL", isDefaultStub ? null : typeof data.has_url === "boolean" ? data.has_url : null, data.has_url === true ? "medium" : "info"),
    signal("dexListed", "Listed on Sun.io", isDefaultStub ? null : typeof data.swap_token === "boolean" ? data.swap_token : null, "info"),
    signal("liquidityUsd", "Reported Sun liquidity (USD)", !isDefaultStub && data.sun_liquidity != null && data.sun_liquidity !== "" && Number.isFinite(Number(data.sun_liquidity)) ? Number(data.sun_liquidity) : null, "info")
  ];
  const score = unsafe ? 85 : suspicious ? 55 : mintable === true || blacklist === true || data.has_url === true ? 25 : 0;
  const meaningful = isDefaultStub ? 0 : signals.filter(x => x.value !== null).length;
  return result("tron", address, "TRONSCAN", signals, meaningful / signals.length * 100, meaningful ? score : null, {
    providerClassification: unsafe ? "unsafe" : suspicious ? "suspicious" : level === 2 ? "normal" : level === 1 ? "neutral" : "unknown"
  });
}

async function scanBitcoin(address, fetchImpl) {
  if (!validateBitcoinAddress(address)) fail("Invalid Bitcoin mainnet address format", 400);
  const base = "https://mempool.space/api";
  const [validation, stats, utxos] = await Promise.all([
    fetchJson(base + "/v1/validate-address/" + encodeURIComponent(address), {}, fetchImpl),
    fetchJson(base + "/address/" + encodeURIComponent(address), {}, fetchImpl),
    fetchJson(base + "/address/" + encodeURIComponent(address) + "/utxo", {}, fetchImpl)
  ]);
  if (validation?.isvalid !== true || stats?.address !== address || !Array.isArray(utxos)) fail("Bitcoin provider could not validate this address", 404);
  const confirmed = stats.chain_stats || {};
  const pending = stats.mempool_stats || {};
  const signals = [
    signal("addressValid", "Address validity", true),
    signal("confirmedTransactions", "Confirmed transactions", Number.isFinite(confirmed.tx_count) ? confirmed.tx_count : null),
    signal("confirmedReceivedSats", "Confirmed value received (sats)", Number.isFinite(confirmed.funded_txo_sum) ? confirmed.funded_txo_sum : null),
    signal("confirmedSpentSats", "Confirmed value spent (sats)", Number.isFinite(confirmed.spent_txo_sum) ? confirmed.spent_txo_sum : null),
    signal("unspentOutputs", "Unspent outputs", utxos.length),
    signal("mempoolTransactions", "Unconfirmed transactions", Number.isFinite(pending.tx_count) ? pending.tx_count : null)
  ];
  return result("bitcoin", address, "mempool.space", signals, 0, null, {
    informational: true,
    assessment: "Address activity data only. No fraud attribution or safety verdict is inferred from transaction counts or UTXOs.",
    unspentValueSats: utxos.reduce((sum, item) => sum + (Number.isFinite(item.value) ? item.value : 0), 0)
  });
}

async function scanTon(address, env, fetchImpl) {
  if (!validateTonAddress(address)) fail("Invalid TON address format", 400);
  const headers = { "Content-Type": "application/json" };
  if (env.TONCENTER_API_KEY) headers["X-API-Key"] = env.TONCENTER_API_KEY;
  const data = await fetchJson("https://toncenter.com/api/v2/getTokenData", {
    method: "POST",
    headers,
    body: JSON.stringify({ address })
  }, fetchImpl);
  if (data?.ok !== true || !data.result) fail("TON Center did not return token data for this address", 404);
  const token = data.result;
  if (token.contract_type !== "jetton_master") fail("TON address is not a Jetton master contract", 422);
  const mintable = typeof token.mintable === "boolean" ? token.mintable : null;
  const admin = typeof token.admin_address === "string" && token.admin_address.length > 0 ? token.admin_address : null;
  const metadataType = token.jetton_content?.type || null;
  const signals = [
    signal("jettonMaster", "Jetton master contract", true),
    signal("mintable", "Minting enabled", mintable, mintable === true ? "medium" : "info"),
    signal("adminAddress", "Admin address", admin, admin ? "info" : "unknown", "An admin address is a control point; its existence alone is not proof of malicious intent."),
    signal("metadataType", "Metadata source", metadataType, "info", "Off-chain metadata is not inherently malicious; verify content and provenance separately."),
    signal("totalSupply", "Total supply (base units)", token.total_supply != null ? String(token.total_supply) : null)
  ];
  return result("ton", address, "TON Center", signals, signals.filter(x => x.value !== null).length / signals.length * 100, mintable === true ? 25 : 0, {
    contractType: token.contract_type,
    metadata: token.jetton_content || null
  });
}

function decodeBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
function readU32LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
}
async function solanaRpc(url, method, params, fetchImpl) {
  const data = await fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
  }, fetchImpl);
  if (data.error) fail("Solana RPC error: " + String(data.error.message || "unknown error"), 502);
  return data.result;
}
async function scanSolana(address, env, fetchImpl) {
  if (!validateSolanaAddress(address)) fail("Invalid Solana address format", 400);
  if (!env.SOLANA_RPC_URL) fail("SOLANA_RPC_URL is not configured; use a production RPC provider", 503);
  let rpcUrl;
  try { rpcUrl = new URL(env.SOLANA_RPC_URL); } catch { fail("SOLANA_RPC_URL is invalid", 503); }
  if (rpcUrl.protocol !== "https:" || !rpcUrl.hostname) fail("Solana RPC must use HTTPS", 503);
  const [account, supply] = await Promise.all([
    solanaRpc(env.SOLANA_RPC_URL, "getAccountInfo", [address, { encoding: "base64", commitment: "finalized" }], fetchImpl),
    solanaRpc(env.SOLANA_RPC_URL, "getTokenSupply", [address, { commitment: "finalized" }], fetchImpl)
  ]);
  const value = account?.value;
  if (!value || !SOLANA_TOKEN_PROGRAMS.has(value.owner)) fail("Address is not an SPL Token mint owned by a supported token program", 422);
  const bytes = decodeBase64(value.data?.[0] || "");
  if (bytes.length < 82) fail("SPL mint account data is incomplete", 422);
  const mintAuthority = readU32LE(bytes, 0) !== 0;
  const freezeAuthority = readU32LE(bytes, 46) !== 0;
  const totalAmount = supply?.value?.amount;
  const decimals = supply?.value?.decimals;
  if (typeof totalAmount !== "string" || !Number.isInteger(decimals)) fail("Solana RPC returned incomplete token supply data", 502);
  let largest = null;
  let largestError = null;
  try {
    const holders = await solanaRpc(env.SOLANA_RPC_URL, "getTokenLargestAccounts", [address, { commitment: "finalized" }], fetchImpl);
    const list = Array.isArray(holders?.value) ? holders.value : [];
    if (list.length && BigInt(totalAmount) > 0n) {
      const max = list.reduce((best, item) => BigInt(item.amount) > BigInt(best.amount) ? item : best, list[0]);
      largest = Number((BigInt(max.amount) * 10000n) / BigInt(totalAmount)) / 100;
    }
  } catch (error) { largestError = error.message; }
  const signals = [
    signal("mintAuthority", "Mint authority present", mintAuthority, mintAuthority ? "medium" : "info", "A mint authority can create additional tokens."),
    signal("freezeAuthority", "Freeze authority present", freezeAuthority, freezeAuthority ? "medium" : "info", "A freeze authority can freeze token accounts."),
    signal("largestTokenAccountShare", "Largest token account share", largest, largest !== null && largest >= 80 ? "high" : largest !== null && largest >= 50 ? "medium" : "info", "This is the largest token account, not a beneficial-owner concentration estimate.")
  ];
  const known = signals.filter(x => x.value !== null).length;
  const concentrationWeight = largest !== null && largest >= 80 ? 20 : largest !== null && largest >= 50 ? 10 : 0;
  const authorityWeight = (mintAuthority ? 15 : 0) + (freezeAuthority ? 15 : 0);
  return result("solana", address, "Configured Solana RPC", signals, known / signals.length * 100, Math.min(60, authorityWeight + concentrationWeight), {
    tokenProgram: value.owner,
    supply: totalAmount,
    decimals,
    largestAccountsAvailable: largest !== null,
    ...(largestError ? { largestAccountsNote: largestError } : {})
  });
}

export async function scanNativeAsset(chain, address, env = {}, fetchImpl = fetch) {
  const asset = String(address || "").trim();
  if (!asset || asset.length > 128) fail("Asset address is required", 400);
  switch (chain) {
    case "tron": return scanTron(asset, env, fetchImpl);
    case "bitcoin": return scanBitcoin(asset, fetchImpl);
    case "ton": return scanTon(asset, env, fetchImpl);
    case "solana": return scanSolana(asset, env, fetchImpl);
    default: fail("Unsupported native chain", 400);
  }
}

export function isValidNativeAddress(chain, address) {
  const value = String(address || "").trim();
  switch (chain) {
    case "tron": return validateTronAddress(value);
    case "bitcoin": return validateBitcoinAddress(value);
    case "ton": return validateTonAddress(value);
    case "solana": return validateSolanaAddress(value);
    default: return false;
  }
}
