/**
 * 【繁體中文註解版】QR 碼圖像與班級代碼的合成
 * 在本機產生 QR，不把班級網址送往第三方 QR 服務；下載時把代碼一併放進圖像。
 * QR 的可掃描邊界與對比須保留；放大外觀不代表可以任意裁切空白邊。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Teacher code is plain text next to the QR; the QR itself only contains the board URL.
export function qrJoinCode({ board, identity }, embedded = false) {
  return !embedded && identity && board?.role === 'teacher' && /^\d{6}$/.test(board.joinCode || '')
    ? board.joinCode
    : '';
}
/**
 * qrDownloadStamp：組合 QR 下載圖片需要的名稱與班級碼文字。
 */
export function qrDownloadStamp(context, url, embedded = false) {
  return JSON.stringify([context.identity?.sub || '', url, qrJoinCode(context, embedded)]);
}
/**
 * drawQRPoster：把 QR 與六位數字班級碼繪到同一張下載圖片。
 */
export function drawQRPoster(qr, code = '') {
  // 看板網址用於掃碼，班級代碼供現場核對。調整海報排版時要一併檢查有代碼和無代碼兩種輸出。
  if (code && !/^\d{6}$/.test(code)) throw Error('班級代碼尚未載入，請稍後再下載。');
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = code ? 1200 : 1040;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#163e3c';
  ctx.font = '600 30px "Microsoft JhengHei", sans-serif';
  ctx.fillText('MyPad · 班級共學牆', 480, 60);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, 80, 90, 800, 800);
  if (code) {
    ctx.font = '28px "Microsoft JhengHei", sans-serif';
    ctx.fillText('班級代碼', 480, 950);
    ctx.font = '700 76px ui-monospace, monospace';
    ctx.fillText(code, 480, 1040);
    ctx.font = '24px "Microsoft JhengHei", sans-serif';
    ctx.fillText('掃描 QR 碼 → Google 登入 → 輸入班級代碼', 480, 1120);
  } else {
    ctx.font = '26px "Microsoft JhengHei", sans-serif';
    ctx.fillText('掃碼開啟看板，請向老師索取班級代碼。', 480, 960);
  }
  return canvas;
}
