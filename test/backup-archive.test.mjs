/** 全機搬移使用獨立來源／目的資料目錄，不讀取或還原教師實際的 AppData。 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import yazl from "yazl";
import {
  fixture,
  post,
  teacher,
  student,
  operation,
  png,
  temporary,
} from "./helpers.mjs";
import { Store, fileHash, md5 } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import { validateBackup } from "../src/server/backup.mjs";
import {
  exportBackupZip,
  prepareBackupZip,
  prepareBackupFolder,
  preserveLocalConfiguration,
  activateBackup,
  discardStage,
} from "../src/server/backup-archive.mjs";

async function zipFiles(destination, entries, options = {}) {
  const zip = new yazl.ZipFile();
  const result = pipeline(zip.outputStream, fs.createWriteStream(destination));
  for (const [name, bytes, entryOptions] of entries)
    zip.addBuffer(bytes, name, entryOptions);
  zip.end(options);
  await result;
}
function entriesFrom(folder) {
  return [
    "backup.json",
    "mypad.sqlite",
    ...fs.readdirSync(path.join(folder, "files")).map((f) => "files/" + f),
  ].map((name) => [name, fs.readFileSync(path.join(folder, name))]);
}
function reseal(folder) {
  const file = path.join(folder, "backup.json"),
    manifest = JSON.parse(fs.readFileSync(file));
  manifest.databaseSha256 = fileHash(path.join(folder, "mypad.sqlite"));
  fs.writeFileSync(file, JSON.stringify(manifest));
}

test("ZIP restores all boards, interactions, membership, backgrounds and a 100 MiB attachment independently", async (t) => {
  const { store, call, directory } = fixture(t),
    parent = temporary();
  const file = call("uploadAttachment", [
    {
      id: operation(),
      name: "圖.png",
      mime: "image/png",
      base64: png.toString("base64"),
    },
  ]);
  const p = post(call, teacher, { attachmentIds: [file.id] });
  const commentId = operation();
  call(
    "addComment",
    [{ postId: p.id, operationId: commentId, body: "真實留言" }],
    student,
  );
  call(
    "addComment",
    [
      {
        postId: p.id,
        operationId: operation(),
        parentId: commentId,
        body: "老師回覆",
      },
    ],
    teacher,
  );
  call(
    "setPostLike",
    [
      {
        postId: p.id,
        operationId: operation(),
        liked: true,
        reaction: "heart",
        baseRevision: 0,
      },
    ],
    student,
  );
  const cloudId = operation();
  call("createWordCloud", [{ operationId: cloudId, title: "課堂文字雲" }]);
  call(
    "queueWordCloud",
    [
      {
        operationId: operation(),
        activityId: cloudId,
        words: ["合作", "探索"],
        baseRevision: 0,
        answerEpoch: 1,
      },
    ],
    student,
  );
  const bg = call("uploadBoardBackground", [
    {
      id: operation(),
      name: "背景.png",
      mime: "image/png",
      base64: png.toString("base64"),
    },
  ]);
  call("setBoardAppearance", [
    {
      operationId: operation(),
      baseRevision: 1,
      title: "搬家課程",
      description: "保留中文",
      backgroundId: bg.id,
      backgroundTheme: { type: "upload" },
    },
  ]);
  const copy = call("copyBoard", [
    {
      operationId: operation(),
      title: "第二門課",
      baseVersion: store.board("").data.version,
    },
  ]);
  const row = store.board("");
  // 持久化負載不轉譯教學資料：逐字比對包含未知未來欄位在內的 JSON。
  row.data.posts[0].backupTest = {
    comments: [{ body: "留言", replies: ["回覆"], reactions: ["heart"] }],
    likes: [student.sub],
  };
  row.data.wordCloudBackupTest = {
    answers: ["合作", "探索"],
    schedule: { end: "2030-12-31T00:00:00Z" },
  };
  store.saveBoard(row);
  const large = randomBytes(100 * 1024 * 1024),
    assetId = operation();
  call("beginAttachmentUpload", [
    {
      id: assetId,
      name: "100MiB.bin",
      mime: "application/octet-stream",
      size: large.length,
      md5: md5(large),
    },
  ]);
  for (let offset = 0; offset < large.length; offset += 4 * 1024 * 1024)
    call("uploadAttachmentChunk", [
      {
        id: assetId,
        offset,
        base64: large
          .subarray(offset, offset + 4 * 1024 * 1024)
          .toString("base64"),
      },
    ]);
  const largePost = post(call, teacher, { attachmentIds: [assetId] });
  const largeId = store
    .board("")
    .data.assets.find((a) => a.id === assetId).fileId;
  const before = JSON.stringify(store.boards());
  store.setSetting("google", "secret-export-marker-" + "x".repeat(8000));
  store.setSetting("vaultKey", "vault-marker");
  store.setSetting("shareOrigin", "http://old-machine.invalid");
  store.put("session", "session-marker", {
    identity: teacher,
    token: "login-secret-marker",
  });
  const targetZip = path.join(parent, "教學完整備份.zip");
  const exported = await exportBackupZip(directory, targetZip);
  assert.equal(exported.boards, 2);
  assert.equal(exported.posts, 3);
  assert.equal(exported.files, 5);
  const prepared = await prepareBackupZip(targetZip, parent);
  assert.equal(JSON.stringify(store.boards()), before);
  assert.ok(
    !fs
      .readFileSync(path.join(prepared.stage, "mypad.sqlite"))
      .includes(Buffer.from("secret-export-marker")),
  );
  assert.ok(
    !fs
      .readFileSync(path.join(prepared.stage, "mypad.sqlite"))
      .includes(Buffer.from("login-secret-marker")),
  );
  const destination = path.join(parent, "data"),
    previousStore = new Store(destination);
  previousStore.setSetting("marker", "destination-original");
  previousStore.close();
  preserveLocalConfiguration(
    prepared.stage,
    { google: "destination-dpapi", shareOrigin: "http://new-machine.invalid" },
    teacher.email,
    prepared.ownerEmail,
  );
  const old = activateBackup(prepared.stage, destination);
  const restored = new Store(destination);
  try {
    assert.equal(JSON.stringify(restored.boards()), before);
    assert.equal(restored.setting("google"), "destination-dpapi");
    assert.equal(restored.setting("shareOrigin"), "http://new-machine.invalid");
    assert.equal(restored.record("session", "session-marker"), null);
    const restoredService = new BoardService(restored);
    const view = restoredService.call(
      "",
      "getBoard",
      [],
      student,
      "http://127.0.0.1:43120",
    );
    const restoredPost = view.posts.find((item) => item.id === p.id);
    assert.equal(restoredPost.responses.comments.length, 2);
    assert.equal(restoredPost.responses.likeCount, 1);
    assert.equal(
      restoredService.call("", "getWordCloud", [cloudId], student).participants,
      1,
    );
    assert.equal(
      restoredService.call(
        "",
        "getAttachment",
        [largePost.id, assetId],
        student,
      ).chunked,
      true,
    );
    assert.equal(
      fileHash(restored.filePath(largeId)),
      fileHash(store.filePath(largeId)),
    );
    assert.equal(restored.readFile(largeId).length, large.length);
    for (const asset of restored.board(copy.boardId).data.assets)
      assert.deepEqual(restored.readFile(asset.fileId), png);
    const changed = restored.board("");
    changed.data.title = "新電腦修改";
    restored.saveBoard(changed);
    assert.equal(store.board("").data.title, "搬家課程");
  } finally {
    restored.close();
  }
  const previous = new Store(old);
  assert.equal(previous.setting("marker"), "destination-original");
  previous.close();
});

test("legacy folder, empty attachments and forced ZIP64 archives restore without manual extraction", async (t) => {
  const { store } = fixture(t),
    parent = temporary(),
    folder = path.join(parent, "old");
  store.backup(folder);
  const legacy = prepareBackupFolder(folder, parent);
  assert.equal(legacy.files, 0);
  discardStage(legacy.stage, parent);
  const zip = path.join(parent, "zip64.zip");
  await zipFiles(zip, entriesFrom(folder), { forceZip64Format: true });
  const ready = await prepareBackupZip(zip, parent);
  assert.equal(ready.boards, 1);
  discardStage(ready.stage, parent);
});

test("cancelled restore and failed atomic switch keep original data and configuration", async (t) => {
  const { directory } = fixture(t),
    parent = temporary(),
    zip = path.join(parent, "backup.zip");
  await exportBackupZip(directory, zip);
  const dest = path.join(parent, "data"),
    current = new Store(dest);
  current.setSetting("marker", "keep");
  current.close();
  const originalHash = fileHash(path.join(dest, "mypad.sqlite"));
  const cancel = await prepareBackupZip(zip, parent);
  discardStage(cancel.stage, parent);
  assert.equal(fileHash(path.join(dest, "mypad.sqlite")), originalHash);
  const ready = await prepareBackupZip(zip, parent);
  assert.throws(
    () =>
      preserveLocalConfiguration(
        ready.stage,
        {},
        "other@example.test",
        ready.ownerEmail,
      ),
    /另一位教師/,
  );
  assert.throws(
    () =>
      activateBackup(ready.stage, dest, (from, to) => {
        if (from === ready.stage) throw Error("模擬切換失敗");
        fs.renameSync(from, to);
      }),
    /切換失敗/,
  );
  assert.equal(fileHash(path.join(dest, "mypad.sqlite")), originalHash);
  discardStage(ready.stage, parent);
});

test("ZIP rejects duplicate entries, traversal, links, oversized declarations and broken archives without leaving partial data", async (t) => {
  const { store } = fixture(t),
    parent = temporary(),
    folder = path.join(parent, "valid");
  store.backup(folder);
  const valid = entriesFrom(folder);
  const bad = [
    ["duplicate", [...valid, valid[0]]],
    ["symlink", [["backup.json", Buffer.from("link"), { mode: 0o120777 }]]],
    ["unknown", [...valid, ["danger.exe", Buffer.from("not allowed")]]],
    ["missing", [["backup.json", Buffer.from("{}")]]],
    [
      "corrupt-db",
      valid.map(([n, b]) => [
        n,
        n === "mypad.sqlite" ? Buffer.from("broken") : b,
      ]),
    ],
  ];
  for (const [name, entries] of bad) {
    const zip = path.join(parent, name + ".zip");
    await zipFiles(zip, entries);
    await assert.rejects(prepareBackupZip(zip, parent));
    assert.deepEqual(
      fs.readdirSync(parent).filter((n) => n.startsWith(".mypad-import-")),
      [],
    );
  }
  const mutate = path.join(parent, "mutated.zip");
  await zipFiles(mutate, [["backup.json", Buffer.from("{}")]]);
  const original = fs.readFileSync(mutate);
  const traversal = Buffer.from(original);
  for (
    let offset = 0;
    (offset = traversal.indexOf("backup.json", offset)) >= 0;
    offset += 11
  )
    traversal.write("../evil.txt", offset);
  fs.writeFileSync(mutate, traversal);
  await assert.rejects(prepareBackupZip(mutate, parent));
  const encrypted = Buffer.from(original),
    central = encrypted.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  encrypted.writeUInt16LE(encrypted.readUInt16LE(central + 8) | 1, central + 8);
  fs.writeFileSync(mutate, encrypted);
  await assert.rejects(prepareBackupZip(mutate, parent));
  const bomb = Buffer.from(original);
  bomb.writeUInt32LE(0xfffffffe, central + 24);
  fs.writeFileSync(mutate, bomb);
  await assert.rejects(prepareBackupZip(mutate, parent), /大小/);
  fs.writeFileSync(mutate, original.subarray(0, 12));
  await assert.rejects(prepareBackupZip(mutate, parent));
  assert.deepEqual(
    fs.readdirSync(parent).filter((n) => n.startsWith(".mypad-import-")),
    [],
  );
});

test("valid checksums cannot authorize SQLite triggers, credentials or missing/corrupt attachments", async (t) => {
  const { store } = fixture(t),
    parent = temporary(),
    folder = path.join(parent, "backup");
  const id = store.saveFile(png);
  store.backup(folder);
  const database = path.join(folder, "mypad.sqlite"),
    db = new DatabaseSync(database);
  db.exec(
    "CREATE TRIGGER injected AFTER INSERT ON settings BEGIN DELETE FROM boards; END;",
  );
  db.close();
  reseal(folder);
  assert.throws(() => validateBackup(folder), /結構/);
  const clean = new DatabaseSync(database);
  clean.exec(
    "DROP TRIGGER injected; INSERT INTO settings VALUES ('google','\"secret\"');",
  );
  clean.close();
  reseal(folder);
  assert.throws(() => validateBackup(folder), /憑證/);
  const sanitized = new DatabaseSync(database);
  sanitized.exec("DELETE FROM settings WHERE key='google'");
  sanitized.close();
  reseal(folder);
  fs.writeFileSync(
    path.join(folder, "files", id + ".bin"),
    Buffer.alloc(png.length),
  );
  assert.throws(() => validateBackup(folder), /附件校驗/);
  fs.unlinkSync(path.join(folder, "files", id + ".bin"));
  assert.throws(() => validateBackup(folder));
});

test("failed export keeps existing ZIP and forbids writing into live data directory", async (t) => {
  const { store, directory } = fixture(t),
    parent = temporary(),
    zip = path.join(parent, "saved.zip");
  const id = store.saveFile(png);
  fs.writeFileSync(zip, "existing backup");
  fs.writeFileSync(store.filePath(id), "corrupt");
  await assert.rejects(exportBackupZip(directory, zip), /完整性/);
  assert.equal(fs.readFileSync(zip, "utf8"), "existing backup");
  await assert.rejects(
    exportBackupZip(directory, path.join(directory, "bad.zip")),
    /資料目錄以外/,
  );
  assert.deepEqual(
    fs.readdirSync(parent).filter((n) => n.startsWith(".mypad-export-")),
    [],
  );
});
