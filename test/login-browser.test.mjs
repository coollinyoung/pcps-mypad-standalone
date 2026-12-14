/** 純隔離測試：官方簽章使用明確替身；HTTP、Cookie、交接、SQLite 均走實作。 */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { Window } from "happy-dom";
import { startServer } from "../src/server/server.mjs";
import { loginBrowserCookie } from "../src/server/login-browser.mjs";
import { randomId, hash, Store } from "../src/server/database.mjs";
import { OPENID_NS, NTPC_ENDPOINT } from "../src/server/ntpc-openid.mjs";
import { setupLogin } from "../src/web/login-client.js";
import { temporary, vault, png, operation } from "./helpers.mjs";

async function fixture(t) {
  const s = await startServer({ directory: temporary(), dist: path.resolve("dist"), port: 0, host: "127.0.0.1", vault, authOptions: { verifyNtpc: async () => true } });
  const close = s.close.bind(s); let closed = false;
  s.close = async () => { if (!closed) { closed = true; await close(); } };
  t.after(() => s.close());
  return s;
}
function browser(s) {
  const cookies = new Map();
  const header = () => [...cookies].map(([k,v]) => k + "=" + v).join("; ");
  const absorb = (response) => {
    for (const value of response.headers.getSetCookie()) {
      const [k, v] = value.split(";")[0].split("=");
      if (value.includes("Max-Age=0")) cookies.delete(k); else cookies.set(k, v);
    }
  };
  const rpc = async (name, args = [], { boardId = "", cookie = header(), origin } = {}) => {
    const response = await fetch(s.localUrl + "api/rpc", { method: "POST", headers: { "Content-Type": "application/json", "X-MyPad-Request": "1", Cookie: cookie, ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify({name,args,boardId}) });
    absorb(response);
    return { response, ...(await response.json()) };
  };
  const value = async (...args) => { const r = await rpc(...args); if (!r.ok) throw r.error; return r.value; };
  return { cookies, header, absorb, rpc, value };
}
const setupCode = (s) => new URLSearchParams(new URL(s.auth.prepareNtpcOwner(s.localUrl.slice(0,-1))).hash.slice(1)).get("ntpcSetup");
async function begin(s, b, setup = setupCode(s)) {
  await b.value("getPublicInfo");
  return b.value("beginNtpcBrowserLogin", ["home", setup]);
}
async function callback(started, role = "教師") {
  const returnTo = new URL(started.url).searchParams.get("openid.return_to");
  const p = { "openid.ns": OPENID_NS, "openid.mode": "id_res", "openid.op_endpoint": NTPC_ENDPOINT,
    "openid.return_to": returnTo, "openid.claimed_id": "https://openid.ntpc.edu.tw/synthetic-cookie-" + role,
    "openid.identity": "https://openid.ntpc.edu.tw/synthetic-cookie-" + role, "openid.response_nonce": new Date().toISOString() + randomId(),
    "openid.assoc_handle": "synthetic", "openid.sig": "fake-not-official", "openid.ns.sreg": "http://openid.net/extensions/sreg/1.1",
    "openid.sreg.fullname": "Cookie 合成" + role, "openid.sreg.email": "synthetic@example.test",
    "openid.sreg.timezone": JSON.stringify([{ role, name: "測試學校" }]) };
  p["openid.signed"] = Object.keys(p).filter(k => !["openid.ns","openid.mode","openid.sig"].includes(k)).map(k => k.slice(7)).join(",");
  // 刻意不傳 Cookie：跨站官方 POST 必須只靠 state 與官方簽章驗證。
  const response = await fetch(returnTo, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: "https://openid.ntpc.edu.tw" }, body: new URLSearchParams(p), redirect: "manual" });
  await response.text();
  const url = response.headers.get("location");
  return { response, url, code: url ? new URLSearchParams(new URL(url).hash.slice(1)).get("login") : null };
}

test("browser cookie is HttpOnly, host-only, port separated, supports TLS and rejects duplicate/invalid values", () => {
  const a = loginBrowserCookie(43120), b = loginBrowserCookie(43111), proof = randomId(), attempt = randomId();
  const h = a.header(proof), pinned = a.header(proof, attempt);
  assert.match(h, /; Path=\/; HttpOnly; SameSite=Lax; Max-Age=1200$/);
  assert.ok(!h.includes("Domain="));
  assert.match(loginBrowserCookie(43120,true).header(proof), /; Secure$/);
  assert.equal(a.read(h), proof);
  assert.equal(b.read(h), null);
  assert.equal(a.read(h + "; " + h), null);
  assert.equal(a.read("mypad_ntpc_browser_43120=wrong"), null);
  assert.equal(a.read(pinned, attempt), proof);
  assert.equal(a.read(pinned, randomId()), null);
  assert.match(a.header(proof, attempt, true), /Max-Age=0/);
});

