/**
 * 【繁體中文註解版】教師活動時間管理規則
 * 列出可設定的全班功能、欄位與個別活動，驗證起訖順序、教師資格及獨立版號。
 * 以操作憑據處理斷線重送；學生資料投影不暴露未發布作品或私有互評任務。截止不會刪除作品，也不需要定時寫入 Drive。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { requireTeacher, requireMember, isTeacher, boardSettings, fail } from './core.js';
import { TIMED_FEATURES, activityWindow } from './activity-time.js';

/**
 * scheduleTargets：列出可設定時間的看板與活動，供設定畫面選擇。
 */
export function scheduleTargets(board) {
  const result = Object.entries(TIMED_FEATURES).map(([key, label]) => ({
    key,
    label,
    group: '全班活動',
    enabled: boardSettings(board)[key],
  }));
  for (const s of board.sections)
    result.push({
      key: 'section:' + s.id,
      label: s.name,
      group: '各欄位投稿',
      enabled: !board.locked,
    });
  for (const p of board.posts.filter((p) => !p.deletedAt))
    for (const kind of ['polls', 'whiteboard'])
      if (kind === 'polls' ? p.poll : p.whiteboardEnabled)
        result.push({
          key: kind + ':' + p.id,
          label: p.title + (p.status === 'published' ? '' : '（尚未發布）'),
          group: kind === 'polls' ? '個別投票' : '個別便利貼白板',
          enabled: boardSettings(board)[kind] && p.status === 'published',
        });
  for (const a of board.wordClouds || [])
    result.push({
      key: 'wordCloud:' + a.id,
      label: a.title,
      group: '個別文字雲',
      enabled: boardSettings(board).wordCloud && a.open,
    });
  for (const a of board.peerReviews || [])
    result.push({
      key: 'peerReview:' + a.id,
      label: a.title,
      group: '個別同儕互評',
      enabled: boardSettings(board).peerReview && a.open,
    });
  return result;
}
// Students see only public activity time ranges, never private review IDs,
// draft post titles, operation receipts, or teacher-only lottery settings.
/**
 * publicSchedules — 只投影此身分可見的時間設定，去除內部操作憑據與不可讀活動識別。
 */
export function publicSchedules(board, teacher = false) {
  // 輸出給學生前要保留對應活動的開放狀態，同時留意目標是否屬於目前可見內容。
  const allowed = new Set(Object.keys(TIMED_FEATURES).filter((k) => teacher || k !== 'lottery'));
  for (const s of board.sections) allowed.add('section:' + s.id);
  for (const p of board.posts.filter(
    (p) => !p.deletedAt && (teacher || p.status === 'published'),
  )) {
    if (p.poll) allowed.add('polls:' + p.id);
    if (p.whiteboardEnabled) allowed.add('whiteboard:' + p.id);
  }
  for (const a of board.wordClouds || []) allowed.add('wordCloud:' + a.id);
  if (teacher) for (const a of board.peerReviews || []) allowed.add('peerReview:' + a.id);
  return Object.fromEntries(
    Object.entries(board.activitySchedules || {})
      .filter(([key]) => allowed.has(key))
      .map(([key, s]) => [
        key,
        {
          startAt: s.startAt,
          endAt: s.endAt,
          revision: s.revision,
          ...(s.afterDeadline ? { afterDeadline: { ...s.afterDeadline } } : {}),
        },
      ]),
  );
}
/**
 * activityScheduleState：組合教師可讀的活動時間設定與目前版本。
 */
export function activityScheduleState(board, identity) {
  requireTeacher(board, identity);
  return {
    targets: scheduleTargets(board),
    schedules: publicSchedules(board, true),
    boardVersion: board.version,
    serverNow: new Date().toISOString(),
  };
}
/**
 * instant：把日期輸入轉成可比較的時間，拒絕格式或範圍不合法的值。
 */
function instant(value) {
  if (value === null) return null;
  if (
    typeof value !== 'string' ||
    !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    fail('INVALID_INPUT', '活動時間須為有效的日期與時間（2000～2099 年）。');
  return value;
}
/**
 * setActivitySchedule — 先驗證教師及資料，再檢查重送憑據與版號；通過後保存起訖及截止後選項，增加全板同步版本。
 */
export function setActivitySchedule(board, identity, input) {
  requireTeacher(board, identity);
  if (
    !input ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '') ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 0 ||
    typeof input.key !== 'string' ||
    !scheduleTargets(board).some((t) => t.key === input.key)
  )
    fail('INVALID_INPUT', '請選擇現有的活動並重新載入時間設定。');
  const startAt = instant(input.startAt),
    endAt = instant(input.endAt),
    posting = input.key === 'posting' || input.key.startsWith('section:');
  if (startAt && endAt && startAt >= endAt) fail('INVALID_INPUT', '截止時間必須晚於開始時間。');
  const afterDeadline = posting ? input.afterDeadline : undefined;
  if (
    posting &&
    (!afterDeadline ||
      typeof afterDeadline.comments !== 'boolean' ||
      typeof afterDeadline.likes !== 'boolean')
  )
    fail('INVALID_INPUT', '請選擇截止後是否繼續開放留言與表情。');
  const value = {
    startAt,
    endAt,
    ...(posting
      ? { afterDeadline: { comments: afterDeadline.comments, likes: afterDeadline.likes } }
      : {}),
  };
  const signature = JSON.stringify({
      actor: identity.sub,
      key: input.key,
      baseRevision: input.baseRevision,
      ...value,
    }),
    receipt = (board.scheduleOperations || []).find((r) => r.id === input.operationId);
  if (receipt) {
    if (receipt.signature !== signature)
      fail('OPERATION_CONFLICT', '重送的活動時間不同，請重新設定。');
    return { changed: false };
  }
  const previous = board.activitySchedules?.[input.key];
  if ((previous?.revision || 0) !== input.baseRevision)
    fail('SCHEDULE_CONFLICT', '時間已由其他老師或視窗修改。草稿仍保留，請先重新載入再設定。');
  board.activitySchedules = {
    ...board.activitySchedules,
    [input.key]: { ...value, revision: input.baseRevision + 1 },
  };
  board.scheduleOperations = [
    ...(board.scheduleOperations || []),
    { id: input.operationId, signature },
  ].slice(-100);
  // Cloud readers use a lightweight revision cache. Invalidate exactly the
  // affected activities when settings change; crossing time needs no Drive write.
  if (input.key === 'wordCloud' || input.key.startsWith('wordCloud:'))
    for (const a of board.wordClouds || [])
      if (input.key === 'wordCloud' || input.key === 'wordCloud:' + a.id) a.revision++;
  board.version++;
  return { changed: true };
}
