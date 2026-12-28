import { withTeacherGuide, guideLinks } from './teacher-guide.mjs';

/** 把研習入口、程式下載與兩種 QR 圖嵌入 HTML。建置時讀取已發布的安裝檔資訊。 */
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
const root = path.resolve(import.meta.dirname, '../..');
const read = file => fs.readFileSync(path.join(root,file),'utf8').replace(/\r/g,'');
const write = (file,body)=>fs.writeFileSync(path.join(root,file),body);
const cfg=JSON.parse(read('tools/workshop/config.json'));
const {repo,version,folder,menu,label,blue,green,exe,zip,sum,it,itSum,revision,pages,deckName,lead,notes,mb}=cfg;
const base='https://github.com/'+repo;
const release=base+'/releases/download/'+version+'/';
const page=menu+'#download';
const images={};
for(const [name,url] of Object.entries({course:menu,install:page})){
  const params={margin:4,errorCorrectionLevel:'M',width:1200,color:{dark:'#122e52',light:'#ffffff'}};
  images[name]=await QRCode.toDataURL(url,params);
  write(folder+'qr-'+name+'.png',Buffer.from(images[name].split(',')[1],'base64'));
}
const labelQR=kind=>kind==='install'?'程式下載頁':'研習首頁';
const qr=kind=>{
 // 程式下載頁與研習首頁分開編碼。異動其中一個網址時，核對內嵌圖片、可點選連結以及投影時顯示的文字三者一致。
 const url=kind==='install'?page:menu;
 return `<div class="ws-qr"><strong>掃碼開啟${labelQR(kind)}</strong><button type="button" class="ws-picture" data-ws-qr="${kind}" data-url="${url}" aria-haspopup="dialog" aria-label="放大${labelQR(kind)} QR 碼"><img src="${images[kind]}" alt="${labelQR(kind)} QR 碼"></button><small>點圖放大投影，也可下載 PNG</small><a href="${url}" rel="noopener" target="_blank">${url.slice(8)}</a></div>`;
};
const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5"/></svg>';
const download=`<a class="ws-btn" href="${release+exe}">${icon}下載 Windows 安裝程式</a>`;
const fine=`<p class="ws-meta">Windows x64　·　${version}　·　約 ${mb} MB</p>`;
const level=`<p class="ws-label">教師實作研習　／　${pages} 頁</p>`;
const title=`<h1>MyPad <span>${label}</span></h1>`;
const desc=`<p class="ws-desc">${lead}</p>`;
const book=`<div class="ws-block ws-sub"><p class="ws-label">MyPad　${label}</p><h2>在教師電腦安裝 MyPad</h2>${fine}${download}<button class="ws-text" data-ws-copy="${release+exe}">複製安裝檔連結</button><p class="ws-meta">學生用瀏覽器加入，不用安裝程式。${notes}</p><div class="ws-actions"><a href="${release+cfg.offline}">完整離線部署包</a><a href="${release+cfg.offline}.sha256">SHA-256 校驗檔</a></div>`;
const status='<input class="ws-url" aria-label="可手動複製的連結" readonly hidden><p class="ws-status" role="status"></p>';
const close='<button type="button" data-ws-close>關閉 ×</button>';
const install=`<dialog class="ws ws-dialog" id="wsInstall" aria-labelledby="wsCaption"><div class="ws-head"><strong id="wsCaption">程式下載</strong>${close}</div><div class="ws ws-split">${book}${status}</div>${qr('install')}</div></dialog>`;
const projector=`<dialog class="ws ws-project ws-dialog" id="wsProject" aria-labelledby="wsProjectTitle"><div class="ws-head"><strong id="wsProjectTitle">研習 QR 碼</strong>${close}</div><img class="ws-projection" alt="投影 QR 碼"><a class="ws-target" target="_blank" rel="noopener"></a><div class="ws-actions"><a class="ws-btn" download>下載 PNG</a><button class="ws-action" data-ws-copy>複製網址</button></div>${status}</dialog>`;
const cover=`<template id="wsCover"><div class="ws ws-split"> <div class="ws-block">${level}${title}${desc}<div class="ws-actions">${download}<button data-ws-start class="ws-next coverlink">開始研習 →</button></div>${fine}<div class="ws-links"><button class="ws-text" data-ws-jump="4">安裝教學</button><button class="ws-text" data-ws-open>程式下載碼</button><button class="ws-text" data-ws-theme>$THEME</button></div></div>${qr('course')}</div></template>`;
const css=read('tools/workshop/ui.css')+'\n'+read('tools/workshop/edition.css');
const controls=read('tools/workshop/controls.js')+'\n';
function embed(html,theme){
 const part=theme?cover.replace('$THEME',theme==='blue'?'墨綠版':'霧藍版')+install:'';
 return html.replace('</head>',()=>'<style id="wsStyle">'+css+'</style></head>')
   .replace('<body>',`<body data-workshop="${repo.split('/')[1]}">`)
   .replace('</body>',()=>part+projector+'<script>'+controls+'</script></body>');
}
const hero=`<div class="ws ws-split ws-home"><div class="ws-block">${level}${title}${desc}<div class="ws-actions"><a class="ws-btn" href="${blue}">播放霧藍版</a><a class="ws-btn ws-alt" href="${green}">播放墨綠版</a></div><div class="ws-links"><a href="#download">下載 Windows 程式 ↓</a><a href="#resources">取得離線教材 ↓</a></div></div>${qr('course')}</div>
<section id="download" class="ws ws-split ws-download">${book}${status}</div>${qr('install')}</section>
<section id="resources" class="ws ws-directory"><h2>研習教材與校驗檔</h2><p>下載單檔 HTML，即可離線查看第 6 頁的登入資料流向圖。完整部署包含安裝程式，說明包僅含教學文件。</p><div class="ws-actions"><a href="${blue}" download>霧藍 HTML</a><a href="${green}" download>墨綠 HTML</a><a href="${release+deckName}.zip">雙配色簡報 ZIP</a><a href="${release+deckName}.zip.sha256">簡報校驗檔</a></div>
<div class="ws-actions"><a href="${release+cfg.offline}">完整離線部署包</a><a href="${release+cfg.offline}.sha256">離線包校驗檔</a><a href="${release+zip}">離線說明包</a><a href="${release+sum}">說明包校驗檔</a>${it?`<a href="${release+it}">教師部署包</a><a href="${release+itSum}">教師部署包校驗檔</a>`:''}<a href="${base}/releases/tag/${version}">正式發布頁</a></div><p class="ws-meta">兩色內容相同，下載單一 HTML 即可離線播放。首次登入與下載安裝檔需要網路連線。</p></section>`;
const home=read('tools/workshop/home.html').replace('<!--WORKSHOP-->',()=>hero);
write(folder+cfg.home,guideLinks(embed(home),'../'));


