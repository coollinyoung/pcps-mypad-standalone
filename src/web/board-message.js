/** 一般操作只供螢幕閱讀器宣讀，需處理的訊息才顯示在看板角落。 */
export function createBoardMessage(feedback) {
  const original = feedback.parentNode;
  const status = feedback.querySelector('[role="status"]');
  const dismiss = feedback.querySelector('button');

  // 一般成功提示保留給螢幕閱讀器。錯誤或需要使用者處理的訊息才佔用可見畫面。
  function tell(message, error = false, { needsAction = false } = {}) {
    const visible = Boolean(message && (error || needsAction));
    // 登入與輸入代碼時，沿用同一個可關閉的即時提示，避免手機浮層攔截第二次點按。
    const panel = visible && feedback.ownerDocument?.querySelector(
      '#joinPanel:not([hidden]), #loginPanel:not([hidden])'
    );
    const parent = panel || original;
    if (parent && feedback.parentNode !== parent) parent.appendChild(feedback);
    feedback.classList.toggle('sr-only', !visible);
    feedback.classList.toggle('error', visible && error);
    dismiss.hidden = !visible;
    status.textContent = message || '';
  }

  dismiss.onclick = () => tell('');
  return tell;
}
