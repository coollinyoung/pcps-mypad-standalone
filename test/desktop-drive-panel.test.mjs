import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Window } from "happy-dom";

const settle = () => new Promise((resolve) => setImmediate(resolve));

async function panel(t) {
  const win = new Window();
  t.after(() => win.close());
  const read = (name) => readFileSync(new URL("../src/desktop/" + name, import.meta.url), "utf8");
  const $ = (id) => win.document.getElementById(id);
  win.document.write(read("panel.html"));
  const state = { version: "test", networks: [], lanUrls: [], migrationCandidates: [], migrationPending: [] };
  const calls = [];
  let result = { setup: "login" };
  win.desktop = {
    state: async () => state,
    onBackupProgress() {}, onShowUpdates() {}, onUpdateProgress() {},
    updateState: async () => ({ message: "", phase: "idle" }),
    setupNtpc: async () => calls.push("login"),
    driveStatus: async () => {
      if (result instanceof Error) throw result;
      return result;
    },
    driveAuthorize: async (email) => {
      calls.push(["authorize", email]);
      result = { ...result, pending: { status: "waiting" } };
    },
    driveCancel: async () => {
      calls.push("cancel");
      result = { ...result, pending: null };
    },
  };
  runInNewContext(read("panel-drive.js") + "\n" + read("startup-diagnostics.js") + "\n" + read("panel.js"), {
    // 以視窗重新取得焦點觸發讀取，測試不等待真實輪詢計時器。
    window: { desktop: win.desktop, addEventListener: win.addEventListener.bind(win), setTimeout: () => 0 },
    document: win.document, clearTimeout() {},
  });
  await settle();
  const open = () => win.document.querySelector('[data-panel="storage"]').click();
  open();
  await settle();
  return {
    $, calls, state, open,
    set(next) { result = next; },
    async refresh(next) {
      result = next;
      win.dispatchEvent(new win.Event("focus"));
      await settle();
    },
  };
}

test("首次登入、授權、取消與重新授權都有可操作的下一步", async (t) => {
  const { $, calls, refresh } = await panel(t);
  const authorize = $("driveAuthorize");
  assert.ok(authorize.hidden && authorize.disabled);
  assert.ok(!$("driveSetup").hidden && !$("driveSetup").disabled);
  $("driveSetup").click();
  $("driveSetup").click();
  await settle();
  assert.deepEqual(calls, ["login"]);
  await refresh({ available: true, email: "" });
  assert.ok($("driveSetup").hidden && !authorize.hidden && !authorize.disabled);
  authorize.click();
  await settle();
  assert.deepEqual(calls.at(-1), ["authorize", ""]);
  assert.ok(authorize.hidden && !$("driveCancel").hidden);
  $("driveCancel").click();
  await settle();
  assert.equal(calls.at(-1), "cancel");
  assert.ok(!authorize.hidden && !authorize.disabled);
  await refresh({ available: true, email: "owner@example.test" });
  assert.ok(!$("driveImport").hidden && !$("driveExport").hidden);
  authorize.click();
  await settle();
  assert.deepEqual(calls.at(-1), ["authorize", "owner@example.test"]);
});

test("舊教室轉換優先選到原授課教師，不能以課程成員直接授權", async (t) => {
  const { $, calls, state, refresh, set, open } = await panel(t);
  state.migrationCandidates = [{ sub: "member" }, { sub: "original", owner: true }];
  await refresh({ setup: "migration" });
  $("migrationAccount").value = "member";
  assert.ok($("driveAuthorize").hidden);
  assert.match($("driveSetup").textContent, /轉換/);
  $("driveSetup").click();
  await settle();
  assert.equal($("migration").hidden, false);
  assert.equal($("migrationAccount").value, "original");
  assert.deepEqual(calls, []);
  state.migrationCandidates = [];
  set({ available: true, email: "" });
  open();
  await settle();
  assert.ok(!$("driveAuthorize").hidden && !$("driveAuthorize").disabled);
});

test("讀取失敗可立即重試，缺少設定或備份忙碌時不得發出授權", async (t) => {
  const { $, calls, set, refresh } = await panel(t);
  await refresh(new Error("暫時無法取得狀態"));
  assert.equal($("driveSetup").textContent, "重新讀取");
  assert.equal($("driveSetup").hidden, false);
  set({ available: true, email: "" });
  $("driveSetup").click();
  await settle();
  assert.ok(!$("driveAuthorize").hidden && !$("driveAuthorize").disabled);
  await refresh({ available: true, busy: true });
  assert.ok($("driveAuthorize").disabled);
  $("driveAuthorize").click();
  await refresh({ available: false });
  assert.ok($("driveAuthorize").hidden && $("driveSetup").hidden);
  assert.match($("driveAccount").textContent, /尚未啟用/);
  assert.deepEqual(calls, []);
});
