/**
 * 【繁體中文註解版】分享圖片與 PDF 的畫面排版
 * 依紙張、方向與講義／投影片選項產生可下載的視覺內容。
 * 大量內容需要分頁，輸出前要等需要的圖片載入；純資料匯出請看 share-data.js。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { highlightLabels } from './post-highlights.js';
import { formatContentTime } from './content-time.js';
import { orderedPosts } from './share-data.js';
export const paperSize = (paper = 'a4', landscape = false) => {
  const sizes = { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6] },
    s = sizes[paper] || sizes.a4;
  return landscape ? [s[1], s[0]] : s;
};
/**
 * wrapText：依畫布字寬將匯出文字分行。
 */
export function wrapText(text, maxWidth, measure) {
  const result = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    let line = '';
    for (const ch of paragraph) {
      if (line && measure(line + ch) > maxWidth) {
        result.push(line);
        line = ch;
      } else line += ch;
    }
    result.push(line);
  }
  return result;
}
/**
 * postBlocks：把貼文拆成可排版的文字與附件區塊。
 */
export function postBlocks(b, p, { comments = true } = {}) {
  const blocks = [
    { text: b.sections.find((s) => s.id === p.sectionId)?.name || '', style: 'section' },
    { text: p.title, style: 'title' },
    {
      text:
        p.authorName +
        ' · ' +
        '投稿：' +
        formatContentTime(p.createdAt) +
        (p.updatedAt ? ' · 更新：' + formatContentTime(p.updatedAt) : '') +
        ' · ' +
        p.likeCount +
        ' 個讚',
      style: 'meta',
    },
    { text: p.body, style: 'body' },
  ];
  if (highlightLabels(p).length)
    blocks.splice(1, 0, { text: highlightLabels(p).join(' · '), style: 'section' });
  for (const url of p.links) blocks.push({ text: url, style: 'link' });
  for (const a of p.attachments) blocks.push({ text: '附件：' + a.name, style: 'meta', asset: a });
  if (p.poll) {
    blocks.push({ text: '投票結果 · 共 ' + p.poll.total + ' 票', style: 'section' });
    p.poll.options.forEach((o) =>
      blocks.push({
        text:
          o.label +
          '　' +
          o.count +
          ' 票（' +
          (p.poll.total ? Math.round((o.count / p.poll.total) * 100) : 0) +
          '%）',
        style: 'body',
      }),
    );
  }
  if (comments && p.comments.length) {
    blocks.push({ text: '留言與討論', style: 'section' });
    const map = new Map(p.comments.map((c) => [c.id, c]));
    for (const c of p.comments) {
      const parent = map.get(c.parentId),
        prefix = parent
          ? '↳ 回覆 ' + (parent.deleted ? '已刪除的留言' : parent.authorName) + '｜'
          : '';
      blocks.push({
        text: c.deleted
          ? '[這則留言已刪除]'
          : prefix +
            c.authorName +
            '：' +
            c.body +
            '  ♡ ' +
            c.likeCount +
            ' · 送出：' +
            formatContentTime(c.createdAt) +
            (c.updatedAt ? ' · 已編輯：' + formatContentTime(c.updatedAt) : ''),
        style: 'comment',
      });
    }
  }
  return blocks;
}
/**
 * loadImage：載入匯出圖片素材，處理載入失敗。
 */
async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(Error('圖片無法預覽'));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Fixed-size pages avoid a giant canvas and preserve all long text with continuation pages.
/**
 * renderPages：依頁面大小與方向將內容排成匯出頁。
 */
// 分頁由內容實際占用的高度決定。調整字級或附件尺寸時，量測和繪製要一起修改，避免頁尾內容被裁切。
export async function* renderPages(b, opts = {}, getAsset = async () => null, check = () => {}) {
  await document.fonts.ready;
  const [pw, ph] = paperSize(opts.paper, opts.landscape),
    width = 960,
    height = Math.round((width * ph) / pw),
    margin = 64,
    bottom = height - 65,
    styles = {
      title: [30, '700', '#193f37'],
      section: [21, '700', '#34776b'],
      meta: [16, '400', '#6a7771'],
      body: [21, '400', '#283e36'],
      link: [17, '400', '#176b70'],
      comment: [18, '400', '#455b50'],
    };
  let canvas,
    ctx,
    y,
    page = 0,
    content = false;
  function start() {
    check();
    if (++page > 250) throw Error('內容超過 250 頁，請選擇單一欄位分次匯出。');
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#176b70';
    ctx.fillRect(0, 0, width, 12);
    ctx.font = '600 16px "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = '#6a7771';
    ctx.fillText('MyPad · ' + String(b.title).slice(0, 42), margin, 42);
    ctx.fillText(String(page), width - margin - 30, height - 25);
    y = 88;
    content = false;
  }
  start();
  let first = true;
  for (const p of orderedPosts(b)) {
    if (!first && opts.layout === 'slides' && content) {
      yield canvas;
      start();
    }
    first = false;
    for (const block of postBlocks(b, p, opts)) {
      check();
      const [size, weight, color] = styles[block.style],
        font = weight + ' ' + size + 'px "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';
      ctx.font = font;
      const lines = wrapText(block.text, width - 2 * margin, (t) => ctx.measureText(t).width),
        lineHeight = Math.ceil(size * 1.6);
      for (const line of lines) {
        if (y + lineHeight > bottom) {
          yield canvas;
          start();
        }
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(line, margin, y + size);
        y += lineHeight;
        content = true;
      }
      y += 10;
      if (
        block.asset &&
        opts.images !== false &&
        /^image\/(png|jpeg|webp|gif)$/.test(block.asset.mime)
      ) {
        let image;
        try {
          const blob = await getAsset(p, block.asset);
          check();
          if (blob) image = await loadImage(blob);
        } catch (e) {
          check();
          opts.onWarning?.(block.asset.name);
        }
        if (image) {
          const scale = Math.min((width - 2 * margin) / image.width, 260 / image.height),
            w = image.width * scale,
            h = image.height * scale;
          if (y + h > bottom) {
            yield canvas;
            start();
          }
          ctx.drawImage(image, margin, y, w, h);
          y += h + 18;
          content = true;
        }
      }
    }
    if (y + 25 > bottom) {
      yield canvas;
      start();
    } else {
      ctx.strokeStyle = '#dbe5de';
      ctx.beginPath();
      ctx.moveTo(margin, y + 6);
      ctx.lineTo(width - margin, y + 6);
      ctx.stroke();
      y += 30;
    }
  }
  if (!b.posts.length) {
    ctx.font = '24px sans-serif';
    ctx.fillStyle = '#567166';
    ctx.fillText('目前沒有已發布的貼文。', margin, y + 30);
    content = true;
  }
  if (content) yield canvas;
}
/**
 * canvasBytes：把畫布編碼成可下載圖片的位元組。
 */
export async function canvasBytes(canvas, type = 'image/png') {
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((v) => (v ? resolve(v) : reject(Error('圖片產生失敗'))), type, 0.92),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
