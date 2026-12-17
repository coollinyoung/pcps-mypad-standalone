/**
 * 【繁體中文註解版】四種表情的摘要與相容規則
 * 將舊版按讚映射為讚，彙總讚、暖心、加油、大笑與目前使用者的選擇。
 * 每人每則內容保留一種表情；真正寫入與權限檢查由核心模組執行。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Stable stored keys; labels may change without rewriting classroom data.
export const REACTIONS = [
  { key: 'like', label: '讚' },
  { key: 'heart', label: '暖心' },
  { key: 'cheer', label: '加油' },
  { key: 'laugh', label: '大笑' },
];
export const reactionLabel = (key) => REACTIONS.find((r) => r.key === key)?.label || '讚';
export const validReaction = (key) => REACTIONS.some((r) => r.key === key);
// Records written before reactions had only `liked: true`. Read them as a
// thumbs-up without performing a migration or losing their revision history.
export const storedReaction = (record) =>
  record?.liked ? (validReaction(record.reaction) ? record.reaction : 'like') : null;
/**
 * reactionView：整理表情統計與本人選擇，供卡片或留言呈現。
 */
export function reactionView(records = [], identity) {
  // 畫面只需各種反應的統計與目前使用者的選擇。擴充反應類型時同時核對舊資料的顯示。
  const reactionCounts = Object.fromEntries(REACTIONS.map((r) => [r.key, 0]));
  for (const record of records) {
    const key = storedReaction(record);
    if (key) reactionCounts[key]++;
  }
  const mine = records.find((r) => r.sub === identity.sub),
    reaction = storedReaction(mine);
  return {
    likeCount: Object.values(reactionCounts).reduce((a, b) => a + b, 0),
    liked: !!reaction,
    likeRevision: mine?.revision || 0,
    reaction,
    reactionCounts,
  };
}
