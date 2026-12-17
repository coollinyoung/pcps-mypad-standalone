/**
 * 【繁體中文註解版】建立全新空白看板的對話框
 * 收集看板名稱，以唯一 operationId 請求伺服器建立，成功後前往該看板的正式分享入口。
 * 空白牆從一個「新欄位」開始，由本機服務建立獨立看板並提交至 SQLite；不能只在瀏覽器複製空白畫面。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupBlankBoards — 收集看板名稱，以唯一 operationId 請求伺服器建立，成功後前往該看板的正式分享入口。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupBlankBoards({ api, context, id, store, handle, onCreated = () => {} }) {
  const $ = (n) => document.getElementById(n),
    dialog = $('blankBoardDialog'),
    buttons = ['newBoardButton', 'menuNewBoard', 'boardsNewBoard'].map($);
  let busy = false,
    pending = null,
    sub = null,
    generation = 0,
    created = null;
  const allowed = () =>
    (context().board?.role === 'teacher' || context().home?.authorized) &&
    !context().board?.studentView &&
    !document.body.dataset.embed;
  const key = () => 'mypad:blank-board:' + context().identity?.sub;
  function sync() {
    for (const b of buttons) {
      b.hidden = !allowed();
      b.disabled = busy;
    }
    if (sub !== context().identity?.sub) {
      sub = context().identity?.sub;
      try {
        pending = JSON.parse(store.get(key()) || 'null');
      } catch {
        pending = null;
      }
    }
    if (!allowed() && dialog.open) dialog.close();
  }
  function open() {
    sync();
    if (!allowed() || busy) return;
    $('functionDrawer').close();
    $('boardsDialog').close();
    $('blankBoardName').value = pending?.title || '未命名看板';
    $('blankBoardName').disabled = !!pending;
    $('blankBoardCreate').hidden = false;
    $('blankBoardCreate').textContent = pending ? '確認／重試建立' : '建立空白看板';
    $('blankBoardOpen').hidden = true;
    $('blankBoardStatus').textContent = pending ? '上次建立尚未確認，重試會接續同一個看板。' : '';
    dialog.showModal();
    $('blankBoardName').focus();
    $('blankBoardName').select();
  }
  async function create(e) {
    // 建立成功和瀏覽器切換頁面是兩個步驟。已經取得看板的情況下，重開網址即可，不應再建立一次。
    e.preventDefault();
    if (!allowed() || busy) return;
    const title = $('blankBoardName').value.trim();
    if (!title || title.length > 120) {
      $('blankBoardStatus').textContent = '請填寫 1～120 字的看板名稱。';
      return;
    }
    if (!pending) {
      pending = {
        title,
        operationId: id(),
        ...(context().home?.active ? { sourceBoardId: context().home.sourceBoardId } : {}),
      };
      store.set(key(), JSON.stringify(pending));
    }
    const token = context().token,
      run = ++generation;
    busy = true;
    sync();
    $('blankBoardName').disabled = true;
    $('blankBoardCreate').disabled = true;
    $('blankBoardClose').disabled = true;
    $('blankBoardStatus').textContent = '正在建立空白看板並保存至這台電腦…';
    try {
      const r = await api('createBlankBoard', token, pending);
      if (run !== generation || token !== context().token || !allowed()) return;
      if (!r.saved) throw Error('尚未確認保存。');
      store.remove(key());
      pending = null;
      created = r;
      $('blankBoardCreate').hidden = true;
      $('blankBoardOpen').href = r.url;
      $('blankBoardOpen').hidden = false;
      $('blankBoardStatus').textContent =
        '已建立「' +
        r.title +
        '」，已獨立保存至這台電腦。1 個空欄位、0 篇貼文；班級代碼 ' +
        r.joinCode +
        '。';
      $('blankBoardOpen').focus();
    } catch (e) {
      if (run !== generation) return;
      const definite = [
        'INVALID_INPUT',
        'FORBIDDEN',
        'BOARD_LIMIT',
        'OPERATION_CONFLICT',
        'BOARD_DELETED',
      ].includes(e.code);
      if (definite) {
        store.remove(key());
        pending = null;
        $('blankBoardName').disabled = false;
      }
      $('blankBoardStatus').textContent =
        (e.message || '尚未確認保存。') + (definite ? '' : ' 請重試，不會重複建立。');
      $('blankBoardCreate').textContent = pending ? '確認／重試建立' : '建立空白看板';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        $('blankBoardCreate').disabled = false;
        $('blankBoardClose').disabled = false;
        sync();
      }
    }
  }
  function close() {
    dialog.close();
    if (created) {
      const result = created;
      created = null;
      onCreated(result);
    }
  }
  buttons.forEach((b) => (b.onclick = open));
  $('blankBoardForm').onsubmit = create;
  $('blankBoardClose').onclick = close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    if (!busy) close();
  };
  return {
    sync,
    open,
    reset() {
      generation++;
      busy = false;
      pending = null;
      sub = null;
      created = null;
      dialog.close();
      $('blankBoardOpen').hidden = true;
      $('blankBoardCreate').disabled = false;
      $('blankBoardClose').disabled = false;
      buttons.forEach((b) => (b.hidden = true));
    },
  };
}
