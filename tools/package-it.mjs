/** 資訊組派送包：只收錄同版安裝檔及公開文件，絕不收集教師資料目錄。 */
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto";
import yazl from "yazl";

const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
// 候選驗收可指定獨立輸出位置，不取代既有正式發布檔案。
const output = path.resolve(process.argv[2] || "release");
fs.mkdirSync(output, { recursive: true });
const installer = `MyPad-PCPS-Setup-${version}-x64.exe`;
const filename = `MyPad-PCPS-IT-Deployment-${version}.zip`;
const prefix = `MyPad-PCPS-${version}/`;
const files = [
  [path.join(output, installer), installer],
  ["src/desktop/help.html", "先讀我.html"],
  ["README.md", "README.md"],
  ...["WORKSHOP-C.html","SDD-CLASSROOM-C.md","WORKSHOP-B.html","SDD-CLASSROOM-B01-B06.md","SDD-CLASSROOM-A01-A08.md","SDD-NET-07.md","AI-LESSON.md","MyPad-AI-Lesson.html","課例範例.json","MyPad-Teacher-Workshop.pptx"].map(n => ["docs/"+n,"docs/"+n]),
  ["docs/privacy.html", "docs/privacy.html"],
  ["docs/site.css", "docs/site.css"],
  ["docs/index.html", "docs/index.html"],
  ...[
    "docs/MyPad-AI-API.html",
    "docs/MyPad-AI-API.pdf",
    "docs/installation/blue.html",
    "docs/installation/forest.html",
    "docs/installation/index.html",
    "docs/installation/deck.css",
    "docs/installation/assets/guide-qr.png",
    "docs/installation/assets/guide-qr.svg",
    "docs/terms.html",
  ].map((file) => [file, file]),
  ["docs/CO-TEACHING-DRIVE.md", "docs/CO-TEACHING-DRIVE.md"],
  ["docs/LOTTERY-ROSTER.md", "docs/LOTTERY-ROSTER.md"],
  ["docs/releases/v1.0.70-docs-r2-lottery-validation.json", "docs/releases/v1.0.70-docs-r2-lottery-validation.json"],
  ["docs/installation/assets/login-flow.png", "docs/installation/assets/login-flow.png"],
  ["COPYRIGHT.md", "COPYRIGHT.md"],
  ["docs/AI-ASSISTANT.md", "docs/AI-ASSISTANT.md"],
  ["tools/mypad-mcp.mjs", "tools/mypad-mcp.mjs"],
  ["docs/BOARD-LAYOUTS.md", "docs/BOARD-LAYOUTS.md"],
  ["docs/BACKGROUND-GALLERY.md", "docs/BACKGROUND-GALLERY.md"],
  ["docs/POST-TIME.md", "docs/POST-TIME.md"],
  [`docs/FINAL-DELIVERY-v${version}.md`, `docs/FINAL-DELIVERY-v${version}.md`],
  ["tools/Deploy-MyPad.ps1", "tools/Deploy-MyPad.ps1"],
  ...[
    "INSTALL",
    "SECTION-VISIBILITY",
    "STUDENT-HOME",
    "ONLINE-UPDATE",
    "HTTPS",
    "BOARD-HEADER-BACKGROUND",
    "LOGIN-DIAGNOSTICS",
    "INSTALL-LIFECYCLE",
    "SCHOOL-DEPLOYMENT",
    "NTPC-LOGIN",
    "VALIDATION",
    "NTPC-ONLY-VALIDATION",
    "POST-PREVIEWS-ZOOM-QR",
    "TEACHER-GOOGLE-DRIVE",
    "TEACHER-COURSE-TRANSFER",
    "COURSE-PRESENTATIONS",
    "DRIVE-PUBLISHER",
    "GOOGLE-PROJECT-AUDIT",
    "ARCHITECTURE",
    "PRIVACY",
    "TEACHER-DELETION",
    "TEST-STUDENTS",
    "STICKY-SHARING",
    "FINAL-DELIVERY-ALL",
    "SAFARI",
  ].map((n) => [`docs/${n}.md`, `docs/${n}.md`]),
  [`docs/releases/v${version}.md`, `docs/releases/v${version}.md`],
  [`docs/releases/v${version}-validation.json`, `docs/releases/v${version}-validation.json`],
];
const hash = (data) => createHash("sha256").update(data).digest("hex");
const checksums =
  files
    .map(([file, name]) => hash(fs.readFileSync(file)) + "  " + name)
    .join("\n") + "\n";
const zip = new yazl.ZipFile();
zip.on("error", (error) => zip.outputStream.destroy(error));
const temporary = path.join(output, `${filename}.${Date.now()}.partial`);
const writing = pipeline(
  zip.outputStream,
  fs.createWriteStream(temporary, { flags: "wx" }),
);
for (const [file, relative] of files) zip.addFile(file, prefix + relative);
zip.addBuffer(Buffer.from(checksums), prefix + "SHA256SUMS.txt");
zip.end();
await writing;
fs.renameSync(temporary, path.join(output, filename));
console.log(
  JSON.stringify({
    file: filename,
    entries: files.length + 1,
    sha256: hash(fs.readFileSync(path.join(output, filename))),
  }),
);
