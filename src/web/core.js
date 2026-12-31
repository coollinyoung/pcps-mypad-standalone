import {lessonReader,lessonGuard,visibleColumn,rule,lessonView,recordRevision,expired} from './lesson-rules.js';
import { vividPaper } from './vivid-colors.js';
import { nextStep, sketchMarks, sketchHeight, sketchBackground } from './sketch-board.js';
import {projectInk,cleanInk,emptyInk} from './wall-ink.js';
import { MEDIA_BYTES,BOARD_BYTES,mediaType,mediaAccess,mediaDefaults,usage,matchesMediaHeader } from './media-policy.js';
import { validMapPin, sameMapPin } from './map-pin.js';
/**
 * 【繁體中文註解版】共學牆的業務規則中心（瀏覽器與伺服器共用）
 * 這裡只操作傳入的看板物件，不直接呼叫 Drive 或修改 DOM。伺服器先驗證登入，再把可信的 identity 傳入；畫面上的角色標籤不能替代這一層檢查。
 * b 是可變的完整看板資料；函式常回傳 changed，讓呼叫端決定是否寫入 Drive。version 是全板同步版號，revision 則用來避免同一筆內容被舊畫面覆寫。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { postInWindow, postVisibleAt, validDisplayWindow, nextPostChangeAt } from './post-time.js';
export { postVisibleAt, boardUnchanged } from './post-time.js';
import { activityWindow, requireActivityTime } from "./activity-time.js";
import { publicSchedules } from "./activity-schedule.js";
import { highlightRevision } from "./post-highlights.js";
import { FEATURE_KEYS, FEATURE_NAMES } from "./feature-settings.js";
import { normalizeStickyDraft, stickyPreview } from "./sticky-layout.js";
import { isPhoto, MAX_ALBUM_ITEMS, MAX_POST_BYTES } from "./photo-album.js";
import { normalizeBackgroundTheme, normalizeBoardLayout, normalizeBoardFont } from "./backgrounds.js";
import { reactionView, storedReaction, validReaction } from "./reactions.js";
import { assignedGroup, sectionGroupAllowed, postingGroup } from "./group-access.js";
export class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
export const fail = (code, message) => {
  throw new AppError(code, message);
};
// 保留原程式的資料相容版本標記；發行版號另見 package.json 與 server.gs。註解版不藉改註解修改既有資料格式。
export const VERSION = "0.2.46-prototype";
// 程式使用二進位容量：100 × 1024 × 1024 bytes（100 MiB），介面簡寫為 100 MB。
export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_BACKGROUND_BYTES = 1024 * 1024;
/**
 * appearanceRevision：讀取外觀專用版本，避免改背景時覆蓋別人的新設定。
 */
export function appearanceRevision(b) {
  return Number.isInteger(b.appearanceRevision) && b.appearanceRevision > 0
    ? b.appearanceRevision
    : 1;
}
/**
 * validBackgroundAsset：判斷附件是否可作為看板背景。
 */
function validBackgroundAsset(b, a) {
  return (
    a.source === "background" &&
    a.status === "ready" &&
    (a.ownerSub === b.ownerSub || a.backgroundTeacher === true)
  );
}
/**
 * backgroundAsset：找出看板目前引用的背景附件。
 */
export function backgroundAsset(b) {
  if (b.backgroundTheme && b.backgroundTheme.type !== "upload") return null;
  return (
    (b.assets || []).find(
      (a) => a.id === b.backgroundId && validBackgroundAsset(b, a),
    ) || null
  );
}
// 舊看板沒有寬度欄位，維持原來的 340px。新看板明確採用標準寬度。
export function boardPostWidth(board) {
  return board.postWidth === "standard" ? "standard" : "wide";
}
/**
 * publicAppearance：建立可交給目前閱讀者的外觀資料，排除私人檔案資訊。
 */
export function publicAppearance(b) {
  const a = backgroundAsset(b);
  return {
    revision: appearanceRevision(b),
    postWidth: boardPostWidth(b),
    boardFont: normalizeBoardFont(b.boardFont) || "default",
    boardLayout: normalizeBoardLayout(b.boardLayout) || "columns",
    background: a ? publicAsset(a) : null,
    ...(b.backgroundTheme
      ? {
          theme: normalizeBackgroundTheme(b.backgroundTheme) || {
            type: "default",
          },
        }
      : {}),
  };
}
/**
 * requireTeacher — 先檢查看板結構，再要求此身分是原教師或該板協同教師。這是管理動作真正的權限關卡，不能只依賴畫面隱藏按鈕。
 */
export function requireTeacher(b, identity) {
  checkBoard(b);
  if (!isTeacher(b, identity))
    fail("FORBIDDEN", "只有這個看板的老師可以操作。");
}
/**
 * validateBackground：驗證背景附件引用與可用狀態。
 */
export function validateBackground(input, bytes) {
  const meta = fileMetadata({ ...input, size: bytes.length }),
    b = Array.from(bytes, (n) => (n + 256) % 256);
  const png =
      b.length >= 24 &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => b[i] === n),
    jpeg = b.length >= 12 && b[0] === 255 && b[1] === 216 && b[2] === 255,
    webp =
      b.length >= 16 &&
      String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  if (!{ "image/png": png, "image/jpeg": jpeg, "image/webp": webp }[meta.mime])
    fail("INVALID_IMAGE", "請選擇有效的 JPG、PNG 或 WebP 背景圖片。");
  if (bytes.length > MAX_BACKGROUND_BYTES)
    fail("FILE_SIZE", "背景圖片縮小後須在 1 MB 以內。");
  return meta;
}
/**
 * setBoardAppearance — 教師保存名稱、說明、貼文寬度、字型與背景，核對背景附件已完整保存且屬於可用的教師背景，再增加外觀與看板版號。
 */
export function setBoardAppearance(b, identity, input) {
  requireTeacher(b, identity);
  operation(input);
  const title = content(input.title, 120, "看板名稱", true),
    description = content(input.description, 1000, "看板說明"),
    backgroundId = input.backgroundId;
  if (
    /[\x00-\x1f\x7f]/.test(title) ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(description) ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 1 ||
    (backgroundId !== null &&
      (typeof backgroundId !== "string" ||
        !/^[a-f0-9]{32,64}$/.test(backgroundId)))
  )
    fail("INVALID_INPUT", "請檢查看板名稱、說明與背景設定。");
  // 舊客戶端未傳寬度時保留原設定，也不改變重送憑據的格式。
  if (input.postWidth !== undefined && !["standard", "wide"].includes(input.postWidth))
    fail("INVALID_INPUT", "貼文寬度請選擇「標準」或「寬」。");
  if (input.boardFont !== undefined && !normalizeBoardFont(input.boardFont))
    fail("INVALID_INPUT", "請選擇看板提供的中文字型。");
  const currentFont = normalizeBoardFont(b.boardFont) || "default";
  const boardFont = input.boardFont ?? currentFont;
  if (input.boardLayout !== undefined && !normalizeBoardLayout(input.boardLayout))
    fail("INVALID_INPUT", "請選擇看板提供的版面配置。");
  const currentLayout = normalizeBoardLayout(b.boardLayout) || "columns";
  const boardLayout = input.boardLayout ?? currentLayout;
  const currentWidth = boardPostWidth(b);
  const postWidth = input.postWidth ?? currentWidth;
  // Omitted themes remain compatible with old upload clients and their saved retry receipts.
  const theme =
    input.backgroundTheme === undefined
      ? null
      : normalizeBackgroundTheme(input.backgroundTheme);
  if (
    input.backgroundTheme !== undefined &&
    (!theme || (theme.type === "upload") !== !!backgroundId)
  )
    fail("INVALID_INPUT", "請選擇有效的背景樣式，或先上傳背景圖片。");
  // 憑據綁定操作的實際內容；同一識別碼若換了參數，不能視為同一次重送。
  const signature = JSON.stringify({
      title,
      description,
      backgroundId,
      baseRevision: input.baseRevision,
      ...(theme ? { backgroundTheme: theme } : {}),
      ...(input.postWidth !== undefined ? { postWidth } : {}),
      ...(input.boardFont !== undefined ? { boardFont } : {}),
      ...(input.boardLayout !== undefined ? { boardLayout } : {}),
    }),
    receipt = (b.appearanceOperations || []).find(
      (r) => r.id === input.operationId,
    );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重送的外觀設定不一致。");
    return { changed: false };
  }
  if (appearanceRevision(b) !== input.baseRevision)
    fail(
      "APPEARANCE_CONFLICT",
      "其他視窗已修改外觀。草稿已保留，請先查看最新設定。",
    );
  if (
    backgroundId &&
    !(b.assets || []).some(
      (a) => a.id === backgroundId && validBackgroundAsset(b, a),
    )
  )
    fail("INVALID_IMAGE", "背景圖片尚未完成上傳，請重試。");
  const before = normalizeBackgroundTheme(b.backgroundTheme) || {
      type: b.backgroundId ? "upload" : "default",
    },
    after = theme || { type: backgroundId ? "upload" : "default" };
  if (
    b.title === title &&
    b.description === description &&
    postWidth === currentWidth &&
    boardFont === currentFont &&
    boardLayout === currentLayout &&
    (b.backgroundId || null) === backgroundId &&
    JSON.stringify(before) === JSON.stringify(after)
  )
    return { changed: false };
  b.title = title;
  b.description = description;
  b.backgroundId = backgroundId;
  b.postWidth = postWidth;
  b.boardFont = boardFont;
  b.boardLayout = boardLayout;
  b.appearanceRevision = appearanceRevision(b) + 1;
  b.version++;
  if (theme) b.backgroundTheme = theme;
  else delete b.backgroundTheme;
  b.appearanceOperations = [
    ...(b.appearanceOperations || []),
    { id: input.operationId, signature },
  ].slice(-50);
  return { changed: true };
}
export const COLORS = [
  "ink",
  "white",
  "rose",
  "amber",
  "mint",
  "blue",
  "violet", ...Object.keys(vividPaper)
];
/**
 * cleanLink：正規化外部連結並拒絕不允許的 URL 協定。
 */