test("blocked cookies fail before consuming native setup; cross-origin begin cannot create a request", async (t) => {
  const s = await fixture(t), b = browser(s), setup = setupCode(s);
  const info = await b.rpc("getPublicInfo");
  assert.equal(info.value.ntpcBrowserLogin, true);
  assert.ok(!JSON.stringify(info.value).includes([...b.cookies.values()][0]));
  const denied = await b.rpc("beginNtpcBrowserLogin", ["home", setup], {cookie:""});
  assert.match(denied.error.message, /NTPC-B01/);
  assert.equal(s.auth.ready(), false);
  assert.equal((await b.rpc("beginNtpcBrowserLogin", ["home", setup], {origin:"https://evil.example"})).error.code, "ORIGIN");
  assert.ok((await b.value("beginNtpcBrowserLogin", ["home", setup])).url);
});

test("correct browser completes signed callback, persists course/attachment and resumes after service restart", async (t) => {
  const s = await fixture(t), b = browser(s), started = await begin(s,b), returned = await callback(started);
  assert.equal(returned.response.status, 303);
  assert.equal(s.auth.ready(), false);
  // 模擬返回頁面再次載入 public info，不能改掉這次專用的 Cookie。
  await b.value("getPublicInfo");
  const cookieBefore = b.header();
  const login = await b.value("finishNtpcBrowserLogin", [returned.code]);
  assert.equal(s.auth.ready(), true);
  assert.equal([...b.cookies.keys()].filter(k => k.startsWith("mypad_ntpc_browser_" + s.port + "_")).length, 0);
  const attachment = await b.value("uploadAttachment", [login.token, { id: operation(), name:"教材.png", mime:"image/png", base64:png.toString("base64") }]);
  await b.value("submitPost", [login.token, {operationId:operation(),sectionId:"share",title:"Cookie 登入保存測試",body:"課程保留",attachmentIds:[attachment.id]}]);
  const board = await b.value("getBoard", [login.token]);
  assert.equal(board.role, "teacher");
  assert.equal(board.posts[0].title, "Cookie 登入保存測試");
  assert.equal((await b.value("resumeLogin")).identity.sub, login.identity.sub);
  const report = s.auth.diagnostics.report("test",true);
  for (const secret of [returned.code, login.token, ...cookieBefore.split("; ").map(x=>x.split("=")[1])]) assert.ok(!report.includes(secret));
  assert.ok(JSON.parse(report).events.some(e=>e.stage==="handoff-accepted"&&e.browserCookieMode&&e.proofMatch));
  const backup = temporary(); s.store.backup(backup);
  const restored = new Store(backup); t.after(()=>restored.close());
  assert.equal(restored.record("login-diagnostics","recent"), null);
  const directory = s.store.directory;
  await s.close();
  const again = await startServer({directory,dist:path.resolve("dist"),port:0,host:"127.0.0.1",vault});
  t.after(()=>again.close());
  const refreshed = browser(again); refreshed.cookies.set("mypad_session",login.token);
  assert.equal((await refreshed.value("resumeLogin")).identity.sub,login.identity.sub);
  const after = await refreshed.value("getBoard",[login.token]);
  delete after.serverNow; delete board.serverNow;
  assert.deepEqual(after,board);
  const asset = again.store.board("").data.assets.find(a=>a.id===attachment.id);
  assert.deepEqual(again.store.readFile(asset.fileId),png);
});

