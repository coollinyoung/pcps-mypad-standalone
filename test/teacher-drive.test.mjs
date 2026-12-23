/** Google 回應皆為測試替身；真實授權驗收另記錄，不把這些結果寫成真人測試。 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHash } from "node:crypto";
import {
  fixture,
  teacher,
  student,
  vault,
  post,
  temporary,
} from "./helpers.mjs";
import { Authentication } from "../src/server/auth.mjs";
import { DesktopDrive } from "../src/server/desktop-drive.mjs";
import { TeacherDrive, DRIVE_SCOPE } from "../src/server/teacher-drive.mjs";
import { hash, randomId, Store } from "../src/server/database.mjs";
import {
  prepareBackupZip,
  discardStage,
} from "../src/server/backup-archive.mjs";
import { DatabaseSync } from "node:sqlite";
import { showAccountIdentity } from "../src/web/account-identity-client.js";
import { loadDriveClient } from "../src/server/drive-client.mjs";
import { BoardService } from "../src/server/boards.mjs";

const clientId = "fixture-only.apps.googleusercontent.com";
const folderRecord = (id = "mypad_folder", extra = {}) => ({
  id,
  name: "MyPad",
  mimeType: "application/vnd.google-apps.folder",
  ownedByMe: true,
  trashed: false,
  capabilities: { canAddChildren: true },
  appProperties: { mypadRole: "pcps-mypad-standalone-exports-v1" },
  ...extra,
});
const content = Buffer.from("隔離教材：老師匯入後學生可讀取。");
const response = (data, status = 200, headers = {}) =>
  new Response(
    typeof data === "string" || Buffer.isBuffer(data)
      ? data
      : JSON.stringify(data),
    { status, headers },
  );
function harness(t, overrides = {}) {
  const f = fixture(t),
    auth = new Authentication(f.store, f.boards, vault),
    token = randomId(),
    studentToken = randomId();
  f.store.put(
    "session",
    hash(token),
    { identity: { ...teacher, authProvider: "ntpc" } },
    600000,
  );
  f.store.put("session", hash(studentToken), { identity: student }, 600000);
  const calls = [],
    uploaded = [],
    folders = [],
    uploads = [];
  const account = {
    displayName: "Google 教材教師",
    emailAddress: "drive-teacher@example.test",
    permissionId: "google-drive-identity",
  };
  let sequence = 0;
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (overrides.fetcher) {
      const result = await overrides.fetcher(url, options);
      if (result) return result;
    }
    const u = new URL(url);
    if (u.hostname === "oauth2.googleapis.com")
      return response({
        access_token: "MOCK_ACCESS_" + ++sequence,
        refresh_token: "MOCK_REFRESH",
        scope: DRIVE_SCOPE,
        expires_in: 3600,
      });
    if (u.pathname.endsWith("/about")) return response({ user: account });
    if (u.pathname === "/drive/v3/files") {
      if (options.method === "POST") {
        const folder = folderRecord(JSON.parse(options.body).name === "MyPad" ? "mypad_folder" : "backup_child", JSON.parse(options.body));
        folders.push(folder);
        return response(folder);
      }
      return response({ files: folders });
    }
    if (u.pathname === "/upload/drive/v3/files" && options.method === "POST") {
      uploads.push(JSON.parse(options.body));
      uploaded.length = 0;
      return response({}, 200, {
        location:
          "https://www.googleapis.com/upload/drive/v3/files?upload_id=fixture",
      });
    }
    if (u.pathname === "/upload/drive/v3/files" && options.method === "PUT") {
      uploaded.push(Buffer.from(options.body));
      return response({ id: "backup_file" });
    }
    if (u.pathname.endsWith("/backup_file")) {
      const all = Buffer.concat(uploaded);
      return response({
        id: "backup_file",
        size: String(all.length),
        sha256Checksum: hash(all),
        parents: uploads.at(-1)?.parents,
      });
    }
    if (u.pathname.endsWith("/doc/export"))
      return response("%PDF-1.4 fixture", 200);
    if (u.searchParams.get("alt") === "media") return response(content, 200);
    if (u.pathname.includes("/files/"))
      return response({
        id: u.pathname.split("/").pop(),
        name: "教材.txt",
        mimeType: u.pathname.endsWith("/doc")
          ? "application/vnd.google-apps.document"
          : "text/plain",
        size: String(content.length),
        md5Checksum: createHash("md5").update(content).digest("hex"),
        capabilities: { canDownload: true },
      });
    throw Error("Unexpected mock request");
  };
  const drive = new TeacherDrive(f.store, f.boards, auth, vault, {
    clientId,
    fetcher,
  });
  // fixture 的 store 清理先註冊，所以另用 before 關閉所有 callback；已結束的 listener 不持有資料庫。
  t.after(() => drive.close());
  function connect() {
    drive.save(teacher.sub, {
      clientId,
      connectionId: "connection-1",
      profile: {
        name: account.displayName,
        email: account.emailAddress,
        accountId: account.permissionId,
      },
      accessToken: "MOCK_ACCESS",
      refreshToken: "MOCK_REFRESH",
      expiresAt: Date.now() + 3600000,
    });
    f.store.put("teacher-drive-selection", hash(teacher.sub), [
      { fileId: "material" },
      { fileId: "doc" },
    ]);
  }
  return {
    ...f,
    auth,
    token,
    studentToken,
    drive,
    calls,
    uploaded,
    folders,
    uploads,
    account,
    connect,
  };
}

test("Drive only allows a course teacher; authorization must originate on the installed computer", async (t) => {
  const h = harness(t);
  assert.throws(() => h.drive.status(h.studentToken), /教師/);
  await assert.rejects(h.drive.begin(h.studentToken, { local: true }), /教師/);
  await assert.rejects(h.drive.begin(h.token, { local: false }), /老師電腦/);
  assert.deepEqual(h.auth.providers(), { ntpc: true });
  assert.equal(h.calls.length, 0);
});

test("Changing publisher client keeps courses and old grants but does not display a stale connected account", (t) => {
  const h = harness(t);
  h.connect();
  const boardsBefore = JSON.stringify(h.store.boards());
  const grantBefore = h.store.record("teacher-drive-grant", hash(teacher.sub));
  assert.equal(h.auth.session(h.token).identity.googleDriveAccount.email, h.account.emailAddress);
  const next = new TeacherDrive(h.store, h.boards, h.auth, vault, {
    clientId: "new-publisher.apps.googleusercontent.com",
  });
  t.after(() => next.close());
  assert.equal(next.status(h.token).account, null);
  assert.equal(h.auth.session(h.token).identity.googleDriveAccount, null);
  assert.equal(h.auth.session(h.token).identity.sub, teacher.sub);
  assert.equal(h.auth.session(h.token).identity.email, teacher.email);
  assert.equal(JSON.stringify(h.store.boards()), boardsBefore);
  assert.deepEqual(h.store.record("teacher-drive-grant", hash(teacher.sub)), grantBefore);
});

test("Unreadable saved Drive grant does not appear connected and fresh authorization repairs it", async (t) => {
  const h = harness(t);
  h.connect();
  const before = JSON.stringify(h.store.boards());
  h.store.put("teacher-drive-grant", hash(teacher.sub), "unreadable-old-grant");
  assert.equal(h.drive.status(h.token).connected, false);
  assert.equal(h.auth.session(h.token).identity.googleDriveAccount, null);
  const r = await h.drive.begin(h.token, { local: true });
  const authorize = new URL(r.url);
  const callback = new URL(authorize.searchParams.get("redirect_uri"));
  callback.search = new URLSearchParams({ state: authorize.searchParams.get("state"), code: "fixture" });
  assert.equal((await fetch(callback)).status, 200);
  assert.equal(h.drive.status(h.token).connected, true);
  assert.equal(h.drive.grant(teacher.sub).refreshToken, "MOCK_REFRESH");
  assert.equal(JSON.stringify(h.store.boards()), before);
});

test("Drive desktop PKCE callback rejects wrong state and repeated parameters, then saves only verified account", async (t) => {
  const h = harness(t),
    r = await h.drive.begin(h.token, { local: true, pick: true }),
    url = new URL(r.url);
  assert.equal(url.searchParams.get("scope"), DRIVE_SCOPE);
  assert.equal(url.searchParams.get("trigger_onepick"), "true");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  const callback = new URL(url.searchParams.get("redirect_uri"));
  assert.equal(callback.hostname, "127.0.0.1");
  callback.search = new URLSearchParams({ state: "wrong", code: "fixture" });
  assert.equal((await fetch(callback)).status, 400);
  assert.equal(h.calls.length, 0);
  callback.search = new URLSearchParams({
    state: url.searchParams.get("state"),
    code: "fixture",
    picked_file_ids: "material,doc",
  });
  const duplicate = new URL(callback);
  duplicate.searchParams.append("state", "wrong");
  assert.equal((await fetch(duplicate)).status, 400);
  assert.equal((await fetch(callback)).status, 200);
  const body = h.calls[0].options.body;
  assert.equal(
    createHash("sha256").update(body.get("code_verifier")).digest("base64url"),
    url.searchParams.get("code_challenge"),
  );
  assert.equal(body.has("client_secret"), false);
  assert.equal(h.drive.status(h.token).account.email, h.account.emailAddress);
  assert.equal(h.auth.session(h.token).identity.sub, teacher.sub);
  assert.equal(h.auth.session(h.token).identity.email, teacher.email); // 不更換權限信箱
  assert.equal(
    h.auth.session(h.token).identity.googleDriveAccount.email,
    h.account.emailAddress,
  );
  assert.equal(h.drive.status(h.token).selected.length, 2);
  assert.ok(!JSON.stringify(h.drive.status(h.token)).includes("MOCK_ACCESS"));
  assert.ok(
    !h.store
      .record("teacher-drive-grant", hash(teacher.sub))
      .includes("MOCK_REFRESH"),
  );
});

test("Google cancellation preserves prior Drive connection and original MyPad records", async (t) => {
  const h = harness(t);
  h.connect();
  const before = h.store.board("");
  const r = new URL((await h.drive.begin(h.token, { local: true })).url),
    cb = new URL(r.searchParams.get("redirect_uri"));
  cb.search = new URLSearchParams({
    state: r.searchParams.get("state"),
    error: "access_denied",
  });
  assert.equal((await fetch(cb)).status, 400);
  assert.equal(h.drive.grant(teacher.sub).connectionId, "connection-1");
  assert.deepEqual(h.store.board(""), before);
  assert.equal(h.calls.length, 0);
});

test("Missing Drive scope never replaces an existing account", async (t) => {
  const h = harness(t, {
    fetcher: async (url) =>
      url.includes("oauth2.googleapis.com")
        ? response({ access_token: "MOCK", expires_in: 3600, scope: "openid" })
        : null,
  });
  h.connect();
  const u = new URL((await h.drive.begin(h.token, { local: true })).url),
    cb = new URL(u.searchParams.get("redirect_uri"));
  cb.search = new URLSearchParams({
    state: u.searchParams.get("state"),
    code: "scope_missing",
  });
  assert.equal((await fetch(cb)).status, 400);
  assert.equal(h.drive.grant(teacher.sub).connectionId, "connection-1");
});

test("Selected Drive material is copied into local attachments and remains readable after disconnect", async (t) => {
  const h = harness(t);
  h.connect();
  await assert.rejects(
    h.drive.importMaterial(h.studentToken, "", {
      id: randomId(),
      fileId: "material",
    }),
    /老師/,
  );
  await assert.rejects(
    h.drive.importMaterial(h.token, "", {
      id: randomId(),
      fileId: "not_selected",
    }),
    /選檔/,
  );
  const id = randomId(),
    asset = await h.drive.importMaterial(h.token, "", {
      id,
      fileId: "material",
    });
  assert.equal(asset.mime, "text/plain");
  assert.deepEqual(
    await h.drive.importMaterial(h.token, "", { id, fileId: "material" }),
    asset,
  );
  const result = post(h.call, teacher, { attachmentIds: [asset.id] });
  const board = h.store.board("");
  const p = board.data.posts.find((p) =>
    p.attachments.some((a) => a.id === asset.id),
  );
  assert.ok(p);
  h.drive.disconnect(h.token);
  assert.equal(h.auth.session(h.token).identity.googleDriveAccount, null);
  const saved = h.call("getAttachment", [p.id, asset.id], student);
  assert.equal(
    Buffer.from(saved.base64, "base64").toString(),
    content.toString(),
  );
  assert.equal(h.store.board("").data.posts.length, 1);
});

test("Google native documents export as PDF, and truncated downloads never create local attachments", async (t) => {
  const h = harness(t);
  h.connect();
  const asset = await h.drive.importMaterial(h.token, "", {
    id: randomId(),
    fileId: "doc",
  });
  assert.equal(asset.mime, "application/pdf");
  assert.match(asset.name, /\.pdf$/);
  const broken = harness(t, {
    fetcher: async (url) =>
      url.includes("alt=media") ? response("truncated") : null,
  });
  broken.connect();
  await assert.rejects(
    broken.drive.importMaterial(broken.token, "", {
      id: randomId(),
      fileId: "material",
    }),
    /不完整/,
  );
  assert.equal(broken.store.board("").data.assets?.length || 0, 0);
});

test("Disconnect during download refuses late writes and does not restore credentials", async (t) => {
  let resume;
  const gate = new Promise((r) => {
    resume = r;
  });
  let arrived;
  const wait = new Promise((r) => {
    arrived = r;
  });
  const h = harness(t, {
    fetcher: async (url) => {
      if (url.includes("alt=media")) {
        arrived();
        await gate;
        return response(content);
      }
    },
  });
  h.connect();
  const work = h.drive.importMaterial(h.token, "", {
    id: randomId(),
    fileId: "material",
  });
  await wait;
  h.drive.disconnect(h.token);
  resume();
  await assert.rejects(work, /帳號已變更/);
  assert.equal(h.store.board("").data.assets?.length || 0, 0);
});

test("Expired access token refreshes once under concurrent calls; decrypted tokens never enter status", async (t) => {
  const h = harness(t);
  h.connect();
  const grant = h.drive.grant(teacher.sub);
  grant.expiresAt = 0;
  h.drive.save(teacher.sub, grant);
  const [a, b] = await Promise.all([
    h.drive.access(teacher.sub),
    h.drive.access(teacher.sub),
  ]);
  assert.equal(a.accessToken, b.accessToken);
  assert.equal(h.calls.length, 1);
  const second = new TeacherDrive(h.store, h.boards, h.auth, vault, {
    clientId,
  });
  assert.equal(second.status(h.token).account.email, h.account.emailAddress);
  assert.ok(!JSON.stringify(second.status(h.token)).includes("MOCK"));
});

test("ZIP upload verifies Google SHA-256, can restore courses and assets, and excludes all login credentials", async (t) => {
  const h = harness(t);
  h.connect();
  const a = await h.drive.importMaterial(h.token, "", {
    id: randomId(),
    fileId: "material",
  });
  post(h.call, teacher, { attachmentIds: [a.id] });
  const original = h.store.board("");
  const op = randomId();
  await h.drive.startBackup(h.token, op);
  await h.drive.jobs.get(teacher.sub);
  const status = h.drive.status(h.token).backup;
  assert.equal(status.status, "done");
  assert.equal(status.summary.posts, 1);
  assert.equal(status.sha256, hash(Buffer.concat(h.uploaded)));
  const parent = temporary(),
    zip = path.join(parent, "downloaded.zip");
  fs.writeFileSync(zip, Buffer.concat(h.uploaded));
  const restored = await prepareBackupZip(zip, parent);
  const db = new DatabaseSync(path.join(restored.stage, "mypad.sqlite"), {
    readOnly: true,
  });
  assert.equal(db.prepare("SELECT count(*) n FROM records").get().n, 0);
  assert.equal(
    db.prepare("SELECT data FROM boards WHERE id=''").get().data,
    JSON.stringify(original.data),
  );
  db.close();
  assert.ok(
    !fs
      .readFileSync(path.join(restored.stage, "mypad.sqlite"))
      .includes(Buffer.from("MOCK_REFRESH")),
  );
  discardStage(restored.stage, parent);
  assert.deepEqual(h.store.board(""), original);
  const before = h.uploaded.length;
  await h.drive.startBackup(h.token, op);
  assert.equal(h.uploaded.length, before);
});

test("Exports create an owned MyPad folder once, reuse it after restart, and record verified parents", async (t) => {
  const h = harness(t);
  h.connect();
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  let result = h.drive.status(h.token).backup;
  assert.equal(result.status, "done", result.message);
  assert.equal(result.folder.id, "backup_child");
  assert.deepEqual(h.folders[0].parents, ["root"]);
  const reloaded = new TeacherDrive(h.store, h.boards, h.auth, vault, {
    clientId,
    fetcher: h.drive.fetcher,
  });
  t.after(() => reloaded.close());
  await reloaded.startBackup(h.token, randomId());
  await reloaded.jobs.get(teacher.sub);
  result = reloaded.status(h.token).backup;
  assert.equal(result.status, "done", result.message);
  assert.equal(h.folders.length, 2);
  assert.deepEqual(h.folders[1].parents, ["mypad_folder"]);
  assert.equal(h.folders[1].name, "Server");
  assert.equal(h.uploads.length, 2);
  // 此替身刻意不立即將上傳結果加入搜尋索引，重新啟動後仍應接續編號。
  const first = h.uploads[0].name, second = h.uploads[1].name;
  assert.match(first, /^MyPad-\d{8}-1\.zip$/);
  if (second.slice(0, 14) === first.slice(0, 14))
    assert.equal(second, first.replace("-1.zip", "-2.zip"));
  assert.ok(
    h.uploads.every(
      (u) => u.parents.length === 1 && u.parents[0] === "backup_child",
    ),
  );
  assert.equal(
    h.calls.filter((c) => c.url.includes("oauth2.googleapis.com")).length,
    0,
  );
  assert.ok(
    h.calls
      .filter(
        (c) =>
          new URL(c.url).pathname === "/drive/v3/files" &&
          c.options.method !== "POST",
      )
      .every((c) =>
        new URL(c.url).searchParams.get("q").includes("'me' in owners"),
      ),
  );
});

test("Folder lookup skips shared, trashed, read-only and unrelated names, and paginates before creating", async (t) => {
  const h = harness(t, {
    fetcher: async (url, opts) => {
      const u = new URL(url);
      if (u.pathname !== "/drive/v3/files" || opts.method === "POST") return;
      if (!u.searchParams.get("pageToken"))
        return response({
          files: [
            folderRecord("shared", { ownedByMe: false }),
            folderRecord("trashed", { trashed: true }),
            folderRecord("readonly", {
              capabilities: { canAddChildren: false },
            }),
            folderRecord("unrelated", { appProperties: {} }),
          ],
          nextPageToken: "next",
        });
      return response({ files: [folderRecord("owned_second_page")] });
    },
  });
  h.connect();
  const folder = await h.drive.exportFolder(
    h.token,
    teacher,
    h.drive.grant(teacher.sub),
  );
  assert.equal(folder.id, "owned_second_page");
  assert.equal(h.folders.length, 0);
});

test("Concurrent exports share one folder creation and incomplete searches never upload", async (t) => {
  const h = harness(t);
  h.connect();
  const folders = await Promise.all(
    Array.from({ length: 3 }, () =>
      h.drive.exportFolder(h.token, teacher, h.drive.grant(teacher.sub)),
    ),
  );
  assert.equal(h.folders.length, 1);
  assert.ok(folders.every((f) => f.id === folders[0].id));
  const missing = harness(t, {
    fetcher: async (url, opts) =>
      new URL(url).pathname === "/drive/v3/files" && opts.method !== "POST"
        ? response({ files: [], incompleteSearch: true })
        : null,
  });
  missing.connect();
  await missing.drive.startBackup(missing.token, randomId());
  await missing.drive.jobs.get(teacher.sub);
  assert.equal(missing.drive.status(missing.token).backup.status, "error");
  assert.equal(missing.uploads.length, 0);
  assert.equal(missing.folders.length, 0);
});

test("An upload outside the verified teacher folder cannot be reported as successful", async (t) => {
  let h;
  h = harness(t, {
    fetcher: async (url) =>
      url.includes("/backup_file")
        ? response({
            id: "backup_file",
            size: String(Buffer.concat(h.uploaded).length),
            sha256Checksum: hash(Buffer.concat(h.uploaded)),
            parents: ["wrong_folder"],
          })
        : null,
  });
  h.connect();
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  const result = h.drive.status(h.token).backup;
  assert.equal(result.status, "error");
  assert.match(result.message, /資料夾/);
  assert.equal(result.url, undefined);
});

test("Picker retains required consent with verified email hint; only explicit switching requests account selection", async (t) => {
  const h = harness(t);
  h.store.setSetting("ntpcVerified:" + hash(teacher.sub), {
    name: "老師",
    email: "official@apps.ntpc.edu.tw",
  });
  let query = new URL((await h.drive.begin(h.token, { local: true })).url)
    .searchParams;
  assert.equal(query.get("login_hint"), "official@apps.ntpc.edu.tw");
  assert.equal(query.get("prompt"), "consent");
  h.connect();
  query = new URL(
    (await h.drive.begin(h.token, { local: true, pick: true })).url,
  ).searchParams;
  assert.equal(query.get("login_hint"), h.account.emailAddress);
  assert.equal(query.get("prompt"), "consent");
  assert.equal(query.get("trigger_onepick"), "true");
  query = new URL(
    (await h.drive.begin(h.token, { local: true, switchAccount: true })).url,
  ).searchParams;
  assert.equal(query.has("login_hint"), false);
  assert.equal(query.get("prompt"), "consent select_account");
  assert.equal(query.get("scope"), DRIVE_SCOPE);
});

test("Changing Drive account while compression runs cannot upload into the new account", async (t) => {
  const h = harness(t);
  h.connect();
  h.drive.exporter = async (_, target) => {
    fs.writeFileSync(target, "test");
    h.drive.save(teacher.sub, {
      ...h.drive.grant(teacher.sub),
      connectionId: "changed",
    });
    return {};
  };
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  assert.equal(h.drive.status(h.token).backup.status, "error");
  assert.equal(h.uploads.length, 0);
  assert.equal(h.folders.length, 0);
});

test("Missing Google checksum is verified by reading back the uploaded ZIP", async (t) => {
  let h;
  h = harness(t, {
    fetcher: async (url) => {
      if (!url.includes("/backup_file")) return null;
      const data = Buffer.concat(h.uploaded);
      return url.includes("alt=media")
        ? response(data)
        : response({
            id: "backup_file",
            size: String(data.length),
            parents: ["backup_child"],
          });
    },
  });
  h.connect();
  post(h.call);
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  assert.equal(h.drive.status(h.token).backup.status, "done");
  assert.ok(h.calls.some((c) => c.url.includes("/backup_file?alt=media")));
});

test("Multi-chunk backup accepts real HTTP 308 without following Location or forwarding its bearer", async (t) => {
  const payload = Buffer.alloc(9 * 1024 * 1024 + 7, 23),
    received = [];
  let forwarded = 0,
    total = 0;
  const endpoint = http.createServer(async (req, res) => {
    if (req.url !== "/resume") {
      forwarded++;
      res.writeHead(500);
      res.end();
      return;
    }
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const chunk = Buffer.concat(chunks);
    assert.equal(
      req.headers["content-range"],
      `bytes ${total}-${total + chunk.length - 1}/${payload.length}`,
    );
    received.push(chunk);
    total += chunk.length;
    if (total < payload.length) {
      res.writeHead(308, {
        Range: `bytes=0-${total - 1}`,
        Location: "/must-not-follow",
      });
      res.end();
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "backup_file" }));
    }
  });
  await new Promise((resolve) => endpoint.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        endpoint.close(resolve);
        endpoint.closeAllConnections();
      }),
  );
  const h = harness(t, {
    fetcher: async (url, options) => {
      if (url.includes("/upload/drive/v3/files") && options.method === "PUT") {
        // 使用真實 fetch 處理 308，避免 mock Response 掩蓋 redirect:error 的行為。
        return fetch(
          `http://127.0.0.1:${endpoint.address().port}/resume`,
          options,
        );
      }
      if (url.includes("/backup_file"))
        return response({
          id: "backup_file",
          size: String(total),
          sha256Checksum: hash(Buffer.concat(received)),
          parents: ["backup_child"],
        });
      return null;
    },
  });
  h.connect();
  h.drive.exporter = async (_, target) => {
    fs.writeFileSync(target, payload);
    return { boards: 1, posts: 0, files: 0 };
  };
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  assert.equal(h.drive.status(h.token).backup.status, "done");
  assert.equal(received.length, 3);
  assert.equal(total, payload.length);
  assert.equal(hash(Buffer.concat(received)), hash(payload));
  assert.equal(forwarded, 0);
  assert.ok(
    h.calls
      .filter((c) => c.options.method === "PUT")
      .every((c) => c.options.redirect === "manual"),
  );
});

test("Unexpected resumable ranges and non-upload 308 responses never report success", async (t) => {
  const h = harness(t, {
    fetcher: async (url, options) => {
      if (url.includes("/upload/drive/v3/files") && options.method === "PUT")
        return response("", 308, { range: "bytes=0-42" });
      if (url.includes("/files/unexpected"))
        return response("", 308, {
          location: "https://example.test/forbidden",
        });
      return null;
    },
  });
  h.connect();
  h.drive.exporter = async (_, target) => {
    fs.writeFileSync(target, Buffer.alloc(5 * 1024 * 1024));
    return { boards: 1, posts: 0, files: 0 };
  };
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  assert.equal(h.drive.status(h.token).backup.status, "error");
  assert.match(h.drive.status(h.token).backup.message, /上傳進度不一致/);
  await assert.rejects(
    h.drive.request(h.drive.grant(teacher.sub), "files/unexpected"),
    /Drive 無法完成/,
  );
  assert.equal(h.calls.at(-1).options.redirect, "error");
});

test("Only the installation owner can upload a whole-machine backup", async (t) => {
  const h = harness(t);
  h.connect();
  const board = h.store.board("");
  board.data.teachers = [{ sub: student.sub, name: student.name }];
  h.store.saveBoard(board);
  await assert.rejects(
    h.drive.startBackup(h.studentToken, randomId()),
    /擁有者/,
  );
});

test("Wrong cloud checksum is never reported as backup success", async (t) => {
  const h = harness(t, {
    fetcher: async (url) =>
      url.includes("/backup_file")
        ? response({
            id: "backup_file",
            size: "1",
            sha256Checksum: "incorrect",
            parents: ["backup_child"],
          })
        : null,
  });
  h.connect();
  post(h.call);
  await h.drive.startBackup(h.token, randomId());
  await h.drive.jobs.get(teacher.sub);
  assert.equal(h.drive.status(h.token).backup.status, "error");
  assert.equal(h.drive.status(h.token).backup.url, undefined);
});

test("A restart unlocks an interrupted backup without claiming cloud success", (t) => {
  const h = harness(t);
  h.connect();
  h.store.put("teacher-drive-backup", hash(teacher.sub), {
    operationId: randomId(),
    status: "running",
    message: "uploading",
  });
  const result = h.drive.status(h.token).backup;
  assert.equal(result.status, "error");
  assert.match(result.message, /中斷/);
  assert.equal(result.url, undefined);
});

test("Concurrent authorization clicks cannot create multiple pending listeners", async (t) => {
  const h = harness(t);
  const result = await Promise.allSettled([
    h.drive.begin(h.token, { local: true }),
    h.drive.begin(h.token, { local: true }),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(h.drive.pending.size, 1);
});

test("Closing during a download prevents late database writes", async (t) => {
  let resume, arrived;
  const gate = new Promise((r) => (resume = r)),
    ready = new Promise((r) => (arrived = r));
  const h = harness(t, {
    fetcher: async (url) => {
      if (url.includes("alt=media")) {
        arrived();
        await gate;
        return response(content);
      }
    },
  });
  h.connect();
  const task = h.drive.importMaterial(h.token, "", {
    id: randomId(),
    fileId: "material",
  });
  await ready;
  await h.drive.close();
  resume();
  await assert.rejects(task, /關閉/);
  assert.equal(h.store.board("").data.assets?.length || 0, 0);
});

test("Display separates current NTPC profile from authorized Google account without rewriting author identity", () => {
  const name = { textContent: "" },
    email = { textContent: "", hidden: false };
  const identity = {
    sub: "legacy-id",
    name: "舊名稱",
    email: "old@example.test",
    authProvider: "ntpc",
    loginProfile: { name: "新北教師", email: "ntpc@example.test" },
    googleDriveAccount: { name: "Google名", email: "drive@example.test" },
  };
  showAccountIdentity(name, email, identity);
  assert.equal(name.textContent, "新北教師");
  assert.match(email.textContent, /drive@example.test/);
  assert.match(email.textContent, /ntpc@example.test/);
  showAccountIdentity(name, email, { ...identity, googleDriveAccount: null });
  assert.equal(email.textContent, "ntpc@example.test");
  showAccountIdentity(name, email, null);
  assert.equal(email.hidden, true);
  assert.equal(email.textContent, "");
  assert.equal(identity.sub, "legacy-id");
});

test("Desktop configuration rejects web credentials and user tokens", () => {
  const directory = temporary(),
    file = path.join(directory, "drive-desktop.json");
  assert.equal(loadDriveClient(directory).clientId, "");
  fs.writeFileSync(
    file,
    JSON.stringify({ web: { client_id: clientId, client_secret: "FAKE" } }),
  );
  assert.throws(() => loadDriveClient(directory), /桌面應用程式/);
  fs.writeFileSync(
    file,
    JSON.stringify({
      installed: { client_id: clientId, refresh_token: "FAKE" },
    }),
  );
  assert.throws(() => loadDriveClient(directory), /登入權杖/);
  fs.writeFileSync(
    file,
    JSON.stringify({
      installed: { client_id: clientId, client_secret: "FAKE", project_id: 'pcps-test-project' },
    }),
  );
  assert.throws(() => loadDriveClient(directory), /板橋國小/);
  fs.writeFileSync(path.join(directory, 'school-google-project.json'), JSON.stringify({
    schema: 1, edition: 'pcps-mypad-standalone', maintainer: 'mypad@pcps.ntpc.edu.tw',
    projectId: 'pcps-test-project', clientId,
  }));
  assert.deepEqual(loadDriveClient(directory), {
    clientId,
    clientSecret: "FAKE",
  });
});

test("A closed and reopened SQLite database keeps NTPC courses and sealed Drive connection", async () => {
  const directory = temporary(),
    token = randomId();
  let store = new Store(directory),
    boards = new BoardService(store),
    auth = new Authentication(store, boards, vault);
  boards.initialize(teacher);
  store.put(
    "session",
    hash(token),
    { identity: { ...teacher, authProvider: "ntpc" } },
    600000,
  );
  let drive = new TeacherDrive(store, boards, auth, vault, { clientId });
  drive.save(teacher.sub, {
    clientId,
    connectionId: "reopen",
    profile: {
      name: "教材教師",
      email: "drive@example.test",
      accountId: "drive-id",
    },
    accessToken: "FAKE",
    refreshToken: "FAKE_REFRESH",
    expiresAt: Date.now() + 3600000,
  });
  const before = JSON.stringify(store.boards());
  await drive.close();
  store.close();
  store = new Store(directory);
  boards = new BoardService(store);
  auth = new Authentication(store, boards, vault);
  drive = new TeacherDrive(store, boards, auth, vault, { clientId });
  try {
    assert.equal(JSON.stringify(store.boards()), before);
    assert.equal(auth.session(token).identity.sub, teacher.sub);
    assert.equal(drive.status(token).account.email, "drive@example.test");
    assert.equal(drive.grant(teacher.sub).connectionId, "reopen");
  } finally {
    await drive.close();
    store.close();
  }
});

test("Taipei day starts at -1, counts across restarts and paginates past gaps without overwriting", async (t) => {
  const names = [],
    h = harness(t, {
      fetcher: async (url) => {
        const u = new URL(url);
        if (!u.searchParams.get("q")?.includes("name contains")) return;
        assert.match(u.searchParams.get("q"), /'my_folder' in parents/);
        const today = names.filter((name) =>
          u.searchParams.get("q").includes(name.slice(0, 14)),
        );
        return response(
          u.searchParams.has("pageToken")
            ? { files: today.slice(1).map((name) => ({ name })) }
            : {
                files: today.slice(0, 1).map((name) => ({ name })),
                nextPageToken: "more",
              },
        );
      },
    });
  h.connect();
  const name = (date, drive = h.drive) =>
    drive.nextBackupName(
      h.token,
      teacher,
      drive.grant(teacher.sub),
      { id: "my_folder" },
      date,
    );
  const morning = "2026-12-12T16:00:00Z";
  for (const number of [1, 2, 3]) {
    const current = await name(morning);
    assert.equal(current, "MyPad-20261213-" + number + ".zip");
    names.push(current);
  }
  names.push(
    "MyPad-20261213-12.zip",
    "MyPad-20261213-99.zip.txt",
    "MyPad-20261213-15-2.zip",
  );
  const reloaded = new TeacherDrive(h.store, h.boards, h.auth, vault, {
    clientId,
    fetcher: h.drive.fetcher,
  });
  t.after(() => reloaded.close());
  assert.equal(
    await name("2026-12-13T15:59:59Z", reloaded),
    "MyPad-20261213-13.zip",
  );
  assert.equal(
    await name("2026-12-13T16:00:00Z", reloaded),
    "MyPad-20261214-1.zip",
  );
});

test("Drive folder must be private and named MyPad; both editions can reuse an accessible backup folder", async (t) => {
  const otherRole = folderRecord().appProperties.mypadRole.startsWith("pcps-")
    ? "mypad-standalone-exports-v1"
    : "pcps-mypad-standalone-exports-v1";
  const h = harness(t);
  h.connect();
  h.folders.push(
    folderRecord("renamed", { name: "別的資料夾" }),
    folderRecord("public", { shared: true }),
    folderRecord("existing", { appProperties: { mypadRole: otherRole } }),
  );
  const folder = await h.drive.exportFolder(
    h.token,
    teacher,
    h.drive.grant(teacher.sub),
  );
  assert.equal(folder.id, "existing");
  assert.match(
    new URL(h.calls.at(-1).url).searchParams.get("q"),
    /'root' in parents/,
  );
});

test("Drive ZIP restore requires the local owner, a marked or explicitly picked file and verified bytes", async (t) => {
  let contents = Buffer.from("mock archive"),
    calls = 0;
  const meta = {
    id: "managed",
    name: "MyPad-完整備份-舊版.zip",
    mimeType: "application/zip",
    ownedByMe: true,
    size: String(contents.length),
    sha256Checksum: hash(contents),
    appProperties: { mypadBackup: "1" },
  };
  const h = harness(t, {
    fetcher: async (url) => {
      const u = new URL(url);
      if (u.pathname === "/drive/v3/files")
        return response({
          files: [
            meta,
            { ...meta, id: "hidden", trashed: true },
            { ...meta, id: "notmine", ownedByMe: false },
            { ...meta, id: "unmarked", appProperties: {} },
            { ...meta, id: "blocked", capabilities: { canDownload: false } },
            { ...meta, id: "notzip", name: "notes.txt" },
          ],
          nextPageToken: "page_2",
        });
      if (u.searchParams.get("alt") === "media") return response(contents);
      if (u.pathname.endsWith("/managed")) return response(meta);
      return response({ ...meta, id: "unmarked", appProperties: {} });
    },
  });
  h.connect();
  h.drive.restoreBackup = async () => {
    calls++;
  };
  const before = h.store.board("");
  const picked = { fileId: "managed", checksum: meta.sha256Checksum };
  assert.throws(
    () => h.drive.startRestore(h.studentToken, true, picked),
    /擁有者/,
  );
  assert.throws(() => h.drive.startRestore(h.token, false, picked), /教師電腦/);
  await assert.rejects(h.drive.listBackups(h.token, false), /教師電腦/);
  assert.throws(
    () => h.drive.startRestore(h.token, true, { fileId: "../other" }),
    /選擇/,
  );
  assert.equal(h.calls.length, 0);
  const list = await h.drive.listBackups(h.token, true);
  assert.deepEqual(
    list.files.map((f) => f.fileId),
    ["managed"],
  );
  assert.equal(list.nextPageToken, "page_2");
  const restore = async (input) => {
    h.drive.startRestore(h.token, true, input);
    assert.throws(() => h.drive.startRestore(h.token, true, input), /正在處理/);
    await h.drive.restoreTask;
    assert.equal(h.drive.imports.size, 0);
    return h.drive.status(h.token, true).restore;
  };
  assert.equal(
    (await restore({ ...picked, fileId: "unmarked" })).status,
    "error",
  );
  assert.equal((await restore({ ...picked, checksum: "bad" })).status, "error");
  assert.equal(h.calls.filter((c) => c.url.includes("alt=media")).length, 0);
  for (const bytes of [
    Buffer.from("mock ARCHIVE"),
    Buffer.from("small"),
    Buffer.alloc(123),
  ]) {
    contents = bytes;
    assert.equal((await restore(picked)).status, "error");
  }
  assert.equal(calls, 0);
  contents = Buffer.from("mock archive");
  assert.equal((await restore(picked)).status, "cancelled");
  assert.equal(calls, 1);
  assert.equal(h.drive.status(h.token, false).restore, null);
  assert.deepEqual(h.store.board(""), before);
});

test("Switching Drive accounts during a restore stops before desktop confirmation", async (t) => {
  const input = { fileId: "archive", checksum: hash(content) };
  let calls = 0;
  const h = harness(t, {
    fetcher: async (url) => {
      if (url.includes("alt=media")) {
        h.drive.disconnect(h.token);
        return response(content);
      }
      return response({
        id: input.fileId,
        name: "MyPad-20261213-1.zip",
        mimeType: "application/zip",
        ownedByMe: true,
        size: String(content.length),
        sha256Checksum: input.checksum,
        appProperties: { mypadBackup: "1" },
      });
    },
  });
  h.connect();
  h.drive.restoreBackup = async () => {
    calls++;
  };
  h.drive.startRestore(h.token, true, input);
  await h.drive.restoreTask;
  assert.equal(calls, 0);
  assert.equal(h.drive.restore.status, "error");
  assert.equal(h.drive.status(h.token, true).restore, null);
  assert.equal(h.drive.imports.size, 0);
});

test("Windows Drive uses the installed owner and the existing grant, never an IPC or web identity", async (t) => {
  const h = harness(t);
  const panel = new DesktopDrive(h.drive, () => {});
  h.connect();
  assert.deepEqual(panel.status(), { setup: "migration" });
  assert.throws(() => panel.list(h.account.emailAddress), /新北教師/);
  h.store.setSetting("identityLinks", { owner: { sub: teacher.sub, provider: "ntpc" } });
  assert.equal(panel.status().email, h.account.emailAddress);
  assert.equal(panel.status().ownerName, teacher.name);
  assert.equal(JSON.stringify(panel.status()).includes("MOCK_"), false);
  assert.throws(() => h.drive.status({ sessionKey: panel.sessionKey }, true));
  assert.throws(() => panel.list("changed@example.test"), /帳號已變更/);
  assert.equal(h.calls.length, 0);
  h.store.setSetting("owner", null);
  assert.deepEqual(panel.status(), { setup: "login" });
  await assert.rejects(panel.authorize(""), /新北教師/);
});

test("Windows Drive cancellation is isolated and a failed browser launch keeps the existing grant", async (t) => {
  const h = harness(t);
  h.store.setSetting("identityLinks", { owner: { sub: teacher.sub, provider: "ntpc" } });
  h.connect();
  const panel = new DesktopDrive(h.drive, () => { throw Error("blocked"); });
  await h.drive.begin(h.token, { local: true });
  panel.cancel();
  assert.equal(h.drive.status(h.token, true).pending.status, "waiting");
  assert.equal(panel.status().pending, null);
  await assert.rejects(panel.authorize(h.account.emailAddress), /無法開啟 Google 授權頁/);
  assert.equal(panel.status().pending, null);
  assert.equal(panel.status().email, h.account.emailAddress);
  assert.equal(h.drive.pending.size, 0);
  assert.equal(h.calls.length, 0);
});

import { boardBackup } from "../src/server/board-backup.mjs";

test("OPS-04 單板存入獨立 Drive 子資料夾，重送不重複，學生無權操作", async t => {
  const h = harness(t);
  h.connect();
  const request = { action: "save", scope: "board", id: randomId() };
  await assert.rejects(boardBackup(h.drive, h.studentToken, "", request));
  const saved = await boardBackup(h.drive, h.token, "", request);
  assert.equal(saved.cloud, true, saved.warning);
  assert.equal(h.folders[1].name, "Pad");
  const meta = h.uploads[0];
  assert.equal(meta.appProperties.mypadBoardBackup, "1");
  assert.equal(meta.appProperties.mypadBackup, undefined);
  assert.equal(meta.name, saved.name);
  assert.equal((await boardBackup(h.drive, h.token, "", request)).name, saved.name);
  assert.equal(h.uploads.length, 1);
});

test("整機前綴按班級及日期分別編號，保留原名、拒絕路徑",async t=>{
  const {backupDatePrefix}=await import("../src/server/drive-backups.mjs");
  assert.equal(backupDatePrefix(new Date("2026-12-22T16:00:01Z")," 612 "),"612-MyPad-20261223");
  const h=harness(t);
  h.connect();
  for(const bad of ["../612","a\\b","*?",".","a".repeat(41),123])
    await assert.rejects(h.drive.startBackup(h.token,randomId(),bad));
  const save=async label=>{
    const job=await h.drive.startBackup(h.token,randomId(),label);
    await h.drive.jobs.get(teacher.sub);
    assert.equal(job.status,"done",job.message);
    assert.equal(job.localName,h.uploads.at(-1).name);
    return job.localName;
  };
  const base=backupDatePrefix();
  assert.equal(await save(" 612 "),"612-"+base+"-1.zip");
  assert.equal(await save("613"),"613-"+base+"-1.zip");
  assert.equal(await save("612"),"612-"+base+"-2.zip");
  assert.equal(await save(" " ),base+"-1.zip");
  assert.equal(await save("自然(一)"),"自然(一)-"+base+"-1.zip");
});
