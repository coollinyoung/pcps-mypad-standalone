/**
 * 【繁體中文註解版】協同教師名單與權限變更規則
 * 本機版由伺服器查核新北教師身分，以 sub 指定該看板的共同管理權限；原授課教師仍是看板擁有者。
 * 名單有獨立版號與重送憑據。移除管理權後更新文字雲版號，讓開啟中的活動也重新取得角色。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { requireTeacher, isOwner, teacherEmail, fail } from "./core.js";
/**
 * teacherRevision：讀取教師名單版本，舊看板未設定時使用初始版本。
 */
export function teacherRevision(b) {
  return b.teacherRevision || 1;
}
// profiles 僅相容舊的已驗證資料；本機新名單由伺服器的新北教師紀錄提供，前端不能指定姓名或職稱。
/**
 * teacherRoster — 只供有管理權限者讀取教師名單，回傳自己的身分旗標與名單版號，供下一次修改使用。
 */
export function teacherRoster(b, identity, profiles = {}) {
  requireTeacher(b, identity);
  const selfEmail = teacherEmail(identity),
    nameFor = (t) =>
      t.sub
        ? (b.members || []).find((m) => m.sub === t.sub)?.name || t.name
        : t.email === selfEmail && identity.name
          ? identity.name
          : profiles[t.email] ||
            t.name ||
            (b.members || []).find((m) => teacherEmail(m) === t.email)?.name ||
            null;
  return {
    revision: teacherRevision(b),
    ownerEmail:
      b.ownerEmail || (isOwner(b, identity) ? selfEmail : null) || null,
    ownerName:
      (isOwner(b, identity) ? identity.name : null) ||
      profiles[b.ownerEmail] ||
      b.ownerName ||
      (b.members || []).find((m) => m.sub === b.ownerSub)?.name ||
      null,
    isOwner: isOwner(b, identity),
    teachers: (b.coTeachers || []).map((t) => ({
      sub: t.sub,
      email: t.email,
      name: nameFor(t),
      addedAt: t.addedAt,
      isMe: t.sub
        ? t.sub === identity.sub
        : !!selfEmail && t.email === selfEmail,
    })),
  };
}
/**
 * changeCoTeacher — 修改指定看板的協同教師名單，最多 20 位。比對 actor、操作內容及基準版號；不允許重複加入自己或變更原擁有者。
 */
export function changeCoTeacher(b, identity, input, now) {
  // 區分看板擁有者與受指派的協同教師。取消協同授課不能把原擁有者的管理權一起移除。
  requireTeacher(b, identity);
  const sub = typeof input?.sub === "string" ? input.sub : "";
  const email =
    typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  if (
    (!sub && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) ||
    (sub && !/^(?:ntpc:)?[A-Za-z0-9_-]{1,128}$/.test(sub)) ||
    email.length > 254 ||
    !["add", "remove"].includes(input?.action) ||
    !/^[a-f0-9]{64}$/.test(input?.operationId || "") ||
    !Number.isSafeInteger(input.baseRevision) ||
    input.baseRevision < 1
  )
    fail("INVALID_INPUT", "請選擇已加入的新北教師。");
  const signature = JSON.stringify([
      identity.sub,
      sub || email,
      input.action,
      input.baseRevision,
    ]),
    receipt = (b.teacherOperations || []).find(
      (r) => r.id === input.operationId,
    );
  if (receipt) {
    if (receipt.signature !== signature)
      fail("OPERATION_CONFLICT", "重試的協同教師設定不同。");
    return { changed: false };
  }
  if (input.baseRevision !== teacherRevision(b))
    fail("TEACHER_CONFLICT", "教師名單已更新，請重新查看名單再操作。");
  if (
    (sub && (sub === identity.sub || sub === b.ownerSub)) ||
    (!sub && (email === teacherEmail(identity) || email === b.ownerEmail))
  )
    fail("TEACHER_SELF", "不能移除或重複加入自己與原授課教師。");
  const teachers = [...(b.coTeachers || [])],
    index = teachers.findIndex((t) =>
      sub ? t.sub === sub : t.email === email,
    );
  if (input.action === "add" && index < 0) {
    if (teachers.length >= 20)
      fail("TEACHER_LIMIT", "每個看板最多 20 位協同教師。");
    teachers.push({
      ...(sub ? { sub, name: input.name || "", email } : { email }),
      addedAt: now,
      addedBy: identity.sub,
    });
  }
  if (input.action === "remove" && index >= 0) teachers.splice(index, 1);
  if (isOwner(b, identity) && teacherEmail(identity))
    b.ownerEmail = teacherEmail(identity);
  b.coTeachers = teachers;
  b.teacherRevision = teacherRevision(b) + 1;
  b.version++;
  // 即使文字雲答案沒變，權限異動後也要讓活動畫面重新取得教師／學生操作權限。
  for (const a of b.wordClouds || []) a.revision++;
  b.teacherOperations = [
    ...(b.teacherOperations || []),
    { id: input.operationId, signature },
  ].slice(-50);
  return { changed: true };
}
