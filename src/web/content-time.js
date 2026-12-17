/**
 * 【繁體中文註解版】貼文與留言的明確時間顯示
 * 使用伺服器保存的 createdAt／updatedAt，格式固定為臺北時間並精確到秒。
 * 舊資料若沒有有效時間便顯示時間未提供，不以現在時間偽造投稿時間。文字透過 DOM textContent 輸出。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Display the server's saved timestamps, never the viewer's current clock.
// A fixed time zone keeps teachers, students and exports on the same timeline.
const formatter = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
/**
 * savedDate：將保存時間解析為有效日期，無效資料不冒充目前時間。
 */
function savedDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}
/**
 * formatContentTime：以臺北時區顯示完整日期與精確到秒的時間。
 */
export function formatContentTime(value) {
  // 儲存時間和畫面顯示分開。顯示字串適合閱讀，排序與排程仍要使用原始時間值。
  const date = savedDate(value);
  if (!date) return '時間未提供';
  const p = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${p.year}/${p.month}/${p.day} ${p.hour}:${p.minute}:${p.second}（臺北）`;
}
/**
 * createContentTimestamps：建立發布與修改時間的可讀文字及語意化 time 元素。
 */
export function createContentTimestamps(record, kind = 'post') {
  const box = document.createElement('div');
  box.className = 'content-timestamps';
  const rows = [[kind === 'post' ? '投稿' : '送出', record.createdAt]];
  if (record.updatedAt) rows.push([kind === 'post' ? '更新' : '已編輯', record.updatedAt]);
  for (const [label, value] of rows) {
    const date = savedDate(value),
      time = document.createElement(date ? 'time' : 'span');
    time.className = 'content-time';
    time.textContent = label + '：' + formatContentTime(value);
    if (date) {
      time.dateTime = date.toISOString();
      time.title = '臺北時間（UTC+08:00）';
    }
    box.append(time);
  }
  return box;
}
