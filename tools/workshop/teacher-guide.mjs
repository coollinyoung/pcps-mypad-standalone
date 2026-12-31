import {readFileSync} from "node:fs";
// Keep a local copy inside each standalone HTML deck, including a single-file download.
export function withTeacherGuide(html, guide, edition, lesson) {
  const sheet = readFileSync(new URL('../../docs/WORKSHOP-B.html',import.meta.url),'utf8');
  const practice = '<details style="max-width:794px;margin:16px auto;padding:14px;background:white"><summary style="cursor:pointer;color:#075f60;font-weight:700">教師研習實作｜上課前檢查、備份、共作與 AI 連線</summary><iframe title="教師研習實作" style="border:none;width:100%;height:72vh" srcdoc="'+sheet.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe></details>';
  guide=guide.replace('</nav>',()=>'</nav>'+practice);
  const lessonSheet = readFileSync(new URL('../../docs/WORKSHOP-C.html',import.meta.url),'utf8');
  const lessonPractice = '<details style="max-width:794px;margin:16px auto;padding:14px;background:white"><summary style="cursor:pointer;color:#075f60;font-weight:700">教師研習實作｜日照觀察課的七個教學步驟</summary><iframe title="教師研習實作" style="border:none;width:100%;height:72vh" srcdoc="'+lessonSheet.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe></details>';
  guide=guide.replace('</nav>',()=>'</nav>'+lessonPractice);
  const helper = /<!--teacher-guide:start-->[\s\S]*?<!--teacher-guide:end-->/g;
  const clean = html.replace(helper, '');
  const wrap = part => '<!--teacher-guide:start-->' + part + '<!--teacher-guide:end-->';
  const before = {
    win: '<button id="wsButton"',
    local: '<button class="tool" id="open-outline"',
    cloud: '<button id="downloadButton"',
  }[edition];
  if (!clean.includes(before) || !clean.includes('</body>')) throw Error('Check workshop navigation');
  const button = kind => '<button type="button" class="' + kind + '" data-lesson title="AI 助教課例，三欄六篇">AI 課例</button>' + '<button class="' + kind + '" type="button" data-teacher-guide title="Gemini 與 OpenAI 金鑰申請及串接圖解">API 圖解</button>';
  const code = '<script>(()=>{let url;document.addEventListener("click",event=>{if(!event.target.closest("[data-teacher-guide]"))return;event.preventDefault();event.stopPropagation();if(!url){const bytes=Uint8Array.from(atob("'+Buffer.from(guide).toString('base64')+'"),ch=>ch.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:"text/html;charset=utf-8"}))}window.open(url,"_blank","noopener,noreferrer")},true)})();</script>';
  const css = '<style>[data-teacher-guide]{white-space:nowrap;cursor:pointer}@media(max-width:620px){[data-teacher-guide]:not(.ws-text){font-size:12px!important;padding:5px!important;min-width:0!important}}@media(max-width:430px){.site-header .wordmark{font-size:0;gap:0;letter-spacing:0}.site-header .header-tools{gap:2px}.site-header{gap:3px;padding-inline:6px}.site-header .icon-button{width:32px}.site-header .header-tools button#downloadButton{padding-inline:6px}body[data-workshop="cloudlogin-mypad"] nav button{padding:0 4px;min-width:26px}}@media(max-width:364px){body[data-workshop="cloudlogin-mypad"] nav button{font-size:12px;padding:0 3px}}@media(min-width:431px) and (max-width:540px){.site-header .header-tools{gap:3px}}</style>';
  return clean.replace(before,()=>wrap(button(edition === 'local' ? 'tool' : 'guide-link'))+before)
    .replace('<button class="ws-text" data-ws-jump=',prefix=>wrap(button('ws-text'))+prefix)
    .replace('</body>',()=>wrap(css+code+withLesson(lesson))+'</body>');
}

export function guideLinks(html, prefix) {
  const start = '<div class="ws-links">';
  if (!html.includes(start)) throw Error('Check workshop home');
  return html.replace(/<!--guide-links-->[\s\S]*?<!--guide-end-->/g,'').replace(start,()=>start+
    '<!--guide-links--><a href="'+prefix+'WORKSHOP-C.html">課堂教學研習講義</a><a href="'+prefix+'MyPad-Teacher-Workshop.pptx">教師研習 PowerPoint</a><a href="'+prefix+'MyPad-AI-Lesson.html">AI 助教課例</a><a href="'+prefix+'MyPad-AI-API.html">Gemini 與 OpenAI 金鑰圖解</a><a href="'+prefix+'MyPad-AI-API.pdf" download>下載講義 PDF</a><!--guide-end-->');
}


// Keep the practice chapter inside each single-file presentation, including file://.
function withLesson(lesson) {
  const payload = Buffer.from(lesson).toString('base64');
  return '<style>'+
    'a[data-lesson]{text-decoration:underline;text-underline-offset:.2em;color:inherit;font-weight:700;cursor:pointer}'+
    'button[data-lesson]{cursor:pointer;white-space:nowrap}'+
    '@media(max-width:1040px){button[data-lesson]:not(.ws-text){display:none!important}}'+
    '#practiceDialog{padding:0;border:0;border-radius:0;margin:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;background:#fff}'+
    '#practiceDialog:not([open]){display:none!important}#practiceDialog iframe{border:0;width:100%;height:100%;display:block}'+
    'body:has(#practiceDialog[open]){overflow:hidden}</style>'+
    '<dialog id="practiceDialog" aria-label="AI 助教課例"><iframe title="校園裡，哪裡最涼快？"></iframe></dialog>'+
    '<script>(()=>{const layer=document.getElementById("practiceDialog"),frame=layer.querySelector("iframe");'+
    'document.addEventListener("click",event=>{if(!event.target.closest("[data-lesson]"))return;event.preventDefault();event.stopImmediatePropagation();'+
    'const forest=/^(forest|green)$/.test(document.documentElement.dataset.theme||"")||document.body.dataset.edition==="green";'+
    'const html=new TextDecoder().decode(Uint8Array.from(atob("'+payload+'"),ch=>ch.charCodeAt(0)));'+
    'frame.srcdoc=forest?html.replace("<html lang=",\x27<html data-palette="forest" lang=\x27):html;'+
    'layer.showModal();frame.focus();},true);'+
    'window.addEventListener("message",event=>{if(event.source===frame.contentWindow&&event.data==="myp-lesson-close"&&layer.open)layer.close()});'+
    'layer.addEventListener("close",()=>{frame.removeAttribute("srcdoc")});})();</script>';
}
