import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/web/core.js';
import {emptyInk, cleanInk, projectInk} from '../src/web/wall-ink.js';
import {createCourseArchive,openCourseArchive} from '../src/web/course-archive.js';
import {courseSnapshot,buildCourseBoard} from '../src/web/course-package.js';
const teacher={sub:'teacher',email:'teacher@example.test',name:'老師'};
const learner={sub:'student',email:'learner@example.test',name:'學生'};
const co={sub:'co',email:'co@example.test',name:'協同教師'};
const when='2026-12-20T12:00:00.000Z';
const board=()=>{const b=core.createBoard(teacher,when);core.joinBoard(b,learner,when);b.coTeachers=[co];return b};
const step={type:'step',a:'s:share',points:[[10,8]],w:28,c:'#df3946',number:1};
const arrow={type:'arrow',a:'',end:'s:share',points:[[4,6],[7,8]],w:4.5,c:'#df3946'};
const ink=()=>({...emptyInk(),next:2,marks:[step,arrow,...Array.from({length:6},(_,badge)=>({type:'stamp',a:'',badge,points:[[12,12]],w:88}))]});
const denied=e=>e.code==='FORBIDDEN';
test('舊板與學生唯讀，教師隱藏後學生拿不到向量資料',()=>{
 const b=board();assert.equal(core.publicBoard(b,teacher).wallInk,undefined);
 assert.throws(()=>core.saveWallInk(b,learner,ink()),denied);
 core.saveWallInk(b,teacher,ink());assert.equal(core.publicBoard(b,learner).wallInk.marks.length,8);
 core.saveWallInk(b,teacher,{...b.wallInk,visible:false});
 assert.equal(core.publicBoard(b,learner).wallInk.marks.length,0);
 assert.equal(core.publicBoard(b,teacher).wallInk.marks.length,8);
});
test('協同教師可畫記，禁止改權限且撤銷後立即拒寫',()=>{
 const b=board();core.saveWallInk(b,co,ink());
 assert.throws(()=>core.saveWallInk(b,co,{...b.wallInk,visible:false}),denied);
 core.saveWallInk(b,teacher,{...b.wallInk,co:false});
 assert.throws(()=>core.saveWallInk(b,co,b.wallInk),denied);
});
test('舊筆跡版號不能覆蓋新筆跡',()=>{
 const b=board(),v=b.version;
 core.saveWallInk(b,teacher,ink());
 const x=core.saveWallInk(b,co,emptyInk());assert.equal(x.conflict,true);
 assert.equal(x.wallInk.marks.length,8);assert.equal(b.version,v+1);
});
test('只接受固定款式、有效位置與有限容量',()=>{
 for(const m of [{...step,number:0},{...step,c:'<svg>'},{...step,points:[[NaN,0]]},{...ink().marks[2],badge:6},{...step,type:'constructor'}])
  assert.throws(()=>cleanInk({...emptyInk(),marks:[m]}));
 assert.throws(()=>cleanInk({...ink(),marks:Array(801).fill(step)}));
 assert.throws(()=>core.saveWallInk(board(),teacher,{...ink(),marks:[{...step,a:'s:missing'}]}));
 assert.equal(projectInk(ink(),{sections:[],posts:[]},false).marks.length,6);
});
test('課程 ZIP 保留編號、圖章及貼文箭頭定位，兼容無筆跡舊課程',async()=>{
 for(const enabled of [false,true]){
  const b=board();
  const {post}=core.submitPost(b,teacher,{operationId:'post-ink-01234567',sectionId:'share',title:'test',body:'教材',attachmentIds:[]},when);
  const x=ink();x.marks[1]={...arrow,a:'page',end:'p:'+post.id};
  if(enabled)core.saveWallInk(b,teacher,x);
  const shot=courseSnapshot(b,teacher);
  const zip=await createCourseArchive(shot,async()=>{});const {manifest}=await openCourseArchive(zip);
  const next=buildCourseBoard(manifest,b,teacher,'f'.repeat(64),'新看板',when);
  if(!enabled){assert.equal(next.wallInk,undefined);continue}
  assert.equal(next.wallInk.marks.length,8);
  assert.equal(next.wallInk.marks[1].a,'page');
  assert.equal(next.wallInk.marks[1].end,'p:'+next.posts[0].id);
  assert.equal(next.wallInk.next,2);
 }
});
test('頁首和頁尾可存取，跨頁箭頭仍須檢查另一端的貼文權限',()=>{
 const b=board(),x={...emptyInk(),marks:[{...step,a:'page'},{...arrow,end:'page'},{...arrow,a:'page'}]};
 core.saveWallInk(b,teacher,x);
 assert.deepEqual(core.publicBoard(b,learner).wallInk.marks,x.marks);
 assert.deepEqual(projectInk(b.wallInk,{sections:[],posts:[]},false).marks,x.marks.slice(0,2));
 assert.throws(()=>cleanInk({...x,marks:[{...step,a:'page:fake'}]}));
});
