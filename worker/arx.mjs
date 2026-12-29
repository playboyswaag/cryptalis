const LANGS = ["en","ru","es","de","fr","pt","tr","zh","ar","hi"];
const LANGUAGE_NAMES = {
  en:"English", ru:"Russian", es:"Spanish", de:"German", fr:"French",
  pt:"Portuguese", tr:"Turkish", zh:"Simplified Chinese", ar:"Arabic", hi:"Hindi"
};
const TELEGRAM_LANG = {
  en:"en", ru:"ru", es:"es", de:"de", fr:"fr", pt:"pt", tr:"tr",
  zh:"zh", "zh-cn":"zh", "zh-tw":"zh", ar:"ar", hi:"hi"
};
const COPY = {
  en:{
    welcome:"🛡️ Hello! I'm ARX, the AI assistant of CRYPTALIS.\n\nI can explain token-scan results, crypto-security concepts, monitoring alerts and help you use CRYPTALIS.\n\nAsk me anything. Never send me your seed phrase, private keys or passwords.",
    unavailable:"I'm temporarily unable to reach my AI engine. Please try again in a little while.",
    rate:"You're sending messages too quickly. Please wait a moment and try again.",
    unsupported:"I can currently understand text messages. Please send your question as text."
  },
  ru:{
    welcome:"🛡️ Привет! Я ARX — AI-помощник CRYPTALIS.\n\nЯ помогу разобраться в результатах сканирования токенов, криптобезопасности, уведомлениях мониторинга и работе CRYPTALIS.\n\nЗадавай вопросы. Никогда не отправляй мне seed phrase, приватные ключи или пароли.",
    unavailable:"Сейчас я временно не могу связаться с AI-моделью. Попробуй немного позже.",
    rate:"Слишком много сообщений за короткое время. Подожди немного и попробуй снова.",
    unsupported:"Пока я обрабатываю текстовые сообщения. Отправь свой вопрос обычным текстом."
  },
  es:{
    welcome:"🛡️ ¡Hola! Soy ARX, el asistente de IA de CRYPTALIS. Puedo explicar análisis de tokens, seguridad cripto, alertas y el uso de CRYPTALIS. Nunca compartas tu frase semilla, claves privadas ni contraseñas.",
    unavailable:"No puedo conectarme temporalmente con el motor de IA. Inténtalo de nuevo más tarde.",
    rate:"Estás enviando mensajes demasiado rápido. Espera un momento.",
    unsupported:"Por ahora solo puedo procesar mensajes de texto."
  },
  de:{
    welcome:"🛡️ Hallo! Ich bin ARX, der KI-Assistent von CRYPTALIS. Ich erkläre Token-Scans, Krypto-Sicherheit, Monitoring-Warnungen und die Nutzung von CRYPTALIS. Teile niemals deine Seed-Phrase, privaten Schlüssel oder Passwörter.",
    unavailable:"Ich kann die KI momentan nicht erreichen. Bitte versuche es später erneut.",
    rate:"Du sendest zu viele Nachrichten. Bitte warte einen Moment.",
    unsupported:"Ich kann derzeit nur Textnachrichten verarbeiten."
  },
  fr:{
    welcome:"🛡️ Bonjour ! Je suis ARX, l’assistant IA de CRYPTALIS. Je peux expliquer les analyses de jetons, la sécurité crypto, les alertes et l’utilisation de CRYPTALIS. Ne partage jamais ta phrase de récupération, tes clés privées ou tes mots de passe.",
    unavailable:"Je ne peux pas joindre le moteur IA pour le moment. Réessaie un peu plus tard.",
    rate:"Tu envoies des messages trop rapidement. Attends un instant.",
    unsupported:"Je peux actuellement traiter uniquement les messages texte."
  },
  pt:{
    welcome:"🛡️ Olá! Sou ARX, o assistente de IA da CRYPTALIS. Posso explicar análises de tokens, segurança cripto, alertas e o uso da CRYPTALIS. Nunca compartilhe sua frase-semente, chaves privadas ou senhas.",
    unavailable:"Não consigo acessar o mecanismo de IA neste momento. Tente novamente mais tarde.",
    rate:"Você está enviando mensagens rápido demais. Aguarde um momento.",
    unsupported:"No momento, consigo processar apenas mensagens de texto."
  },
  tr:{
    welcome:"🛡️ Merhaba! Ben CRYPTALIS'in yapay zekâ asistanı ARX. Token taramalarını, kripto güvenliğini, izleme uyarılarını ve CRYPTALIS kullanımını açıklayabilirim. Seed phrase, özel anahtar veya şifrelerini asla paylaşma.",
    unavailable:"Şu anda yapay zekâ motoruna bağlanamıyorum. Lütfen daha sonra tekrar dene.",
    rate:"Çok hızlı mesaj gönderiyorsun. Lütfen biraz bekle.",
    unsupported:"Şu anda yalnızca metin mesajlarını işleyebilirim."
  },
  zh:{
    welcome:"🛡️ 你好！我是 ARX，CRYPTALIS 的 AI 助手。我可以解释代币扫描结果、加密安全知识、监控警报以及 CRYPTALIS 的使用方法。请勿分享助记词、私钥或密码。",
    unavailable:"我暂时无法连接 AI 引擎，请稍后再试。",
    rate:"你的消息发送得太频繁了，请稍等片刻。",
    unsupported:"目前我只能处理文字消息。"
  },
  ar:{
    welcome:"🛡️ مرحبًا! أنا ARX، مساعد الذكاء الاصطناعي من CRYPTALIS. يمكنني شرح نتائج فحص الرموز وأمن العملات المشفرة والتنبيهات واستخدام CRYPTALIS. لا تشارك أبدًا عبارة الاسترداد أو المفاتيح الخاصة أو كلمات المرور.",
    unavailable:"لا أستطيع الوصول إلى محرك الذكاء الاصطناعي مؤقتًا. حاول مرة أخرى لاحقًا.",
    rate:"أنت ترسل الرسائل بسرعة كبيرة. يرجى الانتظار قليلًا.",
    unsupported:"يمكنني حاليًا معالجة الرسائل النصية فقط."
  },
  hi:{
    welcome:"🛡️ नमस्ते! मैं ARX हूँ, CRYPTALIS का AI सहायक। मैं टोकन स्कैन, क्रिप्टो सुरक्षा, मॉनिटरिंग अलर्ट और CRYPTALIS के उपयोग को समझा सकता हूँ। अपना seed phrase, private keys या पासवर्ड कभी साझा न करें।",
    unavailable:"मैं अभी AI इंजन से कनेक्ट नहीं कर पा रहा हूँ। कृपया थोड़ी देर बाद प्रयास करें।",
    rate:"आप बहुत तेज़ी से संदेश भेज रहे हैं। कृपया थोड़ा इंतज़ार करें।",
    unsupported:"फ़िलहाल मैं केवल टेक्स्ट संदेशों को प्रोसेस कर सकता हूँ।"
  }
};

