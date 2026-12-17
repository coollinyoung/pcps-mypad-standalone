/**
 * 【繁體中文註解版】教師抽籤的名單與不重複抽取規則
 * 將名單、已抽結果、輪次與操作憑據放入看板。抽籤亂數由呼叫端傳入，方便在測試中重現。
 * 圓盤與方塊只是同一抽籤結果的動畫；不能讓前端動畫停在哪裡決定已保存的結果。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；課程成員只作教師可載入的名單，不自動覆寫抽籤紀錄。
 */
import { studentGroupName } from './group-access.js';
import { requireActivityTime } from './activity-time.js';
import { fail, isTeacher, checkBoard, requireInteraction } from './core.js';

/**
 * owner：核對抽籤管理權，學生不能操作抽籤設定。
 */
function owner(board, identity) {
  checkBoard(board);
  if (!isTeacher(board, identity)) fail('FORBIDDEN', '只有老師可以使用抽籤工具。');
}
/**
 * current：讀取目前抽籤狀態，缺少設定時使用預設值。
 */
function current(board) {
  return (
    board.lottery || {
      revision: 0,
      round: 0,
      entries: [],
      withoutReplacement: true,
      excluded: [],
      drawCount: 0,
      history: [],
    }
  );
}
/**
 * operation：驗證操作識別碼與版本等重試條件。
 */
function operation(input) {
  if (
    !input ||
    typeof input.operationId !== 'string' ||
    !/^[A-Za-z0-9_-]{16,100}$/.test(input.operationId) ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 0
  )
    fail('INVALID_INPUT', '抽籤操作資料不正確，請重新載入。');
}
/**
 * fresh：建立新的抽籤狀態資料。
 */
function fresh(state, input) {
  if (state.revision !== input.baseRevision)
    fail('LOTTERY_CONFLICT', '抽籤名單或結果已在其他視窗變更，請載入最新資料後再操作。');
}
/**
 * normalizeLotteryNames：整理抽籤名單，排除空白並檢查人數與字數限制。
 */
export function normalizeLotteryNames(names) {
  if (!Array.isArray(names) || names.length < 1 || names.length > 250)
    fail('INVALID_ROSTER', '請輸入 1～250 位參加者，每行一位。');
  const clean = names.map((name) => {
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 40 ||
      /[\x00-\x1f\x7f]/.test(name)
    )
      fail('INVALID_ROSTER', '每位參加者須為 1～40 字，且不可包含換行或控制字元。');
    return name.trim();
  });
  if (new Set(clean).size !== clean.length)
    fail('DUPLICATE_NAME', '名單有重複項目；同名學生請加上座號，以免重複計算機會。');
  return clean;
}
/**
 * lotteryCandidates：取得目前輪次仍可被抽中的候選名單。
 */
export function lotteryCandidates(state) {
  return state.entries.filter((e) => !state.withoutReplacement || !state.excluded.includes(e.id));
}
/**
 * joinedNames：依本看板的有效加入資格取得學生姓名，不以貼文作者或登入快取推算。
 * 排除授課／協同教師、已移除成員及重複身分；Classroom 尚未加入的名單不算課程成員。
 * 同名者附名單識別尾碼，仍各有一次機會；不回傳 Email 或身分識別碼給投影畫面。
 */
function joinedNames(board, groups) {
  const people = new Set(), labels = new Set(), names = [];
  for (const member of board.members || []) {
    if (member.status !== 'active' || !member.sub || people.has(member.sub) || isTeacher(board, member)) continue;
    people.add(member.sub);
    const raw = typeof member.name === 'string' ? member.name : '';
    const name = raw.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim() || '未命名學生';
    let label = name.slice(0, 40), number = 2;
    while (labels.has(label)) {
      const suffix = '（名單 ' + number++ + '）';
      label = name.slice(0, 40 - suffix.length) + suffix;
    }
    labels.add(label);
    names.push(label);
    groups.push(studentGroupName(board, member));
  }
  return names;
}
/**
 * getLotteryState：回傳教師可見的抽籤名單、設定與歷史。
 */
