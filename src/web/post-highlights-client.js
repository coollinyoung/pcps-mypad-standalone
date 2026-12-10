/**
 * 【繁體中文註解版】教師置頂及推薦操作
 * 在可管理貼文的選單顯示標記，提交明確目標狀態、版號與操作識別。
 * 學生只看結果，無法取得管理入口；操作成功後重新讀取看板，失敗保留原畫面狀態。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { highlightRevision } from './post-highlights.js';

const element = (tag, cls, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
/**
 * createHighlightBadges：建立置頂與教師推薦的可讀標記。
 */
export function createHighlightBadges(post) {
  const row = element('div', 'post-highlights', '');
  if (post.pinned === true) row.append(element('span', 'post-highlight pin-badge', '📌 置頂'));
  if (post.recommended === true)
    row.append(element('span', 'post-highlight recommendation-badge', '★ 教師推薦'));
  row.hidden = !row.children.length;
  return row;
}

/**
 * setupPostHighlights — 在可管理貼文的選單顯示標記，提交明確目標狀態、版號與操作識別。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupPostHighlights({ context, api, id, apply, refresh, render, tell, handle }) {
  const pending = new Set(),
    requests = new Map(),
    messages = new Map();
  let generation = 0;
  const allowed = () => context().board?.role === 'teacher' && !context().board?.studentView;
  const definitive = new Set([
    'INVALID_INPUT',
    'FORBIDDEN',
    'NOT_FOUND',
    'HIGHLIGHT_CONFLICT',
    'OPERATION_CONFLICT',
    'STUDENT_VIEW_READ_ONLY',
  ]);
  async function commit(input) {
    const postId = input.postId;
    if (!allowed() || pending.has(postId)) return;
    const { token } = context(),
      epoch = generation;
    requests.set(postId, input);
    pending.add(postId);
    messages.set(postId, '正在儲存標記…');
    render(true);
    try {
      const result = await api('setPostHighlight', token, input);
      if (epoch !== generation || token !== context().token) return;
      if (!result.saved) throw { message: '尚未確認保存。' };
      requests.delete(postId);
      messages.delete(postId);
      pending.delete(postId);
      apply(result.board);
      tell(
        (input.kind === 'pinned' ? '置頂' : '教師推薦') + (input.value ? '已設定。' : '已取消。'),
      );
    } catch (error) {
      if (epoch !== generation || token !== context().token) return;
      if (error.code === 'LOGIN_REQUIRED') {
        handle(error);
        return;
      }
      const definite = definitive.has(error.code);
      if (definite) requests.delete(postId);
      messages.set(
        postId,
        (error.message || '連線中斷。') + (definite ? '' : ' 尚未確認保存，請重試。'),
      );
      tell(messages.get(postId), true);
      if (definite)
        try {
          await refresh();
        } catch {
          /* Keep the saved board and visible error until the next refresh. */
        }
    } finally {
      if (epoch === generation) {
        pending.delete(postId);
        render(true);
      }
    }
  }
  function decorate(card, post) {
    card.dataset.pinned = String(post.pinned === true);
    const badges = createHighlightBadges(post);
    card.querySelector('h3')?.before(badges);
    if (!allowed()) return;
    let menu = card.querySelector('.post-menu'),
      actions = card.querySelector('.post-menu-actions');
    if (!menu) {
      menu = element('details', 'post-menu', '');
      const summary = element('summary', '', '⋯');
      summary.setAttribute('aria-label', '貼文選單：' + post.title);
      actions = element('div', 'post-menu-actions', '');
      menu.append(summary, actions);
      card.prepend(menu);
    }
    for (const [kind, on, off] of [
      ['pinned', '置頂至欄位上方', '取消置頂'],
      ['recommended', '標記教師推薦', '取消教師推薦'],
    ]) {
      const button = element('button', 'post-highlight-control', post[kind] === true ? off : on);
      button.type = 'button';
      button.dataset.highlight = kind;
      button.setAttribute('aria-pressed', String(post[kind] === true));
      button.disabled = pending.has(post.id) || requests.has(post.id);
      button.onclick = () => {
        menu.open = false;
        commit({
          operationId: id(),
          postId: post.id,
          kind,
          value: post[kind] !== true,
          baseRevision: highlightRevision(post),
        });
      };
      actions.append(button);
    }
    if (messages.has(post.id)) {
      const status = element('div', 'post-highlight-status', messages.get(post.id));
      status.setAttribute('role', 'status');
      card.append(status);
      if (requests.has(post.id) && !pending.has(post.id)) {
        const retry = element('button', 'small post-highlight-retry', '重試保存標記');
        retry.type = 'button';
        retry.onclick = () => commit(requests.get(post.id));
        status.append(retry);
      }
    }
  }
  return {
    decorate,
    reset() {
      generation++;
      pending.clear();
      requests.clear();
      messages.clear();
    },
  };
}
