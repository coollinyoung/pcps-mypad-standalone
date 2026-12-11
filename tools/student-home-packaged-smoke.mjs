/** 隔離封裝驗收：虛構師生、暫存資料、正式封裝的 HTTPS 服務；不登入官方帳號。 */
import { _electron as electron, chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { Store, hash, randomId } from '../src/server/database.mjs';
import { BoardService } from '../src/server/boards.mjs';

const pkg=JSON.parse(fs.readFileSync('package.json'));
const executablePath=path.resolve(process.argv[2] || `release/win-unpacked/${pkg.productName}.exe`);
const root=fs.mkdtempSync(path.join(tmpdir(),'MyPad-student-home-package-'));
const directory=path.join(root,'data');
const owner={sub:'ntpc:packaged-teacher',name:'封裝測試教師',email:'teacher@example.test',authProvider:'ntpc'};
const student={sub:'ntpc:packaged-student',name:'封裝測試學生',email:'',authProvider:'ntpc'};
const token=randomId();
let store=new Store(directory), boards=new BoardService(store);
boards.initialize(owner);
store.setSetting('ntpcOnlySessionsV1',true);
const course=boards.call('', 'createBlankBoard',[{operationId:randomId(),title:'封裝學生課程一'}],owner,'https://127.0.0.1/');
const second=boards.call('', 'createBlankBoard',[{operationId:randomId(),title:'封裝學生課程二'}],owner,'https://127.0.0.1/');
for(const courseId of [course.boardId,second.boardId])
  boards.call(courseId,'joinClass',[store.board(courseId).meta.joinCode],student);
const attachmentBytes=Buffer.from('封裝與重新啟動後，教材保持一致。');
const attachment=boards.call(course.boardId,'uploadAttachment',[{id:randomId(),name:'教材.txt',mime:'text/plain',base64:attachmentBytes.toString('base64')}],owner);
boards.call(course.boardId,'submitPost',[{operationId:randomId(),title:'原有教材與貼文',body:'只用虛構測試資料',sectionId:store.board(course.boardId).data.sections[0].id,attachmentIds:[attachment.id]}],owner);
store.put('session',hash(token),{identity:student},600000);
const original=JSON.stringify(store.boards());
store.close();
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const launch=()=>electron.launch({executablePath,args:['--user-data-dir='+root,'--test-random-port','--manage'],env});
let app, browser;
let fingerprint, authorityHash, security;
const reports=[];
try {
  browser=await chromium.launch({channel:'chrome',headless:true});
  for(let round=0;round<2;round++) {
    app=await launch();
    const panel=await app.firstWindow();
    await panel.locator('#openBoard').waitFor();
    const state=await panel.evaluate(()=>window.desktop.state());
    assert.equal(state.version,pkg.version);
    assert.equal(await panel.evaluate(()=>typeof window.desktop.onUpdateProgress),'function');
    await panel.locator('[data-panel="updates"]').click();
    await panel.locator('#checkUpdate').click();
    await panel.getByText('目前已是最新正式版。',{exact:true}).waitFor();
    assert.equal(await panel.locator('#installUpdate').isVisible(),false);
    assert.equal(await panel.locator('#updateProgress').isVisible(),false);
    await panel.screenshot({path:`artifacts/packaged-update-status-${round}.png`});

    assert.equal(state.ready,true);
    assert.equal(state.dataDirectory,directory);
    assert.equal(state.boards,3);
    assert.match(state.localUrl,/^https:\/\/127\.0\.0\.1:/);
    const authority=fs.readFileSync(path.join(root,'tls/authority.json'));
    if(round===0){fingerprint=state.https.fingerprint;authorityHash=hash(authority);}
    else {assert.equal(state.https.fingerprint,fingerprint);assert.equal(hash(authority),authorityHash);}
    const health=await new Promise((resolve,reject)=>{
      https.get(new URL('health',state.localUrl),{ca:JSON.parse(authority).cert},res=>{
        let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve(JSON.parse(body)));
      }).on('error',reject);
    });
    assert.equal(health.ok,true);
    security=await app.evaluate(({app,BrowserWindow,safeStorage})=>{
      const prefs=BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {packaged:app.isPackaged,contextIsolation:prefs.contextIsolation,sandbox:prefs.sandbox,nodeIntegration:prefs.nodeIntegration,encryptionRoundtrip:safeStorage.decryptString(safeStorage.encryptString('synthetic'))==='synthetic'};
    });
    assert.deepEqual(security,{packaged:true,contextIsolation:true,sandbox:true,nodeIntegration:false,encryptionRoundtrip:true});
    // 僅獨立測試瀏覽器容許新建測試 CA；不修改 Windows 或教師裝置信任。
    const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:1000}});
    context.setDefaultTimeout(10000);
    await context.addInitScript(({token,student})=>{if(!sessionStorage.getItem('mypad:session'))sessionStorage.setItem('mypad:session',JSON.stringify({token,identity:student}));},{token,student});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(state.localUrl+'?view=home');
    await page.locator('#homeGrid .home-card').nth(1).waitFor();
    assert.equal(await page.locator('#homeTotal').innerText(),'2');
    assert.equal(await page.locator('#homeCreate').isVisible(),false);
    await page.reload();
    await page.getByRole('link',{name:'開啟看板：封裝學生課程一',exact:true}).click();
    await page.getByRole('heading',{name:'原有教材與貼文',exact:true}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'原有教材與貼文',exact:true}).waitFor();
    await page.locator('#teacherHomeButton').click();
    await page.waitForURL(url=>url.search==='?view=home');
    await page.reload();
    await page.locator('#homeGrid .home-card').nth(1).waitFor();
    assert.deepEqual(errors,[]);
    await page.screenshot({path:`artifacts/packaged-student-home-${round}.png`});
    await context.close();
    await app.evaluate(({app})=>{app.isQuitting=true;});await app.close();app=null;
    store=new Store(directory);
    assert.equal(JSON.stringify(store.boards()),original);
    assert.deepEqual(store.record('session',hash(token)).identity,student);
    assert.deepEqual(store.setting('owner'),owner);
    assert.deepEqual(store.readFile(store.board(course.boardId).data.assets.find(a=>a.id===attachment.id).fileId),attachmentBytes);
    store.close();
    reports.push({round:round+1,studentDashboard:2,homeReload:true,courseReload:true,originalCourseAndMembershipUnchanged:true,attachmentBytesUnchanged:true,sessionAndOwnerPreserved:true,httpsHealthWithOwnCa:true});
  }
  const result={version:pkg.version,passed:true,syntheticIdentity:true,realStudentLogin:false,productionDataTouched:false,installedViaNsis:false,packagedExecutable:true,security,httpsAuthorityPreserved:true,reports};
  fs.writeFileSync('artifacts/student-home-packaged-smoke.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} finally {
  if(app){await app.evaluate(({app})=>{app.isQuitting=true;}).catch(()=>{});await app.close().catch(()=>{});}
  await browser?.close();
}
