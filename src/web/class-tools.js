// 教師個人捷徑只保存工具代號，不改教學開關、身分或看板資料。
const tools = {
  classAccessButton:'班級 QR 碼', menuNewPost:'新增貼文', menuAddSection:'增加欄位',
  wallInkButton:'畫筆', wordCloudButton:'文字雲', lotteryButton:'抽籤', shareButton:'分享與匯出',
  presentationMenuButton:'課程簡報', participationButton:'學生參與統計', lessonButton:'課堂教學', peerReviewButton:'同儕互評',
  aiAssistantButton:'AI 助教', modelKeyButton:'AI 共用金鑰', sectionVisibilityButton:'欄位顯示設定',
  menuNewBoard:'新增看板',
};
const keys = Object.keys(tools);
const modes = ['基礎','教學','進階'];
const unique = list => [...new Set(Array.isArray(list) ? list.filter(id=>keys.includes(id)) : [])];
export function choices(raw) {
  return {mode:modes.includes(raw?.mode)?raw.mode:'進階', pins:unique(raw?.pins),
    order:unique([...unique(raw?.order),...keys]), recent:unique(raw?.recent).slice(0,4)};
}
export function lastCopy(at, now=Date.now()){
  if(!Number.isFinite(at)||!at||at>now)return '尚無可確認紀錄';
  return (now-at>7*86400000?'已超過 7 天 · ':'最近成功 · ')+new Date(at).toLocaleString('zh-TW');
}
export function setupClassTools({context,api,store,id,cloud}){
  const $=key=>document.getElementById(key);
  const drawer=$('functionDrawer'),grid=$('drawerBoardActions').querySelector('.drawer-action-grid');
  const button=(text,run)=>{
    const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=run;return el;
  };
  const css=document.createElement('style');
  css.textContent=`
    .class-config{color:#193948;background:#f4f8fa;border:1px solid #d6e1e7;border-radius:12px;padding:12px;margin:0 0 16px;line-height:1.6}
    .class-config :is(button,select,input){box-sizing:border-box;min-height:38px;font:inherit;font-size:14px;line-height:1.4;border:1px solid #c4d6df;border-radius:8px;padding:7px 10px;color:#174757;background:white;cursor:pointer}
    .class-config button:hover,.class-config button[aria-pressed=true]{background:#d3f0e7;color:#065949}
    .class-config button:disabled{opacity:.55}
    .class-config summary{cursor:pointer;font-weight:650;padding:7px 0}
    .class-config .toolrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0}
    .class-config .toolrow>*:first-child{flex:1;text-align:left}
    .class-config .toolrow input{width:100%;min-width:100px;cursor:text}
    .class-config .toolrow small{flex-basis:100%}
    .class-config .toolbar-results{max-height:min(380px,50dvh);overflow:auto}
    .class-config [hidden],[data-mode-hide]{display:none!important}
    .class-config .result{white-space:pre-line;font-size:14px;margin:6px 0}
    #classPins{display:flex;overflow:auto;min-width:0;max-width:min(38vw,520px);gap:6px;align-items:center}
    #classPins button{flex:none;white-space:nowrap}
    #classPins:empty,#classPins[hidden]{display:none}
    @media(max-width:650px){#classPins{max-width:32vw}.class-config .toolrow>*:first-child{flex-basis:100%}}
  `;
  document.head.append(css);
  const pins=document.createElement('div');pins.id='classPins';
  $('menuButton').before(pins);
  const panel=document.createElement('div');panel.className='class-config';panel.hidden=true;
  panel.innerHTML=`<div class="toolrow"><button type="button" id="classCheck">上課前檢查</button>
    <select aria-label="工具模式"><option>基礎</option><option>教學</option><option>進階</option></select></div>
    <section hidden><p class="result" role="status"></p><div class="toolrow"><button type="button">另機掃碼測試</button>
    <button type="button">複製去識別結果</button></div></section>
    <details><summary>自訂工具列與我的最愛</summary>
    <div class="toolrow"><input type="search" placeholder="搜尋全部工具" aria-label="搜尋全部工具">
    <button type="button" class="defaults">恢復預設</button></div>
    <small>加星號可放到齒輪旁。拖曳或按上下鍵調整順序。設定只影響自己的這個看板。</small>
    <div class="recent toolrow"></div><div class="toolbar-results"></div></details>`;
  grid.before(panel);
  const q=s=>panel.querySelector(s),results=q('.toolbar-results'),search=q('input'),mode=q('select');
  let scope='',pref=choices(),drag='',run=0;
  function activeKey(){
    const {board,identity,token}=context();
    if(!token||!identity?.sub||!board||board.role!=='teacher'||board.studentView||board.deleted||document.body.dataset.embed)return '';
    return 'mypad:tools:'+JSON.stringify([identity.sub,document.body.dataset.board||'']);
  }
  let storageKey='',changed=false;
  async function rememberScope(expected,hasSession){
    // 只保存工具代號。以摘要索引老師與看板，不保存帳號、權杖、網址或課程內容。
    try{
      const bytes=new TextEncoder().encode(expected);
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      if(scope!==expected)return;
      storageKey='mypad:tool-layout:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      if(changed){save();return;}
      if(!hasSession){
        const saved=localStorage.getItem(storageKey);
        if(saved){pref=choices(JSON.parse(saved));render();}
      }
    }catch{}
  }
  function save(){
    if(!scope||scope!==activeKey())return;
    changed=true;
    try{store.set(scope,JSON.stringify(pref));}catch{}
    try{if(storageKey)localStorage.setItem(storageKey,JSON.stringify(pref));}catch{}
  }
  function use(key){
    const item=$(key);
    if(!scope||scope!==activeKey()||!item||item.hidden||item.disabled)return;
    if(drawer.open)drawer.close();
    item.click();
  }
  function action(key){
    const el=button(tools[key],()=>use(key));
    el.disabled=!$(key)||$(key).hidden||$(key).disabled;return el;
  }
  function move(from,to){
    if(!keys.includes(from)||!keys.includes(to))return;
    const list=pref.order,index=list.indexOf(to);
    list.splice(list.indexOf(from),1);list.splice(index,0,from);save();render();
    results.querySelector('[data-tool="'+from+'"] button')?.focus({preventScroll:true});
  }
  function list(){
    const recent=q('.recent');recent.replaceChildren();results.replaceChildren();
    if(pref.recent.length)recent.append('最近使用',...pref.recent.map(action));
    for(const [i,key] of pref.order.entries()){
      if(!tools[key].toLowerCase().includes(search.value.trim().toLowerCase()))continue;
      const row=document.createElement('div');row.className='toolrow';row.draggable=true;row.dataset.tool=key;
      row.ondragstart=e=>{drag=key;e.dataTransfer.setData('text/plain',key);};
      row.ondragend=()=>{drag='';};
      row.ondragover=e=>e.preventDefault();
      row.ondrop=e=>{e.preventDefault();move(drag,key);drag='';};
      const pinned=pref.pins.includes(key);
      const star=button(pinned?'★':'☆',()=>{
        pref.pins=pinned?pref.pins.filter(k=>k!==key):pref.pins.concat(key);
        save();render();
      });
      star.setAttribute('aria-label','我的最愛 · '+tools[key]);star.setAttribute('aria-pressed',String(pinned));
      row.append(action(key),star);
      for(const delta of [-1,1]){
        const target=pref.order[i+delta],b=button(delta<0?'↑':'↓',()=>move(key,target));
        b.disabled=!target;b.setAttribute('aria-label',(delta<0?'上移':'下移')+tools[key]);row.append(b);
      }
      results.append(row);
    }
    if(!results.children.length)results.textContent='找不到符合的工具。';
  }
  function render(){
    panel.hidden=!scope;mode.value=pref.mode;
    const limit=[4,10,keys.length][mode.selectedIndex]||keys.length;
    for(const item of grid.querySelectorAll('button[id]'))
      item.toggleAttribute('data-mode-hide',!!scope&&keys.indexOf(item.id)>=limit&&!pref.pins.includes(item.id));
    pins.replaceChildren();
    for(const [name,key] of [['quickWordCloud','wordCloudButton'],['quickLottery','lotteryButton']])
      $(name)?.toggleAttribute('data-mode-hide',!!scope&&(pref.pins.includes(key)||pref.mode==='基礎'));
    if(!scope)return;
    for(const key of pref.order.filter(k=>pref.pins.includes(k))){
      const el=action(key);el.className='role-switch';pins.append(el);
    }
    if(q('details').open)list();
  }
  q('details').ontoggle=()=>{if(q('details').open&&scope)list();};
  mode.onchange=()=>{pref.mode=mode.value;save();render();};
  search.oninput=list;
  q('.defaults').onclick=()=>{pref=choices();search.value='';save();render();};
  document.addEventListener('click',e=>{
    const key=e.target.closest?.('button')?.id;
    if(scope&&keys.includes(key)&&scope===activeKey()){
      pref.recent=[key,...pref.recent.filter(k=>k!==key)].slice(0,4);save();
    }
  },true);
  const check=q('#classCheck'),report=q('.result'),reportBox=q('section');
  const [qr,copy]=reportBox.querySelectorAll('button');
  qr.onclick=()=>use('classAccessButton');
  copy.onclick=async()=>{
    const seq=run;
    try{await navigator.clipboard.writeText(report.textContent);if(run===seq)copy.textContent='已複製';}
    catch{if(seq===run){const r=document.createRange();r.selectNodeContents(report);
      const sel=getSelection();sel.removeAllRanges();sel.addRange(r);copy.textContent='請手動複製';}}
  };
  check.onclick=async()=>{
    if(check.disabled||!scope||scope!==activeKey())return;
    const seq=++run,ctx=context();
    reportBox.hidden=false;report.textContent='正在核對登入、服務與最近備份…';
    check.disabled=copy.disabled=true;copy.textContent='複製去識別結果';
    qr.disabled=!$('classAccessButton')||$('classAccessButton').hidden;
    const valid=()=>seq===run&&scope===activeKey()&&ctx.token===context().token;
    const [live,info]=await Promise.allSettled([
      api('getBoard',ctx.token,ctx.board.version),
      api('boardBackup',ctx.token,{action:'check',scope:'board',id:id()})]);
    if(!valid()){if(run===seq){check.disabled=false;reportBox.hidden=true;}return;}
    const ok=live.status==='fulfilled'&&!live.value?.deleted&&(live.value?.notModified||live.value?.role==='teacher');
    const data=info.status==='fulfilled'?info.value:null;
    const lines=[(cloud?'雲端部署與登入':'教師主機與登入')+' · '+(ok?'已連線':'未確認，請檢查網路或重新登入')];
    if(cloud){
      lines.push('Google Drive · '+(data?.drive?'可讀取':'未確認，請核對授權與配額'),
        '服務狀態 · '+(ok&&data?'正常':'需要確認'));
    }else{
      lines.push('教師瀏覽器 · '+(ok?'可讀取看板':'尚未確認'),
        'HTTPS · '+(ok&&location.protocol==='https:'?'本頁連線正常':'請到教師主機核對公開憑證'),
        '網卡、專屬網址與 DNS · 請在主機按「上課前檢查」',
        '磁碟 · '+(Number.isFinite(data?.free)?(data.free<1024?'空間偏低，':'')+'剩餘 '+data.free+' MB':'未確認'));
    }
    lines.push('單板備份 · '+(data?lastCopy(data.at):'無法確認，請檢查看板備份'),
      '軟體版本 · '+(cloud?((/^\d+\.\d+\.\d+$/.test(data?.version)?'v'+data.version+' · ':'')+'請在雲端安裝工具檢查更新'):'請在教師主機檢查更新'),
      '學生端 · 尚未確認。請用另一台裝置掃碼，實際開啟看板。');
    report.textContent=lines.join('\n');check.disabled=copy.disabled=false;
  };
  return function sync(reset=false){
    const key=reset?'':activeKey();
    if(key!==scope){
      scope=key;run++;pref=choices();
      changed=false;storageKey='';
      if(scope){
        let stored;
        try{stored=store.get(scope);pref=choices(JSON.parse(stored||'null'));}catch{}
        void rememberScope(scope,!!stored);
      }
      search.value='';q('details').open=false;reportBox.hidden=true;report.textContent='';
      check.disabled=false;
    }
    render();
  };
}
