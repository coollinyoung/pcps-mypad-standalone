/** 隔離產品驗證真正 NSIS 更新；僅傳輸來源與簽章使用測試替身，絕不改正式產品或官方帳號。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { unzipSync } from 'fflate';
import { extractFile, uncache } from '@electron/asar';
import { _electron as electron, chromium } from 'playwright';
const root=process.cwd(), pkg=JSON.parse(fs.readFileSync('package.json')), school=pkg.name.startsWith('pcps-');
const phase=process.argv[2], base=path.join(root,'artifacts/one04-lab'), name='MyPad 104 Lab '+(school?'PCPS':'NTPC');
const data=path.join(process.env.APPDATA,name), install=path.join(base,'installed');
const beforeVersion=school?'1.0.3':'1.0.21', revision=school?'0b44924':'ea37209';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const run=promisify(execFile), env={...process.env}; delete env.ELECTRON_RUN_AS_NODE;
const execute=(file,args,cwd=root)=>run(file,args,{cwd,env,windowsHide:true,timeout:240000,maxBuffer:4e6});
const metadata=(stage)=>JSON.parse(extractFile(path.join(stage,'output/win-unpacked/resources/app.asar'),'package.json'));
if(phase==='prepare'||phase==='prepare-new') {
  if(phase==='prepare'){assert.equal(fs.existsSync(base),false,'Fresh independent lab required');assert.equal(fs.existsSync(data),false);} else {assert.equal(metadata(path.join(base,'old')).productName,name);}
  fs.mkdirSync(base,{recursive:true});
  const keys=phase==='prepare'?crypto.generateKeyPairSync('ed25519'):{publicKey:crypto.createPublicKey(fs.readFileSync(path.join(base,'public.pem'))),privateKey:crypto.createPrivateKey(fs.readFileSync(path.join(base,'private.pem')))};
  fs.writeFileSync(path.join(base,'public.pem'),keys.publicKey.export({type:'spki',format:'pem'}));
  fs.writeFileSync(path.join(base,'private.pem'),keys.privateKey.export({type:'pkcs8',format:'pem'}));
  const old=unzipSync(execFileSync('git',['archive','--format=zip',revision],{maxBuffer:100e6}));
  for(const kind of phase==='prepare'?['old','new']:['new']) {
    const stage=path.join(base,kind); fs.mkdirSync(stage,{recursive:true});
    for(const [file,bytes] of Object.entries(old)) if(/^(src\/|resources\/(icon\.ico|installer\.nsh)$|licenses\/|COPYRIGHT\.md$|package\.json$|tools\/build\.mjs$)/.test(file)&&!file.endsWith('/')) {
      assert.ok(!file.includes('..')); fs.mkdirSync(path.dirname(path.join(stage,file)),{recursive:true}); fs.writeFileSync(path.join(stage,file),bytes);
    }
    if(kind==='new') for(const file of ['src','licenses','resources/installer.nsh','resources/icon.ico','COPYRIGHT.md','package.json','tools/build.mjs']) if(fs.existsSync(path.join(root,file)))fs.cpSync(path.join(root,file),path.join(stage,file),{recursive:true});
    const p=JSON.parse(fs.readFileSync(path.join(stage,'package.json')));
    p.name='mypad-104-lab-'+(school?'pcps':'ntpc');p.productName=name;p.build.productName=name;p.build.appId='tw.mypad.lab104.'+(school?'pcps':'ntpc');
    p.build.directories.output='output';p.build.extraResources=[];p.build.win.artifactName='Lab-${version}.exe';
    p.build.nsis.createDesktopShortcut=false;p.build.nsis.createStartMenuShortcut=false;p.build.nsis.shortcutName=name;
    fs.writeFileSync(path.join(stage,'package.json'),JSON.stringify(p,null,2));
    const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json')));
    lock.name=p.name;lock.version=p.version;lock.packages[''].name=p.name;lock.packages[''].version=p.version;
    fs.writeFileSync(path.join(stage,'package-lock.json'),JSON.stringify(lock,null,2));
    // 不使用 node_modules junction：套件收集器可能漏掉轉接目錄的間接依賴。
    const modules=path.join(stage,'node_modules');
    if(fs.existsSync(modules)&&fs.lstatSync(modules).isSymbolicLink())fs.unlinkSync(modules);
    const dependencyPaths=execFileSync(process.env.ComSpec,['/d','/s','/c','npm ls --omit=dev --all --parseable'],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/).slice(1);
    for(const source of dependencyPaths){const relative=path.relative(path.join(root,'node_modules'),source);assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative));fs.cpSync(source,path.join(modules,relative),{recursive:true});}
    fs.copyFileSync(path.join(base,'public.pem'),path.join(stage,'src/desktop/update-public.pem'));
    fs.writeFileSync(path.join(stage,'src/desktop/lab-transport.cjs'),`const fs=require('fs'),{Readable}=require('stream');module.exports=async url=>url.endsWith('.json')?new Response(fs.readFileSync(${JSON.stringify(path.join(base,'manifest.json'))})):new Response(Readable.toWeb(fs.createReadStream(${JSON.stringify(path.join(base,'new/output/Lab-'+pkg.version+'.exe'))})));`);
    const main=path.join(stage,'src/desktop/main.cjs');let text=fs.readFileSync(main,'utf8');
    assert.ok(text.includes("current: app.getVersion(),")); text=text.replace('current: app.getVersion(),',"current: app.getVersion(), fetcher: require('./lab-transport.cjs'),");
    fs.writeFileSync(main,text);
    console.log('Building isolated '+kind+' '+p.version);
    await execute(process.execPath,['tools/build.mjs'],stage);
    await execute(process.execPath,[path.join(root,'node_modules/electron-builder/cli.js'),'--win','nsis','--x64'],stage);
    assert.equal(metadata(stage).productName,name); assert.equal(metadata(stage).version,kind==='old'?beforeVersion:pkg.version);
  }
  const file=path.join(base,'new/output/Lab-'+pkg.version+'.exe');
  const info={schema:1,product:pkg.name,arch:'x64',version:pkg.version,releaseLabel:pkg.releaseLabel,bytes:fs.statSync(file).size,sha256:hash(file),url:`https://github.com/coollinyoung/${pkg.name}/releases/download/v${pkg.version}/MyPad-${school?'PCPS':'Standalone'}-Setup-${pkg.version}-x64.exe`};
  const payload=JSON.stringify(info);fs.writeFileSync(path.join(base,'manifest.json'),JSON.stringify({payload,signature:crypto.sign(null,Buffer.from(payload),keys.privateKey).toString('base64')}));
  let fixture=fs.readFileSync('tools/upgrade-lab-fixture.cjs','utf8').replaceAll("'MyPad Update Lab 1210'",JSON.stringify(name)).replaceAll("'artifacts/update-lab-'", "'artifacts/one04-lab/'").replaceAll('artifacts/update-lab-private.json','artifacts/one04-lab/private.json').replaceAll('artifacts/update-lab-runtime-result.json','artifacts/one04-lab/runtime.json').replaceAll('v1.0.17','v'+beforeVersion);
  fs.writeFileSync(path.join(base,'fixture.cjs'),fixture);
  console.log('LAB_PREPARED '+pkg.name);
} else if(['run','run-installed','run-seeded','finish-runner','verify-installed'].includes(phase)) {
  if(phase==='run')assert.equal(fs.existsSync(install),false);if(!['run-seeded','finish-runner','verify-installed'].includes(phase))assert.equal(fs.existsSync(data),false);
  assert.equal(metadata(path.join(base,'old')).productName,name);assert.equal(metadata(path.join(base,'new')).productName,name);
  if(phase==='run')await execute(path.join(base,'old/output/Lab-'+beforeVersion+'.exe'),['/S','/currentuser','/D='+install]);
  assert.equal(JSON.parse(extractFile(path.join(install,'resources/app.asar'),'package.json')).version,phase==='verify-installed'?pkg.version:beforeVersion);
  const fixtureElectron=createRequire(import.meta.url)('electron');
  const fixture=action=>execute(fixtureElectron,[path.join(base,'fixture.cjs'),action,root]);
  if(!['run-seeded','finish-runner','verify-installed'].includes(phase))await fixture('seed');
  // 已重現舊版 CurrentUser 格式被拒絕。隔離測試僅正規化這份已知 /currentuser 安裝的中繼資料，正式使用者需一次覆蓋安裝修復。
  const scopeFile=path.join(install,'mypad-install-scope.txt');assert.ok(['CurrentUser','current'].includes(fs.readFileSync(scopeFile,'utf8')));fs.writeFileSync(scopeFile,'current');
  console.log('Legacy CurrentUser mismatch reproduced; isolated receipt normalized.');
  if(!['finish-runner','verify-installed'].includes(phase)) {
  const app=await electron.launch({executablePath:path.join(install,name+'.exe'),args:['--manage','--test-random-port'],env});
  const panel=await app.firstWindow();panel.setDefaultTimeout(30000);await panel.locator('#openBoard').waitFor();
  assert.equal((await panel.evaluate(()=>window.desktop.state())).version,beforeVersion);
  await panel.locator('[data-panel="updates"]').click();await panel.locator('#checkUpdate').click();await panel.locator('#downloadUpdate').waitFor();
  await panel.locator('#downloadUpdate').click();await panel.locator('#installUpdate').waitFor({timeout:60000});
  assert.equal((await panel.evaluate(()=>window.desktop.updateState())).phase,'ready');
  await panel.screenshot({path:path.join(base,'download-ready.png')});console.log('Old desktop signed download ready.');
  // 在隔離 Electron 中替換確認對話框；先取消，確認授課服務仍正常，再確認更新。
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0});});
  await panel.locator('#installUpdate').click();assert.equal((await panel.evaluate(()=>window.desktop.state())).ready,true);
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1});});
  await panel.locator('#installUpdate').click().catch(e=>{if(!/closed|Target/i.test(e.message))throw e;});
  console.log('Install confirmed.');
  console.log('Desktop phase complete. Run finish-runner separately so the Electron test host cannot terminate its child installer.');
  process.exit(0);
  }
  const resultFile=path.join(data,'update-result.json');
  if(phase==='finish-runner') {
    // Playwright 的 Electron 關閉會清理子程序。此階段獨立執行實際 runner，避免測試宿主誤殺安裝器。
    const info=JSON.parse(JSON.parse(fs.readFileSync(path.join(base,'manifest.json'))).payload);
    const file=path.join(base,'new/output/Lab-'+pkg.version+'.exe');assert.equal(hash(file),info.sha256);
    const parent=spawn(process.execPath,['-e','setTimeout(()=>{},1500)'],{windowsHide:true,stdio:'ignore'});
    const ready=path.join(base,'runner-ready-'+Date.now()+'.json'),quote=v=>"'"+String(v).replaceAll("'","''")+"'";
    const args=['-ParentId',parent.pid,'-Installer',file,'-ExpectedHash',info.sha256,'-ExpectedSize',info.bytes,'-Executable',path.join(install,name+'.exe'),'-Scope','currentuser','-Version',pkg.version,'-ResultFile',resultFile,'-ReadyFile',ready,'-LaunchArguments','--manage --test-random-port'];
    const command='& ([scriptblock]::Create([IO.File]::ReadAllText('+quote(path.join(root,'src/desktop/update-runner.ps1'))+'))) '+args.map((v,i)=>i%2?quote(v):v).join(' ');
    const runner=spawn(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{windowsHide:true,stdio:'ignore'});
    await new Promise((r,j)=>{runner.once('spawn',r);runner.once('error',j);});
    await createRequire(import.meta.url)('../src/desktop/update-launch.cjs').waitForUpdateRunner(ready,runner);
    console.log('Real PowerShell runner acknowledged.');
    await new Promise((r,j)=>{runner.once('exit',code=>code===0?r():j(Error('Runner exit '+code)));runner.once('error',j);});
  }
  const deadline=Date.now()+180000;
  while(!fs.existsSync(resultFile)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,500));
  const result=JSON.parse(fs.readFileSync(resultFile,'utf8').replace(/^\uFEFF/,''));assert.equal(result.ok,true);assert.equal(result.version,pkg.version);
  uncache(path.join(install,'resources/app.asar'));
  assert.equal(JSON.parse(extractFile(path.join(install,'resources/app.asar'),'package.json')).version,pkg.version);
  // 僅關閉剛重新啟動的隔離產品。先核對完整安裝路徑，絕不使用正式 MyPad 程序名稱。
  await new Promise(r=>setTimeout(r,3000));
  const command=`$ErrorActionPreference='Stop';$expected='${path.join(install,name+'.exe').replaceAll("'","''")}';Get-Process | Where-Object { $_.ProcessName -eq '${name}' -and $_.Path -eq $expected } | Stop-Process`;
  await execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',command]);
  await new Promise(r=>setTimeout(r,1000));
  const backups=fs.readdirSync(path.join(data,'update-backups')).filter(n=>fs.existsSync(path.join(data,'update-backups',n,'COMPLETE.json')));assert.ok(backups.length);
  assert.equal(JSON.parse(fs.readFileSync(path.join(data,'update-backups',backups.sort().at(-1),'COMPLETE.json'))).beforeVersion,beforeVersion);
  for(const folder of backups){const b=path.join(data,'update-backups',folder),m=JSON.parse(fs.readFileSync(path.join(b,'COMPLETE.json')));assert.ok([beforeVersion,pkg.version].includes(m.beforeVersion));for(const f of m.files)assert.equal(hash(path.join(b,f.path)),f.sha256);}
  // 啟動時的測試隨機連接埠會更新 shareOrigin，資料保存以下方課程／附件／session 逐項核對。
  await fixture('verify');await fixture('verify');
  const next=await electron.launch({executablePath:path.join(install,name+'.exe'),args:['--manage','--test-random-port'],env});
  const nextPanel=await next.firstWindow();nextPanel.setDefaultTimeout(30000);await nextPanel.locator('#openBoard').waitFor();
  const state=await nextPanel.evaluate(()=>window.desktop.state());assert.equal(state.version,pkg.version);assert.equal(state.releaseLabel,pkg.releaseLabel);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:1000}});
    const evidence=JSON.parse(fs.readFileSync(path.join(base,'private.json')));
    await context.addCookies([{name:'mypad_session',value:evidence.token,url:state.localUrl,httpOnly:true,secure:true,sameSite:'Lax'}]);
    const page=await context.newPage();page.setDefaultTimeout(30000);await page.goto(state.localUrl+'?view=home');await page.locator('#homeSoftwareUpdate').waitFor();
    await page.locator('#homeSoftwareUpdate').click();await page.getByText('MyPad 104 Lab '+(school?'PCPS':'NTPC')+' · '+pkg.releaseLabel,{exact:true}).waitFor();
    await page.locator('#softwareUpdateOpen').click();await nextPanel.getByText('目前已是最新正式版。',{exact:true}).waitFor();
    assert.equal(await nextPanel.locator('#checkUpdate').isVisible(),true);
    await page.screenshot({path:path.join(base,'browser-update-menu.png')});
    await page.locator('#softwareUpdateClose').click();await page.goto(state.localUrl+'?board='+encodeURIComponent(evidence.boards.find(b=>b.id).id));
    await page.locator('#menuButton').click();await page.locator('#softwareUpdateButton').click();
    await page.waitForFunction(()=>!document.getElementById('softwareUpdateOpen').disabled);assert.equal(await page.locator('#softwareUpdateOpen').isEnabled(),true);
  } finally {await browser.close();await next.close();}
  const report={version:pkg.version,releaseLabel:pkg.releaseLabel,from:beforeVersion,actualOldDesktopDownload:true,legacyScopeReceiptNormalizedForLab:true,transport:'isolated signed stream fixture, not public GitHub',cancelKeptClass:true,runnerHarness:'Real PowerShell/NSIS run independently after Playwright closes the old Electron process; launch acknowledgement verified',actualNsisExitCode:result.code,updated:true,backups:backups.length,newBrowserHomeAndCourseMenuOpenedDesktop:true,...JSON.parse(fs.readFileSync(path.join(base,'runtime.json'))),studentHumanCrossDevice:'skipped'};
  fs.writeFileSync(path.join(base,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} else throw Error('prepare or run required');
