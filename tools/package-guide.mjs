/** 打包離線說明與兩套 HTML 簡報。只從公開 docs 收集，不讀取 artifacts 或真實資料。 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { zipSync } from "fflate";
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const output = path.resolve(process.argv[2] || "release");
// 已發布版本的文件補記採新檔名，避免覆寫既有安裝包、更新清單及校驗碼。
const revisionArg = process.argv[3];
if (revisionArg && !/^--docs-revision=[1-9]\d*$/.test(revisionArg))
  throw Error("Use --docs-revision=N with a positive integer");
const revision = revisionArg?.split("=")[1];
mkdirSync(output, { recursive: true });
// 離線指南的根目錄和 GitHub 專案根目錄不同。新增相對連結時，解壓後也要能從文件走到同一包內的工具。
function collect(folder, prefix, files = {}) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    // publicFilesOnly － 個人工作筆記不隨課堂教材散布。
    if (/^(?:ai[-_]handoff|.*[-_]prompt[.]|private-notes$)/i.test(entry.name)) continue;
    const filename = path.join(folder, entry.name),
      key = prefix + entry.name;
    if (entry.isDirectory()) collect(filename, key + "/", files);
    else if (!entry.name.startsWith("oauth.")) {
      // 完整指南以 docs 為根；其頂層 Markdown 的 ../tools 需指向同包 tools。
      const bytes =
        folder === "docs" && entry.name.endsWith(".md")
          ? Buffer.from(
              readFileSync(filename, "utf8").replaceAll(
                "](../tools/",
                "](tools/",
              ),
            )
          : readFileSync(filename);
      files[key] = new Uint8Array(bytes);
    }
  }
  return files;
}
const files = collect("docs", "MyPad-PCPS-Guide/");
files["MyPad-PCPS-Guide/COPYRIGHT.md"] = new Uint8Array(readFileSync("COPYRIGHT.md"));
files["MyPad-PCPS-Guide/tools/mypad-mcp.mjs"] = new Uint8Array(readFileSync("tools/mypad-mcp.mjs"));
// README 在倉庫指向 docs/；離線包已以 docs 為根目錄，調整連結才能找到同包文件。
files["MyPad-PCPS-Guide/README.md"] = new TextEncoder().encode(
  readFileSync("README.md", "utf8").replaceAll("](docs/", "]("),
);
// 與離線根目錄的說明連結一致，將公開派送腳本放入同包。
files["MyPad-PCPS-Guide/tools/Deploy-MyPad.ps1"] = new Uint8Array(
  readFileSync("tools/Deploy-MyPad.ps1"),
);
files["MyPad-PCPS-Guide/開始閱讀.txt"] = new TextEncoder().encode(
  "請先解壓縮整個資料夾。雙擊 index.html 開啟安裝網站；installation/index.html 可選擇兩套簡報。\r\n本包不含安裝程式，請使用網站中的 GitHub Release 下載連結。帳號登入與外部網站需要網路。\r\n",
);
const guide = path.join(output, `MyPad-PCPS-Guide-${version}${revision ? ".docs." + revision : ""}.zip`);
writeFileSync(guide, zipSync(files, { level: 9 }), revision ? { flag: "wx" } : undefined);
if (revision) {
  const checksum = path.basename(guide, ".zip") + ".sha256.txt";
  writeFileSync(path.join(output, checksum),
    createHash("sha256").update(readFileSync(guide)).digest("hex") + "  " + path.basename(guide) + "\n",
    { flag: "wx" });
  console.log(JSON.stringify({ version, revision, assets: [path.basename(guide), checksum] }));
  process.exit(0);
}
const assets = [
  path.join(output, 'MyPad-Update.json'),
  path.join(output, `MyPad-PCPS-Setup-${version}-x64.exe`),
  path.join(output, `MyPad-PCPS-IT-Deployment-${version}.zip`),
  guide,
];
for (const [theme, label] of [
  ["blue", "Blue"],
  ["forest", "Forest"],
]) {
  const prefix = `MyPad-PCPS-Install-${label}/`,
    deck = collect("docs/installation", prefix);
  // 保留相對資源路徑，直接 file:// 開啟；另一配色可從工具列切換。
  deck[prefix + "開始簡報.html"] = new Uint8Array(
    readFileSync(`docs/installation/${theme}.html`),
  );
  deck[prefix + "開始閱讀.txt"] = new TextEncoder().encode(
    "請先解壓縮整個資料夾，再雙擊「開始簡報.html」。\r\n方向鍵換頁、F 全螢幕、Esc 返回；目錄可跳頁，圖片可點擊放大。\r\n兩種配色內容相同，工具列可切換。教學圖片隨包提供，無須安裝或架設伺服器。\r\n下載程式、帳號登入及外部連結仍需要網路。\r\n",
  );
  const filename = path.join(output, `MyPad-PCPS-Install-Slides-${label}-${version}.zip`);
  writeFileSync(filename, zipSync(deck, { level: 9 }));
  assets.push(filename);
}
writeFileSync(
  path.join(output, "SHA256SUMS.txt"),
  assets
    .map(
      (p) =>
        createHash("sha256").update(readFileSync(p)).digest("hex") +
        "  " +
        path.basename(p),
    )
    .join("\n") + "\n",
);
writeFileSync(
  path.join(output, "assets.json"),
  JSON.stringify(
    assets.map((p) => path.basename(p)).concat("SHA256SUMS.txt"),
    null,
    2,
  ),
);
console.log(
  JSON.stringify({ version, assets: assets.map((p) => path.basename(p)) }),
);
