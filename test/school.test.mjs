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
test("NET-04 拒絕非內網、錯誤邀請、不同網卡、主機或直接 IP", () => {
  const s=fixture();
  for (const change of [r=>r.socket.remoteAddress="203.0.113.1",r=>r.query.join="x",r=>r.socket.localAddress="10.1.1.4",r=>r.headers.host="localhost",r=>r.socket.servername="localhost"]) {
    const r=request();change(r);assert.throws(()=>s.route(r,{}));
  }
  const r=request();r.headers.host=ip;r.socket.servername=false;
  assert.throws(()=>s.route(r,{}));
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

test("NET-02 未驗證不得分享、錯誤 SNI 與私有憑證都不可用", async () => {
 const s=new School();
 assert.throws(()=>s.invite("/"));
 const tls=s.tls({key:"never",cert:"never"});
 assert.ok(!tls.key && !tls.cert);
 for(const host of ["example.org",ip,name]) tls.SNICallback(host,err=>assert.ok(err));
 const {publicRoots}=await import("../src/server/lan-https.mjs");
 assert.throws(()=>publicRoots({issuer:"CN=Let's Encrypt"}));
 assert.ok(publicRoots({issuer:"O=Let's Encrypt"}).length>=2);
});
test("NET-02 失效、網路變更或缺少 SNI 均不提供任何教室入口", () => {
 const s=new School();
 s.active={origin,expiry:Date.now()-1,ip,name,mac:"old",ticket};
 assert.equal(s.status().origin,undefined);
 for (const hostname of [name, false, "localhost"]) {
   const req=request(); req.socket.servername=hostname;
   assert.throws(()=>s.route(req,{}));
 }
});

test("NET-02 實際 TLS 握手僅接受專屬 SNI，舊 IP、私有根和過期連線失敗",async t=>{
  const {default:forge}=await import("node-forge");
  const {once}=await import("node:events");
  const {createServer,connect,createSecureContext}=await import("node:tls");
  const {verifyMaterial,prepareLan}=await import("../src/server/lan-https.mjs");
  const keys=forge.pki.rsa.generateKeyPair(2048), cert=forge.pki.createCertificate();
  cert.publicKey=keys.publicKey;
  cert.serialNumber="01";
  cert.validity.notBefore=new Date(Date.now()-60000);
  cert.validity.notAfter=new Date(Date.now()+86400000);
  const attrs=[{name:"organizationName",value:"Let's Encrypt"},{name:"commonName",value:name}];
  cert.setSubject(attrs);cert.setIssuer(attrs);
  cert.setExtensions([{name:"basicConstraints",cA:false},{name:"subjectAltName",altNames:[{type:2,value:name}]}]);
  cert.sign(keys.privateKey,forge.md.sha256.create());
  const material={cert:forge.pki.certificateToPem(cert),key:forge.pki.privateKeyToPem(keys.privateKey)};
  await assert.rejects(verifyMaterial(name,material));
  const operations=[];
  const result=await prepareLan({ip,secret:{read:k=>k==="lan-"+name+".bin"?material:null},
    ca:material.cert,resolve:async()=>[{address:ip}],broker:{lan:async k=>{operations.push(k);return {name};}}});
  assert.deepEqual(operations,["plan"]);
  const school=new School();
  school.candidate={...result.info,context:createSecureContext(material)};
  const srv=createServer(school.tls(material),socket=>socket.end());
  srv.listen(0,"127.0.0.1");await once(srv,"listening");t.after(()=>srv.close());
  const dial=async servername=>{
    const socket=connect({host:"127.0.0.1",port:srv.address().port,servername,ca:material.cert});
    try{await once(socket,"secureConnect");assert.ok(socket.authorized);}finally{socket.destroy();}
  };
  await dial(name);
  await assert.rejects(dial(undefined));await assert.rejects(dial("example.org"));
  school.candidate.expiry=Date.now()-1;
  await assert.rejects(dial(name));
});
