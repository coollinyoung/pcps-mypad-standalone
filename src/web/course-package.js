import { portableSketch, copySketch } from './sketch-board.js';
import {packInk,unpackInk} from './wall-ink.js';
import { validMapPin } from './map-pin.js';
/**
 * 【繁體中文註解版】跨教師課程分享資料格式
 * 白名單輸出教學內容及附件描述，排除留言、表情、學生、組別、投票紀錄與文字雲答案。
 * 匯入時重新建立識別碼、作者與班級代碼；不直接採用不可信 JSON 的權限欄位。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Portable teaching content: an allowlist, never a copy of the private board JSON.
// Account IDs, class membership, comments, likes and activity responses stay behind.
import { validDisplayWindow } from './post-time.js';
import {
  createBoard,
  requireTeacher,
  backgroundAsset,
  boardPostWidth,
  boardSettings,
  submitPost,
  fail,
  fileMetadata,
} from "./core.js";
import { normalizeBackgroundTheme, normalizeBoardLayout, normalizeBoardFont } from "./backgrounds.js";
import { FEATURE_KEYS } from "./feature-settings.js";
import { stickySize, validStickyRect, STICKY_COLORS } from "./sticky-layout.js";

export const COURSE_FORMAT = "mypad-course",
  COURSE_VERSION = 1,
  COURSE_MAX_BYTES = 3 * 1024 ** 3;
// Reserve room for the envelope in the 12 MiB JSON endpoint.
export const COURSE_MANIFEST_BYTES = 10 * 1024 ** 2;
const bad = () =>
  fail(
    "COURSE_FORMAT",
    "課程分享包格式不正確或版本不相容，請使用 MyPad 重新匯出。",
  );
const list = (v, max) => {
  if (!Array.isArray(v) || v.length > max) bad();
  return v;
};
const text = (v, max, required = false) => {
  if (
    typeof v !== "string" ||
    v.length > max ||
    (required && !v.trim()) ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)
  )
    bad();
  return v;
};
const bool = (v) => {
  if (typeof v !== "boolean") bad();
  return v;
};

/**
 * courseSnapshot — 從教師可讀的看板建立教材白名單；互動與身分欄位不進入可攜格式。
 */
export function courseSnapshot(board, identity) {
  // 教材包只帶出允許分享的課程欄位。新增看板屬性時先決定是否可攜，再同步更新驗證與重建流程。
  requireTeacher(board, identity);
  const files = [],
    references = [],
    bind = (asset) => {
      if (!asset || asset.status !== "ready")
        fail("COURSE_FILE", "附件尚未保存完成，請稍後再匯出。");
      const key = "f" + files.length;
      files.push({ key, name: asset.name, mime: asset.mime, size: asset.size });
      references.push({ key, assetId: asset.id });
      return key;
    };
  const sections = board.sections.map((s) => ({ name: s.name, ...(s.hidden === true ? { hidden: true } : {}) })),
    bg = backgroundAsset(board);
  const manifest = {
    format: COURSE_FORMAT,
    version: COURSE_VERSION,
    ...(board.wallInk ? {wallInk:packInk(board)} : {}),
    title: board.title,
    description: board.description,
    sections,
    postWidth: boardPostWidth(board),
    boardFont: normalizeBoardFont(board.boardFont) || "default",
    boardLayout: normalizeBoardLayout(board.boardLayout) || "columns",
    backgroundTheme: normalizeBackgroundTheme(board.backgroundTheme) || {
      type: bg ? "upload" : "default",
    },
    background: bg ? bind(bg) : null,
    moderationRequired: board.moderationRequired !== false,
    interactions: boardSettings(board),
    posts: board.posts
      .filter((p) => !p.deletedAt)
      .map((p) => ({
        title: p.title,
        body: p.body,
        ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
        ...(p.displayWindow ? { displayWindow: { ...p.displayWindow } } : {}),
        section: board.sections.findIndex((s) => s.id === p.sectionId),
        ...(p.hiddenByTeacher === true ? { hiddenByTeacher: true } : {}),
        pinned: p.pinned === true,
        recommended: p.recommended === true,
        color: p.color || "ink",
        status: p.status,
        links: [...(p.links || [])],
        photoLayout: p.photoLayout || "list",
        attachments: (p.attachments || []).map((a) =>
          bind(
            (board.assets || []).find(
              (x) => x.id === a.id && x.postId === p.id,
            ),
          ),
        ),
        poll: p.poll
          ? { options: p.poll.options.map((o) => ({ label: o.label })) }
          : null,
        whiteboardEnabled: !!p.whiteboardEnabled,
        ...(p.sketch ? { sketch: portableSketch(p.sketch) } : {}),
        ...(p.stickyCollaboration === false ? { stickyCollaboration: false } : {}),
        notes: p.whiteboardEnabled
          ? (p.stickyNotes || [])
              .filter((n) => !n.deletedAt)
              .map((n) => ({
                body: n.body,
                color: n.color,
                x: n.x,
                y: n.y,
                ...stickySize(n),
              }))
          : [],
      })),
    wordClouds: (board.wordClouds || []).map((a) => ({
      title: a.title,
      open: !!a.open,
    })),
    files,
  };
  if (files.reduce((sum, f) => sum + f.size, 0) > COURSE_MAX_BYTES)
    fail(
      "COURSE_SIZE",
      "課程分享包的附件與背景合計最多 3 GB，請先將大型課程拆成多個看板。",
    );
  return { manifest, references };
}