export function cleanLink(raw) {
  if (
    typeof raw !== "string" ||
    raw.length > 2048 ||
    /[\s<>"'`\\\x00-\x1f\x7f]/.test(raw)
  )
    fail("INVALID_LINK", "請輸入完整的 http 或 https 網址。");
  const m = raw.match(/^https?:\/\/([^/?#]+)(.*)$/i);
  if (!m || !m[1] || m[1].includes("@") || !/[a-z0-9\u0080-\uffff]/i.test(m[1]))
    fail("INVALID_LINK", "請輸入完整的 http 或 https 網址。");
  return raw;
}
/**
 * fileMetadata：整理檔名、類型與大小，供附件規則檢查。
 */
export function fileMetadata(input) {
  if (
    !input ||
    typeof input.id !== "string" ||
    !/^[a-f0-9]{32,64}$/.test(input.id)
  )
    fail("INVALID_FILE", "附件識別碼不正確。");
  const name = content(input.name, 180, "檔名", true).replace(
    /[\/\\\x00-\x1f\x7f]/g,
    "_",
  );
  const mime =
    typeof input.mime === "string" &&
    /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(input.mime)
      ? input.mime.toLowerCase()
      : "application/octet-stream";
  if (
    !Number.isInteger(input.size) ||
    input.size < 1 ||
    input.size > (mediaType({name,mime}) ? MEDIA_BYTES : MAX_FILE_BYTES)
  )
    fail("FILE_SIZE", "MP4、MP3 單檔上限 1 GB，其他檔案 100 MB，不可為空白。");
  return { id: input.id, name, ...(mediaType({name,mime})==='video/mp4' && typeof input.poster==='string' && /^data:image\/jpeg;base64,[a-z0-9+\/=]{1,9000}$/i.test(input.poster)?{poster:input.poster}:{}), mime: mediaType({name,mime}) || mime, size: input.size };
}
/**
 * assertCanPost：核對投稿身分、鎖定狀態與功能開關。
 */
export function assertCanPost(b, identity, now = Date.now(), timed = true) {
  if(timed) lessonGuard(b,identity,'posting');
  requireMember(b, identity);
  if (b.locked && !isTeacher(b, identity))
    fail("BOARD_LOCKED", "老師已暫停投稿，草稿仍保留。");
  if (timed && !isTeacher(b, identity))
    requireActivityTime(b, "posting", "", now);
}
/** 舊看板沒有 hidden 屬性，預設所有欄位可見。 */
export function isSectionHidden(b, sectionId) {
  return b.sections.some((s) => s.id === sectionId && s.hidden === true);
}

/** 只過濾上課畫面。備份、課程移轉及原始資料保留隱藏內容。 */
function displayedBoard(b, teacher = false, now = Date.now(), who) {
  if(!teacher && b.lesson){
    const readable=lessonReader(b,who,now);
    b={...b,sections:b.sections.filter(s=>visibleColumn(b,who,s.id)),posts:b.posts.filter(readable)};
  }
  const hidden = new Set(b.sections.filter((s) => s.hidden === true).map((s) => s.id));
  if (!hidden.size && (teacher || !b.posts.some((p) => p.displayWindow || p.hiddenByTeacher === true))) return b;
  return {
    ...b,
    sections: b.sections.filter((s) => !hidden.has(s.id)),
    posts: b.posts.filter((p) => !hidden.has(p.sectionId) && (teacher || postVisibleAt(p, now))),
  };
}

/** 首頁數量與進入看板後可見的內容一致。 */
export function boardContentCounts(board, identity) {
  const teacher = isTeacher(board, identity), now = Date.now();
  const b = displayedBoard(board, teacher, now, identity);
  return {
    sectionCount: b.sections.length,
    postCount: b.posts.filter((p) =>
      !p.deletedAt && (teacher ? postInWindow(p, now) : p.status === 'published' || p.authorSub === identity.sub),
    ).length,
  };
}

/**
 * assertCanPostInSection：在一般投稿資格之外，再核對目標欄位的學生分組限制。
 */
export function assertCanPostInSection(
  b,
  identity,
  sectionId,
  now = Date.now(),
) {
  // 判斷的是目標欄位。移動貼文也要走這道檢查，不能沿用來源欄位的投稿資格。
  assertCanPost(b, identity, now);
  if (!isTeacher(b, identity))
    requireActivityTime(b, "posting", sectionId, now);
  if (!b.sections.some((s) => s.id === sectionId && s.hidden !== true))
    fail("SECTION_NOT_FOUND", "目的欄位已隱藏或不存在，請重新選擇。");
  if (!sectionGroupAllowed(b, identity, sectionId, isTeacher(b, identity)))
    fail(
      "GROUP_POST_FORBIDDEN",
      "此欄位僅限指定組別投稿；你仍可查看、留言及按讚。",
    );
}
/**
 * publicAsset — 輸出瀏覽器需要的附件描述，刻意省略私人 Drive fileId、上傳狀態機與 token。
 */
export function publicAsset(a) {
  return {
    id: a.id,
    name: a.name,
    mime: a.mime,
    size: a.size,
    source: a.source || "upload", ...(a.poster?{poster:a.poster}:{}),
  };
}
/**
 * canReadPost：判斷此身分是否能查看指定貼文，涵蓋待審與刪除狀態。
 */
export function canReadPost(b, identity, p) {
  // 附件、預覽與白板都依賴原貼文的可讀性。調整排程、審核或隱藏規則時要一起驗證這些入口。
  requireMember(b, identity);
  return (
    !p.deletedAt &&
    !isSectionHidden(b, p.sectionId) &&
    (isTeacher(b, identity) || postVisibleAt(p)) && lessonReader(b,identity)(p) &&
    (isTeacher(b, identity) ||
      p.status === "published" ||
      p.authorSub === identity.sub)
  );
}
/**
 * postRevision：取得貼文版本供樂觀鎖定使用。
 */
export function postRevision(p) {
  return Number.isInteger(p.revision) ? p.revision : 1;
}
/**
 * postOrderRevision：取得全板貼文排序版本。
 */
export function postOrderRevision(b) {
  return Number.isInteger(b.postOrderRevision) ? b.postOrderRevision : 1;
}
/**
 * touchPostOrder：更新排序版本，讓其他畫面能辨識排序已改變。
 */
function touchPostOrder(b) {
  b.postOrderRevision = postOrderRevision(b) + 1;
}
/**
 * requiresModeration：判斷目前看板是否要求學生貼文先審核。
 */
export function requiresModeration(b) {
  return b.moderationRequired !== false;
}
/**
 * moderationRevision：取得審核設定的版本。
 */
export function moderationRevision(b) {
  return Number.isInteger(b.moderationRevision) ? b.moderationRevision : 1;
}
/**
 * submissionStatus：依角色與審核設定決定投稿後的狀態。
 */
function submissionStatus(b, identity, column) {
  if(!isTeacher(b,identity) && rule(b,column).mode==='review') return 'pending';
  return isTeacher(b, identity) || !requiresModeration(b)
    ? "published"
    : "pending";
}

/**
 * validateClaims — 驗證已通過簽章核對的 Google ID token 聲明。aud／azp 防止其他應用程式的 token 被挪用；nonce 防止登入請求被混接；時間欄位防止過期憑證。
 */
export function validateClaims(p, { audience, nonce, now }) {
  if (
    !p ||
    !["accounts.google.com", "https://accounts.google.com"].includes(p.iss)
  )
    fail("LOGIN_INVALID", "登入簽發者不正確。");
  if (p.aud !== audience || (p.azp && p.azp !== audience))
    fail("LOGIN_INVALID", "登入資料不屬於這個 MyPad。");
  if (
    typeof p.exp !== "number" ||
    p.exp <= now ||
    typeof p.iat !== "number" ||
    p.iat > now + 60 ||
    p.exp - p.iat > 7200
  )
    fail("LOGIN_EXPIRED", "登入已過期，請重新登入。");
  if (!nonce || p.nonce !== nonce) fail("LOGIN_INVALID", "登入驗證碼不相符。");
  if (
    typeof p.sub !== "string" ||
    !/^[A-Za-z0-9_-]{1,255}$/.test(p.sub) ||
    p.email_verified !== true ||
    typeof p.email !== "string" ||
    p.email.length > 320
  )
    fail("LOGIN_INVALID", "Google 身分資料不完整。");
  return {
    sub: p.sub,
    email: p.email,
    name: String(p.name || p.email.split("@")[0]).slice(0, 80),
  };
}

/**
 * createBoard — 建立完整初始資料結構。初次部署使用預設欄位；「新增空白看板」會再由 board-copy.js 改成單一新欄位。
 */
export function createBoard(owner, now) {
  return {
    schemaVersion: 1,
    version: 1,
    postWidth: "standard",
    boardFont: "default",
    boardLayout: "columns",
    title: "我的班級共學牆",
    description: "分享觀察、提出問題，一起留下學習紀錄。",
    ownerSub: owner.sub,
    ownerEmail: teacherEmail(owner),
    sections: [
      { id: "notice", name: "老師的引導" },
      { id: "share", name: "我的分享" },
      { id: "question", name: "想問的問題" },
    ],
    members: [],
    posts: [],
    locked: false,
    moderationRequired: true,
    moderationRevision: 1,
    createdAt: now,
  };
}
/**
 * checkBoard：檢查看板結構與必要限制，拒絕不可處理的資料。
 */
export function checkBoard(b) {
  if (
    !b ||
    b.schemaVersion !== 1 ||
    !Array.isArray(b.members) ||
    !Array.isArray(b.posts) ||
    !Array.isArray(b.sections)
  )
    fail("DATA_FORMAT", "資料格式不相容，請先備份並檢查版本。");
  return b;
}
/**
 * isOwner — 比較 Google 穩定識別碼 sub 與 ownerSub；顯示姓名或可改變的 Email 都不作為原擁有者主鍵。
 */
export function isOwner(b, identity) {
  return !!identity?.sub && identity.sub === b.ownerSub;
}
/**
 * teacherEmail：正規化已驗證身分的 Email，供教師授權名單比對。
 */
export function teacherEmail(identity) {
  // OpenID 2.0 的公務信箱沒有 Google email_verified 證明；只顯示，不自動承接 Email 邀請。
  // 綁定本人已驗證的 Google 帳號後才啟用 Email 型的協同教師資格。
  if (identity?.emailVerified === false) return "";
  return typeof identity?.email === "string"
    ? identity.email.trim().toLowerCase()
    : "";
}
/**
 * isTeacher — 原擁有者直接通過；其他人則必須以可信身分中的 Email 比對此看板 coTeachers。不可把前端輸入的 Email 當 identity。
 */
export function isTeacher(b, identity) {
  return (
    isOwner(b, identity) ||
    (!!identity?.sub &&
      (b.coTeachers || []).some((t) =>
        t.sub
          ? t.sub === identity.sub
          : !!teacherEmail(identity) && t.email === teacherEmail(identity),
      ))
  );
}
/**
 * memberOf：找出這個身分在看板中的成員紀錄。
 */
export function memberOf(b, identity) {
  return b.members.find((m) => m.sub === identity.sub);
}
/**
 * requireMember — 要求目前身分已有此看板資格。Google 登入成功只證明是誰，不等於已加入所有班級。
 */
export function requireMember(b, identity) {
  if (!isTeacher(b, identity) && memberOf(b, identity)?.status !== "active")
    fail("JOIN_REQUIRED", "請先輸入老師提供的班級代碼。");
}
/**
 * joinBoard — 以 Google sub 找既有成員或建立新成員。教師資格與學生名額分開處理；班級代碼本身由服務端核對。
 */
export function joinBoard(b, identity, now) {
  // 成員紀錄也可能代表已移除的學生。若把這種紀錄當成新帳號，舊班級代碼便能繞過移除。
  checkBoard(b);
  if (isTeacher(b, identity)) return false;
  const existing = memberOf(b, identity);
  if (existing?.status === "removed")
    fail("MEMBER_REMOVED", "此帳號已被移出班級，請聯絡老師。");
  if (existing) return false;
  if (
    b.members.filter((m) => m.status === "active" && !isTeacher(b, m)).length >=
    250
  )
    fail("CLASS_FULL", "班級已有 250 名學生，請聯絡老師。");
  b.members.push({ ...identity, status: "active", joinedAt: now });
  b.version++;
  return true;
}
/**
 * content：驗證並整理貼文文字、附件及活動內容。
 */
function content(value, max, label, required = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  )
    fail("INVALID_INPUT", `${label}格式不正確或超過 ${max} 字。`);
  return value.trim();
}
/**
 * operation：驗證操作識別碼與版本等重試條件。
 */
function operation(input) {
  if (
    !input ||
    typeof input.operationId !== "string" ||
    !/^[A-Za-z0-9_-]{16,100}$/.test(input.operationId)
  )
    fail("INVALID_INPUT", "操作識別碼不正確。");
}
/**
 * pollOptions：驗證投票選項並建立可保存資料。
 */
function pollOptions(raw) {
  if (raw == null) return null;
  if (
    !raw ||
    !Array.isArray(raw.options) ||
    raw.options.length < 2 ||
    raw.options.length > 6
  )
    fail("INVALID_POLL", "投票須有 2 至 6 個選項。");
  const options = raw.options.map((o) => {
    if (!o || typeof o.id !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(o.id))
      fail("INVALID_POLL", "投票選項識別碼不正確。");
    return { id: o.id, label: content(o.label, 80, "投票選項", true) };
  });
  if (
    new Set(options.map((o) => o.id)).size !== options.length ||
    new Set(options.map((o) => o.label)).size !== options.length
  )
    fail("INVALID_POLL", "投票選項不可重複。");
  return { options };
}
/**
 * samePoll：比對投票題目與選項是否相同。
 */
function samePoll(a, b) {
  return (
    JSON.stringify(a?.options || null) === JSON.stringify(b?.options || null)
  );
}
/**
 * postContent — 驗證貼文欄位、本文、連結、附件、投票與白板草稿，產生允許保存的欄位。不要直接將未檢查的 input 合併進貼文。
 */
function postContent(b, identity, input, postId) {
  const postOptions = {};
  if (!validMapPin(input.mapPin)) fail('INVALID_INPUT', '請重新選擇地圖位置與顏色。');
  if (input.mapPin !== undefined) postOptions.mapPin = input.mapPin ? { ...input.mapPin } : null;
  if (input.displayWindow !== undefined) {
    if (!isTeacher(b, identity)) fail('FORBIDDEN', '只有老師可以設定貼文顯示時間。');
    const w = input.displayWindow;
    if (!validDisplayWindow(w)) fail('INVALID_INPUT', '請確認顯示時間，停止時間必須晚於開始時間。');
    postOptions.displayWindow = w ? { startAt: w.startAt || null, endAt: w.endAt || null } : null;
  }
  const title = content(input.title, 120, "標題", true),
    body = content(input.body, 10000, "內文");
  const attachmentIds = input.attachmentIds || [],
    links = input.links || [],
    color = input.color || "ink",
    existing = b.posts.find((p) => p.id === postId),
    photoLayout = input.photoLayout ?? existing?.photoLayout ?? "list";
  if (
    !["list", "album"].includes(photoLayout) ||
    !Array.isArray(attachmentIds) ||
    !Array.isArray(links) ||
    attachmentIds.length + links.length > MAX_ALBUM_ITEMS ||
    new Set(attachmentIds).size !== attachmentIds.length ||
    !COLORS.includes(color)
  )
    fail("INVALID_INPUT", "每篇附件與連結合計最多 20 項，請檢查設定。");
  const normalizedLinks = links.map(cleanLink);
  const poll = pollOptions(
    input.poll === undefined ? existing?.poll : input.poll,
  );
  const whiteboardEnabled =
    input.whiteboardEnabled ?? existing?.whiteboardEnabled ?? false;
  if (typeof whiteboardEnabled !== "boolean")
    fail("INVALID_INPUT", "白板設定不正確。");
  // Only teachers can set an initial exception. Existing boards use the separate sharing action.
  if (input.stickyCollaboration !== undefined) {
    if (!isTeacher(b, identity)) fail('FORBIDDEN', '只有老師可以設定多人共貼。');
    if (!whiteboardEnabled || typeof input.stickyCollaboration !== 'boolean')
      fail('INVALID_INPUT', '請確認便利貼共貼設定。');
    if (existing?.whiteboardEnabled &&
        (existing.stickyCollaboration !== false) !== input.stickyCollaboration)
      fail('OPERATION_CONFLICT', '白板共貼設定已變更，請重新整理。');
    postOptions.stickyCollaboration = input.stickyCollaboration;
  }
  if (!whiteboardEnabled && existing?.stickyNotes?.some((n) => !n.deletedAt))
    fail(
      "WHITEBOARD_HAS_NOTES",
      "白板已有便利貼，請保留白板以免遺失討論內容。",
    );
  const mapPin = input.mapPin === undefined ? existing?.mapPin : input.mapPin;
  if (
    !body && !mapPin &&
    !attachmentIds.length &&
    !normalizedLinks.length &&
    !poll &&
    !whiteboardEnabled
  )
    fail("INVALID_INPUT", "請填寫內容、加入附件或建立投票。");
  const attachments = attachmentIds.map((id) => {
    const a = (b.assets || []).find((a) => a.id === id);
    if (
      !a ||
      a.source === "background" ||
      a.ownerSub !== identity.sub ||
      a.status !== "ready" ||
      (a.postId && a.postId !== postId)
    )
      fail("INVALID_FILE", "附件未完成上傳或不屬於這則貼文。");
    if (!a.postId) checkMedia(b,identity,a);
    return publicAsset(a);
  });
  if (photoLayout === "album" && !attachments.some(isPhoto))
    fail("INVALID_ALBUM", "相片集至少需要 1 張照片。");
  if (attachments.reduce((sum, a) => sum + a.size, 0) > MAX_POST_BYTES)
    fail("FILE_SIZE", "每篇附件合計最多 1 GB。");
  if (!b.sections.some((s) => s.id === input.sectionId && s.hidden !== true))
    fail("INVALID_INPUT", "欄位已隱藏或不存在。");
  const draft =
    input.whiteboardDraft === undefined
      ? {}
      : {
          stickyNotes: normalizeStickyDraft(input.whiteboardDraft, fail),
          whiteboardRevision: 1,
        };
  if (draft.stickyNotes) {
    if (!whiteboardEnabled) fail("INVALID_INPUT", "便利貼需要啟用白板。");
    draft.stickyDraftSignature = JSON.stringify(draft.stickyNotes);
  }
  return {
    title,
    body,
    sectionId: input.sectionId,
    color,
    links: normalizedLinks,
    attachments,
    poll,
    photoLayout,
    whiteboardEnabled,
    ...postOptions,
    ...draft,
  };
}
/**
 * requirePostFeatures：確認貼文使用的附件或活動工具目前已開放。
 */
export function requirePostFeatures(b, fields, previous) {
  if (fields.whiteboardEnabled && !previous?.whiteboardEnabled)
    requireInteraction(b, "whiteboard");
  if (fields.stickyNotes?.length) requireInteraction(b, "whiteboard");
  if (fields.poll && !samePoll(fields.poll, previous?.poll))
    requireInteraction(b, "polls");
  if (
    (fields.links || []).some((url) => !(previous?.links || []).includes(url))
  )
    requireInteraction(b, "links");
  for (const a of fields.attachments || [])
    if (!(previous?.attachments || []).some((old) => old.id === a.id))
      requireInteraction(b, a.source === "drive" ? "drive" : "uploads");
}
/**
 * sameContent：比對貼文內容是否有實際變更。
 */
function sameContent(post, fields) {
  // 欄位未提供與明確清空的意義不同。擴充貼文格式時要保留舊用戶端的重送行為，並檢查新欄位會否改變內容判定。
  return (
    (fields.stickyDraftSignature === undefined ||
      post.stickyDraftSignature === fields.stickyDraftSignature) &&
    (fields.mapPin === undefined || sameMapPin(post.mapPin, fields.mapPin)) &&
    (fields.displayWindow === undefined ||
      (post.displayWindow?.startAt === fields.displayWindow?.startAt &&
       post.displayWindow?.endAt === fields.displayWindow?.endAt)) &&
    post.title === fields.title &&
    post.body === fields.body &&
    post.sectionId === fields.sectionId &&
    (post.color || "ink") === fields.color &&
    JSON.stringify(post.links || []) === JSON.stringify(fields.links) &&
    JSON.stringify((post.attachments || []).map((a) => a.id)) ===
      JSON.stringify(fields.attachments.map((a) => a.id)) &&
    samePoll(post.poll, fields.poll) &&
    (post.photoLayout || "list") === fields.photoLayout &&
    (fields.stickyCollaboration === undefined ||
      (post.stickyCollaboration !== false) === fields.stickyCollaboration) &&
    !!post.whiteboardEnabled === fields.whiteboardEnabled
  );
}
/**
 * prepareStickyDraft：整理便利貼草稿並核對幾何與內容限制。
 */
function prepareStickyDraft(b, fields, identity, now) {
  if (!fields.stickyNotes) return;
  if (
    b.posts.reduce((n, p) => n + (p.stickyNotes || []).length, 0) +
      fields.stickyNotes.length >
    5000
  )
    fail("NOTE_LIMIT", "便利貼保存數量已達上限，請另開看板。");
  fields.stickyNotes = fields.stickyNotes.map((n) => ({
    ...n,
    authorSub: identity.sub,
    authorName: identity.name,
    revision: 1,
    createdAt: now,
  }));
}
/**
 * submitPost — 建立貼文並把已完成的附件綁到該貼文。operationId 用來辨識同一次送出，斷線重試不能新增兩篇相同作品。
 */
export function submitPost(b, identity, input, now) {
  // 操作識別碼用來辨認斷線重送。兩位學生即使送出相同文字，仍是兩筆獨立投稿。
  checkBoard(b);
  requireMember(b, identity);
  operation(input);
  const fields = postContent(b, identity, input, input.operationId);
  const old = b.posts.find((p) => p.operationId === input.operationId);
  if (old) {
    if (
      old.deletedAt || (old.hiddenByTeacher === true && !isTeacher(b, identity)) ||
      old.authorSub !== identity.sub ||
      !sameContent(old, fields)
    )
      fail("OPERATION_CONFLICT", "重送內容不一致，請重新送出。");
    return { post: old, changed: false };
  }
  if (b.locked && !isTeacher(b, identity))
    fail("BOARD_LOCKED", "老師已暫停投稿，草稿仍保留在此裝置。");
  assertCanPostInSection(b, identity, fields.sectionId, now);
  if (b.posts.length >= 1000)
    fail("PROTOTYPE_LIMIT", "原型目前最多保存 1,000 篇，請先匯出。");
  requirePostFeatures(b, fields, old);
  prepareStickyDraft(b, fields, identity, now);
  const post = {
    id: input.operationId,
    operationId: input.operationId,
    authorSub: identity.sub,
    authorName: identity.name,
    ...fields,
    status: submissionStatus(b, identity, fields.sectionId),
    createdAt: now,
    revision: 1,
  };
  if (post.poll) post.poll = { ...post.poll, revision: 1, votes: [] };
  fields.attachments.forEach(
    (a) => (b.assets.find((x) => x.id === a.id).postId = post.id),
  );
  b.posts.push(post);
  touchPostOrder(b);
  b.version++;
  return { post, changed: true };
}
/**
 * 依本看板的成員與教師名單判斷。保留已離班學生的作品管理權，不開放刪除其他老師的教材。
 */
function isStudentPost(b, post) {
  const author = b.members.find((member) => member.sub === post.authorSub);
  return !!author && !isTeacher(b, author);
}

/**
 * 欄位規則優先。共用欄的教師白板供全班使用，學生白板依原作者目前組別判定。
 * 僅回傳本人受限原因，學生端不取得其他組員的名單或帳號。
 */
export function stickyRestriction(b, identity, post, teacher = isTeacher(b, identity)) {
  // 回傳空字串只代表通過共貼範圍檢查，白板開關、時段及單張便利貼所有權另由 sticky-board.js 核對。
  // 先查欄位，再判斷作者。若作者調組後已無此欄位權限，不能靠原作者身分繼續發文。
  if (teacher) return '';
  if (!sectionGroupAllowed(b, identity, post.sectionId)) return 'section';
  if (identity.sub && identity.sub === post.authorSub) return '';
  if (b.interactions?.stickyCollaboration === false || post.stickyCollaboration === false)
    return 'author';
  const section = b.sections.find(s => s.id === post.sectionId);
  if (postingGroup(b, section) || !b.studentGroups?.groups?.length) return '';
  // 共用欄位才需追查發文者的組別。兩人都未分組時不能把兩個空值視為同一組。
  const author = memberOf(b, { sub: post.authorSub });
  if (!author || isTeacher(b, author)) return '';
  const group = assignedGroup(b, author);
  return group && b.studentGroups.groups.some(g => g.id === group) &&
    group === assignedGroup(b, identity) ? '' : 'group';
}

/** 僅刪除可由授課教師代為操作，編輯與還原仍限原作者。 */
function postForMutation(b, identity, input, kind) {
  lessonGuard(b,identity,'posting');
  // 除了操作種類，還要檢查作品來源。授課教師代刪僅適用學生貼文，不能據此刪除其他教師的內容。
  checkBoard(b);
  requireMember(b, identity);
  operation(input);
  const p = b.posts.find((p) => p.id === input.postId);
  if (!p || !visibleColumn(b,identity,p.sectionId) || isSectionHidden(b, p.sectionId) || (p.hiddenByTeacher === true && !isTeacher(b, identity)))
    fail("NOT_FOUND", "找不到這篇貼文。");
  if (p.authorSub !== identity.sub) {
    if (kind !== "delete") fail("FORBIDDEN", "只有原作者可以編輯或還原這篇貼文。");
    if (!isTeacher(b, identity) || !isStudentPost(b, p))
      fail("FORBIDDEN", "只能刪除自己的貼文，授課教師另可刪除本班學生的貼文。");
  }
  if (!Number.isInteger(input.baseRevision) || input.baseRevision < 1)
    fail("INVALID_INPUT", "請重新整理看板後操作。");
  return p;
}
/**
 * mutationRetry — 判斷是否為已執行過的同一操作；相同 operationId 卻帶不同種類或基準版號時拒絕，避免把不同操作誤當成功重送。
 */
function mutationRetry(p, input, kind) {
  if (p.lastMutation?.operationId !== input.operationId) return false;
  if (
    p.lastMutation.kind !== kind ||
    p.lastMutation.baseRevision !== input.baseRevision
  )
    fail("OPERATION_CONFLICT", "重送操作不一致，請重新整理後再試。");
  return true;
}
/**
 * checkRevision — 以目前貼文 revision 比對畫面送來的 baseRevision，不相同就要求重新載入。這是避免兩個視窗互相蓋掉修改的樂觀鎖。
 */
function checkRevision(p, revision) {
  if (postRevision(p) !== revision)
    fail(
      "POST_CONFLICT",
      "貼文已在其他視窗修改或經老師審核。請先保留草稿，再載入最新內容。",
    );
}
/**
 * markMutation — 更新內容版號及最後操作憑據，同時增加全板 version，讓其他人的輪詢知道資料已改變。
 */
function markMutation(b, p, input, kind, now) {
  p.revision = postRevision(p) + 1;
  p.lastMutation = {
    operationId: input.operationId,
    kind,
    baseRevision: input.baseRevision,
  };
  p.updatedAt = now;
  b.version++;
}
/**
 * updatePost — 核對作者與版本後更新內容；已投票的選項不可任意改寫，既有白板也不能用舊草稿覆蓋。拿掉的附件仍留在保存資料，但不再因原貼文可見而可下載。
 */
export function updatePost(b, identity, input, now) {
  // 編輯以貼文版號檢查衝突。看板其他貼文有異動時，不應單憑全板版號拒絕這次修改。
  const p = postForMutation(b, identity, input, "edit"),
    fields = postContent(b, identity, input, p.id);
  // 編輯標題或內文不可意外移除底圖。底圖固定為第一份附件，複製及匯入時跟著附件重新編號。
  if (p.sketch?.background) {
    const bg = p.attachments[0];
    if (!bg || fields.attachments.some((a) => a.id === bg.id) ||
        fields.attachments.length + fields.links.length >= MAX_ALBUM_ITEMS ||
        fields.attachments.reduce((sum, a) => sum + a.size, bg.size) > MAX_POST_BYTES)
      fail('INVALID_FILE', '請保留白板底圖所需的附件空間。');
    fields.attachments.unshift(bg);
  }
  if (mutationRetry(p, input, "edit")) {
    if (!sameContent(p, fields))
      fail("OPERATION_CONFLICT", "重送內容不一致，請重新送出。");
    return { post: p, changed: false };
  }
  if (p.deletedAt) fail("POST_DELETED", "貼文已刪除，請先到我的回收區還原。");
  if (fields.stickyNotes && (p.whiteboardEnabled || p.stickyNotes?.some((n) => !n.deletedAt)))
    fail("WHITEBOARD_HAS_NOTES", "既有白板請直接編輯便利貼，不能用草稿覆蓋。");
  checkRevision(p, input.baseRevision);
  assertCanPost(b, identity);
  requirePostFeatures(b, fields, p);
  assertCanPostInSection(b, identity, p.sectionId);
  assertCanPostInSection(b, identity, fields.sectionId, now);
  if (p.poll?.votes?.length && !samePoll(p.poll, fields.poll))
    fail(
      "POLL_HAS_VOTES",
      "已有人投票，不能修改或移除投票選項。可修改其他內容，或另建一篇新投票。",
    );
  fields.poll = samePoll(p.poll, fields.poll)
    ? p.poll || null
    : fields.poll
      ? { ...fields.poll, revision: postRevision(p) + 1, votes: [] }
      : null;
  prepareStickyDraft(b, fields, identity, now);
  // 重新加回空白便利貼區時保留刪除紀錄，舊請求不能讓已刪的便利貼復活。
  if (fields.stickyNotes && p.stickyNotes?.length) {
    const prior = new Set(p.stickyNotes.map((n) => n.id));
    if (fields.stickyNotes.some((n) => prior.has(n.id)))
      fail('OPERATION_CONFLICT', '這張便利貼已刪除，請建立新便利貼。');
    fields.stickyNotes = [...p.stickyNotes, ...fields.stickyNotes];
  }
  const status = submissionStatus(b, identity, fields.sectionId);
  recordRevision(b,p,fields,status,now);
  if (p.sectionId !== fields.sectionId || p.status !== status)
    touchPostOrder(b);
  Object.assign(p, fields, { status });
  // Removed attachments stay bound to this post, but cannot be downloaded unless currently attached.
  fields.attachments.forEach(
    (a) => (b.assets.find((x) => x.id === a.id).postId = p.id),
  );
  markMutation(b, p, input, "edit", now);
  return { post: p, changed: true };
}
/**
 * deletePost — 原作者或授課教師移除貼文，保留原作者、附件與討論供還原。
 */
export function deletePost(b, identity, input, now) {
  const p = postForMutation(b, identity, input, "delete");
  if (mutationRetry(p, input, "delete")) return { post: p, changed: false };
  checkRevision(p, input.baseRevision);
  if (p.deletedAt) fail("POST_DELETED", "這篇貼文已在回收區。");
  p.deletedAt = now;
  touchPostOrder(b);
  markMutation(b, p, input, "delete", now);
  return { post: p, changed: true };
}
/**
 * restorePost — 清除作者自己貼文的刪除標記，並依目前審核設定重新決定發布狀態。還原不應跳過老師新設的審核規則。
 */
export function restorePost(b, identity, input, now) {
  const p = postForMutation(b, identity, input, "restore");
  if (mutationRetry(p, input, "restore")) return { post: p, changed: false };
  checkRevision(p, input.baseRevision);
  assertCanPost(b, identity);
  assertCanPostInSection(b, identity, p.sectionId);
  if (!p.deletedAt) fail("POST_NOT_DELETED", "這篇貼文已經還原。");
  delete p.deletedAt;
  p.status = submissionStatus(b, identity, p.sectionId);
  touchPostOrder(b);
  markMutation(b, p, input, "restore", now);
  return { post: p, changed: true };
}
/**
 * moderate — 教師審核貼文為已發布或退回；使用貼文版號避免對較新內容套用舊審核決定。
 */
export function moderate(b, identity, postId, decision, revision) {
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以審核。");
  if (!["published", "rejected"].includes(decision))
    fail("INVALID_INPUT", "審核狀態不正確。");
  const post = b.posts.find((p) => p.id === postId);
  if (!post || post.deletedAt) fail("NOT_FOUND", "找不到這篇作品。");
  checkRevision(post, revision);
  if(decision==='published' && b.lesson?.history?.some(h=>h.id===post.id && h.returned))
    fail('INVALID_INPUT','請等待學生修改後重新繳交。');
  if (post.status === decision && !(decision==='published' && rule(b,post.sectionId).mode==='review' && !post.lessonApproved)) return false;
  if(b.lesson && decision==='published')post.lessonApproved=true;
  else delete post.lessonApproved;
  post.status = decision;
  post.revision = postRevision(post) + 1;
  touchPostOrder(b);
  b.version++;
  return true;
}
// Teacher curation has its own revision: it must not overwrite an author's
// concurrent draft or pretend the post content was edited. Durable receipts
// make a retry safe even when Drive saved successfully but the reply was lost.
/**
 * setPostHighlight：教師設定隱藏、置頂或推薦標記，使用專用版號避免衝突。
 */
export function setPostHighlight(b, identity, input) {
  requireTeacher(b, identity);
  operation(input);
  const { postId, kind, value, baseRevision } = input;
  if (
    typeof postId !== "string" ||
    !["pinned", "recommended", "hiddenByTeacher"].includes(kind) ||
    typeof value !== "boolean" ||
    !Number.isInteger(baseRevision) ||
    baseRevision < 1
  )
    fail("INVALID_INPUT", "貼文標記設定不正確。");
  const signature = JSON.stringify({
    sub: identity.sub,
    postId,
    kind,
    value,
    baseRevision,
  });
  const receipt = (b.postHighlightOperations || []).find(
    (r) => r.id === input.operationId,
  );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重送的標記設定不同，請重新操作。");
    return { changed: false };
  }
  const p = b.posts.find((p) => p.id === postId);
  if (!p || p.deletedAt) fail("NOT_FOUND", "貼文已移除，請重新整理看板。");
  const revision = highlightRevision(p);
  if (baseRevision !== revision)
    fail(
      "HIGHLIGHT_CONFLICT",
      "老師已更新這篇貼文的標記，請載入最新看板後再操作。",
    );
  if ((p[kind] === true) !== value) {
    p[kind] = value;
    p.highlightRevision = revision + 1;
    if (kind === "pinned") touchPostOrder(b);
  }
  b.postHighlightOperations = [
    ...(b.postHighlightOperations || []),
    { id: input.operationId, signature },
  ].slice(-100);
  b.version++;
  return { changed: true };
}
/**
 * movePost — 學生只能移動自己的貼文，教師可調整可管理貼文。除了貼文本身版號，也核對整板排序版號，防止兩次拖曳互相覆蓋。
 */
export function movePost(b, identity, input) {
  // 排序與跨欄移動共用入口。調整插入位置時須同時考慮原位置已移除及置頂區的順序。
  checkBoard(b);
  requireMember(b, identity);
  operation(input);
  const { postId, targetSectionId, baseRevision, baseOrderRevision } = input,
    beforePostId = input.beforePostId ?? null;
  if (
    typeof postId !== "string" ||
    postId.length > 110 ||
    typeof targetSectionId !== "string" ||
    targetSectionId.length > 110 ||
    (beforePostId !== null &&
      (typeof beforePostId !== "string" || beforePostId.length > 110)) ||
    !Number.isInteger(baseRevision) ||
    baseRevision < 1 ||
    !Number.isInteger(baseOrderRevision) ||
    baseOrderRevision < 1
  )
    fail("INVALID_INPUT", "貼文移動設定不正確。");
  const p = b.posts.find((p) => p.id === postId);
  if (!p || !visibleColumn(b,identity,p.sectionId) || isSectionHidden(b, p.sectionId) || (p.hiddenByTeacher === true && !isTeacher(b, identity)))
    fail("NOT_FOUND", "找不到這篇貼文。");
  if (!isTeacher(b, identity) && p.authorSub !== identity.sub)
    fail("FORBIDDEN", "學生只能移動自己的貼文。");
  const signature = JSON.stringify({
    sub: identity.sub,
    postId,
    targetSectionId,
    beforePostId,
    baseRevision,
    baseOrderRevision,
  });
  const receipt = (b.postMoveOperations || []).find(
    (r) => r.id === input.operationId,
  );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重送的移動內容不一致，請重新操作。");
    return { changed: false };
  }
  assertCanPost(b, identity);
  if (p.deletedAt) fail("POST_DELETED", "貼文已在回收區，請先還原。");
  assertCanPostInSection(b, identity, p.sectionId);
  assertCanPostInSection(b, identity, targetSectionId);
  if (targetSectionId!==p.sectionId && !isTeacher(b,identity) && b.lesson &&
      (b.lesson.history?.some(h=>h.id===p.id) || b.lesson.groups || rule(b,p.sectionId).mode!=='open' || rule(b,targetSectionId).mode!=='open'))
    fail('FORBIDDEN','課堂作答請留在原欄位。');
  checkRevision(p, baseRevision);
  if (postOrderRevision(b) !== baseOrderRevision)
    fail("POST_ORDER_CONFLICT", "貼文位置已更新，請載入最新看板後重新移動。");
  if (!b.sections.some((s) => s.id === targetSectionId))
    fail("SECTION_NOT_FOUND", "目的欄位已隱藏或不存在，請重新選擇。");
  if (beforePostId !== null) {
    const anchor = b.posts.find((p) => p.id === beforePostId);
    if (
      beforePostId === postId ||
      !anchor ||
      anchor.sectionId !== targetSectionId ||
      !canReadPost(b, identity, anchor)
    )
      fail("POST_ORDER_CONFLICT", "目的位置已變更或無法使用，請重新選擇。");
    if ((anchor.pinned === true) !== (p.pinned === true))
      fail(
        "POST_ORDER_CONFLICT",
        "置頂與一般貼文分區排序，請在同一區內選擇位置。",
      );
  }
  const next = b.posts.filter((post) => post.id !== p.id);
  let at;
  if (beforePostId !== null)
    at = next.findIndex((post) => post.id === beforePostId);
  else {
    at = next.length;
    for (let i = next.length - 1; i >= 0; i--)
      if (next[i].sectionId === targetSectionId) {
        at = i + 1;
        break;
      }
  }
  next.splice(at, 0, p);
  // Compare only the destination column: global interleaving is not visible.
  const oldIds = b.posts
    .filter((post) => post.sectionId === targetSectionId)
    .map((post) => post.id);
  const newIds = next
    .filter((post) => post.id === p.id || post.sectionId === targetSectionId)
    .map((post) => post.id);
  if (
    p.sectionId === targetSectionId &&
    JSON.stringify(oldIds) === JSON.stringify(newIds)
  )
    return { changed: false };
  p.sectionId = targetSectionId;
  p.revision = postRevision(p) + 1;
  b.posts = next;
  // Layout-only movement preserves moderation status, authorship, media and votes.
  b.postMoveOperations = [
    ...(b.postMoveOperations || []),
    { id: input.operationId, signature },
  ].slice(-100);
  touchPostOrder(b);
  b.version++;
  return { changed: true };
}
/**
 * setLocked：切換看板鎖定狀態，保存前確認教師權限。
 */
export function setLocked(b, identity, locked) {
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以調整投稿狀態。");
  if (typeof locked !== "boolean") fail("INVALID_INPUT", "鎖定狀態不正確。");
  if (b.locked === locked) return false;
  b.locked = locked;
  b.postingRevision = settingRevision(b, "posting") + 1;
  b.version++;
  return true;
}
/**
 * setModeration：切換學生貼文審核模式並保留既有作品。
 */
export function setModeration(b, identity, required, baseRevision) {
  checkBoard(b);
  if (!isTeacher(b, identity))
    fail("FORBIDDEN", "只有老師可以切換貼文審核模式。");
  if (
    typeof required !== "boolean" ||
    !Number.isInteger(baseRevision) ||
    baseRevision < 1
  )
    fail("INVALID_INPUT", "審核設定不正確，請重新整理後再試。");
  if (requiresModeration(b) === required) return false;
  if (moderationRevision(b) !== baseRevision)
    fail("SETTINGS_CONFLICT", "審核模式已在其他視窗變更，請重新整理後再切換。");
  b.moderationRequired = required;
  b.moderationRevision = moderationRevision(b) + 1;
  b.version++;
  return true;
}
export const SETTING_KEYS = FEATURE_KEYS;
/**
 * boardSettings：取得看板功能設定，為舊資料補上預設值。
 */
export function boardSettings(b) {
  return Object.fromEntries(
    SETTING_KEYS.map((key) => [
      key,
      key === "posting"
        ? !b.locked
        : key === "moderation"
          ? requiresModeration(b)
          : (b.interactions?.[key] ?? mediaDefaults[key] ?? (key !== 'sketchBoard')) === true,
    ]),
  );
}
/**
 * settingRevision：取得指定功能開關的版本。
 */
export function settingRevision(b, key) {
  const n =
    key === "moderation"
      ? moderationRevision(b)
      : key === "posting"
        ? b.postingRevision
        : b.interactionRevisions?.[key];
  return Number.isInteger(n) && n > 0 ? n : 1;
}
/**
 * settingRevisions：整理全部功能開關的版本資訊。
 */
export function settingRevisions(b) {
  return Object.fromEntries(
    SETTING_KEYS.map((key) => [key, settingRevision(b, key)]),
  );
}
/**
 * requireInteraction：檢查加入資格與互動開關，阻擋未獲允許的寫入。
 */
export function requireInteraction(b, key) {
  if (!boardSettings(b)[key])
    fail(
      "FEATURE_DISABLED",
      FEATURE_NAMES[key] + "已由老師暫停，原有紀錄仍保留。",
    );
}
/**
 * setBoardSetting — 老師修改單一功能開關，使用該設定自己的版號及操作憑據。關閉只暫停互動，不抹去舊留言、讚或投票。
 */
export function setBoardSetting(b, identity, input) {
  if (input?.key === 'sketchBoard' && !isOwner(b, identity))
    fail('FORBIDDEN', '只有授課教師可以切換共作白板。');
  checkBoard(b);
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以調整全班功能。");
  operation(input);
  const { key, enabled, baseRevision } = input;
  if (
    !SETTING_KEYS.includes(key) ||
    typeof enabled !== "boolean" ||
    !Number.isInteger(baseRevision) ||
    baseRevision < 1
  )
    fail("INVALID_INPUT", "功能設定不正確，請重新整理後操作。");
  const signature = JSON.stringify({ key, enabled, baseRevision }),
    receipt = (b.settingOperations || []).find(
      (r) => r.id === input.operationId,
    );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重送的功能設定不一致。");
    return { changed: false };
  }
  if (settingRevision(b, key) !== baseRevision)
    fail(
      "SETTINGS_CONFLICT",
      "這項功能已在其他視窗變更，已保留目前設定，請更新後再切換。",
    );
  if (boardSettings(b)[key] === enabled) return { changed: false };
  if (key === "posting") setLocked(b, identity, !enabled);
  else if (key === "moderation")
    setModeration(b, identity, enabled, baseRevision);
  else {
    b.interactions = { ...b.interactions, [key]: enabled };
    b.interactionRevisions = {
      ...b.interactionRevisions,
      [key]: baseRevision + 1,
    };
    if (key === "wordCloud") for (const a of b.wordClouds || []) a.revision++;
    b.version++;
  }
  b.settingOperations = [
    ...(b.settingOperations || []),
    { id: input.operationId, signature },
  ].slice(-100);
  return { changed: true };
}
/**
 * addSection：驗證教師權限後新增欄位並更新看板版本。
 */
