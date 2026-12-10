/** 單元／HTTP／SQLite 測試與瀏覽器真人驗收分開執行。 */
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const files=fs.readdirSync('test').filter(x=>x.endsWith('.test.mjs')&&!x.endsWith('-ui.test.mjs')&&x!=='ui.test.mjs').map(x=>'test/'+x);
const result=spawnSync(process.execPath,['--test','--test-concurrency=1',...files],{stdio:'inherit'});
process.exitCode=result.status??1;