// build-guides.mjs 先更新原本的版型入口。把本版圖檔和樣式一併內嵌，單獨下載仍可使用。
const data={};
for(const name of fs.readdirSync(path.join(root,folder,'assets'))){
 if(!/\.(png|svg)$/i.test(name))continue;
 const mime=name.endsWith('.svg')?'svg+xml':'png';
 data[name]='data:image/'+mime+';base64,'+fs.readFileSync(path.join(root,folder,'assets',name)).toString('base64');
}
// 啟動器說明也會單獨交付，和兩套簡報共用同一張內嵌圖。
const helpFile='src/desktop/help.html';
const help=read(helpFile);
const flowImage=data['login-flow.png'];
const flowSource=/(<details id="login-flow">[^]*?<img[^>]*?src=")[^"]+/;
if(!flowImage || !flowSource.test(help)) throw Error('缺少登入資料流向圖或說明插圖');
const updated=help.replace(flowSource,(_,before)=>before+flowImage);
if(updated!==help) write(helpFile,updated);

const src=read(folder+'content.js'),deck=read(folder+'deck.js');
for(const [file,theme] of [[blue,'blue'],[green,'forest']]){
 const document=read(folder+file)
  .replace('<link rel="stylesheet" href="deck.css">',()=>'<style>'+read(folder+'deck.css')+'</style>')
  .replace(/<a class="tool optional" href="index.html">下載<\/a>/,'<button type="button" class="tool ws-open" data-ws-open>下載</button>')
  .replace('class="brand" href="index.html"','class="brand" href="'+menu+'"')
  .replace('src="assets/guide-qr.svg"','src="'+data['guide-qr.svg']+'"')
  .replace('href="assets/guide-qr.png"','href="'+data['guide-qr.png']+'"')
  .replace('<script src="content.js"></script><script src="deck.js"></script>',()=>'<script>const media='+JSON.stringify(data)+';\n'+src+'\n</script><script>'+deck+'</script>');
 if(!document.includes('const media=')||!document.includes('data-ws-open'))throw Error('請檢查教學入口版型');
 write(folder+file,withTeacherGuide(embed(document,theme), read('docs/MyPad-AI-API.html'),'local',read('docs/MyPad-AI-Lesson.html')));
}
