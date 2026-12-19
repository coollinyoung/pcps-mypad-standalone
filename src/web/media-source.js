// 讓瀏覽器以 Range 讀取所需片段。完整登入憑證不放在網址或 HTML。
export function stream({media,boardId,post,asset}) {
  media.preload='metadata';
  media.src='/api/media/'+encodeURIComponent(post.id)+'/'+encodeURIComponent(asset.id)+'?board='+encodeURIComponent(boardId||'');
}
