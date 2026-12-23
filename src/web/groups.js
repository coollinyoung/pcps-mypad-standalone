/**
 * 【繁體中文註解版】教師分組的資料規則
 * 合併 Classroom 名單與已加入成員，提供批次分組、組名及欄位限制設定；每位學生只有一組。
 * 管理操作先驗證教師，再核對版號及操作憑據；仍被欄位引用的組別不能刪除。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { requireTeacher, isTeacher, teacherEmail, fail, sectionsRevision } from './core.js';
import { studentKey, postingGroup, matchingGroup } from './group-access.js';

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
  // 同一人可能同時出現在匯入名單與實際成員中。名單顯示、可分組人數及移除資格都要依合併後的身分判斷。
  const rows = new Map(),
    members = board.members || [];
  // 以首次加入這個看板的時間為準。同時加入或舊資料沒有時間時沿用成員寫入順序。
  const loginOrder = new Map(members.map((m, index) => {
    const time = typeof m.joinedAt === 'number' ? m.joinedAt : Date.parse(m.joinedAt);
    return { key: studentKey(m), index, time: Number.isFinite(time) ? time : 0 };
  }).sort((a, b) => a.time - b.time || a.index - b.index).map((row, i) => [row.key, i]));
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
      name: person.name || email || '未命名學生',
      email,
      status: member?.status === 'active' ? 'joined' : 'pending',
    });
  }
  return [...rows.values()].sort(
    (a, b) => (loginOrder.get(a.key) ?? Infinity) - (loginOrder.get(b.key) ?? Infinity)
      || a.name.localeCompare(b.name) || a.key.localeCompare(b.key),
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
    sectionsRevision: sectionsRevision(board),
    removedStudents: board.members.filter(m => m.status === 'removed' && !isTeacher(board, m))
      .map(m => ({ key: studentKey(m), name: m.name || teacherEmail(m) || '未命名學生', email: teacherEmail(m), status: 'removed' })),
    students: students(board).map((s) => {
      const groupId = assignments.get(s.key) || null;
      return { ...s, groupId, groupName: data.groups?.find(g => g.id === groupId)?.name || '' };
    }),
    sections: board.sections.map((s) => ({
      id: s.id,
      name: s.name,
      groupId: postingGroup(board, s),
    })),
  };
}
// 自動分組只取本板已加入的學生。服務端在同一筆操作中驗證名單、分組及補建欄位。
function autoGroup(board, input, groups, assignments, sections) {
  // 順序模式切成連續區段，亂數模式先洗牌再切。例：10 人分 3 組依序取 4、3、3 人。
  // 重新分配只替換本次參加者的紀錄，保留其他名單項目。
  const { count, method, createSections, joinedCount } = input;
  // 試教只同步組別與限制，不接受或改派任何正式成員。
  const layoutOnly = input.action === 'practiceSections';
  if (layoutOnly && (!createSections || count > 12 || joinedCount !== 0))
    fail('INVALID_INPUT', '試教只能為 1 至 12 組補齊欄位。');
  const joined = layoutOnly ? [] : students(board).filter(s => s.status === 'joined');
  if (joinedCount !== joined.length)
    fail('INVALID_STUDENT', '已加入的人數有變動，請重新載入名單再分組。');
  if (!Number.isInteger(count) || count < 1 || count > 50 || (!layoutOnly && count > joined.length) ||
      !['sequential', 'random'].includes(method) || typeof createSections !== 'boolean')
    fail('INVALID_INPUT', '請選擇分組方式，組數須為 1 至已加入人數之間的整數，最多 50 組。');
  if (createSections && input.sectionsRevision !== sectionsRevision(board))
    fail('GROUP_CONFLICT', '欄位已更新，請重新載入名單再分組。');

  // 保留既有組名及識別碼，重新分配時不改動既有作品或已設定的投稿限制。
  const used = new Set([...groups, ...sections, ...(board.deletedSections || [])].map(item => item.id));
  function nextId(section, i) {
    const prefix = (parseInt(input.operationId.slice(0, 4), 16) ^ (i + 1)).toString(16).padStart(4, '0');
    const id = (section ? 'section-' : '') + prefix + input.operationId.slice(4);
    if (used.has(id)) fail('OPERATION_CONFLICT', '識別碼重複，請重新操作。');
    used.add(id);
    return id;
  }
  let number = 1;
  while (groups.length < count) {
    while (matchingGroup(groups, '第' + number + '組')) number++;
    groups.push({ id: nextId(false, groups.length), name: '第' + number++ + '組' });
  }
  if (createSections) {
    for (const [i, group] of groups.slice(0, count).entries()) {
      if (sections.some(s => s.hidden !== true && postingGroup({ studentGroups: { groups } }, s) === group.id))
        continue;
      if (sections.length >= 50)
        fail('SECTION_LIMIT', '欄位最多 50 個。請取消「補齊各組專屬欄位」後再分組。');
      let name = group.name, suffix = 1;
      while (sections.some(s => s.name === name)) name = group.name + '（小組 ' + suffix++ + '）';
      sections.push({ id: nextId(true, i), name, postingGroupId: group.id });
    }
  }
  if (layoutOnly) return assignments;
  if (method === 'random') {
    for (let i = joined.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [joined[i], joined[j]] = [joined[j], joined[i]];
    }
  }
  const activeKeys = new Set(joined.map(s => s.key));
  const next = assignments.filter(a => !activeKeys.has(a.key));
  const size = Math.floor(joined.length / count), extra = joined.length % count;
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const end = offset + size + (i < extra ? 1 : 0);
    while (offset < end) next.push({ key: joined[offset++].key, groupId: groups[i].id });
  }
  return next;
}

// 只變更目前看板的入班資格。保留成員識別，避免以原班級代碼繞過移除。
function changeEnrollment(board, input) {
  // 先比對教師確認時的學生狀態。另一位教師已先處理時，要求重載，避免對不同狀態重複操作。
  const restore = input.action === 'restoreStudent', key = input.studentKey;
  if (typeof key !== 'string' || !key || key.length > 330)
    fail('INVALID_STUDENT', '請選擇一位學生。');
  const matches = board.members.filter(m => studentKey(m) === key);
  const person = matches[0];
  if (matches.length > 1 || (person && isTeacher(board, person)))
    fail('INVALID_STUDENT', '請重新確認學生身分。');
  if (restore) {
    if (person?.status !== 'removed' || input.studentStatus !== 'removed')
      fail('INVALID_STUDENT', '此學生的狀態已變更，請重新載入。');
    if (board.members.filter(m => m.status === 'active' && !isTeacher(board, m)).length >= 250)
      fail('CLASS_FULL', '班級已有 250 名學生，請先確認名額。');
    person.status = 'active';
    return;
  }
  const row = students(board).find(s => s.key === key);
  if (!row || row.status !== input.studentStatus)
    fail('INVALID_STUDENT', '學生名單已變動，請重新載入後再確認。');
  if (row.status === 'joined') {
    person.status = 'removed';
  } else {
    // 尚未加入的匯入項目只能從本看板名單刪除，不變更 Google Classroom。
    const imported = board.classroomRoster;
    if (person || !imported) fail('INVALID_STUDENT', '請重新確認名單。');
    imported.students = imported.students.filter(s => studentKey(s) !== key);
    imported.revision = (imported.revision || 1) + 1;
  }
}

/**
 * manageGroups — 先驗證教師及基準版號，再執行分組與欄位設定。憑據讓斷線重送保持冪等，成功後遞增同步版號。
 */
