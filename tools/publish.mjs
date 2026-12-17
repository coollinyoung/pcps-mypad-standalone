/**
 * 維護者發布工具。只在明確要求發布時手動執行。
 * 使用既有 Git credential helper，不記錄憑證；先草稿上傳並比對 SHA-256，最後才公開。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const version = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
).version;
const tag = "v" + version;
if (!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version)) throw Error("Invalid version");
// SemVer 的預發行標記決定 GitHub Release 類型，正式版不可沿用 beta 的 prerelease=true。
const prerelease = version.includes("-");
const draftOnly = process.argv.includes("--draft-only");
const names = JSON.parse(
  readFileSync(path.join(root, "release/assets.json"), "utf8"),
);
// 打包清單只接受發布檔名，不允許路徑逃逸或上傳任意資料。
if (
  !Array.isArray(names) ||
  names.some(
    (n) => !/^(MyPad-[A-Za-z0-9.-]+\.(exe|zip)|MyPad-Update\.json|SHA256SUMS\.txt)$/.test(n),
  )
)
  throw Error("Invalid release asset manifest");
const credentials = execFileSync("git", ["credential", "fill"], {
  cwd: root,
  input: "protocol=https\nhost=github.com\n\n",
  encoding: "utf8",
  stdio: ["pipe", "pipe", "pipe"],
  env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
});
const token = credentials
  .split("\n")
  .find((l) => l.startsWith("password="))
  ?.slice(9)
  .trim();
if (!token) throw Error("Existing Git credential unavailable");
const headers = {
  Authorization: "Bearer " + token,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "MyPad-PCPS-release",
};
const base = "https://api.github.com/repos/coollinyoung/pcps-mypad-standalone";
async function json(url, options = {}) {
  if (options.headers?.["Content-Type"] === "application/octet-stream") {
    // curl 以 stdin 設定接收既有授權；不放在命令列、檔案或輸出中。
    const file = path.join(root,"release",new URL(url).searchParams.get("name"));
    const config = ["silent", "show-error", "fail-with-body", "connect-timeout = 15", "max-time = 180",
      "request = \"POST\"", "url = " + JSON.stringify(url), "upload-file = " + JSON.stringify(file),
      ...Object.entries({...headers,...options.headers}).map(([k,v])=>"header = "+JSON.stringify(k+": "+v))].join("\n");
    try {
      return JSON.parse(execFileSync("curl.exe",["--disable","--config","-"],{
        input:config,encoding:"utf8",maxBuffer:4*1024*1024,timeout:185000,stdio:["pipe","pipe","pipe"]
      }));
    } catch { throw Error("Release upload did not complete; inspect draft assets before retrying"); }
  }
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(30000),
    headers: { ...headers, ...options.headers },
  });
  const value = await response.json();
  if (!response.ok)
    throw Error(
      "GitHub request failed " + response.status + ": " + value.message,
    );
  return value;
}
const body = (value) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(value),
});
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const head = await json(base + "/git/ref/heads/main");
if (head.object.sha !== commit)
  throw Error("Remote head differs from inspected local commit");
const pageResponse = await fetch(base + "/pages", { headers });
if (pageResponse.status === 404) {
  await json(
    base + "/pages",
    body({ source: { branch: "main", path: "/docs" } }),
  );
  console.log("Enabled GitHub Pages from main/docs.");
} else if (!pageResponse.ok)
  throw Error("Cannot inspect Pages " + pageResponse.status);
const candidates = await json(base + "/releases?per_page=20");
let release = candidates.find(item => item.tag_name === tag);
if (release && !release.draft) throw Error("Release already published");
if (release && release.target_commitish !== commit) throw Error("Draft commit differs");
if (!release) release = await json(base + "/releases", body({
  tag_name: tag, target_commitish: commit,
  name: "PCPS MyPad " + tag + (prerelease ? "｜候選版" : "｜Windows 正式版"),
  draft: true, prerelease,
  body: readFileSync(path.join(root, "docs/releases/" + tag + ".md"), "utf8")
}));
async function downloadDigest(asset, size) {
  // 草稿中的附件要從遠端讀回再比對。分段下載可以平行進行，送入雜湊計算時仍要按原始檔案的位移排序。
  const digest = createHash('sha256');
  const block = 4 * 1024 * 1024;
  let reported = -1;
  async function readRange(offset) {
    const end=Math.min(offset+block,size)-1;
    let bytes;
    for(let attempt=0;attempt<3;attempt++){
      try {
        const response=await fetch(asset.url,{
          headers:{...headers,Accept:'application/octet-stream',Range:'bytes='+offset+'-'+end},
          signal:AbortSignal.timeout(30000)
        });
        if(response.status!==206||response.headers.get('content-range')!=='bytes '+offset+'-'+end+'/'+size){
          await response.body?.cancel();
          throw Error('Unexpected download range for '+asset.name);
        }
        bytes=Buffer.from(await response.arrayBuffer());
        if(bytes.length!==end-offset+1)throw Error('Truncated download range');
        break;
      }catch(error){if(attempt===2)throw error;}
    }
    return bytes;
  }
  // 每批最多並行四段；仍按原始順序計算整個檔案的雜湊，避免大包逐段等待。
  // 所有分段均須符合 Content-Range 與長度，任何失敗都中止公開發布。
  for(let offset=0;offset<size;offset+=block*4){
    const offsets=Array.from({length:4},(_,i)=>offset+i*block).filter(n=>n<size);
    const ranges=await Promise.all(offsets.map(readRange));
    for(const bytes of ranges)digest.update(bytes);
    const completed=Math.min(offset+block*4,size);
    const progress=Math.floor(completed/size*4);
    if(progress>reported){reported=progress;console.log('Download verification '+Math.round(completed/size*100)+'%: '+asset.name);}
  }
  return digest.digest('hex');
}
const assets = [];
for (const name of names) {
  const bytes = readFileSync(path.join(root, "release", name));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  let asset = release.assets?.find((a) => a.name === name);
  if (!asset) {
    console.log("Uploading " + name + " (" + bytes.length + " bytes)");
    asset = await json(
      release.upload_url.replace(/\{.*$/, "") +
        "?name=" +
        encodeURIComponent(name),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(bytes.length),
        },
        body: bytes,
      },
    );
  }
  const verified = await downloadDigest(asset, bytes.length);
  if (verified !== sha256)
    throw Error("Release asset checksum mismatch: " + name);
  assets.push({
    name,
    bytes: bytes.length,
    sha256,
    url: asset.browser_download_url,
  });
  console.log("Verified download SHA-256: " + name);
}
// 可先準備並核對草稿資產；Google 正式用戶端與真人驗收尚未完成時不得公開下載。
if (draftOnly) {
  writeFileSync(path.join(root, "artifacts/release-draft.json"), JSON.stringify({
    commit, tag, draft: true, assets,
  }, null, 2));
  console.log(JSON.stringify({ tag, draft: true, verifiedAssets: assets.length }));
  process.exit(0);
}
release = await json(base + "/releases/" + release.id, {
  ...body({ draft: false, prerelease, make_latest: prerelease ? "false" : "true" }),
  method: "PATCH",
});
// 草稿中的 browser_download_url 使用 untagged 臨時路徑；發布後必須採用正式標籤網址。
for (const asset of assets) {
  const published = release.assets.find((item) => item.name === asset.name);
  if (!published) throw Error("Published asset missing: " + asset.name);
  asset.url = published.browser_download_url;
  const publicResponse = await fetch(asset.url, { method: "HEAD" });
  if (
    !publicResponse.ok ||
    Number(publicResponse.headers.get("content-length")) !== asset.bytes
  )
    throw Error("Anonymous download not yet available: " + asset.name);
}
await json(base, {
  ...body({
    description:
      "Windows 11 新北教育帳號專用共學牆：SQLite、校園網路、資訊組派送與獨立安裝程式。",
    homepage: "https://coollinyoung.github.io/pcps-mypad-standalone/",
  }),
  method: "PATCH",
});
writeFileSync(
  path.join(root, "artifacts/publication.json"),
  JSON.stringify(
    {
      commit,
      release: release.html_url,
      prerelease: release.prerelease,
      assets,
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    published: release.html_url,
    prerelease: release.prerelease,
    assets: assets.length,
  }),
);
