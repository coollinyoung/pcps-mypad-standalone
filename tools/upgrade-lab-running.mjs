/** 僅在已核對的隔離產品上確認：上課時手動安裝回傳 43 且不結束服務。 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import https from 'node:https';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const receipt=JSON.parse(fs.readFileSync('artifacts/update-lab-new/receipt.json'));
assert.equal(receipt.appId,'tw.mypad.updatelab.1210');
assert.equal(receipt.sha256,crypto.createHash('sha256').update(fs.readFileSync(receipt.installer)).digest('hex'));
const data=path.join(process.env.APPDATA,'MyPad Update Lab 1210');
const {DatabaseSync}=await import('node:sqlite');
const db=new DatabaseSync(path.join(data,'data/mypad.sqlite'),{readOnly:true});
const url=JSON.parse(db.prepare("SELECT value FROM settings WHERE key='shareOrigin'").get().value);db.close();
const ca=JSON.parse(fs.readFileSync(path.join(data,'tls/authority.json'))).cert;
async function health(){return new Promise((resolve,reject)=>{https.get(url+'health',{ca},res=>{let text='';res.on('data',b=>text+=b);res.on('end',()=>resolve(JSON.parse(text)));}).on('error',reject);});}
assert.equal((await health()).ok,true);
await assert.rejects(promisify(execFile)(receipt.installer,['/S','/currentuser','/D='+path.resolve('artifacts/update-lab-installed')],{windowsHide:true,timeout:120000}), e=>e.code===43);
assert.equal((await health()).ok,true);
const file='artifacts/update-lab-acceptance.json', report=JSON.parse(fs.readFileSync(file));report.runningInstallBlocked43=true;report.serviceSurvivedBlockedInstall=true;fs.writeFileSync(file,JSON.stringify(report,null,2));console.log('Running installation guard passed; live HTTPS service still responding');
