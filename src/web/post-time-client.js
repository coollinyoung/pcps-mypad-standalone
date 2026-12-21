import { activityNow, inputInstant, taipeiInput, windowState } from './activity-time.js';
import { nextPostChangeAt, postInWindow, postVisibleAt } from './post-time.js';

const byId = (id) => document.getElementById(id);
const local = (iso) => taipeiInput(iso).replace('T', ' ').replace(/:00$/, '');
function caption(w, now) {
  const { status } = windowState(w, now);
  if (status === 'upcoming') return '預定 ' + local(w.startAt) + ' 顯示';
  if (status === 'ended') return '已於 ' + local(w.endAt) + ' 停止顯示';
  return w.endAt ? '顯示至 ' + local(w.endAt) : '已開始顯示';
}

export function setupPostTime(changed) {
  const panel = byId('postTimePanel'), start = byId('postStartAt'), end = byId('postEndAt');
  const draft = () => ({ start: start.value, end: end.value });
  function read() {
    const startAt = inputInstant(start.value), endAt = inputInstant(end.value);
    if (startAt && endAt && endAt <= startAt)
      throw Error('停止顯示時間必須晚於開始顯示時間。');
    return startAt || endAt ? { startAt, endAt } : null;
  }
  function sync() {
    if (panel.hidden) return;
    let label = '立即顯示，不限期限', error = '';
    try {
      const w = read();
      if (w) label = caption(w, activityNow());
    } catch (e) {
      label = '請檢查時間';
      error = e.message;
    }
    byId('postTimeLabel').textContent = label;
    byId('postTimeError').textContent = error;
    end.setCustomValidity(error);
  }
  function fill(teacher, w, saved) {
    panel.hidden = !teacher;
    start.value = teacher ? (saved?.start ?? taipeiInput(w?.startAt)) : '';
    end.value = teacher ? (saved?.end ?? taipeiInput(w?.endAt)) : '';
    end.setCustomValidity('');
    panel.open = !!(start.value || end.value);
    sync();
  }
  panel.addEventListener('input', sync);
  panel.addEventListener('change', sync);
  for (const input of [start, end]) input.oninvalid = () => { panel.open = true; };
  byId('postTimeClear').onclick = () => {
    start.value = end.value = '';
    sync();
    changed();
  };
  function submitLabel(editing) {
    if (editing) return '儲存變更';
    if (!panel.hidden && start.value) {
      try {
        if (Date.parse(inputInstant(start.value)) > activityNow()) return '排程發布';
      } catch { /* 輸入中由日期欄位提示。 */ }
    }
    return '發布';
  }
  return { draft, fill, read, submitLabel };
}

// 教師保留原順序供整欄複製，閱讀器、相簿、匯出及投影只使用當下的牆面。
export function createPostClock(current, onBoundary) {
  let timer;
  function stop() { clearTimeout(timer); }
  function receive(board) {
    stop();
    if (board.deleted || !board.posts) return;
    const all = board.posts, teacher = board.role === 'teacher';
    if (teacher) board.teacherPosts = all;
    function partition(now) {
      // 教師的隱藏卡片留在原位。排程仍獨立生效，解除隱藏不會提前發布。
      const visible = teacher ? postInWindow : postVisibleAt;
      board.posts = all.filter((post) => visible(post, now));
      if (teacher) board.scheduledPosts = all.filter((post) => !postInWindow(post, now));
    }
    // 即使重新讀取暫時失敗，已取得的貼文仍要按時撤下。
    function schedule(at) {
      // 到達排程邊界時再向服務端取得可見內容，不能事先把尚未公開的貼文放在學生端等待顯示。
      if (!at) return;
      const check = () => {
        if (current() !== board) return;
        const now = activityNow();
        if (now < at) return schedule(at);
        partition(now);
        schedule(nextPostChangeAt({ sections: board.sections, posts: all }, now));
        onBoundary();
      };
      timer = setTimeout(check, Math.max(0, Math.min(at - activityNow() + 5, 2147483647)));
    }
    partition(activityNow());
    schedule(board.nextPostChangeAt);
  }
  return { receive, stop };
}

export function appendScheduled(col, board, section, el, edit, remove) {
  const posts = board.scheduledPosts?.filter((p) => p.sectionId === section.id);
  if (board.role !== 'teacher' || !posts?.length) return;
  const list = el('details', 'scheduled-posts');
  list.append(el('summary', '', '排程與已到期（' + posts.length + '）'));
  for (const p of posts) {
    const row = el('div', 'scheduled-row');
    row.append(el('strong', '', p.title), el('small', '', caption(p.displayWindow, activityNow())));
    if (p.isMine) {
      const open = el('button', '', '編輯貼文');
      open.onclick = () => edit(null, p);
      row.append(open);
    }
    if (p.canDelete || p.isMine) {
      const trash = el('button', 'danger-text', '刪除貼文');
      trash.onclick = () => remove(p);
      row.append(trash);
    }
    list.append(row);
  }
  col.append(list);
}

export function appendTimeBadge(card, post, el) {
  if (post.displayWindow?.endAt)
    card.append(el('small', 'post-time-badge', '顯示至 ' + local(post.displayWindow.endAt) + '（臺北）'));
}
