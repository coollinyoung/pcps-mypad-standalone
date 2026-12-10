/** 原生舊帳號轉換的打包驗證。只有虛構資料；不代表新北官方真人授權。 */
import {_electron} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {Store,hash,randomId} from '../src/server/database.mjs';
import {BoardService} from '../src/server/boards.mjs';
import {IdentityLinks} from '../src/server/identity-links.mjs';
import {prepareBackupZip,discardStage} from '../src/server/backup-archive.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'MyPad-native-migration-'));
const data=path.join(root,'data');
const owner={sub:'legacy-test-teacher',name:'原測試老師',email:'teacher@example.test'};
const store=new Store(data),boards=new BoardService(store);
boards.initialize(owner);
const file=boards.call('','uploadAttachment',[{id:randomId(),name:'原教材.txt',mime:'text/plain',base64:Buffer.from('原教材完整保留').toString('base64')}],owner);
boards.call('','submitPost',[{operationId:randomId(),title:'原課程作品',body:'不要改寫作者',sectionId:'share',attachmentIds:[file.id]}],owner);
const original=JSON.stringify(store.boards());
store.close();
const executablePath=path.resolve(process.argv[2]||'release-ntpc-only/candidate/win-unpacked/PCPS MyPad.exe');
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await _electron.launch({executablePath,args:['--user-data-dir='+root,'--test-random-port','--manage'],env});
try {
 const page=await app.firstWindow();await page.locator('#openBoard').waitFor();
 const state=await page.evaluate(()=>window.desktop.state());
 assert.equal(state.migrationCandidates.length,1);
 const cap=await page.evaluate(sub=>window.desktop.prepareMigration(sub),owner.sub);
 assert.ok(new URL(cap.url).hash.includes('ntpcSetup='));
 // 此測試只驗原生確認與備份，官方驗簽與 handoff 由 ntpc-auth.test.mjs 另行驗證。
 const clone=new Store(data),id=hash(randomId());
 const external={provider:'ntpc',subject:'https://openid.ntpc.edu.tw/native-test-only',profile:{name:'新北測試老師',email:'',school:'模擬學校',affiliations:[{role:'教師'}]}};
 clone.put('ntpc-migration-confirm',id,{sub:owner.sub,external},600000);
 await app.evaluate(({dialog})=>{
   globalThis.migrationConfirmed=false;globalThis.lastMigrationDialog=null;
   dialog.showMessageBox=async (_window,opts)=>{globalThis.lastMigrationDialog=opts;return {response:globalThis.migrationConfirmed?1:0};};
 });
 assert.equal(await page.evaluate(id=>window.desktop.confirmMigration(id),id),null);
 assert.equal(new IdentityLinks(clone).providers(owner).includes('ntpc'),false);
 assert.equal(JSON.stringify(clone.boards()),original);
 await app.evaluate(()=>{globalThis.migrationConfirmed=true;});
 const done=await page.evaluate(id=>window.desktop.confirmMigration(id),id);
 assert.equal(fs.existsSync(done.backup),true);
 assert.equal(JSON.stringify(clone.boards()),original);
 assert.equal(clone.readFile(clone.board('').data.assets[0].fileId).toString(),'原教材完整保留');
 assert.equal(new IdentityLinks(clone).resolve('ntpc',external.subject,external.profile).sub,owner.sub);
 const before=await prepareBackupZip(done.backup,root),backup=new Store(before.stage);
 assert.equal(JSON.stringify(backup.boards()),original);
 assert.equal(new IdentityLinks(backup).providers(owner).includes('ntpc'),false); // 證明備份先於轉換
 backup.close();discardStage(before.stage,root);
 const options=await app.evaluate(()=>globalThis.lastMigrationDialog);
 assert.equal(options.defaultId,0);assert.equal(options.cancelId,0);
 await assert.rejects(()=>page.evaluate(id=>window.desktop.confirmMigration(id),id));
 clone.close();
 const result={passed:true,syntheticIdentity:true,cancelPreservesIdentity:true,backupBeforeMapping:true,originalSubjectAndCoursesPreserved:true,attachmentPreserved:true,replayRejected:true};
 fs.writeFileSync('artifacts/ntpc-only-native-migration.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
} finally {await app.evaluate(({app})=>{app.isQuitting=true;}).catch(()=>{});await app.close();}
