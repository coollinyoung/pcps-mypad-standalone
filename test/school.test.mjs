import test from "node:test";
import assert from "node:assert/strict";
import { School, lanBroker } from "../src/server/school.mjs";
import { privateIP, trialName } from "../src/server/lan-https.mjs";
import { canonicalURL } from "../src/web/share-data.js";
const name = "mp-"+"a".repeat(24)+".mypad.dns.army";
const origin = "https://"+name+":43120";
const ip = "10.195.227.5";
const ticket = "a".repeat(43);
function fixture() {
  const a = new School();
  a.current = () => ({origin,name,ticket,ip});
  return a;
}
function request(remoteAddress="10.157.190.3") {
  return { headers:{host:new URL(origin).host}, socket:{remoteAddress, localAddress:ip, servername:name},
    method:"GET", path:"/", query:{join:ticket}, originalUrl:"/?board="+"b".repeat(64)+"&join="+ticket };
}
test("NET-01 專區格式、實體內網範圍與獨立主機金鑰", async () => {
  assert.ok(trialName(name) && privateIP(ip));
  for (const s of ["127.0.0.1","172.32.1.1","192.168.1.256","169.254.1.1","10.0.0.1:90"]) assert.ok(!privateIP(s));
  assert.ok(!trialName(name+".example"));
  const keys = new Set();
  for (let i=0;i<2;i++) {
    const store = new Map();
    for(let j=0;j<2;j++) {
      const b = lanBroker({read:k=>store.get(k),write:(k,v)=>store.set(k,v)},async (url,o)=>{
        assert.equal(new URL(url).pathname,"/v2/lan");
        assert.equal(o.redirect,"error");
        keys.add(o.headers["X-MyPad-Host"]);
        return {ok:true,json:async()=>({name})};
      });
      await b.lan("plan");
    }
  }
  assert.equal(keys.size,2);
});
test("NET-03 看板 QR 保留邀請與目標板，清除登入設定及個人資料", () => {
  const raw=fixture().invite("/?board="+"b".repeat(64)+"&code=private#user");
  const u=new URL(canonicalURL(raw));
  assert.equal(u.searchParams.get("join"),ticket);
  assert.equal(u.searchParams.get("board"),"b".repeat(64));
  assert.equal(u.hash,"");
  assert.ok(!u.searchParams.has("code"));
  assert.ok(!canonicalURL(raw.replace(name,"example.org")).includes(ticket));
});
test("NET-04 同網段和跨內網掃碼，清除邀請後使用安全 Cookie", () => {
  for (const ip of ["10.195.227.35","10.157.190.3","::ffff:172.16.1.30","192.168.1.20"]) {
    const school=fixture(), req=request(ip);
    let cookie;
    assert.ok(school.route(req,{append:(k,v)=>{cookie=v;},redirect:(code,to)=>{
      assert.equal(code,303);
      assert.equal(to,"/?board="+"b".repeat(64));
    }}));
    assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
    req.query={};req.headers.cookie=cookie.split(";")[0];
    assert.ok(school.route(req,{}));
    school.current=()=>({ip:req.socket.localAddress,name,origin,ticket:"new"});
    assert.throws(()=>school.route(req,{}));
  }
});
test("NET-04 拒絕非內網、錯誤邀請、不同網卡或主機，保留舊網址", () => {
  const s=fixture();
  for (const change of [r=>r.socket.remoteAddress="203.0.113.1",r=>r.query.join="x",r=>r.socket.localAddress="10.1.1.4",r=>r.headers.host="localhost",r=>r.socket.servername="localhost"]) {
    const r=request();change(r);assert.throws(()=>s.route(r,{}));
  }
  const r=request();r.headers.host=ip;r.socket.servername=false;
  assert.equal(s.route(r,{}),false);
});
test("NET-05 停用或校內網卡改變後不能沿用舊設定",async () => {
  const secret={read:()=>({ip,mac:"m",terms:"1.8"}),write(){}};
  let contacted=false;
  const s=new School(secret,{physical:async()=>"different",lanBroker:()=>{contacted=true;}});
  await s.start(43120,()=>ip);
  assert.equal(s.busy,false);
  assert.ok(!contacted && !s.origin && s.notice);
  s.stop();assert.ok(!s.status().enabled);
});

test("NET-05 過期的網頁請求提供重掃指引，API 維持拒絕",async t=>{
  const {startServer}=await import("../src/server/server.mjs");
  const {mkdtempSync,rmSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {join,resolve}=await import("node:path");
  const directory=mkdtempSync(join(tmpdir(),"mp-https-"));
  const server=await startServer({host:"127.0.0.1",port:0,directory,dist:resolve("dist"),school:new School()});
  t.after(async()=>{await server.close();if(resolve(directory).startsWith(resolve(tmpdir(),"mp-https-")))rmSync(directory,{recursive:true,force:true});});
  const {get}=await import("node:http");
  for(const path of ["/","/api/rpc"]){
    const reply=await new Promise((ok,no)=>get(server.localUrl+path.slice(1),
      {headers:{Host:new URL(origin).host,Accept:"text/html"}},res=>{
        let body="";res.on("data",c=>body+=c);res.on("end",()=>ok({body,status:res.statusCode}));
      }).on("error",no));
    assert.equal(reply.status,403);
    if(path==="/")assert.match(reply.body,/請重新掃描班級 QR 碼/);
    else assert.equal(JSON.parse(reply.body).error.code,"HOST");
  }
});
