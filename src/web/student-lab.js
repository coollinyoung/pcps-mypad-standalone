/**
 * 教師的 12 位測試學生只存在這個看板分頁。以伺服器已過濾的學生檢視
 * 建立練習副本，沿用學生權限及互動規則，絕不寫回教師或正式學生的資料。
 */
import * as core from './core.js';
import { pollVersion } from './post-time.js';
import { studentKey } from './group-access.js';
import { publicWordCloud, submitWordCloud } from './word-cloud.js';
import { publicStickyBoard, mutateStickyNote } from './sticky-board.js';

export const testStudents = Object.freeze(Array.from({ length: 12 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return Object.freeze({ sub: 'practice-student-' + number, name: '測試學生 ' + number });
}));

// 只取學生可見的專屬欄位，不取得正式學生姓名、帳號或分組名單。
export function practiceGroups(view) {
  const groups = new Map();
  for (const section of view.sections) {
    if (section.postingGroupId)
      groups.set(section.postingGroupId, section.postingGroupName || section.name);
  }
  return Array.from(groups, ([id, name]) => ({ id, name }));
}

const now = () => new Date().toISOString();
const responses = ['addComment', 'deleteComment', 'restoreComment', 'updateComment',
  'setPostLike', 'setCommentLike', 'movePost'];
const posts = ['submitPost', 'updatePost', 'deletePost', 'restorePost'];

// 公開檢視只有統計數，保留原有統計時不需要知道真實投票者或按讚者。
function likes(summary) {
  return Object.entries(summary?.reactionCounts || {}).flatMap(([reaction, count]) =>
    Array.from({ length: count }, () => ({ liked: true, reaction })));
}
function practicePost(p) {
  const poll = p.poll && {
    revision: p.poll.revision,
    options: p.poll.options.map(({ id, label }) => ({ id, label })),
    votes: p.poll.options.flatMap(o => Array.from({ length: o.count }, () => ({ optionId: o.id }))),
  };
  return {
    ...p, poll, authorSub: 'source', likes: likes(p.responses),
    comments: (p.responses?.comments || []).map(c => ({
      ...c, authorSub: 'source', deletedAt: c.deleted ? 'deleted' : null, likes: likes(c),
    })),
  };
}

function makeClass(view) {
  if (!view?.studentView || view.role !== 'student' || view.deleted)
    core.fail('FORBIDDEN', '未取得學生檢視，請以本看板教師身分重新開啟。');
  const a = view.appearance;
  const board = {
    ...core.createBoard({ sub: 'practice-owner' }, now()),
    version: view.version, title: view.title, description: view.description,
    postWidth: a.postWidth, boardLayout: a.boardLayout, boardFont: a.boardFont,
    backgroundTheme: a.theme, backgroundId: a.background?.id, appearanceRevision: a.revision,
    assets: a.background ? [{ ...a.background, status: 'ready', backgroundTeacher: true }] : [],
    locked: view.locked, moderationRequired: view.moderationRequired,
    interactions: { ...view.settings }, activitySchedules: view.schedules,
    sections: view.sections.map(s => ({ ...s })), posts: view.posts.map(practicePost),
    studentGroups: { groups: practiceGroups(view), assignments: [] },
    wordClouds: (view.wordClouds || []).map(c => ({ ...c, answers: [] })),
    members: testStudents.map(s => ({ ...s, status: 'active', joinedAt: now() })),
  };
  return { board, files: new Map(), drafts: new Map(), sourceVersion: view.version,
    displayRevision: view.displayRevision, changeAt: view.nextPostChangeAt, hydrated: new Set(),
    names: new Map(), nameRevision: 1 };
}

function localCall(lab, identity, method, input, time) {
  const b = lab.board, view = () => core.publicBoard(b, identity);
  if (method === 'getBoard') {
    if (core.boardUnchanged(b, input, identity.displayNames.revision))
      return { notModified: true, version: b.version, serverNow: time };
    return view();
  }
  if (method === 'setDisplayName') {
    const displayName = core.normalizeDisplayName(input);
    lab.names.set(identity.sub, displayName);
    lab.nameRevision++;
    b.version++;
    return { displayName };
  }
  if (posts.includes(method)) {
    const { post } = core[method](b, identity, input, time);
    return { saved: true, id: post.id, version: b.version, status: post.status,
      revision: core.postRevision(post), deleted: !!post.deletedAt };
  }
  if (responses.includes(method)) {
    core[method](b, identity, input, time);
    return { saved: true, board: view() };
  }
  if (method === 'castVote') {
    const { post } = core.castVote(b, identity, input);
    return { saved: true, postId: post.id, poll: core.publicPoll(post, identity), version: b.version };
  }
  if (method === 'getWordCloud') return publicWordCloud(b, identity, input);
  if (method === 'submitWordCloud' || method === 'queueWordCloud') {
    const { activity } = submitWordCloud(b, identity, input, time);
    return { saved: true, practice: true, activity: publicWordCloud(b, identity, activity.id), version: b.version };
  }
  if (method === 'getPeerReviews')
    return { role: 'student', boardVersion: b.version, enabled: b.interactions.peerReview, activities: [] };
  if (method === 'getStickyBoard') return publicStickyBoard(b, identity, input);
  if (method === 'saveStickyNote') {
    mutateStickyNote(b, identity, input, time);
    return { saved: true, whiteboard: publicStickyBoard(b, identity, input.postId) };
  }
  if (method === 'uploadAttachment') {
    const asset = core.fileMetadata({ ...input, size: atob(input.base64).length });
    if (b.assets.some(a => a.id === asset.id)) core.fail('INVALID_FILE', '附件識別碼重複。');
    b.assets.push({ ...asset, source: input.source, ownerSub: identity.sub, status: 'ready' });
    lab.files.set(asset.id, { ...asset, base64: input.base64 });
    return asset;
  }
  if (method === 'beginAttachmentUpload')
    core.fail('FILE_SIZE', '測試模式僅使用分頁記憶體，請選擇 5 MB 以內的附件。');
  core.fail('PRACTICE_ONLY', '測試學生不會操作正式帳號、雲端檔案或管理功能。請先返回授課教師。');
}

