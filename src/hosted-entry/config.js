/**
 * 【繁體中文註解版】共用入口的執行設定
 * 由目前網址推導目標部署，而非寫死某位老師的部署 ID。
 * 這是公開設定，不可放入 client secret 或 OAuth access token。
 * 閱讀索引：README.md、docs/READING-GUIDE.md；本版保留 v0.2.66 的應用程式行為。
 */
// Shared entry: each teacher's public deployment ID selects their own Apps Script.
// OAuth secrets, Picker keys and Drive IDs never belong in this file.
import { resolveEntry } from './routing.js';
/**
 * entryConfig：取得此入口的部署設定，允許通用入口以 deployment 參數識別老師。
 */
export function entryConfig(location) {
  return resolveEntry(location);
}
