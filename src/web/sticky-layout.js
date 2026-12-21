import { vividPaper, vividNames } from './vivid-colors.js';
/**
 * 【繁體中文註解版】便利貼座標、尺寸與縮圖的共用規則
 * 集中定義白板範圍、顏色、預設尺寸及最小最大大小；前後端採用相同驗證。
 * 縮放畫面不等於改變儲存座標，轉換時必須使用一致的縮放倍率。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
export const STICKY_COLORS = ['yellow', 'pink', 'blue', 'green', 'purple', 'orange', ...Object.keys(vividPaper)];
export const STICKY_PALETTE = {
  ...vividPaper,
  yellow: '#fff0ad',
  pink: '#f9d9e0',
  blue: '#d4e9fa',
  green: '#d8efcf',
  purple: '#e7defa',
  orange: '#ffd6ad',
};
export const STICKY_LABELS = {
  ...vividNames,
  yellow: '奶油黃',
  pink: '櫻花粉',
  blue: '天空藍',
  green: '薄荷綠',
  purple: '薰衣草紫',
  orange: '暖橘',
};
export const STICKY_WIDTH = 2400,
  STICKY_HEIGHT = 1600;
/**
 * stickySize：限制便利貼的寬高範圍。
 */
export function stickySize(n) {
  return { width: n.width ?? 240, height: n.height ?? 220 };
}
/**
 * validStickyRect：檢查便利貼位置與尺寸是否合法。
 */
export function validStickyRect(n) {
  // 座標以白板左上角為原點。不能只檢查起點，右下角也必須落在畫布範圍內。
  return (
    Number.isInteger(n.x) &&
    Number.isInteger(n.y) &&
    Number.isInteger(n.width) &&
    Number.isInteger(n.height) &&
    n.width >= 160 &&
    n.width <= 1200 &&
    n.height >= 140 &&
    n.height <= 1000 &&
    n.x >= 0 &&
    n.y >= 0 &&
    n.x + n.width <= STICKY_WIDTH &&
    n.y + n.height <= STICKY_HEIGHT
  );
}
/**
 * stickyPosition：把便利貼位置限制在允許的畫布範圍。
 */
export function stickyPosition(n) {
  const size = stickySize(n);
  return {
    ...size,
    x: Math.max(0, Math.min(STICKY_WIDTH - size.width, Math.round(n.x))),
    y: Math.max(0, Math.min(STICKY_HEIGHT - size.height, Math.round(n.y))),
  };
}
/**
 * resizeSticky：依拖曳邊緣計算新位置與尺寸並套用最小大小限制。
 */
export function resizeSticky(n, edge, dx, dy) {
  const { width, height } = stickySize(n),
    right = n.x + width,
    bottom = n.y + height;
  let x = n.x,
    y = n.y,
    w = width,
    h = height;
  if (edge.includes('e'))
    w = Math.max(160, Math.min(1200, STICKY_WIDTH - x, width + Math.round(dx)));
  if (edge.includes('s'))
    h = Math.max(140, Math.min(1000, STICKY_HEIGHT - y, height + Math.round(dy)));
  if (edge.includes('w')) {
    x = Math.max(0, right - 1200, Math.min(right - 160, n.x + Math.round(dx)));
    w = right - x;
  }
  if (edge.includes('n')) {
    y = Math.max(0, bottom - 1000, Math.min(bottom - 140, n.y + Math.round(dy)));
    h = bottom - y;
  }
  return { x, y, width: w, height: h };
}
/**
 * normalizeStickyDraft：整理便利貼草稿，補齊必要欄位並拒絕超限內容。
 */
export function normalizeStickyDraft(raw, fail) {
  // 草稿與已保存便利貼共用尺寸規則。若調整預設大小，要一併檢查沒有寬高的舊資料。
  if (!Array.isArray(raw) || raw.length > 500) fail('INVALID_INPUT', '便利貼草稿格式不正確。');
  const notes = raw.map((n) => {
    if (
      !n ||
      !/^[a-f0-9]{64}$/.test(n.id || '') ||
      typeof n.body !== 'string' ||
      !n.body.trim() ||
      n.body.length > 1000 ||
      !STICKY_COLORS.includes(n.color)
    )
      fail('INVALID_INPUT', '請檢查便利貼文字與顏色。');
    const rect = { x: n.x, y: n.y, ...stickySize(n) };
    if (!validStickyRect(rect)) fail('INVALID_INPUT', '便利貼位置或大小超出白板。');
    return { id: n.id, body: n.body.trim(), color: n.color, ...rect };
  });
  if (new Set(notes.map((n) => n.id)).size !== notes.length)
    fail('INVALID_INPUT', '便利貼識別碼重複。');
  return notes;
}
/**
 * stickyPreview：建立貼文卡片內的便利貼牆縮圖資料。
 */
export function stickyPreview(notes) {
  return (notes || [])
    .filter((n) => !n.deletedAt)
    .map((n) => ({ x: n.x, y: n.y, ...stickySize(n), color: n.color, body: n.body.slice(0, 160) }));
}
