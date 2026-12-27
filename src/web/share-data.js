/**
 * 【繁體中文註解版】匯出資料整理
 * 把可見貼文與回應轉為表格、CSV 或試算表資料結構。
 * 匯出依目前可見資料，不能繞過服務端角色過濾；試算表文字要避免被誤判成可執行公式。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { postVisibleAt } from './post-time.js';
import { pinnedFirst } from './post-highlights.js';
import { normalizeBackgroundTheme, normalizeBoardLayout, normalizeBoardFont } from './backgrounds.js';
import { zipSync, strToU8 } from 'fflate';

export const escapeXML = (value) =>
  String(value ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
    );
/**
 * canonicalURL：驗證分享入口網址並整理可保留的參數。
 */
export function canonicalURL(raw) {
  // 分享連結只重建導向看板所需的參數。若增加登入回跳參數，記得檢查它不會被複製到連結或 QR 碼。
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw Error('看板網址不正確。');
  const board = u.searchParams.get('board'),
    deployment = u.searchParams.get('deployment'),
    view = u.searchParams.get('view');
  const join = u.searchParams.get('join');
  u.search = '';
  if (u.protocol === 'https:' && /^mp-[a-f0-9]{24}\.mypad\.dns\.army$/.test(u.hostname) && /^[\w-]{43}$/.test(join || ''))
    u.searchParams.set('join',join);
  if (
    u.protocol === 'https:' &&
    u.pathname.endsWith('/app.html') &&
    /^[A-Za-z0-9_-]{1,200}$/.test(deployment || '')
  )
    u.searchParams.set('deployment', deployment);
  if (/^[a-f0-9]{64}$/.test(board || '')) u.searchParams.set('board', board);
  if (view === 'board') u.searchParams.set('view', 'board');
  u.hash = '';
  return u.href;
}
/**
 * embedCode：產生指向正式看板入口的嵌入 HTML。
 */
export function embedCode(raw, mode = 'board', size = 'medium', autoplay = false) {
  const url = new URL(canonicalURL(raw));
  mode = ['board', 'preview', 'slides'].includes(mode) ? mode : 'board';
  url.searchParams.set('embed', mode);
  if (mode === 'slides' && autoplay) url.searchParams.set('autoplay', '1');
  const sizes = { small: [480, 360], medium: [720, 480], large: [960, 640] },
    [w, h] = sizes[size] || sizes.medium;
  return (
    '<iframe title="MyPad 共學牆" src="' +
    escapeXML(url.href) +
    '" width="' +
    (mode === 'board' ? '100%' : w) +
    '" height="' +
    (mode === 'board' ? 640 : mode === 'preview' ? 352 : h) +
    '" style="max-width:100%;border:1px solid #d8e2dc;border-radius:12px" loading="lazy" referrerpolicy="no-referrer"></iframe>'
  );
}
/**
 * safeFilename：移除檔名中不適合下載的字元並套用長度限制。
 */
