// Keep a local copy inside each standalone HTML deck, including a single-file download.
export function withTeacherGuide(html, guide, edition) {
  const helper = /<!--teacher-guide:start-->[\s\S]*?<!--teacher-guide:end-->/g;
  const clean = html.replace(helper, '');
  const wrap = part => '<!--teacher-guide:start-->' + part + '<!--teacher-guide:end-->';
  const before = {
    win: '<button id="wsButton"',
    local: '<button class="tool" id="open-outline"',
    cloud: '<button id="downloadButton"',
  }[edition];
  if (!clean.includes(before) || !clean.includes('</body>')) throw Error('Check workshop navigation');
  const button = kind => '<button class="' + kind + '" type="button" data-teacher-guide title="Gemini 與 OpenAI 金鑰申請及串接圖解">API 圖解</button>';
  const code = '<script>(()=>{let url;document.addEventListener("click",event=>{if(!event.target.closest("[data-teacher-guide]"))return;event.preventDefault();event.stopPropagation();if(!url){const bytes=Uint8Array.from(atob("'+Buffer.from(guide).toString('base64')+'"),ch=>ch.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:"text/html;charset=utf-8"}))}window.open(url,"_blank","noopener,noreferrer")},true)})();</script>';
  const css = '<style>[data-teacher-guide]{white-space:nowrap;cursor:pointer}@media(max-width:620px){[data-teacher-guide]:not(.ws-text){font-size:12px!important;padding:5px!important;min-width:0!important}}@media(max-width:430px){.site-header .wordmark{font-size:0;gap:0;letter-spacing:0}.site-header .header-tools{gap:2px}.site-header{gap:3px;padding-inline:6px}.site-header .icon-button{width:32px}.site-header .header-tools button#downloadButton{padding-inline:6px}body[data-workshop="cloudlogin-mypad"] nav button{padding:0 4px;min-width:26px}}@media(max-width:364px){body[data-workshop="cloudlogin-mypad"] nav button{font-size:12px;padding:0 3px}}@media(min-width:431px) and (max-width:540px){.site-header .header-tools{gap:3px}}</style>';
  return clean.replace(before,()=>wrap(button(edition === 'local' ? 'tool' : 'guide-link'))+before)
    .replace('<button class="ws-text" data-ws-jump=',prefix=>wrap(button('ws-text'))+prefix)
    .replace('</body>',()=>wrap(css+code)+'</body>');
}

export function guideLinks(html, prefix) {
  const start = '<div class="ws-links">';
  if (!html.includes(start)) throw Error('Check workshop home');
  return html.replace(/<!--guide-links-->[\s\S]*?<!--guide-end-->/g,'').replace(start,()=>start+
    '<!--guide-links--><a href="'+prefix+'MyPad-AI-API.html">Gemini 與 OpenAI 金鑰圖解</a><a href="'+prefix+'MyPad-AI-API.pdf" download>下載講義 PDF</a><!--guide-end-->');
}