export function addSection(b, identity, input) {
  checkBoard(b);
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以增加欄位。");
  operation(input);
  const name = content(input.name, 80, "欄位名稱", true);
  if (/[\x00-\x1f\x7f]/.test(name))
    fail("INVALID_INPUT", "欄位名稱不可包含換行或控制字元。");
  const sectionId = "section-" + input.operationId,
    existing = b.sections.find((s) => s.id === sectionId);
  if ((b.deletedSections || []).some((s) => s.id === sectionId))
    fail("SECTION_DELETED", "這個欄位已刪除，請從已刪欄位還原。");
  if (existing) {
    if (existing.name !== name)
      fail("OPERATION_CONFLICT", "重送的欄位名稱不一致，請重新操作。");
    return { section: existing, changed: false };
  }
  if (b.sections.some((s) => s.name === name))
    fail("SECTION_EXISTS", "已有相同名稱的欄位，請使用其他名稱。");
  if (b.sections.length >= 50)
    fail("SECTION_LIMIT", "目前每個看板最多 50 個欄位。");
  const section = { id: sectionId, name };
  b.sections.push(section);
  b.sectionsRevision = sectionsRevision(b) + 1;
  b.version++;
  return { section, changed: true };
}
/**
 * sectionsRevision：取得欄位結構版本，供排序、更名與刪除衝突判斷。
 */
