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
