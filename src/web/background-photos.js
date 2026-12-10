/**
 * 【繁體中文註解版】內建背景照片清單
 * import 的照片會由 esbuild 轉為資料 URL，無須每次開板向圖庫網站請求。
 * 新增或替換圖片時一併更新 src/assets/backgrounds/CREDITS.txt，保留來源及授權資訊。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import coast from './assets/backgrounds/forest-coast.jpg';
import sunset from './assets/backgrounds/island-sunset.jpg';
import lake from './assets/backgrounds/alpine-lake.jpg';
export const backgroundPhotos = {
  'forest-coast': coast,
  'island-sunset': sunset,
  'alpine-lake': lake,
};