export function manageGroups(board, identity, input) {
  // 自動分組含亂數，須先辨認重送，再進行分配。否則遺失回覆後再按一次會得到不同組別。
  requireTeacher(board, identity);
  if (
    !input ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '') ||
    !Number.isInteger(input.baseRevision) ||
    input.baseRevision < 1 ||
    !['create', 'rename', 'delete', 'assign', 'restrict', 'auto', 'practiceSections', 'removeStudent', 'restoreStudent'].includes(input.action)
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
  const enrollment = action === 'removeStudent' || action === 'restoreStudent';
  const signature = JSON.stringify({
    ...(enrollment ? { studentKey: input.studentKey, studentStatus: input.studentStatus } : {}),
    sub: identity.sub,
    action,
    groupId,
    name,
    sectionId,
    keys,
    baseRevision: input.baseRevision,
    ...(action === 'auto' || action === 'practiceSections' ? {
      count: input.count, method: input.method, joinedCount: input.joinedCount,
      createSections: input.createSections, sectionsRevision: input.sectionsRevision,
    } : {}),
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
    sections = board.sections.map(s => ({ ...s })),
    group = groups.find((g) => g.id === groupId);
  let assignments = data.assignments.map(a => ({ ...a }));
  // 一旦名稱已對應，固定其識別碼，日後改名不會解除限制。
  for (const section of sections) {
    const id = postingGroup(board, section);
    if (id) section.postingGroupId = id;
  }
  if (action !== 'create' && groupId !== null && !group)
    fail('GROUP_NOT_FOUND', '這個組別已不存在，請重新載入。');
  if (['rename', 'delete'].includes(action) && !group) fail('GROUP_NOT_FOUND', '請選擇組別。');
  if (name && groups.some((g) => g.name === name && g.id !== groupId))
    fail('GROUP_EXISTS', '已有相同組名，請使用其他名稱。');
  if (enrollment) {
    changeEnrollment(board, input);
    assignments = assignments.filter(a => a.key !== input.studentKey);
  } else if (action === 'auto' || action === 'practiceSections') {
    assignments = autoGroup(board, input, groups, assignments, sections);
  } else if (action === 'create') {
    if (groups.length >= 50) fail('GROUP_LIMIT', '每個看板最多 50 組。');
    if (groups.some((g) => g.id === input.operationId))
      fail('OPERATION_CONFLICT', '組別識別碼已使用。');
    groups.push({ id: input.operationId, name });
  } else if (action === 'rename') group.name = name;
  else if (action === 'delete') {
    // Never silently turn a restricted column into one open to the whole class.
    if (
      [...sections, ...(board.deletedSections || [])].some(
        (s) => postingGroup(board, s) === groupId,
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
    const section = sections.find((s) => s.id === sectionId);
    if (!section) fail('SECTION_NOT_FOUND', '欄位已不存在，請重新載入。');
    section.postingGroupId = groupId;
  }
  for (const section of sections) {
    if (section.postingGroupId !== undefined) continue;
    const match = matchingGroup(groups, section.name);
    if (match) section.postingGroupId = match.id;
  }
  if (!enrollment && (sections.length !== board.sections.length ||
      sections.some((s, i) => s.postingGroupId !== board.sections[i].postingGroupId))) {
    board.sections = sections;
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
