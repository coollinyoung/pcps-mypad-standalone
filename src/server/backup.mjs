/** 還原前的只讀檢查。校驗值用於偵測損壞；請只匯入自己保管的完整備份。 */
import { readFileSync, lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileHash, hash } from "./database.mjs";

function ordinary(file, directory = false) {
  const stat = lstatSync(file);
  if (
    stat.isSymbolicLink() ||
    !(directory ? stat.isDirectory() : stat.isFile())
  )
    throw Error("備份不能包含連結或特殊檔案");
  return stat;
}
export function validateBackup(directory) {
  // 先檢查檔案型態與清單，再以唯讀方式核對資料庫和附件。單靠 ZIP 解壓成功無法證明資料可還原。
  ordinary(directory, true);
  for (const name of readdirSync(directory)) {
    if (!["mypad.sqlite", "backup.json", "files"].includes(name))
      throw Error("備份含有不支援的檔案");
    ordinary(path.join(directory, name), name === "files");
  }
  const manifestPath = path.join(directory, "backup.json");
  if (ordinary(manifestPath).size > 32 * 1024 * 1024)
    throw Error("備份清單過大");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (
    // ZIP 是可攜式資料協定，品牌分版不得改名；校方版仍可匯入原版完整備份。
    manifest.format !== "mypad-standalone-backup" ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.files) ||
    manifest.files.length > 100000 ||
    !/^[a-f0-9]{64}$/.test(manifest.databaseSha256)
  )
    throw Error("備份格式不正確");
  const dbPath = path.join(directory, "mypad.sqlite");
  ordinary(dbPath);
  if (fileHash(dbPath) !== manifest.databaseSha256)
    throw Error("備份資料庫校驗失敗");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let summary;
  try {
    db.exec("PRAGMA trusted_schema=OFF");
    if (db.prepare("PRAGMA user_version").get().user_version !== 1)
      throw Error("備份資料庫版本不相容，請更新 MyPad。");
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("資料庫完整性檢查失敗");
    // 不執行匯入資料庫自帶的 trigger / view，也不接受偽造的資料表結構。
    const schema = {
      settings: ["key", "value"],
      boards: ["id", "data", "meta"],
      files: ["id", "size", "sha256"],
      records: ["kind", "id", "value", "expires"],
      profiles: ["email", "name"],
    };
    const objects = db
      .prepare(
        "SELECT type,name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'",
      )
      .all();
    if (
      objects.some(
        (o) => o.type !== "table" || !Object.hasOwn(schema, o.name),
      ) ||
      objects.length !== 5
    )
      throw Error("備份資料庫結構不相容");
    for (const [table, columns] of Object.entries(schema)) {
      if (
        JSON.stringify(
          db
            .prepare(`PRAGMA table_info(${table})`)
            .all()
            .map((c) => c.name),
        ) !== JSON.stringify(columns)
      )
        throw Error("備份資料表結構不相容");
    }
    if (
      db.prepare("SELECT count(*) AS n FROM records").get().n ||
      db
        .prepare(
          "SELECT count(*) AS n FROM settings WHERE key IN ('google','firebase','googleLoginMode','vaultKey','shareOrigin')",
        )
        .get().n
    )
      throw Error("備份不應含登入憑證，請使用完整備份功能重新匯出");
    const files = db.prepare("SELECT * FROM files ORDER BY id").all();
    const listed = manifest.files
      .map((f) => ({ id: f.id, size: f.size, sha256: f.sha256 }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (JSON.stringify(files) !== JSON.stringify(listed))
      throw Error("附件索引與資料庫不一致");
    for (const row of files) {
      if (
        !/^[a-f0-9]{64}$/.test(row.id) ||
        !/^[a-f0-9]{64}$/.test(row.sha256) ||
        !Number.isSafeInteger(row.size) ||
        row.size < 0
      )
        throw Error("附件索引不正確");
      const file = path.join(directory, "files", row.id + ".bin");
      if (ordinary(file).size !== row.size || fileHash(file) !== row.sha256)
        throw Error("附件校驗失敗");
    }
    ordinary(path.join(directory, "files"), true);
    const allowed = new Set(files.map((f) => f.id + ".bin"));
    for (const name of readdirSync(path.join(directory, "files")))
      if (!allowed.has(name)) throw Error("備份有未知附件");
    let comments=0,posts = 0,
      boards = 0;
    for (const row of db.prepare("SELECT data,meta FROM boards").all()) {
      const data = JSON.parse(row.data),
        meta = JSON.parse(row.meta);
      if (
        !data ||
        !Array.isArray(data.posts) ||
        !meta ||
        meta.status === "preparing"
      )
        throw Error("看板資料不完整");
      boards++;
      posts += data.posts.length;
      for(const post of data.posts) comments+=Array.isArray(post?.comments)?post.comments.length:0;
    }
    if (!boards) throw Error("備份沒有可還原的看板");
    const owner = db
      .prepare("SELECT value FROM settings WHERE key='owner'")
      .get();
    const ownerIdentity = owner ? JSON.parse(owner.value) : null;
    const identityProfile = ownerIdentity && db.prepare("SELECT value FROM settings WHERE key=?")
      .get("identityProfile:" + hash(ownerIdentity.sub));
    summary = {
      boards,
      posts, comments,
      files: files.length,
      ownerEmail: identityProfile ? JSON.parse(identityProfile.value).email : ownerIdentity?.email || "",
    };
  } finally {
    db.close();
  }
  return { ...manifest, summary };
}
