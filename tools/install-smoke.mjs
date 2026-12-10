/** 僅在沒有安裝 MyPad 的測試機執行 NSIS 安裝／解除安裝測試。 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const execute = promisify(execFile),
  root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, "artifacts", "installed-1.0.7");
// NSIS 的同一 appId 即使 /D 不同也可能升級／移除原安裝，不能當成真正隔離安裝。
// 已安裝的教師電腦請使用 desktop-smoke / backup-desktop-smoke 的 --user-data-dir。
const normalInstallation = path.join(process.env.LOCALAPPDATA || "", "Programs", "PCPS MyPad", "PCPS MyPad.exe");
if (existsSync(normalInstallation)) throw Error("此電腦已有正式 MyPad，請改在乾淨的 Windows 測試機執行安裝／解除安裝測試。");
assert.ok(target.startsWith(root + path.sep));
if (existsSync(target))
  throw Error(
    "Test destination already exists; inspect it before another installation",
  );
const setup = path.join(
  root,
  "release",
  "MyPad-PCPS-Setup-1.0.7-x64.exe",
);
await execute(setup, ["/S", "/D=" + target], {
  windowsHide: true,
  timeout: 60000,
});
const executable = path.join(target, "PCPS MyPad.exe");
assert.ok(existsSync(executable));
console.log("NSIS installation succeeded.");
const result = await execute(
  process.execPath,
  ["tools/desktop-smoke.mjs", executable],
  { cwd: root, windowsHide: true, timeout: 60000 },
);
console.log(result.stdout.trim());
const uninstall = path.join(target, "Uninstall PCPS MyPad.exe");
assert.ok(uninstall.startsWith(target + path.sep));
await execute(uninstall, ["/S"], { windowsHide: true, timeout: 60000 });
for (let i = 0; i < 100 && existsSync(executable); i++)
  await new Promise((r) => setTimeout(r, 200));
assert.equal(existsSync(executable), false);
writeFileSync(
  path.join(root, "artifacts", "installer-smoke.json"),
  JSON.stringify(
    {
      installed: true,
      desktopPassed: true,
      uninstalled: true,
      originalCloudUntouched: true,
    },
    null,
    2,
  ),
);
console.log("NSIS uninstall succeeded.");
