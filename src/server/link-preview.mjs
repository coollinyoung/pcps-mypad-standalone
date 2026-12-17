/**
 * 公開網頁預覽：不改寫貼文，不寄送登入憑證，也不使用雲端縮圖服務。
 * 每一跳重新解析 DNS、拒絕內網／本機網段，再把連線固定到已檢查的 IPv4。
 * 不跟隨 DNS 二次解析，避免公開網域指向校園內部設備的 SSRF／DNS rebinding。
 * 圖片也走相同檢查，僅傳回小型點陣圖，不讓學生瀏覽器直接載入任意遠端圖。
 */
import { parseYouTube } from "../web/youtube.js";
import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { BlockList, isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { previewURL, parseLinkMetadata } from "../web/link-preview.js";

export function publicAddress(address, interfaces = networkInterfaces()) {
  if (!isIPv4(address)) return false;
  const blocked = new BlockList();
  // 不可對本機、私有、共享、連結區域、文件示例或多播位址發出預覽請求。
  for (const [ip, bits] of [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.88.99.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 3],
  ])
    blocked.addSubnet(ip, bits);
  for (const item of Object.values(interfaces).flat()) {
    if (!isIPv4(item.address)) continue;
    blocked.addAddress(item.address);
    if (item.cidr) {
      const [ip, bits] = item.cidr.split("/");
      if (Number(bits) > 0) blocked.addSubnet(ip, Number(bits));
    }
  }
  return !blocked.check(address);
}

/** DNS 有多個結果時全部必須為公開位址；不接受 IPv4 字串變形或任意埠。 */
export async function previewTarget(
  value,
  resolve = lookup,
  interfaces = networkInterfaces(),
) {
  const normalized = previewURL(value);
  if (!normalized) throw Error("Unsupported preview URL");
  const url = new URL(normalized);
  const addresses = await resolve(url.hostname, { family: 4, all: true });
  if (
    !addresses.length ||
    addresses.some((a) => !publicAddress(a.address, interfaces))
  )
    throw Error("Non-public preview address");
  return { url, address: addresses[0].address };
}

/** 單次請求：不帶 cookie/auth、固定 IP 且保留 TLS 主機驗證；限制時間與下載量。 */
// 連線必須使用剛核對的位址，主機名稱仍用於 HTTP 與憑證核對。避免驗證和真正連線解析到不同主機。
function readPinned({ url, address }, { limit, signal, image }) {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        agent: false,
        signal,
        lookup: (_host, options, done) =>
          done(null, options.all ? [{ address, family: 4 }] : address, 4),
        headers: {
          Accept: image
            ? "image/png,image/jpeg,image/webp,image/gif"
            : "text/html,application/xhtml+xml,image/png,image/jpeg,image/webp,image/gif",
          "Accept-Encoding": "identity",
          "User-Agent": "MyPad-LinkPreview/1.0",
        },
      },
      (res) => {
        const head = {
          status: res.statusCode,
          type: String(res.headers["content-type"] || ""),
          location: res.headers.location,
        };
        // 重導向與非預期格式不需要讀取 body。
        if (
          ![200, 206].includes(head.status) ||
          !(
            image
              ? /^image\/(png|jpeg|webp|gif)(;|$)/i
              : /^(text\/html|application\/xhtml\+xml|image\/(?:png|jpeg|webp|gif))(;|$)/i
          ).test(head.type)
        ) {
          resolve({ ...head, bytes: Buffer.alloc(0) });
          res.destroy();
          return;
        }
        let size = 0;
        const chunks = [];
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > limit) {
            reject(Error("Preview too large"));
            res.destroy();
          } else chunks.push(chunk);
        });
        res.on("end", () => resolve({ ...head, bytes: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

/** 最多四次 HTTP 請求；每一跳都必須重新通過網域與 DNS 檢查。 */
export async function fetchPublic(
  value,
  {
    image = false,
    signal = AbortSignal.timeout(8000),
    resolve = lookup,
    read = readPinned,
    interfaces = networkInterfaces(),
  } = {},
) {
  // 每次重新導向都有新的目標，必須逐次套用網址與網路限制。不能只檢查最初的連結。
  let url = value;
  for (let n = 0; n < 4; n++) {
    signal.throwIfAborted();
    // DNS 函式本身不接受 signal，仍以外層 deadline 結束等待。
    const target = await abortable(
      previewTarget(url, resolve, interfaces),
      signal,
    );
    signal.throwIfAborted();
    const result = await abortable(
      read(target, { image, signal, limit: image ? 1024 * 1024 : 512000 }),
      signal,
    );
    if ([301, 302, 303, 307, 308].includes(result.status)) {
      url = new URL(result.location, target.url).href;
      continue;
    }
    return { ...result, url: target.url.href };
  }
  throw Error("Too many preview redirects");
}
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", stop));
    if (signal.aborted) stop();
  });
}
function imageMime(bytes) {
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return "image/jpeg";
  if (/^GIF8[79]a/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

/** 只保存可再產生的記憶體快取；不將 URL、網頁或圖片寫入課程資料庫。 */
export class LinkPreviews {
  constructor(fetcher = fetchPublic) {
    this.fetcher = fetcher;
    this.cache = new Map();
    this.pending = new Map();
    this.active = 0;
  }
  async get(url) {
    // 預覽取得失敗時仍要能閱讀原連結。限制同時下載量並重用結果，以免同一班開啟看板時重複抓取。
    const cached = this.cache.get(url);
    if (cached?.expires > Date.now()) return cached.result;
    if (this.pending.has(url)) return this.pending.get(url);
    // 不讓大量貼文占用無上限的記憶體、網路或佇列；超額保留預設封面。
    if (this.active >= 4) return {};
    this.active++;
    const work = this.load(url)
      .catch(() => ({}))
      .then((result) => {
        if (this.cache.size >= 80)
          this.cache.delete(this.cache.keys().next().value);
        this.cache.set(url, {
          result,
          expires:
            Date.now() + (result.title || result.image ? 1800000 : 60000),
        });
        return result;
      })
      .finally(() => {
        this.active--;
        this.pending.delete(url);
      });
    this.pending.set(url, work);
    return work;
  }
  async load(url) {
    const signal = AbortSignal.timeout(10000);
    const video = parseYouTube(url);
    const loadImage = (result) => {
      const mime = imageMime(result.bytes);
      if (![200, 206].includes(result.status) || !mime || result.bytes.length > 1024 * 1024)
        return null;
      return "data:" + mime + ";base64," + result.bytes.toString("base64");
    };
    if (video) {
      const cover = await this.fetcher(video.thumbnailUrl, { image: true, signal });
      return { image: loadImage(cover) };
    }
    const page = await this.fetcher(url, { signal });
    if (![200, 206].includes(page.status)) return {};
    if (/^image\/(?:png|jpeg|webp|gif)(;|$)/i.test(page.type))
      return { image: loadImage(page) };
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(page.type)) return {};
    const meta = parseLinkMetadata(page.bytes.toString("utf8"), page.url);
    const imageURL = meta.image;
    meta.image = null;
    if (imageURL)
      try {
        meta.image = loadImage(await this.fetcher(imageURL, { image: true, signal }));
      } catch {
        /* 封面失敗仍回傳網頁名稱與摘要。 */
      }
    return meta;
  }
}