export function sectionsRevision(b) {
  return Number.isInteger(b.sectionsRevision) ? b.sectionsRevision : 1;
}
/**
 * manageSection — 處理欄位顯示、名稱、刪除、還原與順序等教師操作；依欄位版號判斷是否有同時修改。
 */
export function manageSection(b, identity, input, now) {
  // 欄位 ID 連接貼文與分組規則。改名或重新排序要保留 ID，避免既有資料失去歸屬。
  checkBoard(b);
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以管理欄位。");
  operation(input);
  const { action, sectionId, targetId, order, hiddenIds, baseRevision } = input;
  if (
    !["rename", "delete", "restore", "reorder", "visibility"].includes(action) ||
    !Number.isInteger(baseRevision) ||
    baseRevision < 1
  )
    fail("INVALID_INPUT", "欄位操作不正確。");
  let name;
  if (action === "rename" || action === "restore") {
    name = content(input.name, 80, "欄位名稱", true);
    if (/[\x00-\x1f\x7f]/.test(name))
      fail("INVALID_INPUT", "欄位名稱不可包含換行或控制字元。");
  }
  if (action === "visibility") {
    if (
      !Array.isArray(hiddenIds) || hiddenIds.length > 50 ||
      hiddenIds.some((id) => typeof id !== "string" || !id || id.length > 110) ||
      new Set(hiddenIds).size !== hiddenIds.length
    ) fail("INVALID_INPUT", "請重新選擇要隱藏的欄位。");
  } else if (action === "reorder") {
    if (
      !Array.isArray(order) ||
      order.length > 50 ||
      order.some((id) => typeof id !== "string" || id.length > 110)
    )
      fail("INVALID_INPUT", "欄位順序不正確。");
  } else if (typeof sectionId !== "string" || sectionId.length > 110)
    fail("INVALID_INPUT", "欄位識別碼不正確。");
  if (
    action === "delete" &&
    (typeof targetId !== "string" || targetId.length > 110)
  )
    fail("INVALID_INPUT", "請選擇貼文移往的欄位。");
  const signature = JSON.stringify({
    action,
    sectionId: ["reorder", "visibility"].includes(action) ? undefined : sectionId,
    hiddenIds: action === "visibility" ? hiddenIds : undefined,
    name,
    targetId: action === "delete" ? targetId : undefined,
    order: action === "reorder" ? order : undefined,
    baseRevision,
  });
  const receipt = (b.sectionOperations || []).find(
    (r) => r.id === input.operationId,
  );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重送內容不一致，請重新操作。");
    return { changed: false };
  }
  if (baseRevision !== sectionsRevision(b))
    fail(
      "SECTION_CONFLICT",
      "欄位已在其他視窗變更，請載入最新欄位後重新操作。",
    );
  const index = b.sections.findIndex((s) => s.id === sectionId),
    section = b.sections[index];
  if (["rename", "delete"].includes(action) && !section)
    fail("SECTION_NOT_FOUND", "欄位已不存在，請重新整理。");
  if (action === "rename" || action === "restore") {
    if (
      b.sections.some(
        (s) => s.name === name && (action === "restore" || s.id !== sectionId),
      )
    )
      fail("SECTION_EXISTS", "已有相同名稱的欄位，請使用其他名稱。");
  }
  if (action === "visibility") {
    const hidden = new Set(hiddenIds);
    if (hiddenIds.some((id) => !b.sections.some((s) => s.id === id)))
      fail("SECTION_NOT_FOUND", "部分欄位已不存在，請載入最新欄位。");
    if (b.sections.every((s) => (s.hidden === true) === hidden.has(s.id)))
      return { changed: false };
    for (const s of b.sections) {
      if (hidden.has(s.id)) s.hidden = true;
      else delete s.hidden;
    }
  } else if (action === "rename") {
    if (section.name === name) return { changed: false };
    const previousGroup = postingGroup(b, section);
    if (previousGroup) section.postingGroupId = previousGroup;
    section.name = name;
  } else if (action === "reorder") {
    const visible = b.sections.filter((s) => s.hidden !== true);
    if (
      order.length !== visible.length ||
      new Set(order).size !== order.length ||
      order.some((id) => !visible.some((s) => s.id === id))
    )
      fail("INVALID_INPUT", "欄位順序必須包含每個顯示中的欄位，且不可重複。");
    if (order.every((id, i) => id === visible[i].id))
      return { changed: false };
    // 只重排可見欄位，隱藏欄位保留原來的位置。
    const sorted = order.map((id) => visible.find((s) => s.id === id));
    let next = 0;
    b.sections = b.sections.map((s) => s.hidden === true ? s : sorted[next++]);
  } else if (action === "delete") {
    if (b.sections.length <= 1) fail("LAST_SECTION", "至少須保留一個欄位。");
    if (targetId === sectionId || !b.sections.some((s) => s.id === targetId))
      fail("INVALID_INPUT", "請選擇另一個仍存在的欄位。");
    // Includes pending/rejected posts and the author's trash. Nothing is erased.
    if (b.posts.some((p) => p.sectionId === sectionId)) touchPostOrder(b);
    for (const p of b.posts)
      if (p.sectionId === sectionId) {
        p.sectionId = targetId;
        p.revision = postRevision(p) + 1;
      }
    b.deletedSections = b.deletedSections || [];
    b.deletedSections.push({
      ...section,
      deletedAt: now,
      previousIndex: index,
    });
    b.sections.splice(index, 1);
  } else {
    const archived = (b.deletedSections || []).find((s) => s.id === sectionId);
    if (!archived) fail("SECTION_NOT_FOUND", "找不到已刪欄位，可能已經還原。");
    if (b.sections.length >= 50)
      fail("SECTION_LIMIT", "目前每個看板最多 50 個欄位。");
    b.sections.splice(Math.min(archived.previousIndex, b.sections.length), 0, {
      id: archived.id,
      name,
      ...(archived.hidden === true ? { hidden: true } : {}),
      ...(archived.postingGroupId !== undefined || postingGroup(b, archived)
        ? { postingGroupId: postingGroup(b, archived) }
        : {}),
    });
    b.deletedSections = b.deletedSections.filter((s) => s.id !== sectionId);
  }
  b.sectionOperations = [
    ...(b.sectionOperations || []),
    { id: input.operationId, signature },
  ].slice(-100);
  b.sectionsRevision = sectionsRevision(b) + 1;
  b.version++;
  return { changed: true };
}
/**
 * publicPoll：回傳可見投票選項、票數及自己的選擇，隱藏其他人的身分紀錄。
 */
