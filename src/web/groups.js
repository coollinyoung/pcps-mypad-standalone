/**
 * 【繁體中文註解版】教師分組的資料規則
 * 合併 Classroom 名單與已加入成員，提供批次分組、組名及欄位限制設定；每位學生只有一組。
 * 管理操作先驗證教師，再核對版號及操作憑據；仍被欄位引用的組別不能刪除。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { requireTeacher, isTeacher, teacherEmail, fail, sectionsRevision } from './core.js';
import { studentKey } from './group-access.js';

/**
 * groupRevision：取得學生分組資料版本。
 */
export function groupRevision(board) {
  return board.studentGroups?.revision || 1;
}
/**
 * students：合併已加入與 Classroom 匯入的學生，供分組操作選擇。
 */
function students(board) {
  const rows = new Map(),
    members = board.members || [];
  // Imported students may be grouped before their first login. Email is matched
  // only against the Google-verified identity, never an email sent by a student.
  for (const person of [...(board.classroomRoster?.students || []), ...members]) {
    const email = teacherEmail(person),
      member = members.find((m) => studentKey(m) === studentKey(person));
    if (
      (email && email === board.ownerEmail) ||
      isTeacher(board, { ...person, sub: person.sub || 'roster' }) ||
      member?.status === 'removed'
    )
      continue;
    const key = studentKey(person);
    if (!key) continue;
    rows.set(key, {
      key,
      name: person.name || email,
      email,
      status: member?.status === 'active' ? 'joined' : 'pending',
    });
  }
  return [...rows.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key),
  );
}
/**
 * groupRoster — 只向該板教師提供合併名單；學生無法取得其他組員的 Email。
 */
export function groupRoster(board, identity) {
  requireTeacher(board, identity);
  const data = board.studentGroups || {},
    assignments = new Map((data.assignments || []).map((a) => [a.key, a.groupId]));
  return {
    revision: groupRevision(board),
    groups: (data.groups || []).map((g) => ({ id: g.id, name: g.name })),
    students: students(board).map((s) => ({ ...s, groupId: assignments.get(s.key) || null })),
    sections: board.sections.map((s) => ({
      id: s.id,
      name: s.name,
      groupId: s.postingGroupId || null,
    })),
  };
}
/**
 * manageGroups — 先驗證教師及基準版號，再執行分組與欄位設定。憑據讓斷線重送保持冪等，成功後遞增同步版號。
 */
export function manageGroups(board, identity, input) {
  requireTeacher(board, identity);
  if (
    !input ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '') ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 1 ||
    !['create', 'rename', 'delete', 'assign', 'restrict'].includes(input.action)
  )
    fail('INVALID_INPUT', '分組設定不正確，請重新載入。');
  const { action, groupId = null, sectionId = null } = input;
  if (groupId !== null && (typeof groupId !== 'string' || !/^[a-f0-9]{64}$/.test(groupId)))
    fail('INVALID_INPUT', '組別不正確。');
  if (
    (['create', 'rename'].includes(action) && typeof input.name !== 'string') ||
    (action === 'create' && groupId !== null)
  )
    fail('INVALID_INPUT', '組別設定不正確。');
  const name = ['create', 'rename'].includes(action) ? input.name.trim() : null;
  if (name !== null && (!name || name.length > 60 || /[\x00-\x1f\x7f]/.test(name)))
    fail('INVALID_INPUT', '請填寫 1～60 字的組別名稱。');
  const keys = action === 'assign' ? input.studentKeys : null;
  if (
    (keys &&
      (!Array.isArray(keys) ||
        keys.length > 500 ||
        !keys.length ||
        keys.some((k) => typeof k !== 'string' || k.length > 330) ||
        new Set(keys).size !== keys.length)) ||
    (action === 'assign' && !keys)
  )
    fail('INVALID_INPUT', '請勾選有效且不重複的學生。');
  const signature = JSON.stringify({
    sub: identity.sub,
    action,
    groupId,
    name,
    sectionId,
    keys,
    baseRevision: input.baseRevision,
  });
  const data = board.studentGroups || { revision: 1, groups: [], assignments: [], operations: [] },
    receipt = (data.operations || []).find((o) => o.id === input.operationId);
  if (receipt) {
    if (receipt.signature !== signature)
      fail('OPERATION_CONFLICT', '重送的分組設定不同，請重新操作。');
    return { changed: false };
  }
  if (groupRevision(board) !== input.baseRevision)
    fail('GROUP_CONFLICT', '分組已在其他視窗變更，請重新載入後操作。');
  const groups = data.groups.map((g) => ({ ...g })),
    assignments = data.assignments.map((a) => ({ ...a })),
    group = groups.find((g) => g.id === groupId);
  if (action !== 'create' && groupId !== null && !group)
    fail('GROUP_NOT_FOUND', '這個組別已不存在，請重新載入。');
  if (['rename', 'delete'].includes(action) && !group) fail('GROUP_NOT_FOUND', '請選擇組別。');
  if (name && groups.some((g) => g.name === name && g.id !== groupId))
    fail('GROUP_EXISTS', '已有相同組名，請使用其他名稱。');
  if (action === 'create') {
    if (groups.length >= 50) fail('GROUP_LIMIT', '每個看板最多 50 組。');
    if (groups.some((g) => g.id === input.operationId))
      fail('OPERATION_CONFLICT', '組別識別碼已使用。');
    groups.push({ id: input.operationId, name });
  } else if (action === 'rename') group.name = name;
  else if (action === 'delete') {
    // Never silently turn a restricted column into one open to the whole class.
    if (
      [...board.sections, ...(board.deletedSections || [])].some(
        (s) => s.postingGroupId === groupId,
      )
    )
      fail(
        'GROUP_IN_USE',
        '此組仍被欄位使用；請先改為其他組或全班可投稿。已刪欄位須先還原再調整。',
      );
    groups.splice(groups.indexOf(group), 1);
  } else if (action === 'assign') {
    const known = new Set(students(board).map((s) => s.key));
    if (keys.some((k) => !known.has(k)))
      fail('INVALID_STUDENT', '名單已變更，請重新載入學生名單。');
    for (const key of keys) {
      const at = assignments.findIndex((a) => a.key === key);
      if (at >= 0) assignments.splice(at, 1);
      if (groupId) assignments.push({ key, groupId });
    }
  } else {
    const section = board.sections.find((s) => s.id === sectionId);
    if (!section) fail('SECTION_NOT_FOUND', '欄位已不存在，請重新載入。');
    section.postingGroupId = groupId;
    board.sectionsRevision = sectionsRevision(board) + 1;
  }
  board.studentGroups = {
    revision: groupRevision(board) + 1,
    groups,
    assignments:
      action === 'delete' ? assignments.filter((a) => a.groupId !== groupId) : assignments,
    operations: [...(data.operations || []), { id: input.operationId, signature }].slice(-100),
  };
  board.version++;
  return { changed: true };
}
