/** 一般操作只供螢幕閱讀器宣讀，需處理的訊息才顯示在看板角落。 */
export function createBoardMessage(feedback) {
  const status = feedback.querySelector('[role="status"]');
  const dismiss = feedback.querySelector('button');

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
