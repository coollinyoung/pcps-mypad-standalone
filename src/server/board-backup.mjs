/** 單板備份只讀目前看板。使用既有可攜式教師課程 ZIP，與整機 SQLite 還原器分開。 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import yazl from "yazl";
import { hash, randomId } from "./database.mjs";
import { backupDatePrefix } from "./drive-backups.mjs";
import { ensureSpace, discardStage } from "./backup-archive.mjs";
import { fail, isOwner } from "../web/core.js";

export function boardPrefix(title, date = new Date()) {
  const name = Array.from(String(title || "").normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim())
    .slice(0, 52).join("").replace(/[. ]+$/, "") || "看板";
  return name + backupDatePrefix(date).slice(6);
}

export const vaultPath = (directory, board = true) =>
  path.join(path.dirname(directory), "backups", path.basename(directory), "MyPad", board ? "看板備份" : "主機備份");

export async function keepCopy(directory, source, prefix, minimum, board) {
  const dest = vaultPath(directory, board);
  fs.mkdirSync(dest, { recursive: true });
  const names = fs.readdirSync(dest);
  let n = minimum;
  for (const file of names) {
    if (file.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) continue;
    const part = /^-(\d+)\.zip$/i.exec(file.slice(prefix.length));
    if (part) n = Math.max(n, Number(part[1]) + 1);
  }
  // 同磁碟硬連結具備排他建立語意。暫存檔移除後仍保留完整檔案。
  for (; Number.isSafeInteger(n); n++) {
    const name = prefix + "-" + n + ".zip";
    try {
      await fs.promises.link(source, path.join(dest, name));
      return name;
    } catch (error) {
      if (error.code === "EEXIST") continue;
      try {
        await fs.promises.copyFile(source, path.join(dest, name), fs.constants.COPYFILE_EXCL);
        return name;
      } catch (e) {
        if (e.code !== "EEXIST") throw Error("無法保存本機備份，請確認磁碟與資料夾權限。");
      }
    }
  }
  throw Error("備份序號已超出範圍。");
}

async function digest(file, method) {
  const h = createHash(method);
  for await (const bytes of fs.createReadStream(file)) h.update(bytes);
  return h.digest("hex");
}

export async function boardZip(boards, row, who, target) {
  const { manifest, exportId } = boards.teacherCourses.snapshot(row, who);
  const store = boards.store;
  try {
    ensureSpace(path.dirname(target), manifest.files.reduce((n, f) => n + f.size, 4000000));
    const entries = store.record("teacher-course-export", exportId).files;
    const paths = entries.map(e => store.filePath(e.fileId));
    for (const [i, file] of paths.entries()) {
      if (fs.statSync(file).size !== manifest.files[i].size) throw Error("附件大小有異動。");
      manifest.files[i].md5 = await digest(file, "md5");
    }
    const zip = new yazl.ZipFile();
    zip.on("error", e => zip.outputStream.destroy(e));
    paths.forEach((file, i) => zip.addFile(file, "files/" + manifest.files[i].key, { compress: false }));
    zip.addBuffer(Buffer.from(JSON.stringify(manifest)), "manifest.json", { compress: false });
    const write = pipeline(zip.outputStream, fs.createWriteStream(target, { flags: "wx" }));
    zip.end();
    await write;
    return { boards: 1, posts: row.data.posts.length, files: paths.length };
  } finally {
    store.remove("teacher-course-export", exportId);
  }
}

const pending = new WeakMap();
export async function boardBackup(drive, token, boardId, input) {
  const { boards, store } = drive;
  const authorize = () => {
    const who = drive.teacher(token, boardId);
    const row = boards.entry(boardId);
    if (!isOwner(row.data, who)) fail("FORBIDDEN", "僅看板擁有者可管理看板備份。");
    return { who, row };
  };
  const { who, row } = authorize();
  const key = hash(who.sub);
  if (input?.action === "list" || input?.action === "read") {
    const index = store.record("board-archives", key) || [];
    const folder = vaultPath(store.directory);
    const available = index.filter(item => {
      const stat = fs.lstatSync(path.join(folder, item.name), { throwIfNoEntry: false });
      return stat?.isFile() && stat.size === item.size;
    });
    if (input.action === "list") return { files: available };
    const item = available.find(f => f.id === input.id);
    const { offset } = input;
    if (!item || !Number.isSafeInteger(offset) || offset < 0 || offset >= item.size)
      fail("INVALID_FILE", "請重新選擇已保存的看板。");
    const file = path.join(folder, item.name);
    const bytes = Buffer.alloc(Math.min(4 * 1024 ** 2, item.size - offset));
    const fd = fs.openSync(file, "r");
    try {
      if (fs.readSync(fd, bytes, 0, bytes.length, offset) !== bytes.length)
        fail("INVALID_FILE", "讀取不完整，請重試。");
      return { base64: bytes.toString("base64") };
    } finally { fs.closeSync(fd); }
  }
  if (input?.action !== "save" || !/^[a-f0-9]{64}$/.test(input.id))
    fail("INVALID_INPUT", "請重新開啟看板備份。");
  const receipt = hash(JSON.stringify([boardId, who.sub, input.id]));
  const saved = store.record("board-archive-receipt", receipt);
  if (saved) return saved;
  if (pending.has(store)) fail("BACKUP_BUSY", "正在備份看板，請稍後重試。");
  const stage = fs.mkdtempSync(path.join(path.dirname(store.directory), ".mypad-board-"));
  const file = path.join(stage, "board.zip");
  const task = (async () => {
    const prefix = boardPrefix(row.data.title);
    const summary = await boardZip(boards, row, who, file);
    const expected = await digest(file, "sha256");
    const size = fs.statSync(file).size;
    let minimum = 1, folder, grant, warning = "尚未連接 Google Drive，僅保存本機。";
    const check = () => {
      if (authorize().who.sub !== who.sub || (grant && drive.grant(who.sub)?.connectionId !== grant.connectionId))
        fail("FORBIDDEN", "登入或雲端帳號已切換。");
    };
    try {
      if (drive.grant(who.sub)) {
        grant = await drive.access(who.sub);
        folder = await drive.vaultFolder(token, who, grant, boardId);
        const remote = await drive.nextBackupName(token, who, grant, folder, Date.now(), prefix, boardId);
        minimum = Number(remote.slice(prefix.length + 1, -4));
      }
    } catch {
      warning = "Drive 未能確認資料夾或序號，僅保存本機。";
      folder = null;
    }
    if (authorize().who.sub !== who.sub) fail("FORBIDDEN", "登入已變更。");
    const name = await keepCopy(store.directory, file, prefix, minimum, true);
    const result = { name, size, ...summary, warning, cloud: false };
    const index = store.record("board-archives", key) || [];
    store.put("board-archives", key, [{ name, size, id: randomId(), sha256: expected }, ...index].slice(0, 500));
    store.put("board-archive-receipt", receipt, result, 86400000);
    if (folder) {
      try {
        check();
        await drive.uploadZip(token, who, grant, { operationId: input.id }, () => {}, file,
          summary, folder, name, size, expected, boardId);
        result.cloud = true;
        result.warning = "";
      } catch {
        result.warning = "本機已保存，Drive 上傳或校驗未完成。請確認授權及空間。";
      }
    }
    store.put("board-archive-receipt", receipt, result, 86400000);
    return result;
  })();
  pending.set(store, task);
  try { return await task; }
  finally {
    pending.delete(store);
    discardStage(stage, path.dirname(store.directory));
  }
}
export const activeBoardBackup = store => pending.get(store);
