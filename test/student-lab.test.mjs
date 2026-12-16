/** 只測試記憶體中的授課教師與虛構學生，無須真實帳號。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as core from '../src/web/core.js';
import { testStudents, practiceGroups, createStudentLab } from '../src/web/student-lab.js';

const id = () => randomBytes(32).toString('hex');
const teacher = { sub: 'teacher', name: '小學教師', email: 'teacher@example.test' };
const at = new Date().toISOString();
const content = (sectionId = 'share') => ({ sectionId, operationId: id(), title: '小組實作', body: '課堂練習' });
function fixture(moderate = false) {
  const board = core.createBoard(teacher, at);
  board.moderationRequired = moderate;
  core.joinBoard(board, { sub: 'real', name: '正式學生' }, at);
  board.sections[0].postingGroupId = 'a';
  board.sections[1].postingGroupId = 'b';
  board.studentGroups = {
    groups: [{id:'a', name:'第一組'}, {id:'b', name:'第二組'}],
    assignments:[{key:'sub:real', groupId:'a'}],
  };
  const state = { token: 'original', identity: teacher, board: core.publicBoard(board,teacher) };
  const lab = createStudentLab(async name => assert.fail('練習不可呼叫正式寫入 ' + name));
  const enter = (index, groupId) => lab.enter(state, index, groupId, core.publicStudentBoard(board, teacher));
  return { state, lab, board, enter, call: (name, ...args) => lab.call(name,state.token,...args) };
}

test('12 個預先登入的身分獨立於正式名冊，無法用真實學生或教師身分進入', async () => {
  const {state, lab, board, enter, call} = fixture();
  assert.equal(new Set(testStudents.map(s => s.sub)).size, 12);
  const prior = JSON.stringify(board);
  for (const [i, student] of testStudents.entries()) {
    enter(i);
    const view = await call('getBoard');
    assert.equal(view.role, 'student');
    assert.equal(view.memberCount, 12);
    assert.equal(view.isBoardOwner, false);
    assert.equal(view.joinCode, undefined);
    assert.equal(state.identity.sub, student.sub);
    assert.notEqual(state.token, 'original');
    assert(!JSON.stringify(view).includes('正式學生'));
    for (const name of ['exportBoard','lockBoard','getStudentGroups','manageStudentGroups','setCoTeacher','logout'])
      await assert.rejects(call(name), {code:'PRACTICE_ONLY'});
    const stale = state.token;
    lab.leave(state);
    assert.equal(state.token, 'original');
    assert.equal(state.identity, teacher);
    await assert.rejects(lab.call('submitPost',stale,content()), {code:'VIEW_CHANGED'});
  }
  assert.equal(JSON.stringify(board), prior);
  assert.throws(()=>enter(12), {code:'FORBIDDEN'});
  assert.throws(()=>lab.enter(state,0,null,state.board), {code:'FORBIDDEN'});
  state.board = core.publicBoard(board,board.members[0]);
  assert.throws(()=>enter(0), {code:'FORBIDDEN'});
});

test('練習名單沿用組別、共用欄位及隱藏欄位限制，投稿不會進入原看板', async () => {
  const {state, lab, board, enter, call} = fixture();
  board.sections.push({id:'hidden', name:'解答', hidden:true});
  assert.throws(()=>enter(0,'unknown'),{code:'GROUP_CHANGED'});
  enter(0,'a');
  const view = await call('getBoard');
  assert.deepEqual(practiceGroups(view).map(g=>g.id), ['a','b']);
  assert.deepEqual(view.sections.map(s=>s.canPost), [true,false,true]);
  await assert.rejects(call('submitPost',content()),{code:'GROUP_POST_FORBIDDEN'});
  const saved = await call('submitPost',content('notice'));
  assert.equal((await call('getBoard')).posts[0].isMine, true);
  lab.leave(state);
  enter(1,'b');
  const first = (await call('getBoard')).posts[0];
  assert.equal(first.id,saved.id);
  assert.equal(first.isMine,false);
  assert.equal(first.canDelete,false);
  await assert.rejects(call('deletePost',{...content(),postId:first.id,baseRevision:1}),{code:'FORBIDDEN'});
  await call('submitPost',content('question'));
  lab.clear(state);
  assert.equal(board.posts.length,0);
  enter(1);
  assert.equal((await call('getBoard')).posts.length,0);
});

test('審核中的貼文只限本人，重進可見，改名不變更教師資料，重設時丟棄草稿', async () => {
  const {state, lab, board, enter, call} = fixture(true);
  enter(0,'b');
  const saved = await call('submitPost',content());
  assert.equal(saved.status,'pending');
  lab.drafts.set('test','我的草稿');
  await call('setDisplayName','測試組長');
  assert.equal((await call('getBoard')).posts[0].authorName,'測試組長');
  lab.leave(state);
  assert.equal(lab.drafts,null);
  enter(1,'b');
  assert.equal(lab.drafts.size,0);
  assert.equal((await call('getBoard')).posts.length,0);
  lab.leave(state);
  enter(0,'b');
  assert.equal((await call('getBoard')).posts.length,1);
  assert.equal(state.identity.displayName,'測試組長');
  assert.equal(lab.drafts.get('test'),'我的草稿');
  lab.clear(state);
  assert.equal(state.identity.name,teacher.name);
  enter(0);
  assert.equal(lab.drafts.size,0);
  assert.equal(board.posts.length,0);
});

test('測試學生可對可見教材留言、回覆、投票、按讚，互動與真實課程隔離', async () => {
  const {state, lab, board, enter, call} = fixture();
  const options = ['同意','其他'].map(label=>({id:id(),label}));
  const postId = core.submitPost(board, teacher, {...content(),poll:{options}},at).post.id;
  const before = JSON.stringify(board);
  enter(0,'a');
  const comment = {operationId:id(),postId,body:'我選第一項'};
  await call('addComment',comment);
  await call('setPostLike',{operationId:id(),postId,liked:true,baseRevision:0});
  const vote = {operationId:id(),postId,optionId:options[0].id,pollRevision:1,baseRevision:0};
  assert.equal((await call('castVote',vote)).poll.total,1);
  lab.leave(state);
  enter(1,'b');
  const response = await call('addComment',{operationId:id(),postId,parentId:comment.operationId,body:'我也一樣'});
  const p = response.board.posts[0];
  assert.equal(p.responses.comments.length,2);
  assert.equal(p.responses.comments[0].canManage,false);
  assert.equal(p.responses.comments[1].canManage,true);
  assert.equal(p.responses.likeCount,1);
  assert.equal(p.poll.myOptionId,null);
  assert.equal(p.poll.total,1);
  assert.equal(JSON.stringify(board),before);
});

test('測試附件使用分頁記憶體，切換學生後仍受待審可見性限制',async()=>{
  const {state,lab,enter,call}=fixture(true);
  enter(0,'b');
  const file={id:id(),name:'範例.txt',mime:'text/plain',source:'upload',base64:'SGVsbG8='};
  await call('uploadAttachment',file);
  const saved=await call('submitPost',{...content(),attachmentIds:[file.id]});
  assert.equal((await call('getAttachment',saved.id,file.id)).base64,file.base64);
  lab.leave(state);
  enter(1,'b');
  await assert.rejects(call('getAttachment',saved.id,file.id),{code:'NOT_FOUND'});
  await assert.rejects(call('beginAttachmentUpload',file),{code:'FILE_SIZE'});
});

test('文字雲回答不會寫到正式看板，只有原測試學生能編輯自己的回答', async () => {
  const {state, lab, board, enter, call} = fixture();
  const activityId = id();
  board.wordClouds = [{id:activityId,title:'練習',open:true,revision:1,answers:[]}];
  enter(0);
  const result = await call('queueWordCloud',{operationId:id(),activityId,words:['河川'],baseRevision:0});
  assert.equal(result.practice,true);
  assert.deepEqual(result.activity.myWords,['河川']);
  lab.leave(state);
  enter(1);
  const view = await call('getWordCloud',activityId);
  assert.deepEqual(view.myWords,[]);
  assert.equal(view.participants,1);
  assert.equal(board.wordClouds[0].answers.length,0);
});

test('切換期間重新確認教師權限，逾時回來的回應不干擾教師及下一位學生', async t => {
  const { board, state } = fixture();
  const preview = core.publicStudentBoard(board,teacher);
  let finish;
  let elapsed = 0;
  t.mock.method(Date,'now',()=>Date.parse(at)+elapsed);
  const lab = createStudentLab((method,token)=>{
    assert.equal(method,'getStudentBoard');
    assert.equal(token,'original');
    return new Promise((resolve,reject)=>{finish=()=>reject(Object.assign(Error('請重新加入'),{code:'JOIN_REQUIRED'}));});
  });
  lab.enter(state,0,null,preview);
  elapsed+=16000;
  const stale = lab.call('getBoard',state.token);
  lab.leave(state);
  lab.enter(state,1,null,preview);
  finish();
  await assert.rejects(stale,{code:'VIEW_CHANGED'});
  elapsed+=16000;
  const denied = lab.call('getBoard',state.token);
  finish();
  await assert.rejects(denied,{code:'JOIN_REQUIRED',labAccessLost:true});
  lab.clear(state);
  assert.equal(state.token,'original');
  assert.equal(state.identity,teacher);
});
