import {lessonGuard,lessonReader} from './lesson-rules.js';
/**
 * 【繁體中文註解版】同儕互評的任務與回饋規則
 * 教師指定個人或小組及受評作品，略過自己或組員作品；回饋可見範圍限定教師、受派者與設定允許的作品作者。
 * 小組成員在派發時保存快照。服務端檢查參與資格、活動開關與時間；操作憑據避免重送重複寫入，課程分享及複製不帶走私人互評。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { postVisibleAt } from './post-time.js';
import { activityWindow, requireActivityTime } from './activity-time.js';
import {
  requireTeacher,
  requireMember,
  requireStudentPreview,
  isTeacher,
  requireInteraction,
  boardSettings,
  fail,
} from './core.js';
import { groupRoster } from './groups.js';
import { studentKey } from './group-access.js';

// Reviews are private board data, deliberately absent from publicBoard and
// course/copy exports. Never accept a reviewer identity from the browser.
const activities = (b) => b.peerReviews || [];
const visiblePost = (b, id) =>
  b.posts.find(
    (p) =>
      p.id === id &&
      !p.deletedAt &&
      p.status === 'published' && postVisibleAt(p) &&
      b.sections.some((s) => s.id === p.sectionId && s.hidden !== true),
  );
const mine = (task, identity) => task.memberKeys.includes(studentKey(identity));
const text = (value, max, required = false) => {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    fail('INVALID_INPUT', '請填妥互評欄位，且不要超過字數限制。');
  return value.trim();
};
/**
 * operation：驗證操作識別碼與版本等重試條件。
 */
function operation(input) {
  if (!input || !/^[a-f0-9]{64}$/.test(input.operationId || ''))
    fail('INVALID_INPUT', '互評操作識別碼不正確。');
}
/**
 * locate：查找指定互評活動並驗證其存在。
 */
function locate(b, input) {
  const activity = activities(b).find((a) => a.id === input?.activityId);
  if (!activity) fail('REVIEW_NOT_FOUND', '互評活動不存在，請重新載入。');
  return activity;
}
/**
 * replay：檢查操作憑據，重試不得改成另一份內容。
 */
function replay(receipts, input, signature) {
  const old = (receipts || []).find((r) => r.id === input.operationId);
  if (!old) return false;
  if (old.signature !== signature) fail('OPERATION_CONFLICT', '重送的互評內容不同，請重新操作。');
  return true;
}
const receipt = (rows, input, signature) =>
  [...(rows || []), { id: input.operationId, signature }].slice(-40);

/**
 * peerReviewState — 依可信身分分別產生教師、受派學生與作品作者的可見回饋，避免其他學生讀到私人內容。
 */
export function peerReviewState(board, identity) {
  requireMember(board, identity);
  const teacher = isTeacher(board, identity),
    enabled = boardSettings(board).peerReview;
  const hiddenSections = new Set(board.sections.filter((s) => s.hidden === true).map((s) => s.id));
  const readable=lessonReader(board,identity);
  const hiddenPosts = new Set(board.posts.filter((p) => !readable(p) || hiddenSections.has(p.sectionId) || !postVisibleAt(p)).map((p) => p.id));
  const project = (a, t, assigned) => {
    const post = visiblePost(board, t.postId);
    return {
      id: t.id,
      postId: t.postId,
      postTitle: post?.title || '作品目前無法開啟',
      assigneeName: t.assigneeName,
      available: !!post,
      revision: t.revision,
      feedback: t.feedback ? { ...t.feedback } : null,
      submittedAt: t.submittedAt || null,
      updatedAt: t.updatedAt || null,
      lastEditorName: t.lastEditorName || null,
      canParticipate: !teacher && assigned && enabled && a.open && !!post,
      canSubmit:
        !teacher &&
        assigned &&
        enabled &&
        a.open &&
        activityWindow(board, 'peerReview', a.id).open &&
        !!post,
    };
  };
  const result = {
    serverNow: new Date().toISOString(),
    role: teacher ? 'teacher' : 'student',
    enabled,
    boardVersion: board.version,
    activities: activities(board)
      .map((a) => {
        const own = a.tasks.filter((t) =>
          teacher || (mine(t, identity) && !hiddenPosts.has(t.postId)),
        );
        const received =
          teacher || !a.shareWithAuthor
            ? []
            : a.tasks.filter(
                (t) =>
                  t.feedback &&
                  !hiddenPosts.has(t.postId) && visiblePost(board, t.postId)?.authorSub === identity.sub &&
                  !mine(t, identity),
              );
        return {
          id: a.id,
          title: a.title,
          instructions: a.instructions,
          mode: a.mode,
          open: a.open,
          shareWithAuthor: a.shareWithAuthor,
          timeWindow: activityWindow(board, 'peerReview', a.id),
          revision: a.revision,
          createdAt: a.createdAt,
          tasks: own.map((t) => project(a, t, true)),
          received: received.map((t) => project(a, t, false)),
        };
      })
      .filter((a) => teacher || a.tasks.length || a.received.length),
  };
  if (teacher) {
    result.roster = groupRoster(board, identity);
    result.posts = board.posts
      .filter((p) => visiblePost(board, p.id))
      .map((p) => ({
        id: p.id,
        title: p.title,
        authorName: p.authorName,
        sectionName: board.sections.find((s) => s.id === p.sectionId)?.name || '',
      }));
  }
  return result;
}
/**
 * studentPeerReviewState：建立學生可見的互評狀態，依受派資格與作者可見設定過濾。
 */