export function publicPoll(p, identity) {
  // 同一看板的總票數可以共用，myOptionId 與 myRevision 卻因人而異。若加入快取，必須在回傳前依身分組合個人欄位。
  if (!p.poll) return null;
  const votes = p.poll.votes || [],
    mine = votes.find((v) => v.sub === identity.sub);
  return {
    revision: p.poll.revision,
    options: p.poll.options.map((o) => ({
      ...o,
      count: votes.filter((v) => v.optionId === o.id).length,
    })),
    total: votes.length,
    myOptionId: mine?.optionId || null,
    myRevision: mine?.revision || 0,
  };
}
/**
 * castVote — 每個身分在一篇投票中保留一票，允許改選。投票只增加同步 version，不增加作者內容 revision，以免投票妨礙作者修改文字。
 */
export function castVote(b, identity, input) {
  lessonGuard(b,identity,'poll');
  // 選項版本只代表題目內容。同學投票後票數會變，但只要選項仍相同，其他人就不用重載題目才能作答。
  checkBoard(b);
  requireMember(b, identity);
  operation(input);
  const p = b.posts.find((p) => p.id === input.postId);
  if (!p || p.deletedAt || p.status !== "published" || !postVisibleAt(p) || !lessonReader(b,identity)(p) || isSectionHidden(b, p.sectionId))
    fail("POLL_UNAVAILABLE", "投票尚未發布或已移除，請重新整理看板。");
  if (!p.poll) fail("POLL_UNAVAILABLE", "這篇貼文沒有投票。");
  if (p.poll.revision !== input.pollRevision)
    fail("POLL_CONFLICT", "投票選項已變更，請看過最新選項後再投票。");
  if (
    !p.poll.options.some((o) => o.id === input.optionId) ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 0
  )
    fail("INVALID_VOTE", "投票選項或版本不正確。");
  const votes = p.poll.votes,
    mine = votes.find((v) => v.sub === identity.sub);
  if (mine?.operationId === input.operationId) {
    if (
      mine.optionId !== input.optionId ||
      mine.baseRevision !== input.baseRevision
    )
      fail("OPERATION_CONFLICT", "重送的投票不一致，請重新整理後再試。");
    return { post: p, changed: false };
  }
  if ((mine?.revision || 0) !== input.baseRevision)
    fail("VOTE_CONFLICT", "你已在其他視窗投票，請重新整理後再選擇。");
  if (mine?.optionId === input.optionId) return { post: p, changed: false };
  requireInteraction(b, "polls");
  requireActivityTime(b, "polls", p.id);
  const vote = {
    sub: identity.sub,
    optionId: input.optionId,
    revision: (mine?.revision || 0) + 1,
    baseRevision: input.baseRevision,
    operationId: input.operationId,
  };
  if (mine) Object.assign(mine, vote);
  else votes.push(vote);
  // Votes change the board sync version, not the author's content revision.
  b.version++;
  return { post: p, changed: true };
}
/**
 * publicBoard — 產生這個登入者可看到的看板快照；權限過濾在服務端完成，不能把完整 board.json 先傳到學生再由 CSS 隱藏。
 */
