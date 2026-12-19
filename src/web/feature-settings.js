// 介面標籤可以調整，但設定鍵會寫入既有看板。擴充功能開關時還要在共用規則中處理舊資料缺少該鍵的情形。
/**
 * 【繁體中文註解版】功能名稱、預設值及開關的共用定義
 * 集中列出留言、按讚、投票、檔案、白板等功能鍵。前端依設定顯示控制，服務端依相同鍵決定是否接受操作。
 * 新增功能時須同時補上設定介面、伺服器權限與實際寫入檢查；只隱藏按鈕不構成限制。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Shared vocabulary for persisted board switches and the teacher settings UI.
export const FEATURE_GROUPS = {
  publishing: "投稿與素材",
  interaction: "課堂互動",
  activities: "教學活動",
};
export const FEATURES = [
  {key:'teacherMedia', label:'教師上傳影音', group:'publishing', icon:'▶', hint:'授課及協同教師可在貼文加入 MP4、MP3。'},
  {key:'studentMedia', label:'學生上傳影音', group:'publishing', icon:'♫', hint:'仍需符合投稿、檔案上傳與分組規則。'},
  {key:'studentMediaDownload', label:'學生下載影音', group:'publishing', icon:'↓', hint:'關閉時學生仍可播放，不提供下載按鈕。'},
  {
    key: "posting",
    label: "學生投稿",
    group: "publishing",
    icon: "＋",
    hint: "關閉時暫停學生新增、修改、還原及複製貼文；老師仍可備課。",
    id: "lockButton",
  },
  {
    key: "moderation",
    label: "學生貼文需審核",
    group: "publishing",
    icon: "✓",
    hint: "關閉後新投稿直接發布；既有待審貼文仍須個別核准。",
    id: "moderationToggle",
  },
  {
    key: "uploads",
    label: "檔案、相機與相片集",
    group: "publishing",
    icon: "▧",
    hint: "控制新增上傳、拍照與相片集照片；既有附件仍可開啟。",
  },
  {
    key: "links",
    label: "貼文連結與 YouTube",
    group: "publishing",
    icon: "↗",
    hint: "控制新增或更換貼文連結；既有連結仍可觀看。",
  },
  {
    key: "comments",
    label: "留言與回覆",
    group: "interaction",
    icon: "☷",
    hint: "關閉時停止新增、回覆與修改留言，保留既有討論。",
    id: "commentsToggle",
  },
  {
    key: "likes",
    label: "貼文與留言表情",
    group: "interaction",
    icon: "♡",
    hint: "開放讚、暖心、加油與大笑；關閉時暫停選擇、更換及取消表情，保留原有紀錄。",
    id: "likesToggle",
  },
  {
    key: "polls",
    label: "投票",
    group: "interaction",
    icon: "▥",
    hint: "關閉時停止建立、修改投票與投票作答，保留原有結果。",
    id: "pollsToggle",
  },
  {
    key: "whiteboard",
    label: "便利貼白板",
    group: "activities",
    icon: "▱",
    hint: "關閉時白板變成唯讀，不能新增、編輯、移動或縮放便利貼。",
  },
  {
    key: 'sketchBoard',
    label: '共作白板',
    group: 'activities',
    icon: '✎',
    hint: '僅授課教師可切換。開啟後，從「畫筆」建立白板貼文並指定共作範圍。關閉後仍可點開舊作品檢視，無法新增白板或修改筆跡。',
  },
  {
    key: 'stickyCollaboration',
    label: '多人共貼便利貼',
    group: 'activities',
    icon: '▦',
    hint: '開放同組成員一起貼。關閉後，只有教師及有欄位投稿權的貼文作者可貼。也能在個別白板關閉。',
  },
  {
    key: "wordCloud",
    label: "文字雲",
    group: "activities",
    icon: "☁",
    hint: "關閉時暫停填答與活動管理；題目、答案及統計仍可查看。",
  },
  {
    key: "peerReview",
    label: "指定同儕互評",
    group: "activities",
    icon: "☷",
    hint: "教師指派個人或小組評論作品；關閉時暫停建立活動與填寫回饋，保留既有任務。",
  },
  {
    key: "lottery",
    label: "老師抽籤",
    group: "activities",
    icon: "✦",
    hint: "關閉時暫停抽籤與名單調整，已保存的名單與紀錄保留。",
  },
];
export const FEATURE_KEYS = FEATURES.map((f) => f.key);
export const FEATURE_NAMES = Object.fromEntries(
  FEATURES.map((f) => [f.key, f.label]),
);
export const enabledFeature = (board, key) =>
  key === 'sketchBoard' ? board?.settings?.[key] === true : board?.settings?.[key] !== false;
