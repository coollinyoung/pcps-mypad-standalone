import test from "node:test";
import assert from "node:assert/strict";
import {addressMatches,prepareLan,syncAddress} from "../src/server/lan-https.mjs";
import {School,lanBroker,verifyReady} from "../src/server/school.mjs";
const name = "mp-" + "b".repeat(24) + ".mypad.dns.army", ip = "10.55.1.7", other = "10.55.2.8";
const origin = "https://" + name + ":43120";
const correct = () => [{ address:ip }];
const info = { ip, name, origin, publicTLS:true, expiry:Date.now()+600000, fingerprint:"test" };

test("NET-05 同卡私有 IP 不等待、不寫入，公網仍需核對來源", async () => {
  await syncAddress({name,ip,previousIP:ip,resolve:correct,update:assert.fail,pause:assert.fail});
  const publicIP = "163.20.25.11", calls = [];
  await syncAddress({name,ip:publicIP,previousIP:publicIP,resolve:()=>[{address:publicIP}],
    update:(...args)=>calls.push(args),pause:assert.fail});
  assert.deepEqual(calls, [["address",publicIP]]);
});

test("NET-05 換卡與首次啟用先更新 DNS，短延遲與超過舊上限都能恢復，僅更新一次", async () => {
  for (const after of [100, 32000, 60500]) {
    let time=0, writes=0;
    const countdown=[];
    await syncAddress({name,ip,previousIP:after===100?undefined:other,fresh:after===100,
      clock:()=>time, pause:async ms=>{time+=ms;},
      progress:(step,left)=>{if(step==="waiting")countdown.push(left);},
      update:async (action,value)=>{assert.equal(action,"address");assert.equal(value,ip);writes++;},
      resolve:async () => {
        assert.equal(writes,1);
        if (!time) throw Error("暫時查無記錄");
        return time<after?[...correct(),{address:other}]:correct();
      }});
    assert.equal(writes,1);
    assert.ok(time>=after && time<=after+3000);
    if (after===100) assert.equal(time,250);
    assert.equal(countdown[0],75);
    assert.ok(countdown.at(-1)<=75);
  }
});

test("NET-05 持續錯誤或混合解析必須在期限內停止，拒絕簽發",async()=>{
  let elapsed=0;
  await assert.rejects(syncAddress({name,ip,resolve:()=>[{address:other},...correct()],
    update:async()=>{},pause:async ms=>{elapsed+=ms;},clock:()=>elapsed}),/DNS/);
  assert.equal(elapsed,75000);
  assert.equal(await addressMatches(name,ip,()=>new Promise(()=>{}),15),false);
  const calls=[];
  await assert.rejects(prepareLan({ip,secret:{read:()=>null,write:assert.fail},client:assert.fail,
    broker:{lan:async action=>{calls.push(action);return {name};}},resolve:()=>[],pause:async()=>{}}),/DNS/);
  assert.deepEqual(calls,["plan","address"]);
});

test("NET-05 取消後延遲回覆不能再開板、重寫 DNS 或申請憑證",async()=>{
  const ctrl=new AbortController(), calls=[];
  let reply;
  const pending=prepareLan({ip,secret:{read:()=>null,write:assert.fail},client:assert.fail,
    broker:{lan:async action=>{calls.push(action);return {name};}},
    signal:ctrl.signal,resolve:()=>new Promise(done=>{reply=done;setImmediate(()=>ctrl.abort());})});
  await assert.rejects(pending,/取消/);
  reply(correct());
  await new Promise(done=>setImmediate(done));
  assert.deepEqual(calls,["plan","address"]);
});

test("NET-05 取消切換後選回舊網卡，快取相符仍重新核對遠端指向",async()=>{
  const files = new Map([["lan-"+name+".bin",{}]]);
  const secret = {read:k=>files.get(k),write:(k,v)=>files.set(k,v)};
  const writes = [];
  for(const selected of [other,ip]){
    const ctrl=new AbortController();
    await assert.rejects(prepareLan({ip:selected,previousIP:ip,secret,client:assert.fail,
      broker:{lan:async (a,n,v)=>{if(a==="address")writes.push(v);return {name};}},
      signal:ctrl.signal,resolve:correct,progress:step=>{if(step==="waiting")ctrl.abort();}}),/取消/);
  }
  assert.deepEqual(writes,[other,ip]);
});


