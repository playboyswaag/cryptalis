import test from "node:test";
import assert from "node:assert/strict";
import { handleArxWebhook } from "../worker/arx.mjs";

class MemoryKV {
  constructor(values={}) { this.values=new Map(Object.entries(values)); }
  async get(key) { return this.values.get(key) ?? null; }
  async put(key,value) { this.values.set(key,String(value)); }
  async delete(key) { this.values.delete(key); }
}
function request(update, secret="secret") {
  return new Request("https://worker.example/arx/webhook",{
    method:"POST",
    headers:{"content-type":"application/json","X-Telegram-Bot-Api-Secret-Token":secret},
    body:JSON.stringify(update)
  });
}
function telegramUpdate(text, id=1, lang="en") {
  return {update_id:id,message:{message_id:id,from:{id:123,language_code:lang},chat:{id:123,type:"private"},text}};
}

test("ARX rejects webhook requests without Telegram's secret header", async () => {
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",SUBSCRIBERS:new MemoryKV()};
  const response=await handleArxWebhook(request(telegramUpdate("hello"),"wrong"),env);
  assert.equal(response.status,401);
});

test("ARX uses the language selected in the Mini App instead of Telegram's locale", async () => {
  const kv=new MemoryKV({"subscriber:123":JSON.stringify({chatId:"123",language:"ru"})});
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",AI:{run:async(model,body)=>{calls.push({model,body});return {response:"Привет! Я ARX."};}},SUBSCRIBERS:kv};
  const calls=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,init={})=>{
    calls.push({url:String(url),body:init.body?JSON.parse(init.body):null});
    if(String(url).includes("api.telegram.org")) return Response.json({ok:true,result:{}});
    return Response.json({ok:true,result:{}});
  };
  try {
    const response=await handleArxWebhook(request(telegramUpdate("Привет",2,"en")),env);
    assert.equal(response.status,200);
    const ai=calls.find(x=>x.model);
    assert.ok(ai);
    assert.equal(ai.model,"@cf/zai-org/glm-4.7-flash");
    assert.match(ai.body.messages[0].content,/Russian/);
    assert.equal(ai.body.messages.at(-1).content,"Привет");
    assert.ok(calls.some(x=>String(x.url||"").includes("sendMessage")&&x.body?.text==="Привет! Я ARX."));
    assert.equal(JSON.parse(await kv.get("arx:history:123")).at(-1).content,"Привет! Я ARX.");
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX falls back to Telegram language when the Mini App has not saved one", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",AI:{run:async(model,body)=>{calls.push({model,body});return {response:"Hallo!"};}},SUBSCRIBERS:kv};
  const calls=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,init={})=>{
    calls.push({url:String(url),body:init.body?JSON.parse(init.body):null});
    if(String(url).includes("api.telegram.org")) return Response.json({ok:true,result:{}});
    return Response.json({ok:true,result:{}});
  };
  try {
    await handleArxWebhook(request(telegramUpdate("Hallo",3,"de-DE")),env);
    const ai=calls.find(x=>x.model);
    assert.match(ai.body.messages[0].content,/German/);
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX ignores duplicate Telegram update IDs", async () => {
  const kv=new MemoryKV({"arx:update:4":"1"});
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",AI:{run:async()=>({response:"ok"})},SUBSCRIBERS:kv};
  const originalFetch=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({ok:true,result:{}});};
  try {
    const response=await handleArxWebhook(request(telegramUpdate("hello",4)),env);
    assert.equal(response.status,200);
    assert.equal(calls,0);
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX setup registers the protected Telegram webhook URL", async () => {
  const env={ARX_SETUP_SECRET:"setup-secret",ARX_BOT_TOKEN:"arx-token",ARX_WEBHOOK_SECRET:"webhook-secret"};
  const originalFetch=globalThis.fetch;
  let call;
  globalThis.fetch=async (url,init={})=>{
    call={url:String(url),body:JSON.parse(init.body)};
    return Response.json({ok:true,result:true});
  };
  try {
    const req=new Request("https://worker.example/arx/setup",{method:"POST",headers:{Authorization:"Bearer setup-secret"}});
    const response=await (await import("../worker/arx.mjs")).handleArxSetup(req,env);
    assert.equal(response.status,200);
    assert.equal(call.body.url,"https://worker.example/arx/webhook");
    assert.equal(call.body.secret_token,"webhook-secret");
    assert.deepEqual(call.body.allowed_updates,["message"]);
  } finally { globalThis.fetch=originalFetch; }
});


