// 照片清單由圖庫模組引用。替換圖片須一併核對來源授權、離線打包與舊看板使用的主題代號。
/**
 * 【繁體中文註解版】內建背景照片清單
 * import 的照片會由 esbuild 轉為資料 URL，無須每次開板向圖庫網站請求。
 * 新增或替換圖片時一併更新 src/assets/backgrounds/CREDITS.txt，保留來源及授權資訊。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import coast from './assets/backgrounds/forest-coast.jpg';
import sunset from './assets/backgrounds/island-sunset.jpg';
import lake from './assets/backgrounds/alpine-lake.jpg';
import blueHorizon from './assets/backgrounds/blue-horizon.jpg';
import dawnTide from './assets/backgrounds/dawn-tide.jpg';
import aquaLight from './assets/backgrounds/aqua-light.jpg';
import pinkBreeze from './assets/backgrounds/pink-breeze.jpg';
import mistPeaks from './assets/backgrounds/mist-peaks.jpg';
import blueRidges from './assets/backgrounds/blue-ridges.jpg';
import fogPines from './assets/backgrounds/fog-pines.jpg';
import cloudSea from './assets/backgrounds/cloud-sea.jpg';
import meadowLight from './assets/backgrounds/meadow-light.jpg';
import pearlCloud from './assets/backgrounds/pearl-cloud.jpg';
import daisySky from './assets/backgrounds/daisy-sky.jpg';
import springBloom from './assets/backgrounds/spring-bloom.jpg';
import winterMoon from './assets/backgrounds/winter-moon.jpg';
import snowPine from './assets/backgrounds/snow-pine.jpg';
import sandLight from './assets/backgrounds/sand-light.jpg';
import silentTide from './assets/backgrounds/silent-tide.jpg';
import polarLights from './assets/backgrounds/polar-lights.jpg';
export const backgroundPhotos = {
  'blue-horizon': blueHorizon,
  'dawn-tide': dawnTide,
  'aqua-light': aquaLight,
  'pink-breeze': pinkBreeze,
  'mist-peaks': mistPeaks,
  'blue-ridges': blueRidges,
  'fog-pines': fogPines,
  'cloud-sea': cloudSea,
  'meadow-light': meadowLight,
  'pearl-cloud': pearlCloud,
  'daisy-sky': daisySky,
  'spring-bloom': springBloom,
  'winter-moon': winterMoon,
  'snow-pine': snowPine,
  'sand-light': sandLight,
  'silent-tide': silentTide,
  'polar-lights': polarLights,
  'forest-coast': coast,
  'island-sunset': sunset,
  'alpine-lake': lake,
};