// Validate again on the server: a ZIP selected in the browser is untrusted input.
/**
 * validateCourse — 檢查格式版本、數量、字串、附件大小與引用一致性，拒絕無法完整還原的分享包。
 */
export function validateCourse(raw) {
  const field = (label, work) => {
    try {
      return work();
    } catch (e) {
      if (
        e.code === "COURSE_FORMAT" ||
        e.message?.startsWith("課程分享包格式不正確")
      )
        fail("COURSE_FORMAT", e.message + "（" + label + "）");
      throw e;
    }
  };
  return field("課程資料", () => {
    if (
      !raw ||
      raw.format !== COURSE_FORMAT ||
      raw.version !== COURSE_VERSION ||
      JSON.stringify(raw).length > COURSE_MANIFEST_BYTES
    )
      bad();
    let utf8Bytes = 0;
    for (const c of JSON.stringify(raw)) {
      const n = c.codePointAt(0);
      utf8Bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
      if (utf8Bytes > COURSE_MANIFEST_BYTES) bad();
    }
    const sections = field("欄位", () =>
      list(raw.sections, 50).map((s) => ({ name: text(s?.name, 80, true), ...(s?.hidden === true ? { hidden: true } : {}) })),
    );
    if (!sections.length) bad();
    const files = field("附件清單", () => list(raw.files, 2000)).map((f, i) =>
      field("附件 " + (i + 1), () => {
        if (
          f?.key !== "f" + i ||
          typeof f.md5 !== "string" ||
          !/^[a-f0-9]{32}$/.test(f.md5)
        )
          bad();
        const m = fileMetadata({ ...f, id: "a".repeat(64) });
        return {
          key: f.key,
          name: m.name,
          mime: m.mime,
          size: m.size,
          md5: f.md5,
        };
      }),
    );
    if (files.reduce((n, f) => n + f.size, 0) > COURSE_MAX_BYTES)
      fail("COURSE_SIZE", "課程分享包合計最多 3 GB。");
    const used = new Set(),
      ref = (key) => {
        if (
          typeof key !== "string" ||
          !files.some((f) => f.key === key) ||
          used.has(key)
        )
          bad();
        used.add(key);
        return key;
      };
    if (raw.boardFont !== undefined && !normalizeBoardFont(raw.boardFont)) bad();
    if (raw.boardLayout !== undefined && !normalizeBoardLayout(raw.boardLayout)) bad();
    if (raw.postWidth !== undefined && !["standard", "wide"].includes(raw.postWidth)) bad();
    const theme = field("背景樣式", () => {
      const theme = normalizeBackgroundTheme(raw.backgroundTheme);
      if (!theme) bad();
      return theme;
    });
    const background = field("背景檔案", () =>
      raw.background === null ? null : ref(raw.background),
    );
    if ((theme.type === "upload") !== !!background) bad();
    if (background) {
      const f = files.find((f) => f.key === background);
      if (
        f.size > 1024 * 1024 ||
        !["image/png", "image/jpeg", "image/webp"].includes(f.mime)
      )
        bad();
    }
    let notesCount = 0;
    const posts = field("貼文清單", () => list(raw.posts, 1000)).map((p, i) =>
      field("貼文 " + (i + 1), () => {
        if (
          !p ||
          !validMapPin(p.mapPin) || !validDisplayWindow(p.displayWindow) ||
          !Number.isInteger(p.section) ||
          !sections[p.section] ||
          !["published", "pending", "rejected"].includes(p.status) ||
          !["list", "album"].includes(p.photoLayout)
        )
          bad();
        const notes = field("便利貼", () =>
          list(p.notes, 500).map((n) => {
            if (!n || !validStickyRect(n) || !STICKY_COLORS.includes(n.color))
              bad();
            return {
              body: text(n.body, 1000, true),
              color: n.color,
              x: n.x,
              y: n.y,
              width: n.width,
              height: n.height,
            };
          }),
        );
        notesCount += notes.length;
        if (notesCount > 5000 || (!p.whiteboardEnabled && notes.length)) bad();
        return {
          hiddenByTeacher: p.hiddenByTeacher === undefined ? false : bool(p.hiddenByTeacher),
          pinned: p.pinned === undefined ? false : bool(p.pinned),
          recommended:
            p.recommended === undefined ? false : bool(p.recommended),
          ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
          ...(p.displayWindow ? { displayWindow: { ...p.displayWindow } } : {}),
          title: text(p.title, 120, true),
          body: text(p.body, 10000),
          section: p.section,
          color: text(p.color, 20, true),
          status: p.status,
          links: list(p.links, 20).map((l) => text(l, 2000, true)),
          photoLayout: p.photoLayout,
          attachments: list(p.attachments, 20).map(ref),
          poll: field("投票", () =>
            p.poll === null
              ? null
              : {
                  options: list(p.poll?.options, 6).map((o) => ({
                    label: text(o?.label, 80, true),
                  })),
                },
          ),
          whiteboardEnabled: bool(p.whiteboardEnabled),
          ...(p.sketch ? { sketch: portableSketch(p.sketch) } : {}),
          stickyCollaboration: p.stickyCollaboration === undefined ? true : bool(p.stickyCollaboration),
          notes,
        };
      }),
    );
    if (used.size !== files.length) bad();
    const interactions = {};
    for (const k of FEATURE_KEYS)
      interactions[k] = field("功能開關 " + k, () =>
        bool(
          (['studentMedia','studentMediaDownload','sketchBoard'].includes(k) && raw.interactions?.[k] === undefined) ? false : (k === 'teacherMedia' || ['peerReview', 'stickyCollaboration'].includes(k)) && raw.interactions?.[k] === undefined
            ? true
            : raw.interactions?.[k],
        ),
      );
    return {
      format: COURSE_FORMAT,
      version: COURSE_VERSION,
      ...(raw.wallInk!==undefined ? {wallInk:unpackInk(raw.wallInk,sections,posts)} : {}),
      title: text(raw.title, 120, true),
      description: text(raw.description, 1000),
      sections,
      postWidth: boardPostWidth(raw),
      boardFont: normalizeBoardFont(raw.boardFont) || "default",
      boardLayout: normalizeBoardLayout(raw.boardLayout) || "columns",
      backgroundTheme: theme,
      background,
      moderationRequired: bool(raw.moderationRequired),
      interactions,
      posts,
      wordClouds: field("文字雲", () =>
        list(raw.wordClouds, 50).map((a) => {
          const title = text(a?.title, 240, true);
          if ([...title].length > 120 || /[\x00-\x1f\x7f]/.test(title)) bad();
          return { title, open: bool(a.open) };
        }),
      ),
      files,
    };
  });
}