test("NET-05 只重試讀取，不重送 DNS 寫入或拒絕結果",async()=>{
  for (const [action,status,expected] of [["plan",503,2],["plan",403,1],["address",502,1]]){
    let calls=0;
    const broker=lanBroker({read:()=>null,write(){}},async()=>++calls===1?new Response("",{status}):Response.json({name}));
    if (expected===1) await assert.rejects(broker.lan(action,name,ip));
    else assert.equal((await broker.lan(action)).name,name);
    assert.equal(calls,expected);
  }
});
test("NET-05 啟動及開啟瀏覽器前驗證，短暫拒絕可恢復，憑證錯誤不得重試",async()=>{
  let attempts=0;
  const opts={matches:async()=>true, pause:async()=>{},probe:async (url,address,fp)=>{
    assert.deepEqual([url,address,fp],[origin,ip,info.fingerprint]);
    if (++attempts<3)throw Object.assign(Error(),{code:"ECONNREFUSED"});
  }};
  const school=new School(null,opts);
  school.current=()=>info;
  await school.beforeOpen();
  assert.equal(attempts,3);
  assert(school.status().browserPending);
  school.openedAt-=9000;
  assert(school.status().retryBrowser);
  await assert.rejects(verifyReady(info,{...opts,matches:async()=>false}));
  await assert.rejects(verifyReady(info,{...opts,probe:async()=>{attempts++;throw Error("certificate");}}));
  assert.equal(attempts,4);
});
test("NET-05 等待期間可以取消，不出示 QR 或啟動教室",async()=>{
  const school=new School({read:()=>null,write(){}},{physical:async()=>"mac",lanBroker:()=>({}),prepareLan:async({progress,signal})=>{
    progress("waiting",70);
    assert.ok(school.status().waiting);
    school.cancelDNS();
    signal.throwIfAborted();
  }});
  school.start(43110,()=>ip);
  await school.enable();
  assert.equal(school.status().waiting,false);
  assert(!school.origin && !school.status().qr);
  school.stop(true);
});

// 只用記憶體設定與模擬的 DNS、HTTPS，不讀取教師資料或連線到外部。
function dnsFixture(t, prepareLan) {
  t.mock.timers.enable({apis:["setTimeout"]});
  const settings = new Map([
    ["verified-ip.bin", {ip:other}], ["lan-switch.bin", {pending:true}],
    ["device.bin", "classroom"], ["lan-" + name + ".bin", {cert:"saved"}],
  ]);
  const secret = {read:key=>settings.get(key), write:(key,value)=>settings.set(key,value)};
  const deps = {
    physical:async()=>"mac", lanBroker:()=>({}), prepareLan,
    matches:async()=>true, probe:async()=>{},
  };
  let lastRefresh;
  const create = () => {
    const school = new School(secret,deps);
    school.current = () => school.active;
    const refresh = school.refresh.bind(school);
    school.refresh = (...args) => (lastRefresh = refresh(...args));
    t.after(()=>school.stop(true));
    return school;
  };
  const advanceHour = async () => {
    t.mock.timers.tick(3600000);
    await lastRefresh;
  };
  return {create,settings,advanceHour};
}

test("NET-05 取消啟動後一小時及重開程式均不重試，手動啟動仍可用",async t=>{
  let calls=0, ready;
  const waiting = new Promise(resolve=>ready=resolve);
  const {create,settings,advanceHour} = dnsFixture(t,async({progress,signal})=>{
    if (++calls===1) {
      progress("waiting",70);
      ready();
      await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));
      signal.throwIfAborted();
    }
    return {info:{...info,expiry:Date.now()+86400000},material:{}};
  });
  const port=Number(new URL(origin).port);
  const school=create();
  await school.start(port,()=>ip);
  const task=school.enable();
  await waiting;
  school.cancelDNS();
  school.cancelDNS();
  await task;
  await advanceHour();
  assert.equal(calls,1);
  assert.equal(school.status().enabled,false);
  assert.match(school.status().notice,/已取消等待/);
  assert.ok(!school.origin && !school.status().qr);
  assert.equal(settings.get("enabled.bin"),null);
  assert.equal(settings.get("device.bin"),"classroom");
  assert.equal(settings.get("lan-"+name+".bin").cert,"saved");
  assert.equal(settings.get("verified-ip.bin").ip,other);
  assert.equal(settings.get("lan-switch.bin").pending,true);
  school.stop(true);
  const reopened=create();
  await reopened.start(port,()=>ip);
  assert.equal(calls,1);
  await reopened.enable();
  assert.equal(calls,2);
  assert.equal(reopened.origin,origin);
  assert.ok(reopened.status().qr);
});

