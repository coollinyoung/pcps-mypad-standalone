/** 隔離 Electron 視窗與 SQLite，模擬 Google 回應。只使用虛構課程和臨時目錄。 */
import { _electron as electron } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { Store, randomId } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
const root = fs.mkdtempSync(path.join(tmpdir(), "MyPad-DesktopDrive-"));
const home = path.join(root, "isolated"),
  data = path.join(home, "data");
const repo = path.resolve(".");
const env = { ...process.env, MYPAD_TEST_REPO: repo };
delete env.ELECTRON_RUN_AS_NODE;
const clientId = "test-desktop.apps.googleusercontent.com";
const resources = path.join(root, "resources");
fs.mkdirSync(resources);
fs.writeFileSync(
  path.join(resources, "drive-desktop.json"),
  JSON.stringify({
    installed: { client_id: clientId, project_id: "test-desktop" },
  }),
);
fs.writeFileSync(
  path.join(resources, "school-google-project.json"),
  JSON.stringify({
    schema: 1,
    edition: "pcps-mypad-standalone",
    maintainer: "mypad@pcps.ntpc.edu.tw",
    projectId: "test-desktop",
    clientId,
  }),
);
fs.mkdirSync(path.join(root, "dist"));
fs.copyFileSync("dist/index.html", path.join(root, "dist/index.html"));
const entry = path.join(root, "fixture.cjs");
fs.copyFileSync("tools/desktop-drive-fixture.cjs", entry);
const teacher = {
  sub: "ntpc:demo",
  name: "測試老師",
  email: "teacher@example.test",
};
const store = new Store(data),
  boards = new BoardService(store);
boards.initialize(teacher);
const call = (name, input) =>
  boards.call("", name, [input], teacher, "http://127.0.0.1");
