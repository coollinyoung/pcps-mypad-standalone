import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBoard,saveWallInk,joinBoard,publicBoard} from '../src/web/core.js';
import {emptyInk,joinInk} from '../src/web/wall-ink.js';
import {createModelSession,testFailure} from '../src/web/model-key.js';
import {choices,lastCopy} from '../src/web/class-tools.js';

const owner={sub:'t',name:'Teacher',email:'a@example.test'};
const peer={sub:'c',name:'Co',email:'b@example.test'};
const student={sub:'s',name:'Student',email:'s@example.test'};
const mark=id=>({type:'pen',w:4.5,c:'#df3946',a:'page',points:[[3,9]],strokeId:'ink-'+id.repeat(24)});
test('B01/B02 只提示已確認的備份時間，超過七天提醒',()=>{
  const now=Date.now();
  assert.match(lastCopy(null),/尚無/);
  assert.match(lastCopy(now-604800001,now),/超過/);
  assert.match(lastCopy(now-604800000,now),/最近成功/);
});
test('B04 兩位教師同版落筆、失聯重送、檢查圖層、學生不可變更或看見作者代號',()=>{
  const b=createBoard(owner,new Date().toISOString());joinBoard(b,student,new Date().toISOString());b.coTeachers=[peer];
  const first={...emptyInk(),marks:[{...mark('a'),layer:9,at:15}]};
  const second={...emptyInk(),marks:[mark('b')]};
  const saved=saveWallInk(b,owner,first);
  assert.equal(saved.wallInk.marks[0].layer,0);
  const conflict=saveWallInk(b,peer,second);
  assert.equal(conflict.conflict,true);
  const result=joinInk(emptyInk(),second,conflict.wallInk);
  assert.equal(result.theirs.length,1);
  const both=saveWallInk(b,peer,result.merged).wallInk;
  assert.deepEqual(both.marks.map(m=>m.layer),[0,1]);
  assert.equal(joinInk(emptyInk(),second,both).changed,false);
  const view=publicBoard(b,student).wallInk;
  assert.equal(view.marks.length,2);
  assert.equal('strokeId' in view.marks[1],false);
  assert.throws(()=>saveWallInk(b,student,both),{code:'FORBIDDEN'});
  const current=saveWallInk(b,peer,{...both,marks:result.theirs}).wallInk;
  assert.deepEqual(current.marks,[saved.wallInk.marks[0]]);
  assert.equal(joinInk(both,both,current),null);
  assert.equal(joinInk(emptyInk(),first,{...current,visible:false}),null);
});
test('B05 僅合成短文測試，切換看板後清除，原始錯誤不出現在提示',async()=>{
  const session=createModelSession(),ctx={token:'test',subject:'owner',boardId:'demo',board:{role:'teacher',posts:['private-example']}};
  for(const provider of ['gemini','openai']){
    assert.ok(session.apply(ctx,provider,'synthetic-only'));
    let count=0;
    await session.probe(ctx,provider,'test-model',async(method,token,request)=>{
      count++;assert.equal(method,'aiAssistant');assert.equal(request.provider,provider);
      assert.equal(request.count,1);assert.equal(request.sectionCount,0);
      assert.ok(!JSON.stringify(request).includes('private-example'));
    });
    assert.equal(count,1);assert.equal(session.tested(ctx,provider).model,'test-model');
    assert.equal(session.tested({...ctx,boardId:'different'},provider),undefined);
  }
  for(const [input,pattern] of [['401',/金鑰/],['403',/權限/],['額度',/額度/],['429',/限流/],['逾時',/網路/]]){
    const msg=testFailure(new Error(input+' raw-secret'));assert.match(msg,pattern);assert.doesNotMatch(msg,/raw-secret/);
  }
});
test('B06 僅還原已知工具、不重複、最近使用最多四項',()=>{
  const prefs=choices({pins:['wallInkButton','other','wallInkButton'],order:['menuNewPost'],mode:'基礎',recent:choices().order});
  assert.deepEqual(prefs.pins,['wallInkButton']);assert.equal(prefs.order[0],'menuNewPost');
  assert.equal(prefs.mode,'基礎');assert.equal(prefs.recent.length,4);
  assert.deepEqual(choices({mode:'other',order:1}),choices());
});
