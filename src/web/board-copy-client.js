import {confirmPurge, trashResult} from './teacher-home-client.js';
/**
 * 【繁體中文註解版】我的看板及整板複製介面
 * 讓老師選擇看板、輸入副本名稱並追蹤分段複製進度。大型附件可能需要多次請求才能完成。
 * 操作重試保留 operationId；畫面不能在伺服器確認所有附件完成之前宣稱副本已可使用。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { setupBoardDeletion } from './board-delete-client.js';
/**
 * setupBoardCopies — 讓老師選擇看板、輸入副本名稱並追蹤分段複製進度。大型附件可能需要多次請求才能完成。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupBoardCopies({
  api,
  context,
  id,
  store,
  handle,
  refresh = async () => {},
  onList = null,
}) {
  const $ = (name) => document.getElementById(name),
    dialog = $('boardCopyDialog'),
    listDialog = $('boardsDialog');
  let busy = false,
    pending = null,
    owner = null,
    generation = 0,
    migrationTarget = null;
  const canManage = () =>
    (context().board?.role === 'teacher' || context().home?.authorized) &&
    !context().board?.studentView &&
    !document.body.dataset.embed;
  const canCopy = () =>
    canManage() &&
    context().board?.role === 'teacher' &&
    !context().home?.active &&
    !context().board?.deleted;
  const deletion = setupBoardDeletion({
    api,
    context,
    id,
    canManage,
    handle,
    onDone: async (r) => {
      await (onList ? onList() : list());
      if (r?.boardId === (document.body.dataset.board || '')) await refresh();
    },
  });
  const key = () => 'mypad:board-copy:' + context().identity?.sub;
  function sync() {
    const visible = canCopy();
    $('copyBoardButton').hidden = !visible;
    $('myBoardsButton').hidden = !canManage();
    $('deletedMyBoards').hidden = !canManage();
    $('copyBoardButton').disabled = busy;
    $('myBoardsButton').disabled = busy;
    const sub = context().identity?.sub;
    if (sub !== owner) {
      owner = sub;
      try {
        pending = JSON.parse(store.get(key()) || 'null');
      } catch {
        pending = null;
      }
    }
  }
  const dates = document.createElement('div');
  dates.innerHTML = '<label>貼文顯示與活動時間<select id="copyTimeMode">' +
    '<option value="clear">清除時間，重新安排</option><option value="keep">沿用原時間</option>' +
    '<option value="shift">整體平移日期</option></select></label>' +
    '<label hidden>平移天數（負數提前）<input type="number" min="-3650" max="3650" value="7" id="copyShiftDays"></label>' +
    '<p role="status"></p>';
  const mode = dates.querySelector('select'), days = dates.querySelector('input');
  function showDates() {
    const board = context().board;
    const count = (board.posts || []).filter(p => p.displayWindow).length;
    const activities = Object.values(board.schedules || {}).filter(s => s.startAt || s.endAt).length;
    days.parentElement.hidden = mode.value !== 'shift';
    dates.querySelector('p').textContent = '目前可見範圍有 ' + count + ' 篇限時貼文、' + activities +
      ' 項排程。' + (mode.value === 'clear' ? '副本會解除時間限制，請先核對再邀請學生。' :
      mode.value === 'keep' ? '已到期的活動仍會截止。' : '開始與截止時間一起移動。') +
      '手動隱藏與鎖定維持不變。';
  }
  mode.onchange = showDates;
  function open() {
    sync();
    if (!canCopy() || busy) return;
    $('boardCopyTitleInput').value =
      pending?.title || context().board.title.slice(0, 116) + '（副本）';
    $('boardCopyTitleInput').disabled = !!pending;
    $('boardCopyTitleInput').closest('label').after(dates);
    if (pending && !pending.timeMode && !mode.querySelector('[value="legacy"]'))
      mode.add(new Option('接續先前複製（僅保留貼文時間）', 'legacy'));
    if (!pending) mode.querySelector('[value="legacy"]')?.remove();
    mode.value = pending ? pending.timeMode || 'legacy' : 'clear';
    days.value = String(pending?.shiftDays ?? 7);
    mode.disabled = days.disabled = !!pending;
    showDates();
    $('boardCopyCreate').hidden = false;
    $('boardCopyCreate').disabled = false;
    $('boardCopyCreate').textContent = pending ? '確認／重試複製' : '建立副本';
    $('boardCopyOpen').hidden = true;
    $('boardCopyStatus').textContent = pending ? '上次複製尚未確認，重試會接續同一個副本。' : '';
    dialog.showModal();
    (pending ? $('boardCopyCreate') : $('boardCopyTitleInput')).focus();
  }
  async function copy() {
    // 複製可能需要等候附件處理。失去回應時要接續同一筆工作，以免多產生一份看板。
    if (!canCopy() || busy) return;
    if (!pending) {
      const title = $('boardCopyTitleInput').value.trim();
      if (!title || title.length > 120) {
        $('boardCopyStatus').textContent = '請填寫 1～120 字的看板名稱。';
        return;
      }
      const shiftDays = mode.value === 'shift' ? days.valueAsNumber : 0;
      if (!Number.isInteger(shiftDays) || Math.abs(shiftDays) > 3650) {
        $('boardCopyStatus').textContent = '請填寫正負 3650 天內的整數。';
        days.focus();
        return;
      }
      pending = { operationId: id(), title, baseVersion: context().board.version, timeMode: mode.value, shiftDays };
      mode.disabled = days.disabled = true;
      store.set(key(), JSON.stringify(pending));
    }
    const token = context().token,
      run = ++generation;
    busy = true;
    sync();
    $('boardCopyTitleInput').disabled = true;
    $('boardCopyCreate').disabled = true;
    $('boardCopyClose').disabled = true;
    $('boardCopyStatus').textContent = '正在建立獨立看板，請稍候…';
    try {
      let r;
      do {
        r = await api('copyBoard', token, pending);
        if (run !== generation || token !== context().token) return;
        if (r.inProgress)
          $('boardCopyStatus').textContent =
            (r.phase === 'verify' ? '正在核對附件' : '正在複製附件') +
            '：' +
            r.copied +
            ' / ' +
            r.total +
            '。請保持此視窗開啟；中斷後可接續。';
      } while (r.inProgress);
      if (!r.saved) throw Error('尚未確認副本保存，請重試。');
      store.remove(key());
      pending = null;
      $('boardCopyCreate').hidden = true;
      $('boardCopyStatus').textContent =
        '已建立「' +
        r.title +
        '」：' +
        r.sectionCount +
        ' 個欄位、' +
        r.postCount +
        ' 篇貼文。新班級代碼：' +
        r.joinCode +
        '。';
      $('boardCopyOpen').href = r.url;
      $('boardCopyOpen').hidden = false;
      $('boardCopyOpen').focus();
    } catch (e) {
      if (run !== generation) return;
      const definitive = [
        'INVALID_INPUT',
        'FORBIDDEN',
        'BOARD_COPY_CONFLICT',
        'COPY_CONFLICT',
        'COPY_FILE',
        'BOARD_LIMIT',
        'PROTOTYPE_LIMIT',
        'OPERATION_CONFLICT',
        'BOARD_DELETED',
      ].includes(e.code);
      if (definitive) {
        store.remove(key());
        pending = null;
        $('boardCopyTitleInput').disabled = false;
        mode.disabled = days.disabled = false;
      }
      $('boardCopyStatus').textContent =
        (e.message || '尚未確認保存。') + (definitive ? '' : ' 請重試同一筆複製，不會重複建立。');
      $('boardCopyCreate').textContent = pending ? '確認／重試複製' : '建立副本';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        $('boardCopyCreate').disabled = false;
        $('boardCopyClose').disabled = false;
        sync();
      }
    }
  }
  async function list() {
    if (!canManage() || busy) return;
    const token = context().token,
      run = ++generation;
    if (!listDialog.open) listDialog.showModal();
    $('boardsList').replaceChildren();
    $('deletedBoardsList').replaceChildren();
    $('boardsStatus').textContent = '正在讀取我的看板…';
    try {
      const r = await api('listBoards', token);
      if (run !== generation || token !== context().token || !canManage()) return;
      for (const board of [...r.boards, ...(r.deletedBoards || [])]) {
        const row = document.createElement('div');
        row.className = 'board-list-row';
        const a = document.createElement(board.deleted ? 'span' : 'a');
        a.className = 'board-list-link';
        if (!board.deleted) {
          a.href = board.url;
          a.target = '_top';
        }
        a.textContent = board.title + (board.id === r.currentId ? '（目前看板）' : '');
        if (board.id === r.currentId) a.setAttribute('aria-current', 'page');
        row.append(a);
        if (board.storageReady && board.folderUrl) {
          const folder = document.createElement('a');
          folder.href = board.folderUrl;
          folder.target = '_blank';
          folder.rel = 'noopener';
          folder.textContent = 'Drive 資料夾';
          folder.className = 'button secondary small';
          row.append(folder);
        }
        deletion.decorate(row, board);
        $(board.deleted ? 'deletedBoardsList' : 'boardsList').append(row);
      }
      const empty = $('emptyManagedTrash');
      if (empty) {
        const mine = (r.deletedBoards || []).filter(b => b.isOwner);
        empty.disabled = !mine.length;
        empty.textContent = '清空回收桶（' + mine.length + '）';
        empty.onclick = async () => {
          if (!canManage() || busy || deletion.busy || empty.disabled || run !== generation) return;
          empty.disabled = true;
          try {
            const items = mine.map(b => [b.id, b.revision, b.title]);
            if (!await confirmPurge('將永久刪除您擁有的 ' + items.length + ' 個已刪除看板，以及其中所有人的貼文和專用教材。協同管理的看板會保留。')) return;
            if (run !== generation || !canManage() || token !== context().token) return;
            const result = await api('emptyBoardTrash', token, {operationId:id(), items});
            if (run !== generation || token !== context().token) return;
            if (!result.saved) throw Error('請重新整理後確認回收桶。');
            await list();
            if (token === context().token) $('boardsStatus').textContent = trashResult(result, '個看板');
          } catch (e) {
            if (run === generation) $('boardsStatus').textContent = e.message || '請重新整理後確認回收桶。';
          } finally {
            if (run === generation) empty.disabled = false;
          }
        };
      }
      $('deletedBoardsSection').hidden = !(r.deletedBoards || []).length;
      if (!r.boards.length) $('deletedBoardsSection').open = true;
      $('boardsStatus').textContent = r.boards.length
        ? '選擇要開啟的看板。刪除前會再次確認，可從「已刪除看板」還原。'
        : '目前沒有使用中的看板。請從下方還原一個看板，即可繼續使用。';
    } catch (e) {
      if (run === generation) {
        $('boardsStatus').textContent = e.message || '讀取失敗，請重新開啟。';
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    }
  }
  async function migrate() {
    if (!canManage() || busy) return;
    const token = context().token,
      run = ++generation;
    busy = true;
    $('cancelFolderMigration').hidden = true;
    $('migrateBoardFolders').disabled = true;
    $('boardsClose').disabled = true;
    sync();
    try {
      const all = await api('listBoards', token);
      if (run !== generation || token !== context().token) return;
      const boards = [...all.boards, ...(all.deletedBoards || [])].filter((b) => !b.storageReady);
      for (let i = 0; i < boards.length; i++) {
        migrationTarget = boards[i].id;
        let r;
        do {
          if (run !== generation || token !== context().token) return;
          $('boardsStatus').textContent =
            '正在整理 ' +
            (i + 1) +
            ' / ' +
            boards.length +
            '：「' +
            boards[i].title +
            '」。原檔保留；此看板暫停保存。';
          r = await api('migrateBoardStorage', token, { boardId: boards[i].id });
          if (!r.done && !Number.isInteger(r.copied))
            throw Error('尚未確認整理進度，請重新開啟後接續。');
        } while (!r.done);
      }
      migrationTarget = null;
      $('boardsStatus').textContent = '所有看板已使用獨立資料夾，原檔保留作為遷移備份。';
      await refresh();
    } catch (e) {
      if (run === generation) {
        $('boardsStatus').textContent =
          (e.message || '整理尚未完成。') +
          ' 已完成的進度會保留，再按一次即可接續；也可停止整理，恢復使用原資料。';
        $('cancelFolderMigration').hidden = migrationTarget === null;
      }
    } finally {
      if (run === generation) {
        busy = false;
        $('migrateBoardFolders').disabled = false;
        $('boardsClose').disabled = false;
        sync();
      }
    }
  }
  if ($('cancelFolderMigration'))
    $('cancelFolderMigration').onclick = async () => {
      if (!canManage() || busy || migrationTarget === null) return;
      const token = context().token,
        run = ++generation;
      busy = true;
      sync();
      try {
        await api('cancelBoardStorageMigration', token, { boardId: migrationTarget });
        if (run !== generation || token !== context().token) return;
        migrationTarget = null;
        $('cancelFolderMigration').hidden = true;
        $('boardsStatus').textContent = '已停止整理，恢復使用原資料。原檔與已建立的副本均保留。';
      } catch (e) {
        if (run === generation) $('boardsStatus').textContent = e.message || '尚未確認，請重試。';
      } finally {
        if (run === generation) {
          busy = false;
          sync();
        }
      }
    };
  $('copyBoardButton').onclick = open;
  $('boardCopyForm').onsubmit = (e) => {
    e.preventDefault();
    copy();
  };
  $('boardCopyClose').onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $('myBoardsButton').onclick = onList || list;
  $('deletedMyBoards').onclick = onList || list;
  $('boardsClose').onclick = () => listDialog.close();
  if ($('migrateBoardFolders')) $('migrateBoardFolders').onclick = migrate;
  return {
    sync,
    deletion,
    reset() {
      generation++;
      deletion.reset();
      busy = false;
      migrationTarget = null;
      if ($('cancelFolderMigration')) $('cancelFolderMigration').hidden = true;
      if ($('migrateBoardFolders')) $('migrateBoardFolders').disabled = false;
      $('boardsClose').disabled = false;
      pending = null;
      owner = null;
      dialog.close();
      listDialog.close();
      $('copyBoardButton').hidden = true;
      $('myBoardsButton').hidden = true;
      $('boardCopyClose').disabled = false;
    },
  };
}
