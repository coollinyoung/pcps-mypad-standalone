import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import * as core from '../src/web/core.js';
import {manageGroups,groupRoster} from '../src/web/groups.js';
import {createStudentLab} from '../src/web/student-lab.js';
const id=()=>randomBytes(32).toString('hex');
const teacher={sub:'teacher',name:'教師'}, person={sub:'real',name:'已加入'};
const fresh=()=>core.createBoard(teacher,new Date().toISOString());
const options=(baseRevision=1,sectionsRevision=1)=>({action:'practiceSections',count:3,method:'sequential',joinedCount:0,createSections:true,baseRevision,sectionsRevision,operationId:id()});

test('OPS-02 補齊三組與正式投稿權限，重送及重做不重複',()=>{
 const board=fresh();
 core.joinBoard(board,person,new Date().toISOString());
 const before=board.sections.length;
 const input=options();
 assert.throws(()=>manageGroups(board,person,input));
 manageGroups(board,teacher,input);
 assert.equal(manageGroups(board,teacher,input).changed,false);
 manageGroups(board,teacher,options(2,2));
 assert.equal(board.sections.length,before+3);
 assert.equal(new Set(board.sections.slice(-3).map(s=>s.postingGroupId)).size,3);
 assert.deepEqual(board.studentGroups.assignments,[]);
 assert.equal(board.members.filter(m=>m.sub.startsWith('practice')).length,0);
});
test('OPS-02 超過欄位上限、過期和異常參數都不部分寫入',()=>{
 const b=fresh();
 b.sections=Array.from({length:49},(_,i)=>({id:'s'+i,name:'欄位'+i}));
 const before=JSON.stringify(b);
 for(const args of [options(),options(1,33),{...options(),count:13},{...options(),joinedCount:1}])
   assert.throws(()=>manageGroups(b,teacher,args));
 assert.equal(JSON.stringify(b),before);
});
test('OPS-02 試教的 12 人分成三組，只有自己的專屬欄可以投稿',async()=>{
 const b=fresh(),studentView=()=>core.publicStudentBoard(b,teacher);
 const state={identity:teacher,board:core.publicBoard(b,teacher),token:'teacher'};
 const lab=createStudentLab(()=>assert.fail('不應送出試教學生資料'));
 const roster=lab.openGroups(state,studentView());
 const input=options();
 manageGroups(b,teacher,input);
 state.board=core.publicBoard(b,teacher);
 const data=lab.assignSections(state,studentView(),groupRoster(b,teacher).groups,
   {...input,action:'auto',baseRevision:roster.revision,joinedCount:12});
 assert.deepEqual(data.roster.groups.map(g=>data.roster.students.filter(s=>s.groupId===g.id).length),[4,4,4]);
 const columns=b.sections.filter(s=>s.postingGroupId);
 for(let i=0;i<12;i++){
   lab.enter(state,i,undefined,studentView());
   const post=k=>lab.call('submitPost',state.token,{title:'試教',body:'答案',sectionId:columns[k].id,operationId:id()});
   assert.ok((await post(Math.floor(i/4))).saved);
   await assert.rejects(async()=>post((Math.floor(i/4)+1)%3));
   lab.leave(state);
 }
 assert.equal(b.posts.length,0);
});
test('OPS-02 未勾選時分組只留在分頁',()=>{
 const b=fresh(),state={identity:teacher,board:core.publicBoard(b,teacher),token:'teacher'};
 const lab=createStudentLab(()=>assert.fail());
 const before=JSON.stringify(b);
 lab.openGroups(state,core.publicStudentBoard(b,teacher));
 lab.updateGroups(state,{...options(),action:'auto',joinedCount:12,createSections:false});
 assert.equal(JSON.stringify(b),before);
});

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Store,hash} from '../src/server/database.mjs';
import {BoardService} from '../src/server/boards.mjs';
import {boardPrefix,boardBackup,vaultPath} from '../src/server/board-backup.mjs';
import {openCourseArchive} from '../src/web/course-archive.js';
import {validateTeacherCourse} from '../src/web/teacher-course.js';
test('OPS-03/04 隔離匯出及回讀，台灣日期、重名、取消與權限',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ops-board-'));
 const store=new Store(path.join(root,'classroom')),boards=new BoardService(store);
 t.after(()=>{store.close(); fs.rmSync(root,{recursive:true,force:true});});
 boards.initialize(teacher);
 const drive={boards,store,teacher:s=>s==='ok'?teacher:person,grant:()=>null};
 const row=store.board(''); row.data.title='題目(+).A/B';
 store.saveBoard(row);
 const other={...structuredClone(row),id:id()};other.data.title='另一個班';store.saveBoard(other);
 const opts={action:'save',id:id()};
 await assert.rejects(boardBackup(drive,'bad','',opts));
 assert.equal(boardPrefix(row.data.title,new Date('2026-12-23T16:05:00Z')),'題目(+).A_B-20261224');
 const one=await boardBackup(drive,'ok','',opts);
 assert.equal(one.cloud,false);
 assert.match(one.name,/^題目\(\+\)\.A_B-\d{8}-1\.zip$/);
 assert.equal((await boardBackup(drive,'ok','',opts)).name,one.name);
 const next=await boardBackup(drive,'ok','',{...opts,id:id()});
 assert.match(next.name,/-2\.zip$/);
 const file=fs.readFileSync(path.join(vaultPath(store.directory),one.name));
 const zip=await openCourseArchive(new Blob([file]),{validate:validateTeacherCourse});
 assert.equal(zip.manifest.board.title,row.data.title);
 assert.ok(!file.includes(Buffer.from(other.data.title)));
 assert.deepEqual(store.board(other.id).data,other.data);
 assert.equal((await boardBackup(drive,'ok','',{action:'list'})).files.length,2);
 assert.equal(path.basename(vaultPath(store.directory)), 'Pad');
 assert.equal(path.basename(vaultPath(store.directory,false)), 'Server');
 const saveOther={...opts,id:id(),boardId:other.id};
 const picked=await boardBackup(drive,'ok','',saveOther);
 assert.match(picked.name,/^另一個班-\d{8}-1\.zip$/);
 await assert.rejects(boardBackup(drive,'bad','',saveOther));
 await assert.rejects(boardBackup(drive,'ok','',{...saveOther,boardId:null}));
 await assert.rejects(boardBackup(drive,'ok','',{...saveOther,scope:'host'}));
 assert.equal((await boardBackup(drive,'bad','',{action:'list'})).files.length,0);
 const legacy=path.join(path.dirname(vaultPath(store.directory)),'看板備份');
 fs.mkdirSync(legacy);
 fs.writeFileSync(path.join(legacy,'舊檔.zip'),file);
 store.put('board-archives',hash(teacher.sub),[{name:'舊檔.zip',id:'old',size:file.length}]);
 const old=await boardBackup(drive,'ok','',{action:'read',id:'old',offset:0});
 assert.deepEqual(Buffer.from(old.base64,'base64'),file);
 await assert.rejects(boardBackup(drive,'bad','',{action:'read',id:'old',offset:0}));
 await assert.rejects(boardBackup(drive,'ok','',{action:'read',id:'../foo',offset:0}));
});


