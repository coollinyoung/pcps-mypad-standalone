import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("ACT-05 板橋版抽籤說明可離線查閱同版驗收，舊本機版紀錄只供追溯", () => {
  const doc = new URL("../docs/LOTTERY-ROSTER.md", import.meta.url);
  const guide = readFileSync(doc, "utf8");
  const link = guide.match(/\[板橋國小版抽籤驗收紀錄\]\((releases\/[^)]+)\)/);
  assert.ok(link, "抽籤驗收紀錄需使用相對路徑");
  const proof = JSON.parse(readFileSync(new URL(link[1], doc), "utf8"));
  assert.equal(proof.edition, "MyPad 板橋國小版");
  assert.equal(proof.requirement, "ACT-05");
  assert.ok(guide.includes(proof.edition.replace("MyPad ", "") + " v" + proof.version));
  assert.ok(link[1].startsWith("releases/v" + proof.version + "-"));
  assert.ok(proof.checks.length > 0);
  assert.equal(proof.passed, proof.checks.length);
  assert.equal(proof.failed, 0);
  assert.ok(!guide.includes("](releases/v1.0.8-beta.3-validation.json)"));
  assert.ok(guide.includes("https://github.com/coollinyoung/mypad-standalone/blob/main/docs/releases/v1.0.8-beta.3-validation.json"));
});
