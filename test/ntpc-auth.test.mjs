/** 全部使用虛構身分與獨立 SQLite；網路簽章用明確的測試替身，不冒充真實新北登入。 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { Store, hash, randomId } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import { Authentication } from "../src/server/auth.mjs";
import { startServer } from "../src/server/server.mjs";
import { identitySubject } from "../src/server/identity-links.mjs";
import {
  OPENID_NS,
  NTPC_ENDPOINT,
  inspectNtpcAssertion,
  ntpcRequest,
  verifyNtpcAssertion,
} from "../src/server/ntpc-openid.mjs";
import { isTeacher } from "../src/web/core.js";
import {
  studentKey,
  assignedGroup,
  sectionGroupAllowed,
} from "../src/web/group-access.js";
import { groupRoster, manageGroups } from "../src/web/groups.js";
import { validateBackup } from "../src/server/backup.mjs";
import {
  fixture,
  temporary,
  teacher,
  student,
  vault,
  post,
} from "./helpers.mjs";

const origin = "http://127.0.0.1:43120",
  digest = (s) => createHash("sha256").update(s).digest("base64url");
function authFixture(t, blank = false) {
  const f = blank
    ? (() => {
        const directory = temporary(),
          store = new Store(directory);
        t.after(() => store.close());
        return { directory, store, boards: new BoardService(store) };
      })()
    : fixture(t);
  let verifyCount = 0;
  const auth = new Authentication(f.store, f.boards, vault, {
    verifyNtpc: async () => {
      verifyCount++;
      return true;
    },
  });
  return { ...f, auth, verifyCount: () => verifyCount };
}
function request(
  f,
  {
    token = null,
    kind = "login",
    setup = null,
    boardId = "",
    subject = "fake-teacher",
    role = "教師",
    email = "ntpc@example.test",
  } = {},
) {
  const verifier = randomId(),
    url = new URL(
      f.auth.beginNtpc(
        boardId,
        digest(verifier),
        origin,
        "home",
        token,
        kind,
        setup,
      ).url,
    );
  const returnTo = url.searchParams.get("openid.return_to"),
    state = new URL(returnTo).searchParams.get("state");
  const params = {
    state,
    "openid.ns": OPENID_NS,
    "openid.mode": "id_res",
    "openid.op_endpoint": NTPC_ENDPOINT,
    "openid.claimed_id": "https://openid.ntpc.edu.tw/" + subject,
    "openid.identity": "https://openid.ntpc.edu.tw/" + subject,
    "openid.return_to": returnTo,
    "openid.response_nonce": new Date().toISOString() + randomId(),
    "openid.assoc_handle": "mock-association",
    "openid.sig": "mock-not-a-real-signature",
    "openid.ns.sreg": "http://openid.net/extensions/sreg/1.1",
    "openid.sreg.fullname": "新北測試使用者",
    "openid.sreg.email": email,
    "openid.sreg.country": "測試學校",
    "openid.sreg.language": "040501",
    "openid.sreg.timezone": JSON.stringify([
      { id: "test", name: "測試學校", role },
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
  return { params, verifier, url, returnTo, boardId };
}
async function finish(f, r) {
  const result = await f.auth.ntpcCallback(r.params, origin);
  const code = new URLSearchParams(new URL(result.url).hash.slice(1)).get(
    "login",
  );
  return f.auth.finish(r.boardId, code, r.verifier);
}
const session = (f, identity = teacher) => {
  const token = randomId();
  f.store.put("session", hash(token), { identity }, 600000);
  return token;
};

test("NTPC first owner requires desktop capability, signed teacher role and browser verifier", async (t) => {
  const f = authFixture(t, true);
  assert.throws(
    () => request(f),
    (e) => e.code === "OWNER_SETUP",
  );
  const setup = () =>
    new URLSearchParams(
      new URL(f.auth.prepareNtpcOwner(origin)).hash.slice(1),
    ).get("ntpcSetup");
  const denied = request(f, { setup: setup(), role: "學生" });
  await assert.rejects(
    () => finish(f, denied),
    (e) => e.code === "OWNER_SETUP",
  );
  assert.equal(f.store.setting("owner"), null);
  const r = request(f, { setup: setup() });
  assert.equal(r.url.origin, "https://openid.ntpc.edu.tw");
  assert.equal(r.url.searchParams.has("client_secret"), false);
  assert.equal(
    r.url.searchParams.get("openid.sreg.optional").includes("dob"),
    false,
  );
  const reply = await f.auth.ntpcCallback(r.params, origin);
  const code = new URLSearchParams(new URL(reply.url).hash.slice(1)).get(
    "login",
  );
  assert.equal(f.store.setting("owner"), null);
  assert.throws(() => f.auth.finish("", code, "wrong"));
  const result = f.auth.finish("", code, r.verifier);
  assert.equal(
    result.identity.sub,
    identitySubject("ntpc", r.params["openid.claimed_id"]),
  );
  assert.equal(f.store.setting("owner").sub, result.identity.sub);
  assert.equal(
    f.boards.call("", "getBoard", [], result.identity, origin).role,
    "teacher",
  );
  assert.throws(() => f.auth.prepareNtpcOwner(origin));
  assert.throws(() => f.auth.finish("", code, r.verifier));
});

test("NTPC cannot seize existing teacher privileges by same email, role or forged unsigned attributes", async (t) => {
  const f = authFixture(t),
    row = f.store.board("");
  row.data.coTeachers = [{ email: teacher.email }];
  f.store.saveBoard(row);
  const result = await finish(f, request(f, { email: teacher.email }));
  assert.notEqual(result.identity.sub, teacher.sub);
  assert.equal(result.identity.emailVerified, false);
  assert.equal(isTeacher(row.data, result.identity), false);
  assert.throws(() =>
    f.boards.call("", "getBoard", [], result.identity, origin),
  );
  const r = request(f);
  r.params["openid.signed"] = r.params["openid.signed"]
    .split(",")
    .filter((k) => !k.startsWith("sreg."))
    .join(",");
  await assert.rejects(() => finish(f, r));
  assert.equal(f.store.profiles()[teacher.email], teacher.name);
});

test("NTPC rejects altered endpoint, return URL, nonce, missing signature, cancelled response and replay", async (t) => {
  const f = authFixture(t);
  for (const changes of [
    { "openid.op_endpoint": "https://evil.example/verify" },
    { "openid.claimed_id": "http://127.0.0.1/secret" },
    { "openid.identity": "https://openid.ntpc.edu.tw.evil.example/user" },
    { "openid.return_to": origin + "/other" },
    { "openid.response_nonce": "2000-01-01T00:00:00Zexpired" },
    { "openid.sig": "" },
    { "openid.signed": "claimed_id" },
    { "openid.mode": "cancel" },
    { "openid.ns.sreg": "https://evil.example/namespace" },
  ]) {
    const r = request(f);
    Object.assign(r.params, changes);
    await assert.rejects(() => finish(f, r));
  }
  assert.equal(f.verifyCount(), 0);
  const unsignedNamespace = request(f);
  unsignedNamespace.params["openid.signed"] = unsignedNamespace.params[
    "openid.signed"
  ]
    .split(",")
    .filter((k) => k !== "ns.sreg")
    .join(",");
  await assert.rejects(() => finish(f, unsignedNamespace));
  const r = request(f);
  await assert.rejects(() =>
    f.auth.ntpcCallback(r.params, "http://192.168.1.2:43120"),
  );
  await finish(f, r);
  await assert.rejects(() => finish(f, r));
  const second = request(f);
  second.params["openid.response_nonce"] = r.params["openid.response_nonce"];
  await assert.rejects(() => finish(f, second));
});

test("NTPC student joins correct course, writes own post and keeps identity across new login", async (t) => {
  const f = authFixture(t),
    r = await finish(f, request(f, { subject: "fake-student", role: "學生" }));
  const code = f.store.board("").meta.joinCode;
  f.boards.call("", "joinClass", [code], r.identity, origin);
  const { input } = post(
    (name, args, id) => f.boards.call("", name, args, id, origin),
    r.identity,
  );
  f.auth.logout(r.token);
  const fresh = await finish(
    f,
    request(f, { subject: "fake-student", role: "學生" }),
  );
  assert.equal(fresh.identity.sub, r.identity.sub);
  const board = f.boards.call("", "getBoard", [], fresh.identity, origin);
  assert.equal(board.role, "student");
  assert.ok(board.posts.some((p) => p.title === input.title && p.isMine));
});

test("account linking requires confirmation, is cancellable, preserves existing posts and ZIP identity mapping", async (t) => {
  const f = authFixture(t),
    token = session(f),
    before = JSON.stringify(f.store.boards());
  let r = await finish(f, request(f, { token, kind: "link" }));
  assert.equal(r.confirmLink, true);
  assert.equal(f.store.setting("identityLinks"), null);
  f.auth.cancelLink(token, r.ticket);
  assert.throws(() => f.auth.confirmLink(token, r.ticket));
  r = await finish(f, request(f, { token, kind: "link" }));
  assert.throws(() => f.auth.confirmLink(session(f, student), r.ticket));
  f.auth.confirmLink(token, r.ticket);
  assert.throws(() => f.auth.confirmLink(token, r.ticket));
  const connected = await finish(f, request(f));
  assert.equal(connected.identity.sub, teacher.sub);
  assert.equal(connected.identity.email, teacher.email);
  assert.equal(
    f.boards.call("", "getBoard", [], connected.identity, origin).role,
    "teacher",
  );
  assert.equal(JSON.stringify(f.store.boards()), before);
  const backup = temporary();
  f.store.backup(backup);
  validateBackup(backup);
  const restored = new Store(backup);
  t.after(() => restored.close());
  assert.equal(
    restored.db.prepare("SELECT count(*) AS n FROM records").get().n,
    0,
  );
  const restoredAuth = new Authentication(
    restored,
    new BoardService(restored),
    vault,
    { verifyNtpc: async () => true },
  );
  assert.equal(
    (await finish({ auth: restoredAuth }, request({ auth: restoredAuth })))
      .identity.sub,
    teacher.sub,
  );
});

test("link cannot merge another used account or complete after original session logout", async (t) => {
  const f = authFixture(t),
    token = session(f);
  const newUser = await finish(f, request(f));
  f.boards.call(
    "",
    "joinClass",
    [f.store.board("").meta.joinCode],
    newUser.identity,
    origin,
  );
  await assert.rejects(
    () => finish(f, request(f, { token, kind: "link" })),
    (e) => e.code === "IDENTITY_IN_USE",
  );
  const r = request(f, { token, kind: "link", subject: "unused" });
  f.auth.logout(token);
  await assert.rejects(
    () => finish(f, r),
    (e) => e.code === "LOGIN_REQUIRED",
  );
});

test("NTPC students without verified email can be grouped; duplicate email cannot borrow Classroom group", async (t) => {
  const f = authFixture(t, true);
  const setup = new URLSearchParams(
    new URL(f.auth.prepareNtpcOwner(origin)).hash.slice(1),
  ).get("ntpcSetup");
  const owner = await finish(f, request(f, { setup, email: "" }));
  const pupil = await finish(
    f,
    request(f, {
      subject: "group-student",
      role: "學生",
      email: "student@example.test",
    }),
  );
  f.boards.call(
    "",
    "joinClass",
    [f.store.board("").meta.joinCode],
    pupil.identity,
    origin,
  );
  const b = f.store.board("").data,
    groupId = randomId();
  b.classroomRoster = {
    students: [{ name: "Google 學生", email: pupil.identity.email }],
  };
  b.studentGroups = {
    revision: 1,
    groups: [{ id: groupId, name: "第一組" }],
    assignments: [{ key: "email:" + pupil.identity.email, groupId }],
    operations: [],
  };
  b.sections.find((s) => s.id === "share").postingGroupId = groupId;
  assert.equal(assignedGroup(b, pupil.identity), null);
  assert.equal(sectionGroupAllowed(b, pupil.identity, "share"), false);
  const key = studentKey(pupil.identity),
    roster = groupRoster(b, owner.identity);
  assert.ok(key.startsWith("sub:ntpc:"));
  assert.equal(roster.students.find((s) => s.key === key)?.status, "joined");
  manageGroups(b, owner.identity, {
    action: "assign",
    groupId,
    studentKeys: [key],
    baseRevision: 1,
    operationId: randomId(),
  });
  assert.equal(assignedGroup(b, pupil.identity), groupId);
  // 已綁定 Google 後顯示信箱可信，但加入時的分組鍵仍保持，不移動其他名單。
  const bound = {
    ...pupil.identity,
    email: "linked-google@example.test",
    emailVerified: true,
  };
  assert.equal(assignedGroup(b, bound), groupId);
  assert.equal(sectionGroupAllowed(b, bound, "share"), true);
});

test("NTPC network transport rejects external redirects, POST redirects and oversized responses", async () => {
  let calls = 0;
  await assert.rejects(() =>
    ntpcRequest("http://127.0.0.1/", {}, async () => {
      calls++;
    }),
  );
  assert.equal(calls, 0);
  await assert.rejects(() =>
    ntpcRequest(
      "https://openid.ntpc.edu.tw/",
      {},
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/" },
        }),
    ),
  );
  await assert.rejects(() =>
    ntpcRequest(
      NTPC_ENDPOINT,
      { method: "POST" },
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "/elsewhere" },
        }),
    ),
  );
  await assert.rejects(() =>
    ntpcRequest(
      NTPC_ENDPOINT,
      {},
      async () => new Response("x".repeat(524289)),
    ),
  );
});

test("real OpenID library performs claimed-ID discovery and check_authentication; invalid signatures fail", async (t) => {
  const f = authFixture(t),
    nativeFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = nativeFetch;
  });
  const seen = [];
  let valid = false;
  globalThis.fetch = async (address, options) => {
    seen.push({ address, method: options.method || "GET" });
    if (options.method === "POST") {
      assert.equal(address, NTPC_ENDPOINT);
      assert.equal(
        new URLSearchParams(options.body).get("openid.mode"),
        "check_authentication",
      );
      return new Response(
        "ns:" + OPENID_NS + "\nis_valid:" + String(valid) + "\n",
      );
    }
    return new Response(
      `<html><head><link rel="openid2.provider" href="${NTPC_ENDPOINT}" /></head></html>`,
      { headers: { "content-type": "text/html" } },
    );
  };
  let r = request(f, { subject: "signature-check" });
  inspectNtpcAssertion(r.params, r.returnTo);
  await assert.rejects(() => verifyNtpcAssertion(r.params, r.returnTo));
  valid = true;
  r = request(f, { subject: "signature-check-2" });
  assert.equal(await verifyNtpcAssertion(r.params, r.returnTo), true);
  assert.ok(seen.some((x) => x.method === "GET"));
  assert.ok(seen.some((x) => x.method === "POST"));
});

test("HTTP callback supports form POST, rejects duplicate parameters and has no network owner-setup endpoint", async (t) => {
  const s = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
    authOptions: { verifyNtpc: async () => true },
  });
  t.after(() => s.close());
  s.boards.initialize(teacher);
  const base = s.localUrl.slice(0, -1),
    verifier = randomId();
  const url = new URL(s.auth.beginNtpc("", digest(verifier), base).url),
    returnTo = url.searchParams.get("openid.return_to");
  const f = authFixture(t),
    r = request(f);
  r.params["openid.return_to"] = returnTo;
  delete r.params.state;
  const duplicate = await fetch(returnTo + "&state=duplicate", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(r.params),
    redirect: "manual",
  });
  assert.equal(duplicate.status, 400);
  const result = await fetch(returnTo, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(r.params),
    redirect: "manual",
  });
  assert.equal(result.status, 303);
  const handoff = new URLSearchParams(
    new URL(result.headers.get("location")).hash.slice(1),
  ).get("login");
  assert.ok(s.auth.finish("", handoff, verifier).token);
  const denied = await fetch(s.localUrl + "api/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-MyPad-Request": "1" },
    body: JSON.stringify({ name: "prepareNtpcOwner", args: [] }),
  });
  assert.equal(denied.status, 401);
});

// 專用版新增：原生管理員核對，不讓 LAN API 用姓名或 Email 冒領舊課程。
test("native migration validates teacher, cancellation, replay and keeps byte-identical course data", async (t) => {
  const f = authFixture(t),
    before = JSON.stringify(f.store.boards());
  const setup = (sub) =>
    new URLSearchParams(
      new URL(f.auth.migrations.prepare(sub, origin)).hash.slice(1),
    ).get("ntpcSetup");
  await assert.rejects(
    () => finish(f, request(f, { setup: setup(teacher.sub), role: "學生" })),
    (e) => e.code === "OWNER_SETUP",
  );
  const cap = setup(teacher.sub),
    r = request(f, { setup: cap, subject: "migrating-teacher" });
  assert.equal((await finish(f, r)).migrationPending, true);
  assert.equal(f.store.setting("identityLinks"), null);
  const cancelled = f.auth.migrations.pending()[0];
  f.auth.migrations.cancel(cancelled.id);
  assert.throws(() => f.auth.migrations.confirm(cancelled.id));
  assert.equal(JSON.stringify(f.store.boards()), before);
  await finish(
    f,
    request(f, { setup: setup(teacher.sub), subject: "migrating-teacher" }),
  );
  const pending = f.auth.migrations.pending()[0];
  f.auth.migrations.confirm(pending.id);
  assert.throws(() => f.auth.migrations.confirm(pending.id));
  const signed = await finish(f, request(f, { subject: "migrating-teacher" }));
  assert.equal(signed.identity.sub, teacher.sub);
  assert.equal(
    f.boards.call("", "getBoard", [], signed.identity, origin).role,
    "teacher",
  );
  assert.equal(JSON.stringify(f.store.boards()), before);
  assert.equal(
    f.auth.migrations.candidates().some((x) => x.sub === teacher.sub),
    false,
  );
});

test("native student migration preserves prior authorship and rejects occupied identity and wrong origin", async (t) => {
  const f = authFixture(t);
  post((n, a, i) => f.boards.call("", n, a, i, origin), student);
  const before = JSON.stringify(f.store.boards());
  const cap = () =>
    new URLSearchParams(
      new URL(f.auth.migrations.prepare(student.sub, origin)).hash.slice(1),
    ).get("ntpcSetup");
  const setup = cap();
  assert.throws(() =>
    f.auth.beginNtpc(
      "",
      digest(randomId()),
      "http://localhost:43120",
      "home",
      null,
      "login",
      setup,
    ),
  );
  const result = await finish(
    f,
    request(f, { setup, subject: "migrating-student", role: "學生" }),
  );
  assert.equal(result.token, undefined); // 驗證完成仍未取得原身分權限
  const ticket = f.auth.migrations.pending()[0].id;
  f.auth.migrations.confirm(ticket);
  const signed = await finish(
    f,
    request(f, { subject: "migrating-student", role: "學生" }),
  );
  assert.equal(signed.identity.sub, student.sub);
  assert.equal(
    f.boards.call("", "getBoard", [], signed.identity, origin).role,
    "student",
  );
  assert.equal(JSON.stringify(f.store.boards()), before);
  const occupied = await finish(
    f,
    request(f, { subject: "already-enrolled", role: "學生" }),
  );
  f.boards.call(
    "",
    "joinClass",
    [f.store.board("").meta.joinCode],
    occupied.identity,
    origin,
  );
  const old = new URLSearchParams(
    new URL(f.auth.migrations.prepare("other", origin)).hash.slice(1),
  ).get("ntpcSetup");
  await assert.rejects(
    () =>
      finish(
        f,
        request(f, { setup: old, subject: "already-enrolled", role: "學生" }),
      ),
    (e) => e.code === "IDENTITY_IN_USE",
  );
});

test("only joined signed NTPC teachers can receive new co-teacher rights", async (t) => {
  const f = authFixture(t),
    ntpc = await finish(f, request(f, { subject: "new-co" })),
    studentLogin = await finish(
      f,
      request(f, { subject: "new-student", role: "學生" }),
    );
  const input = (sub) => ({
    action: "add",
    sub,
    operationId: randomId(),
    baseRevision: 1,
  });
  const call = (value) =>
    f.boards.call("", "setCoTeacher", [value], teacher, origin);
  assert.throws(() => call(input(ntpc.identity.sub))); // 未加入
  for (const who of [ntpc, studentLogin])
    f.boards.call(
      "",
      "joinClass",
      [f.store.board("").meta.joinCode],
      who.identity,
      origin,
    );
  assert.throws(() => call(input(studentLogin.identity.sub))); // 職稱不可偽造
  assert.throws(() =>
    call({ ...input(null), email: teacher.email, name: "偽造老師" }),
  );
  const result = call({
    ...input(ntpc.identity.sub),
    email: "forged@example.test",
    name: "偽造",
  });
  assert.equal(result.roster.teachers[0].name, "新北測試使用者");
  assert.equal(isTeacher(f.store.board("").data, ntpc.identity), true);
  assert.equal(isTeacher(f.store.board("").data, studentLogin.identity), false);
  // 新北教師沒有可信 Email；新建、複製、匯入都必須保留主體 ID 管理權。
  for (const action of ["createBlankBoard", "copyBoard"]) {
    const id = randomId();
    f.boards.call(
      "",
      action,
      [
        {
          operationId: id,
          title: action,
          baseVersion: f.store.board("").data.version,
        },
      ],
      ntpc.identity,
      origin,
    );
    assert.equal(
      f.boards.call(id, "getBoard", [], ntpc.identity, origin).role,
      "teacher",
    );
  }
  const snapshot = JSON.parse(
    f.boards.call("", "exportCourse", [], ntpc.identity, origin),
  );
  const imported = f.boards.call(
    "",
    "beginCourseImport",
    [
      {
        operationId: randomId(),
        title: "新北協同教師匯入",
        manifest: snapshot.manifest,
      },
    ],
    ntpc.identity,
    origin,
  );
  f.boards.call(
    "",
    "finishCourseImport",
    [imported.boardId],
    ntpc.identity,
    origin,
  );
  assert.equal(
    f.boards.call(imported.boardId, "getBoard", [], ntpc.identity, origin).role,
    "teacher",
  );
});

test("NTPC-only HTTP removes Google integrations and native migration cannot be called through RPC", async (t) => {
  const s = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => s.close());
  s.boards.initialize(teacher);
  const token = session(s);
  const rpc = async (name, args = []) =>
    (
      await fetch(s.localUrl + "api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-MyPad-Request": "1" },
        body: JSON.stringify({ name, args }),
      })
    ).json();
  assert.deepEqual((await rpc("getPublicInfo")).value.loginProviders, {
    ntpc: true,
  });
  for (const name of [
    "beginLogin",
    "completeFirebaseLogin",
    "beginDriveConnect",
    "beginClassroomConnect",
    "getDrivePickerConfig",
    "listClassroomCourses",
    "prepareMigration",
    "confirmMigration",
  ])
    assert.equal((await rpc(name, [token])).ok, false, name);
  assert.equal((await fetch(s.localUrl + "auth/callback")).status, 410);
});