export function publicBoard(b, identity) {
  checkBoard(b);
  requireMember(b, identity);
  return boardView(b, identity, isTeacher(b, identity));
}
/**
 * requireStudentPreview：確認只有教師可以要求唯讀學生資料投影。
 */
export function requireStudentPreview(b, identity) {
  checkBoard(b);
  requireMember(b, identity);
  if (!isTeacher(b, identity)) fail("FORBIDDEN", "只有老師可以切換學生檢視。");
}
/**
 * publicStudentBoard — 讓老師取得唯讀學生投影。以空的作者身分過濾，避免老師自己的未發布貼文透過作者例外出現在學生檢視。
 */
export function publicStudentBoard(b, identity) {
  requireStudentPreview(b, identity);
  // No actual student is impersonated, and teacher-owned unpublished material
  // must not appear through the usual author's visibility exception.
  return { ...boardView(b, { sub: null, displayNames: identity.displayNames }, false), studentView: true };
}
/**
 * boardView — 完整資料到公開 DTO 的轉換點。學生只看已發布及自己的貼文；回收區只包含自己的內容；附件與互動透過各自的公開轉換函式。
 */
function boardView(board, identity, owner) {
  // 這裡決定瀏覽器可以取得哪些資料。新增回傳欄位要同時檢查教師、學生及教師的唯讀預覽。
  // 只把按鈕藏起來無法阻止瀏覽器讀取已經回傳的資料。
  const now = Date.now();
  const b = displayedBoard(board, owner, now, identity);
  const projection = {
    ...lessonView(board,identity,owner),
    ...(!owner && identity.sub && board.learning?.policy ? {learningGuide:{
      mode:board.learning.policy.mode, words:board.learning.policy.words
    }}:{}),
    ...(!owner && identity.sub && board.learning?.records?.some(r=>r.sub===identity.sub&&r.shared&&r.confirmed)
      ? {learningFeedback:true}:{}),
    ...(identity.displayNames ? { displayRevision: identity.displayNames.revision,
      ...(identity.sub ? { myDisplayName: identity.displayNames.get(identity.sub) } : {}) } : {}),
    ...(owner ? {
      sectionVisibility: board.sections.map((s) => ({
        id: s.id, name: s.name, hidden: s.hidden === true,
      })),
    } : {}),
    serverNow: new Date(now).toISOString(),
    nextPostChangeAt: nextPostChangeAt(board, now),
    schedules: publicSchedules(b, owner),
    appearance: publicAppearance(b),
    settings: boardSettings(b),
    storage: owner ? usage(board) : undefined,
    settingRevisions: settingRevisions(b),
    title: b.title,
    description: b.description,
    sections: b.sections.map((s) => {
      const groupId = postingGroup(b, s);
      return {
        id: s.id,
        name: s.name,
        postingGroupId: groupId,
        postingGroupName: groupId
          ? (b.studentGroups?.groups || []).find((g) => g.id === groupId)?.name || '指定組別'
          : null,
        canPost: sectionGroupAllowed(b, identity, s.id, owner),
      };
    }),
    sectionsRevision: sectionsRevision(b),
    postOrderRevision: postOrderRevision(b),
    deletedSections: owner
      ? (b.deletedSections || []).map((s) => ({
          id: s.id,
          name: s.name,
          deletedAt: s.deletedAt,
        }))
      : [],
    version: b.version,
    locked: b.locked || (!owner && b.lesson?.timer?.target==='posting' && expired(b.lesson.timer)),
    moderationRequired: requiresModeration(b),
    moderationRevision: moderationRevision(b),
    role: owner ? "teacher" : "student",
    isBoardOwner: owner && isOwner(b, identity),
    wordClouds: (b.wordClouds || []).map((a) => ({
      id: a.id,
      title: a.title,
      open: a.open,
      revision: a.revision,
      participants: a.answers.length,
    })),
    memberCount: b.members.filter(
      (m) => m.status === "active" && !isTeacher(b, m),
    ).length,
    posts: b.posts
      .filter(
        (p) =>
          !p.deletedAt &&
          (owner || p.status === "published" || p.authorSub === identity.sub),
      )
      .map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        sectionId: p.sectionId,
        ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
        ...(p.displayWindow ? { displayWindow: { ...p.displayWindow } } : {}),
        ...(owner && p.hiddenByTeacher === true ? { hiddenByTeacher: true } : {}),
        pinned: p.pinned === true,
        recommended: p.recommended === true,
        highlightRevision: highlightRevision(p),
        authorName: identity.displayNames?.get(p.authorSub) || p.authorName,
        copiedFromName: p.copiedFromName || null,
        status: p.status,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        revision: postRevision(p),
        isMine: p.authorSub === identity.sub,
        canDelete: p.authorSub === identity.sub || (owner && isStudentPost(b, p)),
        color: p.color || "ink",
        links: p.links || [],
        // 共作底圖使用附件傳輸及存取控制，不在貼文內重複顯示為一般相片。
        attachments: (p.attachments || []).slice(p.sketch?.background ? 1 : 0).map(publicAsset),
        photoLayout: p.photoLayout || "list",
        whiteboardEnabled: !!p.whiteboardEnabled,
        ...(p.whiteboardEnabled ? {
          stickyCollaboration: p.stickyCollaboration !== false,
          stickyRestriction: stickyRestriction(b, identity, p, owner),
          // 縮圖不傳作者識別碼，開啟清單後再依即時權限確認可刪的單張。
          canDeleteSticky: (p.stickyNotes || []).some((n) =>
            !n.deletedAt && (owner || n.authorSub === identity.sub)),
        } : {}),
        whiteboardRevision: p.whiteboardRevision || 0,
        stickyPreview: stickyPreview(p.stickyNotes),
        ...(p.sketch ? { sketch: publicSketch(b, p, identity) } : {}),
        stickyCount: (p.stickyNotes || []).filter((n) => !n.deletedAt).length,
        stickyStoredCount: (p.stickyNotes || []).length,
        poll: publicPoll(p, identity),
        responses: publicResponses(b, p, identity),
      })),
    trash: b.posts
      .filter((p) => p.deletedAt && p.authorSub === identity.sub)
      .map((p) => ({
        id: p.id,
        title: p.title,
        deletedAt: p.deletedAt,
        sectionId: p.sectionId,
        revision: postRevision(p),
      })),
  };
  if(board.wallInk){
    projection.wallInk=projectInk(board.wallInk,projection,owner);
    if(board.inkLastVersion===board.version)projection.inkBaseVersion=board.inkBaseVersion;
  }
  return projection;
}

/**
 * responsePost：尋找允許互動的貼文，先檢查可見性與狀態。
 */
function responsePost(b, identity, input) {
  lessonGuard(b,identity,'interaction');
  checkBoard(b);
  requireMember(b, identity);
  operation(input);
  const p = b.posts.find((p) => p.id === input.postId);
  if (!p || p.deletedAt || p.status !== "published" || !postVisibleAt(p) || !lessonReader(b,identity)(p) || isSectionHidden(b, p.sectionId))
    fail("RESPONSE_UNAVAILABLE", "這篇貼文尚未發布或已移除，請重新整理。");
  return p;
}
/**
 * publicResponses — 回傳可見留言、回覆層級、讚數及自己的操作資格；完整身分與操作憑據不必傳給其他學生。
 */
export function publicResponses(b, p, identity) {
  const comments = p.comments || [],
    owner = isTeacher(b, identity);
  const view = (c) => ({
    id: c.id,
    parentId: c.parentId || null,
    body: c.body,
    authorName: identity.displayNames?.get(c.authorSub) || c.authorName,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt || null,
    revision: c.revision || 1,
    isMine: c.authorSub === identity.sub,
    canManage: owner || c.authorSub === identity.sub,
    ...reactionView(c.likes, identity),
  });
  // Include only a content-free placeholder for deleted ancestors of visible replies.
  // Soft deletion never removes another author's discussion or exposes the deleted body.
  const byId = new Map(comments.map((c) => [c.id, c])),
    needed = new Set(comments.filter((c) => !c.deletedAt).map((c) => c.id));
  for (const c of comments.filter((c) => !c.deletedAt)) {
    const visited = new Set([c.id]);
    let parent = byId.get(c.parentId);
    while (parent && !visited.has(parent.id)) {
      visited.add(parent.id);
      needed.add(parent.id);
      parent = byId.get(parent.parentId);
    }
  }
  return {
    ...reactionView(p.likes, identity),
    comments: comments
      .filter((c) => needed.has(c.id))
      .map((c) =>
        c.deletedAt
          ? { id: c.id, parentId: c.parentId || null, deleted: true }
          : view(c),
      ),
    deletedComments: comments
      .filter((c) => c.deletedAt && (owner || c.authorSub === identity.sub))
      .map((c) => ({ ...view(c), deletedAt: c.deletedAt })),
  };
}
/**
 * setPostLike：切換貼文表情，支援再次點擊取消與改選。
 */
