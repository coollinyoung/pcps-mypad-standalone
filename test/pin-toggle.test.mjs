import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {setupPostHighlights} from '../src/web/post-highlights-client.js';
import {sectionPosts, finishLayout, layoutCard} from '../src/web/board-layout.js';
import {orderedVisiblePosts} from '../src/web/post-viewer.js';
const post={id:'a',sectionId:'1',title:'公告',highlightRevision:4};
async function withCard(check) {
  const w=new Window();
  globalThis.document=w.document;
  try {
    let board={role:'teacher',posts:[post]}, count=0;
    const calls=[];
    const ui=setupPostHighlights({
      context:()=>({token:'t',board}), id:()=>String(++count), tell(){}, handle(){},
      render(){}, refresh:async()=>{}, apply:b=>{board=b;},
      api:async(method,token,input)=>{
        assert.equal(method,'setPostHighlight');
        calls.push(input);
        return {saved:true,board:{...board,posts:[{...post,pinned:input.value,highlightRevision:input.baseRevision+1}]}};
      },
    });
    const draw=(opts={})=>{
      Object.assign(board,opts);
      const card=document.createElement('article');
      card.className='card';
      card.innerHTML='<h3>公告</h3>';
      ui.decorate(card,board.posts[0]);
      return card;
    };
    await check({draw,calls});
  } finally {await w.happyDOM.abort();delete globalThis.document;}
}
test('teacher can click the pushpin twice without opening the card, changing the right revision once per save',()=>withCard(async({draw,calls})=>{
  const first=draw(), pin=first.querySelector('.post-pin-toggle');
  assert.equal(pin.getAttribute('aria-pressed'),'false');
  assert.equal(pin.getAttribute('aria-label'),'置頂：公告');
  let opened=false; first.onclick=()=>{opened=true;};
  pin.click();pin.click();
  assert(!opened);assert(draw().querySelector('.post-pin-toggle').disabled);
  await new Promise(r=>setTimeout(r,0));
  const active=draw().querySelector('.post-pin-toggle');
  assert.equal(active.title,'解除置頂');
  assert.equal(active.getAttribute('aria-pressed'),'true');
  active.click();await new Promise(r=>setTimeout(r,0));
  assert.equal(draw().querySelector('.pin-badge'),null);
  assert.deepEqual(calls.map(x=>[x.postId,x.kind,x.value,x.baseRevision]),[['a','pinned',true,4],['a','pinned',false,5]]);
}));
test('students and student previews see only the pin status',()=>withCard(({draw})=>{
  for (const role of ['student','teacher']) {
    const card=draw({role,studentView:role==='teacher',posts:[{...post,pinned:true}]});
    assert(card.querySelector('.pin-badge'));assert(!card.querySelector('.post-pin-toggle,.post-highlight-control'));
  }
}));
test('table title holds the toggle and wall merges pinned posts across sections in reader order',()=>withCard(({draw})=>{
  const card=draw();layoutCard('table',card,{},post);
  assert(card.children[1].querySelector('.post-pin-toggle'));
  const wall=document.createElement('div');
  wall.innerHTML='<div class="column"><div class="cards"><article class="card" data-pinned="false">A</article></div></div><div class="column"><div class="cards"><article class="card" data-pinned="true">B</article></div></div>';
  finishLayout(wall,'wall');
  assert.equal(wall.querySelector('.wall-posts').textContent,'BA');
  const board={appearance:{boardLayout:'wall'},sections:[{id:'1'},{id:'2'}],posts:[post,{id:'b',sectionId:'2',pinned:true}]};
  assert.deepEqual(orderedVisiblePosts(board).map(x=>x.id),['b','a']);
}));
test('manual order of pins survives all five layouts, timeline unpins return to time order',()=>{
  const posts=[{...post,createdAt:'2026-01-02'},{...post,id:'d',pinned:true,createdAt:'2026-01-04'},{...post,id:'c',pinned:true,createdAt:'2026-01-03'},{...post,id:'b',createdAt:'2026-01-01'}];
  for (const layout of ['columns','wall','timeline','table','map'])
    assert.deepEqual(sectionPosts(posts,'1',layout).slice(0,2).map(x=>x.id),['d','c']);
  posts[1].pinned=false;
  assert.deepEqual(sectionPosts(posts,'1','timeline').map(x=>x.id),['c','b','a','d']);
  assert.deepEqual(posts.map(x=>x.id),['a','d','c','b']);
});
