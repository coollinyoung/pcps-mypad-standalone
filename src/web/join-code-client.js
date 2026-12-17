/**
 * 【繁體中文註解版】六位數班級代碼重新產生介面
 * 老師按下按鈕後先確認舊碼失效，再以重送識別請求伺服器產生新碼。
 * 班級代碼應視為六字元字串，保留前導零；輪替後通知分享、QR 與投影畫面更新。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupJoinCode — 老師按下按鈕後先確認舊碼失效，再以重送識別請求伺服器產生新碼。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupJoinCode({ context, api, id, store, apply, refresh, handle }) {
  const $ = (name) => document.getElementById(name),
    button = $('regenerateCodeButton'),
    status = $('joinCodeStatus'),
    dialog = $('joinCodeConfirmDialog'),
    cancel = $('cancelJoinCodeChange'),
    confirm = $('confirmJoinCodeChange');
  let busy = false,
    pending = null,
    sub = null,
    generation = 0,
    message = '',
    confirmed = false;
  const key = () => 'mypad:join-code-change:' + sub;
  function sync() {
    const { identity, board } = context(),
      teacher = board?.role === 'teacher' && !document.body.dataset.embed;
    if (sub !== identity?.sub) {
      sub = identity?.sub;
      confirmed = false;
      try {
        pending = JSON.parse(store.get(key()) || 'null');
      } catch {
        pending = null;
      }
      message = pending ? '上次更換尚未確認，請按「確認／重試更換」。' : '';
    }
    if (confirmed && board)
      message = '已確認更換，目前班級代碼：' + board.joinCode + '。已加入的學生不受影響。';
    button.hidden = !teacher;
    button.disabled = busy || !teacher;
    button.textContent = busy ? '正在更換…' : pending ? '確認／重試更換' : '重新產生班級代碼';
    status.textContent = message;
    confirm.disabled = busy || !teacher;
    if (!teacher) dialog.close();
  }
  async function commit() {
    // 更新後舊代碼可能仍顯示在已開啟的分享視窗。代碼文字與 QR 碼要取自同一份最新資料。
    const { board, token } = context();
    if (busy || board?.role !== 'teacher' || document.body.dataset.embed) return;
    if (!pending) {
      pending = { operationId: id(), baseRevision: board.joinCodeRevision || 1 };
      store.set(key(), JSON.stringify(pending));
    }
    const input = pending,
      epoch = ++generation;
    busy = true;
    confirmed = false;
    message = '正在保存新班級代碼…';
    sync();
    const current = () => epoch === generation && token === context().token;
    try {
      const r = await api('regenerateJoinCode', token, input);
      if (!current()) return;
      if (
        !r.saved ||
        !/^\d{6}$/.test(r.joinCode || '') ||
        !Number.isSafeInteger(r.joinCodeRevision)
      )
        throw { message: '尚未確認新代碼已保存。' };
      store.remove(key());
      pending = null;
      apply(r);
      confirmed = true;
    } catch (e) {
      if (!current()) return;
      if (
        ['INVALID_INPUT', 'FORBIDDEN', 'JOIN_CODE_CONFLICT', 'OPERATION_CONFLICT'].includes(e.code)
      ) {
        store.remove(key());
        pending = null;
        message = e.message;
        await refresh();
      } else message = (e.message || '連線中斷，尚未確認保存。') + ' 請按「確認／重試更換」。';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (epoch === generation) {
        busy = false;
        sync();
      }
    }
  }
  button.onclick = () => {
    if (busy || context().board?.role !== 'teacher' || document.body.dataset.embed) return;
    if (pending) return commit(); // The same operation was already confirmed before its first request.
    if (!dialog.open) {
      dialog.showModal();
      cancel.focus();
    }
  };
  cancel.onclick = () => dialog.close();
  confirm.onclick = () => {
    if (!dialog.open) return;
    dialog.close();
    return commit();
  };
  return {
    sync,
    reset() {
      generation++;
      busy = false;
      pending = null;
      sub = null;
      message = '';
      confirmed = false;
      dialog.close();
      button.hidden = true;
      status.textContent = '';
    },
  };
}
