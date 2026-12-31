import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { webkit } from "playwright";
import { School } from "../src/server/school.mjs";

const ip = "10.55.1.7", port = 43120;
const name = "mp-" + "b".repeat(24) + ".mypad.dns.army";
const info = {ip, name, publicTLS:true, expiry:Date.now()+600000};

function host(t, overrides = {}) {
  const secret = {read:()=>null, write(){}};
  const school = new School(secret, {
    physical:async()=>"fixture", lanBroker:()=>({}),
    prepareLan:async()=>({info,material:{}}),
    matches:async()=>true, probe:async()=>{}, ...overrides
  });
  school.current = () => school.active;
  school.start(port, () => ip);
  t.after(() => school.stop(true));
  return school;
}

test("NET-06 網址、DNS、憑證及 HTTPS 失敗保留當次階段，取消不誤報，重試不留舊結果", async t => {
  let step;
  const school = host(t, {
    prepareLan:async ({progress,signal}) => {
      if (step === "cancel") {
        progress("waiting",30);
        school.cancelDNS();
        progress("certificate");
        signal.throwIfAborted();
      }
      if (["plan","waiting","issue"].includes(step)) {
        progress(step, 5);
        throw Error("private URL " + ip);
      }
      return {info, material:{}};
    },
    matches:async()=>step !== "verifyDNS",
    probe:async()=>{
      if (step === "https") throw Error("untrusted");
      if (step === "refused" || step === "timeout")
        throw Object.assign(Error(), {code:step === "refused" ? "ECONNREFUSED" : "ETIMEDOUT"});
    },
    pause:async()=>{}
  });
  let last = 0;
  for (step of ["plan","waiting","issue","verifyDNS","https","refused","timeout","cancel","ok"]) {
    await school.enable();
    const {diagnostic:d} = school.status();
    assert.ok(d.attempt > last && d.elapsed >= 0);
    last = d.attempt;
    assert.equal(d.stage, step === "cancel" ? "waiting" : step === "ok" ? "https" : step);
    assert.equal(d.result, step === "cancel" ? "cancelled" : step === "ok" ? "ready" : "failed");
    assert.deepEqual(Object.keys(d).sort(), ["attempt","elapsed","result","stage"]);
    assert.equal(!!school.origin,step === "ok");
  }
  await school.beforeOpen();
  assert.equal(school.status().diagnostic.result,"pending");
  school.browserFailed();
  assert.equal(school.status().diagnostic.result,"failed");
  assert.equal(school.status().browserPending,false);
  assert.ok(school.origin);
  school.stop();
  assert.equal(school.status().diagnostic,undefined);
});

test("NET-06 既有教室自動啟動失敗可定位網卡，保留原設定", async t => {
  const school = host(t,{physical:async()=>{throw Error("adapter gone");}});
  const saved = {ip,mac:"fixture",terms:"1.8"};
  school.secret.read = () => saved;
  await school.start(port, () => ip);
  const status = school.status();
  assert.equal(status.diagnostic.stage,"adapter");
  assert.equal(status.diagnostic.result,"failed");
  assert.ok(status.enabled);
  assert.equal(status.qr,undefined);
});

