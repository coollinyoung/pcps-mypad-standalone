import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createHash } from "node:crypto";
import vm from "node:vm";
import http from "node:http";
import { readFileSync } from "node:fs";
import { Authentication } from "../src/server/auth.mjs";
import { startServer, lanNetworks } from "../src/server/server.mjs";
import { hash, randomId } from "../src/server/database.mjs";
import {
  fixture,
  temporary,
  vault,
  teacher,
  student,
  operation,
} from "./helpers.mjs";
const digest = (s) => createHash("sha256").update(s).digest("base64url");
test("HTTP uses explicit session, denies cross-origin writes, Host spoofing, data paths and unknown RPCs", async (t) => {
  const s = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => s.close());
  s.boards.initialize(teacher);
  const token = randomId();
  s.store.put("session", hash(token), { identity: teacher }, 10000);
  const rpc = async (name, args = [], options = {}) => {
    const r = await fetch(s.localUrl + "api/rpc", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-MyPad-Request": "1",
        ...options.headers,
      },
      body: JSON.stringify({ name, args, boardId: options.boardId || "" }),
    });
    return { status: r.status, body: await r.json() };
  };
  assert.equal((await rpc("getPublicInfo")).body.value.ready, true);
  assert.equal((await rpc("getBoard", [])).status, 401);
  assert.equal((await rpc("getBoard", [token])).body.value.role, "teacher");
  assert.equal(
    (
      await rpc("getBoard", [token], {
        headers: { Origin: "https://evil.example" },
      })
    ).body.error.code,
    "ORIGIN",
  );
  const badHost = await new Promise((resolve, reject) =>
    http
      .get(
        s.localUrl + "health",
        { headers: { Host: "evil.example:" + s.port } },
        (r) => {
          let body = "";
          r.on("data", (v) => (body += v));
          r.on("end", () => resolve(JSON.parse(body)));
        },
      )
      .on("error", reject),
  );
  assert.equal(badHost.error.code, "HOST");
  assert.equal(
    (await rpc("deleteAllData", [token])).body.error.code,
    "INVALID_INPUT",
  );
  assert.equal((await fetch(s.localUrl + "files/secret.bin")).status, 404);
  const page = await fetch(s.localUrl + "?board=" + operation());
  assert.ok(
    page.headers.get("content-security-policy").includes("object-src 'none'"),
  );
  assert.ok((await page.text()).includes("data-board="));
});
test("public OAuth relay accepts exact campus callback; rejects domains, wrong public ports and credentials", () => {
  const code = readFileSync("docs/oauth.js", "utf8");
  for (const [target, allowed] of [
    ["http://192.168.1.12:43120/auth/callback", true],
    ["http://127.0.0.1:43120/auth/callback", true],
    ["http://163.20.1.12:43120/auth/callback", true],
    ["http://163.20.1.12:80/auth/callback", false],
    ["http://224.0.0.1:43120/auth/callback", false],
    ["https://evil.example/auth/callback", false],
    ["http://user@192.168.1.12/auth/callback", false],
    ["http://192.168.1.12/other", false],
  ]) {
    const state = Buffer.from(
      JSON.stringify({ v: 1, returnTo: target, nonce: "test" }),
    ).toString("base64url");
    let navigated = "";
    const elements = {};
    const ctx = {
      URL,
      URLSearchParams,
      TextDecoder,
      Uint8Array,
      atob,
      location: {
        href:
          "https://coollinyoung.github.io/pcps-mypad-standalone/oauth.html?code=test-code&state=" +
          state,
        search: "?code=test-code&state=" + state,
        replace: (v) => {
          navigated = v;
        },
      },
      history: { replaceState() {} },
      document: { getElementById: (id) => (elements[id] ||= {}) },
    };
    vm.runInNewContext(code, ctx);
    assert.equal(!!navigated, allowed, target);
    if (allowed)
      assert.equal(new URL(navigated).searchParams.get("code"), "test-code");
  }
});
test("campus NIC discovery includes assigned public IPv4, puts virtual last, ignores link-local and loopback", () => {
  const v = (address, internal = false) => [
    { address, internal, family: "IPv4" },
  ];
  assert.deepEqual(
    lanNetworks({
      vEthernet: v("172.18.1.1"),
      乙太網路: v("163.20.1.12"),
      "Wi-Fi": v("169.254.1.1"),
      loop: v("127.0.0.1", true),
    }),
    [
      { name: "乙太網路", address: "163.20.1.12" },
      { name: "vEthernet", address: "172.18.1.1" },
    ],
  );
});

test("new-tab login restoration validates sessions, rejects cross-origin calls and respects logout/expiry", async (t) => {
  const s = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => s.close());
  s.boards.initialize(teacher);
  const token = randomId(),
    second = randomId();
  s.store.put("session", hash(token), { identity: teacher }, 600000);
  s.store.put("session", hash(second), { identity: student }, 600000);
  async function rpc(
    name,
    args = [],
    cookie = "",
    origin = s.localUrl.slice(0, -1),
  ) {
    const r = await fetch(s.localUrl + "api/rpc", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-MyPad-Request": "1",
        Origin: origin,
        Cookie: cookie,
      },
      body: JSON.stringify({ name, args }),
    });
    return {
      status: r.status,
      cookie: r.headers.get("set-cookie"),
      body: await r.json(),
    };
  }
  assert.equal((await rpc("resumeLogin")).body.value, null);
  const saved = await rpc("resumeLogin", [token]);
  assert.equal(saved.body.value.identity.sub, teacher.sub);
  assert.match(saved.cookie, /HttpOnly; SameSite=Strict; Max-Age=43200/);
  const cookie = saved.cookie.split(";")[0];
  assert.equal((await rpc("resumeLogin", [], cookie)).body.value.token, token);
  assert.equal(
    (await rpc("resumeLogin", [], cookie, "https://evil.example")).body.error
      .code,
    "ORIGIN",
  );
  // Cookie 只能用來恢復登入，不能當作教學 API 的隱含授權。
  assert.equal((await rpc("getBoard", [], cookie)).status, 401);
  assert.equal(
    (await rpc("resumeLogin", [second], cookie)).body.value.identity.sub,
    student.sub,
  );
  // 不同分頁的另一個帳號登出，不能清除目前 Cookie 對應的帳號。
  assert.equal((await rpc("logout", [second], cookie)).cookie, null);
  const logout = await rpc("logout", [token], cookie);
  assert.match(logout.cookie, /Max-Age=0/);
  assert.equal((await rpc("resumeLogin", [], cookie)).body.value, null);
  s.store.put("session", hash(token), { identity: teacher }, -1);
  assert.equal((await rpc("resumeLogin", [], cookie)).body.value, null);
  // 原 OAuth 交接成功時立即設置 Cookie；額外 Drive 授權不替換登入。
  const verifier = randomId(),
    handoff = randomId();
  s.store.put(
    "handoff",
    hash(handoff),
    {
      boardId: "",
      verifierHash: digest(verifier),
      kind: "login",
      identity: teacher,
    },
    600000,
  );
  const finish = await rpc("finishLogin", [handoff, verifier]);
  assert.equal(finish.body.value.identity.sub, teacher.sub);
  assert.ok(
    finish.cookie.startsWith("mypad_session=" + finish.body.value.token),
  );
  assert.equal(
    (await rpc("finishLogin", [handoff, verifier])).body.error.code,
    "OAUTH",
  );
});
