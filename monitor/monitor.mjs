import fs from "node:fs/promises";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const WATCHLIST_PATH = "monitor/watchlist.json";
const STATE_PATH = "monitor/state.json";

if (!BOT_TOKEN || !CHAT_ID) throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID repository secrets.");

const watchlist = JSON.parse(await fs.readFile(WATCHLIST_PATH, "utf8"));
const state = JSON.parse(await fs.readFile(STATE_PATH, "utf8"));
if (!Array.isArray(watchlist.tokens)) throw new Error("watchlist.tokens must be an array.");

const CHAINS = new Set(["1","56","137","42161","8453","10","43114","324","59144"]);
const flag = v => v === true || v === 1 || v === "1";
const num = v => v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const esc = v => String(v).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct = n => n === null ? "unknown" : n.toFixed(2) + "%";

async function sendTelegram(text) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method:"POST", headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:CHAT_ID,text,parse_mode:"HTML",disable_web_page_preview:true}),
    signal:AbortSignal.timeout(20000)
  });
  const j = await r.json().catch(()=>({}));
  if (!r.ok || j.ok !== true) throw new Error("Telegram send failed: " + JSON.stringify(j));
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
  const testMessage = [
    "🛡️ <b>CRYPTALIS — TELEGRAM TEST</b>",
    "",
    "Telegram delivery is working.",
    "This is a manual connection test, not a token-risk alert.",
    "",
    "If you received this message, the configured bot token and chat ID can deliver messages."
  ].join("\n");
  await sendTelegram(testMessage);
  console.log("Telegram test message delivered successfully.");
}

async function check(item) {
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

  const tax = v => { const n=num(v); return n===null?null:(n<=1?n*100:n); };
  const buyTax=tax(d.buy_tax), sellTax=tax(d.sell_tax);
  if (buyTax!==null && buyTax>=50) signals.push(["Very high buy tax: "+pct(buyTax),"HIGH"]);
  else if (buyTax!==null && buyTax>=20) signals.push(["High buy tax: "+pct(buyTax),"MEDIUM"]);
  if (sellTax!==null && sellTax>=50) signals.push(["Very high sell tax: "+pct(sellTax),"HIGH"]);
  else if (sellTax!==null && sellTax>=20) signals.push(["High sell tax: "+pct(sellTax),"MEDIUM"]);

  const dex=Array.isArray(d.dex)?d.dex:[];
  const liqs=dex.map(x=>num(x.liquidity)).filter(x=>x!==null && x>=0);
  const liquidity=liqs.length?liqs.reduce((a,b)=>a+b,0):null;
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
    const lines=signals.map(([name,level])=>"• <b>"+esc(level)+"</b> — "+esc(name)).join("\n");
    const msg=[
      "🛡️ <b>CRYPTALIS MONITOR ALERT</b>",
      "Token: <b>"+esc(label)+"</b>",
      "Chain ID: <code>"+chain+"</code>",
      "Contract: <code>"+esc(address)+"</code>",
      "",lines,"",
      "DEX liquidity: "+(liquidity===null?"unknown":"$"+liquidity.toLocaleString("en-US",{maximumFractionDigits:2})),
      "",
      "Automated risk signals are not proof of fraud or a guarantee of safety."
    ].join("\n");
    await sendTelegram(msg);
    console.log("Telegram alert delivered successfully for "+label+".");
  } else if (fingerprint) {
    console.log("No new alert: the current alert fingerprint was already recorded.");
  } else {
    console.log("No Telegram risk alert required for "+label+".");
  }
  // Persist the new alert fingerprint only after any required Telegram send succeeds.
  state[key]={liquidity:liquidity??prev.liquidity??null,fingerprint,checkedAt:new Date().toISOString()};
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
