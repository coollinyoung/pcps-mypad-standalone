import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {createRequire} from 'node:module';
const read = n => readFileSync(new URL('../src/desktop/'+n,import.meta.url),'utf8');
test('Offline update notes include every release from 1.0.30',()=>{
  const versions=[...read('panel.html').matchAll(/data-version="([\d.]+)"/g)].map(m=>m[1]);
  const latest=Number(createRequire(import.meta.url)('../package.json').version.split('.')[2]);
  assert.deepEqual(versions, Array.from({length:latest-29},(_,i)=>'1.0.'+(latest-i)));
});
function harness(response,fail=false) {
  const source=read('main.cjs'), events=[];
  const record=s=>()=>events.push(s);
  let install;
  const sandbox={
    handler:(_,fn)=>{install=fn}, backupBusy:false,updateConfirming:false,customData:false,
    app:{isPackaged:true,quit:record('quit')},window:{isMinimized:()=>false,show(){},focus(){}},
    process:{platform:'win32',env:{},argv:[],execPath:'app.exe'},path,require:createRequire(import.meta.url),
    updater:{info:{},setStatus(){},installer(){events.push('verify');return 'setup.exe'}},
    dialog:{showMessageBox:async()=>({response})},fs:{readFileSync(){return ''},writeFileSync(){}},
    service:{async prepareUpdate(){events.push('drain');if(fail)throw Error('busy')},close:record('stop'),cancelUpdate:record('resume')},
    tlsRefreshTimer:0,clearInterval(){},parseInstallScope(){},__dirname:'.',updateResult:'result',launchUpdateRunner:record('runner')
  };
  vm.runInNewContext(source.slice(source.indexOf("handler('update-install'"),source.indexOf('handler("copy-login-diagnostics"')),sandbox);
  return {install,events};
}
test('Cancel keeps the class running and a second click cannot launch twice',async()=>{
  const {install,events}=harness(0);
  const first=install();
  await assert.rejects(install(),/正在進行/);
  assert.ok((await first).canceled);
  assert.deepEqual(events,['verify']);
});
test('Update drains work and automatically closes the class before exiting',async()=>{
  const {install,events}=harness(1);
  assert.ok((await install()).updating);
  assert.deepEqual(events,['verify','verify','drain','runner','stop','quit']);
});
test('Pending writes resume on drain failure without starting an installer',async()=>{
  const {install,events}=harness(1,true);
  await assert.rejects(install(),/busy/);
  assert.deepEqual(events,['verify','verify','drain','resume']);
});
