/** 產生兩套可用 file:// 開啟的教學簡報入口與 QR 圖。教學內容不含任何使用者資料。 */
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
const root = path.resolve(import.meta.dirname, ".."),
  out = path.join(root, "docs/installation");
fs.mkdirSync(path.join(out, "assets"), { recursive: true });
const guideUrl =
  "https://coollinyoung.github.io/pcps-mypad-standalone/installation/";
await QRCode.toFile(path.join(out, "assets/guide-qr.svg"), guideUrl, {
  type: "svg",
  margin: 4,
  errorCorrectionLevel: "M",
  color: { dark: "#152b4c", light: "#ffffff" },
});
await QRCode.toFile(path.join(out, "assets/guide-qr.png"), guideUrl, {
  width: 1200,
  margin: 4,
  errorCorrectionLevel: "M",
  color: { dark: "#152b4c", light: "#ffffff" },
});
for (const file of [
  "desktop-ntpc-only.png",
  "desktop-ntpc-backup.png",
  "board-previews-75.png",
  "board-previews-100.png",
  "board-qr.png",
  "teacher-drive-import.png",
  "student-home.png",
])
  fs.copyFileSync(
    path.join(root, "docs/assets", file),
    path.join(out, "assets", file),
  );
for (const [theme, name, other] of [
  ["blue", "霧藍・光白", "墨綠米金"],
  ["forest", "墨綠・米金", "霧藍光白"],
]) {
  fs.writeFileSync(
    path.join(out, theme + ".html"),
    `<!doctype html>
<html lang="zh-Hant" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="板橋國小 MyPad Windows 11 安裝說明簡報：新北教育帳號免填設定安裝、資訊組派送、縮圖、縮放、QR、多教師協同、課程 ZIP 轉移與簡報課後分享。${name}配色，離線可讀。"><title>板橋國小 MyPad 安裝教學｜${name}</title><link rel="stylesheet" href="deck.css"></head><body>
<header class="topbar"><a class="brand" href="index.html"><span class="brandmark">M</span>PCPS MyPad<small>INSTALLATION GUIDE</small></a><nav class="tools" aria-label="簡報工具"><a id="theme-link" class="tool optional" href="${theme === "blue" ? "forest" : "blue"}.html"><span class="theme-dot"></span>${other}</a><button class="tool" id="open-outline">目錄</button><button class="tool" id="fullscreen">全螢幕</button><a class="tool optional" href="index.html">下載</a></nav></header>
<main class="stage" aria-label="安裝教學投影片"></main><noscript>此簡報需啟用 JavaScript。也可閱讀 <a href="https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md">文字安裝說明</a>。</noscript>
<footer class="bottombar"><p class="maker-credit" aria-label="版權宣告"><span>MyPad由板橋國小 楊凱文製作</span><a href="mailto:coollinyoung@gmail.com">Email:coollinyoung@gmail.com</a></p><div class="page-state"><span id="counter" aria-live="polite"></span><div class="progress" aria-hidden="true"><div id="progress"></div></div><span id="chapter" class="chapter-name"></span></div><span id="status" role="status"></span><div class="nav-buttons"><span class="chapter-name">← → 換頁 · F 全螢幕</span><button id="prev" aria-label="上一頁">←</button><button id="next" aria-label="下一頁">→</button></div></footer>
<dialog id="outline" aria-labelledby="outline-title"><div class="dialog-head"><h2 id="outline-title">選擇安裝步驟</h2><button class="close" data-close>關閉 ×</button></div><div id="outline-list"></div></dialog>
<dialog id="lightbox" aria-labelledby="image-title"><div class="dialog-head"><h2 id="image-title">操作畫面</h2><span class="small">Esc 返回</span><button class="close" data-close>關閉 ×</button></div><div class="image-space"></div></dialog>
<dialog id="qr-dialog" aria-labelledby="qr-title"><div class="dialog-head"><h2 id="qr-title">掃碼開啟安裝教學</h2><button class="close" data-close>關閉 ×</button></div><img src="assets/guide-qr.svg" alt="安裝教學公開網址 QR 碼"><div class="actions" style="justify-content:center"><a class="button" href="assets/guide-qr.png" download="MyPad-安裝教學-QR.png">下載 QR 碼圖片</a><button class="button secondary" data-copy="${guideUrl}">複製教學網址</button></div><p class="footnote">公開觀看，不需登入 · Esc 返回簡報</p></dialog>
<script src="content.js"></script><script src="deck.js"></script></body></html>\n`,
  );
}
await import("./workshop/render.mjs");
console.log("Built two HTML presentations and public guide QR assets.");
