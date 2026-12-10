import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Window} from 'happy-dom';
import {setupLottery} from '../src/web/lottery-client.js';
import * as core from '../src/web/core.js';
import * as lottery from '../src/web/lottery.js';
const teacher={sub:'teacher',name:'老師'},student={sub:'a',name:'學生甲'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t,{joined=true}={}) {
 const win=new Window();globalThis.window=win;globalThis.document=win.document;
 globalThis.matchMedia=()=>({matches:true});
 document.body.innerHTML=readFileSync(new URL('../src/web/Index.html',import.meta.url),'utf8').split('<body>')[1].split('<script>')[0];
 win.HTMLCanvasElement.prototype.getContext=()=>new Proxy({}, {get:()=>()=>{}});
 for(const dialog of document.querySelectorAll('dialog')){dialog.showModal=function(){this.open=true;};dialog.close=function(){this.open=false;};}
 const b=core.createBoard(teacher,'now');if(joined)core.joinBoard(b,student,'now');
 let serial=0,identity=teacher,role='teacher';const storage=new Map(),calls=[];
 const $=id=>document.getElementById(id);
 const api=async(name,token,input)=>{calls.push(name);if(name==='getLotteryState')return lottery.getLotteryState(b,identity);
  const result=lottery[name](b,identity,input,new Date().toISOString(),()=>0);
  return {saved:true,state:lottery.getLotteryState(b,identity),result:result.result};};
 const ui=setupLottery({api,context:()=>({identity,role,token:'test',board:b}),id:()=>('operation-'+(++serial)).padEnd(24,'0'),store:{get:k=>storage.get(k),set:(k,v)=>storage.set(k,v)},handle(){}});
 t.after(()=>win.happyDOM.abort());
 return {b,$,storage,calls,ui,asStudent(){identity=student;role='student';}};
}
test('lottery UI automatically loads joined students as a draft and draws only after saving',async t=>{
 const f=fixture(t);await f.$('lotteryButton').onclick();
 assert.equal(f.$('lotteryNames').value,'學生甲');assert.equal(f.$('lotteryJoinedSummary').textContent,'已加入課程學生（1 位）');
 assert.equal(f.$('lotteryJoinedList').textContent,'學生甲');assert.equal(f.$('lotteryStart').disabled,true);assert.equal(f.b.lottery,undefined);
 f.$('saveLottery').onclick();await tick();assert.equal(f.$('lotteryStart').disabled,false);
 await f.$('lotteryStart').onclick();assert.equal(f.$('lotteryWinner').textContent,'學生甲');assert.equal(f.b.lottery.history.length,1);
 f.$('closeLottery').onclick();await f.$('lotteryButton').onclick();assert.equal(f.$('lotteryNames').value,'學生甲');assert.equal(f.b.lottery.history.length,1);
});
test('joined roster refresh preserves saved custom names and results until teacher saves the new draft',async t=>{
 const f=fixture(t,{joined:false});
 lottery.saveLotterySettings(f.b,teacher,{operationId:'saved-custom-roster1',baseRevision:0,names:['手動姓名'],withoutReplacement:true});
 lottery.drawLottery(f.b,teacher,{operationId:'saved-custom-draw01',baseRevision:1,style:'ring'},'now',()=>0);
 await f.$('lotteryButton').onclick();assert.equal(f.$('lotteryNames').value,'手動姓名');
 const before=JSON.stringify(f.b.lottery);await f.$('loadJoinedLotteryNames').onclick();assert.equal(f.$('lotteryNames').value,'手動姓名');assert.equal(JSON.stringify(f.b.lottery),before);
 core.joinBoard(f.b,student,'now');await f.$('loadJoinedLotteryNames').onclick();assert.equal(f.$('lotteryNames').value,'學生甲');assert.equal(JSON.stringify(f.b.lottery),before);
 assert.equal(f.$('lotteryDraftNotice').hidden,false);f.$('saveLottery').onclick();await tick();assert.equal(f.b.lottery.round,2);assert.equal(f.b.lottery.history[0].label,'手動姓名');
});
test('unjoined course has clear empty state; unsaved manual edits survive reopening and students cannot open management',async t=>{
 const f=fixture(t,{joined:false});await f.$('lotteryButton').onclick();assert.equal(f.$('lotteryJoinedEmpty').hidden,false);assert.equal(f.$('lotteryNames').value,'');
 f.$('lotteryNames').value='自訂草稿';f.$('lotteryNames').oninput();f.$('closeLottery').onclick();core.joinBoard(f.b,student,'now');await f.$('lotteryButton').onclick();assert.equal(f.$('lotteryNames').value,'自訂草稿');
 f.ui.reset();f.asStudent();const count=f.calls.length;await f.$('lotteryButton').onclick();assert.equal(f.$('lotteryDialog').open,false);assert.equal(f.calls.length,count);
});