test("NET-05 已儲存的自動啟動可取消，遲到的回覆與立即關閉都不會重新啟用",async t=>{
  let calls=0;
  const {create,settings,advanceHour}=dnsFixture(t,async({progress})=>{
    calls++;
    progress("waiting",65);
    school.cancelDNS();
    school.stop(true);
    return {info,material:{}};
  });
  settings.set("enabled.bin",{ip,mac:"mac",terms:"1.8"});
  const school=create();
  const port=Number(new URL(origin).port);
  await school.start(port,()=>ip);
  const reopened=create();
  await reopened.start(port,()=>ip);
  await advanceHour();
  assert.equal(calls,1);
  assert.ok(!reopened.status().enabled && !reopened.origin);
});

test("NET-05 暫時失敗仍會重試，已開板時取消檢查保留連線、邀請與自動續期",async t=>{
  let calls=0;
  const {create,advanceHour}=dnsFixture(t,async({progress,signal})=>{
    calls++;
    if (calls===1) throw Error("暫時無法取得連線設定");
    if (calls===3) {
      progress("waiting",40);
      school.cancelDNS();
      assert.ok(signal.aborted);
      // 故意忽略取消訊號，模擬已在途的舊結果。
    }
    return {info:{...info,expiry:Date.now()+86400000,fingerprint:String(calls)},material:{}};
  });
  const school=create();
  await school.start(Number(new URL(origin).port),()=>ip);
  await school.enable();
  await advanceHour();
  assert.equal(calls,2);
  assert.equal(school.origin,origin);
  const qr=school.status().qr;
  await school.refresh();
  assert.equal(school.status().fingerprint,"2");
  assert.equal(school.status().qr,qr);
  assert.equal(school.status().enabled,true);
  await advanceHour();
  assert.equal(calls,4);
  assert.equal(school.status().fingerprint,"4");
  assert.equal(school.status().qr,qr);
});

test("NET-05 停止設定無法寫入時，當次仍取消並說明下次啟動風險",async t=>{
  let calls=0;
  const {create,advanceHour}=dnsFixture(t,async({progress,signal})=>{
    calls++;
    progress("waiting",40);
    school.secret.write=()=>{throw Error("disk full")};
    school.cancelDNS();
    signal.throwIfAborted();
  });
  const school=create();
  await school.start(Number(new URL(origin).port),()=>ip);
  await school.enable();
  await advanceHour();
  assert.equal(calls,1);
  assert.equal(school.status().enabled,false);
  assert.match(school.status().notice,/無法儲存停止設定.*重開程式/);
});

test("NET-02 關閉程式保留原設定，停止看板後不再續期或自動開板", async t => {
  let calls = 0;
  const {create, settings, advanceHour} = dnsFixture(t, async () => {
    calls++;
    return {info:{...info, expiry:Date.now()+86400000}, material:{}};
  });
  const start = school => school.start(Number(new URL(origin).port), () => ip);
  const first = create();
  await start(first);
  await first.enable();
  assert.equal(first.origin, origin);
  first.stop(true);
  await advanceHour();
  assert.equal(calls, 1);

  const reopened = create();
  await start(reopened);
  assert.equal(reopened.origin, origin);
  assert.equal(calls, 2);
  reopened.stop();
  assert.ok(!reopened.origin && !reopened.status().enabled);
  await advanceHour();
  const afterStop = create();
  await start(afterStop);
  assert.equal(calls, 2);
  assert.ok(!afterStop.origin && !afterStop.status().enabled);
  assert.equal(settings.get("device.bin"), "classroom");
  assert.equal(settings.get("lan-" + name + ".bin").cert, "saved");
  await afterStop.enable();
  assert.equal(afterStop.origin, origin);
  assert.equal(calls, 3);
});
