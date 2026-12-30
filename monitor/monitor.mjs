import fs from "node:fs/promises";
import { scanNativeAsset } from "../worker/native-adapters.mjs";
import { createNativeMonitorSnapshot, SUPPORTED_NATIVE_CHAINS } from "./native-monitor.mjs";

const WATCHLIST_PATH = "monitor/watchlist.json";
const STATE_PATH = "monitor/state.json";


const watchlist = JSON.parse(await fs.readFile(WATCHLIST_PATH, "utf8"));
const state = JSON.parse(await fs.readFile(STATE_PATH, "utf8"));
if (!Array.isArray(watchlist.tokens)) throw new Error("watchlist.tokens must be an array.");

const CHAINS = new Set(["1","56","137","42161","8453","10","43114","324","59144"]);
const NATIVE_CHAINS = SUPPORTED_NATIVE_CHAINS;
const flag = v => v === true || v === 1 || v === "1";
import { parseProviderNumber, parseTaxPercent, sumDexLiquidity, isExplicitlyNotInDex } from "./provider-values.mjs";
const num = parseProviderNumber;
const esc = v => String(v).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct = n => n === null ? "unknown" : n.toFixed(2) + "%";

const NOTIFICATION_API_URL = String(process.env.NOTIFICATION_API_URL || "").replace(/\/$/, "");
const MONITOR_SECRET = process.env.MONITOR_SECRET;
let lastUnauthenticatedTonRequest = 0;
async function sendNotification(path, payload = {}) {
  if (!NOTIFICATION_API_URL || !MONITOR_SECRET) throw new Error("Missing NOTIFICATION_API_URL or MONITOR_SECRET repository secrets.");
  const r = await fetch(NOTIFICATION_API_URL + "/" + path, {
    method:"POST", headers:{"content-type":"application/json","authorization":"Bearer " + MONITOR_SECRET},
    body:JSON.stringify(payload), signal:AbortSignal.timeout(30000)
  });
  const j = await r.json().catch(()=>({}));
  if (!r.ok || j.ok !== true) throw new Error("Notification service failed: " + JSON.stringify(j));
  console.log("Telegram delivery: sent=" + (j.sent ?? 0) + ", failed=" + (j.failed ?? 0));
  if (Number(j.sent ?? 0) === 0) throw new Error("No Telegram subscribers received the notification. Check user registration and that each user has started the bot.");
  if (Number(j.failed ?? 0) > 0) throw new Error("Telegram delivery was partial: " + j.failed + " subscriber(s) failed. Check Worker logs before treating this alert as fully delivered.");
}

