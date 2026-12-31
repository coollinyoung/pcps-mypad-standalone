import { validMapPin } from './map-pin.js';
/** 教師課程轉移格式：只攜帶單一看板資料，不攜帶整機設定或登入授權。 */
import { validDisplayWindow } from './post-time.js';
import { fail, fileMetadata } from "./core.js";
import { normalizeBackgroundTheme, normalizeBoardLayout, normalizeBoardFont } from "./backgrounds.js";
import { COURSE_MAX_BYTES, COURSE_MANIFEST_BYTES } from "./course-package.js";

export const TEACHER_COURSE_FORMAT = "mypad-teacher-course";
// 僅列入課程資料；資料庫設定、登入對應、機器路徑、協同管理權限不進入此格式。
const FIELDS = [
  "schemaVersion",
  "version",
  "title",
  "description",
  "ownerSub",
  "ownerEmail",
  "ownerName",
  "createdAt",
  "sections",
  "deletedSections",
  "sectionsRevision",
  "postOrderRevision",
  "posts",
  "members",
  "locked",
  "moderationRequired",
  "moderationRevision",
  "interactions",
  "interactionRevisions",
  "backgroundTheme",
  "backgroundId",
  "appearanceRevision",
  "postWidth",
  "boardFont",
  "boardLayout",
  "postingRevision",
  "wallInk",
  "wordClouds",
  "lottery",
  "studentGroups",
  "peerReviews",
  "activitySchedules",
  "classroomRoster",
];
const invalid = () =>
  fail("TRANSFER_FORMAT", "課程轉移 ZIP 格式不正確或內容不完整，請重新匯出。");
const plain = (value) =>
  value && typeof value === "object" && !Array.isArray(value);
const text = (value, max) =>
  typeof value === "string" && value.length <= max && !value.includes("\0");
