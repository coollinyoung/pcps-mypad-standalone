/** 真人 Drive 驗收的隔離啟動器：只複製資料快照，不覆寫原安裝；不製造真人 session。 */
import fs from "node:fs";
import path from "node:path";
import { _electron as electron } from "playwright";
import { Store, hash, fileHash } from "../src/server/database.mjs";
const root = path.resolve("artifacts");
const previous = JSON.parse(
  fs.readFileSync(path.join(root, "ntpc-only-current.json"), "utf8"),
);
const priorRun = process.argv.includes("--resume")
  ? JSON.parse(
      fs.readFileSync(path.join(root, "teacher-drive-current.json"), "utf8"),
    )
  : null;
const directory =
  priorRun?.root || fs.mkdtempSync(path.join(root, "teacher-drive-live-"));
if (!priorRun) {
  const original = new Store(path.join(previous.root, "data"));
  const baseline = {
  source: original.directory,
  boards:
    original.store?.boards ||
    original.boards().map((b) => ({ id: b.id, hash: hash(JSON.stringify(b)) })),
  files: original.db
    .prepare("SELECT * FROM files ORDER BY id")
    .all()
    .map((f) => ({ ...f, actual: fileHash(original.filePath(f.id)) })),
  };
  original.backup(path.join(directory, "data"));
  fs.unlinkSync(path.join(directory, "data", "backup.json"));
  fs.writeFileSync(
    path.join(directory, "baseline.json"),
    JSON.stringify(baseline, null, 2),
  );
  original.close();
}
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
// 打包程式使用同一隔離資料與固定連接埠，檢查更新後 session／授權／教材保存。
const packagedArg = process.argv.find((value) => value.startsWith("--executable="));
const executablePath = path.resolve(packagedArg ? packagedArg.slice(13) : "node_modules/electron/dist/electron.exe");
const app = await electron.launch({
  executablePath,
  args: [
    ...(packagedArg ? [] : [path.resolve(".")]),
    "--user-data-dir=" + directory,
    priorRun
      ? "--test-fixed-port=" + new URL(priorRun.localUrl).port
      : "--test-random-port",
    "--manage",
  ],
  env,
});
const panel = await app.firstWindow();
await panel.locator("#openBoard").waitFor();
const state = await panel.evaluate(() => window.desktop.state());
const info = {
  root: directory,
  localUrl: state.localUrl,
  shareUrl: state.shareUrl,
  homeUrl: state.shareUrl + "?view=home",
  sourceRoot: previous.root,
  executablePath,
};
fs.writeFileSync(
  path.join(root, "teacher-drive-current.json"),
  JSON.stringify(info, null, 2),
);
console.log(
  JSON.stringify({
    homeUrl: info.homeUrl,
    localHome: state.localUrl + "?view=home",
    directory,
  }),
);
const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
await new Promise((resolve) => app.on("close", resolve));
