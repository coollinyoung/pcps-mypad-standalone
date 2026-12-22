// 發布前固定執行。使用合成帳號與隔離資料，WebKit 模擬不代表真機授權或相機驗收。
import { spawnSync } from "node:child_process";
import { devices } from "playwright";
const [pattern, ...files] = ["browser: NTPC owner|browser: simulated NTPC student|browser: teacher home,|browser: private PDF|browser: student whiteboard|browser: teacher changes word cloud|COL-07|COL-02", "test/ntpc-ui.test.mjs", "test/ui.test.mjs"];
const models = ["iPhone SE", "iPhone 13 Mini", "iPhone 15", "iPhone 15 Pro Max", "iPhone 15 landscape"];
for (const model of models) {
  if (!devices[model]?.hasTouch) throw new Error(model);
  console.log("WebKit", model, devices[model].viewport);
  const run = spawnSync(process.execPath, ["--test", "--test-concurrency=1","--test-reporter=spec","--test-name-pattern="+pattern,...files],
    { windowsHide:true, timeout:300000, encoding:"utf8", env:{...process.env,MYPAD_IPHONE:model} });
  process.stdout.write(run.stdout || "");
  process.stderr.write(run.stderr || "");
  if (run.error || run.status !== 0 || !/ℹ pass 11\b/.test(run.stdout) || !/ℹ fail 0\b/.test(run.stdout)) process.exitCode = 1;
}
