/**
 * 【繁體中文註解版】貼文內便利貼白板的規則
 * 便利貼保存文字、六色之一、座標、寬高、作者及版號。學生修改自己的便利貼，老師可管理可讀白板上的便利貼。
 * 修改一張便利貼同時增加白板、貼文與看板的版號，讓縮圖與滿版視圖都知道要更新。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { postVisibleAt } from './post-time.js';
import { activityWindow, requireActivityTime } from './activity-time.js';
import {
  checkBoard,
  requireMember,
  isTeacher,
  canReadPost,
  assertCanPost,
  requireStudentPreview,
  postRevision,
  requireInteraction,
  boardSettings,
  fail,
} from './core.js';
import { STICKY_COLORS, stickySize, validStickyRect } from './sticky-layout.js';
export { STICKY_COLORS, STICKY_WIDTH, STICKY_HEIGHT } from './sticky-layout.js';
/**
 * postFor：找出便利貼所屬貼文並檢查存取狀態。
 */
function postFor(b, identity, postId, preview = false) {
  checkBoard(b);
  requireMember(b, identity);
  if (preview) requireStudentPreview(b, identity);
  const p = b.posts.find((p) => p.id === postId);
  if (
    !p ||
    !p.whiteboardEnabled ||
    !canReadPost(b, identity, p) ||
    (preview && (p.status !== 'published' || !postVisibleAt(p)))
  )
    fail('WHITEBOARD_UNAVAILABLE', '白板已關閉或貼文無法查看。');
  return p;
}
/**
 * publicStickyBoard — 依登入者權限輸出可見便利貼與每張 canManage。學生只管理自己的貼，老師可管理全板；唯讀學生預覽一律不能寫入。
 */
export function publicStickyBoard(b, identity, postId, preview = false) {
  const p = postFor(b, identity, postId, preview),
    canWrite =
      !preview &&
      boardSettings(b).whiteboard &&
      (!b.locked || isTeacher(b, identity)) &&
      activityWindow(b, 'whiteboard', p.id).open;
  return {
    serverNow: new Date().toISOString(),
    timeWindow: activityWindow(b, 'whiteboard', p.id),
    postId: p.id,
    title: p.title,
    revision: p.whiteboardRevision || 0,
    canWrite,
    notes: (p.stickyNotes || [])
      .filter((n) => !n.deletedAt)
      .map((n) => ({
        id: n.id,
        body: n.body,
        color: n.color,
        x: n.x,
        y: n.y,
        ...stickySize(n),
        authorName: n.authorName,
        revision: n.revision,
        canManage: canWrite && (isTeacher(b, identity) || n.authorSub === identity.sub),
      })),
  };
}
/**
 * fields：驗證便利貼內容、顏色與幾何欄位。
 */
function fields(input, kind, note) {
  const out = {};
  if (kind === 'add' || kind === 'edit') {
    if (
      typeof input.body !== 'string' ||
      !input.body.trim() ||
      input.body.length > 1000 ||
      !STICKY_COLORS.includes(input.color)
    )
      fail('INVALID_INPUT', '便利貼須填寫 1～1,000 字，並選擇顏色。');
    out.body = input.body.trim();
    out.color = input.color;
  }
  if (kind === 'add' || kind === 'move' || kind === 'resize') {
    const size =
        kind === 'move'
          ? stickySize(note || {})
          : kind === 'resize'
            ? { width: input.width, height: input.height }
            : stickySize(input),
      rect = { x: input.x, y: input.y, ...size };
    if (!validStickyRect(rect)) fail('INVALID_INPUT', '便利貼位置或大小超出白板。');
    out.x = rect.x;
    out.y = rect.y;
    if (kind !== 'move') {
      out.width = rect.width;
      out.height = rect.height;
    }
  }
  return out;
}
/**
 * mutateStickyNote — 以 note revision 保護單張便利貼，保存座標及尺寸。相同 operationId 的重試不重複新增；學生無法冒用別人的 noteId 修改內容。
 */
