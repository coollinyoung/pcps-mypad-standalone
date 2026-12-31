import { setupSketch } from './sketch-client.js';
import {emptyInk,cleanInk,figureLabels,joinInk} from './wall-ink.js';

// INK-03、COL-05 共用同一個圖庫。資料只帶內建代號及兩個角，向量輪廓由本機產生。
const stationery = {
 pencil: 'M2 98 L9 72 78 3 Q82 -1 86 3 L97 14 Q101 18 97 22 L28 91 Z M9 72 L20 76 24 85 28 91 M20 76 L80 16 M68 13 L87 32 M74 7 L93 26 M6 86 L14 94',
 rubber: 'M3 62 L48 5 Q53 -1 59 3 L97 33 Q102 37 97 44 L53 98 35 98 4 74 Q-1 70 3 62 Z M24 35 L72 74 M34 98 L99 98',
 compass: 'M46 12 L46 1 54 1 54 12 M38 24 C38 8 62 8 62 24 C62 40 38 40 38 24 Z M43 34 L9 88 19 91 50 37 81 91 91 88 57 34 M14 90 L9 100 M86 90 L91 100 M19 59 L81 59 M50 54 L50 64 M48 24 L52 24',
 set45:'M0 0 L0 100 100 100 Z M17 41 L17 83 59 83 Z M0 90 L10 90 10 100',
 set30:'M0 0 L0 100 100 100 Z M12 36 L12 84 60 84 Z M0 84 L9 84 9 100',
 ruler:'M0 0 L100 0 100 100 0 100 Z'+Array.from({length:19},(_,i)=>' M'+(i+1)*5+' 0 L'+(i+1)*5+' '+((i+1)%5?28:54)).join(''),
 protractor:'M0 100 C0 -33.333 100 -33.333 100 100 Z M19 100 C19 17.333 81 17.333 81 100 M50 100 L50 84'+
   Array.from({length:17},(_,i)=>{
     const a=(i+1)*Math.PI/18, r=(i+1)%3?0.88:0.76;
     const pos=k=>[50+50*k*Math.cos(a),100-100*k*Math.sin(a)].join(' ');
     return ' M'+pos(1)+' L'+pos(r);
   }).join('')
};
const ratios={square:1,circle:1,star:1,pencil:1,rubber:1.34,compass:.83,set45:1,set30:Math.sqrt(3),ruler:4,protractor:2};
// 書寫、標記與擦除工具共用原生游標，箭頭尖端和熱點都在 (2, 2)。縮放只影響畫布，不偏移事件座標。
const pointerSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' +
  '<path d="M2 2 L4 26 L10 20 L15 30 L21 27 L16 17 L26 16 Z" fill="#7c3aed" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>';
const inkCursor = 'url("data:image/svg+xml,' + encodeURIComponent(pointerSvg) + '") 2 2, default';

function figureBox(key,start,finish,unit=1){
 const [x,y]=start,dx=finish[0]-x,dy=finish[1]-y;
 const k=ratios[key];
 if(Math.hypot(dx,dy)<5*unit){
  const w=(key==='ruler'?160:110)*unit,h=w/(k||1.45);
  return [[x-w/2,y-h/2],[x+w/2,y+h/2]];
 }
 let w=Math.max(8*unit,Math.abs(dx)),h=Math.max(8*unit,Math.abs(dy));
 if(k){ const edge=Math.max(w,h,12*unit);w=edge*Math.min(k,1);h=edge/Math.max(k,1) }
 return [start,[x+(dx<0?-w:w),y+(dy<0?-h:h)]];
}
function figurePath(key,[[x1,y1],[x2,y2]]){
 const x=Math.min(x1,x2),y=Math.min(y1,y2),w=Math.abs(x2-x1),h=Math.abs(y2-y1);
 const xy=(a,b)=>[x+a*w/100,y+b*h/100].map(n=>Number(n.toFixed(3))).join(' ');
 if(key==='circle'||key==='ellipse'){
  const arc=' A'+w/2+' '+h/2+' 0 1 1 ';
  return 'M'+xy(0,50)+arc+xy(100,50)+arc+xy(0,50)+' Z';
 }
 const plain={rectangle:'M0 0 L100 0 100 100 0 100 Z',square:'M0 0 L100 0 100 100 0 100 Z',
  triangle:'M50 0 L100 100 0 100 Z',trapezoid:'M24 0 L76 0 100 100 0 100 Z',
  diamond:'M50 0 L100 50 50 100 0 50 Z',parallel:'M24 0 L100 0 76 100 0 100 Z'};
 const template=plain[key]||stationery[key];
 if(template)return template.replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,a,b)=>xy(+a,+b));
 const n={pentagon:5,hexagon:6,octagon:8,star:10}[key];
 const vertices=Array.from({length:n},(_,i)=>{
  const a=2*Math.PI*i/n-Math.PI/2+(n===8?Math.PI/8:0),r=key==='star'&&i%2 ? .42 : 1;
  return [r*Math.cos(a),r*Math.sin(a)];
 });
 const fit=j=>{const t=vertices.map(p=>p[j]),min=Math.min(...t);return v=>100*(v-min)/(Math.max(...t)-min)};
 const fx=fit(0),fy=fit(1);
 return 'M'+vertices.map(([a,b])=>xy(fx(a),fy(b))).join(' L')+' Z';
}
// 依實際輪廓擦除，空心圖形中央不會擋住其他筆跡。
function hitFigure(mark,p,r){
 const ctx=hitFigure.ctx ||= document.createElement('canvas').getContext('2d');
 ctx.lineWidth=2*r+mark.w;ctx.lineJoin=ctx.lineCap='round';
 return ctx.isPointInStroke(new Path2D(figurePath(mark.figure,mark.points)),...p);
}
function figurePicker(parent,select){
 const host=document.createElement('div');
 host.style.display='contents';parent.append(host);
 const shadow=host.attachShadow({mode:'open'});
 shadow.innerHTML=`<style>
 *{box-sizing:border-box}
 dialog{width:min(580px,96vw);max-width:96vw;max-height:92vh;max-height:92dvh;padding:17px;border:1px solid #c3dad6;border-radius:21px;color:#173e39;background:#fff;box-shadow:0 15px 64px #092f2e38;font:15px/1.4 system-ui,sans-serif;overscroll-behavior:contain;pointer-events:auto}
 dialog::backdrop{background:#12373462}
 header{display:flex;align-items:center;justify-content:space-between;gap:6px}
 h2{font-size:20px;margin:0}h3{font-size:14px;margin:12px 0 6px;color:#41685f}
 p{margin:4px 0 0;color:#486660;font-size:13px}
 section{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
 button{cursor:pointer;background:#f2f8f6;color:#14554f;font:600 13px system-ui,sans-serif;min-height:40px;border:1px solid #d6e6e0;border-radius:11px;padding:5px;display:grid;justify-items:center;align-content:center;gap:4px}
 header button{width:40px;font-size:20px}
 section+ h3+section button{background:#fffaec;color:#845019;border-color:#f0dfb8}
 button:hover{box-shadow:inset 0 0 0 2px #168579}
 section button[aria-pressed=true]{background:#106e66;color:white;border-color:#106e66}
 button:focus-visible{outline:3px solid #9064d9;outline-offset:1px}
 svg{width:33px;height:33px;overflow:visible}
 @media(max-width:530px){section{grid-template-columns:repeat(4,minmax(0,1fr))}dialog{padding:12px}button{font-size:12px;padding:4px 0}svg{width:29px;height:29px}}
 </style><dialog aria-label="選擇圖形"><header><h2>圖形</h2><button type="button" aria-label="關閉圖形">×</button></header>
 <p>點一下放置，或拖曳調整大小。可連續繪製同一圖形。</p>
 <h3>幾何圖形</h3><section></section><h3>文具圖形</h3><section></section></dialog>`;
 const dlg=shadow.querySelector('dialog'),sections=shadow.querySelectorAll('section');
 for(const [key,label] of Object.entries(figureLabels)){
  const b=document.createElement('button');b.type='button';b.dataset.figure=key;
  const k=ratios[key]||1.22,w=34*Math.min(k,1),h=34/Math.max(k,1);
  const d=figurePath(key,[[20-w/2,20-h/2],[20+w/2,20+h/2]]);
  b.innerHTML='<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"><path d="'+d+'"/></svg>'+label;
  b.onclick=()=>{dlg.close();select(key)};
  sections[stationery[key]?1:0].append(b);
 }
 dlg.querySelector('header button').onclick=()=>dlg.close();
 dlg.onkeydown=e=>e.stopPropagation();
 return {close:()=>dlg.close(),open(key){
  for(const b of dlg.querySelectorAll('[data-figure]'))b.setAttribute('aria-pressed',b.dataset.figure===key);
  dlg.showModal();dlg.querySelector('[aria-pressed=true]')?.focus();
 }};
}

