import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Store, randomId } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
export const teacher = {
  sub: "teacher",
  email: "teacher@example.test",
  name: "授課老師",
};
export const student = {
  sub: "student",
  email: "student@example.test",
  name: "小安",
};
export const other = {
  sub: "other",
  email: "other@example.test",
  name: "小明",
};
export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9l8AAAAASUVORK5CYII=",
  "base64",
);
export const temporary = () =>
  mkdtempSync(path.join(tmpdir(), "pcps-mypad-standalone-test-"));
// 僅測試資料：正式桌面使用 Electron safeStorage，沒有這個測試 vault。
export const vault = {
  encrypt: (v) => Buffer.from(v).toString("base64"),
  decrypt: (v) => Buffer.from(v, "base64").toString(),
};
export const operation = () => randomId();
export function fixture(t) {
  const directory = temporary(),
    store = new Store(directory),
    boards = new BoardService(store);
  boards.initialize(teacher);
  const call = (name, args = [], identity = teacher, id = "") =>
    boards.call(id, name, args, identity, "http://127.0.0.1:43120");
  for (const identity of [student, other])
    call("joinClass", [store.board("").meta.joinCode], identity);
  t.after(() => store.close());
  return { directory, store, boards, call };
}
export function post(call, identity = teacher, extra = {}) {
  const input = {
    operationId: operation(),
    title: "教學測試",
    body: "保留中文內容",
    sectionId: "share",
    ...extra,
  };
  return { input, ...call("submitPost", [input], identity) };
}