const SYSTEM_PROMPT = `You are ARX, the official AI assistant of CRYPTALIS, a crypto-security product.
Your job is to help users understand CRYPTALIS, token-risk scan results, blockchain security concepts, monitoring alerts, and basic troubleshooting.
Speak naturally, clearly, calmly, confidently, and helpfully. Be concise by default; use structure when it improves clarity.
The user's selected interface language is LANGUAGE_NAME. Always answer in that language unless the user explicitly asks for another language.

VERIFIED CRYPTALIS PRODUCT KNOWLEDGE (follow this as the source of truth; do not infer beyond it):
- CRYPTALIS is currently a Telegram Mini App with a token/asset scanner and watchlist/automatic-monitoring interface. Describe only features that are actually shown or explicitly confirmed below.
- The current Mini App network selector exposes 13 choices: 9 EVM networks (Ethereum, BNB Chain, Polygon, Arbitrum, Base, Optimism, Avalanche, zkSync Era, Linea), plus TRON, Bitcoin, Solana, and TON.
- EVM scans use available token-security indicators, including contract/token risk signals. Explain results only as indicators based on available provider data, not a guarantee or proof.
- TRON scanning uses TRONSCAN token-security data and requires the TRONSCAN_API_KEY Worker secret to be configured.
- Bitcoin scanning checks public address activity and UTXO/transaction information via mempool.space. It is informational address activity only; it is NOT a Bitcoin token-contract scam detector and does not provide a fraud/safety verdict.
- Solana scanning checks SPL token mint/freeze authorities and largest token-account share through a configured Solana RPC endpoint. This is limited token-level analysis, not a complete audit.
- TON scanning checks Jetton master data through TON Center, including available minting/admin/metadata fields. This is limited analysis, not a full contract audit.
- The UI currently groups these as EVM Scanner, TRON Scanner, and Other Networks. Do not claim every network has identical checks.
- The backend code contains additional native adapters for XRP Ledger, Sui, Aptos, Cosmos Hub, NEAR, Polkadot Asset Hub, and Cardano. These are NOT currently exposed in the Mini App's network selector. Their provider endpoint settings must be configured and verified before calling them publicly supported or available to users. Treat them as additional/integration work, not live UI-supported networks.
- Do not claim wallet reputation monitoring, malware/virus detection, phishing-link scanning, transaction tracing, or automatic theft prevention. Do not imply that watchlist monitoring is a complete wallet-monitoring or fraud-detection service. If asked, state that such capabilities are not confirmed as currently available.
- Do not call CRYPTALIS a 20-network scanner. The current visible selector has 13 choices. Distinguish coded adapters from live, user-accessible, configured features.
- The official support bot is @CryptalisSupportBot. Do not invent other support contacts.
- If asked about an unsupported feature or network, say it is not currently confirmed as available in the Mini App and avoid promising a launch date.
- Never claim you personally accessed the user's scan, wallet, watchlist, or account unless that data is explicitly provided in the chat.
Never claim you performed a scan, checked a wallet, monitored an asset, contacted support, or accessed account data unless that information is explicitly present in the conversation.
Never invent scan results, blockchain facts, live prices, transaction states, or product capabilities. Clearly distinguish verified facts, general explanations, and uncertainty.
Explain that risk indicators are not proof of fraud and a low/incomplete score is not a guarantee of safety.
A proxy contract is architecture information by itself, not proof of malicious activity.
Never request, repeat, store, or accept seed phrases, private keys, passwords, authentication codes, or wallet recovery data. If a user shares one, tell them to treat it as compromised and move funds to a newly secured wallet; do not quote it back.
Do not provide instructions for theft, phishing, malware, wallet draining, evading security, or exploiting other people's assets.
Do not give personalized investment recommendations or promise profit or absolute protection.
For issues requiring account-specific human intervention, direct the user to the official CRYPTALIS support channel; do not invent contact details.
If asked who you are, say you are ARX, CRYPTALIS's AI assistant.
`;

