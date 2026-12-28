import { freshAddressRequest } from "../src/server/address-update.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import timers from "node:timers/promises";
import { lanBroker } from "../src/server/school.mjs";
import { prepareLan, syncAddress } from "../src/server/lan-https.mjs";

const name = "mp-" + "c".repeat(24) + ".mypad.dns.army";
const ip = "10.1.2.3", previousIP = "192.168.1.2";
const good = [{address: ip}], old = [{address: previousIP}];
function fixture(reply, selected = ip) {
  const actions = [], stages = [];
  const broker = lanBroker({read:()=>"test",write:assert.fail}, async (_, {body}) => {
    const action = body.get("action");
    actions.push(action);
    return action === "plan" ? Response.json({name}) : reply();
  });
  const options = {
    ip:selected, broker, progress:s => stages.push(s), sameAdapter:()=>true,
    secret:{read:()=>null,write:assert.fail}, client:assert.fail, pause:async()=>{},
    resolve:assert.fail,
  };
  return {options, actions, stages};
}

test("未獲位址更新確認，不呼叫解析、憑證或重送，也不顯示外部訊息", async () => {
  for (const [status,stage,expected,selected] of [
    [503,"network","addressProvider"],[503,"DNS","addressLimit"],[503,"DNS_429","addressLimit"],
    [503,"Conflict","addressConfig"],[503,"DNS_401","addressConfig"],[503,"Zone","addressConfig"],
    [403,null,"addressDenied"],[403,null,"addressPublic","163.20.25.11"],
    [502,null,"addressService"],[429,null,"addressLimit"],[400,null,"address"],
  ]) {
    const {options,actions,stages} = fixture(() =>
      Response.json({error:"dns_unavailable",stage,detail:"PRIVATE"}, {status}), selected);
    let queries = 0;
    await assert.rejects(prepareLan({...options,resolve:()=>{queries++;return good;}}), err =>
      /更新成功/.test(err.message) && !/PRIVATE|校園 DNS/.test(err.message) && /公網/.test(err.message) === !!selected);
    assert.equal(stages.at(-1),expected);
    assert.deepEqual(actions,["plan","address"]);
    assert.equal(queries,0);
  }
});

const lost = code => {throw new TypeError("PRIVATE", {cause:{code}});};
test("只在私有網卡原連線未建立時重連一次，後續仍核對全部位址", async () => {
  for (const code of ["EAI_AGAIN","UND_ERR_CONNECT_TIMEOUT","ECONNREFUSED"]) {
    let attempts = 0, queries = 0;
    const {options,actions,stages} = fixture(() => ++attempts === 1 ? lost(code) : Response.json({ok:true}));
    await syncAddress({...options,name,previousIP,update:(a,v)=>options.broker.lan(a,name,v),
      resolve:()=>++queries===1 ? old : good});
    assert.equal(queries,2);
    assert.deepEqual(actions,["address","address"]);
    assert.deepEqual(stages.slice(0,3),["address","addressReconnect","address"]);
    assert.equal(stages.at(-1),"waiting");
  }
});

test("來不及確認是否已寫入、收到格式錯誤、公網及無法驗明網卡時均不重送", async () => {
  for (const [reply,selected,verified] of [
    [()=>lost("ECONNRESET"),ip,true],[()=>lost("UND_ERR_SOCKET"),ip,true],
    [()=>lost("ETIMEDOUT"),ip,true],[()=>new Response("{"),ip,true],
    [()=>lost("EAI_AGAIN"),"163.20.25.11",true],[()=>lost("EAI_AGAIN"),ip,false],
  ]) {
    const {options,actions} = fixture(reply,selected);
    await assert.rejects(prepareLan({...options,sameAdapter:verified ? ()=>true : undefined}), /更新/);
    assert.deepEqual(actions,["plan","address"]);
  }
});

test("短暫重連期間取消或換卡時停止，反覆連不上也不循環",async()=>{
  for (const mode of ["cancel","lost","again"]) {
    const {options,actions} = fixture(()=>lost("EAI_AGAIN"));
    const ctrl = new AbortController();
    let active = true;
    await assert.rejects(prepareLan({...options,signal:ctrl.signal,sameAdapter:()=>active,
      pause:async()=>{if(mode==="cancel") ctrl.abort(); if(mode==="lost") active=false;}}),
      mode==="cancel"?/取消/:mode==="lost"?/網卡/:/更新/);
    assert.equal(actions.length,mode==="again"?3:2);
  }
});

