/**
 * 【繁體中文註解版】接回 OAuth 登入後的看板流程
 * 解析回跳參數，將短期交接代碼交給登入控制器，保留原本看板或文字雲活動的目標。
 * 交接代碼不是永久登入 token；真正的 session 仍由伺服器完成交換與驗證。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Apps Script replaces query parameters when given {}; null preserves them.
// Keep the board/activity route when removing the one-use login fragment.
export function finishLoginRedirect(script, finish) {
  {
    const hash = new URLSearchParams(window.location.hash.slice(1)),
      code = hash.get('login');
    if (!code) return;
    hash.delete('login');
    try {
      const url=new URL(window.location.href);url.hash=hash.toString();window.history.replaceState({},'',url.href);
    } catch {}
    finish(code);
  }
}
