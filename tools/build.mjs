/** 建置 Windows 版瀏覽器資源；所有 PDF 字型與解析器隨安裝程式提供。 */
import { build } from "esbuild";
import {
  readFile,
  writeFile,
  mkdir,
  copyFile,
  readdir,
} from "node:fs/promises";
import path from "node:path";
import { zipSync } from "fflate";
const root = path.resolve(import.meta.dirname, ".."),
  dist = path.join(root, "dist");
await mkdir(dist, { recursive: true });
// PDF 解析執行緒、字元對照表與字型要來自同一套 pdfjs-dist。瀏覽器會從建置檔解出它們，校內網路無須另外下載。
const pdf = {
  "worker.mjs": new Uint8Array(
    await readFile(
      path.join(
        root,
        "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
      ),
    ),
  ),
};
for (const folder of ["cmaps", "standard_fonts", "wasm"])
  for (const file of await readdir(
    path.join(root, "node_modules/pdfjs-dist", folder),
  ))
    pdf[folder + "/" + file] = new Uint8Array(
      await readFile(path.join(root, "node_modules/pdfjs-dist", folder, file)),
    );
const pdfData = Buffer.from(zipSync(pdf, { level: 9 })).toString("base64");
const client = await build({
  entryPoints: [path.join(root, "src/web/client.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  loader: { ".jpg": "dataurl" },
  write: false,
  minify: true,
  metafile: true,
});
// 新北專用版不應將移除的 Firebase／Classroom 客戶端打包進程式。
if (
  Object.keys(client.metafile.inputs).some((file) =>
    /@firebase\/|firebase-client|classroom-client/.test(file),
  )
)
  throw Error("Unexpected Firebase service included in browser bundle");
const css = (
  await Promise.all(
    ["styles.css", "post-viewer.css", "reactions.css", "teacher-home.css"].map(
      (file) => readFile(path.join(root, "src/web", file), "utf8"),
    ),
  )
).join("\n");
let html = await readFile(path.join(root, "src/web/Index.html"), "utf8");
// 把程式內嵌到 HTML 時需處理結束標籤，避免字串裡的內容提前關閉腳本。使用函式回傳內容也能原樣保留取代字串中的特殊符號。
html = html
  .replace("/*MYPAD_STYLES*/", css)
  .replace("/*MYPAD_CLIENT*/", () =>
    (
      "globalThis.MYPAD_PDF_DATA=" +
      JSON.stringify(pdfData) +
      ";\n" +
      client.outputFiles[0].text
    ).replace(/<\/script/gi, "<\\/script"),
  );
await writeFile(path.join(dist, "index.html"), html);
await mkdir(path.join(root, "licenses"), { recursive: true });
for (const [pkg, file] of [
  ["pdfjs-dist", "LICENSE"],
  ["node-forge", "LICENSE"],
  ["qrcode", "license"],
  ["fflate", "LICENSE"],
  ["yazl", "LICENSE"],
  ["yauzl", "LICENSE"],
  ["openid", "LICENSE"],
  ["pptxgenjs", "LICENSE"],
  ["jszip", "LICENSE.markdown"],
])
  await copyFile(
    path.join(root, "node_modules", pkg, file),
    path.join(root, "licenses", pkg + ".txt"),
  );
console.log(
  "Built Windows browser application (" + Buffer.byteLength(html) + " bytes).",
);
