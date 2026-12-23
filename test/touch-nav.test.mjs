import test from 'node:test';
import assert from 'node:assert/strict';
import {setupBoardScroll} from '../src/web/board-scroll.js';

test('觸控大屏分區捲動、雙三指橫移及換指與取消', (t) => {
  const board = new EventTarget();
  Object.assign(board, {scrollLeft: 0, scrollWidth: 1800, clientWidth: 800, dataset:{layout:'columns'}});
  const track = Object.assign(new EventTarget(), {scrollLeft:0, clientWidth:800});
  const cards = {scrollHeight:500, clientHeight:200, scrollTop:0};
  board.closest = (selector) => selector === '.column' ? {querySelector:()=>cards} : null;
  let y = 0;
  const win = Object.assign(new EventTarget(), {scrollBy:(_, d)=>{y+=d;}, innerHeight:600});
  const mocks = {window:win, document:{documentElement:{clientWidth:800}}, ResizeObserver:class { observe(){} }};
  for (const [key,val] of Object.entries(mocks)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value:val, configurable:true});
    t.after(()=>prior ? Object.defineProperty(globalThis,key,prior) : delete globalThis[key]);
  }
  setupBoardScroll({board, track, dock:{}, spacer:{}, previous:{}, next:{}});
  const wheel = (clientX,opts={}) => board.dispatchEvent(Object.assign(new Event('wheel',{cancelable:true}), {clientX,deltaY:2,deltaMode:1,...opts}));
  assert.equal(wheel(300),false);
  assert.deepEqual([y,cards.scrollTop],[0,32]);
  assert.equal(wheel(780),false);
  assert.deepEqual([y,cards.scrollTop],[32,32]);
  assert.equal(wheel(300,{ctrlKey:true}),true);
  const touch = (type,id,x) => (type==='up'||type==='cancel'?win:board).dispatchEvent(
    Object.assign(new Event('pointer'+type,{cancelable:true}),{pointerType:'touch',pointerId:id,clientX:x}));
  touch('down',1,400);
  touch('move',1,395);
  assert.equal(board.scrollLeft,0);
  touch('down',2,500);
  touch('move',1,355);
  touch('move',2,460);
  assert.equal(board.scrollLeft,40);
  touch('down',3,600);
  assert.equal(board.scrollLeft,40);
  touch('move',3,540);
  assert.equal(board.scrollLeft,60);
  touch('up',1);
  touch('cancel',2);
  touch('move',3,120);
  touch('up',3);
  assert.equal(track.scrollLeft,60);
  board.dataset.layout = 'map';
  assert.equal(wheel(300),true);
});