export function mutateStickyNote(b, identity, input, now) {
  if (
    !input ||
    !['add', 'edit', 'move', 'resize', 'delete'].includes(input.kind) ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '')
  )
    fail('INVALID_INPUT', '便利貼操作不正確。');
  const p = postFor(b, identity, input.postId),
    kind = input.kind;
  const notes = p.stickyNotes || [],
    note = notes.find((n) => n.id === (kind === 'add' ? input.operationId : input.noteId)),
    value = fields(input, kind, note);
  const signature = JSON.stringify({
    kind,
    sub: identity.sub,
    ...value,
    baseRevision: input.baseRevision ?? null,
  });
  if (kind === 'add' && note) {
    if (
      note.initialSignature !== signature &&
      !(
        input.width === undefined &&
        input.height === undefined &&
        note.initialSignature ===
          JSON.stringify({
            kind,
            sub: identity.sub,
            body: value.body,
            color: value.color,
            x: value.x,
            y: value.y,
            baseRevision: input.baseRevision ?? null,
          })
      )
    )
      fail('OPERATION_CONFLICT', '重送的便利貼內容不一致。');
    return { changed: false };
  }
  if (kind !== 'add') {
    if (!note) fail('NOTE_NOT_FOUND', '找不到這張便利貼。');
    if (!isTeacher(b, identity) && note.authorSub !== identity.sub)
      fail('FORBIDDEN', '學生只能修改、移動或刪除自己的便利貼。');
    if (note.lastMutation?.id === input.operationId) {
      if (note.lastMutation.signature !== signature) fail('OPERATION_CONFLICT', '重送內容不一致。');
      return { changed: false };
    }
    if (!Number.isInteger(input.baseRevision) || input.baseRevision !== note.revision)
      fail('NOTE_CONFLICT', '便利貼已變更，請查看最新內容後再修改。');
    if (note.deletedAt) fail('NOTE_NOT_FOUND', '便利貼已刪除。');
  }
  assertCanPost(b, identity, now, false);
  requireInteraction(b, 'whiteboard');
  requireActivityTime(b, 'whiteboard', p.id, now);
  if (kind === 'add') {
    if (
      notes.length >= 500 ||
      b.posts.reduce((n, p) => n + (p.stickyNotes || []).length, 0) >= 5000
    )
      fail('NOTE_LIMIT', '便利貼保存數量已達上限，請另開一個白板貼文或看板。');
    notes.push({
      id: input.operationId,
      ...value,
      authorSub: identity.sub,
      authorName: identity.name,
      revision: 1,
      createdAt: now,
      initialSignature: signature,
    });
    p.stickyNotes = notes;
  } else {
    Object.assign(note, value, {
      revision: note.revision + 1,
      updatedAt: now,
      lastMutation: { id: input.operationId, signature },
    });
    if (kind === 'delete') note.deletedAt = now;
  }
  p.whiteboardRevision = (p.whiteboardRevision || 0) + 1;
  p.revision = postRevision(p) + 1;
  b.version++;
  return { changed: true };
}
/**
 * cloneStickyNotes — 複製尚未刪除的便利貼並重建 ID、作者與版號，保留文字、顏色、位置和尺寸，不帶入舊操作憑據。
 */
export function cloneStickyNotes(source, identity, prefix, now) {
  if (!source.whiteboardEnabled) return {};
  return {
    whiteboardEnabled: true,
    whiteboardRevision: 1,
    stickyNotes: (source.stickyNotes || [])
      .filter((n) => !n.deletedAt)
      .map((n, i) => ({
        id: prefix + '-note-' + i,
        body: n.body,
        color: n.color,
        x: n.x,
        y: n.y,
        ...stickySize(n),
        authorSub: identity.sub,
        authorName: identity.name,
        revision: 1,
        createdAt: now,
      })),
  };
}