test("ARX collects a consented business inquiry and sends it only to the configured owner", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",ARX_OWNER_CHAT_ID:"999",SUBSCRIBERS:kv};
  const originalFetch=globalThis.fetch;
  const sent=[];
  globalThis.fetch=async (url,init={})=>{
    const body=init.body?JSON.parse(init.body):{};
    if(String(url).includes("api.telegram.org")) {
      sent.push({method:String(url).split("/").pop(),chatId:String(body.chat_id),text:body.text||""});
      return Response.json({ok:true,result:{}});
    }
    return Response.json({ok:true,result:{}});
  };
  const send=async (text,id)=>{
    const update=telegramUpdate(text,id,"en");
    update.message.from.username="prospect_user";
    return handleArxWebhook(request(update),env);
  };
  try {
    await send("/bussines",10);
    assert.ok(sent.at(-1).text.includes("Reply YES"));
    await send("YES",11);
    await send("Strategic partnership",12);
    await send("We would like to integrate CRYPTALIS into our Web3 security platform.",13);
    await send("partner@example.com",14);
    const ownerMessage=sent.find(x=>x.chatId==="999"&&x.text.includes("NEW BUSINESS INQUIRY"));
    assert.ok(ownerMessage);
    assert.match(ownerMessage.text,/Strategic partnership/);
    assert.match(ownerMessage.text,/integrate CRYPTALIS/);
    assert.match(ownerMessage.text,/partner@example\.com/);
    assert.match(ownerMessage.text,/@prospect_user/);
    assert.doesNotMatch(ownerMessage.text,/Telegram user ID|Name:/);
    assert.ok(sent.some(x=>x.chatId==="123"&&x.text.includes("has been sent")));
    assert.equal(await kv.get("arx:business:123"),null);
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX does not collect business details before the owner inbox is configured", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",SUBSCRIBERS:kv};
  const originalFetch=globalThis.fetch;
  const sent=[];
  globalThis.fetch=async (url,init={})=>{
    const body=init.body?JSON.parse(init.body):{};
    sent.push({chatId:String(body.chat_id),text:body.text||""});
    return Response.json({ok:true,result:{}});
  };
  try {
    await handleArxWebhook(request(telegramUpdate("We have a business proposal",20,"en")),env);
    assert.match(sent.at(-1).text,/not configured yet/);
    assert.equal(await kv.get("arx:business:123"),null);
  } finally { globalThis.fetch=originalFetch; }
});


test("ARX start asks for a flagged language choice, then shows localized Business and Help buttons", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",ARX_OWNER_CHAT_ID:"999",SUBSCRIBERS:kv};
  const originalFetch=globalThis.fetch;
  const sent=[];
  globalThis.fetch=async (url,init={})=>{
    const body=init.body?JSON.parse(init.body):{};
    if(String(url).includes("api.telegram.org")) {
      sent.push({method:String(url).split("/").pop(),chatId:String(body.chat_id),body});
      return Response.json({ok:true,result:{}});
    }
    return Response.json({ok:true,result:{}});
  };
  try {
    await handleArxWebhook(request(telegramUpdate("/start",30,"en")),env);
    const prompt=sent.at(-1).body;
    assert.match(prompt.text,/choose your language/i);
    assert.equal(prompt.reply_markup.keyboard.length,5);
    assert.deepEqual(prompt.reply_markup.keyboard[0],[{text:"🇬🇧 English"},{text:"🇷🇺 Русский"}]);
    assert.deepEqual(prompt.reply_markup.keyboard[4],[{text:"🇸🇦 العربية"},{text:"🇮🇳 हिन्दी"}]);
    assert.equal(await kv.get("arx:awaiting-language:123"),"1");

    await handleArxWebhook(request(telegramUpdate("🇬🇧 English",31,"en")),env);
    const welcome=sent.at(-1).body;
    assert.ok(welcome.text.includes("I'm ARX"));
    assert.deepEqual(welcome.reply_markup.keyboard,[[{text:"💼 Business"},{text:"🆘 Help"}]]);
    assert.equal(welcome.reply_markup.is_persistent,true);
    assert.equal(JSON.parse(await kv.get("subscriber:123")).language,"en");
    assert.equal(await kv.get("arx:awaiting-language:123"),null);

    await handleArxWebhook(request(telegramUpdate("💼 Business",32,"en")),env);
    assert.match(sent.at(-1).body.text,/Reply YES to continue/);
    assert.equal(JSON.parse(await kv.get("arx:business:123")).stage,"consent");

    await handleArxWebhook(request(telegramUpdate("🆘 Help",33,"en")),env);
    assert.match(sent.at(-1).body.text,/I'm ARX/);
    assert.ok(sent.at(-1).body.reply_markup);
  } finally { globalThis.fetch=originalFetch; }
});