export function getLotteryState(board, identity) {
  owner(board, identity);
  const s = current(board), joinedGroups = [];
  return {
    revision: s.revision,
    round: s.round,
    entries: s.entries.map((e) => ({ ...e })),
    joinedNames: joinedNames(board, joinedGroups),
    joinedGroups,
    withoutReplacement: s.withoutReplacement,
    excluded: [...s.excluded],
    drawCount: s.drawCount,
    history: s.history.map(({ operationId, baseRevision, ...h }) => ({ ...h })),
    lastResult: s.history.find((h) => h.round === s.round)
      ? {
          ...s.history.find((h) => h.round === s.round),
          operationId: undefined,
          baseRevision: undefined,
        }
      : null,
  };
}
/**
 * finish：完成抽籤資料變更並更新版本及重送憑據。
 */
function finish(board, state, input, kind, payload) {
  state.revision++;
  state.lastOperation = { id: input.operationId, baseRevision: input.baseRevision, kind, payload };
  board.lottery = state; /* Teacher-only data does not trigger student board rerenders. */
}
/**
 * retry：辨識同一操作的重送，或在允許的傳輸錯誤下重試。
 */
function retry(state, input, kind, payload) {
  if (state.lastOperation?.id !== input.operationId) return false;
  const prev = state.lastOperation;
  if (prev.kind !== kind || prev.baseRevision !== input.baseRevision || prev.payload !== payload)
    fail('OPERATION_CONFLICT', '重送的抽籤設定不一致，請載入最新資料。');
  return true;
}
/**
 * saveLotterySettings：保存抽籤名單與模式，確認操作版本以避免覆蓋。
 */
export function saveLotterySettings(board, identity, input) {
  owner(board, identity);
  operation(input);
  const names = normalizeLotteryNames(input.names);
  if (typeof input.withoutReplacement !== 'boolean')
    fail('INVALID_INPUT', '請選擇是否排除已抽中的人。');
  const s = current(board),
    payload = JSON.stringify([names, input.withoutReplacement]);
  if (retry(s, input, 'save', payload)) return { changed: false };
  requireInteraction(board, 'lottery');
  fresh(s, input);
  s.round++;
  s.entries = names.map((label, i) => ({ id: 'r' + s.round + '-' + i, label }));
  s.withoutReplacement = input.withoutReplacement;
  s.excluded = [];
  s.drawCount = 0;
  finish(board, s, input, 'save', payload);
  return { changed: true };
}
/**
 * resetLotteryRound：開始新的抽籤輪次，重設本輪候選狀態。
 */
export function resetLotteryRound(board, identity, input) {
  owner(board, identity);
  operation(input);
  const s = current(board);
  if (retry(s, input, 'reset', '')) return { changed: false };
  requireInteraction(board, 'lottery');
  fresh(s, input);
  if (!s.entries.length) fail('EMPTY_ROSTER', '請先保存抽籤名單。');
  s.round++;
  s.excluded = [];
  s.drawCount = 0;
  finish(board, s, input, 'reset', '');
  return { changed: true };
}
/**
 * drawLottery：從可抽候選中決定結果並保存，動畫只呈現這個結果。
 */
export function drawLottery(board, identity, input, now, random = Math.random) {
  // 從目前輪次仍有資格的人選抽取。處理斷線重送要早於再次取亂數，否則會多消耗一位候選人。
  owner(board, identity);
  operation(input);
  if (!['wheel', 'ring'].includes(input.style)) fail('INVALID_INPUT', '抽籤樣式不正確。');
  const s = current(board),
    old = s.history.find((h) => h.operationId === input.operationId);
  if (old) {
    if (old.baseRevision !== input.baseRevision || old.style !== input.style)
      fail('OPERATION_CONFLICT', '重送的抽籤操作不一致。');
    return { changed: false, result: old };
  }
  requireInteraction(board, 'lottery');
  requireActivityTime(board, 'lottery', '', now);
  fresh(s, input);
  const candidates = lotteryCandidates(s);
  if (!candidates.length)
    fail(
      'DRAW_EMPTY',
      s.entries.length ? '這一輪已經全部抽完，請開始新一輪。' : '請先保存抽籤名單。',
    );
  const value = random();
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value >= 1)
    fail('DRAW_FAILED', '暫時無法抽籤，請重試。');
  const selected = candidates[Math.floor(value * candidates.length)];
  s.drawCount++;
  const result = {
    operationId: input.operationId,
    baseRevision: input.baseRevision,
    entryId: selected.id,
    label: selected.label,
    round: s.round,
    number: s.drawCount,
    createdAt: now,
    style: input.style,
  };
  if (s.withoutReplacement) s.excluded.push(selected.id);
  s.history.unshift(result);
  s.history = s.history.slice(0, 100);
  finish(board, s, input, 'draw', input.style);
  return { changed: true, result };
}