test('OPS-03 看板資料只有備份與匯入看板，整機控制不在齒輪內', async () => {
  const { readFileSync } = await import('node:fs');
  const read = name => readFileSync(new URL('../src/web/' + name, import.meta.url), 'utf8');
  const html = read('Index.html');
  const panel = html.match(/<dialog id="padOptions"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(panel);
  assert.deepEqual([...panel.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(m => m[1]), ['關閉', '備份看板', '匯入看板']);
  assert.doesNotMatch(panel, /整機|主機|Server|全部看板|hostPrefix|teacherDrive/i);
  assert.match(panel, /MyPad\/Pad/);
  const js = read('board-backup-client.js');
  assert.doesNotMatch(js, /saveHostBackup|loadHostBackup|hostOptions|teacherDriveDialog/);
  assert.doesNotMatch(js, /hostsave|hostload|整機/);
  assert.doesNotMatch(html, /id="(?:teacher|home)DriveBackups"/);
});

test("OPS-04 首頁與看板移除整機備份，保留單板與工具入口", async () => {
  const { readFileSync } = await import("node:fs");
  const src = file => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const web = ["Index.html","teacher-drive-client.js","teacher-home-client.js","styles.css"].map(f => src("web/" + f)).join("\n");
  assert.doesNotMatch(web, /整機備份|MyPad\/Server|homeDrive(?:Backups|Import|Export)|teacherDrive(?:Backup|Chooser|FolderLink)|(?:teacher|home)HostPrefix/);
  assert.match(web, /id="homePadMenu"/);
  assert.match(web, /id="teacherDrivePick"/);
  assert.doesNotMatch(src("server/server.mjs"), /"(?:backupTeacherDrive|restoreTeacherDrive|listTeacherDriveBackups)"/);
  assert.match(src("server/server.mjs"), /"boardBackup"/);
});
