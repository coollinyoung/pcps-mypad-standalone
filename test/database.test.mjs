import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Store, hash, randomId } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import { validateBackup } from "../src/server/backup.mjs";
import {
  fixture,
  temporary,
  teacher,
  student,
  other,
  png,
  operation,
  post,
} from "./helpers.mjs";

test("SQLite commits survive reopen, failed transactions roll back", () => {
  const dir = temporary(),
    s = new Store(dir);
  s.setSetting("test", { name: "中文" });
  assert.throws(() =>
    s.transaction(() => {
      s.setSetting("test", "bad");
      throw Error("rollback");
    }),
  );
  s.close();
  const next = new Store(dir);
  assert.deepEqual(next.setting("test"), { name: "中文" });
  next.close();
});
test("post save is idempotent and denies non-author changes and student administration", (t) => {
  const { call, store } = fixture(t),
    p = post(call, student);
  assert.equal(call("submitPost", [p.input], student).id, p.id);
  assert.equal(store.board("").data.posts.length, 1);
  const edit = {
    ...p.input,
    postId: p.id,
    baseRevision: 1,
    title: "偷改",
    operationId: operation(),
  };
  assert.throws(
    () => call("updatePost", [edit], other),
    (e) => e.code === "FORBIDDEN",
  );
  for (const name of [
    "createBlankBoard",
    "deleteBoard",
    "restoreBoard",
    "setCoTeacher",
    "regenerateJoinCode",
    "setActivitySchedule",
    "manageStudentGroups",
  ])
    assert.throws(
      () => call(name, [{}], student),
      (e) => e.code === "FORBIDDEN",
    );
  assert.equal(store.board("").data.posts[0].title, p.input.title);
});
test("wrong join attempts are counted; no enrollment or content leak", (t) => {
  const { store, call } = fixture(t),
    outsider = { sub: "outsider", email: "x@example.test" };
  for (let i = 0; i < 10; i++)
    assert.equal(call("joinClass", ["wrong"], outsider).joinError, true);
  assert.throws(
    () => call("joinClass", [store.board("").meta.joinCode], outsider),
    (e) => e.code === "RATE_LIMIT",
  );
  assert.throws(
    () => call("getBoard", [], outsider),
    (e) => e.code === "JOIN_REQUIRED",
  );
});
test("home code selects only its course; normalizes fullwidth digits without losing a leading zero", (t) => {
  const { call, store } = fixture(t),
    outsider = { sub: "new-student", email: "new@example.test" },
    course = call("createBlankBoard", [
      { operationId: operation(), title: "另一門課程" },
    ]),
    row = store.board(course.boardId);
  row.meta.joinCode = "012345";
  store.saveBoard(row);
  assert.deepEqual(call("joinByCode", ["no-code"], outsider), {
    joinError: true,
  });
  assert.deepEqual(call("joinClass", ["012345"], outsider), {
    joinError: true,
  });
  const result = call("joinByCode", [" ０１２３４５ \n"], outsider);
  assert.equal(result.boardId, course.boardId);
  assert.equal(new URL(result.url).searchParams.get("board"), course.boardId);
  assert.equal(store.board(course.boardId).data.members.length, 1);
  assert.equal(
    store.board("").data.members.some((m) => m.sub === outsider.sub),
    false,
  );
  assert.equal(call("getBoard", [], outsider, course.boardId).role, "student");
  assert.throws(
    () => call("getBoard", [], outsider),
    (e) => e.code === "JOIN_REQUIRED",
  );
  call("joinByCode", ["012345"], outsider); // 回應遺失後重試不重複加入。
  assert.equal(store.board(course.boardId).data.members.length, 1);
  assert.throws(
    () => call("joinByCode", ["012345"], outsider, course.boardId),
    (e) => e.code === "INVALID_INPUT",
  );
  assert.throws(
    () => call("joinByCode", ["012345"], null),
    (e) => e.code === "LOGIN_REQUIRED",
  );
});
test("home join does not expose deleted/preparing courses and shares attempt limits with direct links", (t) => {
  const { call, store } = fixture(t),
    outsider = { sub: "not-enrolled", email: "outsider@example.test" },
    course = call("createBlankBoard", [
      { operationId: operation(), title: "私有課程" },
    ]);
  for (const status of ["deleted", "preparing"]) {
    const row = store.board(course.boardId);
    row.meta.status = status;
    store.saveBoard(row);
    assert.deepEqual(call("joinByCode", [course.joinCode], outsider), {
      joinError: true,
    });
  }
  for (const input of [
    null,
    {},
    12345,
    "12345",
    "012-345",
    "012 345",
    "0123457",
    "x".repeat(40),
  ])
    assert.deepEqual(call("joinByCode", [input], outsider), {
      joinError: true,
    });
  assert.throws(
    () => call("joinClass", [store.board("").meta.joinCode], outsider),
    (e) => e.code === "RATE_LIMIT",
  );
  assert.equal(store.board(course.boardId).data.members.length, 0);
  assert.equal(
    store.board("").data.members.some((m) => m.sub === outsider.sub),
    false,
  );
});
test("home join keeps removed-member restrictions and root-course routing", (t) => {
  const { call, store } = fixture(t);
  const result = call("joinByCode", [store.board("").meta.joinCode], student);
  assert.equal(new URL(result.url).searchParams.get("view"), "board");
  const root = store.board("");
  root.data.members.find((m) => m.sub === student.sub).status = "removed";
  store.saveBoard(root);
  assert.throws(
    () => call("joinByCode", [root.meta.joinCode], student),
    (e) => e.code === "MEMBER_REMOVED",
  );
});
test("joined courses survive database reopen and code changes; exclude other users, removed and deleted courses", (t) => {
  const { call, store, directory } = fixture(t),
    course = call("createBlankBoard", [
      { operationId: operation(), title: "已加入的課程" },
    ]),
    privateCourse = call("createBlankBoard", [
      { operationId: operation(), title: "未加入的課程" },
    ]);
  call("joinClass", [course.joinCode], student, course.boardId);
  const row = store.board(course.boardId);
  row.meta.joinCode = "999999";
  store.saveBoard(row);
  const reopened = new Store(directory),
    service = new BoardService(reopened);
  t.after(() => reopened.close());
  const list = (identity) =>
    service.call(
      "",
      "listJoinedBoards",
      [],
      identity,
      "http://127.0.0.1:43120",
    );
  assert.deepEqual(
    list(student)
      .boards.map((b) => b.id)
      .sort(),
    ["", course.boardId].sort(),
  );
  assert.equal(
    list(student).boards.some((b) => b.id === privateCourse.boardId),
    false,
  );
  assert.equal(JSON.stringify(list(student)).includes("999999"), false);
  assert.deepEqual(
    list({ sub: "different-google-id", email: student.email }).boards,
    [],
  );
  assert.throws(
    () => list(null),
    (e) => e.code === "LOGIN_REQUIRED",
  );
  for (const status of ["deleted", "preparing"]) {
    row.meta.status = status;
    store.saveBoard(row);
    assert.deepEqual(
      list(student).boards.map((b) => b.id),
      [""],
    );
  }
  row.meta.status = "ready";
  row.data.members.find((m) => m.sub === student.sub).status = "removed";
  store.saveBoard(row);
  assert.deepEqual(
    list(student).boards.map((b) => b.id),
    [""],
  );
  // 預設看板刪除不影響查詢仍有效的其他課程。
  row.data.members.find((m) => m.sub === student.sub).status = "active";
  store.saveBoard(row);
  const root = store.board("");
  root.meta.status = "deleted";
  store.saveBoard(root);
  assert.deepEqual(
    list(student).boards.map((b) => b.id),
    [course.boardId],
  );
});
test("shared dashboard filters membership per board, hides private data and protects student management", (t) => {
  const { call, store } = fixture(t),
    co = call("createBlankBoard", [
      { operationId: operation(), title: "協同課程" },
    ]),
    hidden = call("createBlankBoard", [
      { operationId: operation(), title: "未加入課程" },
    ]);
  call("joinClass", [co.joinCode], student, co.boardId);
  store.setSetting("ntpcVerified:" + hash(student.sub), {
    ...student,
    affiliations: [{ role: "教師" }],
  });
  call(
    "setCoTeacher",
    [
      {
        operationId: operation(),
        action: "add",
        sub: student.sub,
        baseRevision: 1,
      },
    ],
    teacher,
    co.boardId,
  );
  const owned = call(
    "createBlankBoard",
    [{ operationId: operation(), title: "協同建立課程" }],
    student,
    co.boardId,
  );
  post(call, teacher);
  post(call, student);
  post(call, other);
  const result = call("listMyBoards", [], student);
  assert.equal(result.boards.length, 3);
  assert.equal(result.canCreate, true);
  assert.equal(result.boards.find((b) => b.id === "").role, "student");
  assert.equal(result.boards.find((b) => b.id === "").postCount, 2);
  assert.equal(
    result.boards.find((b) => b.id === owned.boardId).canManage,
    true,
  );
  assert.equal(result.boards.find((b) => b.id === co.boardId).canManage, true);
  assert.equal(
    result.boards.some((b) => b.id === hidden.boardId),
    false,
  );
  for (const b of result.boards) {
    assert.equal(b.joinCode, undefined);
    assert.equal(b.members, undefined);
    assert.equal(b.posts, undefined);
  }
  const outsider = { sub: "outsider", email: "outsider@example.test" };
  assert.deepEqual(call("listMyBoards", [], outsider).boards, []);
  const bg = call("uploadBoardBackground", [
    {
      id: operation(),
      name: "封面.png",
      mime: "image/png",
      base64: png.toString("base64"),
    },
  ]);
  call("setBoardAppearance", [
    {
      operationId: operation(),
      baseRevision: 1,
      title: "封面課程",
      description: "",
      backgroundId: bg.id,
      backgroundTheme: { type: "upload" },
    },
  ]);
  assert.equal(
    call("getBoardCardBackground", ["", bg.id], student).base64,
    png.toString("base64"),
  );
  assert.throws(
    () => call("getBoardCardBackground", ["", bg.id], outsider),
    (e) => e.code === "JOIN_REQUIRED",
  );
  assert.equal(call("listMyBoards", [], other).canCreate, false);
  assert.throws(
    () =>
      call("deleteBoard", [{ boardId: "", operationId: operation() }], student),
    (e) => e.code === "FORBIDDEN",
  );
  const root = store.board("");
  root.meta.status = "deleted";
  store.saveBoard(root);
  assert.equal(call("listMyBoards", [], student).boards.length, 2);
  assert.equal(call("listMyBoards", [], student).deletedBoards.length, 0);
  assert.equal(call("listMyBoards").deletedBoards.length, 1);
  const revoked = store.board(co.boardId);
  revoked.data.coTeachers = [];
  store.saveBoard(revoked);
  assert.equal(
    call("listMyBoards", [], student).boards.find((b) => b.id === co.boardId)
      .canManage,
    false,
  );
  revoked.data.members.find((m) => m.sub === student.sub).status = "removed";
  store.saveBoard(revoked);
  assert.equal(
    call("listMyBoards", [], student).boards.some((b) => b.id === co.boardId),
    false,
  );
  const removed = store.board(owned.boardId);
  removed.meta.status = "preparing";
  store.saveBoard(removed);
  assert.deepEqual(call("listMyBoards", [], student).boards, []);
  assert.throws(
    () => call("listMyBoards", [], null),
    (e) => e.code === "LOGIN_REQUIRED",
  );
});
test("100 MiB resumable attachment survives lost acknowledgment and reopen, exact SHA256", (t) => {
  const { call, store, directory } = fixture(t),
    bytes = Buffer.alloc(100 * 1024 * 1024, 0x51),
    id = operation();
  bytes[0] = 1;
  bytes[bytes.length - 1] = 255;
  const { createHash } = process.getBuiltinModule("node:crypto");
  const input = {
    id,
    name: "100MB.bin",
    mime: "application/octet-stream",
    size: bytes.length,
    md5: createHash("md5").update(bytes).digest("hex"),
  };
  assert.equal(call("beginAttachmentUpload", [input]).offset, 0);
  for (let offset = 0; offset < bytes.length; offset += 4 * 1024 * 1024) {
    const chunk = {
      id,
      offset,
      base64: bytes
        .subarray(offset, offset + 4 * 1024 * 1024)
        .toString("base64"),
    };
    const r = call("uploadAttachmentChunk", [chunk]);
    assert.equal(r.offset, offset + 4 * 1024 * 1024);
    if (offset === 0)
      assert.equal(call("uploadAttachmentChunk", [chunk]).offset, r.offset);
  }
  assert.equal(call("beginAttachmentUpload", [input]).done, true);
  const p = post(call, teacher, { attachmentIds: [id] });
  assert.equal(call("getAttachment", [p.id, id], student).chunked, true);
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 4 * 1024 * 1024)
    chunks.push(
      Buffer.from(
        call("getAttachmentChunk", [p.id, id, offset], student).base64,
        "base64",
      ),
    );
  assert.equal(hash(Buffer.concat(chunks)), hash(bytes));
  const reopened = new Store(directory);
  const asset = reopened.board("").data.assets[0];
  assert.equal(hash(reopened.readFile(asset.fileId)), hash(bytes));
  reopened.close();
  assert.throws(() => call("getAttachment", [p.id, id], { sub: "stranger" }));
});
test("copied board uses independent attachment/background files; delete/restore leaves source intact", (t) => {
  const { call, store } = fixture(t),
    a = call("uploadAttachment", [
      {
        id: operation(),
        name: "圖片.png",
        mime: "image/png",
        base64: png.toString("base64"),
      },
    ]);
  post(call, teacher, { attachmentIds: [a.id] });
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
      title: "原課程",
      description: "原說明",
      backgroundId: bg.id,
      backgroundTheme: { type: "upload" },
    },
  ]);
  const original = JSON.stringify(store.board("")),
    input = {
      operationId: operation(),
      title: "課程副本",
      baseVersion: store.board("").data.version,
    };
  const copy = call("copyBoard", [input]);
  assert.equal(call("copyBoard", [input]).boardId, copy.boardId);
  const row = store.board(copy.boardId);
  assert.equal(row.data.assets.length, 2);
  for (const a of row.data.assets) {
    assert.ok(!store.board("").data.assets.some((x) => x.fileId === a.fileId));
    assert.deepEqual(store.readFile(a.fileId), png);
  }
  call("deleteBoard", [
    {
      boardId: copy.boardId,
      operationId: operation(),
      baseRevision: 1,
      expectedTitle: row.data.title,
    },
  ]);
  assert.throws(
    () =>
      call(
        "getAttachment",
        [row.data.posts[0].id, row.data.posts[0].attachments[0].id],
        teacher,
        copy.boardId,
      ),
    (e) => e.code === "BOARD_DELETED",
  );
  call("restoreBoard", [
    {
      boardId: copy.boardId,
      operationId: operation(),
      baseRevision: 2,
      expectedTitle: row.data.title,
    },
  ]);
  assert.deepEqual(
    call("getBoard", [], teacher, copy.boardId).title,
    "課程副本",
  );
  assert.equal(JSON.stringify(store.board("")), original);
});
test("backup excludes credentials/sessions, validates data and detects corruption", (t) => {
  const { store } = fixture(t);
  store.setSetting("google", "credential-marker");
  store.put("session", "session-marker", { identity: teacher });
  const file = store.saveFile(png);
  const folder = path.join(temporary(), "backup");
  store.backup(folder);
  assert.equal(validateBackup(folder).files.length, 1);
  const backup = new Store(folder);
  assert.equal(backup.setting("google"), null);
  assert.equal(backup.record("session", "session-marker"), null);
  assert.deepEqual(backup.readFile(file), png);
  backup.close();
  writeFileSync(
    path.join(folder, "files", file + ".bin"),
    Buffer.alloc(png.length),
  );
  assert.throws(() => validateBackup(folder));
});
