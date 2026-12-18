import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { setupCoTeachers } from "../src/web/co-teachers-client.js";

test("協同教師名單與確認視窗跟著看板標題更新，沒有標題不顯示識別碼", async (t) => {
  const win = new Window();
  const original = globalThis.document;
  const document = globalThis.document = win.document;
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
    win.close();
  });
  document.body.innerHTML = readFileSync(new URL("../src/web/Index.html", import.meta.url), "utf8")
    .split("<body>")[1].split("<script>")[0];
  const $ = (id) => document.getElementById(id);
  const board = { role: "teacher", id: "0f11d0", title: "課程教學領導人工作坊" };
  const ui = setupCoTeachers({
    context: () => ({ board, identity: { sub: "teacher" }, token: "test" }),
    store: { get() {} },
    api: async (method) => method === "getShareInfo"
      ? { url: "https://example.test/course" }
      : { teachers: [{ name: "協同老師", email: "teacher@example.test" }] },
  });
  $("coTeachersButton").click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal($("coTeacherBoard").textContent, "目前看板　課程教學領導人工作坊");
  $("coTeachersList").querySelector("button").click();
  assert.ok($("coTeacherConfirm").open);
  for (const title of ["654", "<img src=x>跨領域課程", ""]) {
    board.title = title;
    ui.sync();
    for (const label of [$("coTeacherBoard"), $("coTeacherConfirmBoard")]) {
      assert.equal(label.textContent, "目前看板　" + (title || "未命名看板"));
      assert.equal(label.childElementCount, 0);
    }
  }
  board.studentView = true;
  ui.sync();
  assert.ok($("coTeachersButton").hidden);
  assert.equal($("coTeacherBoard").textContent, "");
  assert.equal($("coTeacherConfirmBoard").textContent, "");
  assert.ok(!$("coTeacherConfirm").open && !$("coTeachersDialog").open);
  ui.reset();
});
