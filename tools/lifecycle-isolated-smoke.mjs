/** 獨立 NSIS 生命週期驗收；拒絕正式產品名稱，絕不執行正式版安裝器。 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {extractFile} from '@electron/asar';

const run=promisify(execFile), root=process.cwd();
const name='MyPad Lifecycle 20261210', packageName='mypad-lifecycle-20261210';
const build=path.resolve('artifacts/lifecycle-build-1210');
const installer=path.join(build,'MyPad-Lifecycle-Test-1.0.12.exe');
const metadata=JSON.parse(extractFile(path.join(build,'win-unpacked/resources/app.asar'),'package.json').toString());
assert.equal(metadata.productName,name);assert.equal(metadata.name,packageName);
const receipt=JSON.parse(fs.readFileSync(path.join(build,'test-build-receipt.json'),'utf8'));
assert.equal(receipt.appId,'tw.mypad.lifecycle.20261210');
assert.equal(receipt.installerSha256,createHash('sha256').update(fs.readFileSync(installer)).digest('hex'));
const installRoot=path.resolve('artifacts/lifecycle-install-1210',name);
assert.ok(installRoot.startsWith(root+path.sep));
const roots=[process.env.APPDATA,process.env.LOCALAPPDATA].map(p=>path.resolve(p));
const names=[name,packageName,packageName+'-updater'];
const dirs=roots.flatMap(base=>names.map(n=>path.join(base,n)));
for(const dir of dirs) assert.equal(names.includes(path.basename(dir)),true);
const reportFile=path.resolve('artifacts/lifecycle-acceptance-1210.json');
const report=fs.existsSync(reportFile)?JSON.parse(fs.readFileSync(reportFile,'utf8')):{};
const production=path.join(process.env.APPDATA,'PCPS MyPad','data','mypad.sqlite');
const digest=p=>fs.existsSync(p)?createHash('sha256').update(fs.readFileSync(p)).digest('hex'):null;
function seed(){
  for(const dir of dirs){
    fs.mkdirSync(path.join(dir,'data/files'),{recursive:true});
    const dbFile=path.join(dir,'data/mypad.sqlite');
    if(fs.existsSync(dbFile))fs.writeFileSync(path.join(dir,'existing-data-marker'),'do not retain after installation');
    else {const db=new DatabaseSync(dbFile);db.exec("CREATE TABLE fixture (value TEXT); INSERT INTO fixture VALUES ('isolated lesson')");db.close();}
    for(const entry of ['data/files/material.pdf','data/files/background.png','data/session.json','migration-backups/previous.zip','Cache/item']){
      const dest=path.join(dir,entry);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,'isolated lifecycle data');
    }
  }
}
const waitAbsent=async(p)=>{for(let i=0;i<100&&fs.existsSync(p);i++)await new Promise(r=>setTimeout(r,100));assert.equal(fs.existsSync(p),false,p);};
const phase=process.argv[2];
if(phase==='install'){
  assert.equal(fs.existsSync(installRoot),false,'test install already exists');
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false,'test data already exists: '+p));
  report.productionBefore=digest(production);
  seed();
  await run(installer,['/S','/currentuser','/D='+installRoot],{windowsHide:true,timeout:180000});
  assert.ok(fs.existsSync(path.join(installRoot,name+'.exe')));
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false,'old data retained: '+p));
  report.installClearedSixFolders=true;
} else if(phase==='reinstall-uninstall'){
  assert.ok(report.installClearedSixFolders);
  seed();
  await run(installer,['/S','/currentuser','/D='+installRoot],{windowsHide:true,timeout:180000});
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false,'same-version reinstall retained data: '+p));
  report.reinstallClearedSixFolders=true;
  seed();
  const uninstaller=path.join(installRoot,'Uninstall '+name+'.exe');
  await run(uninstaller,['/S','/currentuser'],{windowsHide:true,timeout:180000});
  await waitAbsent(path.join(installRoot,name+'.exe'));
  for(const p of dirs)await waitAbsent(p);
  report.uninstallClearedSixFolders=true;
  report.productionAfter=digest(production);
  assert.equal(report.productionAfter,report.productionBefore,'production database changed during isolated test');
  report.productionDatabaseUnchanged=true;
} else if(phase==='allusers'){
  assert.ok(report.uninstallClearedSixFolders);
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false));
  seed();
  await run(installer,['/S','/allusers','/D='+installRoot],{windowsHide:true,timeout:180000});
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false,'allusers installation retained data: '+p));
  report.allusersInstallCleared=true;
  seed();
  await run(path.join(installRoot,'Uninstall '+name+'.exe'),['/S','/allusers'],{windowsHide:true,timeout:180000});
  await waitAbsent(path.join(installRoot,name+'.exe'));
  for(const p of dirs)await waitAbsent(p);
  report.allusersUninstallCleared=true;
  assert.equal(digest(production),report.productionBefore);
} else if(phase==='failure'){
  assert.ok(report.allusersUninstallCleared);
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false));
  seed();
  const external=path.resolve('artifacts/lifecycle-external-sentinel');fs.mkdirSync(external,{recursive:true});
  fs.writeFileSync(path.join(external,'keep.txt'),'external data must remain');
  const link=path.join(dirs[0],'outside-link');fs.symlinkSync(external,link,'junction');
  await assert.rejects(run(installer,['/S','/currentuser','/D='+installRoot],{windowsHide:true,timeout:180000}),e=>e.code===42);
  assert.equal(fs.readFileSync(path.join(external,'keep.txt'),'utf8'),'external data must remain');
  dirs.forEach(p=>assert.ok(fs.existsSync(path.join(p,'data','mypad.sqlite'))));
  assert.ok(fs.lstatSync(link).isSymbolicLink());assert.equal(path.resolve(fs.readlinkSync(link)),external);
  fs.unlinkSync(link);
  await run(installer,['/S','/currentuser','/D='+installRoot],{windowsHide:true,timeout:180000});
  dirs.forEach(p=>assert.equal(fs.existsSync(p),false));
  await run(path.join(installRoot,'Uninstall '+name+'.exe'),['/S','/currentuser'],{windowsHide:true,timeout:180000});
  await waitAbsent(path.join(installRoot,name+'.exe'));
  report.unsafePathStopsInstallerWith42=true;report.externalSentinelPreserved=true;
  assert.equal(digest(production),report.productionBefore);
} else throw Error('Use install, reinstall-uninstall, allusers or failure');
fs.writeFileSync(reportFile,JSON.stringify(report,null,2));
console.log(JSON.stringify({phase,passed:true,installRoot,checks:report}));
