import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/web/core.js';
import {usage, MEDIA_BYTES as GB, BOARD_BYTES} from '../src/web/media-policy.js';
import {createCourseArchive,openCourseArchive} from '../src/web/course-archive.js';
import {courseSnapshot,buildCourseBoard,validateCourse} from '../src/web/course-package.js';

const teacher={sub:'teacher',email:'teacher@example.test',name:'老師'};
const learner={sub:'student',email:'learner@example.test',name:'學生'};
const file={id:'a'.repeat(64),name:'教學.mp4',mime:'video/mp4',size:GB};
const audio={...file,id:'b'.repeat(64),name:'朗讀.mp3',mime:'audio/mpeg'};
const when='2026-12-19T12:00:00.000Z';
const code=c=>e=>e.code===c;
test('影音單檔邊界、一般檔案原限制與內容檢查',()=>{
  for(const item of [file,audio]){
    assert.equal(core.fileMetadata(item).size,GB);
    assert.throws(()=>core.fileMetadata({...item,size:GB+1}),code('FILE_SIZE'));
    assert.throws(()=>core.checkHeader(item,[1,2,3,4]),code('INVALID_FILE'));
  }
  assert.throws(()=>core.fileMetadata({...file,name:'a.pdf',mime:'application/pdf'}),code('FILE_SIZE'));
  core.checkHeader(file,Buffer.from('0000ftypisom'));
  core.checkHeader(audio,Buffer.from('ID3x'));
  assert.throws(()=>core.checkHeader(file,Buffer.from('ID3x')),code('INVALID_FILE'));
});
test('舊看板影音權限、學生播放與下載分離、教師可關閉自己的上傳',()=>{
  const b=core.createBoard(teacher,when);
  core.joinBoard(b,learner,when);
  core.checkMedia(b,teacher,file);
  core.readMedia(b,learner,audio,true);
  assert.throws(()=>core.readMedia(b,learner,file,false),code('FORBIDDEN'));
  assert.throws(()=>core.checkMedia(b,learner,file),code('FEATURE_DISABLED'));
  assert.equal(core.publicBoard(b,learner).storage,undefined);
  for(const key of ['studentMedia','studentMediaDownload','teacherMedia']){
    const option={operationId:'media-setting-'+key,baseRevision:1,key,enabled:key!=='teacherMedia'};
    assert.throws(()=>core.setBoardSetting(b,learner,option),code('FORBIDDEN'));
    core.setBoardSetting(b,teacher,option);
  }
  core.checkMedia(b,learner,audio);
  core.readMedia(b,learner,file,false);
  assert.throws(()=>core.checkMedia(b,teacher,file),code('FEATURE_DISABLED'));
});
test('3 GB 含未完成與背景，重送不重算且不得誤清使用中的檔案',()=>{
  const b=core.createBoard(teacher,when);
  b.assets=[file,{...audio,status:'uploading'},{...file,id:'c',name:'bg.png',mime:'image/png',size:10}];
  b.backgroundId='c';
  core.checkMedia(b,teacher,{...file,size:GB-10},true);
  assert.throws(()=>core.checkMedia(b,teacher,file,true),code('BOARD_FULL'));
  core.checkMedia(b,teacher,file,false);
  assert.equal(usage(b).used,2*GB+10);
  assert.equal(BOARD_BYTES,3*GB);
  assert.throws(()=>core.manageStorage(b,learner,{}),code('FORBIDDEN'));
  assert.throws(()=>core.manageStorage(b,teacher,{remove:'c',size:10}),code('CONFLICT'));
  assert.equal(core.manageStorage(b,teacher,{remove:audio.id,size:GB}).used,GB+10);
});
test('影音課程 ZIP 可完整來回，保留權限，舊版缺欄位採安全預設',async()=>{
  const b=core.createBoard(teacher,when);
  const parts=[Buffer.from('0000ftypisom'),Buffer.from('ID3x')];
  b.assets=[file,audio].map((f,i)=>({...f,size:parts[i].length,status:'ready',ownerSub:teacher.sub,source:'upload'}));
  core.submitPost(b,teacher,{operationId:'post-media-01234567',sectionId:'share',title:'課程影音',body:'朗讀',attachmentIds:[file.id,audio.id]},when);
  b.interactions={studentMedia:true};
  const shot=courseSnapshot(b,teacher);
  const zip=await createCourseArchive(shot,async id=>parts[id===file.id?0:1]);
  const {manifest,blobs}=await openCourseArchive(zip);
  assert.equal(blobs.size,2);
  for(const [i,f] of manifest.files.entries())assert.deepEqual(Buffer.from(await blobs.get(f.key).arrayBuffer()),parts[i]);
  const next=buildCourseBoard(manifest,b,teacher,'f'.repeat(64),'新看板',when);
  assert.equal(next.posts[0].attachments.length,2);
  assert.equal(next.interactions.studentMedia,true);
  for(const k of ['teacherMedia','studentMedia','studentMediaDownload'])delete manifest.interactions[k];
  const legacy=validateCourse(manifest);
  assert.equal(legacy.interactions.teacherMedia,true);
  assert.equal(legacy.interactions.studentMedia,false);
  assert.equal(legacy.interactions.studentMediaDownload,false);
});
