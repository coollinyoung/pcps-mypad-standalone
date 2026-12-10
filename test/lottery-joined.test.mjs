import { hash } from "../src/server/database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  fixture,
  teacher,
  student,
  other,
  operation,
  post,
} from "./helpers.mjs";
import { Store } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";

// 用獨立 SQLite 驗證真實保存路徑，不接觸已安裝版本的課程資料。
test("joined lottery roster survives SQLite reopen without replacing saved draw history or course content", (t) => {
  const { call, store, directory } = fixture(t);
  post(call, student);
  assert.deepEqual(call("getLotteryState").joinedNames, [
    student.name,
    other.name,
  ]);
  const initial = store.board("").data;
  call("saveLotterySettings", [
    {
      operationId: operation(),
      baseRevision: 0,
      names: call("getLotteryState").joinedNames,
      withoutReplacement: true,
    },
  ]);
  call("drawLottery", [
    { operationId: operation(), baseRevision: 1, style: "wheel" },
  ]);
  const saved = call("getLotteryState");
  const newcomer = {
    sub: "ntpc:student:test",
    name: "新北學生",
    email: "",
    emailVerified: false,
  };
  call("joinClass", [store.board("").meta.joinCode], newcomer);
  const reopened = new Store(directory),
    service = new BoardService(reopened);
  t.after(() => reopened.close());
  const reloaded = service.call(
    "",
    "getLotteryState",
    [],
    teacher,
    "http://localhost:43120",
  );
  assert.deepEqual(reloaded.joinedNames, [
    student.name,
    other.name,
    newcomer.name,
  ]);
  for (const key of ["entries", "history", "excluded", "revision", "round"])
    assert.deepEqual(reloaded[key], saved[key]);
  assert.deepEqual(reopened.board("").data.posts, initial.posts);
  assert.throws(
    () =>
      service.call(
        "",
        "getLotteryState",
        [],
        student,
        "http://localhost:43120",
      ),
    (e) => e.code === "FORBIDDEN",
  );
});

test("lottery enrolled names stay within the selected course and exclude co-teachers and removed students", (t) => {
  const { call, store } = fixture(t);
  const course = call("createBlankBoard", [
    { operationId: operation(), title: "另一門測試課程" },
  ]);
  call("joinClass", [course.joinCode], student, course.boardId);
  assert.deepEqual(
    call("getLotteryState", [], teacher, course.boardId).joinedNames,
    [student.name],
  );
  store.setSetting("ntpcVerified:" + hash(other.sub), {
    ...other,
    affiliations: [{ role: "教師" }],
  });
  call("setCoTeacher", [
    {
      operationId: operation(),
      action: "add",
      sub: other.sub,
      baseRevision: 1,
    },
  ]);
  assert.deepEqual(call("getLotteryState").joinedNames, [student.name]);
  assert.deepEqual(call("getLotteryState", [], other).joinedNames, [
    student.name,
  ]);
  const row = store.board("");
  row.data.members.find((m) => m.sub === student.sub).status = "removed";
  store.saveBoard(row);
  assert.deepEqual(call("getLotteryState").joinedNames, []);
  assert.deepEqual(
    call("getLotteryState", [], teacher, course.boardId).joinedNames,
    [student.name],
  );
});
