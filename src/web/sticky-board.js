import {lessonGuard,lessonReader} from './lesson-rules.js';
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
  stickyRestriction,
  fail,
} from './core.js';
import { STICKY_COLORS, STICKY_WIDTH, STICKY_HEIGHT, stickySize, validStickyRect } from './sticky-layout.js';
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
    (preview && (!lessonReader(b,{sub:null})(p) || p.status !== 'published' || !postVisibleAt(p)))
  )
    fail('WHITEBOARD_UNAVAILABLE', '白板已關閉或貼文無法查看。');
  return p;
}
/**
 * publicStickyBoard — 依登入者權限輸出可見便利貼與每張 canManage。學生只管理自己的貼，老師可管理全板；唯讀學生預覽一律不能寫入。
 */
export function publicStickyBoard(b, identity, postId, preview = false) {
  // canWrite 表示這次讀取時可否共貼，canManage 再限縮到單張。回傳結果只供畫面使用，寫入時要重查。
  const p = postFor(b, identity, postId, preview),
    restriction = stickyRestriction(b, identity, p),
    canWrite =
      !preview && !restriction &&
      boardSettings(b).whiteboard &&
      (!b.locked || isTeacher(b, identity)) &&
      activityWindow(b, 'whiteboard', p.id).open;
  return {
    serverNow: new Date().toISOString(),
    timeWindow: activityWindow(b, 'whiteboard', p.id),
    postId: p.id,
    title: p.title,
    revision: p.whiteboardRevision || 0,
    postRevision: postRevision(p),
    canWrite,
    restriction,
    stickyCollaboration: p.stickyCollaboration !== false,
    canConfigure: !preview && isTeacher(b, identity),
    sharingRevision: p.sharingRevision || 0,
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
 * 同時送出的新貼可能選到一樣的位置。用最新白板找最近的空位，
 * 不移動舊貼，不改變重送簽章，也不干預使用者手動拖曳。
 */
function openSpot(notes, value) {
  const { x, y, width, height } = value;
  const live = notes.filter(n => !n.deletedAt).map(n => ({ ...stickySize(n), x: n.x, y: n.y }));
  const free = (a, b) => !live.some(n =>
    a < n.x + n.width && a + width > n.x && b < n.y + n.height && b + height > n.y);
  if (free(x, y)) return value;
  // 以固定間距搜尋，候選數由畫布尺寸限制，不隨全班貼文數平方成長。
  const grid = (start, size, limit) => {
    const positions = new Set([start, 0, limit - size]);
    for (let pos = start % (size + 20); pos <= limit - size; pos += size + 20)
      positions.add(pos);
    return positions;
  };
  const xs = grid(x, width, STICKY_WIDTH), ys = grid(y, height, STICKY_HEIGHT);
  let best = Infinity, spot;
  for (const a of xs) {
    if (a + width > STICKY_WIDTH) continue;
    for (const b of ys) {
      if (b + height > STICKY_HEIGHT) continue;
      const distance = (a - x) ** 2 + (b - y) ** 2;
      if (distance < best && free(a, b)) {
        spot = { x: a, y: b };
        best = distance;
      }
    }
  }
  // 白板已滿時錯開標題，保留可拖曳的位置。
  const offset = 24 * (1 + live.length);
  return { ...value, ...(spot || {
    x: (x + offset) % (STICKY_WIDTH - width + 1),
    y: (y + offset) % (STICKY_HEIGHT - height + 1),
  }) };
}

// 共貼開關有獨立版號，同學新增便利貼不會令老師的開關失效。
function changeSharing(b, identity, p, input) {
  // 以分享設定自己的版號處理兩位教師同時切換。重送同一操作不得多次遞增版號。
  if (!isTeacher(b, identity)) fail('FORBIDDEN', '只有老師可以變更多人共貼。');
  const { enabled, operationId, baseRevision } = input;
  if (typeof enabled !== 'boolean' || !Number.isInteger(baseRevision) || baseRevision < 0)
    fail('INVALID_INPUT', '共貼設定不正確。');
  if (p.lastSharing?.operationId === operationId) {
    if (p.lastSharing.enabled !== enabled || p.lastSharing.baseRevision !== baseRevision ||
        p.lastSharing.sub !== identity.sub) fail('OPERATION_CONFLICT', '共貼設定重送內容不同。');
    return { changed: false };
  }
  if (baseRevision !== (p.sharingRevision || 0))
    fail('NOTE_CONFLICT', '共貼設定已變更，請確認最新設定。');
  if ((p.stickyCollaboration !== false) === enabled) return { changed: false };
  p.stickyCollaboration = enabled;
  p.sharingRevision = baseRevision + 1;
  p.lastSharing = { operationId, baseRevision, enabled, sub: identity.sub };
  p.whiteboardRevision = (p.whiteboardRevision || 0) + 1;
  b.version++;
  return { changed: true };
}

/**
 * mutateStickyNote — 以 note revision 保護單張便利貼，保存座標及尺寸。相同 operationId 的重試不重複新增；學生無法冒用別人的 noteId 修改內容。
 */
export function mutateStickyNote(b, identity, input, now) {
  lessonGuard(b,identity,'whiteboard');
  // 分清三種識別值：新增用 operationId 當新貼 ID，之後用 noteId 找原貼，baseRevision 防止互相覆寫。
  // 同時新增不同張時，不以整張白板的版號作為衝突條件。
  if (
    !input ||
    !['add', 'edit', 'move', 'resize', 'delete', 'sharing', 'removeBoard'].includes(input.kind) ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '')
  )
    fail('INVALID_INPUT', '便利貼操作不正確。');
  // 整區移除只修改這一篇的便利貼資料。貼文與白板各有版號，確認後若有新增、
  // 移動、共貼設定或貼文變更，就拒絕舊操作。刪除標記沿用單張規則，防止重送復活。
  if (input.kind === 'removeBoard') {
    checkBoard(b);
    requireMember(b, identity);
    if (!isTeacher(b, identity)) fail('FORBIDDEN', '只有教師可以刪除整個便利貼白板。');
    const p = b.posts.find(post => post.id === input.postId);
    if (!p || p.deletedAt || !canReadPost(b, identity, p))
      fail('WHITEBOARD_UNAVAILABLE', '找不到這篇貼文。');
    const last = p.lastStickyRemoval;
    if (last?.id === input.operationId) {
      if (last.sub !== identity.sub || last.base !== input.baseRevision ||
          last.board !== input.boardRevision || p.whiteboardEnabled || postRevision(p) !== last.base + 1)
        fail('OPERATION_CONFLICT', '白板已變更，請重新整理。');
      return { changed: false, removed: true, postRevision: postRevision(p) };
    }
    requireInteraction(b, 'whiteboard');
    requireActivityTime(b, 'whiteboard', p.id, now);
    if (!p.whiteboardEnabled || input.baseRevision !== postRevision(p) ||
        input.boardRevision !== (p.whiteboardRevision || 0))
      fail('NOTE_CONFLICT', '便利貼或貼文已變更，請重新確認最新內容後再刪除。');
    for (const note of p.stickyNotes || []) {
      if (!note.deletedAt) {
        note.deletedAt = note.updatedAt = now;
        note.revision++;
      }
    }
    p.whiteboardEnabled = false;
    p.whiteboardRevision = input.boardRevision + 1;
    p.revision = input.baseRevision + 1;
    p.lastStickyRemoval = { id: input.operationId, sub: identity.sub, base: input.baseRevision, board: input.boardRevision };
    delete p.stickyDraftSignature;
    delete p.stickyCollaboration;
    delete p.lastSharing;
    p.sharingRevision = (p.sharingRevision || 0) + 1;
    b.version++;
    return { changed: true, removed: true, postRevision: p.revision };
  }
  const p = postFor(b, identity, input.postId),
    kind = input.kind;
  if (kind === 'sharing') return changeSharing(b, identity, p, input);
  const restriction = stickyRestriction(b, identity, p);
  if (restriction === 'author') fail('FORBIDDEN', '老師已關閉多人共貼，僅教師與貼文作者可貼。');
  if (restriction) fail('GROUP_POST_FORBIDDEN', '只有指定組別的成員可以在這張白板貼便利貼。');
  const notes = p.stickyNotes || [],
    note = notes.find((n) => n.id === (kind === 'add' ? input.operationId : input.noteId)),
    value = fields(input, kind, note);
  // 簽章取自送來的原座標。自動避讓只影響保存位置，否則原請求重送時會被誤判成不同內容。
  const signature = JSON.stringify({
    kind,
    sub: identity.sub,
    ...value,
    baseRevision: input.baseRevision ?? null,
  });
  // 舊客戶端沒有尺寸欄位，保留舊格式比較，才能辨認升級前已成功但沒有收到回覆的新增。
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
      ...openSpot(notes, value),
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
  // 複製白板時要檢查新貼的識別碼及歸屬，不能讓新舊白板共用可變的便利貼物件。
  if (!source.whiteboardEnabled) return {};
  return {
    whiteboardEnabled: true,
    ...(source.stickyCollaboration === false ? { stickyCollaboration: false } : {}),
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
