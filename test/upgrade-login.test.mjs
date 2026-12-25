import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Window } from "happy-dom";
import { classroomNetworks, School } from "../src/server/school.mjs";

const networkUrl = "https://10.0.0.5:43120/";
const origin = "https://mp-" + "b".repeat(24) + ".mypad.dns.army:43120";
const nic = {name:"虛擬IP",url:networkUrl};
test("NET-01 依實體介面與可用位址篩選，排除文件保留位址、虛擬介面及重複 IP", () => {
  const rows = [nic, {name:"真實IP",url:"https://203.0.113.7:43120/"},
    {name:"VPN",url:"https://192.168.5.1:43120/"}];
  const physical = new Set(["虛擬IP","真實IP"]);
  assert.deepEqual(classroomNetworks(rows,physical),[nic]);
  assert.deepEqual(classroomNetworks([...rows,{...nic,name:"VPN"}],physical),[]);
  assert.deepEqual(classroomNetworks(rows,new Set()),[]);
});

test("NET-03 啟用等待驗證完成，變更地址時不得沿用原同意", async () => {
  let ip = "10.0.0.5", count=0;
  const school=new School({read:()=>null,write:()=>count++},{physical:async () =>"mac"});
  school.start(43120,()=>ip);
  let release;
  school.refresh=()=>new Promise(resolve=>{release=resolve});
  let done=false;
  const task=school.enable().then(()=>done=true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(done,false);
  release();
  await task;
  assert.equal(count,1);
  const next=school.enable();
  ip="10.0.0.7";
  await assert.rejects(next);
  assert.equal(count,1);
});

test("NET-03 已有帳號的升級首頁能直接設定專屬網址，取消、失敗或重複點擊不多開瀏覽器", async t => {
  const win=new Window();
  t.after(()=>win.happyDOM.abort());
  const source=name=>readFileSync(new URL("../src/desktop/"+name,import.meta.url),"utf8");
  win.document.write(source("panel.html"));
  const el=id=>win.document.getElementById(id);
  let action="cancel", launches=0, prompts=0;
  const state={version:"test",owner:{name:"Demo"},ready:true,boards:3,networks:[nic],
    lanUrls:[networkUrl],networkUrl,school:{enabled:false},migrationCandidates:[],migrationPending:[]};
  win.desktop={
    state:async()=>structuredClone(state),updateState:async()=>({phase:"idle",sequence:0,message:""}),
    onBackupProgress(){},onUpdateProgress(){},
    school:async (op,url)=>{
      prompts++;
      assert.equal(op,"enable");assert.equal(url,networkUrl);
      if(action==="cancel")return {canceled:true};
      if(action==="fail"){state.school={enabled:true,reselect:true,notice:"DNS 驗證失敗"};return {verified:false};}
      state.school={enabled:true,origin,expiry:Date.now()+60000,qr:""};
      return {verified:true};
    },
    setupNtpc:async()=>{assert.equal(state.school.origin,origin);launches++;}
  };
  runInNewContext(source("panel.js"),{window:win,document:win.document,clearTimeout,setTimeout:()=>0});
  await new Promise(resolve=>setImmediate(resolve));
  const button=el("openBoard");
  assert.equal(button.disabled,false);
  assert.ok(button.parentElement.contains(el("network")));
  assert.match(button.textContent,/啟用專屬網址/);
  await button.onclick();
  assert.match(el("schoolStatus").textContent,/取消/);
  action="fail";
  await button.onclick();
  assert.equal(launches,0);
  assert.match(el("schoolStatus").textContent,/DNS/);
  assert.equal(button.disabled,false);
  action="ok";
  await Promise.all([button.onclick(),button.onclick()]);
  assert.equal(launches,1);
  assert.equal(prompts,3);
  assert.match(button.textContent,/開啟我的看板/);
  await button.onclick();
  assert.equal(launches,2);
  assert.equal(prompts,3);
  state.school={};state.networkUrl=null;state.lanUrls=[];
  await el("refreshNetwork").onclick();
  assert.equal(button.disabled,true);
  assert.equal(el("refreshNetwork").disabled,false);
  assert.match(el("schoolStatus").textContent,/公網或私有 IPv4/);
});
