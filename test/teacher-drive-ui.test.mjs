/** 真實 Chrome + 獨立 SQLite，Google 回應是明確測試替身；不代表真人授權已通過。 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { startServer } from "../src/server/server.mjs";
import { hash, randomId, md5 } from "../src/server/database.mjs";
import { temporary, vault, teacher, student } from "./helpers.mjs";
import {
  prepareBackupZip,
  discardStage,
} from "../src/server/backup-archive.mjs";
import { DRIVE_SCOPE } from "../src/server/teacher-drive.mjs";

test("browser: NTPC identity, Drive consent/picker, imported post, backup, reload and student access", async (t) => {
  const material = Buffer.from("Drive 教材測試副本：學生不需要 Google 授權。"),
    uploaded = [],
    folders = [];
  let backupParents, uploadedMeta;
  const checks = [];
  const zipInfo = () => ({
    ...uploadedMeta,
    id: "zip_backup",
    ownedByMe: true,
    trashed: false,
    createdTime: "2026-12-13T01:02:03Z",
    size: String(Buffer.concat(uploaded).length),
    sha256Checksum: hash(Buffer.concat(uploaded)),
  });
  const reply = (body, headers = {}) =>
    new Response(Buffer.isBuffer(body) ? body : JSON.stringify(body), {
      headers,
    });
  const fetcher = async (url, options) => {
    const u = new URL(url);
    if (u.hostname === "oauth2.googleapis.com")
      return reply({
        access_token: "FAKE_ACCESS",
        refresh_token: "FAKE_REFRESH",
        expires_in: 3600,
        scope: DRIVE_SCOPE,
      });
    if (u.pathname.endsWith("/about"))
      return reply({
        user: {
          displayName: "教材用 Google 老師",
          emailAddress: "drive@example.test",
          permissionId: "test-drive-account",
        },
      });
    if (u.pathname === "/drive/v3/files") {
      if (options.method === "POST") {
        const folder = {
          ...JSON.parse(options.body),
          id: folders.length ? "child_backup" : "my_drive_folder",
          ownedByMe: true,
          capabilities: { canAddChildren: true },
        };
        folders.push(folder);
        return reply(folder);
      }
      if (u.searchParams.get("q").includes("mypadBackup"))
        return reply({ files: uploadedMeta ? [zipInfo()] : [] });
      if (u.searchParams.get("q").includes("name contains"))
        return reply({ files: uploadedMeta ? [uploadedMeta] : [] });
      return reply({ files: folders });
    }
    if (u.pathname === "/upload/drive/v3/files") {
      if (options.method === "POST") {
        uploadedMeta = JSON.parse(options.body);
        backupParents = uploadedMeta.parents;
        uploaded.length = 0;
        return reply(
          {},
          {
            location:
              "https://www.googleapis.com/upload/drive/v3/files?upload_id=test",
          },
        );
      }
      uploaded.push(Buffer.from(options.body));
      return reply({ id: "zip_backup" });
    }
    if (
      u.pathname.endsWith("/zip_backup") ||
      u.pathname.endsWith("/picked_zip")
    ) {
      if (u.searchParams.get("alt") === "media")
        return reply(Buffer.concat(uploaded));
      return reply(
        u.pathname.endsWith("/zip_backup")
          ? zipInfo()
          : {
              ...zipInfo(),
              name: "舊教材.zip",
              id: "picked_zip",
              appProperties: {},
            },
      );
    }
    if (u.searchParams.get("alt") === "media") return reply(material);
    if (u.pathname.endsWith("/lesson"))
      return reply({
        id: "lesson",
        name: "Drive 課堂教材.txt",
        mimeType: "text/plain",
        size: String(material.length),
        md5Checksum: md5(material),
        capabilities: { canDownload: true },
      });
    throw Error("Unexpected fake Google request");
  };
  const service = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
    driveOptions: {
      clientId: "fake-ui.apps.googleusercontent.com",
      fetcher,
      async restoreBackup({ source, file, check, discard }) {
        const parent = path.dirname(source);
        const staged = await prepareBackupZip(source, parent);
        check();
        checks.push([file.fileId, staged.posts, staged.files]);
        discardStage(staged.stage, parent);
        discard(); // 模擬教師在桌面看過摘要後按取消。
        return null;
      },
    },
  });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(async () => {
    await browser.close();
    await service.close();
  });
  service.boards.initialize(teacher);
  const call = (name, args = [], who = teacher) =>
    service.boards.call("", name, args, who, service.localUrl);
  call("joinClass", [service.store.board("").meta.joinCode], student);
  call("submitPost", [
    {
      operationId: randomId(),
      title: "原有課程資料",
      body: "更新不可改動",
      sectionId: "share",
    },
  ]);
  const original = structuredClone(service.store.board("").data.posts[0]);
  service.store.setSetting("ntpcVerified:" + hash(teacher.sub), {
    name: "新北登入老師",
    email: "ntpc@example.test",
    school: "測試學校",
  });
  async function context(identity) {
    const c = await browser.newContext({
        viewport: { width: 1366, height: 950 },
      }),
      token = randomId();
    c.setDefaultTimeout(15000);
    service.store.put(
      "session",
      hash(token),
      { identity: { ...identity, authProvider: "ntpc" } },
      600000,
    );
    await c.addInitScript(
      ({ token, identity }) =>
        sessionStorage.setItem(
          "mypad:session",
          JSON.stringify({ token, identity }),
        ),
      { token, identity },
    );
    return { c, token };
  }
  const { c } = await context(teacher),
    page = await c.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 在本測試中攔截外部頁面；不呼叫、操作或偽造正式 Google 登入。
  await c.route("https://accounts.google.com/**", async (route) => {
    const u = new URL(route.request().url()),
      cb = new URL(u.searchParams.get("redirect_uri"));
    cb.search = new URLSearchParams({
      state: u.searchParams.get("state"),
      code: "fake-code",
      ...(u.searchParams.has("trigger_onepick")
        ? {
            picked_file_ids:
              u.searchParams.get("allow_multiple") === "false"
                ? "picked_zip"
                : "lesson",
          }
        : {}),
    });
    await route.fulfill({
      contentType: "text/html;charset=utf-8",
      body: `<h1>測試替身，非 Google</h1><a id="fake-consent" href="${cb.href.replaceAll("&", "&amp;")}">模擬允許並選取</a>`,
    });
  });
  async function fakeConsent(button) {
    const wait = page.waitForEvent("popup");
    await page.locator(button).click();
    const popup = await wait;
    await popup.locator("#fake-consent").click();
    await popup.getByText("請關閉這個分頁", { exact: false }).waitFor();
    await popup.close();
  }
  await page.goto(service.localUrl + "?view=home");
  await page.locator("#homeTeacherDrive:not([hidden])").waitFor();
  assert.equal(await page.locator("#accountName").innerText(), "新北登入老師");
  await page.locator("#homeDriveSetup:not([hidden])").waitFor();
  assert.equal(await page.locator("#homeDriveBackups").isVisible(), false);
  await fakeConsent("#homeDriveAuthorize");
  await page.waitForFunction(() =>
    document
      .querySelector("#teacherDriveAccount")
      .textContent.includes("drive@example.test"),
  );
  assert.match(
    await page.locator("#accountEmail").textContent(),
    /ntpc@example.test/,
  );
  assert.match(
    await page.locator("#accountEmail").textContent(),
    /drive@example.test/,
  );
  fs.mkdirSync("artifacts", { recursive: true });
  assert.ok(await page.locator("#teacherDriveImport").isEnabled());
  assert.ok(await page.locator("#teacherDriveBackup").isEnabled());
  await page.screenshot({ path: "artifacts/teacher-drive-connected-ui.png" });
  await page.locator("#teacherDriveClose").click();
  assert.equal(await page.locator("#homeDriveSetup").isVisible(), false);
  await page.reload();
  await page.locator("#homeTeacherDrive:not([hidden])").waitFor();
  await page.waitForTimeout(400);
  assert.equal(await page.locator("#homeDriveSetup").isVisible(), false);
  await page.locator("#homeDriveImport").waitFor();
  assert.ok(await page.locator("#homeDriveExport").isVisible());
  await page.locator("#homeDriveImport").click();
  await page.getByText("尚未找到 MyPad 自動備份", { exact: false }).waitFor();
  assert.equal(folders.length, 0);
  await page.locator("#teacherDriveClose").click();
  assert.equal(c.pages().length, 1); // 重整不另開 Google 授權視窗。
  await page.goto(service.localUrl + "?view=board");
  await page.locator("#newPostButton").click();
  await page.locator("#postTitle").fill("匯入的 Drive 教材");
  await page.locator("#postBody").fill("本機保存，學生直接閱讀。");
  await page.locator("#driveMaterialTool").click();
  await fakeConsent("#teacherDrivePick");
  await page.locator("#teacherDriveFiles button").click();
  await page.getByText("教材已保存到老師電腦", { exact: false }).waitFor();
  assert.match(await page.locator("#teacherDriveFiles").innerText(), /已加入/);
  await page.screenshot({ path: "artifacts/teacher-drive-import-ui.png" });
  await page.locator("#teacherDriveClose").click();
  await page.locator("#postForm").evaluate((f) => f.requestSubmit());
  await page
    .getByRole("heading", { name: "匯入的 Drive 教材", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "匯入的 Drive 教材", exact: true })
    .waitFor();
  assert.match(
    await page.locator("#accountEmail").textContent(),
    /drive@example.test/,
  );
  const board = service.store.board(""),
    imported = board.data.posts.find((p) => p.title === "匯入的 Drive 教材");
  assert.equal(imported.attachments.length, 1);
  assert.equal(imported.attachments[0].name, "Drive 課堂教材.txt");
  assert.deepEqual(
    board.data.posts.find((p) => p.id === original.id),
    original,
  );
  await page.locator("#menuButton").click();
  await page.locator("#teacherDriveButton").click();
  await page.locator("#padOptions").waitFor();
  assert.equal(await page.locator("#padOptions .pad-choice button:visible").count(), 2);
  assert.doesNotMatch(await page.locator("#padOptions").innerText(), /整機|Server|主機|全部看板/);
  assert.ok(await page.isHidden("#teacherDriveDialog"));
  await page.locator("#padOptions form button").click();
  await page.goto(service.localUrl + "?view=home");
  await page.locator("#homePadMenu").click();
  assert.ok(await page.isVisible("#padOptions"));
  assert.ok(await page.isHidden("#teacherDriveDialog"));
  await page.locator("#padOptions form button").click();
  await page.locator("#homeTeacherDrive").click();
  await page.locator("#teacherDriveBackup").click();
  await page.locator("#teacherDriveBackupLink:not([hidden])").waitFor();
  assert.equal(
    await page.locator("#teacherDriveFolderLink").getAttribute("href"),
    "https://drive.google.com/drive/folders/child_backup",
  );
  assert.deepEqual(backupParents, ["child_backup"]);
  assert.ok(Buffer.concat(uploaded).length > 0);
  assert.match(
    await page.locator("#teacherDriveBackupStatus").innerText(),
    /SHA-256/,
  );
  await page.screenshot({ path: "artifacts/teacher-drive-backup-ui.png" });
  assert.match(uploadedMeta.name, /^MyPad-\d{8}-1\.zip$/);
  await page.locator("#teacherDriveImport").click();
  await page.locator("#teacherDriveBackupFiles button").waitFor();
  assert.ok(
    (await page.locator("#teacherDriveBackupFiles").innerText()).includes(
      uploadedMeta.name,
    ),
  );
  await page.screenshot({ path: "artifacts/teacher-drive-restore-ui.png" });
  await page.locator("#teacherDriveBackupFiles button").click();
  const waitCancelled = () =>
    page.waitForFunction(() =>
      document
        .querySelector("#teacherDriveRestoreStatus")
        .textContent.includes("已取消還原"),
    );
  await waitCancelled();
  assert.deepEqual(checks, [["zip_backup", 2, 1]]);
  await page.locator("#teacherDriveImport").click();
  await fakeConsent("#teacherDriveBackupPicker");
  await page.getByText("舊教材.zip", { exact: false }).waitFor();
  await page.locator("#teacherDriveSelectedBackups button").click();
  await waitCancelled();
  assert.deepEqual(checks.at(-1), ["picked_zip", 2, 1]);
  assert.deepEqual(service.store.board(""), board);
  // 再由首頁執行第二次匯出，兩個入口共用同一個日期編號和私人資料夾。
  const firstName = uploadedMeta.name;
  await page.locator("#teacherDriveClose").click();
  await page.goto(service.localUrl + "?view=home");
  await page.locator("#homeDriveExport").waitFor();
  await page.screenshot({ path: "artifacts/teacher-drive-home-ui.png" });
  await page.locator("#homeDriveExport").click();
  await page.waitForFunction((first) => {
    const text = document.querySelector(
      "#teacherDriveBackupStatus",
    ).textContent;
    return text.includes("SHA-256") && !text.includes(first);
  }, firstName);
  if (uploadedMeta.name.slice(0, 14) === firstName.slice(0, 14)) {
    assert.equal(uploadedMeta.name, firstName.replace("-1.zip", "-2.zip"));
  } else {
    assert.match(uploadedMeta.name, /^MyPad-\d{8}-1\.zip$/);
  }
  assert.equal(folders.length, 2);
  assert.equal(folders[1].name, "Server");
  assert.deepEqual(folders[1].parents, ["my_drive_folder"]);
  assert.deepEqual(backupParents, ["child_backup"]);
  await page.locator("#teacherDriveDisconnect").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#teacherDriveAccount").textContent ===
      "尚未連接 Google Drive",
  );
  assert.equal(await page.locator("#teacherDriveBackups").isVisible(), false);
  await page.waitForFunction(
    () =>
      !document
        .querySelector("#accountEmail")
        .textContent.includes("drive@example.test"),
  );
  await page.locator("#teacherDriveClose").click();
  assert.equal(await page.locator("#homeDriveBackups").isVisible(), false);
  await page.goto(service.localUrl + "?view=board");
  await page
    .getByRole("heading", { name: "匯入的 Drive 教材", exact: true })
    .waitFor();
  const { c: sc, token: st } = await context(student),
    sp = await sc.newPage();
  await sp.goto(service.localUrl + "?view=home");
  await sp.locator("#homeGrid .home-card").first().waitFor();
  assert.equal(await sp.locator("#homeTeacherDrive").isVisible(), false);
  assert.equal(await sp.locator("#homeDriveSetup").isVisible(), false);
  assert.equal(await sp.locator("#homeDriveBackups").isVisible(), false);
  await sp.goto(service.localUrl + "?view=board");
  await sp
    .getByRole("heading", { name: "匯入的 Drive 教材", exact: true })
    .waitFor();
  await sp.locator("#newPostButton").click();
  assert.equal(await sp.locator("#driveMaterialTool").isVisible(), false);
  const downloaded = await sp.evaluate(
    async ({ token, postId, assetId }) => {
      async function rpc(name, ...args) {
        return (
          await fetch("/api/rpc", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-MyPad-Request": "1",
            },
            body: JSON.stringify({ boardId: "", name, args: [token, ...args] }),
          })
        ).json();
      }
      return {
        attachment: await rpc("getAttachment", postId, assetId),
        denied: await rpc("getTeacherDrive"),
      };
    },
    { token: st, postId: imported.id, assetId: imported.attachments[0].id },
  );
  assert.equal(downloaded.attachment.ok, true);
  assert.equal(
    Buffer.from(downloaded.attachment.value.base64, "base64").toString(),
    material.toString(),
  );
  assert.equal(downloaded.denied.ok, false);
  assert.deepEqual(
    service.store.board("").data.posts.find((p) => p.id === original.id),
    original,
  );
  assert.deepEqual(errors, []);
});
