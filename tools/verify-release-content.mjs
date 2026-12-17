/** 發布檔靜態校驗：版本、離線相依、同版檔案與禁止恢復的簡報內容。
 * 不啟動瀏覽器，不將此結果當作真人登入或 file:// 離線瀏覽器驗收。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import {Window} from 'happy-dom';

const version=JSON.parse(fs.readFileSync('package.json','utf8')).version;
const output=path.resolve(process.argv[2]||'release');
// 文件修訂只檢查新增的完整離線包；原始 Release 資產維持發布當時快照。
const options=process.argv.slice(3);
const candidate=options.includes('--candidate');
const revisionArg=options.find(x=>x!=='--candidate');
if(options.filter(x=>x!=='--candidate').length>1)throw Error('Unexpected validation options');
if(revisionArg&&!/^--docs-revision=[1-9]\d*$/.test(revisionArg))throw Error('Use --docs-revision=N with a positive integer');
const revision=revisionArg?.split('=')[1];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=fs.readFileSync('docs/installation/content.js','utf8');
// Resolve the same asset keys as the single-file workshop renderer, retaining filenames for link checks.
const media=Object.fromEntries(fs.readdirSync('docs/installation/assets').map(name=>[name,'assets/'+name]));
const slides=vm.runInNewContext(source+'\nSLIDES;',{media}, {timeout:1000});
assert.equal(slides.length,51);
assert.match(slides[49].body,/這篇開放多人共貼/);
assert.match(slides[47].body,/自動分組/);
assert.match(slides[48].body,/還原/);
assert.match(slides[46].body,/返回授課教師/);
assert.match(slides[45].body,/自動分組/);
assert.match(slides[27].body,/drive-authorize\.png/);
assert.match(slides[27].body,/授權 Google Drive/);
assert.match(slides[28].body,/drive-backup\.png/);
assert.match(slides[28].body,/從 Google Drive 匯入備份 ZIP/);
assert.match(slides[28].body,/MyPad-20261214-1\.zip、MyPad-20261214-2\.zip/);
assert.match(slides[18].body,/menu-aligned\.png/);
assert.match(slides[18].lead,/圖示和文字各自對齊/);
assert.match(slides[44].body,/ai-preview\.png/);
assert.match(slides[44].body,/確認發布/);
assert.match(slides[38].body,/欄位顯示設定/);
assert.match(slides[39].body,/排程發布/);
assert.match(slides[40].body,/340/);
assert.match(slides[41].body,/background-gallery\.png/);
assert.match(slides[42].body,/board-layouts\.png/);
assert.match(slides[42].body,/時間軸/);
assert.match(slides[43].body,/map-streets\.png/);
assert.match(slides[43].body,/查附近門牌/);
// 候選包也可檢查相依及校驗碼，但不得誤標為正式發布驗收。
assert.ok(source.includes(`v${version} ${candidate?'校內驗收版':'正式版'}`));
for(const phrase of ['下載派送包','Windows 與派送包','已完成與待驗收，分開記錄','不用 Firebase、OAuth JSON、自有網域或 GitHub 帳號。','GitHub 僅供下載與教學','安裝檔尚未簽章','此流程不重新驗證舊 Google 帳號','Classroom 匯入不提供','有效授權保留；選新教材','正式用戶端已統一設定','INSTALLATION GUIDE / v1.0.11'])assert.ok(!source.includes(phrase),phrase);
assert.ok(!/docs\/(INSTALL|SCHOOL-DEPLOYMENT)/.test(slides.at(-1).body));
assert.ok(!/MyPad-PCPS-IT-Deployment/.test(source));
const win=new Window();
const reports=[];
function checkHtml(name,html,entries){
  win.document.body.innerHTML=html;
  for(const el of win.document.querySelectorAll('[src],link[href],a[href]')){
    const ref=el.getAttribute('src')||el.getAttribute('href');
    if(!ref||/^(https?:|data:|mailto:|#)/.test(ref))continue;
    const clean=decodeURIComponent(ref.split(/[?#]/)[0]);
    const dest=path.posix.normalize(path.posix.join(path.posix.dirname(name),clean));
    assert.ok(entries[dest]||entries[path.posix.join(dest,'index.html')],`${name}: missing ${ref}`);
  }
}
for(const [kind,filename,prefix,deckRoot] of [
  ['guide',`MyPad-PCPS-Guide-${version}${revision ? '.docs.'+revision : ''}.zip`,'MyPad-PCPS-Guide/','MyPad-PCPS-Guide/installation/'],
  ['blue',`MyPad-PCPS-Install-Slides-Blue-${version}.zip`,'MyPad-PCPS-Install-Blue/','MyPad-PCPS-Install-Blue/'],
  ['forest',`MyPad-PCPS-Install-Slides-Forest-${version}.zip`,'MyPad-PCPS-Install-Forest/','MyPad-PCPS-Install-Forest/'],
  ['it',`MyPad-PCPS-IT-Deployment-${version}.zip`,`MyPad-PCPS-${version}/`,null],
]){
  if(revision&&kind!=='guide')continue;
  const entries=unzipSync(fs.readFileSync(path.join(output,filename)));
  for(const [name,bytes] of Object.entries(entries)){
    assert.ok(name.startsWith(prefix)&&!name.includes('..')&&!name.includes('\\'),name);
    assert.ok(!/(client_secret|\.sqlite|\.db$|\.pem$|\.cer$|\/authority\.json$|\/server\.json$|artifacts\/|oauth\.html|oauth\.js)/i.test(name),name);
    if(name.endsWith('.html'))checkHtml(name,Buffer.from(bytes).toString(),entries);
    if(name.endsWith('.css'))for(const match of Buffer.from(bytes).toString().matchAll(/url\(\s*['"]?([^)'"\s]+)/g)){
      const ref=match[1];if(/^(data:|https?:)/.test(ref))continue;
      assert.ok(entries[path.posix.join(path.posix.dirname(name),ref)],`${name}: ${ref}`);
    }
  }
  if(deckRoot){
    for(const file of ['content.js','deck.js','deck.css','blue.html','forest.html'])assert.equal(hash(entries[deckRoot+file]),hash(fs.readFileSync('docs/installation/'+file)),filename+': '+file);
    for(const slide of slides)checkHtml(deckRoot+'blue.html',slide.body,entries);
    const portal=Buffer.from(entries[deckRoot+'index.html']).toString();
    assert.match(portal,/配色，51\s*頁/);
    assert.ok(portal.includes(version)&&!portal.includes('候選版'));
    // 兩色與教學首頁都應帶有可寄信的署名，離線包不可漏帶新版頁尾。
    for(const file of ['blue.html','forest.html','index.html']){
      const html=Buffer.from(entries[deckRoot+file]).toString();
      assert.ok(html.includes('MyPad由板橋國小 楊凱文製作'),file);
      assert.ok(html.includes('href="mailto:coollinyoung@gmail.com"'),file);
    }
  }
  if(kind==='it'||kind==='guide')assert.equal(hash(entries[prefix+'COPYRIGHT.md']),hash(fs.readFileSync('COPYRIGHT.md')));
  if(kind==='it'){
    const sums=Buffer.from(entries[prefix+'SHA256SUMS.txt']).toString().trim().split('\n');
    for(const line of sums){const [,sha,name]=line.match(/^([a-f0-9]{64})  (.+)$/);assert.equal(hash(entries[prefix+name]),sha,name);}
    for(const file of ['HTTPS','INSTALL','VALIDATION','TEACHER-COURSE-TRANSFER','COURSE-PRESENTATIONS'])assert.equal(hash(entries[prefix+'docs/'+file+'.md']),hash(fs.readFileSync('docs/'+file+'.md')),file);
    const exe=`MyPad-PCPS-Setup-${version}-x64.exe`;
    assert.equal(hash(entries[prefix+exe]),hash(fs.readFileSync(path.join(output,exe))));
  }

  reports.push({kind,file:filename,entries:Object.keys(entries).length,sha256:hash(fs.readFileSync(path.join(output,filename)))});
}
const checksumFile=revision?`MyPad-PCPS-Guide-${version}.docs.${revision}.sha256.txt`:'SHA256SUMS.txt';
const sums=fs.readFileSync(path.join(output,checksumFile),'utf8').trim().split('\n');
assert.equal(sums.length,revision?1:6);
for(const line of sums){const [,sha,name]=line.match(/^([a-f0-9]{64})  (.+)$/);assert.equal(hash(fs.readFileSync(path.join(output,name))),sha,name);}
await win.happyDOM.close();
fs.mkdirSync('artifacts',{recursive:true});
fs.writeFileSync(revision?`artifacts/v${version}-docs-${revision}-validation.json`:candidate?'artifacts/candidate-content-validation.json':'artifacts/release-content-validation.json',JSON.stringify({version,revision,candidate,slides:51,staticOnly:true,reports},null,2));
console.log(JSON.stringify({version,candidate,slides:51,packages:reports.length,checksums:sums.length,staticOnly:true}));
