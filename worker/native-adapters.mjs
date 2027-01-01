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
    let raw;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            fail("Upstream response exceeded the size limit", 502);
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      try { raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { fail("Upstream provider returned invalid UTF-8", 502); }
    } else {
      raw = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        fail("Upstream response exceeded the size limit", 502);
      }
    }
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
    // Never present a numeric risk score when security-data coverage is limited.
    score: coverage >= 70 ? score : null,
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
  const base58 = /^(?:[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
  const bech32 = /^bc1[ac-hj-np-z02-9]{11,71}$/i;
  if (bech32.test(address)) return address === address.toLowerCase() || address === address.toUpperCase();
  return base58.test(address);
}
function validateTonAddress(address) {
  return /^(?:-?\d+:[0-9a-fA-F]{64}|(?:EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46})$/.test(address.replace(/\s/g, ""));
}
function validateSolanaAddress(address) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return false;
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let decoded = 0n;
  for (const character of address) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let byteLength = 0;
  while (decoded > 0n) {
    byteLength++;
    decoded >>= 8n;
  }
  let leadingZeroBytes = 0;
  while (address[leadingZeroBytes] === "1") leadingZeroBytes++;
  return leadingZeroBytes + byteLength === 32;
}

async function scanTron(address, env, fetchImpl) {
  if (!validateTronAddress(address)) fail("Invalid TRON address format", 400);
  if (!env.TRONSCAN_API_KEY) fail("TRONSCAN_API_KEY is not configured", 503);
  const url = "https://apilist.tronscanapi.com/api/security/token/data?address=" + encodeURIComponent(address);
  const data = await fetchJson(url, { headers: { "TRON-PRO-API-KEY": env.TRONSCAN_API_KEY } }, fetchImpl);
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("TRONSCAN returned no token security record", 404);
  const parseProviderEnum = (value, allowed) => {
    if (typeof value === "number" && Number.isInteger(value) && allowed.includes(value)) return value;
    if (typeof value === "string" && allowed.some(item => value === String(item))) return Number(value);
    return null;
  };
  const level = parseProviderEnum(data.token_level, [1, 2, 3, 4]);
  const blacklistType = parseProviderEnum(data.black_list_type, [1, 2]);
  const supplyControl = parseProviderEnum(data.increase_total_supply, [1, 2]);
  const blacklist = blacklistType === 1 ? true : blacklistType === 2 ? false : null;
  const mintable = supplyControl === 1 ? true : supplyControl === 2 ? false : null;
  const tokenLevel = level;
  const unsafe = level === 4;
  const suspicious = level === 3;
  const parseLiquidity = value => {
    if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
    if (typeof value !== "string") return null;
    const normalized = value.trim();
    if (!normalized || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  const liquidityUsd = parseLiquidity(data.sun_liquidity);
  const isDefaultStub = tokenLevel === null && blacklist === null && mintable === null &&
    data.is_vip !== true && data.has_url !== true && data.swap_token !== true &&
    !(liquidityUsd > 0) && data.open_source !== true && data.is_proxy !== true;
  const signals = [
    signal("providerTokenLevel", "TRONSCAN token level", tokenLevel, unsafe ? "critical" : suspicious ? "high" : "info", "Provider classification; not an independent proof of fraud."),
    signal("mintable", "Supply can be increased", mintable, mintable === true ? "medium" : "info", "TRONSCAN reports whether total supply can be increased."),
    signal("blacklist", "Blacklist capability", blacklist, blacklist === true ? "medium" : "info", "A blacklist mechanism is a control capability, not proof that an address is blocked."),
    signal("openSource", "Source code open", isDefaultStub ? null : typeof data.open_source === "boolean" ? data.open_source : null, data.open_source === false && !isDefaultStub ? "medium" : "info"),
    signal("proxy", "Proxy contract", isDefaultStub ? null : typeof data.is_proxy === "boolean" ? data.is_proxy : null, "info", "Proxy architecture is not automatically malicious."),
    signal("nameContainsUrl", "Name or symbol contains URL", isDefaultStub ? null : typeof data.has_url === "boolean" ? data.has_url : null, data.has_url === true ? "medium" : "info"),
    signal("dexListed", "Listed on Sun.io", isDefaultStub ? null : typeof data.swap_token === "boolean" ? data.swap_token : null, "info"),
    signal("liquidityUsd", "Reported Sun liquidity (USD)", !isDefaultStub ? liquidityUsd : null, "info")
  ];
  const score = unsafe ? 85 : suspicious ? 55 : mintable === true || blacklist === true || data.has_url === true ? 25 : 0;
  // Metadata, proxy, DEX-listing, and liquidity fields do not establish security-control coverage.
  // A numeric score requires enough data about token classification and control capabilities.
  const securitySignals = [tokenLevel, mintable, blacklist];
  const securityCoverage = securitySignals.filter(value => value !== null).length / securitySignals.length * 100;
  return result("tron", address, "TRONSCAN", signals, securityCoverage, score, {
    providerClassification: unsafe ? "unsafe" : suspicious ? "suspicious" : level === 2 ? "normal" : level === 1 ? "neutral" : "unknown"
  });
}

async function scanBitcoin(address, fetchImpl) {
  if (!validateBitcoinAddress(address)) fail("Invalid Bitcoin mainnet address format", 400);
  // BIP-173 permits all-lowercase or all-uppercase Bech32, but never mixed case.
  // Use lowercase as the canonical provider/API representation.
  const normalizedAddress = address.toLowerCase().startsWith("bc1") ? address.toLowerCase() : address;
  const base = "https://mempool.space/api";
  const [validation, stats, utxos] = await Promise.all([
    fetchJson(base + "/v1/validate-address/" + encodeURIComponent(normalizedAddress), {}, fetchImpl),
    fetchJson(base + "/address/" + encodeURIComponent(normalizedAddress), {}, fetchImpl),
    fetchJson(base + "/address/" + encodeURIComponent(normalizedAddress) + "/utxo", {}, fetchImpl)
  ]);
  if (validation?.isvalid !== true || stats?.address !== normalizedAddress || !Array.isArray(utxos)) fail("Bitcoin provider could not validate this address", 404);
  if (!utxos.every(item => item && typeof item === "object" && Number.isSafeInteger(item.value) && item.value >= 0)) {
    fail("Bitcoin provider returned malformed UTXO data", 502);
  }
  const confirmed = stats.chain_stats && typeof stats.chain_stats === "object" ? stats.chain_stats : {};
  const pending = stats.mempool_stats && typeof stats.mempool_stats === "object" ? stats.mempool_stats : {};
  const readCounter = value => {
    if (value === undefined || value === null) return null;
    if (!Number.isSafeInteger(value) || value < 0) fail("Bitcoin provider returned malformed address statistics", 502);
    return value;
  };
  const confirmedTransactions = readCounter(confirmed.tx_count);
  const confirmedReceivedSats = readCounter(confirmed.funded_txo_sum);
  const confirmedSpentSats = readCounter(confirmed.spent_txo_sum);
  const mempoolTransactions = readCounter(pending.tx_count);
  const signals = [
    signal("addressValid", "Address validity", true),
    signal("confirmedTransactions", "Confirmed transactions", confirmedTransactions),
    signal("confirmedReceivedSats", "Confirmed value received (sats)", confirmedReceivedSats),
    signal("confirmedSpentSats", "Confirmed value spent (sats)", confirmedSpentSats),
    signal("unspentOutputs", "Unspent outputs", utxos.length),
    signal("mempoolTransactions", "Unconfirmed transactions", mempoolTransactions)
  ];
  const unspentValueSats = utxos.reduce((sum, item) => {
    const next = sum + item.value;
    return Number.isSafeInteger(next) ? next : null;
  }, 0);
  return result("bitcoin", normalizedAddress, "mempool.space", signals, 0, null, {
    informational: true,
    assessment: "Address activity data only. No fraud attribution or safety verdict is inferred from transaction counts or UTXOs.",
    // Never publish an imprecise JavaScript number when the UTXO sum exceeds MAX_SAFE_INTEGER.
    unspentValueSats
  });
}

async function scanTon(address, env, fetchImpl) {
  if (!validateTonAddress(address)) fail("Invalid TON address format", 400);
  const normalizedAddress = address.replace(/\s/g, "");
  const headers = { "Content-Type": "application/json" };
  if (env.TONCENTER_API_KEY) headers["X-API-Key"] = env.TONCENTER_API_KEY;
  const data = await fetchJson("https://toncenter.com/api/v2/getTokenData", {
    method: "POST",
    headers,
    body: JSON.stringify({ address: normalizedAddress })
  }, fetchImpl);
  if (data?.ok !== true || !data.result) fail("TON Center did not return token data for this address", 404);
  const token = data.result;
  if (token.contract_type !== "jetton_master") fail("TON address is not a Jetton master contract", 422);
  const mintable = typeof token.mintable === "boolean" ? token.mintable : null;
  const adminFieldPresent = Object.prototype.hasOwnProperty.call(token, "admin_address");
  const adminCandidate = typeof token.admin_address === "string" ? token.admin_address.trim() : "";
  // Provider fields must be canonical: unlike user-pasted input, embedded whitespace is invalid.
  const admin = adminCandidate && !/\\s/.test(adminCandidate) && validateTonAddress(adminCandidate)
    ? adminCandidate : null;
  // Explicit null means the provider reports no admin; malformed or empty values remain unknown.
  const adminKnown = adminFieldPresent && (token.admin_address === null || admin !== null);
  const metadataType = token.jetton_content?.type || null;
  // Metadata and supply do not prove mint/admin controls are understood.
  const securityCoverage = ([mintable !== null, adminKnown].filter(Boolean).length / 2) * 100;
  const signals = [
    signal("jettonMaster", "Jetton master contract", true),
    signal("mintable", "Minting enabled", mintable, mintable === true ? "medium" : "info"),
    signal("adminAddress", "Admin address", adminKnown ? (admin || false) : null, admin ? "info" : "unknown", "An admin address is a control point; its existence alone is not proof of malicious intent."),
    signal("metadataType", "Metadata source", metadataType, "info", "Off-chain metadata is not inherently malicious; verify content and provenance separately."),
    signal("totalSupply", "Total supply (base units)", token.total_supply != null ? String(token.total_supply) : null)
  ];
  return result("ton", normalizedAddress, "TON Center", signals, securityCoverage, mintable === null ? null : mintable ? 25 : 0, {
    knownSignals: [mintable !== null, adminKnown].filter(Boolean).length,
    totalSignals: 2,
    contractType: token.contract_type,
    metadata: token.jetton_content || null
  });
}

function decodeBase64(value) {
  if (typeof value !== "string" || !value || value.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    fail("Solana RPC returned malformed base64 account data", 502);
  }
  let binary;
  try { binary = atob(value); }
  catch { fail("Solana RPC returned malformed base64 account data", 502); }
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
function readU16LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}
function parseToken2022MintExtensions(bytes) {
  if (bytes.length === 82) return { extensions: [], unsupported: [] };
  if (bytes.length < 166) fail("Token-2022 mint extension layout is incomplete", 422);
  for (let i = 82; i < 165; i++) {
    if (bytes[i] !== 0) fail("Token-2022 mint padding is malformed", 422);
  }
  if (bytes[165] !== 1) fail("Token-2022 extension account type is not a mint", 422);
  const extensions = [];
  const unsupported = [];
  const seen = new Set();
  let offset = 166;
  while (offset < bytes.length) {
    const remaining = bytes.subarray(offset);
    if (remaining.every(byte => byte === 0)) break;
    if (remaining.length < 4) fail("Token-2022 extension TLV header is truncated", 422);
    const type = readU16LE(bytes, offset);
    const length = readU16LE(bytes, offset + 2);
    if (type === 0 && length === 0) {
      if (!remaining.every(byte => byte === 0)) fail("Token-2022 extension padding is malformed", 422);
      break;
    }
    if (type === 0 || seen.has(type)) fail("Token-2022 extension type is invalid or duplicated", 422);
    const start = offset + 4;
    const end = start + length;
    if (end > bytes.length) fail("Token-2022 extension value is truncated", 422);
    seen.add(type);
    const data = bytes.subarray(start, end);
    if (type === 6) {
      if (length !== 1 || data[0] > 2) fail("Token-2022 default account state is malformed", 422);
      extensions.push({ type, name: "Default account state", frozen: data[0] === 2 });
    } else if (type === 12) {
      if (length !== 32) fail("Token-2022 permanent delegate extension is malformed", 422);
      extensions.push({ type, name: "Permanent delegate", active: data.some(byte => byte !== 0) });
    } else if (type === 14) {
      if (length !== 64) fail("Token-2022 transfer hook extension is malformed", 422);
      extensions.push({ type, name: "Transfer hook", active: data.subarray(32).some(byte => byte !== 0) });
    } else {
      unsupported.push(type);
    }
    offset = end;
  }
  return { extensions, unsupported };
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
  if (!Array.isArray(value.data) || value.data.length !== 2 || value.data[1] !== "base64") {
    fail("Solana RPC returned an unsupported mint account data encoding", 502);
  }
  const bytes = decodeBase64(value.data[0]);
  if (bytes.length < 82) fail("SPL mint account data is incomplete", 422);
  if (bytes[45] !== 1) fail("SPL mint account is not initialized", 422);
  const mintAuthorityOption = readU32LE(bytes, 0);
  const freezeAuthorityOption = readU32LE(bytes, 46);
  if (![0, 1].includes(mintAuthorityOption) || ![0, 1].includes(freezeAuthorityOption)) {
    fail("SPL mint account contains invalid authority option tags", 422);
  }
  const mintAuthority = mintAuthorityOption === 1;
  const freezeAuthority = freezeAuthorityOption === 1;
  const totalAmount = supply?.value?.amount;
  const decimals = supply?.value?.decimals;
  const maxU64 = "18446744073709551615";
  const validU64 = amount => typeof amount === "string" &&
    /^(?:0|[1-9]\d*)$/.test(amount) &&
    (amount.length < maxU64.length || (amount.length === maxU64.length && amount <= maxU64));
  if (!validU64(totalAmount) || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    fail("Solana RPC returned malformed token supply or decimals", 502);
  }
  let largest = null;
  let largestError = null;
  try {
    const holders = await solanaRpc(env.SOLANA_RPC_URL, "getTokenLargestAccounts", [address, { commitment: "finalized" }], fetchImpl);
    if (!Array.isArray(holders?.value)) throw new Error("Solana largest-account response is malformed");
    const list = holders.value;
    if (list.some(item => !item || typeof item !== "object" || Array.isArray(item) ||
        !validU64(item.amount) || BigInt(item.amount) > BigInt(totalAmount))) {
      throw new Error("Solana largest-account response contains invalid token amounts");
    }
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
  const isToken2022 = value.owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
  let unsupportedExtensions = [];
  let extensionRiskWeight = 0;
  if (isToken2022) {
    const parsed = parseToken2022MintExtensions(bytes);
    unsupportedExtensions = parsed.unsupported;
    const permanentDelegate = parsed.extensions.find(x => x.type === 12);
    const transferHook = parsed.extensions.find(x => x.type === 14);
    const defaultState = parsed.extensions.find(x => x.type === 6);
    const hasPermanentDelegate = permanentDelegate?.active === true;
    const hasTransferHook = transferHook?.active === true;
    const defaultsToFrozen = defaultState?.frozen === true;
    signals.push(
      signal("token2022PermanentDelegate", "Permanent delegate", hasPermanentDelegate, hasPermanentDelegate ? "high" : "info",
        hasPermanentDelegate ? "A permanent delegate can transfer or burn tokens from any holder account." : "No active permanent delegate was found in the parsed mint extensions."),
      signal("token2022TransferHook", "Transfer hook", hasTransferHook, hasTransferHook ? "medium" : "info",
        hasTransferHook ? "Transfers invoke a configured external program; this can add rules or prevent transfers." : "No active transfer hook was found in the parsed mint extensions."),
      signal("token2022DefaultFrozen", "New accounts default to frozen", defaultsToFrozen, defaultsToFrozen ? "medium" : "info",
        defaultsToFrozen ? "New token accounts start frozen and require an authorized thaw before normal use." : "The mint does not configure new token accounts to start frozen.")
    );
    extensionRiskWeight = (hasPermanentDelegate ? 25 : 0) + (hasTransferHook ? 10 : 0) + (defaultsToFrozen ? 15 : 0);
    signals.push(signal(
      "token2022Extensions",
      "Token-2022 extension coverage",
      unsupportedExtensions.length ? null : parsed.extensions.map(x => x.name),
      unsupportedExtensions.length ? "unknown" : "info",
      unsupportedExtensions.length
        ? "Some Token-2022 extension types are not yet analyzed (type IDs: " + unsupportedExtensions.join(", ") + "). The scan is limited and no overall risk score is issued."
        : "The currently supported extension checks were parsed. This does not constitute a complete audit of token behavior."
    ));
  }
  const known = signals.filter(x => x.value !== null).length;
  const concentrationWeight = largest !== null && largest >= 80 ? 20 : largest !== null && largest >= 50 ? 10 : 0;
  const authorityWeight = (mintAuthority ? 15 : 0) + (freezeAuthority ? 15 : 0);
  const limitedExtensions = isToken2022 && unsupportedExtensions.length > 0;
  const incompleteCoverage = limitedExtensions || largest === null;
  const score = incompleteCoverage ? null : Math.min(60, authorityWeight + concentrationWeight + extensionRiskWeight);
  return result("solana", address, "Configured Solana RPC", signals, known / signals.length * 100, score, {
    tokenProgram: value.owner,
    supply: totalAmount,
    decimals,
    largestAccountsAvailable: largest !== null,
    ...(incompleteCoverage ? { status: "limited", score: null } : {}),
    ...(limitedExtensions ? { extensionAnalysis: "partial" } : isToken2022 ? { extensionAnalysis: "supported-subset" } : {}),
    ...(largestError ? { largestAccountsNote: largestError } : {})
  });
}

function validateSuiCoinType(value) {
  return /^0x[0-9a-fA-F]{1,64}::[A-Za-z_][A-Za-z0-9_]*::[A-Za-z_][A-Za-z0-9_]*$/.test(String(value || "").trim());
}
function suiCapabilityStatus(field) {
  if (field === null || field === undefined) return null;
  const raw = typeof field === "object" ? (field.value ?? field.status) : field;
  if (raw === true || raw === 1 || raw === "1" || raw === "2") return true;
  if (raw === false || raw === 0 || raw === "0") return false;
  return null;
}
function suiCapabilityOwner(field) {
  if (!field || typeof field !== "object") return null;
  const owner = field.cap_owner ?? field.authority ?? null;
  return typeof owner === "string" && owner.trim() ? owner.trim() : null;
}
function extractSuiToken(payload, coinType) {
  if (String(payload?.code) !== "1" || !payload.result || typeof payload.result !== "object") {
    fail("GoPlus returned no Sui security result", 502);
  }
  const resultData = payload.result;
  if (Array.isArray(resultData)) {
    return resultData.find(item => String(item?.coin_type || item?.address || "").toLowerCase() === coinType.toLowerCase()) || null;
  }
  const key = Object.keys(resultData).find(item => item.toLowerCase() === coinType.toLowerCase());
  if (key) return resultData[key];
  if (["mintable", "blacklist", "contract_upgradeable", "metadata_modifiable"].some(field => field in resultData)) return resultData;
  return null;
}
async function scanSui(coinType, env, fetchImpl) {
  if (!validateSuiCoinType(coinType)) fail("Use Sui coin type format 0xPACKAGE::module::COIN", 400);
  const url = "https://api.gopluslabs.io/api/v1/sui/token_security?contract_addresses=" + encodeURIComponent(coinType);
  const headers = {};
  if (env.GOPLUS_ACCESS_TOKEN) headers.Authorization = "Bearer " + env.GOPLUS_ACCESS_TOKEN;
  const payload = await fetchJson(url, { headers }, fetchImpl);
  const data = extractSuiToken(payload, coinType);
  if (!data || typeof data !== "object") fail("GoPlus has no Sui token record for this coin type", 404);

  const metadataModifiable = suiCapabilityStatus(data.metadata_modifiable);
  const mintable = suiCapabilityStatus(data.mintable);
  const blacklist = suiCapabilityStatus(data.blacklist);
  const upgradeable = suiCapabilityStatus(data.contract_upgradeable);
  // GoPlus documents only "1" as a positive trust-list marker. Any other
  // value is absence of that marker, not evidence that the token is untrusted.
  const trusted = data.trusted_token === true || data.trusted_token === 1 || data.trusted_token === "1"
    ? true : null;
  const core = [metadataModifiable, mintable, blacklist, upgradeable];
  const known = core.filter(value => value !== null).length;
  const coverage = known / core.length * 100;
  const score = Math.min(100,
    (metadataModifiable ? 10 : 0) +
    (blacklist ? 20 : 0) +
    (upgradeable ? 25 : 0)
  );
  const owners = {
    metadata: suiCapabilityOwner(data.metadata_modifiable),
    mint: suiCapabilityOwner(data.mintable),
    blacklist: suiCapabilityOwner(data.blacklist),
    upgrade: suiCapabilityOwner(data.contract_upgradeable)
  };
  const tokenName = typeof data.name === "string" ? data.name : data.name?.name || null;
  const tokenSymbol = typeof data.symbol === "string" ? data.symbol : data.name?.symbol || null;
  const signals = [
    signal("suiMetadataModifiable", "Metadata modifiable", metadataModifiable, metadataModifiable ? "medium" : "info", "A mutable metadata capability can change token presentation."),
    signal("suiMintable", "Mint capability", mintable, "info", "A mint capability may allow additional supply to be created; it is not by itself evidence of malicious behavior."),
    signal("suiBlacklist", "Blacklist capability", blacklist, blacklist ? "high" : "info", "A blacklist capability may restrict token holders."),
    signal("suiUpgradeable", "Contract upgradeable", upgradeable, upgradeable ? "high" : "info", "An upgrade capability can change token logic."),
    signal("suiMetadataCapOwner", "Metadata capability owner", owners.metadata),
    signal("suiMintCapOwner", "Mint capability owner", owners.mint),
    signal("suiBlacklistCapOwner", "Blacklist capability owner", owners.blacklist),
    signal("suiUpgradeCapOwner", "Upgrade capability owner", owners.upgrade),
    signal("suiTrustedToken", "GoPlus trusted-token marker", trusted, "info", "Absence of this marker is not evidence that a token is malicious."),
    signal("suiName", "Token name", tokenName),
    signal("suiSymbol", "Token symbol", tokenSymbol),
    signal("suiCreator", "Token creator", data.creator || null),
    signal("suiTotalSupply", "Total supply", data.total_supply || null)
  ];
  return result("sui", coinType, "GoPlus Sui Token Security", signals, coverage, coverage >= 70 ? score : null, {
    knownSignals: known,
    totalSignals: core.length,
    providerClassification: coverage < 70 ? "limited" : score >= 50 ? "high risk" : score >= 20 ? "moderate risk" : "lower risk",
    capabilityOwners: owners,
    trustedToken: trusted
  });
}


function validateAptosMetadataAddress(value) {
  return /^0x[0-9a-fA-F]{1,64}$/.test(String(value || "").trim());
}
function aptosResource(resources, suffix) {
  return resources.find(item => typeof item?.type === "string" && item.type.endsWith(suffix))?.data || null;
}
async function scanAptos(metadataAddress, env, fetchImpl) {
  if (!validateAptosMetadataAddress(metadataAddress)) fail("Use the Aptos fungible-asset metadata object address (0x followed by up to 64 hex characters)", 400);
  if (!env.APTOS_RPC_URL) fail("APTOS_RPC_URL is not configured; use an authenticated production Aptos fullnode", 503);
  let endpoint;
  try { endpoint = new URL(env.APTOS_RPC_URL); } catch { fail("APTOS_RPC_URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("Aptos RPC must use HTTPS", 503);
  const base = env.APTOS_RPC_URL.replace(/\/+$/, "");
  const resources = await fetchJson(base + "/v1/accounts/" + encodeURIComponent(metadataAddress) + "/resources", {}, fetchImpl);
  if (!Array.isArray(resources)) fail("Aptos fullnode returned an invalid resources response", 502);
  const metadata = aptosResource(resources, "::fungible_asset::Metadata");
  if (!metadata) fail("Aptos object does not expose fungible_asset::Metadata", 422);
  const supply = aptosResource(resources, "::fungible_asset::Supply");
  const concurrentSupply = aptosResource(resources, "::fungible_asset::ConcurrentSupply");
  const maximum = supply?.maximum_supply;
  const maximumValue = maximum && typeof maximum === "object"
    ? (maximum.vec?.[0] ?? maximum.value ?? null)
    : maximum ?? null;
  const currentSupply = supply?.current ?? concurrentSupply?.current?.value ?? null;
  const name = typeof metadata.name === "string" ? metadata.name : null;
  const symbol = typeof metadata.symbol === "string" ? metadata.symbol : null;
  const decimals = metadata.decimals;
  const maxU128 = "340282366920938463463374607431768211455";
  const validSupply = value => typeof value === "string" &&
    /^(?:0|[1-9]\d*)$/.test(value) &&
    (value.length < maxU128.length || (value.length === maxU128.length && value <= maxU128));
  if (typeof metadata.name !== "string" || typeof metadata.symbol !== "string" ||
      !Number.isInteger(decimals) || decimals < 0 || decimals > 32 ||
      (currentSupply !== null && !validSupply(currentSupply)) ||
      (maximumValue !== null && !validSupply(maximumValue)) ||
      (supply && (typeof supply !== "object" || Array.isArray(supply))) ||
      (concurrentSupply && (typeof concurrentSupply !== "object" || Array.isArray(concurrentSupply)))) {
    fail("Aptos fullnode returned malformed fungible-asset metadata or supply", 502);
  }
  const dispatch = metadata.dispatch_function && typeof metadata.dispatch_function === "object"
    ? metadata.dispatch_function : null;
  const untransferable = resources.some(item => typeof item?.type === "string" && item.type.endsWith("::fungible_asset::Untransferable"));
  const signals = [
    signal("aptosName", "Asset name", name),
    signal("aptosSymbol", "Asset symbol", symbol),
    signal("aptosDecimals", "Decimals", decimals),
    signal("aptosCurrentSupply", "Current supply (base units)", currentSupply === null ? null : String(currentSupply)),
    signal("aptosMaximumSupply", "Maximum supply (base units)", maximumValue === null ? null : String(maximumValue)),
    signal("aptosDispatchFunction", "Custom transfer dispatch configured", dispatch === null ? null : true, dispatch ? "info" : "unknown", "Custom dispatch logic can alter transfer behavior; its code must be reviewed separately."),
    signal("aptosUntransferable", "Untransferable asset marker", resources.some(item => typeof item?.type === "string" && item.type.endsWith("::fungible_asset::Untransferable")), "info", "This marker indicates a transfer restriction, not malicious intent."),
    signal("aptosMintCapability", "Mint capability control", null, "unknown", "Aptos MintRef may be stored in custom resources; metadata resources alone cannot prove whether mint authority exists or was discarded."),
    signal("aptosTransferCapability", "Transfer/freeze capability control", null, "unknown", "TransferRef may be stored in custom resources; metadata resources alone cannot prove whether transfer control exists.")
  ];
  return result("aptos", metadataAddress, "Configured Aptos Fullnode REST API", signals, 0, null, {
    informational: true,
    assetStandard: "Aptos Fungible Asset",
    assessment: "On-chain metadata and supply only. Move capability ownership and custom transfer logic require package/resource analysis; no safety verdict is inferred.",
    capabilityAnalysis: "incomplete",
    metadataObjectAddress: metadataAddress
  });
}


function validateCosmosDenom(value) {
  const denom = String(value || "").trim();
  return denom === "uatom" || /^ibc\/[0-9A-Fa-f]{64}$/.test(denom);
}
async function scanCosmosHub(denom, env, fetchImpl) {
  if (!validateCosmosDenom(denom)) fail("Use the Cosmos Hub native denom uatom or an IBC denom in ibc/<64-hex> format", 400);
  if (!env.COSMOS_HUB_LCD_URL) fail("COSMOS_HUB_LCD_URL is not configured; use an authenticated production Cosmos Hub LCD endpoint", 503);
  let endpoint;
  try { endpoint = new URL(env.COSMOS_HUB_LCD_URL); } catch { fail("COSMOS_HUB_LCD_URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("Cosmos Hub LCD must use HTTPS", 503);
  const base = env.COSMOS_HUB_LCD_URL.replace(/\/+$/, "");
  const encoded = encodeURIComponent(denom);
  const [metadataPayload, supplyPayload] = await Promise.all([
    fetchJson(base + "/cosmos/bank/v1beta1/denoms_metadata/" + encoded, {}, fetchImpl),
    fetchJson(base + "/cosmos/bank/v1beta1/supply/" + encoded, {}, fetchImpl)
  ]);
  const metadata = metadataPayload?.metadata;
  const amount = supplyPayload?.amount;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata) ||
      metadata.base !== denom || !amount || typeof amount !== "object" || Array.isArray(amount) ||
      amount.denom !== denom || typeof amount.amount !== "string" ||
      !/^(?:0|[1-9]\d*)$/.test(amount.amount) || amount.amount.length > 78) {
    fail("Cosmos Hub LCD returned incomplete, malformed, or mismatched denomination data", 502);
  }
  const symbol = metadata.symbol || metadata.display || null;
  const signals = [
    signal("cosmosDenom", "Base denomination", metadata.base),
    signal("cosmosName", "Asset name", metadata.name || null),
    signal("cosmosSymbol", "Asset symbol", symbol),
    signal("cosmosDisplayDenom", "Display denomination", metadata.display || null),
    signal("cosmosSupply", "On-chain supply (base units)", amount.amount),
    signal("cosmosDescription", "Provider metadata description", metadata.description || null, "info", "Issuer-supplied metadata is descriptive and is not a security certification.")
  ];
  return result("cosmos-hub", denom, "Configured Cosmos Hub LCD", signals, 0, null, {
    informational: true,
    assessment: "Denomination metadata and supply only. Cosmos Hub native issuance is governed by chain economics; these reads do not establish token fraud or safety.",
    assetType: denom === "uatom" ? "Cosmos Hub native ATOM" : "IBC denomination on Cosmos Hub",
    metadata,
    supply: amount.amount
  });
}


function validateNearAccountId(value) {
  const account = String(value || "").trim();
  return /^(?=.{2,64}$)[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(account);
}
function decodeNearViewResult(payload, methodName) {
  if (payload?.error) fail("NEAR RPC error: " + String(payload.error.message || payload.error), 502);
  const bytes = payload?.result?.result;
  if (!Array.isArray(bytes) || bytes.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
    fail("NEAR " + methodName + " returned an invalid byte array", 502);
  }
  let decoded;
  try { decoded = new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)); }
  catch { fail("NEAR " + methodName + " returned invalid UTF-8", 502); }
  try { return JSON.parse(decoded); }
  catch { fail("NEAR " + methodName + " returned invalid JSON", 502); }
}
async function nearViewCall(url, accountId, methodName, fetchImpl) {
  const payload = await fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: "cryptalis", method: "query",
      params: { request_type: "call_function", finality: "final", account_id: accountId, method_name: methodName, args_base64: "e30=" }
    })
  }, fetchImpl);
  return decodeNearViewResult(payload, methodName);
}
async function scanNear(accountId, env, fetchImpl) {
  if (!validateNearAccountId(accountId)) fail("Use a valid NEAR fungible-token contract account ID", 400);
  if (!env.NEAR_RPC_URL) fail("NEAR_RPC_URL is not configured; use an authenticated production NEAR mainnet RPC endpoint", 503);
  let endpoint;
  try { endpoint = new URL(env.NEAR_RPC_URL); } catch { fail("NEAR_RPC_URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("NEAR RPC must use HTTPS", 503);
  const [metadata, totalSupply] = await Promise.all([
    nearViewCall(env.NEAR_RPC_URL, accountId, "ft_metadata", fetchImpl),
    nearViewCall(env.NEAR_RPC_URL, accountId, "ft_total_supply", fetchImpl)
  ]);
  if (!metadata || metadata.spec !== "ft-1.0.0" || typeof metadata.name !== "string" ||
      typeof metadata.symbol !== "string" || !Number.isInteger(metadata.decimals) ||
      metadata.decimals < 0 || metadata.decimals > 255 ||
      typeof totalSupply !== "string" || !/^(?:0|[1-9]\d*)$/.test(totalSupply) ||
      totalSupply.length > 39 || (totalSupply.length === 39 && totalSupply > "340282366920938463463374607431768211455")) {
    fail("NEAR contract did not return valid NEP-141 metadata and supply", 422);
  }
  const signals = [
    signal("nearName", "Token name", metadata.name),
    signal("nearSymbol", "Token symbol", metadata.symbol),
    signal("nearDecimals", "Decimals", metadata.decimals),
    signal("nearTotalSupply", "Total supply (base units)", totalSupply),
    signal("nearSpec", "Fungible-token standard", metadata.spec),
    signal("nearIcon", "Metadata icon URI", metadata.icon || null, "info", "An issuer-provided icon URI is not a security certification.")
  ];
  return result("near", accountId, "Configured NEAR RPC · NEP-141", signals, 0, null, {
    informational: true,
    assessment: "NEP-141 metadata and total supply only. Contract code, owner controls, minting, pausing, and transfer restrictions require separate Move/WASM analysis; no safety verdict is inferred.",
    tokenStandard: metadata.spec,
    metadata,
    totalSupply
  });
}


function validatePolkadotAssetId(value) {
  const raw = String(value || "").trim();
  if (!/^\d{1,10}$/.test(raw)) return false;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id >= 0 && id <= 4294967295;
}
function decodeHexText(value) {
  if (typeof value !== "string") return null;
  const hex = value.startsWith("0x") ? value.slice(2) : value;
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return null; }
}
async function scanPolkadot(assetId, env, fetchImpl) {
  if (!validatePolkadotAssetId(assetId)) fail("Use a numeric Polkadot Asset Hub asset ID", 400);
  if (!env.POLKADOT_ASSET_HUB_SIDECAR_URL) fail("POLKADOT_ASSET_HUB_SIDECAR_URL is not configured; use a production Polkadot Asset Hub Sidecar endpoint", 503);
  let endpoint;
  try { endpoint = new URL(env.POLKADOT_ASSET_HUB_SIDECAR_URL); } catch { fail("Polkadot Sidecar URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("Polkadot Sidecar must use HTTPS", 503);
  const base = env.POLKADOT_ASSET_HUB_SIDECAR_URL.replace(/\/+$/, "");
  const query = "?keys%5B%5D=" + encodeURIComponent(assetId);
  const [metadataPayload, assetPayload] = await Promise.all([
    fetchJson(base + "/pallets/assets/storage/Metadata" + query, {}, fetchImpl),
    fetchJson(base + "/pallets/assets/storage/Asset" + query, {}, fetchImpl)
  ]);
  const metadata = metadataPayload?.value;
  const asset = assetPayload?.value;
  if (!metadata || !asset || !assetPayload?.at?.hash || String(assetPayload?.keys?.[0]) !== assetId) {
    fail("Polkadot Asset Hub Sidecar returned incomplete or mismatched asset data", 502);
  }
  const name = decodeHexText(metadata.name);
  const symbol = decodeHexText(metadata.symbol);
  const decimalsRaw = metadata.decimals;
  const decimals = typeof decimalsRaw === "number" && Number.isSafeInteger(decimalsRaw)
    ? decimalsRaw
    : typeof decimalsRaw === "string" && /^(?:0|[1-9]\d*)$/.test(decimalsRaw)
      ? Number(decimalsRaw) : null;
  const supply = asset.supply;
  const maxU128 = "340282366920938463463374607431768211455";
  const validSupply = typeof supply === "string" &&
    /^(?:0|[1-9]\d*)$/.test(supply) &&
    (supply.length < maxU128.length || (supply.length === maxU128.length && supply <= maxU128));
  if (!validSupply || !Number.isInteger(decimals) || decimals < 0 || decimals > 30) {
    fail("Polkadot Asset Hub returned invalid metadata or supply fields", 502);
  }
  const signals = [
    signal("polkadotName", "Asset name", name),
    signal("polkadotSymbol", "Asset symbol", symbol),
    signal("polkadotDecimals", "Decimals", decimals),
    signal("polkadotSupply", "Total supply (base units)", supply),
    signal("polkadotOwner", "Asset owner", asset.owner || null, "info", "The owner can reassign asset roles and manage metadata."),
    signal("polkadotIssuer", "Issuer role", asset.issuer || null, "info", "The issuer can mint or burn asset units."),
    signal("polkadotAdmin", "Admin role", asset.admin || null, "info", "The admin can force transfers and unfreeze accounts."),
    signal("polkadotFreezer", "Freezer role", asset.freezer || null, "info", "The freezer can freeze accounts or the asset class."),
    signal("polkadotStatus", "Asset status", asset.status || null),
    signal("polkadotFrozen", "Metadata frozen flag", typeof metadata.isFrozen === "boolean" ? metadata.isFrozen : null),
    signal("polkadotHolderCount", "Holder account count", asset.accounts != null ? String(asset.accounts) : null)
  ];
  return result("polkadot", assetId, "Configured Polkadot Asset Hub Sidecar", signals, 0, null, {
    informational: true,
    assessment: "Asset Hub metadata, supply and role assignments only. Role capabilities are control points, not proof of fraud; no safety verdict is inferred.",
    assetHub: "Polkadot Asset Hub",
    blockHash: assetPayload.at.hash,
    blockHeight: assetPayload.at.height ?? null,
    metadata,
    roles: { owner: asset.owner || null, issuer: asset.issuer || null, admin: asset.admin || null, freezer: asset.freezer || null }
  });
}


function parseCardanoAssetId(value) {
  const parts = String(value || "").trim().split(".");
  if (parts.length !== 2) return null;
  const [policyId, assetName] = parts;
  if (!/^[0-9a-fA-F]{56}$/.test(policyId) || !/^(?:[0-9a-fA-F]{2}){0,32}$/.test(assetName)) return null;
  return { policyId: policyId.toLowerCase(), assetName: assetName.toLowerCase() };
}
async function scanCardano(assetId, env, fetchImpl) {
  const parsed = parseCardanoAssetId(assetId);
  if (!parsed) fail("Use Cardano asset format policyId.assetNameHex (56 hex policy ID, 0–64 hex asset-name characters)", 400);
  if (!env.CARDANO_KOIOS_URL) fail("CARDANO_KOIOS_URL is not configured; use a production Koios mainnet endpoint", 503);
  let endpoint;
  try { endpoint = new URL(env.CARDANO_KOIOS_URL); } catch { fail("Cardano Koios URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("Cardano Koios endpoint must use HTTPS", 503);
  const base = env.CARDANO_KOIOS_URL.replace(/\/+$/, "");
  const payload = await fetchJson(base + "/asset_info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ _asset_list: [parsed.policyId + "." + parsed.assetName] })
  }, fetchImpl);
  if (!Array.isArray(payload)) fail("Koios returned an invalid asset-info response", 502);
  if (!payload.every(item => item && typeof item === "object" && !Array.isArray(item))) {
    fail("Koios returned malformed Cardano asset records", 502);
  }
  const asset = payload.find(item =>
    typeof item.policy_id === "string" && item.policy_id.toLowerCase() === parsed.policyId &&
    typeof item.asset_name === "string" && item.asset_name.toLowerCase() === parsed.assetName
  );
  if (!asset) fail("Koios has no record for this Cardano native asset", 404);
  const supply = asset.total_supply;
  const validOptionalCount = value => value === undefined || value === null ||
    (Number.isSafeInteger(value) && value >= 0);
  const validOptionalText = value => value === undefined || value === null || typeof value === "string";
  if (typeof supply !== "string" || !/^(?:0|[1-9]\d*)$/.test(supply) || supply.length > 78 ||
      !validOptionalCount(asset.mint_cnt) || !validOptionalCount(asset.burn_cnt) ||
      !validOptionalCount(asset.creation_time) ||
      !validOptionalText(asset.asset_name_ascii) || !validOptionalText(asset.fingerprint) ||
      !validOptionalText(asset.minting_tx_hash)) {
    fail("Koios returned invalid Cardano asset supply or metadata fields", 502);
  }
  const registry = asset.token_registry_metadata ?? null;
  if (registry !== null && (typeof registry !== "object" || Array.isArray(registry))) {
    fail("Koios returned invalid Cardano token-registry metadata", 502);
  }
  const signals = [
    signal("cardanoPolicyId", "Minting policy ID", parsed.policyId),
    signal("cardanoAssetName", "Asset name (hex)", parsed.assetName),
    signal("cardanoAssetNameAscii", "Asset name (ASCII)", asset.asset_name_ascii || null),
    signal("cardanoFingerprint", "CIP-14 asset fingerprint", asset.fingerprint || null),
    signal("cardanoSupply", "Total supply (base units)", supply),
    signal("cardanoMintCount", "Minting event count", Number.isInteger(asset.mint_cnt) ? asset.mint_cnt : null),
    signal("cardanoBurnCount", "Burn event count", Number.isInteger(asset.burn_cnt) ? asset.burn_cnt : null),
    signal("cardanoCreationTime", "Asset creation time (Unix)", Number.isInteger(asset.creation_time) ? asset.creation_time : null),
    signal("cardanoFirstMintTx", "First mint transaction", asset.minting_tx_hash || null),
    signal("cardanoRegistryMetadata", "Token registry metadata present", registry !== null, "info", "Registry metadata is descriptive and does not prove policy-script safety.")
  ];
  return result("cardano", parsed.policyId + "." + parsed.assetName, "Configured Koios Cardano API", signals, 0, null, {
    informational: true,
    assessment: "Asset identity, supply and mint/burn history only. The native minting policy script, signer thresholds and script dependencies are not evaluated; no safety verdict is inferred.",
    assetStandard: "Cardano native asset",
    policyId: parsed.policyId,
    assetNameHex: parsed.assetName,
    totalSupply: supply,
    registryMetadata: registry,
    mintingMetadata: asset.minting_tx_metadata || null
  });
}

function parseXrplAssetId(value) {
  const parts = String(value || "").trim().split(":");
  if (parts.length !== 2) return null;
  const [issuer, currency] = parts;
  if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(issuer)) return null;
  if (!/^(?:[A-Za-z0-9]{3}|[A-Fa-f0-9]{40})$/.test(currency)) return null;
  return { issuer, currency };
}
async function xrplRpc(url, method, params, fetchImpl) {
  const data = await fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method, params: [params] })
  }, fetchImpl);
  if (data.error) fail("XRPL RPC error: " + String(data.error.message || data.error), 502);
  const result = data.result;
  if (!result || result.status === "error" || result.error) {
    const code = String(result?.error || result?.error_code || "unknown");
    fail("XRPL " + method + " failed: " + code, code === "actNotFound" ? 404 : 502);
  }
  return result;
}
async function scanXrpl(assetId, env, fetchImpl) {
  const parsed = parseXrplAssetId(assetId);
  if (!parsed) fail("Use XRP Ledger asset format issuerAddress:CURRENCY", 400);
  if (!env.XRPL_RPC_URL) fail("XRPL_RPC_URL is not configured", 503);
  let endpoint;
  try { endpoint = new URL(env.XRPL_RPC_URL); } catch { fail("XRPL_RPC_URL is invalid", 503); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname) fail("XRPL RPC must use HTTPS", 503);
  const accountInfo = await xrplRpc(env.XRPL_RPC_URL, "account_info", {
    account: parsed.issuer, ledger_index: "validated"
  }, fetchImpl);
  const account = accountInfo.account_data;
  if (!account || account.Account !== parsed.issuer) fail("XRPL issuer account was not found", 404);
  if (!Number.isSafeInteger(account.Flags) || account.Flags < 0 || account.Flags > 0xffffffff) {
    fail("XRPL returned invalid issuer account flags", 502);
  }
  const flags = account.Flags;
  const flagMap = accountInfo.account_flags && typeof accountInfo.account_flags === "object" && !Array.isArray(accountInfo.account_flags)
    ? accountInfo.account_flags : {};
  const flag = (name, mask) => typeof flagMap[name] === "boolean" ? flagMap[name] : Number.isFinite(flags) ? (flags & mask) !== 0 : null;
  const globalFreeze = flag("lsfGlobalFreeze", 4194304);
  const clawback = flag("lsfAllowTrustLineClawback", 2147483648);
  const requireAuth = flag("lsfRequireAuth", 262144);
  const noFreeze = flag("lsfNoFreeze", 2097152);
  const defaultRipple = flag("lsfDefaultRipple", 8388608);
  const lines = [];
  let marker = null;
  let complete = true;
  for (let page = 0; page < 3; page++) {
    const params = { account: parsed.issuer, ledger_index: "validated", limit: 400, ...(marker ? { marker } : {}) };
    const response = await xrplRpc(env.XRPL_RPC_URL, "account_lines", params, fetchImpl);
    if (!Array.isArray(response.lines)) fail("XRPL returned an invalid trust-line response", 502);
    if (!response.lines.every(line =>
      line && typeof line === "object" && !Array.isArray(line) &&
      typeof line.currency === "string" &&
      typeof line.balance === "string" &&
      /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(line.balance) &&
      Number.isFinite(Number(line.balance)) &&
      (line.freeze === undefined || typeof line.freeze === "boolean") &&
      (line.deep_freeze === undefined || typeof line.deep_freeze === "boolean")
    )) fail("XRPL returned malformed trust-line data", 502);
    lines.push(...response.lines.filter(line => line.currency.toUpperCase() === parsed.currency.toUpperCase()));
    marker = response.marker || null;
    if (!marker) break;
    if (page === 2) complete = false;
  }
  const balances = lines.map(line => Math.abs(Number(line.balance))).filter(value => Number.isFinite(value) && value > 0);
  const totalBalance = balances.reduce((sum, value) => sum + value, 0);
  const largestShare = complete && totalBalance > 0 && balances.length ? Math.max(...balances) / totalBalance : null;
  const frozenTrustlines = lines.filter(line => line.freeze === true || line.deep_freeze === true).length;
  const signals = [
    signal("globalFreeze", "Issuer global freeze enabled", globalFreeze, globalFreeze === true ? "critical" : "info", "A global freeze affects all trust-line tokens issued by this account."),
    signal("clawback", "Issuer clawback enabled", clawback, clawback === true ? "medium" : "info", "The issuer can claw back issued trust-line token balances."),
    signal("requireAuth", "Authorized trust lines required", requireAuth, requireAuth === true ? "medium" : "info", "Holders may need explicit issuer authorization to hold this asset."),
    signal("noFreeze", "Issuer permanently gave up freeze ability", noFreeze, "info"),
    signal("defaultRipple", "Default rippling enabled", defaultRipple, "info", "This is commonly required for issued trust-line tokens and is not a fraud indicator."),
    signal("trustlineCount", "Matching trust lines", lines.length, "info"),
    signal("trustlineScanComplete", "Trust-line scan complete", complete, "info"),
    signal("frozenTrustlines", "Frozen matching trust lines", frozenTrustlines, frozenTrustlines > 0 ? "medium" : "info"),
    signal("largestTrustlineShare", "Largest trust-line balance share", largestShare, "info", "This is an issuer-side trust-line share, not beneficial-owner concentration.")
  ];
  const known = signals.filter(item => item.value !== null).length;
  const score = globalFreeze === true ? 85 : (clawback === true ? 35 : 0) + (requireAuth === true ? 10 : 0) + (frozenTrustlines > 0 ? 10 : 0);
  return result("xrpl", assetId, "Configured XRPL RPC", signals, complete ? known / signals.length * 100 : Math.min(69, known / signals.length * 100), score, {
    issuer: parsed.issuer,
    currency: parsed.currency,
    trustlineScanComplete: complete,
    ledgerIndex: accountInfo.ledger_index ?? null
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
    case "xrpl": return scanXrpl(asset, env, fetchImpl);
    case "sui": return scanSui(asset, env, fetchImpl);
    case "aptos": return scanAptos(asset, env, fetchImpl);
    case "cosmos-hub": return scanCosmosHub(asset, env, fetchImpl);
    case "near": return scanNear(asset, env, fetchImpl);
    case "polkadot": return scanPolkadot(asset, env, fetchImpl);
    case "cardano": return scanCardano(asset, env, fetchImpl);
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
    case "xrpl": return parseXrplAssetId(value) !== null;
    case "sui": return validateSuiCoinType(value);
    case "aptos": return validateAptosMetadataAddress(value);
    case "cosmos-hub": return validateCosmosDenom(value);
    case "near": return validateNearAccountId(value);
    case "polkadot": return validatePolkadotAssetId(value);
    case "cardano": return parseCardanoAssetId(value) !== null;
    default: return false;
  }
}