export function setPostLike(b, identity, input) {
  const p = responsePost(b, identity, input);
  return setLike(b, p, identity, input, p.sectionId);
}
/**
 * setCommentLike：切換留言表情，沿用留言可見性與全班互動限制。
 */
export function setCommentLike(b, identity, input) {
  const p = responsePost(b, identity, input),
    comment = (p.comments || []).find((c) => c.id === input.commentId);
  if (!comment) fail("COMMENT_NOT_FOUND", "找不到這則留言。");
  if (comment.deletedAt)
    fail("COMMENT_DELETED", "這則留言已刪除，無法按讚或取消讚。");
  return setLike(b, comment, identity, input, p.sectionId);
}
/**
 * setLike — 套用明確的喜歡／取消狀態而非單純反轉。搭配版號與操作識別，避免網路重送把讚又取消一次。
 */
function setLike(b, target, identity, input, sectionId) {
  if (
    typeof input.liked !== "boolean" ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 0
  )
    fail("INVALID_INPUT", "按讚設定不正確，請重新整理。");
  const reaction =
    input.reaction === undefined
      ? input.liked
        ? "like"
        : null
      : input.reaction;
  if (input.liked ? !validReaction(reaction) : reaction !== null)
    fail("INVALID_INPUT", "請選擇有效的表情。");
  const mine = (target.likes || []).find((l) => l.sub === identity.sub);
  if (mine?.operationId === input.operationId) {
    if (
      storedReaction(mine) !== reaction ||
      mine.baseRevision !== input.baseRevision
    )
      fail("OPERATION_CONFLICT", "重送的表情操作不一致。");
    return { changed: false };
  }
  if ((mine?.revision || 0) !== input.baseRevision)
    fail("LIKE_CONFLICT", "你已在其他視窗變更按讚，請查看最新狀態後再操作。");
  if (storedReaction(mine) === reaction) return { changed: false };
  requireInteraction(b, "likes");
  requireActivityTime(b, "likes", sectionId);
  const value = {
    sub: identity.sub,
    liked: input.liked,
    reaction,
    revision: (mine?.revision || 0) + 1,
    baseRevision: input.baseRevision,
    operationId: input.operationId,
  };
  if (mine) Object.assign(mine, value);
  else {
    target.likes = target.likes || [];
    target.likes.push(value);
  }
  b.version++;
  return { changed: true };
}
/**
 * addComment — 新增留言或對指定留言回覆，核對貼文可讀、功能開啟與父留言有效，並以 operationId 防止重複送出。
 */
export function addComment(b, identity, input, now) {
  // 留言與回覆都附在原貼文上。重送時應沿用原操作識別碼，回覆還須保留目標留言的識別碼。
  const p = responsePost(b, identity, input),
    body = content(input.body, 1000, "留言", true),
    old = (p.comments || []).find((c) => c.id === input.operationId);
  const parentId = input.parentId ?? null;
  if (
    parentId !== null &&
    (typeof parentId !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(parentId))
  )
    fail("INVALID_INPUT", "回覆對象不正確。");
  // Keep the original record, including deleted records, so a lost reply never duplicates a comment.
  if (old) {
    if (
      old.authorSub !== identity.sub ||
      (old.initialBody ?? old.body) !== body ||
      (old.parentId || null) !== parentId
    )
      fail("OPERATION_CONFLICT", "重送的留言不一致，請重新送出。");
    return { changed: false };
  }
  requireInteraction(b, "comments");
  requireActivityTime(b, "comments", p.sectionId, now);
  if (parentId) {
    const parent = (p.comments || []).find((c) => c.id === parentId);
    if (!parent) fail("COMMENT_NOT_FOUND", "找不到要回覆的留言。");
    if (parent.deletedAt)
      fail("COMMENT_DELETED", "原留言已刪除，請先還原原留言再回覆。");
  }
  if (
    (p.comments || []).length >= 500 ||
    b.posts.reduce((n, p) => n + (p.comments || []).length, 0) >= 5000
  )
    fail("COMMENT_LIMIT", "留言儲存量已達上限，請老師匯出並另開看板。");
  p.comments = p.comments || [];
  p.comments.push({
    id: input.operationId,
    ...(parentId ? { parentId } : {}),
    body,
    authorSub: identity.sub,
    authorName: identity.name,
    createdAt: now,
    revision: 1,
  });
  b.version++;
  return { changed: true };
}
/**
 * commentMutation：處理留言編輯、刪除或還原的身分與版本規則。
 */
function commentMutation(b, identity, input, now, kind) {
  // 代刪權限與作者編輯權限分開判斷。測試時要涵蓋回覆及非本人留言。
  const p = responsePost(b, identity, input),
    c = (p.comments || []).find((c) => c.id === input.commentId);
  if (!c) fail("COMMENT_NOT_FOUND", "找不到這則留言。");
  if (kind === "edit" && c.authorSub !== identity.sub)
    fail("FORBIDDEN", "只有原留言者可以編輯這則留言。");
  if (!isTeacher(b, identity) && c.authorSub !== identity.sub)
    fail("FORBIDDEN", "只能管理自己的留言；老師可以管理全班留言。");
  if (!Number.isInteger(input.baseRevision) || input.baseRevision < 1)
    fail("INVALID_INPUT", "留言版本不正確。");
  const body =
    kind === "edit" ? content(input.body, 1000, "留言", true) : undefined;
  if (kind === "edit" && c.deletedAt)
    fail("COMMENT_DELETED", "這則留言已刪除，請先還原再編輯。");
  const signature = JSON.stringify({
    kind,
    sub: identity.sub,
    baseRevision: input.baseRevision,
    body,
  });
  if (c.lastMutation?.id === input.operationId) {
    if (c.lastMutation.signature !== signature)
      fail("OPERATION_CONFLICT", "重送的留言操作不一致。");
    return { changed: false };
  }
  if ((c.revision || 1) !== input.baseRevision)
    fail("COMMENT_CONFLICT", "留言已在其他視窗變更，請查看最新留言後再操作。");
  if (kind === "edit") {
    if (c.body === body) return { changed: false };
    requireInteraction(b, "comments");
    requireActivityTime(b, "comments", p.sectionId, now);
    // Preserve the creation receipt when an older add request is retried after an edit.
    if (c.initialBody === undefined) c.initialBody = c.body;
    c.body = body;
    c.updatedAt = now;
  } else {
    if (!!c.deletedAt === (kind === "delete")) return { changed: false };
    if (kind === "delete") c.deletedAt = now;
    else {
      requireActivityTime(b, "comments", p.sectionId, now);
      delete c.deletedAt;
    }
  }
  c.revision = (c.revision || 1) + 1;
  c.lastMutation = { id: input.operationId, signature };
  b.version++;
  return { changed: true };
}
/**
 * deleteComment — 原留言者及授課教師可刪除留言或回覆，保留其他回覆與還原資料。
 */
export function deleteComment(b, identity, input, now) {
  return commentMutation(b, identity, input, now, "delete");
}
/**
 * restoreComment — 原留言者及授課教師可還原留言，核對目前身分、留言狀態與版本。
 */
export function restoreComment(b, identity, input, now) {
  return commentMutation(b, identity, input, now, "restore");
}
/**
 * updateComment — 修改自己的留言，核對作者與留言版號；修改文字不應把其他人的回覆或按讚一起覆蓋。
 */
export function updateComment(b, identity, input, now) {
  return commentMutation(b, identity, input, now, "edit");
}

// 顯示名稱只用來顯示作者。登入姓名、名冊、權限與原始作品都沿用驗證身分。
export function normalizeDisplayName(value) {
  if (value === null) return ''; // 只有明確的「恢復原名」才會清除名稱。
  if (typeof value !== 'string' || value.length > 128 ||
      /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/.test(value))
    fail('INVALID_INPUT', '顯示名稱含有不支援的符號或換行。');
  const text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!text || Array.from(text).length > 20)
    fail('INVALID_INPUT', '請輸入 1 至 20 個字，或選擇「恢復原名」。');
  return text;
}

// 只在本次伺服器請求中提供查詢。不可序列化整份對照表或寫進看板成員。
export function withDisplayNames(identity, revision, lookup) {
  // 名稱是顯示層資料。歷史作品與分組仍以穩定的 sub 辨認作者，同名或改名都不應改變權限。
  if (!revision) return identity;
  const user = { ...identity }, memo = new Map();
  Object.defineProperty(user, 'displayNames', { value: {
    revision,
    get(sub) {
      if (!sub) return '';
      if (!memo.has(sub)) memo.set(sub, lookup(sub) || '');
      return memo.get(sub);
    },
  } });
  return user;
}

export function accountProfile(identity) {
  const displayName = identity.displayNames?.get(identity.sub);
  return displayName ? { ...identity, displayName } : { ...identity };
}

// 檢查與登記都在原有 SQLite 交易或 Apps Script 鎖內。重送相同識別碼不重複占用。
export function checkMedia(b, identity, a, reserve=false) {
  if(mediaType(a) && !mediaAccess(b,isTeacher(b,identity)))
    fail('FEATURE_DISABLED','老師尚未開放此身分上傳影音。');
  if(reserve && usage(b).used + a.size > BOARD_BYTES)
    fail('BOARD_FULL','這個看板的儲存空間不足（上限 3 GB）。請先整理檔案。');
}
export function checkHeader(a, bytes) {
  if(!matchesMediaHeader(a,bytes))fail('INVALID_FILE','影音格式與檔案內容不符，請選擇 MP4 或 MP3。');
}
export function readMedia(b, identity, a, stream) {
  if(stream && !mediaType(a))fail('INVALID_FILE','請選擇影音檔案。');
  if(!stream && mediaType(a) && !mediaAccess(b,isTeacher(b,identity),'download'))
    fail('FORBIDDEN','目前僅開放線上播放。');
}
export function manageStorage(b,identity,input) {
  requireTeacher(b, identity);
  if(input?.remove) {
    const item=usage(b,true).files.find(a=>a.id===input.remove);
    if(!item?.unused || item.size!==input.size)fail('CONFLICT','檔案已變動或仍在使用，請重新整理。');
    // 僅解除本看板的引用。舊備份與其他看板可能共用實體檔案，不在此處刪除。
    b.assets=b.assets.filter(a=>a.id!==item.id);
    b.version++;
  }
  return usage(b,true);
}
export { mediaType };