const ids = (rows) => {
  if (
    rows.some((r) => !plain(r) || !text(r.id, 200) || !r.id) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    invalid();
};
/** 限制 JSON 深度與節點，剔除操作重試收據及秘密；不接受原型污染鍵。 */
function clean(value, depth = 0, budget = { n: 0 }) {
  if (depth > 24 || ++budget.n > 150000) invalid();
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) invalid();
    return value;
  }
  if (typeof value === "string") {
    if (!text(value, 100000)) invalid();
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 10000) invalid();
    return value.map((v) => clean(v, depth + 1, budget));
  }
  if (!plain(value)) invalid();
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) invalid();
    if (
      /token|secret|password|credential|fileId|filePath|directory|signature/i.test(
        key,
      ) ||
      /operations$/i.test(key)
    )
      continue;
    result[key] = clean(child, depth + 1, budget);
  }
  return result;
}
export function portableTeacherBoard(source) {
  // 新增課程欄位時先決定它是否需要跟著教材搬移，再更新 FIELDS 和匯入驗證。直接複製整份看板可能夾帶本機資訊。
  if (
    !plain(source) ||
    (source.members !== undefined && !Array.isArray(source.members))
  )
    invalid();
  const selected = {};
  for (const key of FIELDS)
    if (source[key] !== undefined) selected[key] = source[key];
  const board = clean(selected);
  // 不攜出當次書寫者與時間，匯入後這些圖層屬於既有課程筆跡。
  if(Array.isArray(board.wallInk?.marks))for(const mark of board.wallInk.marks){
    if(mark && typeof mark==='object'){delete mark.strokeId;delete mark.layer;delete mark.at;}
  }
  // 成員只保留授課所需資料，避免攜帶登入畫面或 Google 連接資訊。
  board.members = (source.members || []).map((m) => {
    if (!plain(m)) invalid();
    return Object.fromEntries(
      [
        "sub",
        "name",
        "email",
        "emailVerified",
        "status",
        "joinedAt",
        "classSeat",
        "school",
      ]
        .filter((k) => m[k] !== undefined)
        .map((k) => [k, clean(m[k])]),
    );
  });
  return board;
}
/** 同一官方新北身分跨電腦採穩定識別碼；僅轉換課程內引用，不建立全站帳號映射。 */
export function remapCourseIdentities(value, mapping, key = "") {
  // 只改寫代表身分的欄位和帶 sub: 前綴的成員鍵。即使貼文文字剛好等於某人的識別碼，也要保持原文。
  if (typeof value === "string") {
    if (
      (key === "sub" ||
        /Sub$/.test(key) ||
        ["actor", "createdBy", "addedBy"].includes(key)) &&
      mapping.has(value)
    )
      return mapping.get(value);
    if (
      ["key", "memberKeys", "studentKey"].includes(key) &&
      value.startsWith("sub:") &&
      mapping.has(value.slice(4))
    )
      return "sub:" + mapping.get(value.slice(4));
    return value;
  }
  if (Array.isArray(value))
    return value.map((v) => remapCourseIdentities(v, mapping, key));
  if (plain(value))
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        remapCourseIdentities(v, mapping, k),
      ]),
    );
  return value;
}
export function validateTeacherCourse(raw) {
  if (
    !plain(raw) ||
    raw.format !== TEACHER_COURSE_FORMAT ||
    raw.version !== 1 ||
    new TextEncoder().encode(JSON.stringify(raw)).length > COURSE_MANIFEST_BYTES ||
    !plain(raw.board) ||
    !Array.isArray(raw.files)
  )
    invalid();
  const board = portableTeacherBoard(raw.board);
  if (
    board.schemaVersion !== 1 ||
    !text(board.title, 120) ||
    !board.title.trim() ||
    !text(board.description, 1000) ||
    !text(board.ownerSub, 255) ||
    !board.ownerSub ||
    !Number.isSafeInteger(board.version) ||
    board.version < 1 ||
    !Array.isArray(board.sections) ||
    !board.sections.length ||
    board.sections.length > 50 ||
    !Array.isArray(board.posts) ||
    board.posts.length > 10000 ||
    !Array.isArray(board.members) ||
    board.members.length > 1000
  )
    invalid();
  ids(board.sections);
  ids(board.posts);
  if (
    board.sections.some((s) => !text(s.name, 80)) ||
    board.members.some(
      (m) =>
        !text(m.sub, 255) ||
        !m.sub ||
        !["active", "removed"].includes(m.status),
    )
  )
    invalid();
  if (new Set(board.members.map((m) => m.sub)).size !== board.members.length)
    invalid();
  if (board.boardFont !== undefined && !normalizeBoardFont(board.boardFont)) invalid();
  if (board.boardLayout !== undefined && !normalizeBoardLayout(board.boardLayout)) invalid();
  if (board.postWidth !== undefined && !["standard", "wide"].includes(board.postWidth))
    invalid();
  if (board.backgroundTheme && !normalizeBackgroundTheme(board.backgroundTheme))
    invalid();
  for (const p of board.posts) {
    if (
      (p.hiddenByTeacher !== undefined && typeof p.hiddenByTeacher !== "boolean") ||
      !validMapPin(p.mapPin) || !validDisplayWindow(p.displayWindow) ||
      !text(p.title, 200) ||
      !text(p.body, 100000) ||
      !text(p.authorSub, 255) ||
      !["published", "pending", "rejected"].includes(p.status) ||
      !text(p.sectionId, 200) ||
      (p.attachments !== undefined && !Array.isArray(p.attachments))
    )
      invalid();
    if (!p.deletedAt && !board.sections.some((s) => s.id === p.sectionId))
      invalid();
    for (const key of ["comments", "likes", "stickyNotes", "links"])
      if (p[key] !== undefined && !Array.isArray(p[key])) invalid();
  }
  if (raw.files.length > 2000) invalid();
  const files = raw.files.map((f, i) => {
    if (
      !plain(f) ||
      f.key !== "f" + i ||
      !/^[a-f0-9]{64}$/.test(f.assetId || "") ||
      !/^[a-f0-9]{32}$/.test(f.md5 || "")
    )
      invalid();
    const meta = fileMetadata({
      id: f.assetId,
      name: f.name,
      mime: f.mime,
      size: f.size,
    });
    if (
      !["upload", "drive", "background"].includes(f.source) ||
      !text(f.ownerSub, 255)
    )
      invalid();
    if (f.postId !== null && !board.posts.some((p) => p.id === f.postId))
      invalid();
    return {
      ...meta,
      assetId: f.assetId,
      key: f.key,
      md5: f.md5,
      source: f.source,
      ownerSub: f.ownerSub,
      postId: f.postId,
      backgroundTeacher: f.backgroundTeacher === true,
    };
  });
  if (
    new Set(files.map((f) => f.assetId)).size !== files.length ||
    files.reduce((n, f) => n + f.size, 0) > COURSE_MAX_BYTES
  )
    invalid();
  for (const p of board.posts)
    for (const a of p.attachments || []) {
      const f = files.find((f) => f.assetId === a.id && f.postId === p.id);
      if (!f || a.size !== f.size || a.mime !== f.mime || a.name !== f.name)
        invalid();
    }
  if (
    board.backgroundId &&
    !files.some(
      (f) => f.assetId === board.backgroundId && f.source === "background",
    )
  )
    invalid();
  return {
    format: TEACHER_COURSE_FORMAT,
    version: 1,
    title: board.title,
    board,
    files,
  };
}
