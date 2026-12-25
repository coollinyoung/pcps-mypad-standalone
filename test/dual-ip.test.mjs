import {classroomNetworks,School,boundAddressRequest} from "../src/server/school.mjs";
import {prepareLan} from "../src/server/lan-https.mjs";
import {EventEmitter} from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
const pub="163.20.25.11",lan="10.20.0.11",name="mp-"+"a".repeat(24)+".mypad.dns.army";
test("NET-01 真實 IP 與虛擬 IP 共存，排除重複、非實體與特殊位址",()=>{
 const row=(name,ip)=>({name,url:"https://"+ip+":43110/"});
 const real=row("真實IP",pub),internal=row("虛擬IP",lan),names=new Set([real.name,internal.name]);
 const rows=[real,internal,row("VPN","10.20.1.1"),...["100.64.1.1","169.254.1.1","127.0.0.1","192.0.2.1","224.0.0.1","198.51.100.1","203.0.113.5"].map(ip=>row("真實IP",ip))];
 assert.deepEqual(classroomNetworks(rows,names),[internal,real]);
 assert.deepEqual(classroomNetworks([...rows,real],names),[internal]);
});
test("NET-04 公網主機要求當次邀請且拒絕未授權的教材路徑",()=>{
 const a={ip:pub,name,origin:"https://"+name+":43110",ticket:"test"};
 const s=new School({});s.current=()=>a;
 for(const remoteAddress of [lan,"163.20.25.12"]){
  const req={method:"GET",path:"/",originalUrl:"/?join=test",query:{},socket:{localAddress:pub,remoteAddress,servername:name},headers:{host:name+":43110"}};
  assert.throws(()=>s.route(req,{}));assert.throws(()=>s.route({...req,path:"/handouts/test"},{}));
  let cookie;req.query.join="test";
  assert.ok(s.route(req,{append:(k,v)=>cookie=v.split(";")[0],redirect:code=>assert.equal(code,303)}));
  req.headers.cookie=cookie;req.query={};assert.ok(s.route(req,{}));
  a.ticket="changed";assert.throws(()=>s.route(req,{}));a.ticket="test";
 }
});
test("NET-01 A 紀錄的 HTTPS 請求綁定公網卡，拒絕轉址與來源不符",async()=>{
 const url="https://mypad-login-lab.pages.dev/v2/lan",options={body:new URLSearchParams({action:"address",value:pub})};
 const result=await boundAddressRequest(url,options,pub,(href,args,done)=>{
  assert.equal(args.localAddress,pub);assert.equal(args.family,4);assert.equal(args.agent,false);
  const request=new EventEmitter();request.end=()=>{
   const res=Object.assign(new EventEmitter(),{statusCode:302,setEncoding(){}});
   done(res);res.emit("end");
  };return request;
 });
 assert.equal(result.ok,false);
 assert.throws(()=>boundAddressRequest(url,options,"163.20.25.12"));
 assert.throws(()=>boundAddressRequest("https://invalid.example/",options,pub));
});
test("NET-03 既有 DNS 完全相符也須核對公網來源，失敗不得簽發",async()=>{
 const calls=[];
 await assert.rejects(prepareLan({ip:pub,broker:{lan:async(action)=>{calls.push(action);if(action==="plan")return {name};throw Error()}},secret:{read:()=>null},resolve:async()=>[{address:pub}]}),/核對公網/);
 assert.deepEqual(calls,["plan","address"]);
});