// 共用寫入關卡。Windows 在 SQLite 交易內執行，雲端在 Script Lock 內重新讀取並核對。
export function saveWallInk(board,identity,input){
  if (input?.sketchAction) return saveSketch(board, identity, input);
  requireTeacher(board,identity);
  const current=board.wallInk||emptyInk();
  if(!isOwner(board,identity)&&(!current.co||input?.co!==current.co||input?.visible!==current.visible))
    fail("FORBIDDEN","只有授課教師可以設定畫筆權限與學生顯示。");
  let next;
  try{next=cleanInk(input)}catch{fail("INVALID_INPUT","筆跡格式錯誤或已達容量上限，請先復原或清除部分筆跡。")}
  if(next.rev!==current.rev){
    return {conflict:true,wallInk:cleanInk(current)};
  }
  // 刪除或隱藏的舊標記可保留於教師端，以便還原時重新定位。
  const possible=new Set(['','page',...board.sections.map(s=>'s:'+s.id),...board.posts.map(p=>'p:'+p.id)]);
  for(const m of current.marks){possible.add(m.a);if(m.end)possible.add(m.end)}
  if(next.marks.some(m=>!possible.has(m.a)||!possible.has(m.end??'')))fail("INVALID_INPUT","找不到標註位置，請重新整理看板。");
  // 圖層標籤只依已驗證的身分產生，學生投影及可攜課程不含作者資訊。
  const layer=isOwner(board,identity)?0:1+(board.coTeachers||[]).findIndex(t=>
    t.sub?t.sub===identity.sub:!!teacherEmail(identity)&&t.email===teacherEmail(identity));
  const previous=new Map(current.marks.filter(m=>m.strokeId).map(m=>[m.strokeId,m]));
  for(const m of next.marks)if(m.strokeId){
    const old=previous.get(m.strokeId);
    m.layer=old?.layer??layer;m.at=old?.at??Date.now();
  }
  next=cleanInk(next);
  next.rev++;
  board.wallInk=next;
  board.inkBaseVersion=board.inkLastVersion===board.version?board.inkBaseVersion:board.version;
  board.inkLastVersion=++board.version;
  return {saved:true,wallInk:next};
}
// 共作白板與牆面畫筆共用已驗證、加鎖的儲存通道，分別驗證可用的操作。
// 群組必須同時符合建立時的範圍與當下的欄位資格，移欄或解散小組不會自動擴權。
function sketchAccess(b, identity, p) {
  const teacher = isTeacher(b, identity);
  if (teacher) return isOwner(b, identity) || b.wallInk?.co !== false;
  if (!identity?.sub || p.status !== 'published') return false;
  const s = b.sections.find((s) => s.id === p.sectionId);
  if (!s) return false;
  const group = postingGroup(b, s);
  if (p.sketch.mode === 'group') {
    if (!group || p.sketch.groupId !== group || assignedGroup(b, identity) !== group) return false;
  } else if (p.sketch.mode !== 'class' || group) return false;
  try {
    assertCanPostInSection(b, identity, s.id);
    return true;
  } catch {
    return false;
  }
}

function publicSketch(b, p, identity) {
  // 依原貼文的可見範圍提供筆跡。關閉共作只停用書寫，所有變更仍須通過 saveSketch 的檢查。
  const { rev, epoch, mode, marks, next, groupId, height } = p.sketch;
  const write = b.interactions?.sketchBoard === true && sketchAccess(b, identity, p);
  const groupName = (b.studentGroups?.groups || []).find((g) => g.id === groupId)?.name;
  return {
    rev,
    epoch,
    mode,
    next,
    height,
    write,
    groupId: groupId || null,
    groupName: groupName || '',
    backgroundRevision: p.sketch.backgroundRevision || 0,
    ...(p.sketch.background && p.attachments?.[0] ? { background: {
      ...sketchBackground(p.sketch.background), assetId: p.attachments[0].id,
    } } : {}),
    // 只回傳驗證過的繪圖資料和本人的所有權，原始身分與重送紀錄留在伺服器。
    marks: sketchMarks(marks, height).map((mark, i) => ({
      ...mark,
      id: marks[i].id,
      mine: !!marks[i].by && marks[i].by === identity.sub,
    })),
  };
}

function sketchScope(b, sectionId, input) {
  const section = b.sections.find((s) => s.id === sectionId && !s.hidden);
  if (!section) fail('SECTION_NOT_FOUND', '請重新選擇發文欄位。');
  const groupId = postingGroup(b, section);
  if (input.mode === 'teacher') return { mode: 'teacher', groupId: null };
  if (input.mode === 'class' && !groupId) return { mode: 'class', groupId: null };
  if (
    input.mode === 'group' &&
    groupId &&
    groupId === input.groupId &&
    b.studentGroups?.groups?.some((g) => g.id === groupId)
  )
    return { mode: 'group', groupId };
  fail('FORBIDDEN', '欄位分組已變動，請確認共作範圍。');
}

// 只綁定教師自己已上傳的影像。PDF 在教師裝置轉成選定頁面的 JPEG，未選頁面不會送出。
function sketchAsset(b, identity, background, postId) {
  const asset = b.assets?.find((a) => a.id === background.assetId);
  if (!asset || asset.source === 'background' || asset.ownerSub !== identity.sub ||
      asset.status !== 'ready' || asset.mime !== 'image/jpeg' ||
      (asset.postId && asset.postId !== postId))
    fail('INVALID_FILE', '找不到可用的白板底圖，請重新上傳。');
  requireInteraction(b, 'uploads');
  return asset;
}

function saveSketch(b, identity, input) {
  lessonGuard(b,identity,'whiteboard');
  checkBoard(b);
  requireMember(b, identity);
  requireInteraction(b, 'sketchBoard');
  operation(input);
  if (input.settingRevision !== settingRevision(b, 'sketchBoard'))
    fail('SETTINGS_CONFLICT', '共作白板設定已變更，請重新開啟。');
  const { sketchAction: action, operationId: id } = input;
  const owner = isOwner(b, identity);
  if (action === 'create') {
    if (!owner) fail('FORBIDDEN', '只有授課教師可以建立共作白板。');
    const scope = sketchScope(b, input.sectionId, input);
    const height = sketchHeight(input.height);
    const background = input.background == null ? null : sketchBackground(input.background);
    const asset = background && sketchAsset(b, identity, input.background, id);
    const marks = sketchMarks(input.marks, height).map((m, i) => ({
      ...m,
      id: 'start-' + i,
      by: identity.sub,
    }));
    const { post, changed } = submitPost(
      b,
      identity,
      {
        operationId: id,
        sectionId: input.sectionId,
        title: input.title,
        attachmentIds: asset ? [asset.id] : [],
        body: '點選白板即可放大檢視，有共作權限的成員可繼續書寫。',
      },
      new Date().toISOString(),
    );
    if (changed)
      post.sketch = { ...scope, height, ...(background ? { background } : {}), rev: 1, epoch: 1, next: nextStep(marks), marks, receipts: [] };
    if (!post.sketch) fail('OPERATION_CONFLICT', '請重新建立白板。');
    return { saved: changed, postId: post.id, sketch: publicSketch(b, post, identity) };
  }
  const p = b.posts.find((p) => p.id === input.postId);
  if (!p?.sketch || !canReadPost(b, identity, p) || !sketchAccess(b, identity, p))
    fail('FORBIDDEN', '此白板目前無法編輯，請確認組別及教師設定。');
  const x = p.sketch;
  const result = (saved) => ({ saved, postId: p.id, sketch: publicSketch(b, p, identity) });
  // 斷線重送不可重複加入同一筆，或把橡皮擦已刪除的筆畫加回去。
  if (x.receipts.includes(id)) return result(false);
  if (input.epoch !== x.epoch) fail('SETTINGS_CONFLICT', '白板已清空或調整共作範圍，請重新開啟。');
  if (action === 'background') {
    if (!owner) fail('FORBIDDEN', '只有授課教師能設定共作白板底圖。');
    // 僅比較底圖版本，並行新增的筆跡不能被底圖儲存覆蓋。
    if (input.backgroundRevision !== (x.backgroundRevision || 0))
      fail('OPERATION_CONFLICT', '底圖已變更，請重新開啟白板。');
    const bg = input.background === null ? null : sketchBackground(input.background);
    const files = (p.attachments || []).slice(x.background ? 1 : 0);
    if (bg) {
      const previous = x.background && p.attachments[0];
      if (previous && previous.id === input.background.assetId) files.unshift(previous);
      else {
        const asset = sketchAsset(b, identity, input.background, null);
        if (files.length + (p.links || []).length >= MAX_ALBUM_ITEMS ||
            files.reduce((sum, a) => sum + a.size, asset.size) > MAX_POST_BYTES)
          fail('FILE_SIZE', '請為底圖保留一個附件位置，單篇合計最多 1 GB。');
        files.unshift(publicAsset(asset));
        asset.postId = p.id;
      }
      x.background = bg;
    } else delete x.background;
    p.attachments = files;
    x.backgroundRevision = (x.backgroundRevision || 0) + 1;
    p.revision = postRevision(p) + 1;
  } else if (action === 'append') {
    if (x.marks.some((m) => m.id === id)) return result(false);
    const [mark] = sketchMarks([input.mark], x.height);
    if (mark.type === 'step') mark.number = x.next;
    // 只追加這次傳來的筆畫，依服務端順序編號，保留其他裝置已提交的作品。
    sketchMarks([...x.marks, mark], x.height);
    x.marks.push({ ...mark, id, by: identity.sub });
    if (mark.type === 'step') x.next++;
  } else if (action === 'erase') {
    // 單筆和框選共用權限檢查。整批驗證完才寫入，僅影響選取的筆跡。
    const ids = input.markIds === undefined ? [input.markId] : input.markIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 800 ||
        ids.some(key => typeof key !== 'string' || !key || key.length > 200))
      fail('INVALID_INPUT', '請重新選取要擦除的筆跡。');
    const selected = new Set(ids);
    const hits = x.marks.filter(m => selected.has(m.id));
    if (!hits.length) return result(false);
    if (!isTeacher(b, identity) && hits.some(m => m.by !== identity.sub))
      fail('FORBIDDEN', '只能擦除自己的筆跡。');
    x.marks = x.marks.filter(m => !selected.has(m.id));
  } else if (action === 'clear' || action === 'scope') {
    if (!owner) fail('FORBIDDEN', '只有授課教師可以清空白板或變更共作範圍。');
    if (action === 'clear') {
      if (input.rev !== x.rev) fail('OPERATION_CONFLICT', '剛有新筆跡，請先確認再清空。');
      x.marks = [];
      x.next = 1;
    } else Object.assign(x, sketchScope(b, p.sectionId, input));
    x.epoch++;
  } else fail('INVALID_INPUT', '不支援的白板操作。');
  x.receipts = [...x.receipts.slice(-127), id];
  x.rev++;
  b.version++;
  return result(true);
}

// 不信任用戶端傳來的檔案位置。只比對剛才列出的整批項目，清單變動時要求重新確認。
export function verifyTrash(input, expected) {
  operation(input);
  const key = rows => rows.map(row => JSON.stringify(row)).sort();
  if (!expected.length || !Array.isArray(input.items) ||
      input.items.length !== expected.length ||
      JSON.stringify(key(input.items)) !== JSON.stringify(key(expected)))
    fail("TRASH_CHANGED", "回收桶內容或權限已變更，請重新整理後再確認。");
}

// 和「我的回收區」使用同一個作者範圍。先核對整批才異動，避免半途刪到被還原的貼文。
export function purgePostTrash(b, identity, input) {
  requireMember(b, identity);
  const posts = b.posts.filter(p => p.deletedAt && p.authorSub === identity.sub);
  verifyTrash(input, posts.map(p => [p.id, postRevision(p), p.deletedAt]));
  for (const p of posts) {
    postForMutation(b, identity, { ...input, postId: p.id, baseRevision: postRevision(p) }, "restore");
    assertCanPostInSection(b, identity, p.sectionId);
  }
  const ids = new Set(posts.map(p => p.id));
  b.posts = b.posts.filter(p => !ids.has(p.id));
  if(b.lesson?.history) b.lesson.history=b.lesson.history.filter(h=>!ids.has(h.id));
  const linked = rows => new Set(rows.flatMap(p => (p.attachments || []).map(a => a.id)));
  const candidates = linked(posts), retained = linked(b.posts);
  for (const p of posts) candidates.add(p.sketch?.background?.assetId);
  for (const p of b.posts) retained.add(p.sketch?.background?.assetId);
  retained.add(b.backgroundId);
  candidates.delete(undefined);
  const removed = [];
  b.assets = (b.assets || []).filter(a => {
    if (retained.has(a.id) || !(ids.has(a.postId) || candidates.has(a.id))) return true;
    removed.push(a);
    return false;
  });
  if (b.storage?.files) {
    const unused = new Set(removed.map(a => a.fileId));
    for (const a of b.assets) unused.delete(a.fileId);
    b.storage.files = b.storage.files.filter(f => !unused.has(f.fileId));
  }
  if (b.wallInk?.marks) {
    const anchors = new Set(posts.map(p => "p:" + p.id));
    const marks = b.wallInk.marks.filter(m => !anchors.has(m.a) && !anchors.has(m.end));
    if (marks.length !== b.wallInk.marks.length) {
      b.wallInk.marks = marks;
      b.wallInk.rev++;
    }
  }
  touchPostOrder(b);
  b.version++;
  return removed;
}
