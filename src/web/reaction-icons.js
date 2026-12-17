/**
 * 【繁體中文註解版】四種表情的向量圖示
 * 集中定義讚、暖心、加油與大笑的 SVG，供貼文及留言一致使用。
 * 圖示資料為程式固定內容；使用者文字不得直接插入 SVG 標記。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Original vector artwork: crisp at classroom/projector sizes, with no remote
// image requests. Only these trusted paths are inserted as SVG markup.
const artwork = {
  like: '<circle cx="32" cy="32" r="30" fill="#2185ed"/><circle cx="25" cy="20" r="20" fill="#62baff" opacity=".32"/><g class="reaction-motion"><path d="M24 46V29l8-15c2-3 6-1 6 3v10h10c4 0 6 3 5 7l-4 14c-.6 2-2 3-5 3H32z" fill="#fff" stroke="#d5ecff" stroke-width="1.5" stroke-linejoin="round"/><rect x="13" y="28" width="11" height="23" rx="3" fill="#d0edff"/><circle cx="18.5" cy="45" r="1.6" fill="#2185ed"/></g>',
  heart:
    '<circle cx="32" cy="32" r="30" fill="#ffcb5b"/><circle cx="24" cy="20" r="20" fill="#ffeaa2" opacity=".48"/><path d="M19 25q4-5 8 0m11 0q4-5 8 0" fill="none" stroke="#69422f" stroke-width="3" stroke-linecap="round"/><path d="M27 32q5 4 10 0" fill="none" stroke="#69422f" stroke-width="2.6" stroke-linecap="round"/><g class="reaction-motion"><path d="M32 54C10 41 18 28 28 36l4 4 4-4c10-8 18 5-4 18" fill="#f45778" stroke="#d9325c" stroke-width="1.3"/><path d="M13 38q3 9 13 6m25-6q-3 9-13 6" fill="none" stroke="#ffe5a0" stroke-width="7" stroke-linecap="round"/></g>',
  cheer:
    '<circle cx="32" cy="32" r="30" fill="#9671e9"/><circle cx="24" cy="19" r="19" fill="#d2b8ff" opacity=".32"/><g class="reaction-spark" fill="#ffe38b"><path d="m13 12 1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z"/><path d="m49 9 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g><g class="reaction-motion"><path d="M25 51V39c-8-5-9-11-5-14 2-1 4 1 6 3V16c0-5 7-5 7 0v8-6c0-4 6-4 6 0v7-4c0-4 6-4 6 0v6c6-1 8 3 7 8l-4 9v7z" fill="#ffe0a3" stroke="#f3bf69" stroke-width="1.4" stroke-linejoin="round"/><path d="M27 31q7-4 15 1M33 17v10m6-7v7m6-3v5" fill="none" stroke="#dba854" stroke-width="1.5" stroke-linecap="round"/><path d="M25 49h23v7H25z" fill="#fff"/></g>',
  laugh:
    '<circle cx="32" cy="32" r="30" fill="#ffc83e"/><circle cx="23" cy="18" r="20" fill="#ffe986" opacity=".5"/><g class="reaction-motion"><path d="m17 20 8 5-8 3m30-8-8 5 8 3" fill="none" stroke="#69412e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 34q16 7 32 0c-1 24-31 24-32 0" fill="#713c32"/><path d="M19 36q13 5 26 0l-3 7H22z" fill="#fff"/><path d="M23 50q9-7 18 0-9 7-18 0" fill="#ef7480"/><path d="M12 28q-8 8-3 10c6 2 7-5 3-10m40 0q8 8 3 10c-6 2-7-5-3-10" fill="#6bc8ef"/></g>',
};
/**
 * reactionIcon：產生四種表情的 SVG 圖示，動畫由對應樣式控制。
 */
export function reactionIcon(key) {
  // 圖形與儲存的反應代號分開。換圖時保留代號，避免舊反應無法顯示。
  const span = document.createElement('span');
  span.className = 'reaction-art reaction-' + key;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML =
    '<svg viewBox="0 0 64 64" focusable="false" aria-hidden="true">' +
    (artwork[key] || artwork.like) +
    '</svg>';
  return span;
}
