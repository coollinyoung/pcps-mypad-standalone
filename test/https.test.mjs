/** 所有憑證／課程均為 temp 隔離資料；不變更作業系統信任、不連線新北真人登入。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { X509Certificate } from 'node:crypto';
import tlsTools from '../src/desktop/tls-manager.cjs';
import trustTools from '../src/desktop/tls-trust.cjs';
import { startServer } from '../src/server/server.mjs';
import { randomId } from '../src/server/database.mjs';
import { OPENID_NS, NTPC_ENDPOINT } from '../src/server/ntpc-openid.mjs';
import { temporary, vault, png, operation } from './helpers.mjs';
const { createTlsManager } = tlsTools;

test('HTTPS authority is per installation, keys are encrypted, restart and IP renewal preserve trust', () => {
  const directory = temporary(), manager = createTlsManager(directory, vault), first = manager.refresh(['192.168.1.110']);
  const a = new X509Certificate(first.cert), ca = new X509Certificate(manager.publicCertificate());
  assert.ok(a.checkIP('192.168.1.110')); assert.ok(a.checkHost('localhost'));
  assert.ok(a.checkIP('127.0.0.1')); assert.ok(!a.ca); assert.ok(ca.ca); assert.ok(a.verify(ca.publicKey));
  manager.assertHost('https://192.168.1.110:43120/');
  assert.throws(() => manager.assertHost('https://192.168.1.111:43120/'), /未涵蓋/);
  assert.throws(() => manager.assertHost('http://192.168.1.110:43120/'), /未涵蓋/);
  for (const file of ['authority.json', 'server.json']) assert.ok(!fs.readFileSync(path.join(directory,'tls',file),'utf8').includes('PRIVATE KEY'));
  const again = createTlsManager(directory, vault);
  assert.deepEqual(again.publicCertificate(), manager.publicCertificate());
  assert.equal(again.refresh(['192.168.1.110']).key, first.key);
  const renewed = again.refresh(['192.168.2.22']);
  assert.ok(new X509Certificate(renewed.cert).checkIP('192.168.2.22'));
  assert.notEqual(renewed.key, first.key); assert.deepEqual(again.publicCertificate(), manager.publicCertificate());
  const future = createTlsManager(directory, vault, {now:()=>Date.now()+65*86400000});
  assert.notEqual(future.refresh(['192.168.2.22']).key, renewed.key);
  assert.deepEqual(future.publicCertificate(),manager.publicCertificate());
  assert.notDeepEqual(createTlsManager(temporary(),vault).publicCertificate(),manager.publicCertificate());
  const expired = createTlsManager(directory,vault,{now:()=>Date.now()+2000*86400000});
  assert.throws(()=>expired.refresh([]),/過期/);
});

test('corrupt keys, missing authority and incomplete school TLS fail instead of falling back to HTTP', () => {
  const directory = temporary(), manager = createTlsManager(directory,vault); manager.refresh([]);
  const file = path.join(directory,'tls','authority.json');
  const old = JSON.parse(fs.readFileSync(file)); old.key = vault.encrypt('invalid-key'); fs.writeFileSync(file,JSON.stringify(old));
  assert.throws(()=>createTlsManager(directory,vault));
  fs.unlinkSync(file);
  assert.throws(()=>createTlsManager(directory,vault),/不完整/);
  const external = temporary(); fs.writeFileSync(path.join(external,'tls-cert.pem'),'incomplete');
  assert.throws(()=>createTlsManager(external,vault),/缺漏/);
});

test('trust requires explicit consent; removal targets only recorded certificate and preserves unrelated trust', () => {
  const directory = temporary(), manager = createTlsManager(directory,vault), commands = [];
  let installed = false;
  const runner = (exe,args) => {
    commands.push([exe,args]);
    if (exe.endsWith('powershell.exe')) return installed ? 'yes' : 'no';
    assert.ok(exe.endsWith('certutil.exe')); assert.equal(args[0],'-user');
    if (args[1] === '-addstore') { assert.equal(args[2],'Root'); installed = true; }
    else { assert.equal(args[1],'-delstore'); assert.equal(args[2],'Root'); assert.equal(args[3],new X509Certificate(manager.publicCertificate()).fingerprint.replaceAll(':','')); installed = false; }
    return '';
  };
  assert.throws(()=>trustTools.installTrust(manager,false,runner),/尚未確認/); assert.equal(commands.length,0);
  trustTools.installTrust(manager,true,runner); assert.equal(installed,true);
  assert.deepEqual(fs.readFileSync(path.join(manager.folder,'MyPad-HTTPS.cer')),manager.publicCertificate());
  trustTools.removeOwnedTrust(directory,runner); assert.equal(installed,false);
  const marker = path.join(manager.folder,'trusted.json'); fs.writeFileSync(marker,JSON.stringify({schema:1,fingerprint:'wrong'}));
  const count = commands.length; assert.throws(()=>trustTools.removeOwnedTrust(directory,runner),/不一致/); assert.equal(commands.length,count);
  assert.equal(trustTools.removeOwnedTrust(temporary(),runner),false);
  assert.throws(()=>trustTools.trusted(manager.publicCertificate(),()=> 'permission denied'),/無法讀取/);
});

function request(url, options = {}) {
  return new Promise((resolve,reject)=> {
    const {body, ...opts} = options;
    const req = https.request(url,opts,res=> {
      const chunks=[]; res.on('data',c=>chunks.push(c)); res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text:Buffer.concat(chunks).toString()}));
    }); req.on('error',reject); req.end(body);
  });
}
test('real HTTPS validates CA and host, NTPC cookie login persists course and attachment across restart', async t => {
  const directory = temporary(), manager = createTlsManager(directory,vault), tls = manager.refresh([]), ca = new X509Certificate(manager.publicCertificate()).toString();
  const cfg = {directory:path.join(directory,'data'),dist:path.resolve('dist'),port:0,host:'127.0.0.1',vault,tls,authOptions:{verifyNtpc:async()=>true}};
  let service = await startServer(cfg); t.after(()=>service.close());
  await assert.rejects(request(service.localUrl),e=> /CERT|SELF_SIGNED/.test(e.code));
  await assert.rejects(request(service.localUrl,{ca,servername:'wrong.example.test'}),e=>e.code==='ERR_TLS_CERT_ALTNAME_INVALID');
  assert.equal((await request(service.localUrl,{ca})).status,200);
  const cookies = new Map();
  async function rpc(name,args=[]) {
    const res = await request(service.localUrl+'api/rpc',{ca,method:'POST',headers:{'Content-Type':'application/json','X-MyPad-Request':'1',Origin:service.localUrl.slice(0,-1),Cookie:[...cookies].map(x=>x.join('=')).join('; ')},body:JSON.stringify({name,args,boardId:''})});
    for (const value of res.headers['set-cookie'] || []) {
      assert.match(value,/HttpOnly/); assert.match(value,/Secure/);
      const [k,v] = value.split(';')[0].split('='); if(value.includes('Max-Age=0'))cookies.delete(k);else cookies.set(k,v);
    }
    const json = JSON.parse(res.text); assert.equal(json.ok,true,JSON.stringify(json.error)); return json.value;
  }
  await rpc('getPublicInfo');
  const setup = new URLSearchParams(new URL(service.auth.prepareNtpcOwner(service.localUrl.slice(0,-1))).hash.slice(1)).get('ntpcSetup');
  const begin = await rpc('beginNtpcBrowserLogin',['home',setup]);
  const returnTo = new URL(begin.url).searchParams.get('openid.return_to'); assert.ok(returnTo.startsWith('https://'));
  const p = {'openid.ns':OPENID_NS,'openid.mode':'id_res','openid.op_endpoint':NTPC_ENDPOINT,'openid.return_to':returnTo,
    'openid.claimed_id':'https://openid.ntpc.edu.tw/synthetic-https-teacher','openid.identity':'https://openid.ntpc.edu.tw/synthetic-https-teacher',
    'openid.response_nonce':new Date().toISOString()+randomId(),'openid.assoc_handle':'synthetic','openid.sig':'fake-not-official',
    'openid.ns.sreg':'http://openid.net/extensions/sreg/1.1','openid.sreg.fullname':'HTTPS 合成教師','openid.sreg.email':'synthetic@example.test',
    'openid.sreg.timezone':JSON.stringify([{role:'教師',name:'測試學校'}])};
  p['openid.signed'] = Object.keys(p).filter(k=>!['openid.ns','openid.mode','openid.sig'].includes(k)).map(k=>k.slice(7)).join(',');
  const cb = await request(returnTo,{ca,method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Origin:'https://openid.ntpc.edu.tw'},body:new URLSearchParams(p).toString()});
  assert.equal(cb.status,303);
  const code = new URLSearchParams(new URL(cb.headers.location).hash.slice(1)).get('login');
  const login = await rpc('finishNtpcBrowserLogin',[code]);
  assert.ok(service.auth.ready());
  const attachment = await rpc('uploadAttachment',[login.token,{id:operation(),name:'HTTPS 教材.png',mime:'image/png',base64:png.toString('base64')}]);
  await rpc('submitPost',[login.token,{operationId:operation(),sectionId:'share',title:'HTTPS 重啟保存',body:'課程不變',attachmentIds:[attachment.id]}]);
  const before = await rpc('getBoard',[login.token]); assert.equal(before.role,'teacher');
  assert.equal((await rpc('resumeLogin')).identity.sub,login.identity.sub);
  await service.close();
  service = await startServer({...cfg,tls:createTlsManager(directory,vault).refresh([])});
  assert.equal((await rpc('resumeLogin')).identity.sub,login.identity.sub);
  const after = await rpc('getBoard',[login.token]); delete before.serverNow; delete after.serverNow; assert.deepEqual(after,before);
  const asset = service.store.board('').data.assets.find(a=>a.id===attachment.id); assert.deepEqual(service.store.readFile(asset.fileId),png);
});
