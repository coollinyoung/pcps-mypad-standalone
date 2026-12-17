/**
 * 【繁體中文註解版】貼文置頂與教師推薦標記
 * 置頂是穩定分組，維持原本相對順序；取消置頂即可回到保存的排序。
 * 標記版號與貼文編輯版號分開，避免教師推薦干擾作者修改內容。權限寫入在核心規則再次檢查。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Stable partition: pins float above ordinary posts without overwriting their
// saved order. Unpinning therefore restores the post to its original position.
export function pinnedFirst(posts) {
  return [...posts.filter((p) => p.pinned === true), ...posts.filter((p) => p.pinned !== true)];
}
/**
 * highlightRevision：取得貼文標記的專用版本。
 */
export function highlightRevision(post) {
  return Number.isInteger(post.highlightRevision) ? post.highlightRevision : 1;
}
/**
 * highlightLabels：把置頂與推薦狀態轉成顯示名稱。
 */
export function highlightLabels(post) {
  // 徽章是貼文狀態的顯示結果。增加標示時仍須讓排序規則只依適用的置頂狀態運作。
  return [post.pinned === true ? '置頂' : '', post.recommended === true ? '教師推薦' : ''].filter(
    Boolean,
  );
}
