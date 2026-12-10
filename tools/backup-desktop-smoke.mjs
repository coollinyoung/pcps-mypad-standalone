/** 打包程式的 ZIP 按鈕與跨資料目錄還原測試。只使用新建虛構資料與隨機埠。 */
import { _electron as electron } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { Store, hash, randomId } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import {
  prepareBackupZip,
  discardStage,
} from "../src/server/backup-archive.mjs";
const root = fs.mkdtempSync(path.join(tmpdir(), "MyPad-zip-desktop-"));
const dataHome = path.join(root, "teacher"),
  data = path.join(dataHome, "data");
const identity = {
  sub: "ntpc:backup-teacher",
  email: "backup-teacher@example.test",
  name: "備份測試老師",
};
const store = new Store(data),
  service = new BoardService(store);
service.initialize(identity);
const attachment = service.call(
  "",
  "uploadAttachment",
  [
    {
      id: randomId(),
      name: "教材.txt",
      mime: "text/plain",
      base64: Buffer.from("完整搬移內容").toString("base64"),
    },
  ],
  identity,
);
service.call(
  "",
  "submitPost",
  [
    {
      operationId: randomId(),
      title: "還原教材",
      body: "保留資料",
      sectionId: "share",
      attachmentIds: [attachment.id],
    },
  ],
  identity,
);
const original = JSON.stringify(store.boards());
store.close();
const zip = path.join(root, "完整教學備份.zip");
const executablePath = path.resolve(
  process.argv[2] || "release/win-unpacked/PCPS MyPad.exe",
);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const launch = () =>
  electron.launch({
    executablePath,
    args: ["--user-data-dir=" + dataHome, "--test-random-port", "--manage"],
    env,
  });
let app = await launch();
try {
  let page = await app.firstWindow();
  await page
    .locator("#dataDirectory")
    .filter({ hasText: data })
    .waitFor({ state: "attached" });
  await page.locator('[data-panel="storage"]').click();
  await app.evaluate(
    ({ app, dialog, safeStorage }, input) => {
      globalThis.backupDialogs = [];
      globalThis.confirmRestore = false;
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: input.zip,
      });
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [input.zip],
      });
      dialog.showMessageBox = async (_window, options) => {
        globalThis.backupDialogs.push(options);
        return {
          response:
            options.type === "warning" ? Number(globalThis.confirmRestore) : 0,
        };
      };
      app.relaunch = () => {
        globalThis.relaunchRequested = true;
      };
    },
    { database: path.join(data, "mypad.sqlite"), email: identity.email, zip },
  );
  await page.locator("#backup").click();
  await page
    .locator("#message")
    .filter({ hasText: "備份完成" })
    .waitFor({ timeout: 60000 });
  assert.ok(fs.existsSync(zip));
  const ready = await prepareBackupZip(zip, root);
  assert.equal(ready.boards, 1);
  assert.equal(ready.posts, 1);
  assert.equal(ready.files, 1);
  discardStage(ready.stage, root);
  await page.locator("#restore").click();
  await page.locator("#message").filter({ hasText: "已取消還原" }).waitFor();
  const unchanged = new Store(data);
  assert.equal(JSON.stringify(unchanged.boards()), original);
  // 改動目的端，再確認真正還原，不只是重新讀取同一份資料。
  const changed = unchanged.board("");
  changed.data.title = "還原前本機課程";
  unchanged.saveBoard(changed);
  const beforeRestore = JSON.stringify(unchanged.boards());
  unchanged.close();
  const dialogs = await app.evaluate(() => globalThis.backupDialogs);
  assert.equal(dialogs[0].defaultId, 0);
  assert.equal(dialogs[0].cancelId, 0);
  assert.match(dialogs[0].detail, /1 個看板、1 篇貼文、1 份附件/);
  // 文件截圖僅將檔案路徑改為教學範例，功能和測試仍使用上面的真實隔離檔案。
  await page.evaluate(() => {
    document.getElementById("dataDirectory").textContent =
      "C:\\Users\\Teacher\\AppData\\Roaming\\PCPS MyPad\\data";
    document.getElementById("message").textContent =
      "備份完成：1 個看板、1 篇貼文、1 份附件／背景。";
  });
  await page.screenshot({
    path: "artifacts/ntpc-only-desktop-backup.png",
    fullPage: true,
  });
  await app.evaluate(() => {
    globalThis.confirmRestore = true;
  });
  const exited = new Promise((resolve) => app.process().once("exit", resolve));
  await page.locator("#restore").click();
  await exited;
  app = await launch();
  page = await app.firstWindow();
  await page
    .locator("#dataDirectory")
    .filter({ hasText: data })
    .waitFor({ state: "attached" });
  const state = await page.evaluate(() => window.desktop.state());
  assert.equal(state.ready, true);
  assert.equal(state.owner.sub, identity.sub);
  const restored = new Store(data);
  assert.equal(JSON.stringify(restored.boards()), original);
  const asset = restored.board("").data.assets[0];
  assert.equal(restored.readFile(asset.fileId).toString(), "完整搬移內容");
  restored.close();
  const oldFolder = fs
    .readdirSync(dataHome)
    .find((n) => n.startsWith("data-before-restore-"));
  assert.ok(oldFolder);
  const old = new Store(path.join(dataHome, oldFolder));
  assert.equal(JSON.stringify(old.boards()), beforeRestore);
  old.close();
  const result = {
    passed: true,
    packagedZipExport: true,
    cancelPreservedData: true,
    confirmedRestore: true,
    restarted: true,
    restoredNtpcOwnerPreserved: true,
    originalDataRetained: true,
    attachmentSha256: hash(Buffer.from("完整搬移內容")),
  };
  fs.writeFileSync(
    "artifacts/ntpc-only-backup-desktop-result.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await app
    .evaluate(({ app }) => {
      app.isQuitting = true;
    })
    .catch(() => {});
  await app.close().catch(() => {});
}
