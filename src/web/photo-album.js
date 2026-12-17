/**
 * 【繁體中文註解版】相片集數量、檔案大小與排序規則
 * 相片集最多 20 張；單檔及整篇附件容量在這裡與核心規則共同檢查。
 * 檔案類型、總量及索引是資料規則，不能只依賴檔案選擇器的 accept 屬性。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
export const MAX_ALBUM_ITEMS = 20;
export const MAX_POST_BYTES = 1024 * 1024 * 1024;
export const isPhoto = (a) => !!a && /^image\/(jpeg|png|webp|gif)$/i.test(a.mime || a.type || '');
export const albumPhotos = (post) =>
  post?.photoLayout === 'album' ? (post.attachments || []).filter(isPhoto) : [];

// Move only between photo slots; other attachments keep their relative positions.
/**
 * movePhoto：在相片集中調整圖片順序，不更動附件內容。
 */
export function movePhoto(items, id, direction) {
  // 相簿排序使用附件清單的位置。調動一張照片時要保留它的檔案識別及其他附件的相對順序。
  const slots = items.map((a, i) => (isPhoto(a) ? i : -1)).filter((i) => i >= 0),
    photos = slots.map((i) => items[i]),
    at = photos.findIndex((a) => a.id === id);
  if (at < 0 || ![-1, 1, 'cover'].includes(direction)) return items;
  const to = direction === 'cover' ? 0 : at + direction;
  if (to < 0 || to >= photos.length || at === to) return items;
  const next = [...items];
  photos.splice(to, 0, photos.splice(at, 1)[0]);
  slots.forEach((slot, i) => (next[slot] = photos[i]));
  return next;
}

/**
 * attachmentProblem：回傳附件數量、大小或種類限制的中文原因。
 */
export function attachmentProblem(items, layout = 'list') {
  const limit = MAX_ALBUM_ITEMS;
  if (items.length > limit)
    return layout === 'album'
      ? `相片集的照片、檔案與連結合計最多 ${MAX_ALBUM_ITEMS} 項。`
      : '每篇最多 20 個附件或連結。';
  if (items.reduce((n, a) => n + (a.size || 0), 0) > MAX_POST_BYTES)
    return '每篇檔案合計最多 1 GB。';
  return '';
}
