/**
 * 【繁體中文註解版】欄位及貼文複製按鈕的介面流程
 * 以原資料版號及 operationId 呼叫 copyItem，保存後重新讀取看板。
 * 確認可操作角色與忙碌狀態只是使用體驗，最終仍由服務端規則把關。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { mayPostToSection } from './group-access.js';
/**
 * setupCopying — 以原資料版號及 operationId 呼叫 copyItem，保存後重新讀取看板。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupCopying({ context, api, id, apply, refresh, tell, handle, store }) {
  const $ = (name) => document.getElementById(name),
    dialog = $('copyDialog');
  let busy = false,
    pending = null,
    identity = null,
    generation = 0;
  const key = (sub) => 'mypad:copy:' + sub;
  const definitive = new Set([
    'ACTIVITY_TIME_CLOSED',
    'INVALID_INPUT',
    'FORBIDDEN',
    'GROUP_POST_FORBIDDEN',
    'BOARD_LOCKED',
    'JOIN_REQUIRED',
    'MEMBER_REMOVED',
    'COPY_CONFLICT',
    'COPY_FILE',
    'SECTION_NOT_FOUND',
    'NOT_FOUND',
    'SECTION_LIMIT',
    'PROTOTYPE_LIMIT',
    'FILE_LIMIT',
    'BOARD_SIZE',
  ]);
  function sync() {
    if (context().board?.studentView) {
      $('retryCopyButton').hidden = true;
      return;
    }
    const sub = context().identity?.sub;
    if (sub !== identity) {
      identity = sub;
      try {
        pending = JSON.parse(store.get(key(sub)) || 'null');
      } catch {
        pending = null;
      }
    }
    $('retryCopyButton').hidden = !pending;
    $('retryCopyButton').disabled = busy;
    document.querySelectorAll('.copy-control').forEach((b) => (b.disabled = busy));
  }
  function show() {
    if (!dialog.open) dialog.showModal();
    $('copyTitle').textContent = pending?.kind === 'section' ? '複製欄位' : '複製貼文';
  }
  function clear(sub) {
    store.remove(key(sub));
    pending = null;
    sync();
  }
  async function commit() {
    // 複製操作使用來源與目標兩組識別碼。若目標欄位在確認期間發生變動，仍須以最新權限為準。
    if (busy || !pending) return;
    const { token, identity: person } = context(),
      input = pending,
      run = ++generation;
    busy = true;
    show();
    sync();
    $('copyRetry').hidden = true;
    $('copyClose').disabled = true;
    $('copyStatus').textContent =
      input.kind === 'section' ? '正在複製欄位及其中的貼文…' : '正在複製貼文…';
    const current = () =>
      run === generation && person.sub === context().identity?.sub && token === context().token;
    try {
      const r = await api('copyItem', token, input);
      if (!current()) return;
      if (!r.saved) throw { message: '尚未確認保存，請重試同一筆複製。' };
      clear(person.sub);
      dialog.close();
      apply(r.board);
      const result = r.result,
        target =
          result.kind === 'section'
            ? document.getElementById('section-' + result.sectionId)
            : [...document.querySelectorAll('.card[data-post-id]')].find(
                (e) => e.dataset.postId === result.postId,
              );
      if (target) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        const focus = target.querySelector(result.kind === 'section' ? 'h2' : 'h3');
        if (focus) {
          focus.tabIndex = -1;
          focus.focus({ preventScroll: true });
        }
        target.classList.add('post-move-saved');
        setTimeout(() => target.classList.remove('post-move-saved'), 1800);
      }
      tell(
        '已複製「' +
          result.name +
          '」' +
          (result.kind === 'section' ? '，共 ' + result.count + ' 篇貼文' : '') +
          '。' +
          (result.pending ? '待審貼文仍須老師核准。' : '') +
          '副本的留言、讚與投票票數從零開始。',
      );
    } catch (e) {
      if (!current()) return;
      if (definitive.has(e.code)) {
        clear(person.sub);
        $('copyStatus').textContent = e.message || '無法複製，請更新看板後重新操作。';
        $('copyRetry').hidden = true;
        await refresh();
      } else {
        $('copyStatus').textContent =
          (e.message || '連線中斷，尚未確認複製結果。') + ' 請按「確認／重試」；不會重複建立副本。';
        $('copyRetry').hidden = false;
      }
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        $('copyClose').disabled = false;
        sync();
      }
    }
  }
  function start(kind, source) {
    sync();
    if (busy) return;
    if (pending) {
      show();
      $('copyStatus').textContent = '上一筆複製尚未確認。請先確認結果，再建立下一個副本。';
      $('copyRetry').hidden = false;
      return;
    }
    const b = context().board;
    pending = {
      kind,
      sourceId: source.id,
      operationId: id(),
      ...(kind === 'post'
        ? { baseRevision: source.revision }
        : {
            baseSectionsRevision: b.sectionsRevision,
            sourcePosts: (b.teacherPosts || b.posts)
              .filter((p) => p.sectionId === source.id)
              .map((p) => ({ id: p.id, revision: p.revision })),
          }),
    };
    store.set(key(context().identity.sub), JSON.stringify(pending));
    commit();
  }
  function add(menu, label, kind, source) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'copy-control';
    b.textContent = label;
    b.disabled = busy;
    b.onclick = () => {
      menu.open = false;
      start(kind, source);
    };
    menu
      .querySelector(kind === 'section' ? '.column-menu-actions' : '.post-menu-actions')
      .prepend(b);
  }
  $('copyRetry').onclick = commit;
  $('copyClose').onclick = () => dialog.close();
  $('retryCopyButton').onclick = () => {
    show();
    $('copyStatus').textContent = '確認上一筆複製的保存結果；不會重複建立副本。';
    $('copyRetry').hidden = false;
  };
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  return {
    sync,
    section(head, s) {
      if (context().board?.role === 'teacher')
        add(head.querySelector('.column-menu'), '複製欄位', 'section', s);
    },
    post(card, p) {
      if (
        context().board?.role === 'teacher' ||
        (p.isMine && !context().board?.locked && mayPostToSection(context().board, p.sectionId))
      )
        add(card.querySelector('.post-menu'), '複製貼文', 'post', p);
    },
    reset() {
      generation++;
      busy = false;
      pending = null;
      identity = null;
      dialog.close();
      $('copyClose').disabled = false;
    },
  };
}