export function setupWallInk(api,getContext,refresh){
const root=document.createElement('div');
root.id='wallInkLayer';root.hidden=true;
root.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:8';
document.body.append(root);
const ui=root.attachShadow({mode:'open'});
ui.innerHTML="<style>*{box-sizing:border-box}\nbody{margin:0;height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden}\n[hidden]{display:none!important}\nbutton{border:0;font:inherit;font-weight:650;color:inherit;background:none;display:inline-flex;gap:7px;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;border-radius:11px;cursor:pointer;touch-action:manipulation;white-space:nowrap}\nbutton:hover:not(:disabled){background:#e5efeb}\nbutton:disabled{opacity:.32;cursor:default}\nbutton:focus-visible,[tabindex]:focus-visible{outline:3px solid #a773f1;outline-offset:2px}\nsvg.icon{height:21px;width:21px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle}\nsvg.icon{height:21px;width:21px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle}\nheader,.row,.group,.item,.hero,footer,nav{display:flex;align-items:center}\n#ink{position:absolute;inset:0;z-index:2;width:100%;height:100%;pointer-events:none;touch-action:none}\n#port.active #ink{pointer-events:auto}\n#port.active{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}\n#port.active+footer{display:none}\nfooter{font-size:13px;padding:8px var(--side) calc(8px + env(safe-area-inset-bottom));line-height:1.55;gap:12px;background:#fbfdfa;border-top:1px solid var(--line);color:#536c67}\nfooter .row{gap:8px}\nfooter .icon{width:17px;height:17px;color:#19766d}\n#tools{position:fixed;bottom:calc(58px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:9px 10px;background:white;color:#2a4945;box-shadow:0 9px 38px #092d2930,0 2px 6px #092d2912;border:1px solid #d6e1dc;border-radius:21px;max-width:calc(100% - 20px);font-size:14px}\n.group{gap:2px}\n.group+.group{border-left:1px solid #dce5e1;padding-left:8px}\n#tools button{padding:0}\n#tools .tool{flex-direction:column;gap:2px;font-size:12px;padding:4px 7px;min-width:50px;min-height:55px}\n#tools .tool[aria-pressed=true]{color:#fff;background:#116e66}\n#tools .tool .icon{width:23px;height:23px}\n#choices .step-dot{display:grid;place-items:center;min-width:23px;height:23px;border-radius:18px;padding:0 3px;color:white;background:var(--step);box-shadow:0 0 0 1.5px white;font:bold 15px \"Segoe UI\",sans-serif;line-height:1}\n#choices .step-dot.long{font-size:11px}\n#palette{justify-content:center;min-width:349px}\n#tools #resetNumber{color:var(--teal);font-size:13px;min-width:64px;background:#eaf4f0}\n#tools #resetNumber:hover:not(:disabled){background:#d5ede3}\n#stamps{display:flex;gap:1px}\n#tools .stamp-choice{min-width:46px;min-height:55px;font-size:12px;flex-direction:column;gap:0;line-height:1.4}\n#tools .stamp-choice svg{width:35px;height:35px}\n#tools .stamp-choice[aria-pressed=true]{color:#0a514d;background:#e5f5f0;box-shadow:inset 0 0 0 2px #15817a}\n#tools .sized #size i{border-radius:50%}\n#tools .sized .sample{background:#216d68;border-radius:50%}\n#lines{pointer-events:none}\n.color{position:relative}\n.color i{width:25px;height:25px;background:var(--c);border-radius:50%;display:grid;place-items:center;color:#fff;outline-offset:3px}\n.color i .icon{width:17px;stroke-width:3;visibility:hidden}\n.color[aria-pressed=true] i{outline:2px solid var(--c)}\n.color[aria-pressed=true] .icon{visibility:visible}\n#size{display:flex;gap:4px;flex-direction:column;justify-content:center;min-width:52px;font-size:12px}\n#size i,.sample{display:block;width:30px;border-radius:20px;background:currentColor}\n#sizeBox{position:relative}\n#widths{position:absolute;bottom:calc(100% + 23px);left:50%;transform:translateX(-50%);background:white;border-radius:16px;border:1px solid var(--line);padding:6px;box-shadow:0 6px 30px #12393230}\n#widths button{display:flex;width:108px;gap:14px;font-size:15px}\n#widths [aria-pressed=true]{background:#e2f1ed;color:#106a63}\n#clear{color:#a73739}\n#tools #done,#confirm{padding:0 16px;color:white;background:var(--dark);font-size:15px}\n#tools #done:hover,#confirm:hover{background:#235d58}\n#status{position:fixed;bottom:var(--tip,60px);left:50%;transform:translateX(-50%);border-radius:12px;color:#fff;background:#173c39ed;width:max-content;max-width:90vw;box-shadow:0 3px 16px #1224;padding:10px 15px;font-size:14px;pointer-events:none;z-index:3}\n#status:empty{display:none}\ndialog{color:#153936;border:0;border-radius:21px;box-shadow:0 15px 70px #113d3945;width:min(365px,92vw);padding:24px}\ndialog::backdrop{background:#102f3159}\ndialog h2{font-size:21px}\ndialog p{margin:12px 0 23px;line-height:1.6;color:var(--sub)}\ndialog .row{justify-content:flex-end;gap:10px}\n#confirm{background:#ae353b}\n#confirm:hover{background:#98252c}\n@media(max-width:1050px){\n #tools{gap:4px;padding:7px}\n #tools .tool{min-width:45px;padding:4px}\n #palette{min-width:323px}\n #tools .stamp-choice{min-width:43px}\n #tools #size{min-width:44px}\n .group{gap:0}\n .group+.group{padding-left:4px}\n #tools #done{padding:0 10px}\n}\n@media(max-width:1100px){\n .tagline{display:none}\n #tools{display:grid;grid-template-columns:auto auto;gap:3px 7px;justify-items:center;padding:7px 9px}\n #palette{grid-column:1;grid-row:2;padding-left:0;border:none}\n #actions{grid-area:1/2}\n #tools #done{grid-area:2/2;width:100%;min-height:42px}\n #tools .tool{min-width:48px}\n #tools #widths{bottom:calc(100% + 78px);left:auto;right:-30px;transform:none}\n}\n@media(max-width:610px){\n header{gap:6px;padding:8px 12px;padding-top:calc(8px + env(safe-area-inset-top))}\n .wordmark{font-size:23px}\n nav{gap:6px}nav button{padding:0 10px}\n #full span,footer span:last-child{display:none}\n .hero{padding:12px var(--side);align-items:start;position:relative}\n .hero p{font-size:14px}\n .hero h1{min-height:39px;gap:7px}\n h1 span{font-size:11px;padding:3px 5px}\n #zoom{position:absolute;right:12px;top:9px;font-size:13px;border:none;background:none}\n #actual{min-width:43px}\n #zoom button{padding:0;min-width:35px}\n #wall{padding-top:17px}\n}\n@media(max-width:635px){\n #tools{width:min(392px,calc(100vw - 12px));max-width:none;gap:4px 0;padding:6px;border-radius:16px;grid-template-columns:1fr 1fr}\n #tools .tool{padding:3px 1px;min-width:0;flex:1;font-size:12px;min-height:48px}\n #choices{grid-column:1/3;width:100%}\n #tools .group+.group{padding-left:0;border:none}\n #tools .color{min-width:0;flex:1}\n #tools #size{min-width:40px}\n #tools #resetNumber{min-width:60px}\n .color i{width:22px;height:22px}\n #tools #palette{grid-column:1/3;width:100%;min-width:0;padding-block:3px;border-block:1px solid #e2ebe7}\n #stamps{flex:1}\n #tools .stamp-choice{min-width:0;flex:1;min-height:49px;font-size:11px}\n #tools .stamp-choice svg{width:31px;height:31px}\n #actions{grid-area:3/1;width:100%;justify-content:space-evenly}\n #tools #done{grid-area:3/2;justify-self:end;width:85%}\n #tools #widths{right:0;bottom:calc(100% + 68px)}\n}\n@media(max-height:420px){#tools #widths{display:flex;right:0;transform:none;left:auto}#tools #widths button{width:76px;gap:6px}}\n@media(max-height:520px){.hero{padding-block:4px}.hero p{display:none}.hero h1{font-size:20px;min-height:40px}#zoom{top:2px}header{padding-block:4px}#tools{bottom:44px}}\n\n:host{--line:#d3e0dc;--dark:#163e3c;--teal:#116e66;--sub:#506361;font:15px \"Microsoft JhengHei\",system-ui,sans-serif;color:#173834}\n#ink{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}\n#tools,#ask,#prefs,#saving{pointer-events:auto}\n#prefs{position:fixed;bottom:var(--toolTop);left:50%;transform:translateX(-50%);width:min(320px,96vw);padding:14px 18px;border-radius:16px;background:white;z-index:9;box-shadow:0 4px 24px #133a3544;max-height:50vh;overflow:auto}\n#prefs label{display:flex;align-items:center;justify-content:space-between;min-height:44px}\n#prefs input{width:20px;height:20px;accent-color:#126d68}\n#prefs p{font-size:13px;line-height:1.6}\n#tools #inkPrefs{border:1px solid #d2dfdb}\n#saving{position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:7;border-radius:12px;background:#16443f;color:white;padding:8px 12px;max-width:80vw;font-size:14px}\n#saving:has(#retry[hidden]){pointer-events:none}\n#retry{margin-left:10px;background:#fff;color:#16443f}\n#status{z-index:6}\n#port.active[data-tool=hand] #ink{touch-action:auto;pointer-events:none;cursor:grab}\n#port.active[data-tool=hand] #ink:active{cursor:grabbing}\n#tools{z-index:5}\n@media(max-width:1110px) and (min-width:891px){#tools{gap:2px;padding:6px}#tools .tool{min-width:44px;padding:3px}#tools .group{gap:0}#tools .group+.group{padding-left:4px}#palette{min-width:318px}#tools .stamp-choice{min-width:43px}#tools #size{min-width:43px}#tools .color{min-width:41px}#tools #done{padding:0 10px}}\n\n@media(max-width:1100px){#tools #inkPrefs{grid-area:2/2;justify-self:start}#tools #done{grid-area:2/2;justify-self:end;width:60%}}\n@media(max-width:635px){#tools #inkPrefs{grid-area:3/2}#tools #done{grid-area:3/2}#tools{bottom:54px}}\n@media(max-width:410px){#tools .tool{font-size:11px;white-space:normal}#tools #choices .tool:last-child{flex:1.6}}@media(min-width:1101px) and (max-width:1150px){#tools{gap:3px;padding:5px}#tools .tool{padding:3px;min-width:40px}.group{gap:1px}#tools .stamp-choice{min-width:40px}}#tools .tool[data-tool=box]{white-space:nowrap} @media(min-width:636px) and (max-width:1280px){#tools{padding:5px;gap:3px}#tools .tool{min-width:39px;padding:3px;font-size:11px}#tools .group{gap:1px}}@media(max-width:740px){#tools #choices{flex-wrap:wrap;justify-content:center}#tools #choices .tool{min-width:42px;flex:1 0 15%;min-height:40px;font-size:11px;white-space:nowrap}#tools #choices .tool[data-tool=box]{min-width:48px}#tools #choices .tool .icon{width:20px;height:20px}}@media(max-height:430px){#tools #choices .tool{min-height:36px;padding:1px}#tools{bottom:4px}}</style><div id=\"port\"><svg id=\"ink\" xmlns=\"http://www.w3.org/2000/svg\" aria-label=\"牆面筆跡\" aria-hidden=\"true\"><g id=\"lines\" fill=\"none\" stroke-linejoin=\"round\" stroke-linecap=\"round\"></g></svg></div><section id=\"tools\" role=\"group\" aria-label=\"電子白板工具列\" hidden>\n  <div id=\"choices\" class=\"group\" role=\"group\" aria-label=\"繪圖工具\"></div>\n  <div id=\"palette\" class=\"group\" role=\"group\" aria-label=\"工具選項\">\n    <div id=\"stamps\" role=\"group\" aria-label=\"選擇圖章\" hidden></div>\n    <div id=\"sizeBox\"><button id=\"size\" aria-controls=\"widths\" aria-expanded=\"false\" title=\"筆畫粗細\"><i></i><span>中</span></button><div id=\"widths\" role=\"group\" aria-label=\"筆畫粗細\" hidden></div></div>\n    <button id=\"resetNumber\" title=\"下個步驟從 1 開始，保留已畫的編號\" hidden>從 1 開始</button>\n  </div>\n  <div id=\"actions\" class=\"group\" role=\"group\" aria-label=\"筆跡操作\">\n    <button id=\"undo\" title=\"復原 (Ctrl+Z)\" aria-label=\"復原\"><i data-icon=\"undo\"></i></button>\n    <button id=\"redo\" title=\"重做 (Ctrl+Y)\" aria-label=\"重做\"><i data-icon=\"redo\"></i></button>\n    <button id=\"clear\" title=\"清除全部筆跡\" aria-label=\"清除全部筆跡\"><i data-icon=\"trash\"></i></button>\n  </div>\n  <button id=\"inkPrefs\" title=\"畫筆設定\" aria-label=\"畫筆設定\" aria-expanded=\"false\"><i data-icon=\"settings\"></i></button><button id=\"done\" title=\"收起工具列並保留筆跡\">完成</button>\n</section>\n<output id=\"status\" role=\"status\"></output>\n<dialog id=\"ask\" aria-labelledby=\"askTitle\"><h2 id=\"askTitle\">要清除所有筆跡嗎？</h2><p>只清除此頁的筆跡，保留看板內容。清除後仍可按「復原」。</p><form class=\"row\" method=\"dialog\"><button value=\"cancel\" autofocus>取消</button><button value=\"clear\" id=\"confirm\">清除筆跡</button></form></dialog>\n\n<div id=\"saving\" hidden role=\"status\"><span id=\"saveState\"></span><button id=\"retry\" hidden>重試</button></div>\n<aside id=\"prefs\" hidden>\n<strong>畫筆設定</strong>\n<label>此裝置顯示筆跡<input id=\"visible\" type=\"checkbox\" checked></label>\n<label>只用觸控筆書寫<input id=\"penOnly\" type=\"checkbox\"></label>\n<div id=\"admin\">\n<label>允許協同教師畫記<input id=\"allowCo\" type=\"checkbox\"></label>\n<label>學生端同步顯示<input id=\"broadcast\" type=\"checkbox\"></label>\n</div>\n<p>選「移動」可捲動看板。開啟觸控筆模式後，手指只移動畫面。筆跡隨看板保存，按「完成」收起工具列。</p></aside>\n";
const launch=document.createElement('button');
launch.type='button';launch.id='wallInkButton';launch.hidden=true;
launch.className='role-switch';launch.title='畫筆';launch.setAttribute('aria-label','畫筆');
document.getElementById('menuButton').before(launch);
const $=id=>id==='toggle'?launch:ui.getElementById(id);
const icons={
 figure:'M3 21h10V11H3Zm6-13 4-6 4 6zM21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 stamp:'M3 21h18M3 17v-2a3 3 0 0 1 3-3h3c.8-2-1-4-1-6a4 4 0 0 1 8 0c0 2-1.8 4-1 6h3a3 3 0 0 1 3 3v2Z',
 pen:'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4M4 16l4 4',
 hi:'m15 3 6 6-9 9-2-2-4 4-3-3 4-4-1-1zM7 11l6 6M3 21h11',
 line:'M4 20 20 4',box:'M3 8V4h4m4 0h3m4 0h3v4m0 4v2M3 12v2m0 3v3h4m3 0h2m1-3 6-6 4 4-6 6h-1z',
 eraser:'M7 20 3 16a2 2 0 0 1 0-3L13 3a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-9 9H7Zm0-11 9 8M11 20h10',
 hand:'M7 12V5a1.7 1.7 0 0 1 3.4 0v6-8a1.7 1.7 0 0 1 3.4 0v8-6a1.7 1.7 0 0 1 3.4 0v7-4a1.7 1.7 0 0 1 3.4 0v6c0 5-3 8-8 8-3 0-4-1-6-3l-4-6c-1-2 1-4 3-2l2 3',
 arrow:'M4 20 20 4M7 4h13v13',full:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
 settings:'M9 4l1-2h4l1 2 2 1 3 0 2 4-2 2v2l2 2-2 4h-3l-2 1-1 2h-4l-1-2-2-1H4l-2-4 2-2v-2L2 9l2-4h3zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
 undo:'M4 5v7h7M4 12C9 2 21 5 21 14c0 3-2 5-5 6',
 redo:'M20 5v7h-7m7 0C15 2 3 5 3 14c0 3 2 5 5 6',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5',
 question:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3v.1',
 check:'m5 12 5 5 9-10'
};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
ui.querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));
// 圖章與選單共用同一組內嵌向量圖。縮放時維持清晰，離線也不依賴裝置的表情符號字型。
const badges=[
 ['好寶寶','#c23759','#ffebef',
  '<g stroke="#804322" stroke-width="3" fill="#f5b472"><circle cx="-19" cy="-14" r="9"/><circle cx="19" cy="-14" r="9"/><rect x="-25" y="-22" width="50" height="43" rx="20"/></g>'+
  '<ellipse cy="8" rx="12" ry="9" fill="#fff2d7"/><path stroke="#542f23" stroke-width="4.5" d="M-10-4v2m20-2v2M-2 4h4"/><path d="M0 6v3q-3 5-7 1m7-1q3 5 7 1" stroke="#542f23" stroke-width="2.2" fill="none"/><path stroke="#ee785c" stroke-width="5" d="M-17 5h3m28 0h3"/>'],
 ['冠軍','#a74418','#fff0bd',
  '<g stroke="#91410b" stroke-width="3"><path fill="none" stroke-width="4" d="M-14-14H-28Q-28 2-12 3m26-17h14Q28 2 12 3"/><path fill="#ffbf24" d="M-18-21H18L16-5Q14 6 4 8V15H14V21H-14V15H-4V8Q-14 6-16-5Z"/></g>'+
  '<path d="M-12-16l1 10" stroke="#fff6aa" stroke-width="3"/><path d="M0-14l5-1V-2h4v4H-4v-4h4v-8l-4 2v-4Z" fill="#8b3c10"/>'],
 ['皇冠','#6645a5','#efe7ff',
  '<path d="M-26-11-12-1 0-19 12-1 26-11 20 18H-20Z" fill="#ffcb41" stroke="#994512" stroke-width="3"/><path d="M-20 10H20" stroke="#bb6215" stroke-width="3"/><g fill="#b44576" stroke="#7a2f65" stroke-width="2"><circle cx="-26" cy="-13" r="3.5"/><circle cy="-20" r="4"/><circle cx="26" cy="-13" r="3.5"/><path d="M0-6 5 1 0 7-5 1Z"/></g><path d="M-15 4h1m28 0h1" stroke="white" stroke-width="4"/>'],
 ['太棒了','#117267','#d8f8ed',
  '<path d="M0-26 9-11 27-8 14 5 17 23 0 14-17 23-14 5-27-8-9-11Z" fill="#ffd53f" stroke="#a26012" stroke-width="3"/><path d="M-7-2v2m14-2v2" stroke="#512b1a" stroke-width="4"/><path d="M-5 5Q0 12 5 5" fill="none" stroke="#512b1a" stroke-width="2.6"/><path d="M-12 4h1m22 0h1" stroke="#ec775e" stroke-width="3.5"/>'],
 ['加油','#c34925','#ffede0',
  '<g transform="rotate(35)" stroke="#853e34" stroke-width="2.6"><path d="M-6 12Q-7 21 0 28Q7 21 6 12" fill="#ffb71c"/><path d="M-9-1Q-22 8-19 19L-9 13H9L19 19Q22 8 9-1" fill="#f56642"/><path d="M-9 14Q-18-11 0-27Q18-11 9 14Z" fill="#fffdf4"/><path d="M-9-14Q-5-23 0-27Q5-23 9-14Z" fill="#f56642"/><circle cy="-2" r="6" fill="#66cddd"/></g>'],
 ['創意','#285ca5','#e0efff',
  '<path d="M-7 12C-7 5-16 5-16-7A16 16 0 0 1 16-7C16 5 7 5 7 12Z" fill="#ffce30" stroke="#ab6013" stroke-width="3"/><path d="M0 11V1L-5-4M0 1 5-4" fill="none" stroke="#aa5f16" stroke-width="2.7"/><path d="M-7 14H7M-5 20H5M-3 25H3" stroke="#234b80" stroke-width="4"/><path d="M-22-4h-6m50 0h6m-48-13-5-4m45 4 5-4" stroke="#e98b16" stroke-width="3.6"/>']
];
function badgeArt(index,mini=false){
 const [label,tint,paper,art]=badges[index];
 const ribbon='<path fill="'+tint+'" stroke="#fff" stroke-width="2" d="M-45 11Q0 18 45 11L41 25 45 36Q0 44-45 36L-41 25Z"/>'+
  '<text x="0" y="33" font-size="20" font-weight="900" letter-spacing="1" text-anchor="middle" fill="#fff">'+label+'</text>';
 return '<g stroke-linecap="round" stroke-linejoin="round"><circle r="46" fill="'+paper+'" stroke="white" stroke-width="6"/>'+
  '<circle r="45" fill="none" stroke="'+tint+'" stroke-width="4"/>'+
  (mini?'':'<circle r="39.5" fill="none" stroke="'+tint+'" stroke-width="2" stroke-dasharray="1 5"/>')+
  '<g transform="'+(mini?'scale(1.28)':'translate(0 -10)')+'">'+art+'</g>'+(mini?'':ribbon)+'</g>';
}
const tools=[['pen','畫筆'],['hi','螢光筆'],['step','步驟'],['line','直線'],['arrow','箭頭'],['figure','圖形'],['stamp','蓋章'],['eraser','橡皮擦'],['box','框選擦除'],['hand','移動']];
const palette=[['#df3946','紅'],['#1c64d6','藍'],['#078456','綠'],['#f3b018','黃'],['#152f42','黑']];
const sizes=['細','中','粗'];
const toolHints={line:'拖曳畫直線',box:'拖出矩形，放開擦除與範圍相交的整筆',figure:'選擇幾何或文具圖形',step:'每點一下增加一個步驟',stamp:'選擇圖章後點按牆面',arrow:'拖曳畫箭頭，點一下快速標示',eraser:'擦掉整筆',hand:'拖曳牆面'};
for(const [key,name] of tools){
 const glyph=key==='step'?'<span id="nextNumber" class="step-dot" aria-hidden="true">1</span>':icon(key);
 $('choices').insertAdjacentHTML('beforeend','<button class="tool" data-tool="'+key+'" aria-label="'+name+'" title="'+(toolHints[key]||name)+'">'+glyph+name+'</button>');
}
badges.forEach(([label],index)=>{
 $('stamps').insertAdjacentHTML('beforeend','<button class="stamp-choice" data-stamp="'+index+'" aria-label="'+label+'章" title="'+label+'章"><svg aria-hidden="true" viewBox="-50 -50 100 100">'+badgeArt(index,true)+'</svg>'+label+'</button>');
});
palette.forEach(([hex,name],i)=>$('sizeBox').insertAdjacentHTML('beforebegin','<button class="color" data-color="'+i+'" title="'+name+'色" aria-label="'+name+'色"><i style="--c:'+hex+'">'+icon('check')+'</i></button>'));
sizes.forEach((name,i)=>$('widths').insertAdjacentHTML('beforeend','<button data-size="'+i+'"><i class="sample" style="height:'+[2,4,8][i]+'px"></i>'+name+'</button>'));
const port=$('port'),ink=$('ink'),lines=$('lines');
let zoom=1,opened=false,mode='pen',gesture=null,records=[],undo=[],redo=[],timer;
const color={line:0,figure:1,pen:0,hi:3,arrow:0,step:0},size={line:1,figure:1,pen:1,hi:1,arrow:1,step:1,stamp:1};
const diameters={step:[28,38,52],stamp:[62,88,116]};
let nextNumber=1,stampIndex=0;
const brush=()=>mode==='hand'||mode==='eraser'||mode==='box'?'pen':mode;
const width=()=> (brush()==='hi'?[12,22,34]:[2.5,4.5,8])[size[brush()]];
launch.innerHTML=icon('pen')+'<span>畫筆</span>';
// 固定畫布涵蓋整個視窗。頁首與下方留白相對文件定位，不受看板內部橫移或縮放影響。
// 使用 DOM 真實矩形，讓不同裝置與縮放比例下的貼文仍能對齊。
const board=document.getElementById('board'),toggle=$('toggle'),panel=$('prefs');
let owner=false,teacher=false,scope='',rev=0,visible=true,co=true,dirty=false,writing=false,delay,serial=0,received=null,active=false,renderFrame=0;
function metrics(){
 const area=board.getBoundingClientRect(),z=parseFloat(getComputedStyle(board).getPropertyValue('--board-zoom'))||1;
 const map=new Map([['',{x:area.left-board.scrollLeft,y:area.top-board.scrollTop,sx:z,sy:z}]]);
 map.set('page',{x:-window.scrollX,y:-window.scrollY,sx:document.documentElement.clientWidth/1000||1,sy:1});
 for(const el of board.querySelectorAll('.column[data-section-id],.card[data-post-id]')){
  const r=el.getBoundingClientRect(); if(!r.width||!r.height)continue;
  const post=el.classList.contains('card');
  map.set(post?'p:'+el.dataset.postId:'s:'+el.dataset.sectionId,{x:r.left,y:r.top,sx:r.width/320,sy:post?r.height/260:z});
 }
 return map;
}
function anchor(p,map){
 const r=board.getBoundingClientRect();
 if(p[0]<r.left||p[0]>=r.right||p[1]<r.top||p[1]>=r.bottom)return 'page';
 for(const e of document.elementsFromPoint(...p)){
  if(!board.contains(e))continue;
  const post=e.closest('.card[data-post-id]'),col=e.closest('.column[data-section-id]');
  const id=post?'p:'+post.dataset.postId:col?'s:'+col.dataset.sectionId:'';
  if(map.has(id))return id;
 }
 return '';
}
const relative=([x,y],r)=>[(x-r.x)/r.sx,(y-r.y)/r.sy].map(v=>Math.round(v*100)/100);
function pack(s){
 const map=metrics(),a=anchor(s.points[0],map);
 const end=s.type==='arrow'||s.type==='line'?anchor(s.points[1],map):undefined;
 return {...s,a,...(end!==undefined?{end}:{}),points:s.points.map((p,i)=>relative(p,map.get(i===1&&end!==undefined?end:a)))};
}
function screen(m,map){
 if(!map.has(m.a)||!map.has(m.end??''))return null;
 const z=m.a==='page'?1:map.get('').sx;
 return {...m,w:m.w*z,points:m.points.map(([x,y],i)=>{
  const r=map.get(i===1&&m.end!==undefined?m.end:m.a);return [r.x+x*r.sx,r.y+y*r.sy]
 })};
}
function draw(list=records){
 const map=metrics(),nodes=[];
 for(const m of list){const s=screen(m,map);if(s)nodes.push(path(s))}
 lines.replaceChildren(...nodes);
 if(gesture?.el)lines.append(gesture.el);
}
function layout(){
 if(!active||board.hidden||!board.isConnected){root.hidden=true;toggle.hidden=true;return}
 // 空白區的筆跡也保留可捲動範圍，收起工具列或使用較小的平板仍能看到。
 const area=board.getBoundingClientRect(),map=metrics();
 let extent=0,width=0,pageHeight=0;
 for(const m of records){
  const item=screen(m,map);if(!item)continue;
  for(const [i,[x,y]] of item.points.entries()){
   if((i===1&&m.end!==undefined?m.end:m.a)==='page'){
    pageHeight=Math.max(pageHeight,y+window.scrollY+item.w/2);
    continue;
   }
   extent=Math.max(extent,y-area.top+item.w+32);
   width=Math.max(width,x-area.left+board.scrollLeft+item.w/2+8);
  }
 }
 const set=(key,px,el=board)=>{
  const value=px?Math.ceil(px)+'px':'';
  if(el.style.getPropertyValue(key)!==value)el.style.setProperty(key,value);
 };
 set('--ink-page-height',pageHeight,document.body);
 set('--ink-height',extent);set('--ink-width',width);
 board.classList.toggle('has-ink',records.length>0);
 root.hidden=false;
 if(opened&&$('status').textContent)$('status').style.setProperty('--tip',(window.innerHeight-$('tools').getBoundingClientRect().top+10)+'px');
 toggle.hidden=!teacher;
 if(!gesture)draw()
}
function schedule(){
 if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;layout()})
}
window.addEventListener('resize',schedule);
window.addEventListener('scroll',schedule,true);
board.addEventListener('load',schedule,true);
new ResizeObserver(schedule).observe(board);
new MutationObserver(schedule).observe(board,{childList:true,attributes:true,attributeFilter:['hidden','style','data-layout']});
function status(s,retry=false){
 $('saveState').textContent=s;$('retry').hidden=!retry;
 $('saving').hidden=!s&&!retry;
}
function snapshot(){return {rev,next:nextNumber,co,visible,marks:records}}
let baseline=emptyInk(),merges=0;
let interruptedInk=false,manualConflict=null,lastRead;
const writers=document.createElement('span');
writers.setAttribute('aria-live','polite');
writers.style.cssText='font-size:13px;max-width:14em;overflow-wrap:anywhere';
$('saveState').after(writers);
let writerExpiry;
function showWriters(){
 clearTimeout(writerExpiry);
 const layers=new Set(records.filter(m=>m.at>Date.now()-20000).map(m=>m.layer));
 writers.textContent=teacher&&layers.size?' · 近期畫記 '+[...layers].map(n=>n?'協同教師 '+n:'授課教師').join('、'):'';
 if(writers.textContent){
  $('saving').hidden=false;
  writerExpiry=setTimeout(showWriters,20000);
 }else if(!$('saveState').textContent&&$('retry').hidden)$('saving').hidden=true;
}
function rebase(x){
 const result=joinInk(baseline,snapshot(),x);
 if(!result)return false;
 const {merged,theirs,changed}=result;
 // 同步調整本分頁的復原快照，避免按復原時一起刪除其他教師的筆畫。
 for(const entry of [...undo,...redo]){
   entry.records=entry.records.concat(theirs);
   if(theirs.some(m=>m.type==='step'))entry.nextNumber=Math.max(entry.nextNumber,x.next);
 }
 baseline=x;rev=x.rev;records=merged.marks;nextNumber=merged.next;dirty=changed;received=null;
 sync();schedule();showWriters();return true;
}
function receive(x){
 if(teacher&&x.rev>rev&&!dirty&&(undo.length||redo.length)&&x.marks.length>=baseline.marks.length){
  try{if(rebase(x))return}catch{}
 }
 interruptedInk=false;manualConflict=null;
 baseline=x;merges=0;
 rev=x.rev;co=x.co;visible=x.visible;records=x.marks;nextNumber=x.next;
 undo=[];redo=[];dirty=false;received=null;
 sync();schedule();
}
function context(){return getContext()}
function mayWrite(){
 const c=context();
 return active&&teacher&&c.valid&&c.key===scope&&c.board?.role==='teacher'&&!c.board.studentView&&!!c.token&&(owner||co);
}
function changed(){
 dirty=true;serial++;schedule();
 clearTimeout(delay);status('儲存中…');
 if(!writing)delay=setTimeout(flush,180)
}
async function flush(){
 clearTimeout(delay);
 if(!dirty||writing||!mayWrite())return;
 if(manualConflict){status('這次修改無法安全合併，筆跡暫留本分頁。按重試核對。',true);return}
 interruptedInk=false;
 const batch=serial,c=context(),sent=snapshot(),key=scope;
 writing=true;status('儲存中…');
 try{
  const result=await api('saveWallInk',c.token,sent);
  if(key!==scope||c.token!==context().token)return;
  const remote=result.wallInk;
  if(result.conflict){
   if(owner||remote.co){
    if(gesture){received=remote;delay=setTimeout(flush,350);return}
    if(rebase(remote)){
     if(!dirty){status('筆畫已核對');merges=0;return}
     if(++merges<=4){status('正在合併其他教師的筆畫…');delay=setTimeout(flush,120);return}
     merges=0;status('多人同時畫記，請重試合併。',true);return;
    }
   }
   stop(true);
   if((owner||remote.co)&&records.some(m=>m.strokeId&&!baseline.marks.some(n=>m.strokeId===n.strokeId))){
    manualConflict=remote;
    status('另一位教師已變更畫面，未確認的新筆跡暫留本分頁。按重試核對。',true);
    return;
   }
   receive(remote);teacher=owner||co;
   if(!teacher)edit(false);
   status('另一位教師已更新，請重新畫記。');sync();schedule();return;
  }
  if(!result.saved)throw Error('看板尚未確認保存。');
  baseline=remote;merges=0;
  if(serial===batch)records=remote.marks;
  rev=remote.rev;
  if(serial===batch){
   dirty=false;
   if(received&&received.rev>rev)receive(received);
   status('已儲存');showWriters();setTimeout(()=>{if(!dirty&&$('saveState').textContent==='已儲存'){status('');showWriters()}},1700);
  }else delay=setTimeout(flush,60);
 }catch(e){
  if(key!==scope)return;
  status(e?.code==='FORBIDDEN'?'權限已變更，無法儲存。':'尚未儲存，請檢查連線或復原。',true);
  if(e?.code==='FORBIDDEN')refresh();
  else interruptedInk=!e?.code||['OFFLINE','NETWORK','NETWORK_ERROR','TIMEOUT'].includes(e.code);
 }finally{if(key===scope)writing=false}
}
$('retry').onclick=()=>{
 if(manualConflict){
  if(!confirm('他人已清除筆畫或更改設定，不能自動合併。確定放棄本分頁未儲存的修改，載入已保存的畫面？按取消可繼續保留。'))return;
  const latest=received?.rev>manualConflict.rev?received:manualConflict;
  manualConflict=null;receive(latest);status('已載入其他教師的變更');refresh();return;
 }
 flush();
};
window.addEventListener('online',flush);
function reset(){
 wallPicker.close();
 sketch.reset();
 document.body.style.removeProperty('--ink-page-height');
 board.classList.remove('has-ink');board.style.removeProperty('--ink-height');board.style.removeProperty('--ink-width');
 $('visible').checked=true;
 lastRead=undefined;interruptedInk=false;manualConflict=null;
 clearTimeout(delay);stop(true);active=false;teacher=false;owner=false;scope='';writing=false;opened=false;
 receive(emptyInk());root.hidden=true;toggle.hidden=true;openPrefs(false);status('');
}
function update(){
 const c=context(),b=c.board;
 if(!c.valid||!b||b.deleted){reset();return}
 const x=b.wallInk||emptyInk();
 // 避免較舊的輪詢結果讓已被收回權限的協同教師重新開啟畫筆。
 if(c.key===scope&&x.rev<rev)return;
 if(c.key!==scope){reset();scope=c.key;receive(x)}
 sketch.update();
 active=true;
 owner=b.role==='teacher'&&b.isBoardOwner===true&&!b.studentView;
 teacher=b.role==='teacher'&&!b.studentView&&(owner||x.co);
 if(!teacher&&opened){stop(true);opened=false;openPrefs(false)}
 if(!teacher&&(dirty||writing)){clearTimeout(delay);dirty=false;writing=false;receive(x)}
 // 網路恢復時不一定會觸發 online。收到該板輪詢後再以原版號嘗試一次。
 if(interruptedInk&&dirty&&!writing&&mayWrite()&&!gesture&&x!==lastRead){
   interruptedInk=false;clearTimeout(delay);delay=setTimeout(flush,300);
 }
 lastRead=x;
 if(x.rev>rev||(!teacher&&x.rev===rev)){
  if(dirty||writing||gesture)received=x;
  else receive(x)
 }
 sync();schedule()
}
function message(s){
 clearTimeout(timer);$('status').textContent=s;
 $('status').style.setProperty('--tip',(opened?window.innerHeight-$('tools').getBoundingClientRect().top+10:52)+'px');
 timer=setTimeout(()=>$('status').textContent='',2100);
}
let selectedFigure='rectangle';
const wallPicker=figurePicker(ui,key=>{
 if(!opened||!mayWrite())return;
 selectedFigure=key;mode='figure';sync();
 message(figureLabels[key]+' · 點一下放置，或拖曳調整大小。');
});
function sync(){
 showWriters();
 if(!opened)wallPicker.close();
 ui.querySelector('[data-tool=figure]').title='圖形 · '+figureLabels[selectedFigure];
 $('toggle').setAttribute('aria-pressed',opened);
 port.classList.toggle('active',opened);port.dataset.tool=mode;
 ink.style.cursor=opened&&mode!=='hand'?inkCursor:'';
 $('tools').hidden=!opened;
 $('admin').hidden=!owner;$('allowCo').checked=co;$('broadcast').checked=visible;
 toggle.hidden=!teacher;
 lines.style.visibility=$('visible').checked?'visible':'hidden';
 ui.querySelectorAll('#choices button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===mode));
 const shape=!!diameters[mode],currentSize=size[brush()];
 const labels=shape?['小','中','大']:sizes;
 const sizeTitle=shape?(mode==='stamp'?'圖章大小':'圓點大小'):'筆畫粗細';
 $('nextNumber').textContent=nextNumber;
 $('nextNumber').classList.toggle('long',nextNumber>99);
 $('nextNumber').style.setProperty('--step',palette[color.step][0]);
 $('nextNumber').style.color=color.step===3?'#392600':'white';
 $('nextNumber').parentElement.title='步驟 · 下一個編號 '+nextNumber;
 $('nextNumber').parentElement.setAttribute('aria-description','下一個編號 '+nextNumber);
 $('resetNumber').hidden=mode!=='step';
 $('resetNumber').disabled=nextNumber===1;
 $('stamps').hidden=mode!=='stamp';
 ui.querySelectorAll('[data-stamp]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.stamp===stampIndex));
 ui.querySelectorAll('[data-color]').forEach(b=>{
  b.hidden=mode==='stamp';
  b.setAttribute('aria-pressed',+b.dataset.color===color[brush()]);
 });
 $('sizeBox').classList.toggle('sized',shape);
 ui.querySelectorAll('[data-size]').forEach((b,i)=>{
  b.setAttribute('aria-pressed',i===currentSize);
  b.lastChild.textContent=labels[i];
  const preview=b.querySelector('.sample');
  preview.style.height=(shape?[10,16,22]:[2,4,8])[i]+'px';
  preview.style.width=shape?preview.style.height:'30px';
 });
 const sample=$('size').querySelector('i');
 sample.style.height=(shape?[11,16,22]:[2.5,4.5,8])[currentSize]+'px';
 sample.style.width=shape?sample.style.height:'30px';
 $('size').querySelector('span').textContent=labels[currentSize];
 $('size').title=sizeTitle;
 $('widths').setAttribute('aria-label',sizeTitle);
 $('size').setAttribute('aria-label',sizeTitle+'，'+labels[currentSize]);
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;$('clear').disabled=!records.length;
}
function openPrefs(value){root.style.setProperty('--toolTop',(innerHeight-$('tools').getBoundingClientRect().top+9)+'px');$('prefs').hidden=!value;$('inkPrefs').setAttribute('aria-expanded',value)}
function widths(value){$('widths').hidden=!value;$('size').setAttribute('aria-expanded',value)}
function edit(value){
 stop();opened=value&&mayWrite();
 if(value){$('visible').checked=true;mode='pen'}
 openPrefs(false);widths(false);sync();layout();
 if(!value)$('toggle').focus({preventScroll:true});
 if(!value&&dirty)flush();
 message(value?'直接在牆面書寫，選「移動」可拖曳看板。':records.length?'已保留筆跡，可在畫筆設定暫時隱藏。':'已收起工具列');
}
$('toggle').onclick=()=>edit(!opened);$('done').onclick=()=>edit(false);
$('inkPrefs').onclick=()=>openPrefs($('prefs').hidden);
$('visible').onchange=()=>{if(opened&&!$('visible').checked)edit(false);sync();message($('visible').checked?'已顯示筆跡':'筆跡已隱藏，按「畫筆」可再顯示')};
$('size').onclick=()=>widths($('widths').hidden);
ui.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#prefs,#inkPrefs'))openPrefs(false);
 if(!e.target.closest('#sizeBox'))widths(false);
},true);

