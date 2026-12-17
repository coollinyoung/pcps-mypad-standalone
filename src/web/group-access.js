/**
 * 【繁體中文註解版】學生分組與欄位投稿資格
 * 可信身分以正規化 Email 或 sub 對應分組。未指定組別的欄位開放全班；受限欄位只允許指定組員，教師另由呼叫者判定。
 * 公開 canPost 僅輔助介面；服務端每次寫入仍重查資格。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { clientWindow } from './activity-time.js';
// Shared permission primitives. Assignments are private; clients receive only
// the current viewer's permission for each column, never the class roster.
/**
 * studentKey：產生分組使用的學生對應鍵。
 */
export function studentKey(identity) {
  // 新北回傳的工作信箱不是 Google 已驗證 Email，不能借用 Classroom 的分組資格。
  const email = identity?.emailVerified !== false && typeof identity?.email === 'string' ? identity.email.trim().toLowerCase() : '';
  return email ? 'email:' + email : identity?.sub ? 'sub:' + identity.sub : '';
}
/**
 * assignedGroup：查出學生目前被指定的組別。
 */
export function assignedGroup(board, identity) {
  // 沿用加入時的成員鍵；事後綁定 Google 或變更顯示信箱不應讓原組別消失。
  const member = (board.members || []).find(m => m.sub === identity?.sub);
  const key = studentKey(member || identity);
  return key
    ? (board.studentGroups?.assignments || []).find((a) => a.key === key)?.groupId || null
    : null;
}

// 教師已儲存的「全班可投稿」是明確的 null。只有未設定過的欄位才依同名組別補上限制。
function groupLabel(name) {
  const text = String(name || '').normalize('NFKC').trim();
  const numbered = text.match(/^第?\s*([0-9]+|[一二三四五六七八九十]+)\s*組$/);
  if (!numbered) return text;
  const n = numbered[1], digits = '〇一二三四五六七八九';
  const tens = n.match(/^([一二三四五]?)十([一二三四五六七八九]?)$/);
  const value = /^\d+$/.test(n) ? Number(n) : tens
    ? (digits.indexOf(tens[1]) || 1) * 10 + digits.indexOf(tens[2])
    : n.length === 1 ? digits.indexOf(n) : 0;
  return value ? '第' + value + '組' : text;
}
export function matchingGroup(groups, name) {
  const exact = groups.find(g => g.name === name);
  if (exact) return exact;
  const label = groupLabel(name);
  const matches = groups.filter(g => groupLabel(g.name) === label);
  return matches.length === 1 ? matches[0] : null;
}
export function postingGroup(board, section) {
  // 既有看板可能透過欄名對應組別。調整比對順序前須測試明確指定、全班共用及舊欄名三種情況。
  if (section.postingGroupId !== undefined) return section.postingGroupId;
  return matchingGroup(board.studentGroups?.groups || [], section.name)?.id || null;
}
export function studentGroupName(board, person) {
  const id = assignedGroup(board, person);
  return (board.studentGroups?.groups || []).find(g => g.id === id)?.name || '';
}
export function sectionGroupAllowed(board, identity, sectionId, teacher = false) {
  // 找不到目標欄位時直接拒絕。限制欄位還要確認組別仍存在，避免已刪除的舊識別碼繼續生效。
  const section = board.sections.find((s) => s.id === sectionId);
  if (!section) return false;
  const groupId = postingGroup(board, section);
  if (teacher || !groupId) return true;
  return (
    (board.studentGroups?.groups || []).some((g) => g.id === groupId) &&
    assignedGroup(board, identity) === groupId
  );
}
// 新版限制欄位一定要收到本人可投稿的肯定回覆。舊版全班欄位仍相容。
export function groupAllowsPosting(board, section) {
  return !!section && (board.role === 'teacher' ||
    (section.postingGroupId ? section.canPost === true : section.canPost !== false));
}
/**
 * mayPostToSection：綜合教師特例與學生分組規則，判斷目標欄位投稿資格。
 */
export function mayPostToSection(board, id) {
  return (
    !!board?.sections?.some((s) => s.id === id && groupAllowsPosting(board, s)) &&
    (board.role === 'teacher' || (!board.locked && clientWindow(board, 'posting', id).open))
  );
}
