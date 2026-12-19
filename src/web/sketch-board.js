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
  const bottom = sketchHeight(height);
  const result = cleanInk({ ...emptyInk(), marks }).marks;
  for (const m of result) {
    if (m.a || m.end || m.points.some(([x, y]) => x < 0 || x > pageWidth || y < 0 || y > bottom))
      throw Object.assign(new Error('白板筆跡超出範圍。'), { code: 'INVALID_INPUT' });
  }
  return result;
}

// 複製與課程 ZIP 只攜帶作品。新班級的成員與欄位對應可能不同，須由授課教師重新選擇共作範圍。
export function portableSketch(source) {
  return { height: sketchHeight(source.height), marks: sketchMarks(source.marks, source.height) };
}
export function copySketch(source) {
  const marks = sketchMarks(source.marks, source.height).map((m, i) => ({ ...m, id: 'copy-' + i }));
  return {
    marks,
    height: sketchHeight(source.height),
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
