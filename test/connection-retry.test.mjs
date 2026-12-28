import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { registerEntryRetry, serveEntryRetry, verifyConnection } from "../src/server/connection-retry.mjs";

const ip = "10.11.12.13", title = "/?view=home";
const info = {name:"classroom.invalid", expiry:Date.now()+600000};
const refused = () => { throw Object.assign(Error(), {code:"ECONNREFUSED"}); };
const good = {matches:async()=>true, probe:async()=>"ok", pause:async()=>{}};

test("換卡先查到新 IP 再回舊值，拒絕多次後須連續兩次正確才通過", async () => {
  let lookups=0, probes=0, now=0;
  const result = await verifyConnection(info, ip, {
    switched:true, clock:()=>now, pause:async ms=>{now+=ms;},
    matches:async(name, address)=>{
      assert.deepEqual([name,address],[info.name,ip]);
      return ++lookups !== 2;
    },
    probe:async()=>{
      probes++;
      if (probes > 1 && probes < 8) refused();
      return "ready";
    },
  });
  assert.equal(result,"ready");
  assert.deepEqual([lookups,probes],[10,9]);
  assert.ok(now > 30000 && now < 65000);
});

test("正常同卡立即開啟，最多十二次，DNS 不符不連線，安全錯誤立即停止", async () => {
  assert.equal(await verifyConnection(info,ip,{...good,pause:assert.fail}),"ok");
  let count=0;
  await assert.rejects(verifyConnection(info,ip,{...good,probe:()=>{count++;refused();}}));
  assert.equal(count,12);
  count=0;
  await assert.rejects(verifyConnection(info,ip,{...good,matches:()=>{count++;return false;},probe:assert.fail}));
  assert.equal(count,12);
  for (const code of ["CERT_HAS_EXPIRED","ERR_TLS_CERT_ALTNAME_INVALID",undefined]) {
    count=0;
    await assert.rejects(verifyConnection(info,ip,{...good,probe:()=>{count++;throw Object.assign(Error(),{code});}}),/安全核對/);
    assert.equal(count,1);
  }
});

test("取消、換卡、憑證過期及晚到的成功結果都不能放行", async () => {
  const c=new AbortController();
  await assert.rejects(verifyConnection(info,ip,{...good,signal:c.signal,probe:refused,onRetry:()=>c.abort()}),/取消/);
  let now=0, valid=true;
  await assert.rejects(verifyConnection(info,ip,{...good,valid:()=>valid,matches:async()=>{valid=false;return true;},probe:assert.fail}),/網卡/);
  await assert.rejects(verifyConnection(info,ip,{...good,clock:()=>now,probe:async()=>{now=65001;}}),/逾時/);
  const expiring={...info};
  await assert.rejects(verifyConnection(expiring,ip,{...good,probe:async()=>{expiring.expiry=0;}}),/過期/);
});

test("瀏覽器只重試指定入口的 GET 導覽，HTTP 拒絕、邀請兌換、登入及寫入不重送", async () => {
  const origin="https://classroom.invalid";
  let listener, response, calls=0;
  const res={setHeader(){},end(script){
    runInNewContext(script, {
      self:{location:{origin},addEventListener:(name,fn)=>{if(name==="fetch")listener=fn;}},
      URL, performance, AbortController, setTimeout:(fn,ms)=>{if(ms!==6500)fn();}, clearTimeout, Response,
      fetch:async()=>{if (++calls<6) throw new TypeError("network");return new Response(null,{status:403});},
    });
  }};
  assert.ok(serveEntryRetry({method:"GET",originalUrl:"/teacher-entry-retry.js"},res));
  const request={mode:"navigate",url:origin+title,method:"GET",signal:new AbortController().signal};
  for (const changes of [{method:"POST"},{mode:"cors"},{url:origin+"/api/rpc"},{url:origin+"/?join=fake"},
    {url:origin+"/auth/ntpc/callback"},{url:"https://other.invalid"+title},{url:origin+title+"extra"}]) {
    listener({request:{...request,...changes},respondWith:assert.fail});
  }
  listener({request,respondWith:r=>{response=r;}});
  assert.equal((await response).status,403);
  assert.equal(calls,6);
});

// 只在隔離的臨時瀏覽器與 loopback 測試。先完整關閉監聽，再用原埠恢復。
if (process.env.MYPAD_RETRY_BROWSER) test("教師入口在實際 TCP 拒絕後於原分頁恢復，保留片段且不快取", async t=>{
  const { chromium, webkit } = await import("playwright");
  const engine=process.env.MYPAD_RETRY_BROWSER;
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({channel:engine}));
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const server=createServer((req,res)=>{
    req.originalUrl=req.url;
    if (serveEntryRetry(req,res)) return;
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Type","text/html");
    res.end("<!doctype html><title>ready</title><script>"+registerEntryRetry+"</script>");
  });
  t.after(()=>{server.closeAllConnections();server.close();});
  async function listen(port){server.listen(port,"127.0.0.1");await once(server,"listening");}
  await listen(0);
  const port=server.address().port;
  const target="http://127.0.0.1:"+port+title;
  await page.goto(target);
  const active = await page.evaluate(async scope=>{
    for(let n=0;n<100;n++) {
      if ((await navigator.serviceWorker.getRegistration(scope))?.active?.state === "activated") return true;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    return false;
  },title);
  assert.ok(active, "教師入口尚未完成註冊");
  await page.goto("http://127.0.0.1:"+port+"/previous");
  server.closeAllConnections();
  await new Promise(done=>server.close(done));
  const outage=Number(process.env.MYPAD_RETRY_DELAY_MS || 2200);
  const restore=pause(outage).then(()=>listen(port));
  let reply;
  try { reply=await page.goto(target+"#fixture",{timeout:outage+12000}); }
  finally { await restore; }
  if (engine !== "webkit") assert.equal(reply.fromServiceWorker(),true);
  assert.equal(await page.title(),"ready");
  assert.equal(page.url(),target+"#fixture");
  assert.equal(page.context().pages().length,1);
  assert.deepEqual(await page.evaluate(()=>caches.keys()),[]);
});
