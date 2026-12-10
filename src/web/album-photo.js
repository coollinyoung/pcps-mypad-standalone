/**
 * 【繁體中文註解版】相片加入前的方向與大小處理
 * 使用瀏覽器圖片能力處理相片，轉成可上傳的 Blob，供相片集顯示與保存。
 * 記憶體中的預覽 URL 是暫時資源，不是已保存到 Drive 的證明。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
export async function prepareAlbumPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !file.size || file.size > 100 * 1024 * 1024)
    throw Error('請選擇 100 MB 以內的 JPG、PNG 或 WebP 照片。');
  const url = URL.createObjectURL(file),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 50000000)
      throw Error('照片尺寸過大，請先縮小後再選取。');
    const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= 900 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.72, 0.58, 0.42]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 900 * 1024)
        return new File([blob], file.name.replace(/\.[^.]+$/, '').slice(0, 145) + '-相片.jpg', {
          type: 'image/jpeg',
        });
    }
    throw Error('照片縮小後仍太大，請先縮小或選擇其他照片。');
  } catch (e) {
    throw Error(e.message?.includes('照片') ? e.message : '無法讀取照片，請確認檔案未損毀。');
  } finally {
    URL.revokeObjectURL(url);
  }
}
