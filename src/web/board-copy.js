import { copySketch } from './sketch-board.js';
/**
 * 【繁體中文註解版】新空白牆與整板複製的資料轉換
 * 先在記憶體建立新看板結構、重編欄位與貼文 ID，之後交給 storage.gs 複製真正檔案。
 * 只複製教學內容與設定；學生名單、投票紀錄、文字雲答案及抽籤歷史不沿用。這裡暫留的來源 fileId 不得直接對外發布。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { normalizeBoardLayout, normalizeBoardFont } from "./backgrounds.js";
import { cloneStickyNotes } from "./sticky-board.js";
import {
  checkBoard,
  requireTeacher,
  createBoard,
  backgroundAsset,
  boardPostWidth,
  publicAsset,
  fail,
} from "./core.js";

/**
 * boardCopyInput：驗證複製看板的名稱、操作識別碼與版本條件。
 */
export function boardCopyInput(input) {
  const timeMode = input?.timeMode ?? 'legacy';
  const shiftDays = timeMode === 'shift' ? input?.shiftDays : 0;
  if (!['legacy', 'clear', 'keep', 'shift'].includes(timeMode) ||
      !Number.isSafeInteger(shiftDays) || Math.abs(shiftDays) > 3650)
    fail('INVALID_INPUT', '請選擇時間處理方式，並填寫正負 3650 天內的整數。');
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  if (
    !input ||
    !/^[a-f0-9]{64}$/.test(input.operationId || "") ||
    !Number.isSafeInteger(input.baseVersion) ||
    input.baseVersion < 1 ||
    !title ||
    title.length > 120 ||
    /[\x00-\x1f\x7f]/.test(title)
  )
    fail("INVALID_INPUT", "請填寫 1～120 字的看板名稱，並重新載入看板後操作。");
  return {
    operationId: input.operationId,
    title,
    timeMode, shiftDays, baseVersion: input.baseVersion,
  };
}
// Only teaching content is copied. Membership and interaction receipts never cross boards.
/**
 * cloneTeachingBoard — 建立副本的教學資料骨架，重新編號並清除班級互動紀錄；這一步還沒有複製 Drive 二進位檔，storage.gs 驗證實體副本後才能發布。
 */
