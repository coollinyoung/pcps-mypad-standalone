// 這個入口彙整可在畫面外執行的共用規則。新增依賴時避免在模組載入階段直接讀取 window 或 document。
/**
 * 【繁體中文註解版】伺服器共用規則的打包入口
 * 把純 JavaScript 規則重新匯出成 MyPadCore。Windows 後端直接匯入同一份規則，確保所有寫入都經過權限與資料驗證。
 * 這裡不是網頁入口；新增伺服器需要使用的規則時，需檢查是否已從這裡匯出。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
export * from './core.js';
export * from './ai-posts.js';
export * from './ai-provider.js';
export * from './activity-schedule.js';
export * from './sticky-board.js';
export { configuredEntry } from '../hosted-entry/routing.js';
export { MAX_ALBUM_ITEMS } from './photo-album.js';
export * from './learning.js';
export * from './participation.js';
export * from './lottery.js';
export * from './word-cloud.js';
export { verifyGoogleJwt } from './crypto.js';
export { shareSnapshot } from './share-data.js';
export { copyItem } from './copying.js';
export { boardCopyInput, cloneTeachingBoard, createBlankTeachingBoard } from './board-copy.js';

export * from './co-teachers.js';

export * from './course-package.js';

export * from './classroom.js';

export * from './groups.js';

export * from './peer-review.js';
export {lessonControl} from './lesson.js';
