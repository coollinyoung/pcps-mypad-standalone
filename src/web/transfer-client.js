/**
 * 【繁體中文註解版】瀏覽器檔案分塊傳輸
 * 將 File 切片、呼叫上傳／匯入 RPC 並顯示進度；下載時合併分塊為 Blob。
 * 重試不能盲目重送整檔，須依服務端已確認的 offset 接續；保留完整性核對及單檔限制。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import md5 from 'node-forge/lib/md5.js';
export const CHUNK_BYTES = 4 * 1024 * 1024;
const INLINE_BYTES = 5 * 1024 * 1024;
const binary = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768)
    s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return s;
};
const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * fileChecksum：計算檔案摘要，供上傳及下載完成後比對。
 */
export async function fileChecksum(file, check = () => {}) {
  const hash = md5.create();
  for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
    check();
    hash.update(
      binary(new Uint8Array(await file.slice(offset, offset + CHUNK_BYTES).arrayBuffer())),
    );
    await wait(0);
  }
  check();
  return hash.digest().toHex();
}
/**
 * retry：辨識同一操作的重送，或在允許的傳輸錯誤下重試。
 */
async function retry(work, check) {
  // 網路中斷時可能已完成上一段。重送需保留傳輸識別與起始位置，不宜在迴圈內重新建立附件。
  for (let attempt = 0; ; attempt++) {
    check();
    try {
      const value = await work();
      check();
      return value;
    } catch (e) {
      check();
      if (attempt >= 2 || (e.code && !['BUSY', 'DRIVE_ERROR', 'UPLOAD_RETRY'].includes(e.code)))
        throw e;
      await wait(700 * (attempt + 1));
    }
  }
}
/**
 * uploadFile：以分塊與重試流程上傳檔案，完成後回傳已保存附件。
 */
export async function uploadFile(api, token, a, { check = () => {}, progress = () => {} } = {}) {
  if (!a.file) throw Error('請重新選取尚未上傳的檔案。');
  const file = a.file;
  if (file.size <= INLINE_BYTES) {
    check();
    const base64 = btoa(binary(new Uint8Array(await file.arrayBuffer())));
    return retry(
      () =>
        api('uploadAttachment', token, {
          id: a.id,
          name: a.name,
          mime: a.mime, ...(a.poster?{poster:a.poster}:{}),
          source: a.source,
          base64,
        }),
      check,
    );
  }
  progress(0, file.size, '正在檢查檔案');
  const checksum = await fileChecksum(file, check);
  const input = {
    id: a.id,
    name: a.name,
    mime: a.mime, ...(a.poster?{poster:a.poster}:{}),
    size: file.size,
    source: a.source,
    md5: checksum,
  };
  let state = await retry(() => api('beginAttachmentUpload', token, input), check),
    stalls = 0;
  while (!state.done) {
    const offset = state.offset;
    if (!Number.isInteger(offset) || offset < 0 || offset >= file.size)
      throw Error('上傳進度不正確，請重試。');
    progress(offset, file.size, '上傳中');
    check();
    const bytes = new Uint8Array(await file.slice(offset, offset + CHUNK_BYTES).arrayBuffer());
    const next = await retry(
      () => api('uploadAttachmentChunk', token, { id: a.id, offset, base64: btoa(binary(bytes)) }),
      check,
    );
    if (!next.done && next.offset === offset) {
      if (++stalls > 3) throw Error('上傳暫時沒有進展，請保留草稿再試。');
    } else stalls = 0;
    state = next;
  }
  progress(file.size, file.size, '已保存');
  return state.asset;
}
/**
 * importFile：從已授權 Drive 檔案進行分段匯入。
 */
export async function importFile(api, token, a, { check = () => {}, progress = () => {} } = {}) {
  let state = await retry(
      () => api('beginDriveImport', token, { id: a.id, fileId: a.driveFileId }),
      check,
    ),
    stalls = 0;
  while (!state.done) {
    progress(state.offset, state.size, '匯入中');
    const next = await retry(() => api('importDriveAttachmentChunk', token, { id: a.id }), check);
    if (!next.done && next.offset === state.offset) {
      if (++stalls > 3) throw Error('匯入暫時沒有進展，請保留草稿再試。');
    } else stalls = 0;
    state = next;
  }
  progress(state.asset.size, state.asset.size, '已保存');
  return state.asset;
}
/**
 * attachmentBlob：分塊讀取私有附件並核對完整性，組成瀏覽器 Blob。
 */
export async function attachmentBlob(
  api,
  token,
  postId,
  assetId,
  { check = () => {}, progress = () => {} } = {},
) {
  // 分段讀取要維持原始順序與長度。只在所有片段到齊後提供完整預覽或下載。
  const info = await retry(() => api('getAttachment', token, postId, assetId), check);
  if (!info.chunked) return new Blob([decode(info.base64)], { type: info.mime });
  if (!Number.isInteger(info.size) || info.size < 1 || info.size > 1024 ** 3)
    throw Error('附件大小不正確。');
  const parts = [];
  for (let offset = 0; offset < info.size; ) {
    check();
    const r = await retry(() => api('getAttachmentChunk', token, postId, assetId, offset), check),
      bytes = decode(r.base64);
    if (
      r.offset !== offset ||
      r.size !== info.size ||
      bytes.length !== Math.min(CHUNK_BYTES, info.size - offset)
    )
      throw Error('附件傳輸不完整，請重新下載。');
    parts.push(new Blob([bytes]));
    offset += bytes.length;
    progress(offset, info.size);
  }
  check();
  return new Blob(parts, { type: info.mime });
}
