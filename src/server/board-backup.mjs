/** 單板備份重新核對所選看板的擁有權。使用既有可攜式教師課程 ZIP，與整機 SQLite 還原器分開。 */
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
  return name + backupDatePrefix(date).slice(5);
}

export const vaultPath = (directory, board = true) =>
  path.join(path.dirname(directory), "backups", path.basename(directory), "MyPad", board ? "Pad" : "Server");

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

// 只列出此身分透過本程式建立的私人單板 ZIP。舊資料夾的檔案沿用相同標記。
async function cloudPads(drive, token, who, input) {
  const grant = await drive.access(who.sub);
  const check = () => drive.assertCurrent(token, who.sub, grant.connectionId);
  const owner = hash(who.sub);
  const fields = "id,name,size,mimeType,ownedByMe,shared,trashed,appProperties,version";
  const valid = f => /^[\w-]{1,200}$/.test(f.id) && f.ownedByMe && !f.shared && !f.trashed &&
    f.mimeType === "application/zip" && f.appProperties?.mypadBoardBackup === "1" &&
    f.appProperties.teacher === owner && Number.isSafeInteger(+f.size) && +f.size > 0;
  const get = async resource => {
    check();
    const value = await (await drive.request(grant, resource)).json();
    check();
    return value;
  };
  if (input.action === "list") {
    const q = "trashed=false and 'me' in owners and appProperties has { key='mypadBoardBackup' and value='1' }" +
      " and appProperties has { key='teacher' and value='" + owner + "' }";
    const files = [];
    let pageToken = "";
    do {
      const params = new URLSearchParams({ q, fields: "nextPageToken,incompleteSearch,files(" + fields + ")",
        orderBy: "createdTime desc", pageSize: "100", ...(pageToken ? { pageToken } : {}) });
      const result = await get("files?" + params);
      if (result.incompleteSearch || (pageToken && result.nextPageToken === pageToken)) throw Error("Drive 清單不完整。");
      for (const f of result.files.filter(valid))
        files.push({ id: f.id, name: f.name, size: Number(f.size), version: f.version, source: "drive" });
      pageToken = result.nextPageToken;
    } while (pageToken);
    return files;
  }
  const { id, offset } = input;
  if (typeof id !== "string" || !/^[\w-]{1,200}$/.test(id)) fail("INVALID_FILE", "請重新選取看板備份。");
  const f = await get("files/" + id + "?fields=" + fields);
  if (!valid(f) || f.id !== id || f.version !== input.version ||
      !Number.isSafeInteger(offset) || offset < 0 || offset >= +f.size)
    fail("INVALID_FILE", "看板備份已變更或無權讀取。");
  const end = Math.min(+f.size, offset + 4 * 1024 ** 2) - 1;
  const res = await drive.request(grant, "files/" + id + "?alt=media", {
    headers: { Range: "bytes=" + offset + "-" + end }
  });
  if (res.status === 206 ? res.headers.get("content-range") !== "bytes " + offset + "-" + end + "/" + f.size
    : offset !== 0 || end + 1 !== +f.size) {
    await res.body?.cancel();
    fail("INVALID_FILE", "Drive 回傳的檔案範圍有誤。");
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  check();
  if (bytes.length !== end - offset + 1) fail("INVALID_FILE", "Drive 檔案不完整。");
  return { base64: bytes.toString("base64") };
}

const pending = new WeakMap();
export async function boardBackup(drive, token, boardId, input) {
  const { boards, store } = drive;
  if (input?.scope != null && input.scope !== "board") fail("INVALID_INPUT", "請使用整機備份入口。");
  if (input?.action === "list" || input?.action === "check" || input?.action === "read") {
    const who = drive.teacher(token);
    const index = store.record("board-archives", hash(who.sub)) || [];
    const folder = vaultPath(store.directory);
    const fileFor = item => path.join(item.pad ? folder : path.join(path.dirname(folder), "看板備份"), item.name);
    const available = index.filter(item => {
      if (path.basename(item.name) !== item.name || !/\.zip$/i.test(item.name)) return false;
      const stat = fs.lstatSync(fileFor(item), { throwIfNoEntry: false });
      return stat?.isFile() && stat.size === item.size;
    });
    if(input.action==="check"){
      let free=null,at=0;
      try{const stats=fs.statfsSync(store.directory);free=Math.floor(stats.bavail*stats.bsize/1048576);}catch{}
      for(const item of available){
        try{at=Math.max(at,fs.statSync(fileFor(item)).mtimeMs);}catch{}
      }
      return {at,free};
    }
    if (input.action === "list") {
      let remote = [], warning = "";
      try {
        if (drive.grant(who.sub)) remote = await cloudPads(drive, token, who, input);
      } catch { warning = "無法讀取 Drive 清單，仍可選擇本機 ZIP。"; }
      if (drive.teacher(token).sub !== who.sub) fail("FORBIDDEN", "登入已變更。");
      return { files: [...available, ...remote], warning };
    }
    if (input.source === "drive") return cloudPads(drive, token, who, input);
    const item = available.find(f => f.id === input.id);
    const { offset } = input;
    if (!item || !Number.isSafeInteger(offset) || offset < 0 || offset >= item.size)
      fail("INVALID_FILE", "請重新選擇已保存的看板。");
    const file = fileFor(item);
    if (!offset && item.sha256 && await digest(file, "sha256") !== item.sha256)
      fail("INVALID_FILE", "看板備份校驗失敗，未匯入。");
    if (drive.teacher(token).sub !== who.sub) fail("FORBIDDEN", "登入已變更。");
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
  if (Object.hasOwn(input, "boardId")) boardId = input.boardId;
  if (typeof boardId !== "string") fail("INVALID_INPUT", "請選擇看板。");
  const authorize = () => {
    const who = drive.teacher(token, boardId);
    const row = boards.entry(boardId);
    if (row.meta.purged || row.meta.status !== "ready" || !isOwner(row.data, who))
      fail("FORBIDDEN", "僅看板擁有者可管理看板備份。");
    return { who, row };
  };
  const { who, row } = authorize();
  const key = hash(who.sub);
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
    store.put("board-archives", key, [{ pad: true, name, size, id: randomId(), sha256: expected }, ...index].slice(0, 500));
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