test("ARX saves a selected non-English language and localizes the menu", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",SUBSCRIBERS:kv};
  const originalFetch=globalThis.fetch;
  const sent=[];
  globalThis.fetch=async (url,init={})=>{
    const body=init.body?JSON.parse(init.body):{};
    sent.push({body});
    return Response.json({ok:true,result:{}});
  };
  try {
    await handleArxWebhook(request(telegramUpdate("/start",40,"en")),env);
    await handleArxWebhook(request(telegramUpdate("🇷🇺 Русский",41,"en")),env);
    assert.equal(JSON.parse(await kv.get("subscriber:123")).language,"ru");
    assert.deepEqual(sent.at(-1).body.reply_markup.keyboard,[[{text:"💼 Бизнес"},{text:"🆘 Помощь"}]]);
    assert.match(sent.at(-1).body.text,/Привет!/);
  } finally { globalThis.fetch=originalFetch; }
});


test("ARX persists all ten flagged language choices and renders each localized menu", async () => {
  const options = [
    ["en", "🇬🇧 English", "💼 Business", "🆘 Help"],
    ["ru", "🇷🇺 Русский", "💼 Бизнес", "🆘 Помощь"],
    ["es", "🇪🇸 Español", "💼 Negocios", "🆘 Ayuda"],
    ["de", "🇩🇪 Deutsch", "💼 Geschäft", "🆘 Hilfe"],
    ["fr", "🇫🇷 Français", "💼 Affaires", "🆘 Aide"],
    ["pt", "🇵🇹 Português", "💼 Negócios", "🆘 Ajuda"],
    ["tr", "🇹🇷 Türkçe", "💼 İş", "🆘 Yardım"],
    ["zh", "🇨🇳 中文", "💼 商务", "🆘 帮助"],
    ["ar", "🇸🇦 العربية", "💼 الأعمال", "🆘 مساعدة"],
    ["hi", "🇮🇳 हिन्दी", "💼 व्यवसाय", "🆘 सहायता"]
  ];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ok:true,result:{}});
  try {
    for (let i=0;i<options.length;i++) {
      const [code,label,business,help] = options[i];
      const kv = new MemoryKV();
      const env = { ARX_WEBHOOK_SECRET:"secret", ARX_BOT_TOKEN:"bot", SUBSCRIBERS:kv };
      const sent = [];
      globalThis.fetch = async (url, init={}) => {
        const body = init.body ? JSON.parse(init.body) : {};
        sent.push(body);
        return Response.json({ok:true,result:{}});
      };
      await handleArxWebhook(request(telegramUpdate("/start",100+i*2,"en")),env);
      const languagePrompt = sent.at(-1);
      assert.equal(languagePrompt.reply_markup.keyboard.length,5);
      assert.deepEqual(languagePrompt.reply_markup.keyboard.flat().map(x=>x.text),options.map(x=>x[1]));
      await handleArxWebhook(request(telegramUpdate(label,101+i*2,"en")),env);
      assert.equal(JSON.parse(await kv.get("subscriber:123")).language,code);
      assert.deepEqual(sent.at(-1).reply_markup.keyboard,[[{text:business},{text:help}]]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