export function studentPeerReviewState(board, identity) {
  // 教師切換到學生預覽時只需要活動開關及看板版本，勿將教師可見的任務明細帶進預覽畫面。
  requireStudentPreview(board, identity);
  return {
    role: 'student',
    enabled: boardSettings(board).peerReview,
    boardVersion: board.version,
    activities: [],
  };
}

/**
 * createPeerReview — 建立指定受派者與作品的任務交叉表，略過本人／組員作品，保存派發當時成員快照。
 */
export function createPeerReview(board, identity, input, now) {
  requireTeacher(board, identity);
  operation(input);
  const title = text(input.title, 100, true),
    instructions = text(input.instructions || '', 1000),
    mode = input.mode;
  if (!['individual', 'group'].includes(mode) || typeof input.shareWithAuthor !== 'boolean')
    fail('INVALID_INPUT', '請選擇互評方式與回饋可見範圍。');
  for (const list of [input.assigneeIds, input.postIds])
    if (
      !Array.isArray(list) ||
      !list.length ||
      list.length > 500 ||
      new Set(list).size !== list.length ||
      list.some((k) => typeof k !== 'string' || k.length > 330)
    )
      fail('INVALID_INPUT', '請勾選不重複的學生／組別與作品。');
  const signature = JSON.stringify({
    actor: identity.sub,
    title,
    instructions,
    mode,
    shareWithAuthor: input.shareWithAuthor,
    assigneeIds: input.assigneeIds,
    postIds: input.postIds,
  });
  const existing = activities(board).find((a) => a.id === input.operationId);
  if (existing) {
    if (existing.createSignature !== signature)
      fail('OPERATION_CONFLICT', '此活動操作已使用，請重新操作。');
    return { changed: false, activityId: existing.id };
  }
  requireInteraction(board, 'peerReview');
  const roster = groupRoster(board, identity),
    people =
      mode === 'individual'
        ? roster.students.map((s) => ({ id: s.key, name: s.name, members: [s.key] }))
        : roster.groups.map((g) => ({
            id: g.id,
            name: g.name,
            members: roster.students.filter((s) => s.groupId === g.id).map((s) => s.key),
          }));
  const selected = input.assigneeIds.map((id) => {
    const p = people.find((p) => p.id === id);
    if (!p || !p.members.length)
      fail('INVALID_STUDENT', '選取的學生／組別不存在或組內沒有學生，請重新載入。');
    return p;
  });
  const posts = input.postIds.map((id) => {
    const p = visiblePost(board, id);
    if (!p) fail('POST_NOT_FOUND', '部分作品已刪除或尚未發布，請重新選擇。');
    return p;
  });
  const tasks = [];
  for (const person of selected)
    for (const post of posts) {
      const author = board.members.find((m) => m.sub === post.authorSub),
        authorKey = author ? studentKey(author) : '';
      if (person.members.includes(authorKey)) continue;
      // Group membership is snapshotted: later regrouping cannot expose previous
      // feedback to a new group member. Membership in the board is still checked.
      tasks.push({
        id: input.operationId.slice(0, 56) + (tasks.length + 1).toString(16).padStart(8, '0'),
        postId: post.id,
        assigneeName: person.name,
        memberKeys: [...person.members],
        revision: 0,
        feedback: null,
        operations: [],
      });
    }
  if (!tasks.length) fail('REVIEW_EMPTY', '略過自己或組員作品後沒有任務，請選擇其他作品。');
  if (
    activities(board).length >= 20 ||
    activities(board).reduce((n, a) => n + a.tasks.length, 0) + tasks.length > 1000
  )
    fail('REVIEW_LIMIT', '每個看板最多 20 個互評活動、合計 1,000 份互評任務。請分開使用不同看板。');
  const activity = {
    id: input.operationId,
    title,
    instructions,
    mode,
    open: true,
    shareWithAuthor: input.shareWithAuthor,
    revision: 1,
    createdAt: now,
    createdBy: identity.sub,
    createSignature: signature,
    tasks,
    operations: [],
  };
  board.peerReviews = [...activities(board), activity];
  board.version++;
  return { changed: true, activityId: activity.id };
}

