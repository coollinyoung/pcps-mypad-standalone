import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { temporary } from './helpers.mjs';
const { waitForUpdateRunner, parseInstallScope } = createRequire(import.meta.url)('../src/desktop/update-launch.cjs');

test('runner must acknowledge its own PID before teaching service can exit', async t => {
  const file = path.join(temporary(), 'ready.json');
  const child = spawn(process.execPath, ['-e', 'setTimeout(()=>{require("fs").writeFileSync(process.argv[1], JSON.stringify({ready:true,pid:process.pid}));},100);setTimeout(()=>{},10000)', file], { windowsHide: true, stdio: 'ignore' });
  t.after(() => child.kill()); await new Promise((r,j) => { child.once('spawn', r); child.once('error', j); });
  await waitForUpdateRunner(file, child); assert.equal(JSON.parse(fs.readFileSync(file)).pid, child.pid);
});

test('exited, unresponsive and stale runner acknowledgements cannot authorize shutdown', async () => {
  const file = path.join(temporary(), 'ready.json');
  await assert.rejects(waitForUpdateRunner(file, { exitCode: 1, pid: 1 }, 100), /未能啟動/);
  await assert.rejects(waitForUpdateRunner(file, { exitCode: null, pid: 1 }, 100), /沒有回應/);
  fs.writeFileSync(file, JSON.stringify({ready: true, pid: 2}));
  await assert.rejects(waitForUpdateRunner(file, { exitCode: null, pid: 1 }, 100), /沒有回應/);
});

test("installer scope accepts NSIS and legacy spelling but never guesses unknown scope",()=>{for(const v of ["CurrentUser","current"," currentuser\n"])assert.equal(parseInstallScope(v),"currentuser");for(const v of ["AllUsers","all"," ALLUSERS "])assert.equal(parseInstallScope(v),"allusers");for(const v of ["","admin","/allusers","undefined"])assert.throws(()=>parseInstallScope(v));});


test('independent Windows update worker survives the complete parent process exit', { skip: process.platform !== 'win32' }, async () => {
  const dir = path.join(temporary(), "launch '校園"); fs.mkdirSync(dir);
  const ready=path.join(dir,'ready.json'), done=path.join(dir,'done.txt'), quote=s=>"'"+s.replaceAll("'","''")+"'";
  const modulePath=path.resolve('src/desktop/update-launch.cjs');
  const command=`[IO.File]::WriteAllText(${quote(ready)},(@{ready=$true;pid=$PID}|ConvertTo-Json -Compress)); Start-Sleep -Seconds 2; [IO.File]::WriteAllText(${quote(done)},'survived')`;
  const script='const {launchUpdateRunner}=require('+JSON.stringify(modulePath)+');launchUpdateRunner('+JSON.stringify({powershell:path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),command,readyFile:ready})+').then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})';
  const code=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['-e',script],{windowsHide:true,stdio:'pipe'});let error='';p.stderr.on('data',b=>error+=b);p.on('error',reject);p.on('exit',c=>c===0?resolve(c):reject(Error(error)));});
  assert.equal(code,0);
  const deadline=Date.now()+6000;while(!fs.existsSync(done)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
  assert.equal(fs.readFileSync(done,'utf8'),'survived');
});
