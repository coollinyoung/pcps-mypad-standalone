/**
 * 【繁體中文註解版】Classroom 名單的驗證與匯入規則
 * 正規化姓名與 Email，以 Email 去重且限制最多 250 名；保留既有學生及作品。
 * 這是名單快照，不會自動授予學生登入資格或回寫 Classroom。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { requireTeacher, teacherEmail, isTeacher, fail } from './core.js';

export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
];
/**
 * classroomCourse：整理 Classroom 班級欄位，排除不需要的 API 資料。
 */
export function classroomCourse(raw) {
  if (
    !raw ||
    !/^\d{1,100}$/.test(raw.id || '') ||
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    !['ACTIVE', 'ARCHIVED'].includes(raw.courseState)
  )
    fail('CLASSROOM_COURSE', '這個班級目前無法匯入，請重新選擇。');
  return {
    id: raw.id,
    name: raw.name.trim().slice(0, 160),
    section: String(raw.section || '').slice(0, 160),
    state: raw.courseState,
  };
}
/**
 * classroomStudents：整理 Classroom 學生姓名與 Email，供名單合併使用。
 */
export function classroomStudents(rows) {
  if (!Array.isArray(rows)) fail('CLASSROOM_DATA', 'Classroom 未傳回完整名單，請重新載入。');
  const students = new Map();
  for (const row of rows) {
    const p = row?.profile,
      email = teacherEmail({ email: p?.emailAddress });
    if (
      !/^\d{1,100}$/.test(row?.userId || '') ||
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof p?.name?.fullName !== 'string' ||
      !p.name.fullName.trim()
    )
      fail(
        'CLASSROOM_DATA',
        '無法取得完整姓名與 Email。請重新連接 Classroom，允許讀取學生 Email 後再試。',
      );
    const student = { classroomId: row.userId, email, name: p.name.fullName.trim().slice(0, 80) };
    const existing = students.get(email);
    if (existing && existing.classroomId !== student.classroomId)
      fail('CLASSROOM_DATA', 'Classroom 名單的 Email 重複，請先檢查班級名單。');
    students.set(email, student);
  }
  if (students.size > 250)
    fail('CLASS_FULL', '這個 Classroom 班級超過 250 名學生，尚未匯入任何資料。');
  return [...students.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email),
  );
}
// Classroom IDs are directory IDs, not assumed to be OpenID `sub` claims.
// The imported list is separate from authenticated members. It never creates
// a session, grants teacher access or bypasses the six-digit joining code.
/**
 * classroomRoster：建立只有教師可查看的已匯入名單資料。
 */
export function classroomRoster(board, identity) {
  requireTeacher(board, identity);
  const roster = board.classroomRoster || { revision: 1, students: [] };
  return {
    revision: roster.revision,
    students: roster.students.map((s) => {
      const m = board.members.find((m) => teacherEmail(m) === s.email);
      return {
        ...s,
        status: m?.status === 'active' ? 'joined' : m?.status === 'removed' ? 'removed' : 'pending',
      };
    }),
    lastImport: roster.lastImport || null,
  };
}
/**
 * mergeClassroomRoster：依學生識別資訊合併快照，保留既有作品與未被新快照涵蓋的學生。
 */
export function mergeClassroomRoster(board, identity, snapshot, input, now) {
  // 匯入名單是邀請與核對的來源。學生實際進入看板後的身分及加入順序另由成員紀錄管理。
  requireTeacher(board, identity);
  if (
    !input ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '') ||
    !/^[a-f0-9]{64}$/.test(input.snapshotId || '')
  )
    fail('INVALID_INPUT', '匯入識別碼不正確，請重新預覽名單。');
  const old = board.classroomRoster || { revision: 1, students: [], operations: [] };
  const receipt = (old.operations || []).find((o) => o.operationId === input.operationId);
  if (receipt) {
    if (receipt.sub !== identity.sub || receipt.snapshotId !== input.snapshotId)
      fail('OPERATION_CONFLICT', '重試的名單匯入與原操作不一致。');
    return { changed: false, summary: receipt.summary };
  }
  if (
    !snapshot ||
    snapshot.id !== input.snapshotId ||
    snapshot.sub !== identity.sub ||
    !Array.isArray(snapshot.students)
  )
    fail('CLASSROOM_PREVIEW_EXPIRED', '名單預覽已過期，請重新選擇班級。');
  const result = new Map(old.students.map((s) => [s.email, { ...s }]));
  let added = 0,
    updated = 0,
    unchanged = 0,
    skipped = 0;
  for (const s of snapshot.students) {
    if (
      s.email === board.ownerEmail ||
      isTeacher(board, { sub: 'classroom-roster', email: s.email })
    ) {
      skipped++;
      continue;
    }
    const current = result.get(s.email),
      entry = {
        ...s,
        courseId: snapshot.course.id,
        courseName: snapshot.course.name,
        importedAt: now,
      };
    if (current) {
      if (
        current.name === s.name &&
        current.classroomId === s.classroomId &&
        current.courseId === entry.courseId
      ) {
        unchanged++;
        continue;
      }
      updated++;
    } else added++;
    result.set(s.email, entry);
  }
  if (result.size > 250)
    fail('CLASS_FULL', '合併後的匯入名單超過 250 名，尚未保存任何變更。請改用另一個看板。');
  const summary = {
    added,
    updated,
    unchanged,
    skipped,
    total: result.size,
    courseName: snapshot.course.name,
  };
  board.classroomRoster = {
    revision: old.revision + 1,
    students: [...result.values()],
    lastImport: { course: snapshot.course, at: now, summary },
    operations: [
      ...(old.operations || []),
      { operationId: input.operationId, snapshotId: input.snapshotId, sub: identity.sub, summary },
    ].slice(-30),
  };
  board.version++;
  return { changed: true, summary };
}
