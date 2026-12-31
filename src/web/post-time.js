import { windowState } from './activity-time.js';

// 貼文的可見時段獨立於學生投稿和互動時段。舊貼文及清除排程都不受限制。
export function validDisplayWindow(value) {
  if (value == null) return true;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  const { startAt, endAt } = value;
  const valid = (v) => v == null || (
    typeof v === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 19) === v.slice(0, 19)
  );
  return (startAt != null || endAt != null) && valid(startAt) && valid(endAt) &&
    (!startAt || !endAt || Date.parse(startAt) < Date.parse(endAt));
}

export function postVisibleAt(post, now = Date.now()) {
  // 隱藏優先於排程。所有學生資料、附件及分享均須使用此判斷。
  return post.hiddenByTeacher !== true && postInWindow(post, now);
}

export function postInWindow(post, now = Date.now()) {
  return !post.displayWindow || windowState(post.displayWindow, now).open;
}

// 時間跨界不會修改看板版號。只傳下一次切換時間，不下發尚未公開的貼文。
export function nextPostChangeAt(board, now = Date.now()) {
  let next = Infinity;
  const l=board.lesson;
  if(l){
    for(const x of [l.rule,...(l.columns||[])]){
      if(x?.mode==='timed' && x.at>now) next=Math.min(next,x.at);
    }
    if(l.timer && l.timer.paused==null && l.timer.end>now) next=Math.min(next,l.timer.end);
  }
  const hidden = new Set(board.sections.filter((s) => s.hidden).map((s) => s.id));
  for (const post of board.posts) {
    if (!post.displayWindow || post.deletedAt || post.status !== 'published' ||
        hidden.has(post.sectionId)) continue;
    const { startAt, endAt } = post.displayWindow;
    for (const value of [startAt, endAt]) {
      const at = Date.parse(value);
      if (at > now && at < next) next = at;
    }
  }
  return Number.isFinite(next) ? next : null;
}

export function pollVersion(version, changeAt, displayRevision) {
  // 即使沒有寫入，看板也可能因排程到期而改變。比較版本時還須納入下次切換時間與顯示名稱版本。
  const key = changeAt ? version + '@' + changeAt : version;
  return displayRevision ? key + '#' + displayRevision : key;
}

export function boardUnchanged(board, knownVersion, displayRevision) {
  if (knownVersion == null) return false;
  return knownVersion === pollVersion(board.version, nextPostChangeAt(board), displayRevision);
}
