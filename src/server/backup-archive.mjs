/**
 * 整機教材搬移：先建立 SQLite 一致快照，再串流壓成 ZIP（自動支援 ZIP64）。
 * 匯入只解到全新暫存目錄，驗證通過與教師確認之前，不碰目前教學資料。
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { DatabaseSync } from "node:sqlite";
import yazl from "yazl";
import yauzl from "yauzl";
import { Store, randomId } from "./database.mjs";
import { validateBackup } from "./backup.mjs";

const reserve = 64 * 1024 * 1024;
export function availableBytes(directory) {
  const stat = fs.statfsSync(directory);
  return stat.bavail * stat.bsize;
}
export function ensureSpace(directory, bytes) {
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 0 ||
    bytes + reserve > availableBytes(directory)
  )
    throw Error("磁碟空間不足，請騰出空間或選擇其他磁碟後重試。");
}
export function isWithin(parent, target) {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  return (
    !relative ||
    (!relative.startsWith(".." + path.sep) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}
/** 只移除我們以 mkdtemp 建立、且確實位在指定父目錄內的工作目錄。 */
export function discardStage(stage, parent) {
  if (
    path.dirname(path.resolve(stage)) !== path.resolve(parent) ||
    !path.basename(stage).startsWith(".mypad-")
  )
    throw Error("無效的備份暫存目錄");
  fs.rmSync(stage, { recursive: true, force: true });
}
export async function exportBackupZip(
  directory,
  destination,
  progress = () => {},
) {
  // 備份清單負責描述資料庫與各附件。外層 ZIP 的雜湊只能驗證運送過程，不能取代內部逐檔核對。
  directory = path.resolve(directory);
  destination = path.resolve(destination);
  if (isWithin(directory, destination))
    throw Error("請將備份 ZIP 存到 MyPad 資料目錄以外。");
  const parent = path.dirname(destination);
  const stage = fs.mkdtempSync(path.join(parent, ".mypad-export-"));
  const snapshot = path.join(stage, "snapshot"),
    partial = path.join(stage, "backup.zip");
  let store;
  try {
    store = new Store(directory);
    const total =
      store.db.prepare("SELECT coalesce(sum(size),0) AS n FROM files").get().n +
      fs.statSync(path.join(directory, "mypad.sqlite")).size +
      (fs.existsSync(path.join(directory, "mypad.sqlite-wal"))
        ? fs.statSync(path.join(directory, "mypad.sqlite-wal")).size
        : 0);
    // 快照與 ZIP 同時存在，預留兩份資料與 SQLite 整理空間。
    ensureSpace(parent, total * 3);
    progress("正在建立資料庫快照、複製附件並核對完整性…");
    store.backup(snapshot);
    store.close();
    store = null;
    const manifest = validateBackup(snapshot);
    progress("完整性檢查通過，正在壓縮 ZIP…");
    const zip = new yazl.ZipFile();
    zip.on("error", (error) => zip.outputStream.destroy(error));
    const output = pipeline(
      zip.outputStream,
      fs.createWriteStream(partial, { flags: "wx" }),
    );
    // 先安裝管線錯誤處理，再加入檔案；yazl 逐一開檔，不一次讀進記憶體。
    zip.addFile(path.join(snapshot, "backup.json"), "backup.json");
    zip.addFile(path.join(snapshot, "mypad.sqlite"), "mypad.sqlite");
    zip.addEmptyDirectory("files/");
    for (const file of manifest.files)
      zip.addFile(
        path.join(snapshot, "files", file.id + ".bin"),
        "files/" + file.id + ".bin",
      );
    zip.end();
    await output;
    const fd = fs.openSync(partial, "r+");
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    // 同磁碟更名：未完成的檔案不會冒充成功備份，也不會先刪除既有備份。
    fs.renameSync(partial, destination);
    return {
      file: destination,
      bytes: fs.statSync(destination).size,
      ...manifest.summary,
    };
  } finally {
    store?.close();
    discardStage(stage, parent);
  }
}

