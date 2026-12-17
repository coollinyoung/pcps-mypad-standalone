/**
 * 【繁體中文註解版】私人 PDF 附件與 PDF.js 執行環境
 * 先經 MyPad 權限檢查下載附件，再以 PDF.js 開啟；worker、字型與 CMap 資源由建置包提供。
 * 不用公開 Drive 分享網址才能預覽私人 PDF。建立的 Blob URL 與 worker 在結束時需要釋放。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { unzipSync } from 'fflate';

let resources;
/**
 * bundledResources：提供隨程式封裝的 PDF 字型與其他資源，不依賴公開附件網址。
 */
function bundledResources() {
  if (resources) return resources;
  resources = unzipSync(Uint8Array.from(atob(globalThis.MYPAD_PDF_DATA), (c) => c.charCodeAt(0)));
  GlobalWorkerOptions.workerSrc = URL.createObjectURL(
    new Blob([resources['worker.mjs']], { type: 'text/javascript' }),
  );
  return resources;
}
class BundledBinaryDataFactory {
  async fetch({ kind, filename }) {
    const folder = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' }[
      kind
    ];
    const bytes = folder && bundledResources()[folder + '/' + filename];
    if (!bytes) throw Error('無法載入 PDF 所需的字型或解碼資料。');
    return bytes.slice();
  }
}
/**
 * loadPrivatePdf：把已授權取得的 PDF 位元組交給閱讀器，管理載入與釋放。
 */
export function loadPrivatePdf(bytes) {
  // PDF 附件和解析資源分開載入。更新 PDF.js 時要連同建置腳本內的 worker、字型及字元對照表一起測試。
  bundledResources();
  // Only render document data. Do not execute document JavaScript or load remote URLs.
  return getDocument({
    data: bytes,
    BinaryDataFactory: BundledBinaryDataFactory,
    useWorkerFetch: false,
    cMapPacked: true,
    enableXfa: false,
    enableHWA: false,
    stopAtErrors: true,
    maxImageSize: 24000000,
    canvasMaxAreaInBytes: 64000000,
  });
}
