/**
 * 【繁體中文註解版】看板刪除與還原的確認介面
 * 顯示刪除後無法進入的影響，使用者確認後才送出管理請求；取消不送出刪除。
 * 看板軟刪除仍保留資料供還原，服務端會檢查管理權限與管理版號。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupBoardDeletion — 顯示刪除後無法進入的影響，使用者確認後才送出管理請求；取消不送出刪除。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupBoardDeletion({ api, context, id, canManage, onDone, handle }) {
  const $ = (name) => document.getElementById(name),
    dialog = $('boardDeleteDialog');
  let target = null,
    pending = null,
    busy = false,
    generation = 0,
    uncertain = false;
  const current = (run, token) => run === generation && token === context().token && canManage();
  function ask(board) {
    if (!canManage() || busy) return;
    target = board;
    pending = null;
    uncertain = false;
    $('boardDeleteName').textContent = board.title;
    $('boardDeleteStatus').textContent = '';
    $('boardDeleteConfirm').disabled = false;
    $('boardDeleteConfirm').textContent = '確認刪除';
    $('boardDeleteCancel').disabled = false;
    $('boardDeleteCancel').textContent = '取消';
    dialog.showModal();
    $('boardDeleteCancel').focus();
  }
  function cancel() {
    if (busy) return;
    const reload = uncertain;
    dialog.close();
    target = null;
    pending = null;
    uncertain = false;
    if (reload) onDone(null);
  }
  async function remove() {
    // 移入回收區和還原都會使首頁卡片的狀態改變。使用者確認時看到的版本要一併送交服務端核對。
    if (!canManage() || !target || busy) return;
    pending ??= {
      boardId: target.id,
      expectedTitle: target.title,
      baseRevision: target.revision,
      operationId: id(),
    };
    const token = context().token,
      run = ++generation;
    busy = true;
    $('boardDeleteCancel').disabled = true;
    $('boardDeleteConfirm').disabled = true;
    $('boardDeleteStatus').textContent = '正在刪除看板，請稍候…';
    try {
      const r = await api('deleteBoard', token, pending);
      if (!current(run, token)) return;
      if (!r.saved || !r.deleted) throw Error('尚未確認刪除結果。');
      dialog.close();
      pending = null;
      target = null;
      uncertain = false;
      await onDone(r);
    } catch (e) {
      if (!current(run, token)) return;
      const definitive = [
        'INVALID_INPUT',
        'FORBIDDEN',
        'BOARD_STATE_CONFLICT',
        'BOARD_NOT_FOUND',
        'OPERATION_CONFLICT',
      ].includes(e.code);
      if (definitive) {
        pending = null;
        target = null;
        $('boardDeleteConfirm').hidden = true;
        $('boardDeleteCancel').textContent = '返回清單';
        uncertain = true;
      } else {
        uncertain = true;
        $('boardDeleteConfirm').textContent = '確認／重試刪除';
        $('boardDeleteCancel').textContent = '返回清單';
      }
      $('boardDeleteStatus').textContent = e.message || '尚未確認刪除結果，請重試同一筆操作。';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        $('boardDeleteCancel').disabled = false;
        $('boardDeleteConfirm').disabled = false;
      }
    }
  }
  function decorate(row, board) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = board.deleted ? 'secondary small' : 'danger-text small board-delete-button';
    button.textContent = board.deleted ? '還原' : '刪除';
    button.setAttribute('aria-label', (board.deleted ? '還原看板：' : '刪除看板：') + board.title);
    button.onclick = async () => {
      if (!canManage() || busy) return;
      if (!board.deleted) {
        $('boardDeleteConfirm').hidden = false;
        ask(board);
        return;
      }
      const token = context().token,
        run = ++generation,
        input = {
          boardId: board.id,
          expectedTitle: board.title,
          baseRevision: board.revision,
          operationId: id(),
        };
      busy = true;
      button.disabled = true;
      button.textContent = '還原中…';
      try {
        const r = await api('restoreBoard', token, input);
        if (!current(run, token)) return;
        if (!r.saved || r.deleted) throw Error('尚未確認還原結果。');
        await onDone(r);
      } catch (e) {
        if (current(run, token)) {
          handle(e);
          await onDone(null);
        }
      } finally {
        if (run === generation) {
          busy = false;
          button.disabled = false;
          button.textContent = '還原';
        }
      }
    };
    row.append(button);
  }
  $('boardDeleteConfirm').onclick = remove;
  $('boardDeleteCancel').onclick = cancel;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    cancel();
  });
  return {
    decorate,
    reset() {
      generation++;
      busy = false;
      target = null;
      pending = null;
      uncertain = false;
      dialog.close();
    },
    get busy() {
      return busy;
    },
  };
}