// Re-own every post and file in the destination deployment. No source Drive IDs survive.
/**
 * buildCourseBoard — 將驗證後教材放入新看板骨架，重新編號並歸接收教師管理；附件尚待服務端實際建立。
 */
export function buildCourseBoard(
  manifest,
  source,
  identity,
  operationId,
  title,
  now,
) {
  // 載入後需以目的看板的識別碼重建關聯。新功能若引用其他貼文或附件，需加入對應轉換。
  requireTeacher(source, identity);
  const m = validateCourse(manifest);
  if (!/^[a-f0-9]{64}$/.test(operationId || "")) bad();
  text(title, 120, true);
  const b = createBoard(
      { sub: source.ownerSub, email: source.ownerEmail },
      now,
    ),
    prefix = operationId.slice(0, 48);
  if (identity.sub !== b.ownerSub)
    // 匯入者可能沒有 Email；以新北驗證後的主體 ID 保留管理權。
    b.coTeachers = [
      {
        sub: identity.sub,
        name: identity.name || "",
        email: identity.email || "",
        addedAt: now,
        addedBy: identity.sub,
      },
    ];
  b.title = title.trim();
  b.description = m.description;
  b.sections = m.sections.map((s, i) => ({
    id: "course-" + prefix + "-" + i,
    name: s.name,
  }));
  const assetId = (i) => prefix + i.toString(16).padStart(16, "0");
  b.assets = m.files.map((f, i) => ({
    id: assetId(i),
    name: f.name,
    mime: f.mime,
    size: f.size,
    source: f.key === m.background ? "background" : "upload",
    ownerSub: identity.sub,
    status: "ready",
    createdAt: now,
    transferMd5: f.md5,
    courseKey: f.key,
    ...(f.key === m.background ? { backgroundTeacher: true } : {}),
  }));
  const inkPosts=[];
  for (const [i, p] of m.posts.entries()) {
    const id = "course-" + prefix + "-" + i;
    const r = submitPost(
      b,
      identity,
      {
        operationId: id,
        title: p.title,
        body: p.body,
        ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
        ...(p.displayWindow ? { displayWindow: { ...p.displayWindow } } : {}),
        sectionId: b.sections[p.section].id,
        color: p.color,
        links: p.links,
        photoLayout: p.photoLayout,
        attachmentIds: p.attachments.map(
          (k) => b.assets.find((a) => a.courseKey === k).id,
        ),
        poll: p.poll
          ? {
              options: p.poll.options.map((o, n) => ({
                id: prefix + "-poll-" + i + "-" + n,
                label: o.label,
              })),
            }
          : null,
        whiteboardEnabled: p.whiteboardEnabled,
        ...(p.whiteboardEnabled
          ? {
              stickyCollaboration: p.stickyCollaboration !== false,
              whiteboardDraft: p.notes.map((n, j) => ({
                ...n,
                id: prefix + (i * 500 + j).toString(16).padStart(16, "0"),
              })),
            }
          : {}),
      },
      now,
    );
    inkPosts.push(r.post);
    if (p.hiddenByTeacher) r.post.hiddenByTeacher = true;
    r.post.pinned = p.pinned;
    r.post.recommended = p.recommended;
    r.post.status = p.status;
    delete r.post.stickyDraftSignature;
    if (p.sketch) {
      if (p.sketch.background && r.post.attachments?.[0]?.mime !== 'image/jpeg')
        fail('INVALID_FILE', '白板底圖遺失或格式錯誤。');
      r.post.sketch = copySketch(p.sketch);
    }
  }
  // 先在記憶體重建貼文，整份看板保存前再套用欄位顯示設定。
  if(m.wallInk)b.wallInk=unpackInk(m.wallInk,b.sections,inkPosts);
  m.sections.forEach((s, i) => {
    if (s.hidden === true) b.sections[i].hidden = true;
  });
  b.locked = !m.interactions.posting;
  b.moderationRequired = m.moderationRequired;
  b.interactions = m.interactions;
  b.postWidth = m.postWidth;
  b.boardFont = m.boardFont;
  b.boardLayout = m.boardLayout;
  b.backgroundTheme = m.backgroundTheme;
  b.appearanceRevision = 1;
  b.backgroundId = m.background
    ? b.assets.find((a) => a.courseKey === m.background).id
    : null;
  b.wordClouds = m.wordClouds.map((a, i) => ({
    id: prefix + i.toString(16).padStart(16, "0"),
    title: a.title,
    open: a.open,
    revision: 1,
    settingsRevision: 1,
    answers: [],
    operations: [],
    createdAt: now,
  }));
  b.assets.forEach((a) => (a.status = "awaiting"));
  b.version = 1;
  return b;
}
