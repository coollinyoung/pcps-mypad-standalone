/** 受限的正式版更新下載器：Ed25519 簽章 + SHA-256 + 大小 + 固定來源。
 * 只檢查與下載；不定時安裝、不在退出時自動安裝、不接受網頁指定執行檔。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { digest } = require('./update-backup.cjs');
const origin = 'https://github.com/coollinyoung/pcps-mypad-standalone/releases/';
const manifestUrl = origin + 'latest/download/MyPad-Update.json';
const versionParts = v => /^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null;
function newer(next, current) {
  const a = versionParts(next), b = versionParts(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
function verifyManifest(envelope, key, current) {
  // 簽章對應收到的 payload 原文。若先解析再重新序列化，空白或欄位順序的差異就會改變驗簽用的位元組。
  if (!envelope || typeof envelope.payload !== 'string' || envelope.payload.length > 16384 || typeof envelope.signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature)) throw Error('更新清單格式不正確。');
  if (!crypto.verify(null, Buffer.from(envelope.payload), key, Buffer.from(envelope.signature, 'base64'))) throw Error('更新清單簽章不正確，已拒絕下載。');
  const value = JSON.parse(envelope.payload);
  if (value.schema !== 1 || value.product !== 'pcps-mypad-standalone' || value.arch !== 'x64' || !versionParts(value.version) || !Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > 1024 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(value.sha256) || value.url !== origin + `download/v${value.version}/MyPad-PCPS-Setup-${value.version}-x64.exe`) throw Error('更新內容不符合此產品。');
  if (value.releaseLabel !== undefined && (typeof value.releaseLabel !== 'string' || !/^\d{1,5}(?:\.\d{1,5}){1,2}$/.test(value.releaseLabel))) throw Error('更新顯示版次格式不正確。');
  return newer(value.version, current) ? value : null;
}
function safeDownloadUrl(url) {
  const u = new URL(url);
  return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    (u.hostname === 'github.com' || u.hostname === 'release-assets.githubusercontent.com' || u.hostname === 'objects.githubusercontent.com');
}
async function request(url, fetcher = fetch, timeoutMs = 120000, signal) {
  // 手動核對每一次重新導向，避免信任不明主機或 HTTP 降級。
  for (let i = 0; i < 6; i++) {
    if (!safeDownloadUrl(url)) throw Error('更新下載來源不被允許。');
    const deadline = AbortSignal.timeout(timeoutMs);
    const r = await fetcher(url, { redirect: 'manual', signal: signal ? AbortSignal.any([signal, deadline]) : deadline, headers: { 'User-Agent': 'MyPad-PCPS-Updater' } });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      const location = r.headers.get('location'); await r.body?.cancel();
      if (!location) throw Error('更新下載網址無效。');
      url = new URL(location, url).href; continue;
    }
    if (!r.ok) { await r.body?.cancel(); throw Error('暫時無法取得更新（HTTP ' + r.status + '），原課程仍可使用。'); }
    return r;
  }
  throw Error('更新重新導向次數過多。');
}
function verifyFile(file, info) {
  if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink() || fs.statSync(file).size !== info.bytes || digest(file) !== info.sha256) throw Error('安裝檔校驗不符，更新已停止。');
  return file;
}
class OnlineUpdate {
  constructor({ directory, current, key, fetcher = fetch, progress = () => {}, idleTimeoutMs = 60000 }) {
    this.directory = directory; this.current = current; this.key = key; this.fetcher = fetcher; this.progress = progress;
    this.idleTimeoutMs = idleTimeoutMs; this.sequence = 0;
    this.status = { phase: 'idle', sequence: 0, message: '由老師決定何時檢查、下載與更新。' }; this.busy = false;
  }
  setStatus(value) {
    this.status = { ...value, sequence: ++this.sequence };
    this.progress({ ...this.status });
    return this.status;
  }
  async work(fn) {
    if (this.busy) throw Error('更新檢查或下載正在進行。');
    this.busy = true;
    try { return await fn(); } catch (e) {
      // 連線失敗可能帶出原始下載網址。狀態推播與 IPC 錯誤都只回傳操作建議。
      if (/https?:\/\/|github|coollinyoung\//i.test(e.message)) e = Error('更新連線失敗，請檢查網路後重試。');
      this.setStatus({ phase: 'error', message: e.message, canRetry: Boolean(this.info && this.envelope) });
      throw e;
    } finally { this.busy = false; }
  }
  async check() {
    return this.work(async () => {
      this.info = null; this.envelope = null; this.file = null;
      this.setStatus({ phase: 'checking', message: '正在檢查正式更新…' });
      const r = await request(manifestUrl, this.fetcher); const blocks = []; let size = 0;
      for await (const block of r.body) { size += block.length; if (size > 24000) throw Error('更新清單過大。'); blocks.push(Buffer.from(block)); }
      const envelope = JSON.parse(Buffer.concat(blocks).toString('utf8')), info = verifyManifest(envelope, this.key, this.current);
      this.envelope = envelope; this.info = info;
      if (info) {
        const cached = this.cachedInstaller(info);
        if (cached) {
          this.file = cached;
          return this.setStatus({ phase: 'ready', version: info.version, percent: 100, message: '已找到下載完成的安裝檔，重新校驗通過。上課結束後可直接更新。' });
        }
      }
      return this.setStatus(info ? { phase: 'available', version: info.version, message: `可更新至 ${info.releaseLabel || "v" + info.version}。下載時可繼續上課。` } : { phase: 'current', message: '目前已是最新正式版。' });
    });
  }
  async download() {
    return this.work(async () => {
      const info = verifyManifest(this.envelope, this.key, this.current);
      if (!info) throw Error('請先檢查新版。');
      // 每次獨立暫存，失敗不會使半成品成為可安裝檔。
      fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      const folder = fs.mkdtempSync(path.join(this.directory, 'download-'));
      const partial = path.join(folder, 'installer.partial'), file = path.join(folder, 'MyPad-Setup.exe');
      let handle, idleTimer;
      this.file = null;
      const controller = new AbortController();
      const stopIdleTimer = () => clearTimeout(idleTimer);
      const waitForData = () => {
        stopIdleTimer();
        idleTimer = setTimeout(() => controller.abort(Error('下載連線暫停過久，已停止等待。請按「重試下載」；原課程仍可使用。')), this.idleTimeoutMs);
      };
      try {
        this.setStatus({ phase: 'downloading', version: info.version, percent: 0, message: '下載進度 0%，可以繼續上課。' });
        handle = await fs.promises.open(partial, 'wx', 0o600);
        // 大型 Windows 安裝包容許較慢校園連線；不能沿用小型清單的兩分鐘期限。
        // 仍限制整次傳輸最多三十分鐘，失敗保留原程式、不執行半成品。
        waitForData();
        const r = await request(info.url, this.fetcher, 30 * 60 * 1000, controller.signal); let received = 0, last = 0;
        waitForData();
        for await (const block of r.body) {
          stopIdleTimer();
          received += block.length;
          if (received > info.bytes) throw Error('下載大小與簽章清單不符。');
          // 逐塊等待實際寫入；磁碟滿或短寫立即拒絕，不能卡在永遠不會發生的 finish。
          let offset = 0;
          while (offset < block.length) {
            const { bytesWritten } = await handle.write(block, offset, block.length - offset);
            if (!bytesWritten) throw Error('安裝檔寫入未完成。');
            offset += bytesWritten;
          }
          if (Date.now() - last > 400) {
            const percent = Math.min(99, Math.floor(received / info.bytes * 100));
            this.setStatus({ phase: 'downloading', version: info.version, percent, message: `下載進度 ${percent}%，可以繼續上課。` });
            last = Date.now();
          }
          waitForData();
        }
        stopIdleTimer();
        this.setStatus({ phase: 'verifying', version: info.version, message: '傳輸結束，正在校驗安裝檔，請稍候…' });
        await handle.sync(); await handle.close(); handle = null;
        verifyFile(partial, info); fs.renameSync(partial, file);
        fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(this.envelope), { mode: 0o600 });
        this.file = file;
        return this.setStatus({ phase: 'ready', version: info.version, percent: 100, message: '下載完成 100%，校驗通過。上課結束後再按「結束授課並更新」。' });
      } catch (error) {
        if (controller.signal.aborted) throw controller.signal.reason;
        if (error.name === 'TimeoutError') throw Error('下載超過時間限制。請按「重試下載」；原課程仍可使用。');
        throw error;
      } finally {
        stopIdleTimer();
        if (handle) await handle.close();
        // 只移除這次獨立下載的檔案；不清理課程、備份或其他更新目錄。
        if (!this.file) for (const target of [partial, file]) await fs.promises.unlink(target).catch(() => {});
      }
    });
  }
  cachedInstaller(info) {
    // 更新目錄可能留有中斷下載或舊版安裝檔，查找時要以這次核准的清單為準，不能沿用第一個同名檔案。
    if (!fs.existsSync(this.directory)) return null;
    for (const name of fs.readdirSync(this.directory).filter(n => /^download-[A-Za-z0-9_-]+$/.test(n))) {
      try {
        const folder = path.join(this.directory, name), stat = fs.lstatSync(folder);
        if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
        const manifest = path.join(folder, 'manifest.json'), meta = fs.lstatSync(manifest);
        if (!meta.isFile() || meta.isSymbolicLink() || meta.size > 24000) continue;
        const cached = verifyManifest(JSON.parse(fs.readFileSync(manifest, 'utf8')), this.key, this.current);
        if (!cached || ['version', 'sha256', 'bytes', 'url'].some(k => cached[k] !== info[k])) continue;
        return verifyFile(path.join(folder, 'MyPad-Setup.exe'), info);
      } catch { /* 舊版、損壞或未完成的下載不能用來安裝。 */ }
    }
    return null;
  }
  installer() { const info = verifyManifest(this.envelope, this.key, this.current); if (!info || !this.file || this.status.phase !== 'ready') throw Error('請先完成下載。'); return verifyFile(this.file, info); }
}
module.exports = { OnlineUpdate, verifyManifest, verifyFile, newer, request, manifestUrl };
