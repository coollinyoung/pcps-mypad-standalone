/** 一般操作只供螢幕閱讀器宣讀，需處理的訊息才顯示在看板角落。 */
export function createBoardMessage(feedback) {
  const status = feedback.querySelector('[role="status"]');
  const dismiss = feedback.querySelector('button');

  // 一般成功提示保留給螢幕閱讀器。錯誤或需要使用者處理的訊息才佔用可見畫面。
  function tell(message, error = false, { needsAction = false } = {}) {
    const visible = Boolean(message && (error || needsAction));
    feedback.classList.toggle('sr-only', !visible);
    feedback.classList.toggle('error', visible && error);
    dismiss.hidden = !visible;
    status.textContent = message || '';
  }

  dismiss.onclick = () => tell('');
  return tell;
}
