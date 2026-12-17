// 命令列入口與 Electron 共用 server.mjs。排查資料差異時，先確認實際傳入的目錄及連接埠。
/** 開發用入口，首次擁有者由原生管理程式建立。 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./server.mjs";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const service = await startServer({
  directory: path.join(root, "data"),
  dist: path.join(root, "dist"),
  host: "127.0.0.1",
});
console.log("MyPad 開發入口：" + service.localUrl);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    await service.close();
    process.exit(0);
  });
