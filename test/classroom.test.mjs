import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, submitPost } from '../src/web/core.js';
import { learning } from '../src/web/learning.js';
import { guide } from '../src/web/learning-rules.js';
import { cloneTeachingBoard } from '../src/web/board-copy.js';
import { courseSnapshot, validateCourse } from '../src/web/course-package.js';
import { portableTeacherBoard, validateTeacherCourse, TEACHER_COURSE_FORMAT } from '../src/web/teacher-course.js';

const teacher = {sub:'t-school',name:'教師',email:'teacher@example.invalid',emailVerified:true};
const student = {sub:'s-school',name:'學生',status:'active'};
const now = '2026-01-01T00:00:00.000Z';
function fixture() {
  const board = createBoard(teacher, now);
  board.members = [{...student}];
  const post = submitPost(board, student, {operationId:'1'.repeat(64), sectionId:board.sections[0].id,
    title:'提醒用字', body:'我觀察到樹下比較涼。'}, now).post;
  return {board, post};
}
test('A02 教師可分辨繳交狀態，不回傳被排除的文字', () => {
  const {board,post} = fixture();
  function expectStatus(label) {
    const [row] = learning(board,teacher,{action:'read'}).rows;
    assert.equal(row.submission,label);
    assert.equal(row.items.length,0);
    assert.ok(!JSON.stringify(row).includes(post.body));
  }
  post.status='pending'; expectStatus('待審核');
  post.status='rejected'; expectStatus('未通過審核');
  post.status='published'; post.hiddenByTeacher=true; expectStatus('已隱藏');
  post.hiddenByTeacher=false; post.displayWindow={endAt:'2001-01-01T00:00:00.000Z'};
  expectStatus('已過顯示時間');
  board.posts=[]; expectStatus('尚未繳交');
});
test('A03 兩種課程清單可容納一千篇中文千字文', () => {
  const {board,post} = fixture();
  post.status='published'; post.body='文'.repeat(1000);
  board.posts=Array.from({length:1000},(_,n)=>({...post, id:'post-'+n,operationId:n.toString(16).padStart(64,'0')}));
  const {manifest}=courseSnapshot(board,teacher);
  assert.equal(validateCourse(manifest).posts.length,1000);
  const full={format:TEACHER_COURSE_FORMAT,version:1,board:portableTeacherBoard(board),files:[]};
  assert.equal(validateTeacherCourse(full).board.posts.length,1000);
});
test('A04 覆核可跨無關更新，但不能覆蓋新評語或變動後的作品', () => {
  const {board,post}=fixture();
  post.status='published';
  function target() {
    const {version,scope,rows:[{tag,revision}]}=learning(board,teacher,{action:'read'});
    return {action:'save',version,scope,index:0,tag,revision,score:8,confirmed:true,comment:'有證據'};
  }
  const first=target();
  board.version++;
  assert.ok(learning(board,teacher,first).saved);
  assert.throws(()=>learning(board,teacher,first),{code:'BOARD_STATE_CONFLICT'});
  const second=target();
  post.body='更新後的內容'; board.version++;
  assert.throws(()=>learning(board,teacher,second),{code:'BOARD_STATE_CONFLICT'});
  const third=target();
  board.learning.policy={mode:'review',words:['新詞']}; board.version++;
  assert.throws(()=>learning(board,teacher,third),{code:'BOARD_STATE_CONFLICT'});
});
test('A06 有正常內文的新增及編輯貼文仍檢查標題', () => {
  const ctx={token:'session',board:{role:'student',learningGuide:{mode:'review',words:['提醒用字']}}};
  const previous = globalThis.window;
  try {
    let count=0;
    globalThis.window={confirm:msg=>{count++;assert.match(msg,/標題/);return false;}};
    for (const edit of [true,false]) assert.equal(guide(ctx,'正常的作品說明。',edit,'提醒用字'),false);
    assert.equal(count,2);
    assert.equal(guide(ctx,'正常的作品說明。',false,'觀察報告'),true);
  } finally { if(previous)globalThis.window=previous;else delete globalThis.window; }
});
test('A08 複製時清除、沿用、平移，重建目標且不動原板', () => {
  const {board,post}=fixture();
  const endAt='2026-01-04T00:00:00.000Z';
  post.status='published'; post.displayWindow={endAt}; post.hiddenByTeacher=true;
  board.locked=true;
  board.activitySchedules={posting:{endAt},['section:'+post.sectionId]:{endAt},['polls:'+post.id]:{endAt}};
  const original=JSON.stringify(board);
  const copy=(timeMode,shiftDays=2)=>cloneTeachingBoard(board,teacher,{operationId:'b'.repeat(64),title:'副本',baseVersion:board.version,timeMode,shiftDays},now);
  const clear=copy('clear');
  assert.ok(!clear.posts[0].displayWindow && !clear.activitySchedules && clear.posts[0].hiddenByTeacher && clear.locked);
  assert.equal(copy('keep').activitySchedules.posting.endAt,endAt);
  const shifted=copy('shift'), moved='2026-01-06T00:00:00.000Z';
  assert.equal(shifted.posts[0].displayWindow.endAt,moved);
  assert.equal(shifted.activitySchedules['section:'+shifted.posts[0].sectionId].endAt,moved);
  assert.equal(shifted.activitySchedules['polls:'+shifted.posts[0].id].endAt,moved);
  assert.throws(()=>copy('shift',1.5));
  assert.equal(JSON.stringify(board),original);
});