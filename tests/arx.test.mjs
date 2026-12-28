import test from "node:test";
import assert from "node:assert/strict";
import { handleArxWebhook } from "../worker/arx.mjs";

class MemoryKV {
  constructor(values={}) { this.values=new Map(Object.entries(values)); }
  async get(key) { return this.values.get(key) ?? null; }
  async put(key,value) { this.values.set(key,String(value)); }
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
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",OPENROUTER_API_KEY:"key",ARX_MODEL:"openrouter/free",SUBSCRIBERS:kv};
  const calls=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,init={})=>{
    calls.push({url:String(url),body:init.body?JSON.parse(init.body):null});
    if(String(url).includes("openrouter.ai/api/v1")) return Response.json({output:[{type:"message",content:[{type:"output_text",text:"Привет! Я ARX."}]}]});
    return Response.json({ok:true,result:{}});
  };
  try {
    const response=await handleArxWebhook(request(telegramUpdate("Привет",2,"en")),env);
    assert.equal(response.status,200);
    const ai=calls.find(x=>x.url.includes("openrouter.ai/api/v1"));
    assert.ok(ai);
    assert.match(ai.body.instructions,/Russian/);
    assert.equal(ai.body.store,false);
    assert.equal(ai.body.input.at(-1).content,"Привет");
    assert.ok(calls.some(x=>x.url.includes("sendMessage")&&x.body.text==="Привет! Я ARX."));
    assert.equal(JSON.parse(await kv.get("arx:history:123")).at(-1).content,"Привет! Я ARX.");
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX falls back to Telegram language when the Mini App has not saved one", async () => {
  const kv=new MemoryKV();
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",OPENROUTER_API_KEY:"key",SUBSCRIBERS:kv};
  const calls=[];
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,init={})=>{
    calls.push({url:String(url),body:init.body?JSON.parse(init.body):null});
    if(String(url).includes("openrouter.ai/api/v1")) return Response.json({output_text:"Hallo!"});
    return Response.json({ok:true,result:{}});
  };
  try {
    await handleArxWebhook(request(telegramUpdate("Hallo",3,"de-DE")),env);
    const ai=calls.find(x=>x.url.includes("openrouter.ai/api/v1"));
    assert.match(ai.body.instructions,/German/);
  } finally { globalThis.fetch=originalFetch; }
});

test("ARX ignores duplicate Telegram update IDs", async () => {
  const kv=new MemoryKV({"arx:update:4":"1"});
  const env={ARX_WEBHOOK_SECRET:"secret",ARX_BOT_TOKEN:"bot",OPENROUTER_API_KEY:"key",SUBSCRIBERS:kv};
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
  const env={MONITOR_SECRET:"monitor-secret",ARX_BOT_TOKEN:"arx-token",ARX_WEBHOOK_SECRET:"webhook-secret"};
  const originalFetch=globalThis.fetch;
  let call;
  globalThis.fetch=async (url,init={})=>{
    call={url:String(url),body:JSON.parse(init.body)};
    return Response.json({ok:true,result:true});
  };
  try {
    const req=new Request("https://worker.example/arx/setup",{method:"POST",headers:{Authorization:"Bearer monitor-secret"}});
    const response=await (await import("../worker/arx.mjs")).handleArxSetup(req,env);
    assert.equal(response.status,200);
    assert.equal(call.body.url,"https://worker.example/arx/webhook");
    assert.equal(call.body.secret_token,"webhook-secret");
    assert.deepEqual(call.body.allowed_updates,["message"]);
  } finally { globalThis.fetch=originalFetch; }
});