/** 只接受備份所需的固定路徑，不接受 ../、絕對路徑、連結、加密或重複 ZIP 項目。 */
// 先在正式目錄旁的暫存區解壓並驗證。這個階段即使取消或空間不足，也不應切換使用中的資料庫。
export async function prepareBackupZip(source, parent, progress = () => {}) {
  parent = path.resolve(parent);
  const stage = fs.mkdtempSync(path.join(parent, ".mypad-import-"));
  let zip;
  try {
    progress("正在檢查 ZIP 結構與可用磁碟空間…");
    zip = await yauzl.openPromise(source, {
      strictFileNames: true,
      validateEntrySizes: true,
      autoClose: false,
    });
    const seen = new Set(),
      entries = [];
    let total = 0;
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName,
        type = (entry.externalFileAttributes >>> 16) & 0o170000;
      if (
        !(
          name === "backup.json" ||
          name === "mypad.sqlite" ||
          name === "files/" ||
          /^files\/[a-f0-9]{64}\.bin$/.test(name)
        ) ||
        seen.has(name) ||
        entry.isEncrypted() ||
        ![0, 8].includes(entry.compressionMethod) ||
        (type && type !== (name === "files/" ? 0o040000 : 0o100000))
      )
        throw Error("ZIP 含有不支援、重複或不安全的檔案。");
      if (
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize < 0 ||
        (name === "backup.json" && entry.uncompressedSize > 32 * 1024 * 1024) ||
        (name === "files/" && entry.uncompressedSize !== 0)
      )
        throw Error("ZIP 檔案大小不正確。");
      seen.add(name);
      entries.push(entry);
      total += entry.uncompressedSize;
      if (entries.length > 100003) throw Error("備份檔案數量超出支援範圍。");
      ensureSpace(parent, total);
    }
    if (!seen.has("backup.json") || !seen.has("mypad.sqlite"))
      throw Error(
        "不是 MyPad 完整備份 ZIP，請選擇「匯出完整備份 ZIP」產生的檔案。",
      );
    fs.mkdirSync(path.join(stage, "files"));
    let done = 0;
    for (const entry of entries) {
      if (entry.fileName === "files/") continue;
      progress(
        `正在解開備份 ${++done} / ${entries.length - Number(seen.has("files/"))}…`,
      );
      await pipeline(
        await zip.openReadStreamPromise(entry),
        fs.createWriteStream(path.join(stage, entry.fileName), { flags: "wx" }),
      );
    }
    zip.close();
    zip = null;
    progress("正在核對 SQLite 與所有附件的 SHA-256…");
    const manifest = validateBackup(stage);
    return { stage, ...manifest.summary };
  } catch (error) {
    zip?.close();
    discardStage(stage, parent);
    throw error;
  }
}

/** 舊版資料夾備份仍可匯入；先驗證來源，再複製並重新驗證，避免半途變動。 */
export function prepareBackupFolder(source, parent) {
  const manifest = validateBackup(source);
  const total =
    manifest.files.reduce((n, f) => n + f.size, 0) +
    fs.statSync(path.join(source, "mypad.sqlite")).size;
  ensureSpace(parent, total);
  const stage = fs.mkdtempSync(path.join(parent, ".mypad-import-"));
  try {
    fs.cpSync(source, stage, { recursive: true, dereference: false });
    return { stage, ...validateBackup(stage).summary };
  } catch (error) {
    discardStage(stage, parent);
    throw error;
  }
}

/** 僅沿用目的電腦的憑證；不從備份移植 Windows DPAPI 或任何登入 session。 */
export function preserveLocalConfiguration(
  stage,
  localSettings,
  teacherEmail,
  ownerEmail,
) {
  // 課程可以隨備份還原，目的電腦的本機設定需保留。改寫的是驗證完的暫存副本。
  if (
    teacherEmail &&
    teacherEmail.toLowerCase() !== String(ownerEmail).toLowerCase()
  )
    throw Error(
      "此備份屬於另一位教師。請在同一授課教師帳號設定的電腦還原；分享給其他老師請用課程分享包。",
    );
  const db = new DatabaseSync(path.join(stage, "mypad.sqlite"));
  try {
    db.exec("PRAGMA trusted_schema=OFF; BEGIN IMMEDIATE");
    for (const key of ["google", "firebase", "googleLoginMode", "vaultKey", "shareOrigin"]) {
      if (localSettings[key] != null)
        db.prepare("INSERT OR REPLACE INTO settings VALUES (?,?)").run(
          key,
          JSON.stringify(localSettings[key]),
        );
    }
    db.exec("COMMIT");
  } finally {
    db.close();
  }
  // 清單只用於攜帶備份；加入目的電腦設定後不再是可分送的備份快照。
  fs.unlinkSync(path.join(stage, "backup.json"));
}

/** 呼叫端必須先關閉資料庫與 HTTP 服務。兩次同磁碟更名，失敗時把舊資料放回原位。 */
export function activateBackup(stage, directory, rename = fs.renameSync) {
  // 舊目錄先改名保留。若第二次更名失敗，仍要能把舊目錄放回，呼叫端不得預先清除它。
  if (
    path.dirname(path.resolve(stage)) !==
      path.dirname(path.resolve(directory)) ||
    !path.basename(stage).startsWith(".mypad-import-")
  )
    throw Error("還原暫存位置不正確");
  const previous =
    directory + "-before-restore-" + Date.now() + "-" + randomId().slice(0, 8);
  rename(directory, previous);
  try {
    rename(stage, directory);
  } catch (error) {
    rename(previous, directory);
    throw error;
  }
  return previous;
}
