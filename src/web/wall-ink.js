// 牆面筆跡獨立版號。只接受向量座標與內建款式，禁止保存 HTML、SVG 或任意字型。
export const inkColors=['#df3946','#1c64d6','#078456','#f3b018','#152f42'];
// INK-03 儲存固定代號，顯示標籤及 SVG 不進入備份。
export const figureLabels=Object.freeze({
 rectangle:'矩形',square:'正方形',triangle:'三角形',trapezoid:'梯形',diamond:'菱形',parallel:'平行四邊形',
 pentagon:'五邊形',hexagon:'六邊形',octagon:'八邊形',circle:'圓形',ellipse:'橢圓形',star:'星形',
 pencil:'鉛筆',rubber:'橡皮擦圖形',compass:'圓規',set45:'45°三角板',set30:'30°三角板',protractor:'量角器',ruler:'直尺'
});
export const inkWidths={line:[2.5,4.5,8],figure:[2.5,4.5,8],step:[28,38,52],stamp:[62,88,116],hi:[12,22,34],pen:[2.5,4.5,8],arrow:[2.5,4.5,8]};
export function emptyInk(){return {rev:0,next:1,co:true,visible:true,marks:[]}}
function reject(){throw Object.assign(new Error('筆跡格式或大小不符，請檢查資料。'),{code:'INVALID_INPUT'})}
function validAnchor(a){
 return typeof a==='string' && (a==='' || a==='page' || /^[ps]:[^\s\x00-\x1F]{1,180}$/.test(a));
}
export function cleanInk(x){
 if(!x||!Number.isSafeInteger(x.rev)||x.rev<0||!Number.isSafeInteger(x.next)||x.next<1||x.next>1000000||
    typeof x.visible!=='boolean'||typeof x.co!=='boolean'||!Array.isArray(x.marks)||x.marks.length>800)reject();
 let total=0;
 const ids=new Set();
 const marks=x.marks.map(m=>{
  if(!m||typeof m.type!=='string'||!Object.prototype.hasOwnProperty.call(inkWidths,m.type)||
     !inkWidths[m.type].includes(m.w)||!validAnchor(m.a)||!Array.isArray(m.points)||!m.points.length||
     m.points.length>5000||(total+=m.points.length)>24000)reject();
  const {type,w,a}=m;
  const mark={type,w,a,points:m.points.map(p=>{
   if(!Array.isArray(p)||p.length!==2||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000000))reject();
   return p.map(v=>Math.round(v*100)/100);
  })};
  if(type==='figure'){
   if(typeof m.figure!=='string'||!Object.prototype.hasOwnProperty.call(figureLabels,m.figure)||mark.points.length!==2||
      mark.points[0].some((v,i)=>v===mark.points[1][i]))reject();
   mark.figure=m.figure;
  }
  if(type==='arrow'||type==='line'){
   if(type==='line'&&mark.points.length===2&&m.a===m.end&&mark.points[0].every((v,i)=>v===mark.points[1][i]))reject();
   if(mark.points.length!==2||!validAnchor(m.end))reject();
   mark.end=m.end;
  }
  if(type==='stamp'||type==='step')if(mark.points.length!==1)reject();
  if(type==='stamp'){
   if(!Number.isInteger(m.badge)||m.badge<0||m.badge>=6)reject();
   mark.badge=m.badge;
  }else{
   if(!inkColors.includes(m.c))reject();
   mark.c=m.c;
  }
  if(type==='step'){
   if(!Number.isSafeInteger(m.number)||m.number<1||m.number>=1000000)reject();
   mark.number=m.number;
  }
  if(m.strokeId!=null){
   if(typeof m.strokeId!=='string'||!/^ink-[a-f0-9]{24}$/.test(m.strokeId)||ids.has(m.strokeId))reject();
   ids.add(m.strokeId);mark.strokeId=m.strokeId;
   if(Number.isSafeInteger(m.layer)&&m.layer>=0&&m.layer<=10000&&Number.isSafeInteger(m.at)){
    mark.layer=m.layer;mark.at=m.at;
   }
  }
  return mark;
 });
 const result={rev:x.rev,next:x.next,co:x.co,visible:x.visible,marks};
 if(JSON.stringify(result).length>550000)reject();
 return result;
}
// 刪除貼文、排程隱藏及學生預覽均以「當下可讀的投影」過濾，跨欄箭頭兩端都要可見。
export function projectInk(raw,view,teacher){
 const x=cleanInk(raw);
 if(teacher)return x;
 const anchors=new Set(['','page',...view.sections.map(s=>'s:'+s.id),...view.posts.map(p=>'p:'+p.id)]);
 return {...emptyInk(),rev:x.rev,co:false,visible:x.visible,
  marks:x.visible?x.marks.filter(m=>anchors.has(m.a)&&anchors.has(m.end??'')).map(({layer,at,strokeId,...m})=>m):[]};
}
// 課程 ZIP 不帶來源看板 ID，使用清單索引。匯入時改接到新建貼文和欄位。
function remap(source,anchors,strict){
 const raw=cleanInk(source),marks=[];
 for(const m of raw.marks){
  if(!anchors.has(m.a)||!anchors.has(m.end??'')){if(strict)reject();continue}
  delete m.layer;delete m.at;delete m.strokeId;
  m.a=anchors.get(m.a);
  if(m.type==='arrow')m.end=anchors.get(m.end);
  marks.push(m);
 }
 return {...raw,marks,rev:1};
}
export function packInk(board){
 return remap(board.wallInk,new Map([['',''],['page','page'],...board.sections.map((s,i)=>['s:'+s.id,'s:'+i]),
   ...board.posts.filter(p=>!p.deletedAt).map((p,i)=>['p:'+p.id,'p:'+i])]),false);
}
export function unpackInk(ink,sections,posts){
 return remap(ink,new Map([['',''],['page','page'],...sections.map((s,i)=>['s:'+i,'s:'+(s.id??i)]),
   ...posts.map((p,i)=>['p:'+i,'p:'+(p.id??i)])]),true);
}

// 只接合可證明為新增的筆畫。遇到移除、設定或錨點變動，交由教師核對。
export function joinInk(base,local,remote){
 const [a,b,c]=[base,local,remote].map(cleanInk);
 const shape=({layer,at,...m})=>JSON.stringify(m);
 if(c.rev<=a.rev||[b,c].some(x=>x.co!==a.co||x.visible!==a.visible||
   x.next<a.next||a.marks.some((m,i)=>!x.marks[i]||shape(m)!==shape(x.marks[i]))))return null;
 const extra=c.marks.slice(a.marks.length);
 const added=b.marks.slice(a.marks.length);
 const fresh=added.filter(m=>!extra.some(n=>n.strokeId===m.strokeId&&shape(n)===shape(m)));
 if([...added,...extra].some(m=>!m.strokeId))return null;
 const theirs=extra.filter(n=>!added.some(m=>m.strokeId===n.strokeId));
 const merged=cleanInk({...c,next:Math.max(b.next,c.next),marks:c.marks.concat(fresh)});
 return {merged,theirs,changed:!!fresh.length||merged.next!==c.next};
}