const asset = call("uploadAttachment", {
  id: randomId(),
  name: "lesson.txt",
  mime: "text/plain",
  base64: Buffer.from("lesson").toString("base64"),
});
call("submitPost", {
  operationId: randomId(),
  sectionId: "share",
  title: "示範教材",
  body: "還原附件",
  attachmentIds: [asset.id],
});
const before = JSON.stringify(store.boards());
store.close();
let app;
try {
  app = await electron.launch({
    executablePath: createRequire(import.meta.url)("electron"),
    args: [entry, "--user-data-dir=" + home, "--test-random-port", "--manage"],
    env,
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(12000);
  const click = (id) => page.locator("#" + id).click();
  const text = (id, needle) =>
    page
      .locator("#" + id)
      .filter({ hasText: needle })
      .waitFor();
  const snap = async (name) => {
    await page.screenshot({
      path: "artifacts/desktop-drive-" + name + ".png",
      scale: "css",
    });
    await page.locator("#driveCard").screenshot({
      path: "artifacts/desktop-drive-card-" + name + ".png",
      scale: "css",
    });
  };
  const consent = async (pick = false, deny = false) => {
    const url = new URL(await app.evaluate(() => globalThis.lastUrl));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(
      url.searchParams.get("scope"),
      "https://www.googleapis.com/auth/drive.file",
    );
    assert.equal(url.searchParams.has("trigger_onepick"), pick);
    const cb = new URL(url.searchParams.get("redirect_uri"));
    assert.equal(cb.hostname, "127.0.0.1");
    cb.search = new URLSearchParams({
      state: url.searchParams.get("state"),
      ...(deny ? { error: "access_denied" } : { code: "fake" }),
      ...(pick ? { picked_file_ids: "manual" } : {}),
    });
    const reply = await fetch(cb, { redirect: "error" });
    assert.equal(reply.status, deny ? 400 : 200, await reply.text());
  };
  await page
    .locator("#dataDirectory")
    .filter({ hasText: data })
    .waitFor({ state: "attached" });
  await page.locator('[data-panel="storage"]').click();
  await text("driveBadge", "尚未授權");
  assert.equal(await page.locator("#driveImport").isVisible(), false);
  await snap("before");
  await click("driveAuthorize");
  await click("driveCancel");
  await text("driveBadge", "尚未授權");
  await click("driveAuthorize");
  await text("driveBadge", "等待 Google 回應");
  await consent(false, true);
  await text("driveStatus", "已取消 Google 授權");
  assert.equal(await page.locator("#driveExport").isVisible(), false);
  await click("driveAuthorize");
  await text("driveBadge", "等待 Google 回應");
  await consent();
  await text("driveAccount", "demo@example.test");
  await click("driveAuthorize");
  await text("driveBadge", "等待 Google 回應");
  assert.match(
    new URL(await app.evaluate(() => globalThis.lastUrl)).searchParams.get(
      "prompt",
    ),
    /select_account/,
  );
  await consent(false, true);
  await text("driveStatus", "已取消 Google 授權");
  await text("driveAccount", "demo@example.test");
  assert.equal(await page.locator("#driveExport").isEnabled(), true);
  await click("driveImport");
  await text("driveListStatus", "沒有找到");
  await click("driveImport");
  for (const index of [1, 2]) {
    await click("driveExport");
    await text(
      "driveStatus",
      new RegExp("MyPad-\\d{8}-" + index + "\\.zip.*SHA-256"),
    );
  }
  await click("driveFolder");
  assert.equal(
    await app.evaluate(() => globalThis.lastUrl),
    "https://drive.google.com/drive/folders/my_folder",
  );
  await snap("connected");
  await click("driveImport");
  await page.locator("#driveFiles button").first().waitFor();
  assert.equal(await page.locator("#driveFiles button").count(), 2);
  await snap("list");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(820, 620),
  );
  await page.waitForFunction(() => window.innerWidth <= 820);
  for (const id of ["driveCard", "driveChooser", "driveFiles"]) {
    assert.ok(
      await page
        .locator("#" + id)
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.getBoundingClientRect().right <=
              document.documentElement.clientWidth,
        ),
      id + " must fit the smallest Windows panel",
    );
  }
  await snap("compact");
  await click("drivePick");
  await text("driveBadge", "等待 Google 回應");
  await consent(true);
  await text("drivePicked", "舊教材.zip");
  await page.locator("#drivePicked button").click();
  await text("driveStatus", "已取消還原");
  const warn = await app.evaluate(() =>
    globalThis.dialogs.find((d) => d.type === "warning"),
  );
  assert.equal(warn.defaultId, 0);
  assert.equal(warn.cancelId, 0);
  assert.match(warn.detail, /1 個看板、1 篇貼文、1 份附件/);
  const live = new Store(data);
  assert.equal(JSON.stringify(live.boards()), before);
  const previous = live.board("");
  previous.data.title = "原有資料";
  live.saveBoard(previous);
  live.close();
  await click("driveImport");
  await app.evaluate(() => {
    globalThis.confirmRestore = true;
  });
  const done = app.waitForEvent("close", { timeout: 15000 });
  await page.locator("#driveFiles button").first().click();
  await done;
  app = null;
  assert.deepEqual(errors, []);
  assert.ok(fs.existsSync(path.join(home, "relaunch.txt")));
  const next = new Store(data);
  assert.equal(JSON.stringify(next.boards()), before);
  next.close();
  const old = new Store(
    path.join(
      home,
      fs.readdirSync(home).find((d) => d.startsWith("data-before-restore-")),
    ),
  );
  assert.equal(old.board("").data.title, "原有資料");
  old.close();
  assert.ok(!fs.readdirSync(home).some((d) => d.startsWith(".mypad-")));
  console.log(
    "PASS: desktop Drive authorize, cancel/denial/retry, account retained, -1/-2, folder, list, picker, cancel/confirm restore, old data retained",
  );
} finally {
  if (app) await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  if (
    path.dirname(root) === path.resolve(tmpdir()) &&
    path.basename(root).startsWith("MyPad-DesktopDrive-")
  )
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
