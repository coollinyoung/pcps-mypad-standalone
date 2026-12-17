/**
 * 【繁體中文註解版】文字雲活動與答案的資料規則
 * 老師建立、改題、開關與清空活動；已加入的成員提交自己的詞彙。每次提交以同一身分的一份答案為單位。
 * 改題不清空答案；清空會增加 answerEpoch，拒絕舊視窗送來的已過時答案。公開結果只回傳詞頻與自己的答案。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { activityWindow, requireActivityTime } from './activity-time.js';
import {
  checkBoard,
  requireMember,
  isTeacher,
  fail,
  requireStudentPreview,
  requireInteraction,
  boardSettings,
} from './core.js';

export const WORD_CLOUD_LIMITS = { words: 3, characters: 20, activities: 50 };
const validId = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
/**
 * member：確認填答者已加入看板。
 */
function member(b, identity) {
  checkBoard(b);
  requireMember(b, identity);
}
/**
 * teacher：確認文字雲管理者具有看板教師權限。
 */
function teacher(b, identity) {
  member(b, identity);
  if (!isTeacher(b, identity)) fail('FORBIDDEN', '只有老師可以管理文字雲活動。');
}
/**
 * operation：驗證操作識別碼與版本等重試條件。
 */
function operation(input) {
  if (!input || !validId(input.operationId))
    fail('INVALID_INPUT', '操作代碼無效，請重新開啟活動。');
}
/**
 * activity：尋找指定文字雲活動，未知識別碼回報錯誤。
 */
function activity(b, id) {
  const a = (b.wordClouds || []).find((a) => a.id === id);
  if (!a) fail('NOT_FOUND', '找不到這個文字雲活動。');
  return a;
}
/**
 * normalizeCloudWords — 把 1～3 個詞彙做 Unicode NFKC 正規化、去除多餘空白並以不分大小寫方式去重。逐碼點檢查每詞最多 20 字，拒絕不可見控制字元。
 */
export function normalizeCloudWords(words) {
  // 正規化全形、半形和連續空白後才去重。同一人輸入大小寫不同的同一個詞，統計時只計一次。
  if (!Array.isArray(words) || !words.length || words.length > 3)
    fail('INVALID_INPUT', '請填寫 1～3 個詞彙。');
  const found = new Set(),
    result = [];
  for (const item of words) {
    if (typeof item !== 'string') fail('INVALID_INPUT', '詞彙格式不正確。');
    const word = item.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (
      !word ||
      [...word].length > 20 ||
      /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(word)
    )
      fail('INVALID_INPUT', '每個詞彙需為 1～20 個字。');
    const key = word.toLowerCase();
    if (!found.has(key)) {
      found.add(key);
      result.push(word);
    }
  }
  return result;
}
/**
 * replay：檢查操作憑據，重試不得改成另一份內容。
 */
function replay(operations, input, signature) {
  const old = (operations || []).find((o) => o.id === input.operationId);
  if (!old) return false;
  if (old.signature !== signature) fail('OPERATION_CONFLICT', '重試內容不同，請重新載入活動。');
  return true;
}
/**
 * receipt：保存操作憑據，避免網路重送產生重複變更。
 */
function receipt(target, input, signature) {
  target.operations = [...(target.operations || []), { id: input.operationId, signature }].slice(
    -8,
  );
}
const answerEpoch = (a) => a.answerEpoch || 1;
/**
 * question：驗證文字雲題目內容與字數上限。
 */
function question(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || [...title].length > 120 || /[\u0000-\u001f\u007f]/u.test(title))
    fail('INVALID_INPUT', '請填寫 1～120 字的活動題目，不可包含換行。');
  return title;
}
/**
 * createWordCloud：教師建立新的文字雲題目與活動。
 */
export function createWordCloud(b, identity, input, now) {
  teacher(b, identity);
  operation(input);
  const title = question(input.title);
  const old = (b.wordClouds || []).find((a) => a.id === input.operationId);
  if (old) {
    if ((old.createdTitle || old.title) !== title)
      fail('OPERATION_CONFLICT', '這次建立的題目與上次不同。');
    return { activity: old, changed: false };
  }
  requireInteraction(b, 'wordCloud');
  if ((b.wordClouds || []).length >= 50)
    fail('PROTOTYPE_LIMIT', '目前每個看板最多建立 50 個文字雲活動。');
  const a = {
    id: input.operationId,
    title,
    open: true,
    revision: 1,
    settingsRevision: 1,
    createdAt: now,
    answers: [],
    operations: [],
  };
  (b.wordClouds || (b.wordClouds = [])).push(a);
  b.version++;
  return { activity: a, changed: true };
}
/**
 * updateWordCloudTitle — 只更動活動題目與設定／同步版號，不改動 answers。基準版本是 settingsRevision，避免學生持續填答時阻擋老師改題。
 */
export function updateWordCloudTitle(b, identity, input) {
  teacher(b, identity);
  operation(input);
  const a = activity(b, input.activityId),
    title = question(input.title);
  if (!Number.isInteger(input.baseRevision) || input.baseRevision < 1)
    fail('INVALID_INPUT', '題目版本不正確。');
  const signature = JSON.stringify(['title', input.baseRevision, title]);
  if (replay(a.operations, input, signature)) return { activity: a, changed: false };
  requireInteraction(b, 'wordCloud');
  if (input.baseRevision !== a.settingsRevision)
    fail('CLOUD_CONFLICT', '題目或活動狀態已被修改，請載入最新內容後再修改。');
  if (!a.createdTitle) a.createdTitle = a.title;
  receipt(a, input, signature);
  a.title = title;
  a.settingsRevision++;
  a.revision++;
  b.version++;
  return { activity: a, changed: true };
}
/**
 * clearWordCloudResults — 要求明確 confirm 且全活動 revision 與確認畫面一致，才清空 answers。增加 answerEpoch，防止清空前的延遲重送把舊答案寫回。
 */
