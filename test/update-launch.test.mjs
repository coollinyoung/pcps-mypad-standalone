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
