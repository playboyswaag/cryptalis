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

const DEFAULT_LANGUAGE = String(watchlist.defaultLanguage ?? process.env.TELEGRAM_LANGUAGE ?? "ru").toLowerCase();
const SUPPORTED_LANGUAGES = new Set(["en","ru","es","de","fr","pt","tr","zh","ar","hi"]);
const M = {
en:{title:"CRYPTALIS MONITOR ALERT",test:"CRYPTALIS — TELEGRAM TEST",working:"Telegram delivery is working.",testOnly:"This is a manual connection test, not a token-risk alert.",testReceived:"If you received this message, the configured bot token and chat ID can deliver messages.",token:"Token",network:"Chain ID",contract:"Contract",liquidity:"DEX liquidity",unknown:"unknown",footer:"Automated risk signals are not proof of fraud or a guarantee of safety.",critical:"CRITICAL",high:"HIGH",medium:"MEDIUM",info:"INFO",honeypot:"Honeypot detected",airdrop:"Airdrop scam indicator",fake:"Possible fake token",sameCreator:"Creator linked to honeypot tokens",gas:"Gas abuse indicator",slippage:"Personal slippage can be modified",sell:"Selling all tokens may be restricted",buy:"Buying may be restricted",blacklist:"Blacklist function detected",mint:"Minting capability detected",buyTaxHigh:"Very high buy tax",buyTax:"High buy tax",sellTaxHigh:"Very high sell tax",sellTax:"High sell tax",liqDrop:"DEX liquidity dropped",since:"since previous check",creator:"Creator",owner:"Owner",creatorOwner:"Creator/owner",addrHoney:"address linked to honeypot activity",addrMal:"address has malicious-activity indicators",sanctioned:"address is marked as sanctioned",created:"address created",contracts:"contract(s) flagged as malicious"},
ru:{title:"CRYPTALIS — ПРЕДУПРЕЖДЕНИЕ МОНИТОРИНГА",test:"CRYPTALIS — ТЕСТ TELEGRAM",working:"Доставка сообщений в Telegram работает.",testOnly:"Это ручной тест соединения, а не предупреждение о риске токена.",testReceived:"Если вы получили это сообщение, настроенные токен бота и chat ID позволяют отправлять сообщения.",token:"Токен",network:"ID сети",contract:"Контракт",liquidity:"Ликвидность DEX",unknown:"неизвестно",footer:"Автоматические сигналы риска не доказывают мошенничество и не гарантируют безопасность.",critical:"КРИТИЧЕСКИЙ",high:"ВЫСОКИЙ",medium:"СРЕДНИЙ",info:"ИНФО",honeypot:"Обнаружены признаки honeypot (невозможности продажи)",airdrop:"Признак мошеннического airdrop",fake:"Возможен поддельный токен",sameCreator:"Создатель связан с honeypot-токенами",gas:"Признак злоупотребления gas",slippage:"Персональный slippage можно изменять",sell:"Продажа всех токенов может быть ограничена",buy:"Покупка может быть ограничена",blacklist:"Обнаружена функция чёрного списка",mint:"Обнаружена возможность выпуска новых токенов",buyTaxHigh:"Очень высокий налог на покупку",buyTax:"Высокий налог на покупку",sellTaxHigh:"Очень высокий налог на продажу",sellTax:"Высокий налог на продажу",liqDrop:"Ликвидность DEX снизилась",since:"с предыдущей проверки",creator:"Создатель",owner:"Владелец",creatorOwner:"Создатель/владелец",addrHoney:"адрес связан с активностью honeypot",addrMal:"адрес имеет индикаторы вредоносной активности",sanctioned:"адрес отмечен как находящийся под санкциями",created:"адрес создал",contracts:"контракт(ов), отмеченных как вредоносные"},
es:{title:"CRYPTALIS — ALERTA DE MONITOREO",test:"CRYPTALIS — PRUEBA DE TELEGRAM",working:"La entrega de mensajes de Telegram funciona.",testOnly:"Esta es una prueba manual de conexión, no una alerta de riesgo del token.",testReceived:"Si recibiste este mensaje, el token del bot y el chat ID configurados pueden enviar mensajes.",token:"Token",network:"ID de red",contract:"Contrato",liquidity:"Liquidez DEX",unknown:"desconocido",footer:"Las señales automáticas no prueban fraude ni garantizan seguridad.",critical:"CRÍTICO",high:"ALTO",medium:"MEDIO",info:"INFO",honeypot:"Se detectó un honeypot",airdrop:"Indicador de estafa de airdrop",fake:"Posible token falso",sameCreator:"El creador está vinculado a tokens honeypot",gas:"Indicador de abuso de gas",slippage:"El slippage personal puede modificarse",sell:"La venta de todos los tokens puede estar restringida",buy:"La compra puede estar restringida",blacklist:"Se detectó una función de lista negra",mint:"Se detectó capacidad de acuñar tokens",buyTaxHigh:"Impuesto de compra muy alto",buyTax:"Impuesto de compra alto",sellTaxHigh:"Impuesto de venta muy alto",sellTax:"Impuesto de venta alto",liqDrop:"La liquidez DEX cayó",since:"desde la comprobación anterior",creator:"Creador",owner:"Propietario",creatorOwner:"Creador/propietario",addrHoney:"dirección vinculada a actividad honeypot",addrMal:"dirección con indicadores de actividad maliciosa",sanctioned:"dirección marcada como sancionada",created:"la dirección creó",contracts:"contrato(s) marcados como maliciosos"},
de:{title:"CRYPTALIS — ÜBERWACHUNGSWARNUNG",test:"CRYPTALIS — TELEGRAM-TEST",working:"Die Telegram-Nachrichtenübermittlung funktioniert.",testOnly:"Dies ist ein manueller Verbindungstest, keine Token-Risikowarnung.",testReceived:"Wenn Sie diese Nachricht erhalten haben, können der konfigurierte Bot-Token und die Chat-ID Nachrichten senden.",token:"Token",network:"Chain-ID",contract:"Vertrag",liquidity:"DEX-Liquidität",unknown:"unbekannt",footer:"Automatische Risikosignale beweisen keinen Betrug und garantieren keine Sicherheit.",critical:"KRITISCH",high:"HOCH",medium:"MITTEL",info:"INFO",honeypot:"Honeypot erkannt",airdrop:"Indikator für Airdrop-Betrug",fake:"Möglicherweise gefälschter Token",sameCreator:"Ersteller mit Honeypot-Token verbunden",gas:"Indikator für Gas-Missbrauch",slippage:"Persönlicher Slippage-Wert kann geändert werden",sell:"Der Verkauf aller Token kann eingeschränkt sein",buy:"Käufe können eingeschränkt sein",blacklist:"Blacklist-Funktion erkannt",mint:"Möglichkeit zur Token-Ausgabe erkannt",buyTaxHigh:"Sehr hohe Kaufsteuer",buyTax:"Hohe Kaufsteuer",sellTaxHigh:"Sehr hohe Verkaufssteuer",sellTax:"Hohe Verkaufssteuer",liqDrop:"DEX-Liquidität ist gesunken",since:"seit der letzten Prüfung",creator:"Ersteller",owner:"Eigentümer",creatorOwner:"Ersteller/Eigentümer",addrHoney:"Adresse mit Honeypot-Aktivität verbunden",addrMal:"Adresse mit Indikatoren für schädliche Aktivitäten",sanctioned:"Adresse als sanktioniert markiert",created:"Adresse erstellte",contracts:"als schädlich markierte(r) Vertrag/Verträge"},
fr:{title:"CRYPTALIS — ALERTE DE SURVEILLANCE",test:"CRYPTALIS — TEST TELEGRAM",working:"L’envoi des messages Telegram fonctionne.",testOnly:"Ceci est un test manuel de connexion, pas une alerte de risque du jeton.",testReceived:"Si vous recevez ce message, le jeton du bot et le chat ID configurés permettent l’envoi de messages.",token:"Jeton",network:"ID du réseau",contract:"Contrat",liquidity:"Liquidité DEX",unknown:"inconnue",footer:"Les signaux automatiques ne prouvent pas une fraude et ne garantissent pas la sécurité.",critical:"CRITIQUE",high:"ÉLEVÉ",medium:"MOYEN",info:"INFO",honeypot:"Honeypot détecté",airdrop:"Indicateur d’arnaque par airdrop",fake:"Jeton potentiellement faux",sameCreator:"Créateur lié à des jetons honeypot",gas:"Indicateur d’abus de gas",slippage:"Le slippage personnel peut être modifié",sell:"La vente de tous les jetons peut être limitée",buy:"L’achat peut être limité",blacklist:"Fonction de liste noire détectée",mint:"Capacité de création de jetons détectée",buyTaxHigh:"Taxe d’achat très élevée",buyTax:"Taxe d’achat élevée",sellTaxHigh:"Taxe de vente très élevée",sellTax:"Taxe de vente élevée",liqDrop:"La liquidité DEX a baissé",since:"depuis le contrôle précédent",creator:"Créateur",owner:"Propriétaire",creatorOwner:"Créateur/propriétaire",addrHoney:"adresse liée à une activité honeypot",addrMal:"adresse présentant des indicateurs d’activité malveillante",sanctioned:"adresse signalée comme sanctionnée",created:"l’adresse a créé",contracts:"contrat(s) signalé(s) comme malveillant(s)"},
pt:{title:"CRYPTALIS — ALERTA DE MONITORAMENTO",test:"CRYPTALIS — TESTE DO TELEGRAM",working:"O envio de mensagens pelo Telegram está funcionando.",testOnly:"Este é um teste manual de conexão, não um alerta de risco do token.",testReceived:"Se recebeu esta mensagem, o token do bot e o chat ID configurados podem enviar mensagens.",token:"Token",network:"ID da rede",contract:"Contrato",liquidity:"Liquidez DEX",unknown:"desconhecida",footer:"Sinais automáticos não comprovam fraude nem garantem segurança.",critical:"CRÍTICO",high:"ALTO",medium:"MÉDIO",info:"INFO",honeypot:"Honeypot detectado",airdrop:"Indicador de golpe de airdrop",fake:"Possível token falso",sameCreator:"Criador associado a tokens honeypot",gas:"Indicador de abuso de gas",slippage:"O slippage pessoal pode ser alterado",sell:"A venda de todos os tokens pode ser restrita",buy:"A compra pode ser restrita",blacklist:"Função de lista negra detectada",mint:"Capacidade de emissão de tokens detectada",buyTaxHigh:"Imposto de compra muito alto",buyTax:"Imposto de compra alto",sellTaxHigh:"Imposto de venda muito alto",sellTax:"Imposto de venda alto",liqDrop:"A liquidez DEX caiu",since:"desde a verificação anterior",creator:"Criador",owner:"Proprietário",creatorOwner:"Criador/proprietário",addrHoney:"endereço associado a atividade honeypot",addrMal:"endereço com indicadores de atividade maliciosa",sanctioned:"endereço marcado como sancionado",created:"o endereço criou",contracts:"contrato(s) sinalizado(s) como malicioso(s)"},
tr:{title:"CRYPTALIS — İZLEME UYARISI",test:"CRYPTALIS — TELEGRAM TESTİ",working:"Telegram mesaj iletimi çalışıyor.",testOnly:"Bu, manuel bağlantı testidir; token risk uyarısı değildir.",testReceived:"Bu mesajı aldıysanız yapılandırılan bot token'ı ve sohbet kimliği mesaj gönderebiliyor.",token:"Token",network:"Ağ kimliği",contract:"Kontrat",liquidity:"DEX likiditesi",unknown:"bilinmiyor",footer:"Otomatik risk sinyalleri dolandırıcılığın kanıtı değildir ve güvenliği garanti etmez.",critical:"KRİTİK",high:"YÜKSEK",medium:"ORTA",info:"BİLGİ",honeypot:"Honeypot tespit edildi",airdrop:"Airdrop dolandırıcılığı göstergesi",fake:"Olası sahte token",sameCreator:"Oluşturan kişi honeypot tokenlarla bağlantılı",gas:"Gas kötüye kullanım göstergesi",slippage:"Kişisel slippage değiştirilebilir",sell:"Tüm tokenların satışı kısıtlanmış olabilir",buy:"Alım kısıtlanmış olabilir",blacklist:"Kara liste işlevi tespit edildi",mint:"Token basma özelliği tespit edildi",buyTaxHigh:"Çok yüksek alım vergisi",buyTax:"Yüksek alım vergisi",sellTaxHigh:"Çok yüksek satış vergisi",sellTax:"Yüksek satış vergisi",liqDrop:"DEX likiditesi düştü",since:"önceki kontrolden beri",creator:"Oluşturan",owner:"Sahip",creatorOwner:"Oluşturan/sahip",addrHoney:"honeypot etkinliğiyle bağlantılı adres",addrMal:"kötü amaçlı etkinlik göstergeleri bulunan adres",sanctioned:"yaptırım uygulanmış olarak işaretlenen adres",created:"adresin oluşturduğu",contracts:"kötü amaçlı olarak işaretlenmiş kontrat"},
zh:{title:"CRYPTALIS — 监控警报",test:"CRYPTALIS — TELEGRAM 测试",working:"Telegram 消息发送正常。",testOnly:"这是手动连接测试，不是代币风险警报。",testReceived:"如果您收到此消息，说明配置的机器人令牌和聊天 ID 可以发送消息。",token:"代币",network:"链 ID",contract:"合约",liquidity:"DEX 流动性",unknown:"未知",footer:"自动风险信号并不能证明欺诈，也不保证安全。",critical:"严重",high:"高",medium:"中",info:"信息",honeypot:"检测到蜜罐风险",airdrop:"空投诈骗指标",fake:"疑似假代币",sameCreator:"创建者与蜜罐代币有关联",gas:"Gas 滥用指标",slippage:"个人滑点可被修改",sell:"可能限制全部卖出",buy:"可能限制买入",blacklist:"检测到黑名单功能",mint:"检测到代币增发能力",buyTaxHigh:"买入税极高",buyTax:"买入税高",sellTaxHigh:"卖出税极高",sellTax:"卖出税高",liqDrop:"DEX 流动性下降",since:"自上次检查以来",creator:"创建者",owner:"所有者",creatorOwner:"创建者/所有者",addrHoney:"地址与蜜罐活动有关",addrMal:"地址存在恶意活动指标",sanctioned:"地址被标记为受制裁",created:"该地址创建了",contracts:"个被标记为恶意的合约"},
ar:{title:"CRYPTALIS — تنبيه المراقبة",test:"CRYPTALIS — اختبار TELEGRAM",working:"إرسال رسائل Telegram يعمل.",testOnly:"هذا اختبار اتصال يدوي وليس تنبيهًا بشأن مخاطر الرمز.",testReceived:"إذا وصلتك هذه الرسالة، فهذا يعني أن رمز البوت ومعرّف المحادثة المهيأين قادران على إرسال الرسائل.",token:"الرمز",network:"معرّف الشبكة",contract:"العقد",liquidity:"سيولة DEX",unknown:"غير معروف",footer:"إشارات المخاطر الآلية لا تثبت الاحتيال ولا تضمن السلامة.",critical:"حرج",high:"مرتفع",medium:"متوسط",info:"معلومات",honeypot:"تم اكتشاف مؤشر Honeypot",airdrop:"مؤشر احتيال توزيع جوي",fake:"رمز مزيف محتمل",sameCreator:"المنشئ مرتبط برموز Honeypot",gas:"مؤشر إساءة استخدام Gas",slippage:"يمكن تعديل الانزلاق السعري الشخصي",sell:"قد يكون بيع جميع الرموز مقيدًا",buy:"قد يكون الشراء مقيدًا",blacklist:"تم اكتشاف وظيفة قائمة الحظر",mint:"تم اكتشاف إمكانية إصدار رموز جديدة",buyTaxHigh:"ضريبة شراء مرتفعة جدًا",buyTax:"ضريبة شراء مرتفعة",sellTaxHigh:"ضريبة بيع مرتفعة جدًا",sellTax:"ضريبة بيع مرتفعة",liqDrop:"انخفضت سيولة DEX",since:"منذ الفحص السابق",creator:"المنشئ",owner:"المالك",creatorOwner:"المنشئ/المالك",addrHoney:"عنوان مرتبط بنشاط Honeypot",addrMal:"عنوان يتضمن مؤشرات نشاط ضار",sanctioned:"عنوان مُدرج ضمن العقوبات",created:"أنشأ العنوان",contracts:"عقدًا/عقودًا مصنفة ضارة"},
hi:{title:"CRYPTALIS — निगरानी चेतावनी",test:"CRYPTALIS — TELEGRAM परीक्षण",working:"Telegram संदेश भेजना काम कर रहा है।",testOnly:"यह मैन्युअल कनेक्शन परीक्षण है, टोकन जोखिम चेतावनी नहीं।",testReceived:"यदि आपको यह संदेश मिला है, तो कॉन्फ़िगर किया गया बॉट टोकन और चैट ID संदेश भेज सकते हैं।",token:"टोकन",network:"चेन ID",contract:"कॉन्ट्रैक्ट",liquidity:"DEX लिक्विडिटी",unknown:"अज्ञात",footer:"स्वचालित जोखिम संकेत धोखाधड़ी का प्रमाण नहीं हैं और सुरक्षा की गारंटी नहीं देते।",critical:"गंभीर",high:"उच्च",medium:"मध्यम",info:"जानकारी",honeypot:"Honeypot का पता चला",airdrop:"Airdrop धोखाधड़ी संकेत",fake:"संभावित नकली टोकन",sameCreator:"निर्माता Honeypot टोकन से जुड़ा है",gas:"Gas दुरुपयोग संकेत",slippage:"व्यक्तिगत slippage बदला जा सकता है",sell:"सभी टोकन बेचने पर रोक हो सकती है",buy:"खरीदने पर रोक हो सकती है",blacklist:"ब्लैकलिस्ट फ़ंक्शन मिला",mint:"नए टोकन जारी करने की क्षमता मिली",buyTaxHigh:"बहुत अधिक खरीद टैक्स",buyTax:"अधिक खरीद टैक्स",sellTaxHigh:"बहुत अधिक बिक्री टैक्स",sellTax:"अधिक बिक्री टैक्स",liqDrop:"DEX लिक्विडिटी घटी",since:"पिछली जाँच के बाद से",creator:"निर्माता",owner:"मालिक",creatorOwner:"निर्माता/मालिक",addrHoney:"Honeypot गतिविधि से जुड़ा पता",addrMal:"दुर्भावनापूर्ण गतिविधि संकेतों वाला पता",sanctioned:"प्रतिबंधित के रूप में चिह्नित पता",created:"पते ने बनाए",contracts:"दुर्भावनापूर्ण चिह्नित कॉन्ट्रैक्ट"}
};
function languageFor(item={}) {
  const candidate=String(item.language ?? DEFAULT_LANGUAGE).toLowerCase().split("-")[0];
  return SUPPORTED_LANGUAGES.has(candidate)?candidate:"en";
}
function tr(lang,key) { return (M[lang]??M.en)[key]??M.en[key]??key; }
function translateSignal(text,lang) {
  const m=M[lang]??M.en;
  const roleMatch=/^(Creator\/owner|Creator|Owner) address (.*)$/.exec(text);
  if(roleMatch) {
    const role=roleMatch[1]==="Creator/owner"?m.creatorOwner:roleMatch[1]==="Creator"?m.creator:m.owner;
    const tail=roleMatch[2];
    if(tail.startsWith("linked to honeypot activity")) return role+" — "+m.addrHoney;
    if(tail.startsWith("has malicious-activity indicators")) {
      const flags=tail.match(/\((.*)\)$/)?.[1]??"";
      return role+" — "+m.addrMal+" ("+flags+")";
    }
    if(tail.startsWith("is marked as sanctioned")) return role+" — "+m.sanctioned;
    const created=tail.match(/^created (\d+) contract\(s\) flagged as malicious$/);
    if(created) return role+" — "+m.created+" "+created[1]+" "+m.contracts;
  }
  if(text==="Honeypot detected") return m.honeypot;
  if(text==="Airdrop scam indicator") return m.airdrop;
  if(text==="Possible fake token") return m.fake;
  if(text==="Creator linked to honeypot tokens") return m.sameCreator;
  if(text==="Gas abuse indicator") return m.gas;
  if(text==="Personal slippage can be modified") return m.slippage;
  if(text==="Selling all tokens may be restricted") return m.sell;
  if(text==="Buying may be restricted") return m.buy;
  if(text==="Blacklist function detected") return m.blacklist;
  if(text==="Minting capability detected") return m.mint;
  let match=text.match(/^Very high buy tax: (.*)$/); if(match) return m.buyTaxHigh+": "+match[1];
  match=text.match(/^High buy tax: (.*)$/); if(match) return m.buyTax+": "+match[1];
  match=text.match(/^Very high sell tax: (.*)$/); if(match) return m.sellTaxHigh+": "+match[1];
  match=text.match(/^High sell tax: (.*)$/); if(match) return m.sellTax+": "+match[1];
  match=text.match(/^DEX liquidity dropped (.*) since previous check$/); if(match) return m.liqDrop+" "+match[1]+" "+m.since;
  return text;
}
function localizedAlert(item,signals,liquidity,address,chain) {
  const lang=languageFor(item), m=M[lang]??M.en;
  const severity={CRITICAL:m.critical,HIGH:m.high,MEDIUM:m.medium,INFO:m.info};
  const lines=signals.map(([name,level])=>"• <b>"+esc(severity[level]??level)+"</b> — "+esc(translateSignal(name,lang))).join("\n");
  return ["🛡️ <b>"+esc(m.title)+"</b>",esc(m.token)+": <b>"+esc(item.label??address)+"</b>",esc(m.network)+": <code>"+chain+"</code>",esc(m.contract)+": <code>"+esc(address)+"</code>","",lines,"",esc(m.liquidity)+": "+(liquidity===null?esc(m.unknown):"$"+liquidity.toLocaleString(lang==="de"?"de-DE":lang==="ru"?"ru-RU":lang==="fr"?"fr-FR":"en-US",{maximumFractionDigits:2})),"",esc(m.footer)].join("\n");
}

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
  const lang=SUPPORTED_LANGUAGES.has(DEFAULT_LANGUAGE)?DEFAULT_LANGUAGE:"en";
  const m=M[lang]??M.en;
  const testMessage=["🛡️ <b>"+esc(m.test)+"</b>","",esc(m.working),esc(m.testOnly),"",esc(m.testReceived)].join("\n");
  await sendTelegram(testMessage);
  console.log("Telegram test message delivered successfully (language="+lang+").");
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
    const msg=localizedAlert(item,signals,liquidity,address,chain);
    await sendTelegram(msg);
    console.log("Telegram alert delivered successfully for "+label+" (language="+languageFor(item)+").");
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
