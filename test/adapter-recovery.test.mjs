import test from "node:test";
import { prepareLan } from "../src/server/lan-https.mjs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { webkit } from "playwright";
import { School } from "../src/server/school.mjs";

const port = 43120, first = "10.1.1.4", second = "163.20.70.20", third = "10.2.2.6";
const name = "mp-" + "e".repeat(24) + ".mypad.dns.army";
const url = ip => "https://" + ip + ":" + port + "/";
const rows = (...ips) => ips.map(ip => ({url:url(ip)}));

async function session(t) {
  let selected = first;
  const writes = new Map();
  const state = {addresses:new Set([first,second]), checks:[]};
  const school = new School({read:key=>writes.get(key),write:(key,value)=>writes.set(key,value)}, {
    physical:async ip => "hardware-"+ip, lanBroker:()=>({}),
    prepareLan:async({ip, progress, expectedName})=>{
      state.expectedName = expectedName;
      state.checks.push(ip);
      progress("address");
      if (state.cancel) {
        progress("waiting",20);
        school.cancelDNS();
      }
      return {info:{name,publicTLS:true,expiry:Date.now()+360000}, material:{}};
    },
    matches:async()=>!state.dnsError, probe:async()=>{}, pause:async()=>{}
  });
  school.current = () => state.addresses.has(school.active?.ip) ? school.active : null;
  school.start(port,()=>selected);
  t.after(()=>school.stop(true));
  await school.enable();
  school.stop();
  selected = second;
  await school.enable();
  state.addresses.delete(second);
  const select = value => { selected = new URL(value).hostname; };
  return {school,state,writes,select};
}

test("NET-03 換卡沿用同一網址，核對 IP 與硬體，舊邀請失效且不重複啟動",async t=>{
  const {school,state,select,writes} = await session(t);
  const {origin,ticket} = school.active;
  const task = school.recoverAdapter(async()=>rows(first),select);
  assert.equal(school.status().qr,undefined);
  const [restored, ignored] = await Promise.all([task, school.recoverAdapter(async()=>rows(first),select)]);
  assert.equal(restored,school.current());
  assert.equal(ignored,undefined);
  assert.equal(school.origin,origin);
  assert.notEqual(school.active.ticket,ticket);
  assert.equal(school.active.ip,first);
  assert.equal(writes.get("enabled.bin").ip,first);
  assert.ok(school.status().qr);
  assert.deepEqual(state.checks,[first,second,first]);
  assert.equal(state.expectedName,name);
  assert.equal(school.status().diagnostic.result,"ready");
  state.addresses = new Set([second]);
  await school.recoverAdapter(async()=>rows(second),select);
  assert.equal(school.active.ip,second);
  assert.equal(school.origin,origin);
});

test("NET-03 陌生、衝突、硬體變動與到期時不得自動選卡或重寫 DNS",async t=>{
  for (const mode of ["empty","new","multiple","hardware","expiry","offline"]) {
    const {school,state,select} = await session(t);
    let options=rows(first);
    if (mode==="empty") options=[];
    if (mode==="new") options=rows(third);
    if (mode==="multiple") {
      school.verifiedAdapters.set(third,"hardware-"+third);
      options=rows(first,third);
    }
    if (mode==="hardware") school.deps.physical=async()=>"changed";
    if (mode==="expiry") school.active.expiry=0;
    if (mode==="offline") school.stop();
    await school.recoverAdapter(async()=>options,select);
    assert.equal(school.origin,undefined);
    assert.equal(school.status().qr,undefined);
    assert.deepEqual(state.checks,[first,second]);
  }
});

test("NET-03 停板阻止延遲切換，DNS 失敗或取消均不開放邀請",async t=>{
  for (const mode of ["stop","cancel","dnsError"]) {
    const {school,state,writes,select} = await session(t);
    state[mode] = true;
    await school.recoverAdapter(async()=>{
      if (mode==="stop") school.stop();
      return rows(first);
    },select);
    assert.equal(school.status().qr,undefined);
    assert.equal(school.origin,undefined);
    if (mode==="stop") assert.equal(state.checks.length,2);
    if (mode!=="dnsError") {
      assert.equal(writes.get("enabled.bin"),null);
      assert.ok(!school.saved);
    } else assert.equal(school.status().diagnostic.result,"failed");
  }
});

test("NET-03 教師改選網卡後自動驗證，失敗時不開登入，首次選卡不啟動",async t=>{
  const browser=await webkit.launch();
  t.after(()=>browser.close());
  const p=await browser.newPage();
  p.setDefaultTimeout(5500);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(({a,b})=>{
    window.calls=[];
    const data=window.data={ready:true,version:"test",migrationCandidates:[],migrationPending:[],
      lanUrls:[a,b],networkUrl:a,networks:[{url:a,name:"A"},{url:b,name:"B"}],school:{}};
    window.desktop={
      state:async()=>structuredClone(data),updateState:async()=>({phase:"idle"}),
      onUpdateProgress(){},onBackupProgress(){},onAdapterChanged(fn){window.changed=fn;},
      chooseNetwork:async url=>{
        const resume=!!data.school.origin || !!data.school.adapterLost;
        data.networkUrl=url;
        data.school={};
        return {resume,reopen:true};
      },
      school:async(op,url)=>{
        window.calls.push([op,url]);
        if(!window.fail)data.school={enabled:true,origin:"https://teacher.invalid",qr:"data:,"};
        return {verified:!window.fail};
      },
      setupNtpc:async()=>window.calls.push("teacher")
    };
  },{a:url(first),b:url(second)});
  await p.goto(pathToFileURL("src/desktop/panel.html").href);
  const choose=async ip=>{
    await p.selectOption("#network",url(ip));
    await p.waitForSelector("#network:enabled");
  };
  await choose(second);
  assert.deepEqual(await p.evaluate(()=>window.calls),[]);
  await p.evaluate(()=>{window.data.school={origin:"https://teacher.invalid",enabled:true,qr:"data:,"};window.changed();});
  await p.waitForSelector("#schoolQR:visible");
  await choose(first);
  assert.deepEqual(await p.evaluate(()=>window.calls),[["enable",url(first)],"teacher"]);
  await p.evaluate(()=>window.fail=true);
  await choose(second);
  assert.deepEqual(await p.evaluate(()=>window.calls),[["enable",url(first)],"teacher",["enable",url(second)]]);
  assert.ok(await p.isHidden("#schoolQR"));
  assert.deepEqual(errors,[]);
});

test("換卡時若回傳不同的專屬網址，在 DNS 和憑證異動前停止",async()=>{
  const calls = [];
  const domain = digit => "mp-" + digit.repeat(24) + ".mypad.dns.army";
  await assert.rejects(prepareLan({
    ip:"10.1.1.1", previousIP:"163.20.70.20", expectedName:domain("a"),
    broker:{lan:async action => {calls.push(action);return {name:domain("b")};}},
    secret:{read:()=>calls.push("read"),write:()=>calls.push("write")},
    resolve:async()=>{calls.push("dns");return [];},pause:async()=>{throw Error();}
  }), /專屬網址/);
  assert.deepEqual(calls,["plan"]);
});
