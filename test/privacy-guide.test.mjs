import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const doc = name => readFileSync(new URL("../docs/" + name, import.meta.url), "utf8");

test("NET-01、NET-02 隱私權兩種格式一致，說明公開 DNS、換卡、停板及續期", () => {
  const md = doc("PRIVACY.md");
  const page = doc("privacy.html");
  const title = "看板連線與公開資料";
  const section = md.split("## " + title)[1].split("## Google Drive")[0];
  const html = page.split("<h2>" + title + "</h2>")[1].split("<h2>收集哪些資料")[0];
  const normalize = s => s.replace(/\s+/g, " ").trim();
  const plainText = section.replace(/^## |^- |\*\*/gm, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  assert.equal(normalize(html.replace(/<[^>]+>/g, "")), normalize(plainText));
  for (const term of ["公網 IPv4", "私有 IPv4", "dynv6 公開 DNS", "Let’s Encrypt",
      "停止看板", "重掃", "自動續期", "取消等待"]) {
    assert.ok(section.includes(term), term);
  }
  for (const name of ["PRIVACY.md", "privacy.html", "HTTPS.md", "SAFARI.md", "SCHOOL-DEPLOYMENT.md", "index.html"]) {
    assert.doesNotMatch(doc(name), /切回原\s*IP|選用校內專屬網址|核對並信任憑證|匯出公開憑證|派送該主機的公開根憑證/, name);
  }
});
