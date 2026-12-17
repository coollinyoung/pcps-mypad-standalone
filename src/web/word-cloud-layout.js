/**
 * 【繁體中文註解版】文字雲詞頻轉為排版位置
 * 輸入詞彙與出現次數，依權重計算文字大小，再尋找不重疊的位置。
 * 這是呈現層，不能改寫原始答案或參與人數；同詞合併由服務端規則處理。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Deterministic placement with measured text bounds; the full counts remain available in a table.
export function layoutCloud(terms, measure, width = 1000, height = 560) {
  // 先放高頻詞，再沿螺旋尋找不重疊的位置。放不下才縮小，仍然放不下的詞計入 omitted，原始統計保留。
  const placed = [],
    ordered = terms
      .slice()
      .sort((a, b) => b.count - a.count || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0)),
    max = ordered[0]?.count || 1;
  for (const [index, term] of ordered.slice(0, 100).entries()) {
    let size = 22 + 66 * Math.sqrt(term.count / max),
      found = null;
    for (let shrink = 0; shrink < 8 && !found; shrink++, size *= 0.8) {
      const w = measure(term.text, size) + 16,
        h = size * 1.3 + 12;
      if (w > width || h > height) continue;
      for (let step = 0; step < 1600; step++) {
        const angle = step * 0.24 + index * 0.75,
          r = 2.5 * Math.sqrt(step),
          x = width / 2 + Math.cos(angle) * r * 4.8 - w / 2,
          y = height / 2 + Math.sin(angle) * r * 2.6 - h / 2;
        if (x < 6 || y < 6 || x + w > width - 6 || y + h > height - 6) continue;
        if (placed.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y))
          continue;
        found = { ...term, x, y, w, h, size, color: index % 6 };
        break;
      }
    }
    if (found) placed.push(found);
  }
  return { placed, omitted: terms.length - placed.length, width, height };
}
/**
 * wordCloudURL：建立指向特定文字雲活動的正式入口，保留看板識別。
 */
export function wordCloudURL(base, id) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('活動代碼無效。');
  const url = new URL(base);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('看板網址無效。');
  const board = url.searchParams.get('board');
  url.search = '';
  if (/^[a-f0-9]{64}$/.test(board || '')) url.searchParams.set('board', board);
  url.hash = '';
  url.searchParams.set('wordcloud', id);
  return url.href;
}
