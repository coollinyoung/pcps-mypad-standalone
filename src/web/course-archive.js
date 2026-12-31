/**
 * 【繁體中文註解版】瀏覽器端課程 ZIP 編寫與驗證
 * 以未壓縮條目建立 ZIP，逐片讀取大附件並計算 MD5；匯入先檢查目錄再讀內容。
 * 拒絕未知路徑、重複條目、加密、壓縮及重疊範圍，避免路徑穿越與解壓縮炸彈。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { Zip, ZipPassThrough, strToU8, strFromU8 } from 'fflate';
import md5 from 'node-forge/lib/md5.js';
import { CHUNK_BYTES, fileChecksum } from './transfer-client.js';
import { validateCourse, COURSE_MAX_BYTES, COURSE_MANIFEST_BYTES } from './course-package.js';

export const bytesToBase64 = (bytes) => btoa(binary(bytes));
const binary = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768)
    s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return s;
};
const pause = () => new Promise((r) => setTimeout(r, 0));

// Stored ZIP entries keep already-compressed media intact and let imports read
// one 4 MB slice at a time. A 100 MB attachment never becomes a single RPC.
/**
 * createCourseArchive — 依快照引用讀取私人附件分塊，完成摘要後才寫入 manifest；任何取消或缺片都中止產檔。
 */
export async function createCourseArchive(
  snapshot,
  read,
  { check = () => {}, progress = () => {}, validate = validateCourse } = {},
) {
  const manifest = structuredClone(snapshot.manifest),
    chunks = [];
  // Account for each digest before downloading private attachments.
  check();
  const estimate = strToU8(JSON.stringify({...manifest,
    files: manifest.files.map(f => ({...f, md5:'0'.repeat(32)}))})).length;
  if (estimate > COURSE_MANIFEST_BYTES)
    throw new Error('課程清單超過 10 MiB。請先複製看板，在副本分班或分單元匯出，保留原板。');
  progress('課程清單 ' + Math.ceil(estimate / 1024) + ' KiB，附件 ' + manifest.files.length + ' 件');
  let error = null;
  const zip = new Zip((err, data) => {
    if (err) error = err;
    else chunks.push(new Blob([data]));
  });
  for (const [i, f] of manifest.files.entries()) {
    check();
    const entry = new ZipPassThrough('files/' + f.key),
      hash = md5.create();
    zip.add(entry);
    for (let offset = 0; offset < f.size; ) {
      check();
      progress('讀取附件 ' + (i + 1) + ' / ' + manifest.files.length + '：' + f.name);
      const bytes = await read(snapshot.references[i].assetId, offset);
      check();
      if (!(bytes instanceof Uint8Array) || bytes.length !== Math.min(CHUNK_BYTES, f.size - offset))
        throw Error('附件下載不完整，請重新匯出。');
      hash.update(binary(bytes));
      offset += bytes.length;
      entry.push(bytes, offset === f.size);
      if (error) throw error;
      await pause();
    }
    f.md5 = hash.digest().toHex();
  }
  check();
  validate(manifest);
  const entry = new ZipPassThrough('manifest.json');
  zip.add(entry);
  entry.push(strToU8(JSON.stringify(manifest)), true);
  zip.end();
  if (error) throw error;
  return new Blob(chunks, { type: 'application/zip' });
}

// Parse the directory before reading any payload. Reject extra/duplicate paths,
// encryption, ZIP64 and compressed entries; no file is ever extracted to disk.
/**
 * openCourseArchive — 先限制整體容量及 ZIP 條目，再讀 manifest 並對每個檔案比對摘要；只回傳經驗證的 Blob 切片。
 */