/**
 * 真實登入只用於取得教師專用的學生檢視及已公開附件。切換時換發分頁內
 * 的識別值，隔離遲到的請求與草稿。未知操作一律拒絕，不以教師權限重送。
 */
export function createStudentLab(send) {
  let session = null, lab = null, serial = 0;
  const prefix = 'mypad-practice:';
  function enter(state, index, groupId, view) {
    const student = testStudents[index];
    if (session || !state.token || !state.identity?.sub || state.board?.role !== 'teacher' ||
        !Number.isInteger(index) || !student || !view?.studentView || view.role !== 'student' || view.deleted)
      core.fail('FORBIDDEN', '只有本看板的教師可以使用測試學生。');
    if (groupId && !practiceGroups(view).some(g => g.id === groupId))
      core.fail('GROUP_CHANGED', '組別已變更，請重新選擇。');
    if (!lab || lab.owner !== state.token || lab.sourceVersion !== view.version ||
        lab.displayRevision !== view.displayRevision || lab.changeAt !== view.nextPostChangeAt) {
      lab = { ...makeClass(view), owner: state.token };
    }
    const sg = lab.board.studentGroups, key = studentKey(student);
    sg.assignments = sg.assignments.filter(a => a.key !== key);
    if (groupId) sg.assignments.push({ key, groupId });
    const token = prefix + (++serial);
    if (!lab.drafts.has(student.sub)) lab.drafts.set(student.sub, new Map());
    session = { token, student, teacher: state.identity, groupId, validated: Date.now() };
    state.identity = { ...student, displayName: lab.names.get(student.sub) || '' };
    state.token = token;
  }
  function leave(state) {
    if (!session) return;
    state.token = lab.owner;
    state.identity = session.teacher;
    session = null;
  }
  async function call(method, ...params) {
    const [token, ...args] = params;
    const current = session;
    if (!current) {
      if (typeof token === 'string' && token.startsWith(prefix)) core.fail('VIEW_CHANGED', '已離開學生測試。');
      return send(method, ...params);
    }
    if (token !== current.token) core.fail('VIEW_CHANGED', '身分已切換。');
    const data = lab, b = data.board, student = current.student;
    const [input, assetId] = args;
    // 延續教師端授權檢查，僅驗證存取資格，不讓正式更新蓋掉分頁練習。
    if (method === 'getBoard' && Date.now() - current.validated >= 15000) {
      const stamp = pollVersion(data.sourceVersion, data.changeAt, data.displayRevision);
      try {
        const check = await send('getStudentBoard', data.owner, stamp);
        if (check?.deleted) core.fail('BOARD_DELETED', '這個看板已刪除。');
        if (!check?.notModified && (!check?.studentView || check.role !== 'student'))
          core.fail('FORBIDDEN', '目前無法繼續使用測試學生。');
      } catch (error) {
        if (session !== current) core.fail('VIEW_CHANGED', '身分已切換。');
        throw Object.assign(new Error(error.message), { code: error.code, labAccessLost: true });
      }
      if (session !== current) core.fail('VIEW_CHANGED', '身分已切換。');
      current.validated = Date.now();
    }
    if (method === 'getBoardBackground' && b.backgroundId && b.backgroundId === input)
      return send(method, data.owner, input);
    if (['getAttachment', 'getAttachmentThumbnail', 'getAttachmentChunk', 'getLinkPreview'].includes(method)) {
      const post = b.posts.find(p => p.id === input);
      if (!post || !core.canReadPost(b, student, post)) core.fail('NOT_FOUND', '無法讀取貼文。');
      if (method !== 'getLinkPreview') {
        if (!post.attachments.some(a => a.id === assetId)) core.fail('NOT_FOUND', '找不到此附件。');
        if (data.files.has(assetId)) return data.files.get(assetId);
      }
      if (method === 'getLinkPreview' && (post.authorSub !== 'source' ||
          (args[2] && !post.comments.some(c => c.id === args[2] && c.authorSub === 'source'))))
        return {};
      if (post.authorSub === 'source') return send(method, data.owner, ...args);
    }
    if (method === 'getStickyBoard' && !data.hydrated.has(input)) {
      const post = b.posts.find(p => p.id === input);
      if (post?.authorSub === 'source' && post.whiteboardEnabled && core.canReadPost(b, student, post)) {
        const source = await send('getStudentStickyBoard', data.owner, input);
        if (session !== current) core.fail('VIEW_CHANGED', '身分已切換。');
        if (!data.hydrated.has(input)) {
          post.stickyNotes = source.notes.map(n => ({ ...n, authorSub: 'source' }));
          post.whiteboardRevision = source.revision;
          data.hydrated.add(input);
        }
      }
    }
    const identity = core.withDisplayNames(student, data.nameRevision, sub => data.names.get(sub));
    return localCall(data, identity, method, input, now());
  }
  return {
    call, enter, leave,
    get active() { return !!session; },
    get current() { return session?.student; },
    get group() { return lab?.board.studentGroups.groups.find(g => g.id === session?.groupId)?.name; },
    get drafts() { return session ? lab.drafts.get(session.student.sub) : null; },
    clear(state) { leave(state); lab = null; },
  };
}
