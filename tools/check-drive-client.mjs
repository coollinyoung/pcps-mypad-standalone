/** 維護者打包前檢查；不輸出憑證、不讀取教師資料，也不替 Google 公開資格背書。 */
import path from "node:path";
import { loadDriveClient } from "../src/server/drive-client.mjs";
const client = loadDriveClient(path.resolve("resources"));
if (!client.clientId || !client.clientSecret)
  throw Error(
    "維護者尚未提供 resources/drive-desktop.json。不可發布要求老師自行填 JSON 的安裝包。",
  );
console.log(
  "Desktop Drive configuration present; no user credentials included. Live Google acceptance remains required before publication.",
);