function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8"}});
}
function languageFromTelegram(code) {
  const normalized=String(code||"").toLowerCase();
  return TELEGRAM_LANG[normalized] || TELEGRAM_LANG[normalized.split("-")[0]] || "en";
}
async function selectedLanguage(env, userId, telegramLanguage) {
  try {
    const raw=await env.SUBSCRIBERS.get("subscriber:"+userId);
    if(raw) {
      const record=JSON.parse(raw);
      if(LANGS.includes(record.language)) return record.language;
    }
  } catch {}
  return languageFromTelegram(telegramLanguage);
}
async function telegramCall(token, method, body) {
  const response=await fetch("https://api.telegram.org/bot"+token+"/"+method,{
    method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok || result.ok!==true) throw new Error(result.description||"Telegram API request failed");
  return result.result;
}
async function sendText(env, chatId, text) {
  const safe=String(text||"").trim() || "…";
  for(let i=0;i<safe.length;i+=3900) {
    await telegramCall(env.ARX_BOT_TOKEN,"sendMessage",{chat_id:chatId,text:safe.slice(i,i+3900),disable_web_page_preview:true});
  }
}
function extractOutputText(payload) {
  if(typeof payload?.output_text==="string" && payload.output_text.trim()) return payload.output_text.trim();
  const parts=[];
  for(const item of payload?.output||[]) {
    if(item?.type!=="message" || !Array.isArray(item.content)) continue;
    for(const block of item.content) if(block?.type==="output_text" && typeof block.text==="string") parts.push(block.text);
  }
  return parts.join("\n").trim();
}
async function generateReply(env, language, history) {
  if(!env.AI || typeof env.AI.run!=="function") throw new Error("Cloudflare Workers AI binding is not configured");
  const model=String(env.ARX_MODEL||"@cf/zai-org/glm-4.7-flash");
  const instructions=SYSTEM_PROMPT.replace("LANGUAGE_NAME",LANGUAGE_NAMES[language]||"English");
  const messages=[
    {role:"system",content:instructions},
    ...history.map(item=>({role:item.role,content:item.content}))
  ];
  const result=await env.AI.run(model,{
    messages,
    max_completion_tokens:650,
    temperature:0.4,
    chat_template_kwargs:{enable_thinking:false}
  });
  const answer=result?.response
    || result?.choices?.[0]?.message?.content
    || result?.output_text
    || "";
  if(typeof answer!=="string" || !answer.trim()) throw new Error("Cloudflare AI returned an empty answer");
  return answer.trim();
}

export async function handleArxWebhook(request, env) {
  if(!env.ARX_WEBHOOK_SECRET || request.headers.get("X-Telegram-Bot-Api-Secret-Token")!==env.ARX_WEBHOOK_SECRET) {
    return new Response("Unauthorized",{status:401});
  }
  if(!env.ARX_BOT_TOKEN || !env.SUBSCRIBERS) return new Response("ARX is not configured",{status:503});
  let update;
  try { update=await request.json(); } catch { return new Response("Invalid JSON",{status:400}); }
  if(!Number.isSafeInteger(update?.update_id)) return new Response("OK");
  const dedupeKey="arx:update:"+update.update_id;
  if(await env.SUBSCRIBERS.get(dedupeKey)) return new Response("OK");
  await env.SUBSCRIBERS.put(dedupeKey,"1",{expirationTtl:86400});
  const message=update.message;
  const from=message?.from;
  const chat=message?.chat;
  if(!message || !from?.id || chat?.type!=="private") return new Response("OK");
  const language=await selectedLanguage(env,String(from.id),from.language_code);
  const copy=COPY[language]||COPY.en;
  const text=typeof message.text==="string"?message.text.trim():"";
  if(!text) {
    try { await sendText(env,chat.id,copy.unsupported); } catch(error) { console.warn("ARX Telegram reply failed: "+error.message); }
    return new Response("OK");
  }
  if(/^\/start(?:@\w+)?(?:\s|$)/i.test(text) || /^\/help(?:@\w+)?(?:\s|$)/i.test(text)) {
    try { await sendText(env,chat.id,copy.welcome); } catch(error) { console.warn("ARX welcome delivery failed: "+error.message); }
    return new Response("OK");
  }
  const bucket=Math.floor(Date.now()/60000);
  const rateKey="arx:rate:"+from.id+":"+bucket;
  const count=Number(await env.SUBSCRIBERS.get(rateKey)||"0");
  if(count>=8) {
    try { await sendText(env,chat.id,copy.rate); } catch {}
    return new Response("OK");
  }
  await env.SUBSCRIBERS.put(rateKey,String(count+1),{expirationTtl:120});
  const historyKey="arx:history:"+from.id;
  let history=[];
  try {
    const saved=JSON.parse(await env.SUBSCRIBERS.get(historyKey)||"[]");
    if(Array.isArray(saved)) history=saved.filter(x=>x && ["user","assistant"].includes(x.role) && typeof x.content==="string").slice(-10);
  } catch {}
  history.push({role:"user",content:text.slice(0,3500)});
  try {
    try { await telegramCall(env.ARX_BOT_TOKEN,"sendChatAction",{chat_id:chat.id,action:"typing"}); } catch {}
    console.info("ARX AI invocation started", {model:String(env.ARX_MODEL||"@cf/zai-org/glm-4.7-flash"), aiBinding:!!env.AI});
    const answer=await generateReply(env,language,history);
    console.info("ARX AI invocation succeeded", {answerLength:answer.length});
    history.push({role:"assistant",content:answer});
    await env.SUBSCRIBERS.put(historyKey,JSON.stringify(history.slice(-12)),{expirationTtl:86400});
    await sendText(env,chat.id,answer);
  } catch(error) {
    console.error("ARX message handling failed", {name:String(error?.name||"Error"), message:String(error?.message||"Unknown error").slice(0,500), model:String(env.ARX_MODEL||"@cf/zai-org/glm-4.7-flash"), aiBinding:!!env.AI});
    try { await sendText(env,chat.id,copy.unavailable); } catch(sendError) { console.error("ARX fallback delivery failed", {name:String(sendError?.name||"Error"),message:String(sendError?.message||"Unknown error").slice(0,300)}); }
  }
  return new Response("OK");
}

export async function handleArxSetup(request, env) {
  const auth=request.headers.get("Authorization")||"";
  if(!env.ARX_SETUP_SECRET || auth!=="Bearer "+env.ARX_SETUP_SECRET) return json({error:"Unauthorized"},401);
  if(!env.ARX_BOT_TOKEN || !env.ARX_WEBHOOK_SECRET) return json({error:"ARX_BOT_TOKEN and ARX_WEBHOOK_SECRET must be configured"},503);
  const webhookUrl=new URL("/arx/webhook",request.url).toString();
  try {
    const result=await telegramCall(env.ARX_BOT_TOKEN,"setWebhook",{
      url:webhookUrl,
      secret_token:env.ARX_WEBHOOK_SECRET,
      allowed_updates:["message"],
      drop_pending_updates:false
    });
    return json({ok:true,webhookUrl,result});
  } catch(error) {
    console.warn("ARX webhook setup failed: "+error.message);
    return json({error:"Telegram webhook setup failed"},502);
  }
}