export function safeFilename(value, fallback = 'MyPad') {
  let s = String(value || '')
    .normalize('NFC')
    .replace(/[\x00-\x1f<>:"/\\|?*]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  if (!s || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = fallback;
  return s;
}
// Explicit projection: export content only, never roster, private trash, auth or vote identities.
/**
 * shareSnapshot：建立目前可匯出的可見看板快照。
 */
export function shareSnapshot(board) {
  return {
    appearance: board.appearance
      ? {
          ...(board.appearance.theme
            ? { theme: normalizeBackgroundTheme(board.appearance.theme) || { type: 'default' } }
            : {}),
          boardFont: normalizeBoardFont(board.appearance.boardFont) || 'default',
          boardLayout: normalizeBoardLayout(board.appearance.boardLayout) || 'columns',
          postWidth: board.appearance.postWidth === 'standard' ? 'standard' : 'wide',
          revision: board.appearance.revision,
          background: board.appearance.background
            ? {
                id: board.appearance.background.id,
                name: board.appearance.background.name,
                mime: board.appearance.background.mime,
                size: board.appearance.background.size,
              }
            : null,
        }
      : null,
    title: board.title,
    description: board.description,
    version: board.version,
    ...(board.displayRevision ? { displayRevision: board.displayRevision } : {}),
    ...(board.serverNow ? { serverNow: board.serverNow, nextPostChangeAt: board.nextPostChangeAt } : {}),
    sections: (board.sections || []).map((s) => ({ id: s.id, name: s.name })),
    posts: (board.posts || [])
      .filter((p) => p.status === 'published' && !p.deletedAt && postVisibleAt(p))
      .map((p) => ({
        id: p.id,
        sectionId: p.sectionId,
        ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
        ...(p.displayWindow ? { displayWindow: { ...p.displayWindow } } : {}),
        title: p.title,
        body: p.body,
        pinned: p.pinned === true,
        recommended: p.recommended === true,
        authorName: p.authorName,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt || '',
        links: [...(p.links || [])],
        photoLayout: p.photoLayout || 'list',
        attachments: (p.attachments || []).map((a) => ({
          id: a.id,
          name: a.name,
          mime: a.mime,
          size: a.size,
        })),
        likeCount: p.responses?.likeCount || 0,
        comments: (p.responses?.comments || []).map((c) =>
          c.deleted
            ? { id: c.id, parentId: c.parentId || '', deleted: true }
            : {
                id: c.id,
                parentId: c.parentId || '',
                body: c.body,
                authorName: c.authorName,
                createdAt: c.createdAt,
                updatedAt: c.updatedAt || '',
                likeCount: c.likeCount || 0,
              },
        ),
        poll: p.poll
          ? {
              total: p.poll.total,
              options: p.poll.options.map((o) => ({ label: o.label, count: o.count })),
            }
          : null,
      })),
  };
}
/**
 * orderedPosts：依欄位與貼文順序排列匯出內容。
 */
export function orderedPosts(b) {
  return b.sections.flatMap((s) => pinnedFirst(b.posts.filter((p) => p.sectionId === s.id)));
}
/**
 * exportTables：把看板內容轉成貼文及互動資料表。
 */
export function exportTables(b) {
  const posts = [
      [
        '貼文 ID',
        '欄位',
        '主題',
        '內容',
        '作者',
        '發布時間',
        '修改時間',
        '讚數',
        '留言數',
        '連結',
        '附件',
        '投票結果',
        '置頂',
        '教師推薦',
      ],
    ],
    comments = [
      [
        '貼文 ID',
        '貼文主題',
        '留言 ID',
        '回覆留言 ID',
        '作者',
        '留言',
        '發布時間',
        '修改時間',
        '讚數',
      ],
    ],
    files = [['貼文 ID', '貼文主題', '附件 ID', '檔名', '類型', '位元組']],
    votes = [['貼文 ID', '投票問題', '選項', '票數', '總票數']];
  for (const p of orderedPosts(b)) {
    posts.push([
      p.id,
      b.sections.find((s) => s.id === p.sectionId)?.name || '',
      p.title,
      p.body,
      p.authorName,
      p.createdAt,
      p.updatedAt,
      p.likeCount,
      p.comments.filter((c) => !c.deleted).length,
      p.links.join('\n'),
      p.attachments.map((a) => a.name).join('\n'),
      p.poll?.options.map((o) => o.label + ': ' + o.count).join('\n') || '',
      p.pinned === true ? '是' : '否',
      p.recommended === true ? '是' : '否',
    ]);
    for (const c of p.comments)
      if (!c.deleted)
        comments.push([
          p.id,
          p.title,
          c.id,
          c.parentId,
          c.authorName,
          c.body,
          c.createdAt,
          c.updatedAt,
          c.likeCount,
        ]);
    for (const a of p.attachments) files.push([p.id, p.title, a.id, a.name, a.mime, a.size]);
    for (const o of p.poll?.options || [])
      votes.push([p.id, p.title, o.label, o.count, p.poll.total]);
  }
  return { 貼文: posts, 留言: comments, 附件: files, 投票: votes };
}
/**
 * csv：將資料表轉成 CSV，處理引號、換行與試算表公式風險。
 */
export function csv(rows) {
  // UTF-8 檔頭讓試算表辨識中文。雙引號處理換行和分隔符號，開頭的單引號另用來防止使用者文字被當成公式。
  return (
    '\uFEFF' +
    rows
      .map((r) =>
        r
          .map((v) => {
            let s = String(v ?? '');
            if (/^[\s\u0000-\u001f]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
            return '"' + s.replace(/"/g, '""') + '"';
          })
          .join(','),
      )
      .join('\r\n')
  );
}
/**
 * csvArchive：把多份 CSV 表格打包成下載檔。
 */
export function csvArchive(b) {
  return zipSync(
    Object.fromEntries(
      Object.entries(exportTables(b)).map(([k, v]) => [k + '.csv', strToU8(csv(v))]),
    ),
    { level: 6 },
  );
}
const colName = (i) => {
  let s = '';
  for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
/**
 * xlsx：產生 Excel 活頁簿並保留表格欄位。
 */
export function xlsx(b) {
  return workbook(exportTables(b));
}
/**
 * workbook：共用活頁簿編碼，保留數字與文字的型別，不把使用者文字當成公式。
 */
export function workbook(sheets) {
  const tables = Object.entries(sheets),
    files = {},
    main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const put = (k, v) =>
    (files[k] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + v));
  put(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      tables
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
        )
        .join('') +
      '</Types>',
  );
  put(
    '_rels/.rels',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  put(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      main +
      '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      tables
        .map(
          ([name], i) =>
            '<sheet name="' +
            escapeXML(name) +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join('') +
      '</sheets></workbook>',
  );
  put(
    'xl/_rels/workbook.xml.rels',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      tables
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' +
            (i + 1) +
            '.xml"/>',
        )
        .join('') +
      '</Relationships>',
  );
  tables.forEach(([, rows], i) =>
    put(
      'xl/worksheets/sheet' + (i + 1) + '.xml',
      '<worksheet xmlns="' +
        main +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="' +
        rows[0].length +
        '" width="24" customWidth="1"/></cols><sheetData>' +
        rows
          .map(
            (r, n) =>
              '<row r="' +
              (n + 1) +
              '">' +
              r
                .map((v, j) => {
                  const ref = colName(j) + (n + 1);
                  return typeof v === 'number' && Number.isFinite(v)
                    ? '<c r="' + ref + '"><v>' + v + '</v></c>'
                    : '<c r="' +
                        ref +
                        '" t="inlineStr"><is><t xml:space="preserve">' +
                        escapeXML(v) +
                        '</t></is></c>';
                })
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData><autoFilter ref="A1:' +
        colName(rows[0].length - 1) +
        rows.length +
        '"/></worksheet>',
    ),
  );
  return zipSync(files, { level: 6 });
}
/**
 * attachmentBatches：依附件容量與數量安排批次下載。
 */
export function attachmentBatches(b, limit = 20 * 1024 * 1024) {
  // 在加入下一個附件之前決定是否分包。單檔超過上限仍須完整保留，因此上限控制的是分批時機。
  const batches = [];
  let batch = [],
    size = 0;
  for (const p of orderedPosts(b))
    for (const a of p.attachments) {
      if (batch.length && size + a.size > limit) {
        batches.push(batch);
        batch = [];
        size = 0;
      }
      batch.push({
        post: p,
        asset: a,
        path:
          safeFilename(p.title) +
          '_' +
          p.id.slice(0, 8) +
          '/' +
          a.id.slice(0, 12) +
          '_' +
          safeFilename(a.name),
      });
      size += a.size || 0;
    }
  if (batch.length) batches.push(batch);
  return batches;
}