test("NET-06 直接讀取啟動階段，提供處理提示與去識別複製，登入診斷保持獨立", async t => {
  const browser = await webkit.launch();
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:860,height:720}});
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.addInitScript(({ip,port})=>{
    const url = "https://" + ip + ":" + port + "/";
    window.signins = 0;
    const data = window.fixture = {version:"1.2.3",owner:{email:"secret@example.org"},
      ready:true,boards:2,migrationCandidates:[],migrationPending:[],
      networks:[{name:"secret",url}],networkUrl:url,lanUrls:[url],school:{}};
    window.desktop = {
      state:async()=>structuredClone(data), updateState:async()=>({message:"",phase:"idle"}),
      onBackupProgress(){},onUpdateProgress(){},
      setupNtpc:async()=>{window.signins++;},
      school:async()=>{
        data.school = {enabled:true,reselect:true,notice:"secret@example.org https://fixture.invalid/#TOKEN",
          diagnostic:{stage:"waiting",result:"failed",attempt:1,elapsed:75000}};
        return {verified:false};
      },
      copy:async text=>{ if (window.block) throw Error(); window.copied=text; }
    };
  },{ip,port});
  await page.goto(pathToFileURL("src/desktop/panel.html").href);
  await page.click("#openBoard");
  await page.waitForSelector('#startupDiagnostics[data-result="failed"]');
  assert.equal(await page.evaluate(()=>window.signins),0);
  assert.match(await page.innerText("#diagnosticTitle"),/DNS/);
  assert.match(await page.innerText("#diagnosticHint"),/網卡/);
  assert.equal(await page.locator("#diagnosticSteps li:visible").count(),7);
  await page.click("#copyDiagnostics");
  const text = await page.evaluate(()=>window.copied);
  assert.match(text,/DNS/);
  assert.doesNotMatch(text,/TOKEN|secret|10\.55|https:|@|fixture/);
  await page.evaluate(()=>window.block=true);
  await page.click("#copyDiagnostics");
  await page.waitForSelector("#diagnosticReport");
  assert.match(await page.inputValue("#diagnosticReport"),/DNS/);
  await page.evaluate(()=>{
    window.fixture.school = {enabled:true,busy:true,waiting:true,diagnostic:{attempt:2,stage:"waiting",result:"running",elapsed:8200}};
    window.dispatchEvent(new Event("focus"));
  });
  await page.waitForSelector('#startupDiagnostics[data-result="running"]');
  assert.ok(await page.isHidden("#diagnosticReport"));
  assert.ok(await page.isVisible("#cancelDNS"));
  assert.ok(await page.isEnabled("#copyDiagnostics"));
  assert.equal(await page.locator("#copyLoginDiagnostics").count(),1);
  assert.deepEqual(errors,[]);
});

test("拒絕連線重試中取消，開板不留邀請，僅取消瀏覽器時保留教室", async t => {
  let fail=true, retries=0;
  const school=host(t,{
    probe:async()=>{if(fail) throw Object.assign(Error(),{code:"ECONNREFUSED"});},
    pause:async()=>{
      retries++;
      assert.equal(school.status().waiting,true);
      assert.match(school.status().notice,/第 2／12 次/);
      school.cancelDNS();
    },
  });
  await school.enable();
  assert.equal(school.status().diagnostic.result,"cancelled");
  assert.ok(!school.saved && !school.status().qr);
  fail=false;
  await school.enable();
  const active=school.active;
  fail=true;
  await assert.rejects(school.beforeOpen(),/已取消/);
  assert.equal(school.active,active);
  assert.equal(school.status().diagnostic.result,"cancelled");
  assert.ok(!school.status().busy && !school.status().waiting && !school.status().browserPending);
  assert.equal(retries,2);
});

test("換卡點啟動已取得提示，從首次核對、更新與倒數至第二次均可取消", async t => {
  const message = "換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...";
  const states=[];
  const school=host(t,{
    physical:async()=>{states.push(school.status());return "fixture";},
    prepareLan:async({progress,switched,signal})=>{
      if (switched) {
        for(const step of [["plan"],["address",undefined,1],["addressReconnect",10,2],["addressReconnect",1,2],["address",undefined,2]]) {
          progress(...step);
          states.push(school.status());
        }
      }
      school.cancelDNS();
      signal.throwIfAborted();
      throw Error();
    }
  });
  school.secret.read=k=>k==="verified-ip.bin"?{ip:"163.20.25.11"}:null;
  await school.start(port,()=>ip);
  assert.ok(school.status().switchHint.startsWith(message));
  await school.enable();
  assert.equal(states.length,6);
  for(const s of states) {
    assert.ok(s.notice.startsWith(message));
    assert.ok(s.waiting);
    assert.equal(s.diagnostic.result,"running");
  }
  assert.match(states[0].notice,/第 1／3 次/);
  assert.match(states[3].notice,/10 秒後.*第 2／3 次/);
  assert.match(states[5].notice,/第 2／3 次/);
  assert.equal(school.status().diagnostic.result,"cancelled");
  assert.equal(school.status().enabled,false);
});