test("等滿 75 或 120 秒分辨另一個位址、混合、查無與逾時，手動再查不重寫",async()=>{
  for (const [answer,expected] of [[old,"dnsDifferent"],[[...old,...good],"dnsMixed"],[[],"dnsEmpty"],[null,"dnsSlow"]]) {
    let elapsed=0, saved, writes=0;
    const stages=[];
    const opts={ip,name,previousIP,sameAdapter:()=>true,progress:stage=>stages.push(stage),
      update:async()=>writes++,pause:async ms=>{elapsed+=ms;},clock:()=>elapsed,
      retry:{remember:domain=>{saved=domain;}},resolve:()=>answer || lostDNS()};
    function lostDNS() {throw Object.assign(Error("PRIVATE"),{code:"ETIMEDOUT"});}
    await assert.rejects(syncAddress(opts),/DNS/);
    assert.equal(elapsed,["dnsMixed","dnsDifferent"].includes(expected)?120000:75000);
    assert.equal(stages.at(-1),expected);
    assert.equal(saved,name);
    let reads=0;
    await syncAddress({...opts,retry:{resume:saved,remember:assert.fail},resolve:()=>++reads===1 ? old : good});
    assert.equal(writes,1);
    assert.equal(reads,2);
  }
});

test("單次查詢較慢時仍能在原 75 秒內通過，遲到的舊結果不覆蓋本次判斷",async()=>{
  let queries=0, writes=0, finishFirst;
  const countdown=[];
  await syncAddress({ip,name,previousIP,update:async()=>writes++,
    progress:(stage,left)=>{if(stage==="waiting")countdown.push(left);},
    resolve:async()=>{
      if(++queries===1) return new Promise(resolve=>{finishFirst=resolve;});
      finishFirst(old);
      await timers.setTimeout(2800);
      return good;
    }});
  assert.equal(queries,2);
  assert.equal(writes,1);
  assert.equal(countdown[0],75);
  assert.ok(countdown[1]<75);
});

test("重新查詢只限原私有位址，取消、不同網址、公網及再次失敗不沿用確認",async()=>{
  let writes=0;
  const ctrl=new AbortController();
  const opts={ip,name,previousIP,sameAdapter:()=>true,update:async()=>writes++,
    retry:{resume:name, remember:assert.fail},resolve:()=>old,pause:async()=>{}};
  await assert.rejects(syncAddress(opts),/DNS/);
  assert.equal(writes,0);
  await assert.rejects(syncAddress({...opts,signal:ctrl.signal,pause:async()=>ctrl.abort()}),/abort/i);
  assert.equal(writes,0);
  await assert.rejects(syncAddress({...opts,sameAdapter:()=>false}),/網卡/);
  assert.equal(writes,0);
  await syncAddress({...opts,name:"mp-"+"d".repeat(24)+".mypad.dns.army",resolve:()=>good});
  await syncAddress({...opts,ip:"163.20.25.11",resolve:()=>[{address:"163.20.25.11"}]});
  assert.equal(writes,2);
});

test("切換網卡後舊值延遲 90 秒才更新，只送一次，延長期間仍能取消",async()=>{
  for(const mode of ["success","cancel","stale","changed","empty","same","mixed"]) {
    let t=0, writes=0;
    const ctrl=new AbortController();
    const run=syncAddress({name,ip,previousIP:mode==="same"?ip:previousIP,fresh:true,signal:ctrl.signal,
      update:async()=>writes++,clock:()=>t,sameAdapter:()=>mode!=="changed"||t<75000,
      pause:async ms=>{t+=ms;if(mode==="cancel"&&t>75000)ctrl.abort();},
      resolve:()=>mode==="empty"?[]:mode==="mixed"?[...old,...good]:
        (mode==="success"&&t>=90000)?good:old});
    if(mode==="success"){await run;assert(t>=90000&&t<=120000);}
    else if(mode==="cancel"){await assert.rejects(run,/abort/i);assert(t>75000&&t<120000);}
    else if(mode==="changed"){await assert.rejects(run,/網卡/);assert.equal(t,75000);}
    else{await assert.rejects(run,/DNS/);assert.equal(t,["stale","mixed"].includes(mode)?120000:75000);}
    assert.equal(writes,1);
  }
});
test("私有位址更新獨立連線，只送往固定服務，拒絕其他目的地與公網位址",async()=>{
  const args={body:new URLSearchParams({action:"address",value:ip}),headers:{}};
  const url="https://mypad-login-lab.pages.dev/v2/lan";
  assert.throws(()=>freshAddressRequest("https://example.invalid/",args,assert.fail));
  await assert.rejects(freshAddressRequest(url,args,(_,options)=>{
    assert.equal(options.agent,false);
    assert.equal(options.localAddress,undefined);
    return {on(event,fn){this.fail=fn;},end(){this.fail({code:"ECONNREFUSED"});}};
  }),e=>e.stage==="addressConnect");
  args.body.set("value","163.20.25.11");
  assert.throws(()=>freshAddressRequest(url,args,assert.fail));
});
