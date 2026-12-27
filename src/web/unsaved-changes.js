// 只有使用者要離開時才查詢，避免另存課程內容或每次輸入都複製大型草稿。
export function installLeaveGuard(browser, pending) {
  let approved = null;
  function resetApproval() { approved = null; }
  function beforeUnload(event) {
    if (approved) {
      resetApproval();
      return;
    }
    if (!pending()) return;
    event.preventDefault();
    event.returnValue = true;
  }
  browser.addEventListener('beforeunload', beforeUnload);
  for (const name of ['input', 'keydown', 'pointerdown', 'pageshow'])
    browser.addEventListener(name, resetApproval, true);
  function confirmLeave(action, reason = pending()) {
    if (!reason) return true;
    return browser.confirm(reason + '。繼續可能遺失內容。\n按「取消」留在這裡，或按「確定」' + action + '。');
  }
  // 回首頁可能是同頁切換或頂層導覽。只豁免這次已確認的導覽。
  function navigate(action, follow) {
    const reason = pending();
    if (!confirmLeave(action, reason)) return;
    if (!reason) return follow();
    // WebKit 可能在下一個事件迴圈才觸發 beforeunload。只略過一次，
    // 導覽未發生時也不能讓下一次修改失去保護。
    const ticket = approved = {};
    browser.setTimeout(() => { if (approved === ticket) resetApproval(); }, 1000);
    try {
      return follow();
    } catch (error) {
      resetApproval();
      throw error;
    }
  }
  return { confirmLeave, navigate };
}

// 草稿的時間戳、操作識別及連結暫編號會變動，不能作為使用者修改的依據。
export function postSnapshot(draft) {
  const { operationId, at, attachments, ...content } = draft;
  return JSON.stringify({
    ...content,
    attachments: attachments.map(a => a.kind === 'link' ? { url: a.url } : a),
  });
}
