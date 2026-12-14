import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { commentLinks, hasPreviewLink } from '../src/web/link-preview.js';
import { setupPreviews } from '../src/web/link-preview-client.js';
const url = 'https://example.com/course';
const body = '資料（' + url + '#a），重看：' + url + '#b。\n也可參考 www.example.com/課程！';
test('comment URLs keep punctuation, fragments and newlines; one preview per destination', () => {
  const a = commentLinks(body);
  assert.deepEqual(a.map(x => x.label), [url + '#a', url + '#b', 'www.example.com/課程']);
  assert.deepEqual(a.map(x => x.preview), [url, null, 'https://www.example.com/課程']);
  for (const part of a) assert.equal(body.slice(part.start, part.start + part.label.length),part.label);
  assert.equal(commentLinks('(https://example.com/Wiki_(title)).')[0].href, 'https://example.com/Wiki_(title)');
  assert.deepEqual(commentLinks('a@www.example.com javascript:alert(1) https://u:p@example.com/a'), []);
  assert.equal(commentLinks('http://localhost:3000/')[0].preview,null);
  const many = commentLinks(Array.from({length:10},(_,i)=>url+i).join(' '));
  assert.equal(many.length,10);
  assert.equal(many.filter(x=>x.preview).length,8);
});
test('comment preview is bound to the saved active comment, never a deleted ancestor', () => {
  const p = {status:'published',comments:[{id:'a',body,deletedAt:'now'},{id:'b',parentId:'a',body}]};
  assert.equal(hasPreviewLink(p,url,'a'),false);
  assert.equal(hasPreviewLink(p,url,'b'),true);
  assert.equal(hasPreviewLink(p,url),false);
  assert.equal(hasPreviewLink(p,url+'2','b'),false);
  p.comments[1].body = '已更改';
  assert.equal(hasPreviewLink(p,url,'b'),false);
});
test('comment rendering is lazy and safely retains clickable text when preview lookup fails', async t => {
  const w = new Window(), calls = [], previous = [globalThis.document, globalThis.IntersectionObserver];
  globalThis.document = w.document;
  globalThis.IntersectionObserver = class { observe(){} disconnect(){} };
  t.after(() => { [globalThis.document,globalThis.IntersectionObserver] = previous; w.close(); });
  const state = {token:'user',board:{id:'one'}};
  const ui = setupPreviews({ context:()=>state, api:async (...args)=>{
    calls.push(args);
    if (args[3] === url) return { title:'<b>網頁</b>',image:'javascript:alert(1)' };
    throw Error('offline');
  }});
  ui.reset();
  const p = document.createElement('p'), text = '<img src=x> '+body;
  const cards = ui.comment({id:'post'}, {id:'reply',body:text},p);
  document.body.append(p,...cards);
  assert.equal(calls.length,0);
  assert.equal(p.textContent,text);
  assert.equal(p.querySelectorAll('a').length,3);
  assert.equal(cards.length,2);
  assert.equal(cards[0].href,url+'#a');
  for (const a of document.querySelectorAll('a')) {
    assert.equal(a.target,'_blank'); assert.equal(a.rel,'noopener noreferrer');
  }
  await Promise.all(cards.map(card=>card.loadPreview()));
  assert.deepEqual(calls[0],['getLinkPreview','user','post',url,'reply']);
  assert.equal(cards[0].querySelector('strong').textContent,'<b>網頁</b>');
  assert.equal(document.querySelector('b,img,script'),null);
  assert.ok(cards[1].href.includes('www.example.com'));
});

import {fixture,post,teacher,student,operation,png} from './helpers.mjs';
import { LinkPreviews } from '../src/server/link-preview.mjs';
test('stored reply URL is rechecked after edits and deletion, including for members', t => {
  const {call}=fixture(t),postId=post(call).id,root=operation(),commentId=operation();
  call('addComment',[{postId,operationId:root,body:'原文'}],teacher);
  call('addComment',[{postId,operationId:commentId,parentId:root,body}],student);
  const preview=(link,id=commentId,user=teacher)=>call('getLinkPreview',[postId,link,id],user);
  assert.equal(preview(url),url);
  assert.throws(()=>preview(url,root));
  assert.throws(()=>preview(url,commentId,{sub:'outsider'}));
  call('updateComment',[{postId,commentId,baseRevision:1,body:url+'2',operationId:operation()}],student);
  assert.throws(()=>preview(url));
  assert.equal(preview(url+'2'),url+'2');
  call('deleteComment',[{postId,commentId,baseRevision:2,operationId:operation()}],teacher);
  assert.throws(()=>preview(url+'2'));
});
test('thumbnail service recognizes direct images and YouTube covers, rejecting non-raster data', async () => {
  const calls=[];
  const service=new LinkPreviews(async u=>{
    calls.push(u);
    return {status:200,type:'image/png',bytes:u.endsWith('bad')?Buffer.from('text'):png};
  });
  assert.match((await service.get(url+'.png')).image,/^data:image\/png;base64,/);
  assert.match((await service.get('https://youtu.be/M7lc1UVf-VE')).image,/^data:image\/png;base64,/);
  assert.equal(calls[1],'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg');
  assert.equal((await service.get(url+'bad')).image,null);
});