export function cloneTeachingBoard(source, identity, raw, now) {
  // 複製後須重新建立物件之間的引用。增加新資源類型時同時檢查欄位、貼文、附件及便利貼的識別碼。
  checkBoard(source);
  requireTeacher(source, identity);
  const input = boardCopyInput(raw);
  if (source.version !== input.baseVersion)
    fail("BOARD_COPY_CONFLICT", "看板內容已更新，請重新開啟複製看板再試。");
  const next = createBoard(
      { sub: source.ownerSub, email: source.ownerEmail },
      now,
    ),
    prefix = input.operationId.slice(0, 56);
  if (identity.sub !== source.ownerSub)
    // 新北身分不靠 Email 授權；建立者在副本仍以原主體 ID 保有教師權限。
    next.coTeachers = [
      {
        sub: identity.sub,
        name: identity.name || "",
        email: identity.email || "",
        addedAt: now,
        addedBy: identity.sub,
      },
    ];
  next.title = input.title;
  next.description = source.description;
  next.locked = source.locked;
  next.moderationRequired = source.moderationRequired !== false;
  next.interactions = { ...source.interactions };
  next.appearanceRevision = 1;
  next.postWidth = boardPostWidth(source);
  next.boardFont = normalizeBoardFont(source.boardFont) || "default";
  next.boardLayout = normalizeBoardLayout(source.boardLayout) || "columns";
  if (source.backgroundTheme)
    next.backgroundTheme = JSON.parse(JSON.stringify(source.backgroundTheme));
  // Preserve the teaching layout's group labels/restrictions, never student assignments.
  if (source.studentGroups)
    next.studentGroups = {
      revision: 1,
      groups: source.studentGroups.groups.map((g) => ({
        id: g.id,
        name: g.name,
      })),
      assignments: [],
      operations: [],
    };
  const sections = new Map();
  next.sections = source.sections.map((s, i) => {
    const id = "section-" + prefix + "-" + i;
    sections.set(s.id, id);
    return {
      id,
      name: s.name,
      ...(s.hidden === true ? { hidden: true } : {}),
      ...(s.postingGroupId !== undefined ? { postingGroupId: s.postingGroupId } : {}),
    };
  });
  next.assets = [];
  let assetIndex = 0;
  function bind(original, postId) {
    if (!original || original.status !== "ready")
      fail("COPY_FILE", "來源附件尚未完整保存，請稍後再複製。");
    const a = {
      id: prefix + (++assetIndex).toString(16).padStart(8, "0"),
      name: original.name,
      mime: original.mime,
      size: original.size,
      source: original.source || "upload",
      fileId: original.fileId,
      ownerSub: identity.sub,
      status: "ready",
      createdAt: now,
      copiedFromId: original.id,
    };
    if (postId) a.postId = postId;
    if (original.source === "background") a.backgroundTeacher = true;
    // The server replaces every source file ID with a verified physical copy before publication.
    next.assets.push(a);
    return publicAsset(a);
  }
  // 背景與貼文附件走相同實體複製管線；不是把來源背景的 fileId 永久共用給副本。
  const bg = backgroundAsset(source);
  if (bg) next.backgroundId = bind(bg).id;
  const postIds = new Map();
  const moveTime = (value) => {
    if (!value || !input.shiftDays) return value;
    const date = new Date(Date.parse(value) + input.shiftDays * 86400000);
    if (!(date.getUTCFullYear() >= 2000 && date.getUTCFullYear() <= 2099))
      fail('INVALID_INPUT', '平移後的日期須在 2000～2099 年內。');
    return date.toISOString();
  };
  const copyWindow = (window) => ({
    ...(window.startAt !== undefined && { startAt: moveTime(window.startAt) }),
    ...(window.endAt !== undefined && { endAt: moveTime(window.endAt) }),
  });
  next.posts = source.posts
    .filter((p) => !p.deletedAt)
    .map((p, i) => {
      const id = "boardcopy-" + input.operationId + "-" + i,
        sectionId = sections.get(p.sectionId);
      postIds.set(p.id, id);
      if (!sectionId)
        fail("COPY_CONFLICT", "來源貼文的欄位不存在，請先整理看板。");
      return {
        id,
        operationId: id,
        authorSub: identity.sub,
        authorName: identity.name || p.authorName,
        ...(p.sketch ? { sketch: copySketch(p.sketch) } : {}),
        ...cloneStickyNotes(p, identity, id, now),
        copiedFromName: p.copiedFromName || p.authorName,
        title: p.title,
        ...(p.mapPin ? { mapPin: { ...p.mapPin } } : {}),
        ...(p.displayWindow && input.timeMode !== 'clear' ? { displayWindow: copyWindow(p.displayWindow) } : {}),
        body: p.body,
        sectionId,
        color: p.color || "ink",
        ...(p.hiddenByTeacher === true ? { hiddenByTeacher: true } : {}),
        pinned: p.pinned === true,
        recommended: p.recommended === true,
        links: [...(p.links || [])],
        photoLayout: p.photoLayout || "list",
        status: p.status,
        createdAt: now,
        revision: 1,
        attachments: (p.attachments || []).map((a) =>
          bind(
            (source.assets || []).find(
              (x) => x.id === a.id && x.postId === p.id,
            ),
            id,
          ),
        ),
        poll: p.poll
          ? {
              options: p.poll.options.map((o, n) => ({
                id: input.operationId + "-option-" + i + "-" + n,
                label: o.label,
              })),
              revision: 1,
              votes: [],
            }
          : null,
      };
    });
  next.wordClouds = (source.wordClouds || []).map((a, i) => ({
    id: prefix + i.toString(16).padStart(8, "0"),
    title: a.title,
    open: a.open,
    revision: 1,
    settingsRevision: 1,
    createdAt: now,
    answers: [],
    operations: [],
  }));
  if (['keep', 'shift'].includes(input.timeMode) && source.activitySchedules) {
    const clouds = new Map(source.wordClouds?.map((a, i) => [a.id, next.wordClouds[i].id]));
    const targets = new Map([['section', sections], ['polls', postIds], ['whiteboard', postIds], ['wordCloud', clouds]]);
    const schedules = [];
    for (const [key, window] of Object.entries(source.activitySchedules)) {
      const split = key.indexOf(':');
      let target = key;
      if (split >= 0) {
        const kind = key.slice(0, split);
        const mapped = targets.get(kind)?.get(key.slice(split + 1));
        if (!mapped) continue; // Do not carry student-specific tasks or orphan schedules.
        target = kind + ':' + mapped;
      }
      schedules.push([target, { ...copyWindow(window), revision: 1,
        ...(window.afterDeadline && { afterDeadline: { ...window.afterDeadline } }) }]);
    }
    next.activitySchedules = Object.fromEntries(schedules);
  }
  next.lottery = {
    revision: 0,
    round: 0,
    entries: [],
    withoutReplacement: source.lottery?.withoutReplacement !== false,
    excluded: [],
    drawCount: 0,
    history: [],
  };
  next.copyOrigin = {
    operationId: input.operationId,
    sourceVersion: source.version,
    createdAt: now,
  };
  return next;
}

/**
 * createBlankTeachingBoard — 沿用資料擁有者建立全新結構，再清空說明並留下單一新欄位。若由協同教師建立，僅將這位建立者帶入新板教師名單。
 */
export function createBlankTeachingBoard(source, identity, raw, now) {
  // 空白看板與複製看板的資料來源不同。新增預設值時，請檢查是否會意外帶入來源班級的學生或作品。
  requireTeacher(source, identity);
  const input = boardCopyInput({ ...raw, baseVersion: 1 });
  const next = createBoard(
    { sub: source.ownerSub, email: source.ownerEmail },
    now,
  );
  next.title = input.title;
  next.description = "";
  next.sections = [{ id: "notice", name: "新欄位" }];
  next.assets = [];
  if (identity.sub !== source.ownerSub)
    next.coTeachers = [
      {
        sub: identity.sub,
        name: identity.name || "",
        email: identity.email || "",
        addedAt: now,
        addedBy: identity.sub,
      },
    ];
  return next;
}
