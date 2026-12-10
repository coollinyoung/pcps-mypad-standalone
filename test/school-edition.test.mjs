/** 校方分版的跨產品邊界；測試資料均為虛構，不代表真人 Google 授權通過。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {validateSchoolClient} from '../src/server/drive-client.mjs';
import {fixture,post} from './helpers.mjs';
import {validateBackup} from '../src/server/backup.mjs';
import {Store} from '../src/server/database.mjs';
const require=createRequire(import.meta.url);
const {cleanData,productNames}=require('../src/desktop/install-cleanup.cjs');
const {verifyManifest,manifestUrl}=require('../src/desktop/online-update.cjs');
const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));
const policy={schema:1,edition:'pcps-mypad-standalone',maintainer:'mypad@pcps.ntpc.edu.tw',projectId:'pcps-test',clientId:'123-pcps.apps.googleusercontent.com'};
test('school client binding rejects other projects, old publisher, and missing policy',()=>{
  const config={installed:{project_id:policy.projectId,client_id:policy.clientId}};
  validateSchoolClient(config,policy);
  for(const p of [null,{...policy,clientId:'other'},{...policy,projectId:'other'},{...policy,maintainer:'another@example.test'},
    {...policy,projectId:'magnetic-alloy-517217-k7'}]) assert.throws(()=>validateSchoolClient(config,p),/板橋國小/);
});
test('school reset deletes only school data and leaves original MyPad data intact',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'pcps-cleanup-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const names=productNames(pkg);
  assert.deepEqual(names,['PCPS MyPad','pcps-mypad-standalone','pcps-mypad-standalone-updater']);
  for(const name of [...names,'MyPad Standalone','mypad-standalone']) {fs.mkdirSync(path.join(root,name));fs.writeFileSync(path.join(root,name,'course.txt'),'preserved');}
  cleanData([root],names);
  for(const name of ['MyPad Standalone','mypad-standalone']) assert.equal(fs.readFileSync(path.join(root,name,'course.txt'),'utf8'),'preserved');
});
test('even correctly signed original-edition manifests cannot install into the school edition',()=>{
  const keys=crypto.generateKeyPairSync('ed25519');
  const value={schema:1,product:'mypad-standalone',arch:'x64',version:'9.0.0',bytes:100,sha256:'a'.repeat(64),url:'https://github.com/coollinyoung/mypad-standalone/releases/download/v9.0.0/MyPad-Standalone-Setup-9.0.0-x64.exe'};
  const payload=JSON.stringify(value),signature=crypto.sign(null,Buffer.from(payload),keys.privateKey).toString('base64');
  assert.throws(()=>verifyManifest({payload,signature},keys.publicKey,'1.0.0'),/此產品/);
  assert.equal(manifestUrl,'https://github.com/coollinyoung/pcps-mypad-standalone/releases/latest/download/MyPad-Update.json');
  assert.equal(pkg.build.appId,'tw.pcps.mypad.standalone');
});

test('school snapshots retain the original portable format and preserve course identity without credentials',t=>{
  const {store,call}=fixture(t);
  const attachment=call('uploadAttachment',[{id:'a'.repeat(64),name:'轉移教材.txt',mime:'text/plain',base64:Buffer.from('學校課程保留').toString('base64')}]);
  post(call,undefined,{attachmentIds:[attachment.id]});
  store.put('session','private-session',{token:'must-not-transfer'});
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'pcps-portable-'));
  t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  const snapshot=path.join(parent,'snapshot');store.backup(snapshot);
  const manifest=JSON.parse(fs.readFileSync(path.join(snapshot,'backup.json')));
  assert.equal(manifest.format,'mypad-standalone-backup');
  assert.equal(manifest.version,1);
  assert.equal(validateBackup(snapshot).summary.posts,1);
  const imported=new Store(snapshot);
  try {
    assert.deepEqual(imported.boards(),store.boards());
    assert.deepEqual(imported.setting('owner'),store.setting('owner'));
    assert.equal(imported.db.prepare('SELECT count(*) AS n FROM records').get().n,0);
  }finally{imported.close();}
  fs.writeFileSync(path.join(snapshot,'backup.json'),JSON.stringify({...manifest,format:'unrecognized-backup'}));
  assert.throws(()=>validateBackup(snapshot),/格式/);
});
