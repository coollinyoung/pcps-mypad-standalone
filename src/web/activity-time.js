/**
 * 【繁體中文註解版】活動時間的共用判斷
 * 開始時間包含該秒，截止時間不包含該秒；資料保存 UTC，教師輸入及畫面固定臺北時間。
 * 全班與個別活動取交集；留言及表情只繼承投稿截止，不繼承投稿開始。瀏覽器以服務端時間校正，真正寫入仍由服務端時間決定。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Pure time rules shared by server authorization and browser status labels.
// Start is inclusive; end is exclusive. Saved instants are UTC, UI is Taipei.
export const TIMED_FEATURES = {
  posting: '學生投稿',
  comments: '留言與回覆',
  likes: '按讚與表情',
  polls: '全班投票',
  whiteboard: '全班便利貼白板',
  wordCloud: '全班文字雲',
  peerReview: '全班同儕互評',
  lottery: '老師抽籤',
};
export const scheduleKey = (kind, id = '') => (id ? kind + ':' + id : kind);
const millis = (value) => (value == null ? null : Date.parse(value));
/**
 * windowState：依目前時間與起訖判斷尚未開始、開放中或已截止。
 */
export function windowState(window = {}, now = Date.now()) {
  const start = millis(window.startAt),
    end = millis(window.endAt),
    at = typeof now === 'number' ? now : Date.parse(now);
  const status =
    start !== null && end !== null && start >= end
      ? 'empty'
      : end !== null && at >= end
        ? 'ended'
        : start !== null && at < start
          ? 'upcoming'
          : 'open';
  return {
    startAt: window.startAt || null,
    endAt: window.endAt || null,
    configured: start !== null || end !== null,
    status,
    open: status === 'open',
  };
}
/**
 * activityWindow — 合併全班與個別時間，取最晚開始及最早截止；不因空值清除另一層限制。
 */
export function activityWindow(board, kind, id = '', now = Date.now()) {
  const schedules = board?.activitySchedules || board?.schedules || {},
    rows = [schedules[kind]];
  if (id) rows.push(schedules[scheduleKey(kind === 'posting' ? 'section' : kind, id)]);
  // A submission deadline can optionally stop discussion/reactions too.
  // It never hides content and never inherits the submission start time.
  if (['comments', 'likes'].includes(kind))
    for (const key of ['posting', ...(id ? ['section:' + id] : [])]) {
      const row = schedules[key];
      if (row?.endAt && row.afterDeadline?.[kind] === false) rows.push({ endAt: row.endAt });
    }
  const starts = rows
      .filter((r) => r?.startAt)
      .map((r) => r.startAt)
      .sort(),
    ends = rows
      .filter((r) => r?.endAt)
      .map((r) => r.endAt)
      .sort();
  return windowState({ startAt: starts.at(-1) || null, endAt: ends[0] || null }, now);
}
/**
 * requireActivityTime — 所有參與寫入共用的時間閘門，截止即拒絕；拒絕不會改寫既有答案。
 */
export function requireActivityTime(board, kind, id = '', now = Date.now()) {
  const w = activityWindow(board, kind, id, now);
  if (w.open) return;
  const message =
    w.status === 'upcoming'
      ? '活動尚未開始，請在開放時間後送出。'
      : w.status === 'empty'
        ? '此活動與全班設定的時間沒有重疊，請聯絡老師調整。'
        : '活動已截止，既有內容仍保留，無法再新增或修改。';
  throw Object.assign(new Error(message), { code: 'ACTIVITY_TIME_CLOSED' });
}
/**
 * windowLabel：把活動時間狀態轉成使用者可讀的中文提示。
 */
export function windowLabel(window, now = Date.now()) {
  const w = windowState(window, now),
    fmt = (value) =>
      new Date(value).toLocaleString('zh-TW', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
  const label = {
    open: w.configured ? '開放中' : '不限時間',
    upcoming: '尚未開始',
    ended: '已截止',
    empty: '時段沒有重疊',
  }[w.status];
  return (
    label +
    (w.startAt ? ' · 開始 ' + fmt(w.startAt) : '') +
    (w.endAt ? ' · 截止 ' + fmt(w.endAt) : '') +
    (w.configured ? '（臺北）' : '')
  );
}

// Use the most recent server clock plus monotonic elapsed time. Changing a
// student's computer clock cannot extend the authorized submission period.
let clock = null;
/**
 * syncActivityClock — 保存服務端時間及單調時鐘參考點，降低學生修改電腦時鐘對畫面判斷的影響。
 */
export function syncActivityClock(serverNow) {
  // 借用服務端時間校正畫面提示，減少平板時鐘偏差。最後是否接受投稿仍由服務端判斷。
  const at = Date.parse(serverNow);
  if (Number.isFinite(at)) clock = { at, tick: globalThis.performance?.now?.() ?? Date.now() };
}
/**
 * activityNow：以伺服器時間校正前端時鐘，降低電腦時間錯誤造成的顯示偏差。
 */
export function activityNow() {
  return clock
    ? clock.at + (globalThis.performance?.now?.() ?? Date.now()) - clock.tick
    : Date.now();
}
/**
 * clientWindow：為前端組合目前活動的時間窗及參與狀態。
 */
export function clientWindow(board, kind, id = '') {
  return activityWindow(board, kind, id, activityNow());
}
/**
 * taipeiInput：將保存的時間轉成臺北時區的表單日期時間。
 */
export function taipeiInput(value) {
  if (!value) return '';
  return new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 19);
}
/**
 * inputInstant：把臺北時間表單值轉為保存用的時間字串。
 */
export function inputInstant(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value))
    throw Error('請填寫完整的日期與時間。');
  const full = value.length === 16 ? value + ':00' : value,
    date = new Date(full + '+08:00');
  if (!Number.isFinite(date.getTime()) || taipeiInput(date.toISOString()) !== full)
    throw Error('日期或時間不正確。');
  return date.toISOString();
}
