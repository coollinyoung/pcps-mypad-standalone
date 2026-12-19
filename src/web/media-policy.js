/** 容量採二進位。依本看板實際登記的附件計算，包含回收區與未完成上傳。 */
export const MEDIA_BYTES = 1024 ** 3;
export const BOARD_BYTES = 3 * MEDIA_BYTES;
export const mediaDefaults = {teacherMedia:true,studentMedia:false,studentMediaDownload:false};
export function mediaType(a) {
  if (!a || a.kind==='link') return '';
  const mime = String(a.mime || a.type || '').toLowerCase();
  if (/\.mp4$/i.test(a.name) || mime==='video/mp4') return 'video/mp4';
  if (/\.mp3$/i.test(a.name) || /^audio\/(mpeg|mp3)$/.test(mime)) return 'audio/mpeg';
  return '';
}
export function mediaAccess(board, teacher, action='upload') {
  const key = action==='download'?'studentMediaDownload':teacher?'teacherMedia':'studentMedia';
  if (teacher && action==='download') return true;
  const settings = board?.settings ?? board?.interactions;
  return (settings?.[key] ?? mediaDefaults[key])===true;
}
// 同時檢查檔案標頭，避免只改副檔名或 MIME 就能繞過影音上傳開關。
export function matchesMediaHeader(a, bytes) {
  const type=mediaType(a);
  const has=(i,str)=>Array.from(str).every((ch,k)=>(bytes[i+k]&255)===ch.charCodeAt(0));
  const mp4=bytes.length>=12 && has(4,'ftyp') && !/^(heic|heix|avif|mif1|hevc|qt  |M4A )$/.test(String.fromCharCode(...Array.from(bytes.slice(8,12),b=>b&255)));
  const mp3=bytes.length>=4 && (has(0,'ID3') || ((bytes[0]&255)===255 && (bytes[1]&230)===226 && (bytes[2]&240)!==240 && (bytes[2]&12)!==12));
  return type==='video/mp4'?mp4:type==='audio/mpeg'?mp3:!(mp4||has(0,'ID3'));
}
export function usage(b,details=false) {
  const result={used:0,limit:BOARD_BYTES,video:0,audio:0,image:0,other:0};
  const refs=new Map();
  if(details){
    result.files=[];
    for(const p of b.posts||[]) for(const a of p.attachments||[])refs.set(a.id,p.deletedAt?'回收區':p.title||'使用中');
  }
  for(const a of b.assets||[]){
    const type=mediaType(a);
    const key=type==='video/mp4'?'video':type?'audio':a.mime?.startsWith('image/')?'image':'other';
    const size=Number(a.size)||0;
    result.used+=size;
    result[key]+=size;
    if(details){
      const ref=refs.get(a.id)||(a.id===b.backgroundId?'使用中的背景':'');
      result.files.push({id:a.id,name:a.name,size,ref:ref||(a.status==='ready'?'未引用':'上傳中'),unused:!ref});
    }
  }
  return result;
}