async function fetchAddressSecurity(chain, address) {
  if (!/^0x[a-fA-F0-9]{40}$/.test(String(address ?? ""))) return null;
  const url = `https://api.gopluslabs.io/api/v1/address_security/${encodeURIComponent(address)}?chain_id=${encodeURIComponent(chain)}`;
  try {
    const response = await fetch(url, {headers:{accept:"application/json"},signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error("HTTP " + response.status);
    const payload = await response.json();
    if (String(payload.code) !== "1" || !payload.result || typeof payload.result !== "object") {
      throw new Error("GoPlus address-security response was unusable (code=" + String(payload.code) + ")");
    }
    return payload.result;
  } catch (error) {
    console.warn("Address-security data unavailable for " + address + ": " + error.message + "; address risk remains unknown.");
    return null;
  }
}

if (process.env.SEND_TELEGRAM_TEST === "true") {
  await sendNotification("test");
  console.log("Localized Telegram test delivered to registered subscribers.");
}

async function checkNative(item, chain) {
  const address = String(item.address ?? "").trim();
  const label = String(item.label ?? address);
  if (chain === "ton" && !process.env.TONCENTER_API_KEY) {
    const wait = 1100 - (Date.now() - lastUnauthenticatedTonRequest);
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    lastUnauthenticatedTonRequest = Date.now();
  }
  const scan = await scanNativeAsset(chain, address, process.env);
  const key = "native:" + chain + ":" + address;
  const previous = state[key] ?? {};
  const snapshot = createNativeMonitorSnapshot(scan, previous);
  console.log("Checked " + label + " (" + chain.toUpperCase() + "); provider=" + scan.provider + "; securityCoverage=" + scan.coverage + "%; alertSignals=" + snapshot.alertSignals.length);
  for (const signal of snapshot.alertSignals) console.log("  [" + signal.level + "] " + signal.name);
  if (snapshot.shouldAlert) {
    await sendNotification("notify", {
      label, chainId: chain.toUpperCase(), address, liquidity: snapshot.liquidity,
      signals: snapshot.alertSignals
    });
    console.log("Native-chain Telegram alert delivered successfully for " + label + ".");
  } else if (snapshot.fingerprint) {
    console.log("No new native alert: the current alert fingerprint was already recorded.");
  } else {
    console.log("No supported native security alert required for " + label + ".");
  }
  state[key] = {
    liquidity: snapshot.liquidityBaselineReset ? null : snapshot.liquidity ?? previous.liquidity ?? null,
    fingerprint: snapshot.fingerprint,
    checkedAt: new Date().toISOString()
  };
}

async function check(item) {
  const nativeChain = String(item.chain ?? "").toLowerCase();
  if (NATIVE_CHAINS.has(nativeChain)) return checkNative(item, nativeChain);
  const chain = String(item.chainId ?? "");
  const address = String(item.address ?? "").trim();
  const label = String(item.label ?? address);
  if (!CHAINS.has(chain)) throw new Error("Unsupported chainId: " + chain);
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("Invalid contract address: " + label);

  const url = `https://api.gopluslabs.io/api/v1/token_security/${chain}?contract_addresses=${address}`;
  const r = await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)});
  if (!r.ok) throw new Error("GoPlus HTTP " + r.status);
  const payload = await r.json();
  if (String(payload.code) !== "1" || !payload.result) throw new Error("GoPlus returned no usable result (code=" + String(payload.code) + ", message=" + String(payload.message ?? "none") + ")");
  const pair = Object.entries(payload.result).find(([k])=>k.toLowerCase()===address.toLowerCase());
  if (!pair) throw new Error("Exact contract address missing from GoPlus response; returned result keys=" + Object.keys(payload.result).slice(0,10).join(",") + "; resultCount=" + Object.keys(payload.result).length + ". This address may be a pair/LP contract rather than a token contract.");
  const d = pair[1];

  const signals = [];
  const creatorAddress = String(d.creator_address ?? "").trim();
  const ownerAddress = String(d.owner_address ?? "").trim();
  const addressList = [...new Set([creatorAddress, ownerAddress].filter(a => /^0x[a-fA-F0-9]{40}$/.test(a)).map(a => a.toLowerCase()))];
  const addressResults = await Promise.all(addressList.map(async address => [address, await fetchAddressSecurity(chain, address)]));
  for (const [address, security] of addressResults) {
    if (!security) continue;
    const role = address === creatorAddress.toLowerCase() && address === ownerAddress.toLowerCase()
      ? "Creator/owner" : address === creatorAddress.toLowerCase() ? "Creator" : "Owner";
    if (flag(security.honeypot_related_address)) signals.push([role + " address linked to honeypot activity", "HIGH"]);
    const maliciousFlags = [
      "phishing_activities", "stealing_attack", "blackmail_activities", "cybercrime",
      "malicious_mining_activities", "money_laundering", "financial_crime",
      "darkweb_transactions", "blacklist_doubt"
    ];
    const activeFlags = maliciousFlags.filter(key => flag(security[key]));
    if (activeFlags.length) signals.push([role + " address has malicious-activity indicators (" + activeFlags.join(", ") + ")", "HIGH"]);
    if (flag(security.sanctioned)) signals.push([role + " address is marked as sanctioned", "HIGH"]);
    const maliciousCount = num(security.number_of_malicious_contracts_created);
    if (maliciousCount !== null && maliciousCount > 0) {
      signals.push([role + " address created " + maliciousCount + " contract(s) flagged as malicious", maliciousCount >= 3 ? "HIGH" : "MEDIUM"]);
    }
  }
  if (flag(d.is_honeypot)) signals.push(["Honeypot detected","CRITICAL"]);
  if (flag(d.is_airdrop_scam)) signals.push(["Airdrop scam indicator","HIGH"]);
  if (flag(d.fake_token?.value ?? d.fake_token)) signals.push(["Possible fake token","HIGH"]);
  if (flag(d.honeypot_with_same_creator)) signals.push(["Creator linked to honeypot tokens","HIGH"]);
  if (flag(d.gas_abuse)) signals.push(["Gas abuse indicator","HIGH"]);
  if (flag(d.personal_slippage_modifiable)) signals.push(["Personal slippage can be modified","HIGH"]);
  if (flag(d.cannot_sell_all)) signals.push(["Selling all tokens may be restricted","HIGH"]);
  if (flag(d.cannot_buy)) signals.push(["Buying may be restricted","MEDIUM"]);
  if (flag(d.is_blacklisted)) signals.push(["Blacklist function detected","MEDIUM"]);
  if (flag(d.is_mintable)) signals.push(["Minting capability detected","INFO"]);

  const buyTax=parseTaxPercent(d.buy_tax), sellTax=parseTaxPercent(d.sell_tax);
  if (buyTax!==null && buyTax>=50) signals.push(["Very high buy tax: "+pct(buyTax),"HIGH"]);
  else if (buyTax!==null && buyTax>=20) signals.push(["High buy tax: "+pct(buyTax),"MEDIUM"]);
  if (sellTax!==null && sellTax>=50) signals.push(["Very high sell tax: "+pct(sellTax),"HIGH"]);
  else if (sellTax!==null && sellTax>=20) signals.push(["High sell tax: "+pct(sellTax),"MEDIUM"]);

  const dex=Array.isArray(d.dex)?d.dex:[];
  // Do not understate liquidity by silently dropping malformed pool records.
  const liquidity=sumDexLiquidity(dex,d.is_in_dex);
  const key=chain+":"+address.toLowerCase();
  const prev=state[key]??{};
  if (liquidity!==null && typeof prev.liquidity==="number" && prev.liquidity>0) {
    const drop=Math.max(0,(1-liquidity/prev.liquidity)*100);
    if (drop>=30) signals.push(["DEX liquidity dropped "+pct(drop)+" since previous check","HIGH"]);
  }

  const fingerprint=signals.filter(x=>x[1]!=="INFO").map(x=>x[0]).sort().join("|");
  const shouldAlert=Boolean(fingerprint && fingerprint!== (prev.fingerprint??""));
  console.log("Checked "+label+" ("+chain+"); signals="+signals.length+"; liquidity="+(liquidity??"unknown"));
  if (signals.length) {
    for (const [name,level] of signals) console.log("  ["+level+"] "+name);
  } else {
    console.log("  No supported risk signals were returned; missing fields remain unknown.");
  }

  if (shouldAlert) {
    await sendNotification("notify", {
      label, chainId:chain, address, liquidity,
      signals:signals.map(([name,level])=>({name,level}))
    });
    console.log("Telegram alert delivered successfully for "+label+".");
  } else if (fingerprint) {
    console.log("No new alert: the current alert fingerprint was already recorded.");
  } else {
    console.log("No Telegram risk alert required for "+label+".");
  }
  // Persist the new alert fingerprint only after any required Telegram send succeeds.
  state[key]={liquidity:isExplicitlyNotInDex(d.is_in_dex)?null:(liquidity??prev.liquidity??null),fingerprint,checkedAt:new Date().toISOString()};
}

if (!watchlist.tokens.length) console.log("Watchlist empty: add tokens to monitor/watchlist.json.");
let failedChecks = 0;
for (const item of watchlist.tokens) {
  try { await check(item); }
  catch (e) { failedChecks++; console.error("Monitor error for "+(item?.label??item?.address??"unknown")+": "+e.message); }
}
await fs.writeFile(STATE_PATH,JSON.stringify(state,null,2)+"\n");
if (failedChecks > 0) {
  console.error("CRYPTALIS monitor finished with " + failedChecks + " failed token check(s); workflow will be marked failed so the issue is not hidden.");
  process.exitCode = 1;
} else {
  console.log("CRYPTALIS monitor completed: all watchlist entries checked.");
}
