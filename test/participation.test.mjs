/** ACT-07 僅用合成帳號檢查教師統計與資料隔離。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { getParticipation } from '../src/web/participation.js';
import { participationRows, reportTables } from '../src/web/participation-data.js';

const teacher={sub:'owner'}, co={sub:'assistant',email:'co@example.invalid'}, now=Date.parse('2026-03-12T00:00:00Z');
const opts={kind:'all',sort:'name',direction:1,reaction:'like'};
function sample() {
  const post={id:'main', authorSub:'person-a', sectionId:'s',title:'校園觀察',status:'published',
    whiteboardEnabled:true, stickyNotes:[{id:'note',authorSub:'person-b',body:'葉子的顏色'},
      {id:'deleted',authorSub:'person-a',deletedAt:'x',body:'已刪除'}],
    comments:[{id:'first',authorSub:'person-a',body:'我的補充',likes:[{sub:'person-b',liked:true}]},
      {id:'reply',authorSub:'person-b',parentId:'first',body:'觀察細節',createdAt:new Date(now).toISOString()},
      {id:'more',authorSub:'person-b',body:'第二筆'},
      {id:'gone',authorSub:'person-b',deletedAt:'x',body:'已刪除'},
      {id:'t',authorSub:'owner'},{id:'x',authorSub:'removed'}],
    likes:[{sub:'person-a',liked:true},{sub:'person-b',liked:true},{sub:'removed',liked:true},
      {sub:'zero',liked:false},{sub:'assistant',liked:true}]};
  return {schemaVersion:1,version:17,ownerSub:'owner',coTeachers:[co],
    members:['person-a','person-b','owner','assistant','zero','removed','practice-student-abc','lab','person-b']
      .map(sub=>({sub,email:sub===co.sub?co.email:'',name:sub==='zero'?'小林':'同名',status:sub==='removed'?'removed':'active',testStudent:sub==='lab'})),
    studentGroups:{groups:[{id:'g',name:'一組'}],assignments:[{key:'sub:person-b',groupId:'g'}]},
    sections:[{id:'s',name:'自然'},{id:'other',name:'綜合'},{id:'hidden',hidden:true}],
    posts:[post,{id:'poll',authorSub:'owner',authorName:'老師',sectionId:'other',title:'投票',poll:{},
      status:'published',likes:[{sub:'person-b',liked:true,reaction:'heart'}],comments:[{id:'to-t',authorSub:'person-a',body:'回覆老師'}]},
      {id:'empty',sectionId:'other',status:'published',body:'沒有標題',sketch:{},authorSub:'owner'},
      ...[{deletedAt:'x'},{status:'pending'},{hiddenByTeacher:true},{sectionId:'hidden'},
        {displayWindow:{startAt:'2028-01-01T00:00:00Z'}}].map((extra,i)=>({...post,id:'skip'+i,...extra}))]};
}
const report=b=>getParticipation(b,teacher,now);
const counts=(data,options={})=>Object.fromEntries(participationRows(data,{...opts,...options}).map(r=>[r.name,r.counts]));
test('ACT-07 唯讀、教師與協同教師權限、學生及訪客拒絕',()=>{
  const b=sample(), initial=JSON.stringify(b);
  for (const user of [{sub:'person-a',role:'teacher'},{sub:'removed'},null]) assert.throws(()=>getParticipation(b,user,now),e=>e.code==='FORBIDDEN');
  assert.deepEqual(report(b),getParticipation(b,co,now));
  assert.equal(JSON.stringify(b),initial);
  assert.doesNotMatch(JSON.stringify(report(b)),/person-a|person-b|assistant|@|已刪除|skip/);
});
test('ACT-07 以身分分辨同名、排除教師與測試、保留零參與、區分收發及自評',()=>{
  const data=report(sample());
  assert.deepEqual(counts(data),{'同名':[1,0,1,2,1,2],'同名（2）':[0,1,1,2,0,0],'小林':[0,0,0,0,0,0]});
  assert.equal(data.students[1].group,'一組');
  assert.equal(data.posts[2].title,'沒有標題');
  assert.deepEqual(data.posts.map(p=>p.id),['main','poll','empty']);
});
test('ACT-07 切換與取消表情不重計，留言上的表情不列入',()=>{
  const b=sample(), likes=b.posts[0].likes;
  assert.equal(counts(report(b),{reaction:'all'})['同名（2）'][2],2);
  likes[1].reaction='laugh';
  assert.equal(counts(report(b))['同名'][4],0);
  assert.equal(counts(report(b),{reaction:'laugh'})['同名'][4],1);
  likes[1].liked=false;
  assert.equal(counts(report(b),{reaction:'all'})['同名'][4],0);
});
test('ACT-07 編輯、刪除及還原，保留回覆定位',()=>{
  const b=sample(), p=b.posts[0];
  p.comments[0].deletedAt='x';
  p.comments[1].body='新的內容';
  p.stickyNotes[0].x=95;
  const r=participationRows(report(b),opts).find(r=>r.group==='一組');
  assert.equal(r.details[1][0].target,'note');
  assert.equal(r.details[3].length,2);
  assert.equal(r.details[3][0].target,'reply');
  assert.equal(r.details[3][0].text,'新的內容');
  assert.equal(r.details[3][0].label,'回覆');
  p.deletedAt='x';
  assert.equal(counts(report(b))['同名（2）'][3],0);
  delete p.deletedAt;
  assert.equal(counts(report(b))['同名（2）'][3],2);
});
test('ACT-07 活動、欄位、單篇、排序與全班零列',()=>{
  const data=report(sample());
  assert.equal(counts(data,{kind:'poll'})['同名'][3],1);
  assert.equal(counts(data,{post:'poll',reaction:'heart'})['同名（2）'][2],1);
  assert.equal(counts(data,{section:'other'})['同名（2）'][1],0);
  assert.equal(counts(data,{kind:'sticky'})['同名（2）'][1],1);
  assert.equal(counts(data,{kind:'sketch'})['同名'][0],0);
  for (const sort of [0,1,2,3,4,5]) {
    const list=participationRows(data,{...opts,sort,direction:-1}).map(r=>r.counts[sort]);
    assert.equal(list.length,3);
    assert.deepEqual(list,[...list].sort((a,b)=>b-a));
  }
});
test('ACT-07 匿名表格和匯出無自由文字，明細、時間、範圍與數值格式',()=>{
  const b=sample();b.members[2].email='staff@example.invalid';
  b.members[4].name='=1+1';
  const data=report(b), rows=participationRows(data,opts), t=reportTables(rows,opts,data);
  assert.equal(t.參與統計.length,4);
  assert.equal(typeof t.參與統計[1][2],'number');
  assert.equal(t.互動明細.length-1,rows.flatMap(r=>r.counts).reduce((a,b)=>a+b,0));
  assert.match(JSON.stringify(t),/觀察細節/);
  const o={...opts,post:'main',aliases:['學生 03','學生 01','學生 02']};
  const projected=participationRows(data,o), anon=reportTables(projected,o,data);
  assert.ok(projected.every(r=>!r.details && !r.group));
  assert.deepEqual(Object.keys(anon),['參與統計','統計範圍']);
  assert.doesNotMatch(JSON.stringify(anon),/同名|一組|小林|自然|綜合|校園|觀察|=1|老師|@/);
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/web/../server/database.mjs';
import { BoardService } from '../src/web/../server/boards.mjs';

test('ACT-07 隔離 SQLite 服務重開後的名單與權限，讀取不修改看板',t=>{
  const directory=mkdtempSync(join(tmpdir(),'mypad-act07-'));
  let store=new Store(directory);
  t.after(()=>{ store.close(); rmSync(directory,{recursive:true,force:true,maxRetries:3}); });
  const user={sub:'act07-t',name:'老師',email:'act07-t@example.invalid'};
  const student={sub:'act07-s',name:'尚未發文',email:'act07-s@example.invalid'};
  const service=new BoardService(store);
  service.initialize(user);
  const origin='https://localhost:8943';
  service.call('','joinClass',[store.board('').meta.joinCode],student,origin);
  store.close();
  store=new Store(directory);
  const reopened=new BoardService(store);
  const before=JSON.stringify(store.board('').data);
  const response=reopened.call('','getParticipation',[],user,origin);
  assert.equal(response.students.length,1);
  assert.equal(response.students[0].name,student.name);
  assert.deepEqual(participationRows(response)[0].counts,[0,0,0,0,0,0]);
  assert.throws(()=>reopened.call('','getParticipation',[user],student,origin),e=>e.code==='FORBIDDEN');
  assert.equal(JSON.stringify(store.board('').data),before);
});
