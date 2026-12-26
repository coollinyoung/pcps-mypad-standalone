/** 僅合成新北身分；官方簽章明確以測試替身驗證，不宣稱真人登入。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";
import { Window } from "happy-dom";
import { createPendingLoginStore } from "../src/web/login-storage.js";
import { setupLogin } from "../src/web/login-client.js";
import { Store, randomId, hash } from "../src/server/database.mjs";
import { LoginDiagnostics } from "../src/server/login-diagnostics.mjs";
import { BoardService } from "../src/server/boards.mjs";
import { Authentication } from "../src/server/auth.mjs";
import { temporary, vault, post } from "./helpers.mjs";
import { OPENID_NS, NTPC_ENDPOINT } from "../src/server/ntpc-openid.mjs";

const origin = "http://192.168.1.110:43120";
const digest = (value) =>
  createHash("sha256").update(value).digest("base64url");
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}
function browser(sharedLocal, session = memoryStorage()) {
  return { localStorage: sharedLocal, sessionStorage: session };
}
function fixture(t) {
  const directory = temporary(),
    store = new Store(directory),
    boards = new BoardService(store);
  const auth = new Authentication(store, boards, vault, {
    verifyNtpc: async () => true,
  });
  t.after(() => store.close());
  return { store, boards, auth };
}
function controller(t, f, url, storage) {
  const win = new Window({ url });
  win.document.body.innerHTML =
    '<div id="loginLoading"></div><div id="loginPanel"></div><button id="ntpcLoginButton"></button><button id="finishButton"></button><input id="handoffCode"><details id="loginFallback"></details>';
  const previous = globalThis.window;
  globalThis.window = win;
  const state = { errors: [], navigated: null, result: null };
  try {
    state.ui = setupLogin({
      document: win.document,
      pending: storage,
      id: randomId,
      digest,
      home: () => true,
      hasSession: () => !!state.result,
      api: async (name, ...args) =>
        name === "beginNtpcLogin"
          ? f.auth.beginNtpc(
              "",
              args[0],
              origin,
              args[1],
              null,
              "login",
              args[2],
            )
          : f.auth.finish("", ...args),
      launch: () => ({
        navigate: (url) => {
          state.navigated = url;
        },
        cancel() {},
      }),
      accept: (value) => {
        state.result = value;
      },
      afterLogin: async () => {},
      tell() {},
      handle: (error) => state.errors.push(error.message),
    });
  } finally {
    globalThis.window = previous;
  }
  t.after(() => win.happyDOM.abort());
  state.ui.showLogin();
  state.win = win;
  return state;
}
async function callback(f, url) {
  const returnTo = new URL(url).searchParams.get("openid.return_to");
  const params = {
    state: new URL(returnTo).searchParams.get("state"),
    "openid.ns": OPENID_NS,
    "openid.mode": "id_res",
    "openid.op_endpoint": NTPC_ENDPOINT,
    "openid.claimed_id": "https://openid.ntpc.edu.tw/synthetic-home-teacher",
    "openid.identity": "https://openid.ntpc.edu.tw/synthetic-home-teacher",
    "openid.return_to": returnTo,
    "openid.response_nonce": new Date().toISOString() + randomId(),
    "openid.assoc_handle": "synthetic",
    "openid.sig": "fake-not-official",
    "openid.ns.sreg": "http://openid.net/extensions/sreg/1.1",
    "openid.sreg.fullname": "合成家中教師",
    "openid.sreg.email": "home@example.test",
    "openid.sreg.country": "測試學校",
    "openid.sreg.language": "040501",
    "openid.sreg.timezone": JSON.stringify([
      { id: "test", name: "測試學校", role: "教師" },
    ]),
  };
  params["openid.signed"] = Object.keys(params)
    .filter(
      (k) =>
        k.startsWith("openid.") &&
        !["openid.ns", "openid.mode", "openid.sig"].includes(k),
    )
    .map((k) => k.slice(7))
    .join(",");
  return f.auth.ntpcCallback(params, origin);
}

test("two desktop setup tabs at a home LAN address cannot overwrite the first login; reload keeps owner and course", async (t) => {
  const f = fixture(t),
    sharedLocal = memoryStorage(),
    tabA = browser(sharedLocal),
    tabB = browser(sharedLocal);
  const pendingA = createPendingLoginStore(tabA),
    pendingB = createPendingLoginStore(tabB);
  const a = controller(t, f, f.auth.prepareNtpcOwner(origin), pendingA);
  await a.ui.begin();
  assert.ok(a.navigated);
  const firstVerifier = pendingA.get().verifier;
  const b = controller(t, f, f.auth.prepareNtpcOwner(origin), pendingB);
  await b.ui.begin();
  assert.ok(b.navigated);
  // 模擬原分頁離開 MyPad、官方驗證完成後返回；只保留瀏覽器儲存區。
  const reply = await callback(f, a.navigated);
  const returnedA = controller(t, f, reply.url, createPendingLoginStore(tabA));
  const code = new URL(reply.url).hash.slice(1).split("=")[1];
  await returnedA.ui.finish(code);
  assert.deepEqual(returnedA.errors, []);
  assert.ok(returnedA.result?.token);
  assert.equal(f.store.setting("owner").sub, returnedA.result.identity.sub);
  assert.equal(pendingA.get(), null);
  assert.notEqual(pendingB.get().verifier, firstVerifier);
  // 成功後另一分頁的舊建立要求不得重設擁有者。
  const owner = f.store.setting("owner");
  const identity = f.auth.session(returnedA.result.token).identity;
  const call = (name, args = []) =>
    f.boards.call("", name, args, identity, origin);
  post(call, identity, { title: "家中登入保存測試" });
  assert.equal(call("getBoard").role, "teacher");
  assert.equal(call("getBoard").posts[0].title, "家中登入保存測試");
  assert.deepEqual(f.store.setting("owner"), owner);
  assert.throws(() => f.auth.finish("", code, firstVerifier));
});

test("pending login survives same-tab reload, isolates course and tab, ignores stale shared local data", () => {
  const shared = memoryStorage(),
    a = browser(shared),
    b = browser(shared);
  shared.setItem(
    "mypad:pending-login",
    JSON.stringify({ verifier: "old-shared" }),
  );
  assert.equal(createPendingLoginStore(a).get(), null);
  const home = createPendingLoginStore(a),
    course = createPendingLoginStore(a, "course");
  home.set({ verifier: "first", at: Date.now() });
  course.set({ verifier: "course", at: Date.now() });
  createPendingLoginStore(b).set({ verifier: "other-tab", at: Date.now() });
  assert.equal(createPendingLoginStore(a).get().verifier, "first");
  assert.equal(course.get().verifier, "course");
  home.clear();
  assert.equal(course.get().verifier, "course");
  assert.equal(createPendingLoginStore(b).get().verifier, "other-tab");
});

test("blocked or silently discarded browser storage stops before leaving MyPad and preserves desktop capability", async (t) => {
  for (const silentlyDiscard of [false, true]) {
    const f = fixture(t),
      url = f.auth.prepareNtpcOwner(origin);
    const denied = {
      getItem: () => null,
      setItem() {
        if (!silentlyDiscard) throw Error("blocked");
      },
      removeItem() {},
    };
    const attempt = controller(
      t,
      f,
      url,
      createPendingLoginStore(browser(memoryStorage(), denied)),
    );
    await attempt.ui.begin();
    assert.equal(attempt.navigated, null);
    assert.match(attempt.errors[0], /無法保存登入資料/);
    assert.match(attempt.errors[0], /回到桌面 MyPad/);
    // 尚未發起官方授權，不得提前消耗初始教師能力碼。
    const retry = controller(
      t,
      f,
      url,
      createPendingLoginStore(browser(memoryStorage())),
    );
    await retry.ui.begin();
    assert.ok(retry.navigated);
  }
});

test("missing or expired first-setup verifier gives desktop retry instructions without creating owner", async (t) => {
  for (const mode of ["missing", "expired"]) {
    const f = fixture(t),
      tab = browser(memoryStorage()),
      pending = createPendingLoginStore(tab);
    const first = controller(t, f, f.auth.prepareNtpcOwner(origin), pending);
    await first.ui.begin();
    const reply = await callback(f, first.navigated);
    if (mode === "missing") pending.clear();
    else pending.set({ ...pending.get(), at: Date.now() - 600001 });
    const returned = controller(t, f, reply.url, pending);
    await returned.ui.finish(
      new URLSearchParams(new URL(reply.url).hash.slice(1)).get("login"),
    );
    assert.match(returned.errors[0], /回到桌面 MyPad/);
    assert.equal(f.store.setting("owner"), null);
  }
});

test("wrong tab verifier and wrong board remain rejected; original handoff still succeeds only once", async (t) => {
  const f = fixture(t),
    pending = createPendingLoginStore(browser(memoryStorage()));
  const a = controller(t, f, f.auth.prepareNtpcOwner(origin), pending);
  await a.ui.begin();
  const reply = await callback(f, a.navigated);
  const code = new URLSearchParams(new URL(reply.url).hash.slice(1)).get(
    "login",
  );
  assert.throws(() => f.auth.finish("", code, randomId()), /登入交接/);
  assert.throws(
    () => f.auth.finish("different-board", code, pending.get().verifier),
    /登入交接/,
  );
  assert.equal(f.store.setting("owner"), null);
  const result = f.auth.finish("", code, pending.get().verifier);
  assert.ok(result.token);
  assert.throws(
    () => f.auth.finish("", code, pending.get().verifier),
    /登入交接/,
  );
});

test("diagnostic codes distinguish all handoff rejections without consuming a valid handoff or creating an owner", async (t) => {
  const f = fixture(t), verifier = randomId();
  const setup = new URLSearchParams(new URL(f.auth.prepareNtpcOwner(origin)).hash.slice(1)).get("ntpcSetup");
  const request = f.auth.beginNtpc("", digest(verifier), origin, "home", null, "login", setup);
  const reply = await callback(f, request.url);
  const code = new URLSearchParams(new URL(reply.url).hash.slice(1)).get("login");
  const denied = (expected, fn) => assert.throws(fn, (e) => e.code === "OAUTH" && e.message.includes(expected));
  denied("NTPC-H04", () => f.auth.finish("", null, verifier));
  denied("NTPC-H01", () => f.auth.finish("", randomId(), verifier));
  denied("NTPC-H02", () => f.auth.finish("another-course", code, verifier));
  denied("NTPC-H03", () => f.auth.finish("", code, randomId()));
  assert.equal(f.auth.ready(), false);
  assert.ok(f.store.record("handoff", hash(code)));
  const events = f.auth.diagnostics.events().filter((x) => x.stage === "handoff-rejected");
  assert.deepEqual(events.map((x) => x.reason), ["NTPC-H04", "NTPC-H01", "NTPC-H02", "NTPC-H03"]);
  assert.equal(events[2].boardMatch, false);
  assert.equal(events[2].proofMatch, true);
  assert.equal(events[3].boardMatch, true);
  assert.equal(events[3].proofMatch, false);
  const result = f.auth.finish("", code, verifier);
  assert.equal(f.auth.ready(), true);
  denied("NTPC-H01", () => f.auth.finish("", code, verifier));
  const report = f.auth.diagnostics.report("1.0.14-rc.1", true);
  for (const secret of [verifier, code, hash(code), digest(verifier), setup,
    result.token, result.identity.sub, result.identity.name, result.identity.email, origin])
    assert.ok(!report.includes(secret), "diagnostics must not include identity, URL or login secrets");
  assert.equal(JSON.parse(report).ownerReady, true);
  assert.equal(JSON.parse(report).events.at(-2).stage, "session-created");
  const backup = temporary();
  f.store.backup(backup);
  const restored = new Store(backup); t.after(() => restored.close());
  assert.equal(restored.record("login-diagnostics", "recent"), null);
  assert.equal(restored.setting("owner").sub, result.identity.sub);
});

test("expired handoff is diagnosed and denied without silently recreating it", (t) => {
  const f = fixture(t), code = randomId(), verifier = randomId();
  f.store.put("handoff", hash(code), { boardId: "", verifierHash: digest(verifier), ownerSetup: true }, -1);
  assert.throws(() => f.auth.finish("", code, verifier), /NTPC-H01/);
  assert.equal(f.auth.ready(), false);
  assert.equal(f.auth.diagnostics.events().at(-1).recordFound, false);
});

test("diagnostics remain bounded, scrub unknown fields on read, survive reopen, and expire", (t) => {
  const directory = temporary(), first = new Store(directory), now = Date.now();
  first.put("login-diagnostics", "recent", [
    { at: now - 86400001, stage: "service-start" },
    { at: now, stage: "handoff-rejected", reason: "NTPC-H03", proofMatch: false,
      verifier: "secret-verifier", token: "secret-token", email: "private@example.test" },
    { at: now, stage: "secret-event" },
  ], 86400000);
  const log = new LoginDiagnostics(first);
  assert.equal(log.events().length, 1);
  assert.ok(!log.report("1.0.14-rc.1", false).includes("secret"));
  for (let i = 0; i < 70; i++) log.record("request-created", { ownerSetup: true, token: "secret" });
  first.close();
  const reopened = new Store(directory); t.after(() => reopened.close());
  const recovered = new LoginDiagnostics(reopened);
  assert.equal(recovered.events().length, 48);
  assert.deepEqual(recovered.events(Date.now() + 86400001), []);
  reopened.db.prepare("UPDATE records SET expires=? WHERE kind='login-diagnostics'").run(Date.now() - 1);
  assert.deepEqual(recovered.events(), []);
});

test("diagnostic storage failure does not bypass rejection or stop an otherwise valid login", async (t) => {
  const f = fixture(t), put = f.store.put.bind(f.store), record = f.store.record.bind(f.store);
  f.store.put = (kind, ...args) => { if (kind === "login-diagnostics") throw Error("private diagnostic failure"); return put(kind, ...args); };
  f.store.record = (kind, ...args) => { if (kind === "login-diagnostics") throw Error("private diagnostic failure"); return record(kind, ...args); };
  const verifier = randomId(), setup = new URLSearchParams(new URL(f.auth.prepareNtpcOwner(origin)).hash.slice(1)).get("ntpcSetup");
  const request = f.auth.beginNtpc("", digest(verifier), origin, "home", null, "login", setup);
  const reply = await callback(f, request.url), code = new URLSearchParams(new URL(reply.url).hash.slice(1)).get("login");
  assert.throws(() => f.auth.finish("", code, randomId()), /NTPC-H03/);
  assert.equal(f.auth.ready(), false);
  assert.ok(f.auth.finish("", code, verifier).token);
  const report = f.auth.diagnostics.report("1.0.14-rc.1", f.auth.ready());
  assert.equal(JSON.parse(report).diagnosticsUnavailable, true);
  assert.ok(!report.includes("private diagnostic failure"));
});

test("native panel diagnostic button invokes only the diagnostic IPC and reports copy failure honestly", async (t) => {
  const win = new Window(); t.after(() => win.happyDOM.abort());
  win.document.write(readFileSync(new URL("../src/desktop/panel.html", import.meta.url), "utf8"));
  let copied = 0, deny = false;
  win.desktop = {
    state: async () => ({ version: "1.0.14-rc.1", owner: null, ready: false,
      migrationCandidates: [], migrationPending: [], boards: 0, dataDirectory: "test",
      shareUrl: origin, localUrl: origin, lanUrls: [], networks: [] }),
    onBackupProgress() {}, onShowUpdates() {}, onUpdateProgress() {},
    updateState: async () => ({ phase: 'idle', sequence: 0, message: '' }),
    copyLoginDiagnostics: async () => { if (deny) throw Error("複製未完成"); copied++; },
  };
  runInNewContext(readFileSync(new URL("../src/desktop/startup-diagnostics.js", import.meta.url), "utf8") + "\n" + readFileSync(new URL("../src/desktop/panel.js", import.meta.url), "utf8"), {
    window: win, document: win.document,
  });
  await Promise.resolve();
  const button = win.document.getElementById("copyLoginDiagnostics"), message = win.document.getElementById("message");
  await button.onclick();
  assert.equal(copied, 1);
  assert.match(message.textContent, /已複製登入診斷/);
  assert.equal(button.disabled, false);
  deny = true; await button.onclick();
  assert.equal(copied, 1);
  assert.equal(message.textContent, "複製未完成");
  assert.equal(message.classList.contains("error"), true);
  assert.equal(button.disabled, false);
});