export function clearWordCloudResults(b, identity, input) {
  teacher(b, identity);
  operation(input);
  const a = activity(b, input.activityId);
  if (input.confirm !== true || !Number.isInteger(input.baseRevision) || input.baseRevision < 1)
    fail('INVALID_INPUT', '請先確認要清空這個活動的全班結果。');
  const signature = JSON.stringify(['clear', input.baseRevision]);
  if (replay(a.operations, input, signature)) return { activity: a, changed: false };
  // Include answer changes in the confirmation snapshot, so late responses cannot be erased unnoticed.
  requireInteraction(b, 'wordCloud');
  if (input.baseRevision !== a.revision)
    fail('CLOUD_CONFLICT', '確認期間活動或答案已更新，請重新查看結果後再確認清空。');
  // 只有通過老師權限與確認版本後才走到清空；下一個 answerEpoch 將舊畫面的重送隔開。
  receipt(a, input, signature);
  a.answers = [];
  a.answerEpoch = answerEpoch(a) + 1;
  a.revision++;
  b.version++;
  return { activity: a, changed: true };
}
/**
 * setWordCloudOpen：教師切換文字雲是否接受填答，保留既有答案。
 */
export function setWordCloudOpen(b, identity, input) {
  teacher(b, identity);
  operation(input);
  const a = activity(b, input.activityId);
  if (typeof input.open !== 'boolean' || !Number.isInteger(input.baseRevision))
    fail('INVALID_INPUT', '活動設定格式不正確。');
  const signature = JSON.stringify([input.open, input.baseRevision]);
  if (replay(a.operations, input, signature)) return { activity: a, changed: false };
  requireInteraction(b, 'wordCloud');
  if (input.baseRevision !== a.settingsRevision)
    fail('CLOUD_CONFLICT', '活動狀態已被其他視窗修改，請重新載入。');
  receipt(a, input, signature);
  a.open = input.open;
  a.settingsRevision++;
  a.revision++;
  b.version++;
  return { activity: a, changed: true };
}
/**
 * submitWordCloud — 每位成員維護自己的一份回答。先檢查清空世代，再檢查個人答案 revision；其他同學新增答案不會讓自己的保存衝突。
 */
export function submitWordCloud(b, identity, input, now) {
  // 回答版本屬於個別填答者。其他同學送出時活動版本也會增加，若用它判斷個人回答衝突，會讓全班互相阻擋。
  member(b, identity);
  operation(input);
  const a = activity(b, input.activityId),
    words = normalizeCloudWords(input.words);
  // Legacy clients can submit only before the first clear. Stale retries must never resurrect erased answers.
  if ((input.answerEpoch ?? 1) !== answerEpoch(a))
    fail('CLOUD_RESET', '老師已清空這個活動的結果，請重新載入後再填答。');
  if (!Number.isInteger(input.baseRevision) || input.baseRevision < 0)
    fail('INVALID_INPUT', '回答版本不正確。');
  const answer = a.answers.find((r) => r.sub === identity.sub),
    signature = JSON.stringify([input.baseRevision, words]);
  if (replay(answer?.operations, input, signature)) return { activity: a, changed: false };
  requireInteraction(b, 'wordCloud');
  if (!a.open) fail('CLOUD_CLOSED', '老師已結束填答，答案仍保留在文字雲中。');
  requireActivityTime(b, 'wordCloud', a.id, now);
  if (input.baseRevision !== (answer?.revision || 0))
    fail('CLOUD_CONFLICT', '你的回答已在其他視窗更新，請重新載入自己的答案後再修改。');
  if (!answer && a.answers.length >= 251)
    fail('PROTOTYPE_LIMIT', '此活動已達 250 位學生及 1 位老師的填答上限。');
  const next = answer || { sub: identity.sub, revision: 0, createdAt: now, operations: [] };
  next.words = words;
  next.revision++;
  next.updatedAt = now;
  receipt(next, input, signature);
  if (!answer) a.answers.push(next);
  a.revision++;
  b.version++;
  return { activity: a, changed: true };
}
/**
 * publicWordCloud — 依詞彙累計參與者數，同一份回答中的相同詞只算一次。回傳整體詞頻與自己的答案，省略其他人的逐筆身分資料。
 */
export function publicWordCloud(b, identity, id) {
  member(b, identity);
  const a = activity(b, id),
    counts = new Map();
  for (const answer of a.answers) {
    const seen = new Set();
    for (const text of answer.words) {
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const term = counts.get(key) || { text, count: 0 };
      term.count++;
      counts.set(key, term);
    }
  }
  const terms = [...counts.values()].sort(
      (a, b) => b.count - a.count || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0),
    ),
    mine = a.answers.find((r) => r.sub === identity.sub);
  const timeWindow = activityWindow(b, 'wordCloud', a.id);
  return {
    serverNow: new Date().toISOString(),
    timeWindow,
    id: a.id,
    title: a.title,
    open: a.open && boardSettings(b).wordCloud && timeWindow.open,
    activityOpen: a.open,
    enabled: boardSettings(b).wordCloud,
    revision: a.revision,
    settingsRevision: a.settingsRevision,
    answerEpoch: answerEpoch(a),
    participants: a.answers.length,
    terms,
    myWords: mine?.words || [],
    myRevision: mine?.revision || 0,
  };
}
/**
 * publicStudentWordCloud：建立學生可見的題目、詞頻與自己的答案，隱藏全班個別作答明細。
 */
export function publicStudentWordCloud(b, identity, id) {
  requireStudentPreview(b, identity);
  return { ...publicWordCloud(b, identity, id), myWords: [], myRevision: 0 };
}
