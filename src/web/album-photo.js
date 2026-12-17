/**
 * 【繁體中文註解版】相片加入前的方向與大小處理
 * 使用瀏覽器圖片能力處理相片，轉成可上傳的 Blob，供相片集顯示與保存。
 * 記憶體中的預覽 URL 是暫時資源，不是已保存到 Drive 的證明。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// iPad 可能只給副檔名。判斷結果只用來選擇轉檔流程，真正的內容必須通過解碼。
export function isApplePhoto(file) {
  return /^image\/hei[cf](?:-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

export async function prepareAlbumPhoto(file) {
  // 上傳前處理照片時須保留方向及比例。若改動輸出尺寸，要一起測試相簿和單張附件的顯示。
  const apple = isApplePhoto(file);
  if ((!apple && !/^image\/(jpeg|png|webp)$/.test(file.type)) || !file.size || file.size > 100 * 1024 * 1024)
    throw Error('請選擇 100 MB 以內的 JPG、PNG、WebP 或 HEIC／HEIF 照片。');
  const url = URL.createObjectURL(file),
    img = new Image();
  let canvas;
  try {
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 50000000)
      throw Error('照片尺寸過大，請先縮小後再選取。');
    const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
    // HEIC 即使很小也要重新編碼，讓其他裝置能預覽。
    if (!apple && scale === 1 && file.size <= 900 * 1024) return file;
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.72, 0.58, 0.42]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob?.type === 'image/jpeg' && blob.size > 0 && blob.size <= 900 * 1024)
        return new File([blob], file.name.replace(/\.[^.]+$/, '').slice(0, 145) + '-相片.jpg', {
          type: 'image/jpeg',
        });
    }
    throw Error('照片縮小後仍太大，請先縮小或選擇其他照片。');
  } catch (e) {
    if (apple && !e.message?.includes('照片'))
      throw Error('這台裝置無法讀取這張 HEIC／HEIF 照片。請從「照片」選取或改用 JPG、PNG。');
    throw Error(e.message?.includes('照片') ? e.message : '無法讀取照片，請確認檔案未損毀。');
  } finally {
    // 連續選多張照片時，盡早釋放平板的繪圖緩衝區。
    if (canvas) canvas.width = canvas.height = 0;
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
