/**
 * 登入診斷只記錄固定階段、錯誤代碼與布林值，禁止存入請求、身分或憑證。
 * 放在短期 records，最多 48 筆／24 小時；ZIP 備份不包含 records。
 * 診斷是輔助資訊，即使磁碟寫入失敗也不能影響原本的登入安全檢查。
 */
const stages = new Set([
  "service-start", "desktop-setup", "request-created", "callback-verified",
  "handoff-created", "handoff-rejected", "handoff-accepted", "owner-created",
  "session-created", "browser-rejected",
]);
const reasons = new Set(["NTPC-H01", "NTPC-H02", "NTPC-H03", "NTPC-H04", "NTPC-B01"]);
const flags = ["ownerSetup", "recordFound", "boardMatch", "proofMatch", "codeShape", "browserCookieMode"];
const lifetime = 24 * 60 * 60 * 1000;
const limit = 48;
function clean(event, now) {
  if (!event || !stages.has(event.stage) || !Number.isFinite(event.at) ||
      event.at < now - lifetime || event.at > now) return null;
  const result = { at: event.at, stage: event.stage };
  if (reasons.has(event.reason)) result.reason = event.reason;
  for (const key of flags)
    if (typeof event[key] === "boolean") result[key] = event[key];
  return result;
}
export class LoginDiagnostics {
  constructor(store) { this.store = store; }
  events(now = Date.now()) {
    const saved = this.store.record("login-diagnostics", "recent");
    return (Array.isArray(saved) ? saved : []).slice(-limit)
      .map((event) => clean(event, now)).filter(Boolean);
  }
  // 診斷報告可能由老師複製給維護人員。新增欄位時只留下步驟與判斷結果，避免記錄登入內容。
  record(stage, details = {}) {
    try {
      const now = Date.now(), event = clean({ ...details, stage, at: now }, now);
      if (!event) return;
      this.store.put("login-diagnostics", "recent",
        [...this.events(now), event].slice(-limit), lifetime);
    } catch { /* 診斷寫入不可成為登入或拒絕不合法請求的必要條件。 */ }
  }
  /** 只供原生管理視窗複製；不提供網路 API，亦不接受任意要匯出的欄位。 */
  report(version, ready) {
    const result = {
      schema: 1,
      product: "PCPS MyPad login diagnostics",
      version: /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version) ? version : "unknown",
      ownerReady: ready === true,
    };
    try { result.events = this.events(); }
    catch { result.events = []; result.diagnosticsUnavailable = true; }
    return JSON.stringify(result, null, 2);
  }
}
