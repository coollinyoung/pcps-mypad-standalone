import { cleanInk, emptyInk } from './wall-ink.js';

// 白板獨立於牆面座標。第一次落筆後固定畫幅，使平板直立、橫放與投影時的筆跡仍然對齊。
export const pageWidth = 1200,
  pageHeight = 750;
export function sketchHeight(height = pageHeight) {
  if (!Number.isInteger(height) || height < 400 || height > 2000)
    throw Object.assign(new Error('白板尺寸不正確。'), { code: 'INVALID_INPUT' });
  return height;
}
export function sketchMarks(marks, height) {
  // 畫幅只定義起始視角。延伸筆跡仍由 cleanInk 驗證座標、筆數及點數。
  sketchHeight(height);
  const result = cleanInk({ ...emptyInk(), marks }).marks;
  for (const m of result) {
    if (m.a || m.end)
      throw Object.assign(new Error('白板筆跡超出範圍。'), { code: 'INVALID_INPUT' });
  }
  return result;
}

// 貼文預覽涵蓋原始區域與所有延伸筆跡，不採用任何人的檢視位置。
export function sketchBounds({ height = pageHeight, marks }) {
  let left = 0, top = 0, right = pageWidth, bottom = height;
  for (const m of marks) {
    const pad = m.type === 'arrow' ? m.w * 5 : m.w;
    for (const [x, y] of m.points) {
      left = Math.min(left, x - pad);
      top = Math.min(top, y - pad);
      right = Math.max(right, x + pad);
      bottom = Math.max(bottom, y + pad);
    }
  }
  return [left, top, right - left, bottom - top];
}

// COL-07 位置使用白板座標，縮放以適合整幅畫布為 100%。不在白板資料中接受 URL 或原始檔案。
export function sketchBackground(value) {
  if (!value || !Number.isInteger(value.zoom) || value.zoom < 10 || value.zoom > 500 ||
      !Number.isInteger(value.x) || !Number.isInteger(value.y) ||
      Math.abs(value.x) > pageWidth * 3 || Math.abs(value.y) > 6000)
    throw Object.assign(new Error('請確認白板底圖的位置與縮放比例（10% 至 500%）。'), { code: 'INVALID_INPUT' });
  return { zoom: value.zoom, x: value.x, y: value.y };
}

// 複製與課程 ZIP 只攜帶作品。新班級的成員與欄位對應可能不同，須由授課教師重新選擇共作範圍。
export function portableSketch(source) {
  return {
    height: sketchHeight(source.height), marks: sketchMarks(source.marks, source.height),
    ...(source.background != null ? { background: sketchBackground(source.background) } : {}),
  };
}
export function copySketch(source) {
  const marks = sketchMarks(source.marks, source.height).map((m, i) => ({ ...m, id: 'copy-' + i }));
  return {
    marks,
    height: sketchHeight(source.height),
    ...(source.background != null ? { background: sketchBackground(source.background) } : {}),
    mode: 'teacher',
    rev: 1,
    epoch: 1,
    next: nextStep(marks),
    receipts: [],
  };
}
export function nextStep(marks) {
  return marks.reduce((n, m) => (m.type === 'step' ? Math.max(n, m.number + 1) : n), 1);
}