test("啟動器在第一次實體網卡核對就顯示換卡原文，收到 DNS 倒數後可直接取消", async t => {
  const browser = await webkit.launch();
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:860,height:720}});
  page.setDefaultTimeout(7000);
  const message = "換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...";
  let release, attempts=0;
  const physical = new Promise(resolve=>{release=resolve;});
  const school=host(t,{
    physical:()=>physical,
    prepareLan:async ({progress,signal})=>{
      attempts++;
      progress("address",undefined,1);
      progress("addressReconnect",10,2);
      await new Promise(done=>signal.addEventListener("abort",done,{once:true}));
      signal.throwIfAborted();
    },
  });
  school.secret.read=k=>k==="verified-ip.bin"?{ip:"163.20.25.11"}:null;
  await school.start(port,()=>ip);
  await page.exposeFunction("readSchool",()=>school.status(ip));
  await page.exposeFunction("requestSchool",async action=>{
    if(action==="cancelDNS") return school.cancelDNS();
    if(action==="enable") await school.enable();
    return {verified:false};
  });
  await page.addInitScript(({ip,port})=>{
    const url="https://"+ip+":"+port+"/";
    window.desktop={
      state:async()=>({version:"1.2.3",ready:true,migrationCandidates:[],migrationPending:[],
        networks:[{url}],networkUrl:url,lanUrls:[url],school:await window.readSchool()}),
      school:window.requestSchool,updateState:async()=>({phase:"idle"}),
      onBackupProgress(){},onUpdateProgress(){},
    };
  },{ip,port});
  await page.goto(pathToFileURL("src/desktop/panel.html").href);
  await page.click("#openBoard");
  await page.waitForFunction(()=>document.getElementById("schoolStatus").innerText.includes("第 1／3 次"));
  assert.ok((await page.innerText("#schoolStatus")).startsWith(message));
  assert.ok(await page.isVisible("#cancelDNS"));
  release("fixture");
  await page.waitForFunction(()=>document.getElementById("schoolStatus").innerText.includes("10 秒後進行第 2／3 次"));
  assert.ok((await page.innerText("#schoolStatus")).startsWith(message));
  await page.click("#cancelDNS");
  await page.waitForSelector("#openBoard:enabled");
  assert.equal(school.status().diagnostic.result,"cancelled");
  assert.ok(await page.isHidden("#cancelDNS"));
  assert.equal(attempts,1);
});

test('B01 上課前檢查辨識連線遭拒、磁碟不足、過期備份，複製結果不含主機資訊',async t=>{
  const browser = await webkit.launch();
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:860,height:720}});
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.addInitScript(({ip,port})=>{
    const url = "https://" + ip + ":" + port + "/";
    window.signins = 0;
    const data = window.fixture = {version:"1.2.3",owner:{email:"secret@example.org"},
      ready:true,boards:2,migrationCandidates:[],migrationPending:[],
      networks:[{name:"secret",url}],networkUrl:url,lanUrls:[url],school:{}};
    window.desktop = {
      state:async()=>structuredClone(data), updateState:async()=>({message:"",phase:"idle"}),
      onBackupProgress(){},onUpdateProgress(){},
      setupNtpc:async()=>{window.signins++;},
      school:async()=>{
        data.school = {enabled:true,reselect:true,notice:"secret@example.org https://fixture.invalid/#TOKEN",
          diagnostic:{stage:"waiting",result:"failed",attempt:1,elapsed:75000}};
        return {verified:false};
      },
      copy:async text=>{ if (window.block) throw Error(); window.copied=text; }
    };
  },{ip,port});
  await page.goto(pathToFileURL("src/desktop/panel.html").href);

  await page.evaluate(()=>{
    window.desktop.classHealth=async()=>({free:512,last:Date.now()-8*86400000,host:true,adapter:true,dns:'ready',tls:'refused'});
    window.desktop.checkUpdate=async()=>{};
    window.desktop.updateState=async()=>({phase:'current',message:'已是最新正式版'});
  });
  await page.click('#classHealth');
  await page.waitForFunction(()=>document.querySelector('#classHealth + button')?.hidden===false);
  const text=await page.innerText('#classHealth ~ p');
  for(const label of ['拒絕連線','空間偏低','超過 7 天','更新檢查'])assert.ok(text.includes(label),text);
  assert.doesNotMatch(text,/secret|https:|TOKEN|@|10\.0\.0|10\.55/);
  await page.click('#classHealth + button');
  assert.equal(await page.innerText('#classHealth + button'),'已複製');
});
