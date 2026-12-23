import test from 'node:test';
import assert from 'node:assert/strict';
import { figureLabels, emptyInk, cleanInk, projectInk, packInk, unpackInk } from '../src/web/wall-ink.js';
import { portableSketch, copySketch, sketchBounds } from '../src/web/sketch-board.js';
const marks = Object.keys(figureLabels).map(figure => ({
 type:'figure', figure, c:'#1c64d6', w:4.5, a:'', points:[[-130,34],[90,200]]
}));
const ink = {...emptyInk(),marks};
test('INK-03 幾何與文具圖形逐款往返，舊筆跡與六款圖章保留',()=>{
 assert.equal(new Set(Object.values(figureLabels)).size,19);
 const old=Array.from({length:6},(_,badge)=>({type:'stamp',badge,w:62,a:'',points:[[20,50]]}));
 old.push({type:'pen',a:'',points:[[1,2]],w:8,c:'#152f42'});
 const all={...ink,marks:[...marks,...old]};
 assert.deepEqual(cleanInk(JSON.parse(JSON.stringify(all))),all);
 assert.deepEqual(projectInk(all,{sections:[],posts:[]},false).marks,all.marks);
 assert.deepEqual(projectInk({...all,visible:false},{sections:[],posts:[]},false).marks,[]);
});
test('INK-03 拒絕未知代號、外部圖案、錯誤座標、顏色與筆寬',()=>{
 for(const extra of [{figure:'__proto__'},{figure:'constructor'},{figure:'<svg>'},{figure:1},
  {points:[[2,2]]},{points:[[1,2],[1,3]]},{points:[[0,0],[1e9,2]]},{w:600},{c:'url(test)'}]){
  assert.throws(()=>cleanInk({...ink,marks:[{...marks[0],...extra}]}),{code:'INVALID_INPUT'});
 }
});
test('COL-05 圖形延伸到框外仍保留，移轉、複製與單板還原不變形',()=>{
 const sketch={height:750,marks};
 assert.deepEqual(portableSketch(sketch),sketch);
 assert.deepEqual(portableSketch(copySketch(sketch)),sketch);
 assert.ok(sketchBounds(sketch)[0]<-130);
 const course=packInk({wallInk:ink,sections:[],posts:[]});
 assert.deepEqual(unpackInk(course,[],[]).marks,marks);
});

import {createBoard, joinBoard, saveWallInk, setBoardSetting} from '../src/web/core.js';

const line = {type:'line', w:4.5, c:'#1c64d6', a:'', end:'', points:[[-15,40],[220,40]]};
test('INK-03 直線只存兩端，水平、垂直與跨貼文直線皆可還原，隱藏端點不可見', () => {
  for (const points of [line.points,[[12,50],[12,-40]],[[0,0],[50,85]]]) {
    const m={...line,points},data={...emptyInk(),marks:[m]};
    assert.deepEqual(unpackInk(packInk({wallInk:data,posts:[],sections:[]}),[],[]).marks,[m]);
    assert.deepEqual(portableSketch({height:750,marks:[m]}).marks,[m]);
  }
  assert.deepEqual(projectInk({...emptyInk(),marks:[{...line,end:'p:hidden'}]},{posts:[],sections:[]},false).marks,[]);
  for(const points of [[[1,2]],[[1,2],[1,2]],[[1,2],[3,4],[5,6]]])
    assert.throws(()=>cleanInk({...emptyInk(),marks:[{...line,points}]}),{code:'INVALID_INPUT'});
});
function room(){
  const t={sub:'teacher',name:'測試教師'},m={sub:'member',name:'測試成員'};
  const now=new Date().toISOString(),b=createBoard(t,now);
  joinBoard(b,m,now);
  setBoardSetting(b,t,{key:'sketchBoard',enabled:true,baseRevision:1,operationId:'setwhiteboard-view-1'});
  const {postId}=saveWallInk(b,t,{sketchAction:'create',operationId:'mock-isolated-post-1',sectionId:'share',title:'矩形測試',height:750,mode:'class',marks:[line],settingRevision:2});
  const action=(user,id,extra)=>saveWallInk(b,user,{operationId:'isolated-mark-test-'+id,postId,epoch:1,settingRevision:2,...extra});
  for(const n of [1,2,3])action(m,n,{sketchAction:'append',mark:line});
  return {t,m,b,action,sketch:b.posts[0].sketch};
}
test('COL-05 框選整批驗權，不得混入他人筆跡，無效選取不得清空',()=>{
  const {m,action,sketch}=room();
  const all=sketch.marks.map(x=>x.id);
  assert.throws(()=>action(m,4,{sketchAction:'erase',markIds:all}),{code:'FORBIDDEN'});
  for(const markIds of [[],[''],null,Array(801).fill(all[1])])
    assert.throws(()=>action(m,5,{sketchAction:'erase',markIds}),{code:'INVALID_INPUT'});
  assert.deepEqual(sketch.marks.map(x=>x.id),all);
});
test('COL-05 只移除指定筆跡，保留同時新增內容，重送不重複，教師可跨作者框選',()=>{
  const {m,t,action,sketch}=room();
  const all=sketch.marks.map(x=>x.id);
  const op={sketchAction:'erase',markIds:all.slice(1,3)};
  const rev=sketch.rev;
  assert.ok(action(m,4,op).saved);
  assert.equal(action(m,4,op).saved,false);
  assert.equal(sketch.rev,rev+1);
  assert.deepEqual(sketch.marks.map(x=>x.id),[all[0],all[3]]);
  assert.ok(action(t,5,{sketchAction:'erase',markIds:all}).saved);
  assert.equal(sketch.marks.length,0);
});