test("wrong, missing and duplicate cookies cannot finish; body spoofing and legacy downgrade fail; valid code works once", async (t) => {
  const s=await fixture(t), b=browser(s), started=await begin(s,b), returned=await callback(started);
  const id=s.auth.browserCookieId(returned.code), binding=loginBrowserCookie(s.port);
  const pinned=[...b.cookies.keys()].find(k=>k.endsWith("_"+id)), proof=b.cookies.get(pinned);
  assert.match((await b.rpc("finishNtpcBrowserLogin",[returned.code,proof],{cookie:""})).error.message,/NTPC-B01/);
  assert.match((await b.rpc("finishNtpcBrowserLogin",[returned.code],{cookie:binding.header(randomId(),id)})).error.message,/NTPC-H03/);
  assert.match((await b.rpc("finishNtpcBrowserLogin",[returned.code],{cookie:b.header()+"; "+pinned+"="+proof})).error.message,/NTPC-B01/);
  assert.match((await b.rpc("finishLogin",[returned.code,proof,"browser-cookie-v1"])).error.message,/NTPC-H03/);
  assert.match((await b.rpc("finishNtpcBrowserLogin",[returned.code],{boardId:"wrong-board"})).error.message,/NTPC-H02/);
  assert.equal(s.auth.ready(),false);
  assert.ok((await b.value("finishNtpcBrowserLogin",[returned.code])).token);
  assert.match((await b.rpc("finishNtpcBrowserLogin",[returned.code])).error.message,/NTPC-H01/);
});

test("two first pages and different login attempts cannot overwrite pinned cookies", async (t) => {
  const s=await fixture(t), b=browser(s);
  // 同時打開的兩頁都尚未有基礎 Cookie，第二個回應可能較晚覆寫基礎 Cookie。
  const first=await b.rpc("getPublicInfo",[],{cookie:""});
  const firstProof=b.header();
  const started=await b.value("beginNtpcBrowserLogin",["home",setupCode(s)]);
  await b.rpc("getPublicInfo",[],{cookie:""});
  assert.notEqual(b.header(),firstProof);
  await b.value("beginNtpcBrowserLogin",["home",setupCode(s)]);
  const returned=await callback(started);
  assert.ok((await b.value("finishNtpcBrowserLogin",[returned.code])).token);
  assert.equal(first.ok,true);
});

test("cookie path still rejects student owner setup and invalid official signature", async (t) => {
  const s=await fixture(t), b=browser(s);
  assert.equal((await callback(await begin(s,b),"學生")).response.status,400);
  s.auth.verifyNtpc = async()=>{ throw Error("synthetic invalid signature"); };
  assert.equal((await callback(await begin(s,b))).response.status,400);
  assert.equal(s.auth.ready(),false);
});

test("new login controller does not hash/store proof and can finish with lost storage; redirect stays locked", async (t) => {
  const s=await fixture(t), b=browser(s), ownerURL=s.auth.prepareNtpcOwner(s.localUrl.slice(0,-1));
  await b.value("getPublicInfo");
  function controller(url) {
    const win=new Window({url}); t.after(()=>win.happyDOM.abort());
    win.document.body.innerHTML='<div id="loginLoading"></div><div id="loginPanel"></div><button id="ntpcLoginButton"></button><button id="finishButton"></button><input id="handoffCode"><details id="loginFallback"></details>';
    const previous=globalThis.window; globalThis.window=win;
    const state={errors:[],requests:0};
    try {
      state.ui=setupLogin({document:win.document,pending:{get:()=>null,set(){throw Error("storage denied");},clear(){}},
        id:()=>assert.fail("must not create JS proof"),digest:()=>assert.fail("must not hash JS proof"),home:()=>true,hasSession:()=>!!state.result,
        api:async(name,...args)=>{state.requests++;return b.value(name,args);},launch:()=>({navigate:url=>{state.url=url;},cancel(){}}),
        accept:r=>{state.result=r;},afterLogin:async()=>{},tell(){},handle:e=>state.errors.push(e.message)});
    } finally {globalThis.window=previous;}
    state.ui.configure({ntpc:true},true);state.ui.showLogin();state.win=win;return state;
  }
  const initial=controller(ownerURL); await initial.ui.begin(); await initial.ui.begin();
  assert.deepEqual(initial.errors,[]);assert.equal(initial.requests,1);assert.equal(initial.win.document.getElementById("ntpcLoginButton").disabled,true);
  // 從帳號頁按「上一頁」時，Safari 可從快取還原原本鎖住的按鈕。
  const back = new initial.win.Event("pageshow");
  Object.defineProperty(back,"persisted",{value:true});
  initial.win.dispatchEvent(back);
  assert.equal(initial.win.document.getElementById("ntpcLoginButton").disabled,false);
  await initial.ui.begin();
  assert.equal(initial.requests,2);
  const returned=await callback({url:initial.url}), final=controller(returned.url);await final.ui.finish(returned.code);
  assert.deepEqual(final.errors,[]);assert.ok(final.result.token);assert.equal(final.win.document.getElementById("loginPanel").hidden,true);
});
