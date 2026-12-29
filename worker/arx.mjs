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

const BUSINESS_COPY = {
  en:{consent:"💼 I can pass your business proposal to the CRYPTALIS team. If you continue, the proposal details and contact information you provide here will be sent to the team. Your Telegram username may be included so they can reply. Do not send passwords, private keys or seed phrases.\n\nReply YES to continue or /cancel to stop.",type:"What is the proposal about? For example: partnership, integration, investment, media, or another business inquiry.",details:"Please describe your proposal in a few sentences (up to 1,200 characters).",contact:"How can the CRYPTALIS team contact you? Send a Telegram @username or business email.",done:"Thank you. Your business inquiry has been sent to the CRYPTALIS team.",cancel:"Your business inquiry was cancelled.",unavailable:"The business inquiry inbox is not configured yet. Please contact @CryptalisSupportBot.",yes:["yes","y","ok","да","ага","sí","si","ja","oui","sim","evet","نعم","हाँ"],no:["no","нет","не","non","nein","não","hayır","لا","नहीं"]},
  ru:{consent:"💼 Я могу передать твоё деловое предложение команде CRYPTALIS. Если продолжишь, описание предложения и контакт, которые ты укажешь здесь, будут отправлены команде. Твой Telegram username также может быть приложен, чтобы команда могла ответить. Не отправляй пароли, приватные ключи или seed phrase.\n\nОтветь ДА, чтобы продолжить, или /cancel для отмены.",type:"О чём предложение? Например: партнёрство, интеграция, инвестиции, медиа или другой деловой запрос.",details:"Опиши предложение в нескольких предложениях (до 1 200 символов).",contact:"Как команде CRYPTALIS связаться с тобой? Укажи Telegram @username или рабочую почту.",done:"Спасибо! Деловое предложение отправлено команде CRYPTALIS.",cancel:"Деловая заявка отменена.",unavailable:"Приём деловых заявок пока не настроен. Напиши в @CryptalisSupportBot.",yes:["да","ага","конечно","yes","y","sí","si","ja","oui","sim","evet","نعم","हाँ"],no:["нет","не","no","non","nein","não","hayır","لا","नहीं"]},
  es:{consent:"💼 Puedo enviar tu propuesta comercial al equipo de CRYPTALIS. Si continúas, los detalles y el contacto que compartas aquí se enviarán al equipo. También puede incluirse tu usuario de Telegram para que puedan responder. No envíes contraseñas, claves privadas ni frases semilla.\n\nResponde SÍ para continuar o /cancel para cancelar.",type:"¿De qué trata la propuesta? Por ejemplo: colaboración, integración, inversión, medios u otra consulta comercial.",details:"Describe tu propuesta brevemente (hasta 1.200 caracteres).",contact:"¿Cómo puede contactarte el equipo de CRYPTALIS? Indica tu @usuario de Telegram o correo profesional.",done:"Gracias. Tu consulta comercial se ha enviado al equipo de CRYPTALIS.",cancel:"Se canceló la consulta comercial.",unavailable:"La bandeja de consultas comerciales aún no está configurada. Contacta con @CryptalisSupportBot.",yes:["sí","si","yes","y","да","ja","oui","sim","evet","نعم","हाँ"],no:["no","нет","non","nein","não","hayır","لا","नहीं"]},
  de:{consent:"💼 Ich kann deinen Geschäftsvorschlag an das CRYPTALIS-Team weiterleiten. Wenn du fortfährst, werden die hier angegebenen Vorschlagsdetails und Kontaktdaten an das Team gesendet. Dein Telegram-Benutzername kann ebenfalls beigefügt werden. Sende keine Passwörter, privaten Schlüssel oder Seed-Phrasen.\n\nAntworte JA oder /cancel zum Abbrechen.",type:"Worum geht es bei deinem Vorschlag? Zum Beispiel Partnerschaft, Integration, Investition, Medien oder eine andere Geschäftsanfrage.",details:"Beschreibe deinen Vorschlag in wenigen Sätzen (max. 1.200 Zeichen).",contact:"Wie kann das CRYPTALIS-Team dich erreichen? Sende deinen Telegram-@Nutzernamen oder deine geschäftliche E-Mail.",done:"Vielen Dank. Deine Geschäftsanfrage wurde an das CRYPTALIS-Team gesendet.",cancel:"Deine Geschäftsanfrage wurde abgebrochen.",unavailable:"Der Posteingang für Geschäftsanfragen ist noch nicht eingerichtet. Kontaktiere @CryptalisSupportBot.",yes:["ja","yes","y","да","sí","si","oui","sim","evet","نعم","हाँ"],no:["nein","no","нет","non","não","hayır","لا","नहीं"]},
  fr:{consent:"💼 Je peux transmettre ta proposition commerciale à l’équipe CRYPTALIS. Si tu continues, les détails et coordonnées fournis ici seront envoyés à l’équipe. Ton nom d’utilisateur Telegram peut aussi être inclus pour permettre une réponse. N’envoie jamais de mot de passe, de clé privée ou de phrase de récupération.\n\nRéponds OUI pour continuer ou /cancel pour annuler.",type:"Quel est le sujet de ta proposition ? Par exemple : partenariat, intégration, investissement, médias ou autre demande commerciale.",details:"Décris brièvement ta proposition (1 200 caractères maximum).",contact:"Comment l’équipe CRYPTALIS peut-elle te contacter ? Indique ton @pseudo Telegram ou ton e-mail professionnel.",done:"Merci. Ta demande commerciale a été envoyée à l’équipe CRYPTALIS.",cancel:"Ta demande commerciale a été annulée.",unavailable:"La réception des demandes commerciales n’est pas encore configurée. Contacte @CryptalisSupportBot.",yes:["oui","yes","y","да","sí","si","ja","sim","evet","نعم","हाँ"],no:["non","no","нет","nein","não","hayır","لا","नहीं"]},
  pt:{consent:"💼 Posso encaminhar sua proposta comercial à equipe CRYPTALIS. Se continuar, os detalhes e contatos informados aqui serão enviados à equipe. Seu usuário do Telegram também poderá ser incluído para que possam responder. Não envie senhas, chaves privadas ou frases-semente.\n\nResponda SIM para continuar ou /cancel para cancelar.",type:"Sobre o que é a proposta? Por exemplo: parceria, integração, investimento, mídia ou outra consulta comercial.",details:"Descreva sua proposta brevemente (até 1.200 caracteres).",contact:"Como a equipe CRYPTALIS pode entrar em contato? Informe seu @usuário do Telegram ou e-mail profissional.",done:"Obrigado. Sua consulta comercial foi enviada à equipe CRYPTALIS.",cancel:"Sua consulta comercial foi cancelada.",unavailable:"A caixa de consultas comerciais ainda não está configurada. Fale com @CryptalisSupportBot.",yes:["sim","yes","y","да","sí","si","ja","oui","evet","نعم","हाँ"],no:["não","nao","no","нет","non","nein","hayır","لا","नहीं"]},
  tr:{consent:"💼 İş teklifini CRYPTALIS ekibine iletebilirim. Devam edersen burada paylaştığın teklif ve iletişim bilgileri ekibe gönderilir. Yanıt verebilmeleri için Telegram kullanıcı adın da eklenebilir. Şifre, özel anahtar veya seed phrase gönderme.\n\nDevam etmek için EVET, iptal için /cancel yaz.",type:"Teklifin hangi konuda? Örneğin ortaklık, entegrasyon, yatırım, medya veya başka bir iş talebi.",details:"Teklifini birkaç cümleyle açıkla (en fazla 1.200 karakter).",contact:"CRYPTALIS ekibi sana nasıl ulaşabilir? Telegram @kullanıcı_adını veya iş e-postanı yaz.",done:"Teşekkürler. İş talebin CRYPTALIS ekibine gönderildi.",cancel:"İş talebin iptal edildi.",unavailable:"İş talepleri gelen kutusu henüz yapılandırılmadı. @CryptalisSupportBot ile iletişime geç.",yes:["evet","yes","y","да","sí","si","ja","oui","sim","نعم","हाँ"],no:["hayır","hayir","no","нет","non","nein","não","لا","नहीं"]},
  zh:{consent:"💼 我可以将你的商务提案转交给 CRYPTALIS 团队。继续后，你在此提供的提案详情和联系方式将发送给团队。也可能附上你的 Telegram 用户名，以便团队回复。请勿发送密码、私钥或助记词。\n\n回复“是”继续，或发送 /cancel 取消。",type:"你的提案涉及什么？例如合作、集成、投资、媒体或其他商务咨询。",details:"请用几句话介绍你的提案（最多 1,200 个字符）。",contact:"CRYPTALIS 团队如何联系你？请提供 Telegram @用户名或商务邮箱。",done:"谢谢。你的商务咨询已发送给 CRYPTALIS 团队。",cancel:"商务咨询已取消。",unavailable:"商务咨询收件箱尚未配置。请联系 @CryptalisSupportBot。",yes:["是","好的","yes","y","да","sí","si","ja","oui","sim","evet","نعم","हाँ"],no:["否","不是","no","нет","non","nein","não","hayır","لا","नहीं"]},
  ar:{consent:"💼 يمكنني إرسال عرضك التجاري إلى فريق CRYPTALIS. إذا تابعت، فسيتم إرسال تفاصيل العرض ومعلومات الاتصال التي تقدمها هنا إلى الفريق. وقد يُرفق اسم مستخدم Telegram الخاص بك ليتمكنوا من الرد. لا ترسل كلمات مرور أو مفاتيح خاصة أو عبارة الاسترداد.\n\nأجب بنعم للمتابعة أو /cancel للإلغاء.",type:"ما موضوع العرض؟ مثل الشراكة أو التكامل أو الاستثمار أو الإعلام أو استفسار تجاري آخر.",details:"يرجى وصف عرضك بإيجاز (حتى 1200 حرف).",contact:"كيف يمكن لفريق CRYPTALIS التواصل معك؟ أرسل اسم مستخدم Telegram أو بريدك المهني.",done:"شكرًا لك. تم إرسال استفسارك التجاري إلى فريق CRYPTALIS.",cancel:"تم إلغاء الاستفسار التجاري.",unavailable:"لم يتم إعداد صندوق الاستفسارات التجارية بعد. تواصل مع @CryptalisSupportBot.",yes:["نعم","yes","y","да","sí","si","ja","oui","sim","evet","हाँ"],no:["لا","no","нет","non","nein","não","hayır","नहीं"]},
  hi:{consent:"💼 मैं आपका व्यावसायिक प्रस्ताव CRYPTALIS टीम को भेज सकता हूँ। आगे बढ़ने पर आपके द्वारा यहाँ दी गई प्रस्ताव की जानकारी और संपर्क विवरण टीम को भेजे जाएँगे। जवाब देने के लिए आपका Telegram यूज़रनेम भी शामिल हो सकता है। पासवर्ड, निजी कुंजी या seed phrase न भेजें।\n\nजारी रखने के लिए हाँ लिखें या रद्द करने के लिए /cancel भेजें।",type:"आपका प्रस्ताव किस बारे में है? जैसे साझेदारी, इंटीग्रेशन, निवेश, मीडिया या कोई अन्य व्यावसायिक पूछताछ।",details:"कृपया अपना प्रस्ताव कुछ वाक्यों में बताएँ (अधिकतम 1,200 अक्षर)।",contact:"CRYPTALIS टीम आपसे कैसे संपर्क कर सकती है? अपना Telegram @username या व्यावसायिक ईमेल भेजें।",done:"धन्यवाद। आपकी व्यावसायिक पूछताछ CRYPTALIS टीम को भेज दी गई है।",cancel:"आपकी व्यावसायिक पूछताछ रद्द कर दी गई।",unavailable:"व्यावसायिक पूछताछ इनबॉक्स अभी सेट नहीं है। @CryptalisSupportBot से संपर्क करें।",yes:["हाँ","हां","yes","y","да","sí","si","ja","oui","sim","evet","نعم"],no:["नहीं","no","нет","non","nein","não","hayır","لا"]}
};
function businessIntent(text) {
  return /(?:business\s*(?:inquir|propos|offer)|(?:interested|looking)\s+in\s+(?:a\s+)?partnership|propose\s+(?:a\s+)?partnership|partner\s+with\s+you|let'?s\s+collaborate|investment\s*(?:propos|inquir)|сотрудничать|сотрудничеств[оа]|партн[её]рств[оа]|делов(?:ое|ому|ым)?\s+предлож|инвестиц(?:ия|ион)|предлагаем\s+сотруднич|предлагаю\s+сотруднич|colaboración\s+(?:comercial|empresarial)|propuesta\s+comercial|geschäftsanfrag|partnerschaft\s+anbieten|zusammenarbeiten|partenariat\s+commercial|proposition\s+commerciale|parceria\s+comercial|proposta\s+comercial|iş\s*birliği\s+(?:teklif|öner)|ortaklık\s+teklif|合作提案|商务提案|寻求合作|شراكة\s+تجارية|عرض\s+تجاري|साझेदारी\s+का\s+प्रस्ताव|व्यावसायिक\s+प्रस्ताव)/i.test(text);
}
async function startBusinessInquiry(env, chatId, userId, language) {
  const copy=BUSINESS_COPY[language]||BUSINESS_COPY.en;
  if(!env.ARX_OWNER_CHAT_ID) {
    await sendText(env,chatId,copy.unavailable);
    return;
  }
  await env.SUBSCRIBERS.put("arx:business:"+userId,JSON.stringify({stage:"consent",language,startedAt:Date.now()}),{expirationTtl:3600});
  await sendText(env,chatId,copy.consent);
}
async function handleBusinessInquiry(env, chatId, from, language, text, state) {
  const copy=BUSINESS_COPY[state.language]||BUSINESS_COPY[language]||BUSINESS_COPY.en;
  const key="arx:business:"+from.id;
  const value=text.trim();
  if(/^\/cancel(?:@\w+)?$/i.test(value)) {
    await env.SUBSCRIBERS.delete(key);
    await sendText(env,chatId,copy.cancel);
    return true;
  }
  if(state.stage==="consent") {
    const normalized=value.toLowerCase();
    if(copy.no.includes(normalized)) {
      await env.SUBSCRIBERS.delete(key);
      await sendText(env,chatId,copy.cancel);
      return true;
    }
    if(!copy.yes.includes(normalized)) {
      await sendText(env,chatId,copy.consent);
      return true;
    }
    await env.SUBSCRIBERS.put(key,JSON.stringify({...state,stage:"type"}),{expirationTtl:3600});
    await sendText(env,chatId,copy.type);
    return true;
  }
  if(!value || value.length>1200) {
    await sendText(env,chatId,state.stage==="details"?copy.details:copy.contact);
    return true;
  }
  if(state.stage==="type") {
    await env.SUBSCRIBERS.put(key,JSON.stringify({...state,stage:"details",inquiryType:value.slice(0,160)}),{expirationTtl:3600});
    await sendText(env,chatId,copy.details);
    return true;
  }
  if(state.stage==="details") {
    await env.SUBSCRIBERS.put(key,JSON.stringify({...state,stage:"contact",details:value.slice(0,1200)}),{expirationTtl:3600});
    await sendText(env,chatId,copy.contact);
    return true;
  }
  if(state.stage==="contact") {
    const username=from.username?"@"+from.username:"not provided";
    const notice=["💼 CRYPTALIS — NEW BUSINESS INQUIRY","Type: "+String(state.inquiryType||"Not provided"),"Proposal: "+String(state.details||"Not provided"),"Contact supplied: "+value.slice(0,240),"Telegram: "+username].join("\n\n");
    await sendText(env,env.ARX_OWNER_CHAT_ID,notice);
    await env.SUBSCRIBERS.delete(key);
    await sendText(env,chatId,copy.done);
    return true;
  }
  await env.SUBSCRIBERS.delete(key);
  return false;
}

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
const LANGUAGE_OPTIONS = [
  ["en","🇬🇧 English"],["ru","🇷🇺 Русский"],["es","🇪🇸 Español"],["de","🇩🇪 Deutsch"],
  ["fr","🇫🇷 Français"],["pt","🇵🇹 Português"],["tr","🇹🇷 Türkçe"],["zh","🇨🇳 中文"],
  ["ar","🇸🇦 العربية"],["hi","🇮🇳 हिन्दी"]
];
const LANGUAGE_PROMPTS = {
  en:"🌐 Please choose your language:",
  ru:"🌐 Пожалуйста, выбери язык:",
  es:"🌐 Elige tu idioma:",
  de:"🌐 Bitte wähle deine Sprache:",
  fr:"🌐 Choisis ta langue :",
  pt:"🌐 Escolha seu idioma:",
  tr:"🌐 Lütfen dilini seç:",
  zh:"🌐 请选择你的语言：",
  ar:"🌐 يُرجى اختيار لغتك:",
  hi:"🌐 कृपया अपनी भाषा चुनें:"
};
const MENU_LABELS = {
  en:{business:"💼 Business",help:"🆘 Help",placeholder:"Choose a direction"},
  ru:{business:"💼 Бизнес",help:"🆘 Помощь",placeholder:"Выберите раздел"},
  es:{business:"💼 Negocios",help:"🆘 Ayuda",placeholder:"Elige una opción"},
  de:{business:"💼 Geschäft",help:"🆘 Hilfe",placeholder:"Thema auswählen"},
  fr:{business:"💼 Affaires",help:"🆘 Aide",placeholder:"Choisir une option"},
  pt:{business:"💼 Negócios",help:"🆘 Ajuda",placeholder:"Escolha uma opção"},
  tr:{business:"💼 İş",help:"🆘 Yardım",placeholder:"Bir seçenek seç"},
  zh:{business:"💼 商务",help:"🆘 帮助",placeholder:"请选择"},
  ar:{business:"💼 الأعمال",help:"🆘 مساعدة",placeholder:"اختر خيارًا"},
  hi:{business:"💼 व्यवसाय",help:"🆘 सहायता",placeholder:"एक विकल्प चुनें"}
};
function languageKeyboard() {
  return {
    keyboard:Array.from({length:5},(_,i)=>[
      {text:LANGUAGE_OPTIONS[i*2][1]},
      {text:LANGUAGE_OPTIONS[i*2+1][1]}
    ]),
    resize_keyboard:true,
    one_time_keyboard:true,
    input_field_placeholder:"Language / Язык"
  };
}
function languageFromButton(text) {
  return LANGUAGE_OPTIONS.find(([,label])=>label===text)?.[0]||null;
}
function menuKeyboard(language) {
  const labels=MENU_LABELS[language]||MENU_LABELS.en;
  return {
    keyboard:[[{text:labels.business},{text:labels.help}]],
    resize_keyboard:true,
    is_persistent:true,
    one_time_keyboard:false,
    input_field_placeholder:labels.placeholder
  };
}
async function sendText(env, chatId, text, replyMarkup=null) {
  const safe=String(text||"").trim() || "…";
  for(let i=0;i<safe.length;i+=3900) {
    const body={chat_id:chatId,text:safe.slice(i,i+3900),disable_web_page_preview:true};
    if(replyMarkup) body.reply_markup=replyMarkup;
    await telegramCall(env.ARX_BOT_TOKEN,"sendMessage",body);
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
  if(/^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    try {
      await env.SUBSCRIBERS.put("arx:awaiting-language:"+from.id,"1",{expirationTtl:1800});
      await sendText(env,chat.id,LANGUAGE_PROMPTS[language]||LANGUAGE_PROMPTS.en,languageKeyboard());
    } catch(error) { console.warn("ARX language prompt delivery failed: "+error.message); }
    return new Response("OK");
  }
  const awaitingLanguage=await env.SUBSCRIBERS.get("arx:awaiting-language:"+from.id);
  if(awaitingLanguage) {
    const chosen=languageFromButton(text);
    if(!chosen) {
      await sendText(env,chat.id,LANGUAGE_PROMPTS[language]||LANGUAGE_PROMPTS.en,languageKeyboard());
      return new Response("OK");
    }
    const subscriberKey="subscriber:"+from.id;
    let subscriber={};
    try { subscriber=JSON.parse(await env.SUBSCRIBERS.get(subscriberKey)||"{}"); } catch {}
    await env.SUBSCRIBERS.put(subscriberKey,JSON.stringify({
      ...subscriber,chatId:String(from.id),language:chosen,updatedAt:new Date().toISOString()
    }));
    await env.SUBSCRIBERS.delete("arx:awaiting-language:"+from.id);
    const chosenCopy=COPY[chosen]||COPY.en;
    await sendText(env,chat.id,chosenCopy.welcome,menuKeyboard(chosen));
    return new Response("OK");
  }
  const menuLabels=MENU_LABELS[language]||MENU_LABELS.en;
  if(/^\/help(?:@\w+)?(?:\s|$)/i.test(text) || text===menuLabels.help || text==="🆘 Help") {
    try { await sendText(env,chat.id,copy.welcome,menuKeyboard(language)); } catch(error) { console.warn("ARX welcome delivery failed: "+error.message); }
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
  if(/^\/myid(?:@\w+)?(?:\s|$)/i.test(text)) {
    const idText=language==="ru"?"Твой Telegram ID: "+String(from.id)+"\nДобавь его в Cloudflare как Worker secret ARX_OWNER_CHAT_ID. Не публикуй его в открытом доступе.":"Your Telegram ID: "+String(from.id)+"\nAdd it in Cloudflare as the Worker secret ARX_OWNER_CHAT_ID. Do not post it publicly.";
    try { await sendText(env,chat.id,idText); } catch {}
    return new Response("OK");
  }
  const businessKey="arx:business:"+from.id;
  let businessState=null;
  try { const raw=await env.SUBSCRIBERS.get(businessKey); if(raw) businessState=JSON.parse(raw); } catch {}
  if(businessState) {
    try { await handleBusinessInquiry(env,chat.id,from,language,text,businessState); }
    catch(error) { console.error("ARX business inquiry handling failed", {message:String(error?.message||"Unknown error").slice(0,300)}); try { await sendText(env,chat.id,copy.unavailable); } catch {} }
    return new Response("OK");
  }
  if(text===menuLabels.business || text==="💼 Business" || /^\/(?:business|bussines|busines|buisness)(?:@\w+)?(?:\s|$)/i.test(text) || businessIntent(text)) {
    try { await startBusinessInquiry(env,chat.id,String(from.id),language); }
    catch(error) { console.error("ARX business inquiry start failed", {message:String(error?.message||"Unknown error").slice(0,300)}); try { await sendText(env,chat.id,copy.unavailable); } catch {} }
    return new Response("OK");
  }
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