/**
 * setPeerReviewOpen：教師切換互評活動是否接受回饋，既有內容保留。
 */
export function setPeerReviewOpen(board, identity, input) {
  requireTeacher(board, identity);
  operation(input);
  const a = locate(board, input);
  if (typeof input.open !== 'boolean' || !Number.isInteger(input.baseRevision))
    fail('INVALID_INPUT', '活動設定不正確。');
  const signature = JSON.stringify({
    actor: identity.sub,
    open: input.open,
    revision: input.baseRevision,
  });
  if (replay(a.operations, input, signature)) return { changed: false };
  if (a.revision !== input.baseRevision)
    fail('REVIEW_CONFLICT', '活動已由其他老師更新，請重新載入。');
  a.open = input.open;
  a.revision++;
  a.operations = receipt(a.operations, input, signature);
  board.version++;
  return { changed: true };
}

/**
 * submitPeerReview — 先核對學生是任務成員，再核對重送憑據、開關、時間及版號，只有有效的新送出才更新回饋。
 */
export function submitPeerReview(board, identity, input, now) {
  lessonGuard(board,identity,'peer');
  // 同一任務可能由組員在不同裝置作答。先核對受派身分，再用操作紀錄辨認重送，
  // 新回饋才需要比對任務版本，避免後送出的舊表單覆蓋同組已完成的內容。
  requireMember(board, identity);
  operation(input);
  const a = locate(board, input),
    task = a.tasks.find((t) => t.id === input.taskId);
  if (isTeacher(board, identity) || !task || !mine(task, identity))
    fail('FORBIDDEN', '只能填寫自己或指定小組的互評任務。');
  const feedback = {
    strengths: text(input.strengths, 1000, true),
    questions: text(input.questions || '', 1000),
    suggestions: text(input.suggestions, 1000, true),
  };
  if (!Number.isInteger(input.baseRevision) || input.baseRevision < 0)
    fail('INVALID_INPUT', '互評版本不正確。');
  const signature = JSON.stringify({ actor: identity.sub, revision: input.baseRevision, feedback });
  // Lost replies can be retried even after the teacher closes the activity.
  // Authorization is checked first, so removed students cannot replay writes.
  if (replay(task.operations, input, signature)) return { changed: false };
  requireInteraction(board, 'peerReview');
  if (!a.open) fail('REVIEW_CLOSED', '老師已結束互評，既有回饋仍保留。');
  requireActivityTime(board, 'peerReview', a.id, now);
  if (!visiblePost(board, task.postId) || !lessonReader(board,identity)(visiblePost(board,task.postId)))
    fail('POST_NOT_FOUND', '作品已刪除或尚未發布，目前無法互評。');
  if (task.revision !== input.baseRevision)
    fail(
      'REVIEW_CONFLICT',
      '這份互評已在其他視窗或由組員修改。草稿仍保留，請載入最新回饋後再編輯。',
    );
  task.feedback = feedback;
  task.submittedAt = task.submittedAt || now;
  task.updatedAt = now;
  task.lastEditorName = identity.name || '同學';
  task.revision++;
  task.operations = receipt(task.operations, input, signature);
  board.version++;
  return { changed: true };
}
