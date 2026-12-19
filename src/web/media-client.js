import { mediaType,mediaAccess,BOARD_BYTES,MEDIA_BYTES } from './media-policy.js';
import { stream } from './media-source.js';
const el=(tag,text='',cls='')=>{
  const node=document.createElement(tag);node.textContent=text;node.className=cls;
  if(tag==='button')node.type='button';
  return node;
};
const fmt=n=>n>=MEDIA_BYTES?(n/MEDIA_BYTES).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
export const allowed=(b,action)=>mediaAccess(b,b?.role==='teacher',action);
export function checkSelection(file,state) {
  const type=mediaType(file);
  if(type&&!allowed(state.board,'upload'))throw Error('老師尚未開放此身分上傳影音。');
  if(type&&file.size>MEDIA_BYTES)throw Error('MP4、MP3 單檔上限 1 GB。');
  const used=state.board?.storage?.used;
  if(used!=null && used+file.size+state.attachments.reduce((sum,a)=>sum+(a.remote?0:a.size||0),0)>BOARD_BYTES)
    throw Error('看板剩餘空間不足。請到「功能開關 → 儲存空間管理」查看。');
  return type||file.type;
}
// 只在選取影片時於裝置截取縮圖。保留 JPEG 小圖，不讓首頁同時下載每部影片。
export function createPoster(a){
  if(mediaType(a)!=='video/mp4'||!a.preview)return;
  const v=document.createElement('video');
  v.muted=true; v.playsInline=true;
  const close=()=>{clearTimeout(timer);v.onerror=v.onloadeddata=null;v.removeAttribute('src');v.load()};
  const timer=setTimeout(close,7000);
  v.onloadeddata=()=>{
    try{
      const cv=document.createElement('canvas');cv.width=192;cv.height=108;
      const k=Math.min(192/v.videoWidth,108/v.videoHeight);
      const w=v.videoWidth*k,h=v.videoHeight*k;
      cv.getContext('2d').drawImage(v,(192-w)/2,(108-h)/2,w,h);
      const data=cv.toDataURL('image/jpeg',.56);
      if(data.length<9000)a.poster=data;
    }finally{close()}
  };
  v.onerror=close;v.src=a.preview;
}
export function player(a,load,local=false){
  const film=mediaType(a)==='video/mp4',box=el('div','','mp-player'),media=el(film?'video':'audio');
  box.setAttribute('aria-label',a.name);
  box.addEventListener('click',ev=>ev.stopPropagation());
  const start=el('button',film?'▶ 播放影片':'♫ 播放音訊','mp-start');
  if(film && a.poster?.startsWith('data:image/jpeg;base64,'))start.style.backgroundImage='linear-gradient(#0002,#0008),url("'+a.poster+'")';
  const note=el('small',a.name+' · '+fmt(a.size),'mp-info');
  note.setAttribute('role','status');
  const bar=el('div','','mp-controls');
  media.controls=true;media.playsInline=true;media.preload=local?'metadata':'none';
  media.setAttribute('aria-label',a.name);
  media.setAttribute('controlslist','nodownload');
  media.oncontextmenu=e=>e.preventDefault();
  const skip=(label,n)=>{const btn=el('button',label);btn.onclick=()=>{if(media.readyState)media.currentTime=Math.max(0,Math.min(media.duration,media.currentTime+n))};return btn};
  const rate=el('select');rate.setAttribute('aria-label','播放速度');
  for(const n of [.5,.75,1,1.25,1.5,2])rate.add(new Option(n+'×',String(n),n===1,n===1));
  rate.onchange=()=>{media.playbackRate=Number(rate.value)};
  const expand=el('button','⛶ 全螢幕');
  const restore=()=>{box.classList.remove('mp-expanded');expand.textContent='⛶ 全螢幕'};
  expand.onclick=async()=>{
    if(box.classList.contains('mp-expanded'))return restore();
    if(document.fullscreenElement===box)return document.exitFullscreen();
    try{
      if(film&&media.webkitEnterFullscreen&&media.readyState>0){media.webkitEnterFullscreen();return}
      if(box.requestFullscreen){await box.requestFullscreen();return}
    }catch{}
    box.classList.add('mp-expanded');expand.textContent='退出全螢幕'; expand.focus();
  };
  box.onkeydown=e=>{if(e.key==='Escape'&&box.classList.contains('mp-expanded')){e.preventDefault();restore()}};
  box.onfullscreenchange=()=>{expand.textContent=document.fullscreenElement===box?'退出全螢幕':'⛶ 全螢幕'};
  bar.append(skip('−10 秒',-10),skip('+10 秒',10),rate,expand);
  box.append(start,media,bar,note);
  media.hidden=bar.hidden=true;
  let stop,watch;
  const cleanup=()=>{watch?.disconnect();stop?.();stop=null;media.onerror=null;media.pause();media.removeAttribute('src');media.load()};
  function error(e){
    cleanup();restore();
    note.textContent=e?.message||'此裝置無法播放，請確認網路與檔案格式。影片建議採用 H.264／AAC。';
    media.hidden=bar.hidden=true;start.hidden=false;start.textContent='重新載入';
  }
  start.onclick=async()=>{
    start.hidden=true;media.hidden=bar.hidden=false;
    media.onerror=()=>error();
    watch=new MutationObserver(()=>{if(!box.isConnected)cleanup()});
    watch.observe(document.body,{childList:true,subtree:true});
    if(local){media.src=a.preview;return}
    note.textContent='正在準備播放…';
    media.onloadedmetadata=()=>{note.textContent=a.name+' · '+fmt(a.size)};
    try{
      stop=await load(media,error,msg=>{note.textContent=msg});
      if(!box.isConnected)return cleanup();
      media.play().catch(()=>{if(!media.error)note.textContent='請按播放器的播放鍵。'});
    }catch(e){error(e)}
  };
  if(local)start.click();
  return box;
}
export function playback(api,state,boardId,post,asset) {
  const token=state.token;
  return player(asset,(media,error,progress)=>stream({api,token,boardId,post,asset,media,error,progress,active:()=>state.token===token&&media.isConnected}));
}
export function storagePanel(b,api,state,refresh){
  const host=document.getElementById('mediaStorage');
  if(!host)return;
  const data=b?.storage;
  host.hidden=b?.role!=='teacher'||!data;
  if(host.hidden){host.mediaOwner=null;host.replaceChildren();delete host.dataset.bytes;return}
  if(host.dataset.bytes===String(data.used)&&host.mediaOwner===state.boardIdentity&&host.mediaVersion===b.version)return;
  host.dataset.bytes=String(data.used);
  host.mediaOwner=state.boardIdentity;host.mediaVersion=b.version;
  const title=el('h4','儲存空間管理'),meter=el('progress'),stats=el('div','','mp-stats'),label=el('p'),result=el('small'),list=el('div','','mp-files'),manage=el('button','管理檔案','secondary');
  result.setAttribute('role','status');
  function update(d){
    const percent=Math.floor(d.used*100/d.limit);
    host.dataset.level=percent>=90?'high':percent>=80?'warn':'ok';
    meter.max=d.limit;meter.value=Math.min(d.used,d.limit);
    meter.setAttribute('aria-label','看板已用空間');
    label.textContent=fmt(d.used)+' / 3 GB（'+percent+'%） · 剩餘 '+fmt(Math.max(0,d.limit-d.used))+(d.used>=d.limit?' · 已達上限，請先整理附件。':percent>=80?' · 空間即將用盡':'');
    stats.replaceChildren(...['影片','音訊','圖片','其他'].map((v,i)=>el('span',v+' '+fmt(d[['video','audio','image','other'][i]]))));
  }
  async function load(input={}){
    const token=state.token;
    manage.disabled=true;
    try{
      const detail=await api('manageBoardStorage',token,input);
      if(token!==state.token||!list.isConnected)return;
      update(detail);
      const sort=el('button','依容量排序','secondary');
      const rows=el('div');
      const render=()=>rows.replaceChildren(...detail.files.map(a=>{
        const row=el('div','','mp-file');
        row.append(el('span',a.name+' · '+fmt(a.size)+' · '+a.ref));
        if(a.unused){
          const remove=el('button','釋放','secondary');
          remove.onclick=()=>{if(confirm('解除此看板對「'+a.name+'」的引用？未發布的草稿或進行中的上傳需要重新選檔。其他看板與歷史備份不會被移除。')){remove.disabled=true;load({remove:a.id,size:a.size})}};
          row.append(remove);
        }
        return row;
      }));
      sort.onclick=()=>{detail.files.sort((x,y)=>y.size-x.size);render()};render();
      list.replaceChildren(sort,rows);
      manage.textContent='收合清單';
      result.textContent=detail.files.length+' 個檔案。使用中及回收區附件受保護，未引用項目可釋放看板額度。';
      if(input.remove){state.board.storage={...detail,files:undefined};refresh()}
    }catch(e){result.textContent=e.message||'無法取得檔案清單。'}finally{manage.disabled=false}
  }
  manage.onclick=()=>{if(list.childElementCount){list.replaceChildren();manage.textContent='管理檔案';result.textContent=''}else load()};
  update(data);
  host.replaceChildren(title,label,meter,stats,el('small','包含背景、所有附件、回收區與上傳中預留空間。'),manage,result,list);
}