$('allowCo').onchange=$('broadcast').onchange=()=>{
 if(!owner||!mayWrite())return;
 co=$('allowCo').checked;visible=$('broadcast').checked;changed();flush()
};
document.addEventListener('pointerdown',e=>{
 if(!e.composedPath().includes(root)){widths(false);openPrefs(false)}
},true);
$('choices').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;stop();widths(false);
 if(b.dataset.tool==='figure'){wallPicker.open(selectedFigure);return}
 mode=b.dataset.tool;sync();
 $('status').textContent='';
 if(mode==='step')message('點一下放一個編號，下一個是 '+nextNumber+'。');
 if(mode==='stamp')message('選擇圖章，再點牆面蓋章。');
 if(mode==='line'||mode==='box')message(toolHints[mode]+'。');
 if(mode==='arrow')message('拖曳決定箭頭方向，或點一下讓箭頭指向該處。');
 if(mode==='hand')message('拖曳看板，選畫筆可繼續標註。');
 if(mode==='eraser')message('碰到筆跡即可擦掉整筆。');
};
$('palette').onclick=e=>{
 const b=e.target.closest('button');if(!b||b.id==='size')return;
 stop();mode=brush();
 if(b.id==='resetNumber'){commit(records,1);message('下一個步驟從 1 開始。');return}
 if(b.hasAttribute('data-stamp')){stampIndex=+b.dataset.stamp;message(badges[stampIndex][0]+'章 · 可連續點按蓋章。')}
 if(b.hasAttribute('data-color'))color[mode]=+b.dataset.color;
 if(b.hasAttribute('data-size')){size[mode]=+b.dataset.size;widths(false);$('size').focus({preventScroll:true})}
 sync()
};
// 座標落在看板內容上。捲動後由牆面實際位置換算，筆跡、箭頭與橡皮擦使用同一套座標。
const xy=e=>[e.clientX,e.clientY];
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const pt=p=>p.map(v=>Math.round(v*10)/10).join(' ');
function arrow(p,q,w){
 let a=Math.atan2(q[1]-p[1],q[0]-p[0]),l=Math.min(dist(p,q)*.42,12+w*2.7);
 const end=t=>[q[0]-l*Math.cos(t),q[1]-l*Math.sin(t)];
 return [p,q,end(a+.52),q,end(a-.52)];
}
function trace(s){
 if(s.type==='figure')return figurePath(s.figure,s.points);
 const pts=s.points,first=pts[0];
 if(pts.length<2)return 'M'+pt(first)+'l.01 .01';
 if(s.type==='arrow')return 'M'+arrow(first,pts.at(-1),s.w).map(pt).join('L');
 let d='M'+pt(first);
 for(let i=1;i<pts.length-1;i++){
  let p=pts[i],q=pts[i+1];
  d+='Q'+pt(p)+' '+pt([(p[0]+q[0])/2,(p[1]+q[1])/2]);
 }
 return d+'L'+pt(pts.at(-1));
}
function path(s){
 if(s.type==='stamp'||s.type==='step'){
  const group=document.createElementNS(ink.namespaceURI,'g');
  const [x,y]=s.points[0];
  group.dataset.shape=s.type;
  group.setAttribute('transform','translate('+x+' '+y+')');
  if(s.type==='stamp'){
   group.dataset.stampName=badges[s.badge][0]+'章';
   group.innerHTML='<g transform="rotate(-8) scale('+s.w/100+')">'+badgeArt(s.badge)+'</g>';
  }else{
   const length=String(s.number).length;
   const font=s.w*(length===1 ? 0.61 : Math.min(0.51,1.32/length));
   const textColor=s.c===palette[3][0]?'#392600':'#fff';
   group.innerHTML='<circle r="'+(s.w/2)+'" fill="'+s.c+'" stroke="white" stroke-width="'+s.w*.068+'"/>'+
    '<text text-anchor="middle" y="'+(font*.35)+'" font-family="Arial,sans-serif" font-weight="bold" font-size="'+font+'" fill="'+textColor+'">'+s.number+'</text>';
  }
  return group;
 }
 const el=document.createElementNS('http://www.w3.org/2000/svg','path');
 if(s.type==='line')el.dataset.line='true';
 if(s.type==='figure')el.dataset.figure=s.figure;
 el.setAttribute('d',trace(s));el.setAttribute('stroke',s.c);
 el.setAttribute('stroke-width',s.w);if(s.type==='hi')el.setAttribute('opacity','.38');
 return el
}
function commit(next,number=nextNumber){
 if(next===records&&number===nextNumber)return;
 if(next.length>records.length){
  const bytes=crypto.getRandomValues(new Uint8Array(12));
  next.at(-1).strokeId='ink-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 }
 try{cleanInk({...snapshot(),marks:next,next:number})}
 catch{draw();message('筆跡已達上限，請先清除部分標記。');return}
 undo.push({records,nextNumber});if(undo.length>100)undo.shift();
 redo=[];records=next;nextNumber=number;changed();sync()
}
function historyMove(back){
 stop();
 const from=back?undo:redo,to=back?redo:undo;if(!from.length)return;
 to.push({records,nextNumber});({records,nextNumber}=from.pop());changed();draw();sync()
}
$('undo').onclick=()=>historyMove(true);$('redo').onclick=()=>historyMove(false);
$('clear').onclick=()=>{stop();$('ask').returnValue='';$('ask').showModal()};
$('ask').onclose=()=>{if($('ask').returnValue==='clear'){commit([],1);draw();message('已清除筆跡，可按「復原」還原。')}};
// 以線段距離判斷命中，連快速畫出的長直線也能擦掉。一次拖動合併為一次復原。
function near(p,a,b,r){
 let dx=b[0]-a[0],dy=b[1]-a[1],x=p[0]-a[0],y=p[1]-a[1];
 let t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
 return (x-t*dx)**2+(y-t*dy)**2<=r*r
}
// 用與繪製相同的座標。框線僅供預覽，不進入筆跡或備份。
function eraseBox(start,unit=1){
 const el=document.createElementNS(ink.namespaceURI,'rect');
 el.setAttribute('fill','#d93a4520');el.setAttribute('stroke','#ba303c');
 el.setAttribute('stroke-width','2');el.setAttribute('stroke-dasharray','6 4');
 el.setAttribute('vector-effect','non-scaling-stroke');el.setAttribute('pointer-events','none');
 el.dataset.eraseBox='true';
 const box={el,valid:false,move([x,y]){
  const w=Math.abs(start[0]-x),h=Math.abs(start[1]-y);
  box.left=Math.min(start[0],x);box.top=Math.min(start[1],y);
  box.right=box.left+w;box.bottom=box.top+h;box.valid=w>=3*unit&&h>=3*unit;
  el.setAttribute('x',box.left);el.setAttribute('y',box.top);
  el.setAttribute('width',w);el.setAttribute('height',h);
 }};
 box.move(start);return box;
}
// 框選擦掉相交的整筆。先檢查線段，再按繪製路徑細分曲線，空心圖案不以外框代替。
function intersectsInk(mark,box){
 const {left:l,right:r,top:t,bottom:b}=box, radius=mark.w/2;
 const inside=([x,y])=>Math.hypot(Math.max(l-x,0,x-r),Math.max(t-y,0,y-b))<=radius;
 if(mark.type==='stamp'||mark.type==='step'||mark.points.length===1)return inside(mark.points[0]);
 const corners=[[l,t],[l,b],[r,t],[r,b]];
 function segment(p,q){
  const [x,y]=p,dx=q[0]-x,dy=q[1]-y;
  if(Math.max(x,q[0])<l-radius||Math.min(x,q[0])>r+radius||
     Math.max(y,q[1])<t-radius||Math.min(y,q[1])>b+radius)return false;
  if(inside(p)||inside(q))return true;
  // 切過矩形時兩端可能都在外面。線段的圓角亦納入判斷。
  let lo=0,hi=1;
  for(const [a,d,min,max] of [[x,dx,l,r],[y,dy,t,b]]){
   if(!d){if(a<min||a>max)hi=-1;continue}
   const u=(min-a)/d,v=(max-a)/d;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  }
  return lo<=hi||corners.some(c=>near(c,p,q,radius));
 }
 const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
 function curve(pts,depth=0){
  const first=pts[0],last=pts.at(-1);
  if(pts.every(p=>p[0]<l-radius)||pts.every(p=>p[0]>r+radius)||
     pts.every(p=>p[1]<t-radius)||pts.every(p=>p[1]>b+radius))return false;
  if(depth>=13||pts.slice(1,-1).every(p=>near(p,first,last,.08)))return segment(first,last);
  const a=[first],z=[last];
  while(pts.length>1){
   pts=pts.slice(1).map((p,i)=>mid(pts[i],p));a.push(pts[0]);z.unshift(pts.at(-1));
  }
  return curve(a,depth+1)||curve(z,depth+1);
 }
 const points=mark.points;
 if(mark.type==='figure'){
  if(mark.figure==='circle'||mark.figure==='ellipse'){
   const [[x,y],[u,v]]=points,cx=(x+u)/2,cy=(y+v)/2,rx=Math.abs(x-u)/2,ry=Math.abs(y-v)/2;
   // 按四個象限分段，弧線在單一象限內的兩個座標都是單調的。
   const pos=a=>[cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
   function arc(a,z,p,q,depth){
    if(Math.max(p[0],q[0])<l-radius||Math.min(p[0],q[0])>r+radius||
       Math.max(p[1],q[1])<t-radius||Math.min(p[1],q[1])>b+radius)return false;
    const m=(a+z)/2,h=pos(m);
    return depth>=13||near(h,p,q,.06)?segment(p,q):arc(a,m,p,h,depth+1)||arc(m,z,h,q,depth+1);
   }
   for(let i=0;i<4;i++){
    const a=i*Math.PI/2,z=(i+1)*Math.PI/2;
    if(arc(a,z,pos(a),pos(z),0))return true;
   }
   return false;
  }
  // 其餘內建圖形只生成絕對座標 M、L、Q、C、Z，文具的分離筆畫各自處理。
  const cmds=figurePath(mark.figure,points).match(/[MLQCZ]|-?\d+(?:\.\d+)?/g);
  let i=0,p,start,kind;
  const next=()=>[Number(cmds[i++]),Number(cmds[i++])];
  while(i<cmds.length){
   if(/^[MLQCZ]$/.test(cmds[i]))kind=cmds[i++];
   if(kind==='M'){p=start=next();kind='L';continue}
   const pts=[p];
   if(kind==='C')pts.push(next());
   if(kind==='C'||kind==='Q')pts.push(next());
   p=kind==='Z'?start:next();pts.push(p);
   if(pts.length>2?curve(pts):segment(...pts))return true;
  }
  return false;
 }
 if(mark.type==='arrow'){
  const a=arrow(points[0],points[1],mark.w);
  return a.slice(1).some((q,i)=>segment(a[i],q));
 }
 let p=points[0];
 for(let i=1;i<points.length-1;i++){
  const q=mid(points[i],points[i+1]);
  if(curve([p,points[i],q]))return true;
  p=q;
 }
 return segment(p,points.at(-1));
}
function erase(g,p){
 const last=g.last||p,steps=Math.ceil(dist(last,p)*zoom/6)||1;
 g.last=p;
 let count=g.keep.length;
 const map=metrics();g.keep=g.keep.filter(raw=>{const s=screen(raw,map);if(!s)return true;
  if(diameters[s.type])return !near(s.points[0],last,p,s.w/2+3/zoom);
  const points=s.type==='arrow'?arrow(s.points[0],s.points.at(-1),s.w):s.points;
  for(let j=1;j<=steps;j++){
   const pos=[last[0]+(p[0]-last[0])*j/steps,last[1]+(p[1]-last[1])*j/steps];
   if(s.type==='figure'){if(hitFigure(s,pos,10/zoom))return false;continue}
   for(let i=0;i<points.length;i++)if(near(pos,points[i-1]||points[i],points[i],10/zoom+s.w/2))return false;
  }
  return true
 });
 if(count!==g.keep.length)draw(g.keep);
}
function stop(cancel=false){
 const g=gesture;if(!g)return;
 gesture=null;
 if(ink.hasPointerCapture(g.id))ink.releasePointerCapture(g.id);
 if(g.kind==='hand'){schedule();return}
 if(g.raf)cancelAnimationFrame(g.raf);
 if(cancel||!mayWrite()){draw();return}
 if(g.box){
  if(g.box.valid){
   const map=metrics(),keep=records.filter(raw=>{
    const m=screen(raw,map);return !m||!intersectsInk(m,g.box)
   });
   const count=records.length-keep.length;
   if(count)commit(keep);
   message(count?'已擦除 '+count+' 筆，可按「復原」還原。':'框內沒有筆跡。');
  }
  draw();return;
 }
 if(g.kind==='line'&&(g.stroke.points.length<2||dist(...g.stroke.points)<2)){draw();return}
 if(g.kind==='eraser'){if(g.keep.length!==records.length)commit(g.keep);return}
 if(diameters[g.kind]){
  commit([...records,pack(g.stroke)],nextNumber+(g.kind==='step'?1:0));draw();return;
 }
 // 拖曳畫任意方向。單點時以落點為箭頭尖端，靠近邊界則把箭尾放到另一邊。
 if(g.kind==='arrow'){
  const points=g.stroke.points,tip=points.at(-1);
  if(dist(points[0],tip)*zoom<5){
   const [x,y]=tip;
   const dx=x>80?-72:72;
   const dy=y>55?-46:46;
   g.stroke.points=[[x+dx,y+dy],tip];
  }
 }
 g.el.setAttribute('d',trace(g.stroke));commit([...records,pack(g.stroke)]);draw();
}
ink.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'&&e.isPrimary===false&&gesture?.touch){
  stop(true);return;
 }
 if(!opened||!mayWrite()||e.button!==0||gesture||(e.pointerType==='touch'&&e.isPrimary===false))return;
 e.preventDefault();$('status').textContent='';ink.setPointerCapture(e.pointerId);
 const kind=($('penOnly').checked&&e.pointerType==='touch')?'hand':mode;
 const g=gesture={id:e.pointerId,kind,touch:e.pointerType==='touch'};
 if(kind==='hand'){g.x=e.clientX+board.scrollLeft;g.y=e.clientY+window.scrollY;return}
 const p=xy(e,board.getBoundingClientRect());
 if(kind==='box'){g.box=eraseBox(p);g.el=g.box.el;lines.append(g.el);return}
 if(kind==='eraser'){g.keep=records;erase(g,p);return}
 if(diameters[kind]){
  g.stroke={type:kind,w:diameters[kind][size[kind]],points:[p]};
  if(kind==='step'){g.stroke.number=nextNumber;g.stroke.c=palette[color.step][0]}
  else g.stroke.badge=stampIndex;
 }else g.stroke={type:kind,c:palette[color[kind]][0],w:width(),points:[p]};
 if(kind==='figure'){
  g.start=p;g.stroke.figure=selectedFigure;g.stroke.points=figureBox(selectedFigure,p,p);
 }
 g.el=path(g.stroke);lines.append(g.el);
});
function move(e){
 const g=gesture;if(!g||e.pointerId!==g.id)return;
 if(g.kind==='hand'){board.scrollLeft=g.x-e.clientX;window.scrollTo(0,g.y-e.clientY);return}
 if(g.box){g.box.move(xy(e));return}
 const r=board.getBoundingClientRect(),events=e.getCoalescedEvents?.();
 // 按住可微調落點，放開才完成一次編號或蓋章，不會因移動重複計數。
 if(diameters[g.kind]){
  const p=xy(e,r);g.stroke.points[0]=p;
  g.el.setAttribute('transform','translate('+p[0]+' '+p[1]+')');return;
 }
 for(const sample of events?.length?events:[e]){
  const p=xy(sample,r);
  if(g.kind==='eraser'){erase(g,p);continue}
  const a=g.stroke.points; if(a.length>=5000)continue;
  if(g.kind==='figure')g.stroke.points=figureBox(g.stroke.figure,g.start,p);
  else if(g.kind==='arrow'||g.kind==='line')a[1]=p;
  else if(dist(a.at(-1),p)*zoom>=1.1)a.push(p)
 }
 if(g.el&&!g.raf)g.raf=requestAnimationFrame(()=>{g.raf=0;g.el.setAttribute('d',trace(g.stroke))});
}
ink.addEventListener('pointermove',move);
ink.addEventListener('pointerup',e=>{if(e.pointerId===gesture?.id){move(e);stop()}});
ink.addEventListener('pointercancel',e=>{if(e.pointerId===gesture?.id)stop(true)});
ink.addEventListener('lostpointercapture',e=>{if(e.pointerId===gesture?.id)stop(true)});
window.addEventListener('blur',()=>{stop(true);if(dirty)flush()});
document.addEventListener('keydown',e=>{
 if(!opened||$('ask').open||!mayWrite()||document.querySelector('dialog[open]')||e.target.closest('input,textarea,[contenteditable]'))return;
 if(e.key==='Escape'){
  if(!$('prefs').hidden)openPrefs(false);
  else if(!$('widths').hidden)widths(false);
  else if(gesture)stop(true);
  else if(opened)edit(false);
 }
 const key=e.key.toLowerCase();
 if(opened&&(e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
  e.preventDefault();historyMove(key==='z'&&!e.shiftKey)
 }
});
const sketch = setupSketch({ api, getContext, refresh, path, tools, palette, figurePicker, figureBox, inkCursor, eraseBox, intersectsInk, stampChoices: $('stamps'), icon,
 choices: $('choices'), closeTools: () => edit(false) });
sync();
return {update,reset,sketchCard:sketch.card,hasUnsaved:()=>dirty||sketch.hasUnsaved()};
}