// 清單和附件須視為同一批輸入。檔名能被解析不代表內容完整，每個被引用的檔案都要再核對。
export async function openCourseArchive(file, { check = () => {}, progress = () => {}, validate = validateCourse } = {}) {
  const invalid = () => {
    throw Error('這不是有效的 MyPad 課程 ZIP，請選擇原始匯出檔，不要解壓縮後重新壓縮。');
  };
  if (!file || file.size < 22 || file.size > COURSE_MAX_BYTES + COURSE_MANIFEST_BYTES + 2000000) invalid();
  const read = async (start, length) => {
    check();
    if (start < 0 || length < 0 || start + length > file.size) invalid();
    return new Uint8Array(await file.slice(start, start + length).arrayBuffer());
  };
  const tail = await read(Math.max(0, file.size - 65557), Math.min(file.size, 65557)),
    tv = new DataView(tail.buffer);
  let e = -1;
  for (let i = tail.length - 22; i >= 0; i--)
    if (
      tv.getUint32(i, true) === 0x06054b50 &&
      i + 22 + tv.getUint16(i + 20, true) === tail.length
    ) {
      e = i;
      break;
    }
  if (e < 0 || tv.getUint16(e + 4, true) || tv.getUint16(e + 6, true)) invalid();
  const count = tv.getUint16(e + 10, true),
    length = tv.getUint32(e + 12, true),
    start = tv.getUint32(e + 16, true),
    endRecord = file.size - tail.length + e;
  if (
    count < 1 ||
    count > 2001 ||
    tv.getUint16(e + 8, true) !== count ||
    length > 1000000 ||
    start + length !== endRecord
  )
    invalid();
  const directory = await read(start, length),
    v = new DataView(directory.buffer),
    entries = new Map(),
    ranges = [];
  let pos = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > length || v.getUint32(pos, true) !== 0x02014b50) invalid();
    const flags = v.getUint16(pos + 8, true),
      method = v.getUint16(pos + 10, true),
      size = v.getUint32(pos + 24, true),
      packed = v.getUint32(pos + 20, true),
      nl = v.getUint16(pos + 28, true),
      extra = v.getUint16(pos + 30, true),
      comment = v.getUint16(pos + 32, true),
      local = v.getUint32(pos + 42, true);
    if (
      method !== 0 ||
      flags & ~0x808 ||
      size !== packed ||
      v.getUint16(pos + 34, true) ||
      pos + 46 + nl + extra + comment > length
    )
      invalid();
    const name = strFromU8(directory.subarray(pos + 46, pos + 46 + nl));
    pos += 46 + nl + extra + comment;
    if (
      !/^(manifest\.json|files\/f\d{1,4})$/.test(name) ||
      entries.has(name) ||
      size < 1 ||
      size > (name === 'manifest.json' ? COURSE_MANIFEST_BYTES : 1024 ** 3)
    )
      invalid();
    const header = await read(local, 30),
      h = new DataView(header.buffer),
      hn = h.getUint16(26, true),
      he = h.getUint16(28, true),
      data = local + 30 + hn + he;
    if (
      h.getUint32(0, true) !== 0x04034b50 ||
      h.getUint16(6, true) !== flags ||
      h.getUint16(8, true) !== method ||
      hn !== nl ||
      data + size > start ||
      strFromU8(await read(local + 30, hn)) !== name
    )
      invalid();
    if (!(flags & 8) && (h.getUint32(18, true) !== size || h.getUint32(22, true) !== size))
      invalid();
    ranges.push([local, data + size]);
    entries.set(name, { data, size });
  }
  if (pos !== length) invalid();
  ranges.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ranges.length; i++) if (ranges[i][0] < ranges[i - 1][1]) invalid();
  const json = entries.get('manifest.json');
  if (!json) invalid();
  let manifest;
  try {
    manifest = validate(JSON.parse(strFromU8(await read(json.data, json.size))));
  } catch (e) {
    throw Error(e.message || '課程資料無法讀取。');
  }
  const missing=manifest.files.filter(f=>!entries.has('files/'+f.key));
  if(missing.length) throw Error('備份缺少 '+missing.length+' 個附件或背景。請重新匯出，原看板未變更。缺少「'+missing[0].name+'」');
  if (entries.size !== manifest.files.length + 1) invalid();
  const blobs = new Map();
  for (const [i, f] of manifest.files.entries()) {
    const entry = entries.get('files/' + f.key);
    if (!entry || entry.size !== f.size) invalid();
    const blob = file.slice(entry.data, entry.data + entry.size, f.mime);
    progress('檢查附件 ' + (i + 1) + ' / ' + manifest.files.length + '：' + f.name);
    if ((await fileChecksum(blob, check)) !== f.md5)
      throw Error('附件「' + f.name + '」已損壞或內容不完整，請重新下載分享包。');
    blobs.set(f.key, blob);
  }
  check();
  return { manifest, blobs };
}

export const archiveScope = '教材分享包供跨班使用。教師完整課程 ZIP 包含成員、作品與附件，不含 AI 學習評量紀錄。單板備份只保存所選看板，整機備份供原教師移轉全部看板。';
export function restorePreview({boards=1,posts=0,comments=0,files=0}) {
  return '還原預演 · 原資料不變，確認後另增 '+boards+' 個看板、'+posts+' 篇貼文、'+comments+' 則留言、'+files+' 個附件／背景。';
}
export function archivePreview(manifest) {
  const board=manifest.board || manifest;
  return restorePreview({posts:board.posts.length,comments:board.posts.reduce((n,p)=>n+(p.comments?.length||0),0),files:manifest.files.length});
}
