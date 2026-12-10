/** 獨立 SQLite／HTTP 與 Google API 替身；不冒充真人 Drive 或手機驗收。 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  fixture,
  teacher,
  student,
  other,
  vault,
  operation,
  post,
  temporary,
} from "./helpers.mjs";
import {
  Presentations,
  PRESENTATION_CHUNK,
} from "../src/server/presentations.mjs";
import { PresentationDrive } from "../src/server/presentation-drive.mjs";
import { Authentication } from "../src/server/auth.mjs";
import { TeacherDrive } from "../src/server/teacher-drive.mjs";
import { startServer } from "../src/server/server.mjs";
import { hash, Store } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import { unzipSync } from "fflate";
const origin = "http://127.0.0.1:43120";
function harness(t) {
  const f = fixture(t),
    auth = new Authentication(f.store, f.boards, vault),
    tokens = new Map();
  for (const who of [teacher, student, other]) {
    const token = operation();
    tokens.set(who.sub, token);
    f.store.put("session", hash(token), { identity: who }, 600000);
  }
  const service = new Presentations(f.store, f.boards, auth),
    token = tokens.get(teacher.sub);
  return {
    ...f,
    auth,
    tokens,
    token,
    service,
    rpc: (name, ...args) => service.call(token, "", name, args, origin),
  };
}
function finish(f, job, bytes = Buffer.from("PK\x03\x04fixture")) {
  for (const [format, data] of [
    ["pptx", bytes],
    ["pdf", Buffer.from("%PDF-1.4\nfixture")],
  ])
    for (let offset = 0; offset < data.length; offset += PRESENTATION_CHUNK) {
      const block = data.subarray(offset, offset + PRESENTATION_CHUNK);
      f.rpc("uploadPresentation", job.id, format, offset, {
        base64: block.toString("base64"),
        last: offset + block.length === data.length,
      });
    }
  return f.rpc("finishPresentation", job.id, 3);
}
test("presentation snapshot excludes hidden work, participant names, identities and deleted comments by default", (t) => {
  const f = harness(t);
  const a = f.call("uploadAttachment", [
    {
      id: operation(),
      name: "講義.txt",
      mime: "text/plain",
      base64: Buffer.from("獨立教材").toString("base64"),
    },
  ]);
  const p = post(f.call, teacher, {
    attachmentIds: [a.id],
    links: ["https://example.com/lesson"],
  });
  post(f.call, student, { title: "學員作品" });
  f.call(
    "addComment",
    [{ postId: p.id, operationId: operation(), body: "可選留言" }],
    student,
  );
  const row = f.store.board("");
  row.data.posts.find((p) => p.authorSub === student.sub).status = "published";
  const secret = {
    ...row.data.posts[0],
    id: operation(),
    title: "未公開",
    status: "pending",
  };
  row.data.posts.push(secret);
  f.store.saveBoard(row);
  const before = JSON.stringify(f.store.board(""));
  const j = f.rpc("preparePresentation", { sections: ["share"] });
  assert.equal(j.snapshot.posts.length, 1);
  assert.equal(j.snapshot.posts[0].authorName, "");
  assert.deepEqual(j.snapshot.posts[0].comments, []);
  assert.ok(!JSON.stringify(j.snapshot).includes(teacher.email));
  assert.ok(!JSON.stringify(j.snapshot).includes("authorSub"));
  assert.equal(
    fs.readFileSync(path.join(f.service.dir(j.id), "a0"), "utf8"),
    "獨立教材",
  );
  const all = f.rpc("preparePresentation", {
    sections: ["share"],
    names: true,
    participants: true,
    comments: true,
  });
  assert.equal(all.snapshot.posts.length, 2);
  assert.equal(all.snapshot.posts[0].comments[0].body, "可選留言");
  assert.equal(JSON.stringify(f.store.board("")), before);
});
test("presentation owner boundary, incomplete upload and cross-board jobs are enforced", (t) => {
  const f = harness(t);
  post(f.call);
  for (const who of [student, other])
    assert.throws(
      () =>
        f.service.call(
          f.tokens.get(who.sub),
          "",
          "preparePresentation",
          [{ sections: ["share"] }],
          origin,
        ),
      /擁有者/,
    );
  const row = f.store.board("");
  row.data.coTeachers = [{ sub: student.sub }];
  f.store.saveBoard(row);
  assert.throws(
    () =>
      f.service.call(
        f.tokens.get(student.sub),
        "",
        "preparePresentation",
        [{ sections: ["share"] }],
        origin,
      ),
    /擁有者/,
  );
  assert.throws(
    () => f.rpc("preparePresentation", { sections: ["不存在"] }),
    /欄位/,
  );
  const j = f.rpc("preparePresentation", { sections: ["share"] });
  assert.throws(() => f.rpc("finishPresentation", j.id, 1), /完整/);
  assert.throws(
    () => f.rpc("uploadPresentation", j.id, "../evil", 0, { base64: "YWJj" }),
    /格式/,
  );
  assert.throws(
    () =>
      f.rpc("uploadPresentation", j.id, "pdf", 0, {
        base64: "YWJj",
        last: true,
      }),
    /格式/,
  );
  assert.throws(() => f.service.publicJob(j.id), /停止|到期/);
  const another = f.call("createBlankBoard", [
    { operationId: operation(), title: "其他課程" },
  ]);
  assert.throws(
    () =>
      f.service.call(
        f.token,
        another.boardId,
        "stopPresentation",
        [j.id],
        origin,
      ),
    /帳號/,
  );
});
test("multi-chunk presentation survives restart unchanged and stop/expiry/deletion invalidate downloads", (t) => {
  const f = harness(t);
  post(f.call);
  const j = f.rpc("preparePresentation", { sections: ["share"] });
  const data = Buffer.alloc(PRESENTATION_CHUNK + 15, 83);
  Buffer.from("PK\x03\x04").copy(data);
  finish(f, j, data);
  assert.equal(
    hash(
      fs.readFileSync(f.service.file(f.service.publicJob(j.id), "pptx").path),
    ),
    hash(data),
  );
  const reopened = new Store(f.directory),
    b = new BoardService(reopened),
    a = new Authentication(reopened, b, vault),
    p = new Presentations(reopened, b, a);
  assert.equal(p.publicJob(j.id).pages, 3);
  reopened.close();
  const row = f.store.board("");
  row.meta.status = "deleted";
  f.store.saveBoard(row);
  assert.throws(() => f.service.publicJob(j.id), /無法分享/);
  row.meta.status = "ready";
  f.store.saveBoard(row);
  const expired = f.service.job(f.token, "", j.id);
  expired.expiresAt = Date.now() - 1;
  f.service.save(expired);
  assert.throws(() => f.service.publicJob(j.id), /到期/);
  f.rpc("stopPresentation", j.id);
  assert.ok(!fs.existsSync(f.service.dir(j.id)));
  assert.throws(() => f.service.publicJob(j.id), /停止/);
});
test("real HTTP download allows only generated files; invalid routes, expired links and student publishing fail", async (t) => {
  const s = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => s.close());
  s.boards.initialize(teacher);
  const row = s.store.board("");
  row.data.title = "<img src=x onerror=alert(1)>課程";
  s.store.saveBoard(row);
  const token = operation();
  s.store.put("session", hash(token), { identity: teacher }, 60000);
  post((n, a, w = teacher) => s.boards.call("", n, a, w, s.localUrl));
  const rpc = async (name, args) =>
    (
      await fetch(s.localUrl + "api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-MyPad-Request": "1" },
        body: JSON.stringify({ name, args: [token, ...args] }),
      })
    ).json();
  const { value: j } = await rpc("preparePresentation", [
    { sections: ["share"] },
  ]);
  const f = {
    rpc: (n, ...args) => s.presentations.call(token, "", n, args, s.localUrl),
  };
  finish(f, j);
  const base = s.localUrl + "handouts/" + j.id;
  const landing = await fetch(base),
    html = await landing.text();
  assert.equal(landing.status, 200);
  assert.match(html, /&lt;img/);
  assert.ok(!html.includes("<img src=x"));
  const file = await fetch(base + "/pdf");
  assert.match(file.headers.get("content-disposition"), /attachment/);
  assert.match(await file.text(), /%PDF/);
  assert.equal((await fetch(base + "/mypad.sqlite")).status, 404);
  await rpc("stopPresentation", [j.id]);
  assert.equal((await fetch(base)).status, 404);
});

test("changing board owner does not expose the prior owner's presentation history or downloads", (t) => {
  const f = harness(t);
  post(f.call);
  const j = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, j);
  const row = f.store.board("");
  row.data.ownerSub = other.sub;
  f.store.saveBoard(row);
  assert.deepEqual(
    f.service.call(
      f.tokens.get(other.sub),
      "",
      "listPresentations",
      [],
      origin,
    ),
    [],
  );
  assert.throws(() => f.service.publicJob(j.id), /無法分享/);
  assert.throws(() => f.rpc("listPresentations"), /擁有者/);
});
test("Drive uses a dedicated ZIP, checks integrity before public reader permission, and can revoke", async (t) => {
  const f = harness(t);
  post(f.call);
  const j = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, j);
  const calls = [],
    chunks = [];
  let corrupted = false,
    missingHash = false,
    truncatedMedia = false,
    denyPermission = false;
  const d = new TeacherDrive(f.store, f.boards, f.auth, vault, {
    clientId: "test",
    fetcher: async (url, opts) => {
      const u = new URL(url);
      calls.push({
        path: u.pathname,
        method: opts.method,
        body: opts.method === "POST" ? JSON.parse(opts.body) : null,
      });
      const json = (o) => new Response(JSON.stringify(o));
      if (u.pathname === "/drive/v3/files")
        return json({ id: "private_folder" });
      if (u.pathname === "/upload/drive/v3/files" && opts.method === "POST")
        return new Response("{}", {
          headers: {
            location:
              "https://www.googleapis.com/upload/drive/v3/files?upload_id=demo",
          },
        });
      if (u.pathname === "/upload/drive/v3/files") {
        chunks.push(opts.body);
        return json({ id: "deck_zip" });
      }
      if (u.pathname === "/drive/v3/files/deck_zip") {
        const all = Buffer.concat(chunks);
        if (u.searchParams.get("alt") === "media")
          return new Response(
            truncatedMedia ? all.subarray(0, all.length - 1) : all,
          );
        return json({
          size: all.length,
          ...(missingHash
            ? {}
            : { sha256Checksum: corrupted ? "bad" : hash(all) }),
          parents: ["private_folder"],
        });
      }
      if (u.pathname.endsWith("/permissions") && opts.method === "POST")
        return denyPermission
          ? new Response("{}", { status: 403 })
          : json({ id: "anyone" });
      if (u.pathname.endsWith("/permissions"))
        return json({ permissions: [{ id: "anyone", type: "anyone" }] });
      if (opts.method === "DELETE") return new Response(null, { status: 204 });
      throw Error("Unexpected request");
    },
  });
  d.save(teacher.sub, {
    clientId: "test",
    connectionId: "c1",
    profile: { email: "fixture@example.test", accountId: "drive-owner" },
    accessToken: "mock",
    expiresAt: Date.now() + 3600000,
  });
  const remote = new PresentationDrive(f.service, d);
  const result = await remote.run(f.token, "", j.id);
  assert.match(result.url, /deck_zip/);
  const zip = unzipSync(Buffer.concat(chunks));
  assert.ok(zip["課程簡報.pptx"]);
  assert.ok(zip["課程簡報.pdf"]);
  assert.ok(!zip["mypad.sqlite"]);
  const permissions = calls.filter((c) => c.body?.type === "anyone");
  assert.equal(permissions.length, 1);
  assert.equal(permissions[0].path, "/drive/v3/files/deck_zip/permissions");
  assert.equal(permissions[0].body.role, "reader");
  assert.throws(() => f.rpc("stopPresentation", j.id), /先停止/);
  const originalGrant = d.grant(teacher.sub);
  d.save(teacher.sub, { ...originalGrant, connectionId: "other-account", profile: { email: "fixture@example.test", accountId: "different-owner" } });
  await assert.rejects(remote.run(f.token, "", j.id, true), /當時上傳/);
  d.save(teacher.sub, { ...originalGrant, connectionId: "renewed-same-account" });
  await remote.run(f.token, "", j.id, true);
  assert.equal(f.service.job(f.token, "", j.id).drive.shared, false);
  f.rpc("stopPresentation", j.id);
  // 不一致檔案不得開放分享。
  const next = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, next);
  chunks.length = 0;
  corrupted = true;
  await assert.rejects(remote.run(f.token, "", next.id), /校驗/);
  assert.equal(calls.filter((c) => c.body?.type === "anyone").length, 1);
  // SHA 欄位不存在時讀回校驗；缺少一個 byte 也不得開放權限。
  corrupted = false;
  missingHash = true;
  chunks.length = 0;
  const readback = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, readback);
  await remote.run(f.token, "", readback.id);
  assert.equal(f.service.job(f.token, "", readback.id).drive.verified, true);
  const permissionsAfterReadback = calls.filter(
    (c) => c.body?.type === "anyone",
  ).length;
  truncatedMedia = true;
  chunks.length = 0;
  const short = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, short);
  await assert.rejects(remote.run(f.token, "", short.id), /不完整/);
  assert.equal(
    calls.filter((c) => c.body?.type === "anyone").length,
    permissionsAfterReadback,
  );
  // 分享請求被拒時保留檔案識別，可再次停止；不能回報分享成功。
  missingHash = false;
  denyPermission = true;
  chunks.length = 0;
  const denied = f.rpc("preparePresentation", { sections: ["share"] });
  finish(f, denied);
  await assert.rejects(remote.run(f.token, "", denied.id), /Drive 無法/);
  assert.equal(f.service.job(f.token, "", denied.id).drive.url, undefined);
  assert.equal(f.service.job(f.token, "", denied.id).drive.shared, true);
  await remote.run(f.token, "", denied.id, true);
  f.rpc("stopPresentation", denied.id);
  await d.close();
});
