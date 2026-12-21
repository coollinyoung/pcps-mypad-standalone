import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as core from '../src/web/core.js';
import { courseSnapshot, buildCourseBoard } from '../src/web/course-package.js';
import { createCourseArchive, openCourseArchive } from '../src/web/course-archive.js';
import { mutateStickyNote, publicStickyBoard } from '../src/web/sticky-board.js';
import { STICKY_PALETTE, STICKY_LABELS, STICKY_COLORS } from '../src/web/sticky-layout.js';
import { VIVID, vividInk } from '../src/web/vivid-colors.js';
import { aiColors } from '../src/web/ai-format.js';
import { BACKGROUND_PRESETS, normalizeBackgroundTheme, backgroundHeadingStyle } from '../src/web/backgrounds.js';

const teacher = {sub:'test-owner', name:'教師'};
const now = '2026-12-21T03:10:00Z';
const uid = () => randomBytes(32).toString('hex');
const options = (type) => BACKGROUND_PRESETS[type].filter(p => p.vivid);
function contrast(a,b) {
  const luminance = rgb => rgb.slice(1).match(/../g).reduce((v,hex,i) => {
    const c = parseInt(hex,16)/255;
    return v + [0.2126,0.7152,0.0722][i]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
  },0);
  const [lo,hi] = [luminance(a),luminance(b)].sort((a,b)=>a-b);
  return (hi+0.05)/(lo+0.05);
}

test('六款鮮豔色票在布景、貼文、便利貼及匯入工具一致，保留舊色', () => {
  assert.equal(VIVID.length,6);
  assert.equal(new Set(VIVID.map(x=>x.color)).size,6);
  assert.deepEqual(STICKY_COLORS.slice(0,6),['yellow','pink','blue','green','purple','orange']);
  assert.equal(STICKY_PALETTE.yellow,'#fff0ad');
  assert.equal(core.COLORS[0],'ink');
  assert.equal(core.COLORS.length,13);
  assert.equal(STICKY_COLORS.length,12);
  for (const {id,name,color} of VIVID) {
    assert.ok(core.COLORS.includes(id) && STICKY_COLORS.includes(id));
    assert.equal(aiColors[id],name);
    assert.equal(STICKY_LABELS[id],name);
    assert.equal(STICKY_PALETTE[id],color);
    assert.ok(options('solid').some(p=>p.name===name && p.color===color));
    assert.ok(contrast(color,vividInk)>=4.5);
  }
});

test('純色與漸層的標題及副標題在整條色帶上都有對比，拒絕未知漸層', () => {
  assert.equal(normalizeBackgroundTheme({type:'gradient',preset:'pop-bad'}),null);
  for (const type of ['solid','gradient']) {
    assert.equal(options(type).length,6);
    for (const p of options(type)) {
      const theme=type==='solid'?{type,color:p.color}:{type,preset:p.id};
      assert.deepEqual(normalizeBackgroundTheme(theme),theme);
      const ink=backgroundHeadingStyle(theme);
      const colors=type==='solid'?[p.color,p.color]:p.image.match(/#[a-f0-9]{6}/g);
      for (let i=1;i<colors.length;i++) for (let n=0;n<=100;n++) {
        const tint='#'+[1,3,5].map(k=>{
          const at=j=>parseInt(colors[j].slice(k,k+2),16);
          return Math.round(at(i-1)+(at(i)-at(i-1))*n/100).toString(16).padStart(2,'0');
        }).join('');
        for (const key of ['--board-heading-color','--board-heading-muted'])
          assert.ok(contrast(tint,ink[key])>=4.5,p.name+' '+tint);
      }
    }
  }
});

test('鮮豔布景和六色貼文、便利貼可通過實際課程 ZIP 匯出及還原', async () => {
  const b=core.createBoard(teacher,now);
  b.backgroundTheme={type:'gradient',preset:'pop-space'};
  for (const {id,name} of VIVID) {
    const post=core.submitPost(b,teacher,{operationId:uid(),title:name,body:'',sectionId:'share',color:id,whiteboardEnabled:true},now).post;
    const data={operationId:uid(),postId:post.id,kind:'add',x:40,y:50,width:320,height:280,body:name,color:id};
    mutateStickyNote(b,teacher,data,now);
    assert.equal(publicStickyBoard(b,teacher,post.id).notes[0].color,id);
    assert.throws(()=>mutateStickyNote(b,teacher,{...data,operationId:uid(),color:'unknown'},now));
  }
  const zip=await createCourseArchive(courseSnapshot(b,teacher),async()=>{});
  const {manifest}=await openCourseArchive(zip);
  const restored=buildCourseBoard(manifest,b,teacher,uid(),'匯入',now);
  assert.deepEqual(restored.backgroundTheme,b.backgroundTheme);
  for (const {id,name} of VIVID) {
    const post=restored.posts.find(p=>p.title===name);
    assert.equal(post.color,id);
    assert.equal(post.stickyNotes[0].color,id);
  }
});