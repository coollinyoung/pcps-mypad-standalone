/**
 * Windows 版的持久化邊界。SQLite 是資料的唯一來源，附件以不含使用者輸入的
 * 隨機檔名保存在 files/。每筆業務操作必須在同步交易內完成，不能跨 await。
 * WAL + FULL 確保回覆 saved 之前資料已提交；HTTP 連線中斷不會撤回已提交資料。
 */
import { DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  copyFileSync,
  openSync,
  closeSync,
  readSync,
  writeSync,
  fsyncSync,
  existsSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";

export const randomId = () => randomBytes(32).toString("hex");
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const md5 = (value) => createHash("md5").update(value).digest("hex");
/** 固定 1 MiB 緩衝區核對檔案，避免備份大型附件時把整份檔案載入記憶體。 */
export function fileHash(file,algorithm="sha256") {
  const digest = createHash(algorithm),
    buffer = Buffer.allocUnsafe(1024 * 1024);
  const fd = openSync(file, "r");
  try {
    let count;
    while ((count = readSync(fd, buffer, 0, buffer.length, null)))
      digest.update(buffer.subarray(0, count));
    return digest.digest("hex");
  } finally {
    closeSync(fd);
  }
}
export class Store {
  constructor(directory) {
    this.directory = path.resolve(directory);
    this.filesDirectory = path.join(this.directory, "files");
    mkdirSync(this.filesDirectory, { recursive: true });
    this.db = new DatabaseSync(path.join(this.directory, "mypad.sqlite"));
    if (this.db.prepare("PRAGMA user_version").get().user_version > 1) {
      this.db.close();
      throw Error("此資料庫來自較新的 MyPad，請先更新程式。");
    }
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, data TEXT NOT NULL, meta TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, size INTEGER NOT NULL, sha256 TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, expires INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(kind,id));
      CREATE TABLE IF NOT EXISTS profiles (email TEXT PRIMARY KEY, name TEXT NOT NULL);
      PRAGMA user_version=1;`);
  }
  transaction(work) {
    // 先取得寫入權，再讀取要更新的看板。work 必須同步完成，否則 Promise 返回時可能尚未寫完資料。
    // SQLite 回滾只影響資料表，實體附件的中斷復原由 appendFile 自行處理。
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      if (value?.then) throw Error("資料交易不得包含非同步操作");
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  setting(key, fallback = null) {
    const r = this.db
      .prepare("SELECT value FROM settings WHERE key=?")
      .get(key);
    return r ? JSON.parse(r.value) : fallback;
  }
  setSetting(key, value) {
    this.db
      .prepare(
        "INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(key, JSON.stringify(value));
  }
  board(id = "") {
    // 空字串是預設看板的有效 ID。每次讀回 JSON 都產生獨立物件，修改後必須明確呼叫 saveBoard。
    const row = this.db.prepare("SELECT * FROM boards WHERE id=?").get(id);
    return row
      ? { id, data: JSON.parse(row.data), meta: JSON.parse(row.meta) }
      : null;
  }
  boards() {
    return this.db
      .prepare("SELECT * FROM boards")
      .all()
      .map((r) => ({
        id: r.id,
        data: JSON.parse(r.data),
        meta: JSON.parse(r.meta),
      }));
  }
  // 一次替換 data 與 meta。要先在同一交易中讀取最新資料，切勿以瀏覽器先前看到的快照直接更新整列。
  saveBoard({ id, data, meta }) {
    this.db
      .prepare(
        "INSERT INTO boards VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,meta=excluded.meta",
      )
      .run(id, JSON.stringify(data), JSON.stringify(meta));
  }
  record(kind, id) {
    // 到期資料即使尚未被 prune 清除也不能使用。expires 為零時代表這筆紀錄沒有倒數期限。
    const r = this.db
      .prepare("SELECT value,expires FROM records WHERE kind=? AND id=?")
      .get(kind, id);
    return r && (!r.expires || r.expires > Date.now())
      ? JSON.parse(r.value)
      : null;
  }
  put(kind, id, value, ttl = 0) {
    this.db
      .prepare(
        "INSERT INTO records VALUES (?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET value=excluded.value,expires=excluded.expires",
      )
      .run(kind, id, JSON.stringify(value), ttl ? Date.now() + ttl : 0);
  }
  remove(kind, id) {
    this.db.prepare("DELETE FROM records WHERE kind=? AND id=?").run(kind, id);
  }
  prune() {
    this.db
      .prepare("DELETE FROM records WHERE expires>0 AND expires<?")
      .run(Date.now());
  }
  profile(identity) {
    if (identity.emailVerified !== false && identity.email && identity.name)
      this.db
        .prepare(
          "INSERT INTO profiles VALUES (?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name",
        )
        .run(identity.email.toLowerCase(), identity.name);
  }
  profiles() {
    return Object.fromEntries(
      this.db
        .prepare("SELECT * FROM profiles")
        .all()
        .map((r) => [r.email, r.name]),
    );
  }
  filePath(id, part = false) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error("無效的附件識別碼");
    return path.join(this.filesDirectory, id + (part ? ".part" : ".bin"));
  }
  file(id) {
    return this.db.prepare("SELECT * FROM files WHERE id=?").get(id);
  }
  readFile(id) {
    const meta = this.file(id);
    if (!meta) throw Error("找不到附件");
    const bytes = readFileSync(this.filePath(id));
    if (bytes.length !== meta.size) throw Error("附件大小不完整");
    return bytes;
  }
  /** 下載大附件只讀所需區段，避免每下載 4 MB 都把整份 100 MB 載入記憶體。 */
  readRange(id, offset, length) {
    const meta = this.file(id);
    if (
      !meta ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset >= meta.size ||
      statSync(this.filePath(id)).size !== meta.size
    )
      throw Error("附件範圍或大小不完整");
    const bytes = Buffer.alloc(Math.min(length, meta.size - offset)),
      fd = openSync(this.filePath(id), "r");
    try {
      let n = 0;
      while (n < bytes.length) {
        const read = readSync(fd, bytes, n, bytes.length - n, offset + n);
        if (!read) throw Error("附件未完整讀取");
        n += read;
      }
    } finally {
      closeSync(fd);
    }
    return bytes;
  }
  saveFile(bytes, id = randomId()) {
    const temp = this.filePath(id, true),
      dest = this.filePath(id);
    writeFileSync(temp, bytes);
    const fd = openSync(temp, "r+");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, dest);
    this.db
      .prepare(
        "INSERT INTO files VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET size=excluded.size,sha256=excluded.sha256",
      )
      .run(id, bytes.length, hash(bytes));
    return id;
  }
  copyFile(id) {
    const source=this.file(id),next=randomId(),target=this.filePath(next);
    copyFileSync(this.filePath(id),target);
    if(fileHash(target)!==source.sha256)throw Error('來源附件校驗失敗');
    this.db.prepare("INSERT INTO files VALUES (?,?,?)").run(next,source.size,source.sha256);
    return next;
  }
  // 重送只讀原來的一個區塊，不將整個影音讀進記憶體。
  block(file,offset,length){
    const fd=openSync(file,"r"), bytes=Buffer.alloc(length);
    try{ if(readSync(fd,bytes,0,length,offset)!==length)throw Error('附件長度不符'); return bytes; }
    finally{closeSync(fd)}

  }
  /** 續傳以資料庫記錄的 offset 為準。已收到的區塊必須逐位元相同才接受重送。 */
  appendFile(id, offset, bytes, expectedOffset, size, checksum) {
    // offset 是這段資料聲稱的起點，expectedOffset 是已確認的進度。重送舊區段時比對內容，避免再次附加。
    // 傳輸端校驗與 files 表保存的 SHA-256 用途不同，變更時要一併檢查看板上傳流程。
    const dest = this.filePath(id, true);
    // 若檔案改名完成、SQLite 提交前斷電，重試時從已校驗的 .bin 補回索引。
    // 不把「已移動檔案但尚未記錄完成」誤判成空的新檔，避免截斷最後一段。
    const complete = this.filePath(id);
    if (existsSync(complete)) {
      if(statSync(complete).size!==size || fileHash(complete,'md5')!==checksum ||
         !this.block(complete,offset,bytes.length).equals(bytes))throw Error("已保存附件校驗失敗");
      this.db.prepare("INSERT INTO files VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET size=excluded.size,sha256=excluded.sha256")
        .run(id,size,fileHash(complete));
      return {offset:size,done:true};

    }
    if (offset < expectedOffset) {
      const previous = this.block(dest,offset,bytes.length);
      if (!previous.equals(bytes) || offset + bytes.length > expectedOffset)
        throw Error("重送區塊內容不同");
      return { offset: expectedOffset, done: false };
    }
    if (
      offset !== expectedOffset ||
      !bytes.length ||
      offset + bytes.length > size
    )
      throw Error("附件區塊順序不正確");
    const fd = openSync(dest, existsSync(dest) ? "r+" : "w+");
    try {
      writeSync(fd, bytes, 0, bytes.length, offset);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    const next = offset + bytes.length;
    if (next === size) {
      if(statSync(dest).size!==size || fileHash(dest,'md5')!==checksum)
        throw Error("附件校驗失敗，請重新上傳");
      const sha=fileHash(dest);
      renameSync(dest,complete);
      this.db.prepare("INSERT INTO files VALUES (?,?,?)").run(id,size,sha);

    }
    return { offset: next, done: next === size };
  }
  /** 備份不包含 Google 密鑰、session 或登入 token，另一台電腦還原後需重新登入。 */
  backup(destination) {
    // 從一致快照建立可攜副本。移除工作階段、授權及未完成匯入的動作只能作用在備份資料庫。
    mkdirSync(destination, { recursive: true });
    const dbPath = path.join(destination, "mypad.sqlite");
    if (existsSync(dbPath)) throw Error("請選擇新的備份目錄");
    this.db.exec(`VACUUM INTO '${dbPath.replaceAll("'", "''")}'`);
    const backupDb = new DatabaseSync(dbPath);
    let entries;
    try {
      // 必須清除 SQLite 空閒頁中的舊密鑰，不能只讓 SQL 查不到該筆資料。
      backupDb.exec(
        "PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM records; DELETE FROM settings WHERE key IN ('google','firebase','googleLoginMode','vaultKey','shareOrigin');",
      );
      // 尚未完成的匯入與上傳不算教材；備份保留所有已確認保存的看板與附件。
      for (const row of backupDb.prepare("SELECT * FROM boards").all()) {
        if (JSON.parse(row.meta).status === "preparing") {
          backupDb.prepare("DELETE FROM boards WHERE id=?").run(row.id);
          continue;
        }
        const data = JSON.parse(row.data);
        data.assets = (data.assets || []).filter((a) => a.status === "ready");
        backupDb
          .prepare("UPDATE boards SET data=? WHERE id=?")
          .run(JSON.stringify(data), row.id);
      }
      // 附件清單與資料庫使用同一個快照，匯出期間新增的資料留待下一次備份。
      entries = backupDb.prepare("SELECT * FROM files ORDER BY id").all();
      backupDb.exec("VACUUM");
    } finally {
      backupDb.close();
    }
    mkdirSync(path.join(destination, "files"), { recursive: true });
    for (const row of entries) {
      const source = this.filePath(row.id);
      const target = path.join(destination, "files", row.id + ".bin");
      copyFileSync(source, target);
      if (statSync(target).size !== row.size || fileHash(target) !== row.sha256)
        throw Error("備份時附件完整性檢查失敗");
    }
    writeFileSync(
      path.join(destination, "backup.json"),
      JSON.stringify(
        {
          // 與原版共用資料格式；產品及更新識別另由安裝器／更新器隔離。
          format: "mypad-standalone-backup",
          version: 1,
          createdAt: new Date().toISOString(),
          databaseSha256: fileHash(dbPath),
          files: entries,
        },
        null,
        2,
      ),
    );
    return { folder: destination, files: entries.length };
  }
  close() {
    this.db.close();
  }
}
