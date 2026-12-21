/**
 * 【繁體中文註解版】背景主題資料驗證與 CSS 表示
 * 只接受程式定義的背景類型與參數，將資料轉成可重現的色彩、圖樣或漸層。
 * 自訂照片在資料中以附件引用表示；背景資料不能成為注入任意 CSS 或網址的通道。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { VIVID, vividInk } from './vivid-colors.js';
import { ART_BACKGROUNDS } from './background-art.js';

// 僅儲存已知版面代號。沒有版面設定的舊看板保留原有欄位排列。
export const BOARD_LAYOUTS = ['columns', 'wall', 'table', 'timeline', 'map'];
export function normalizeBoardLayout(value) {
  return BOARD_LAYOUTS.includes(value) ? value : null;
}

// 看板只保存字型代號，實際顯示由本機字型與 CSS 候補順序決定。
export const BOARD_FONTS = ['default', 'hei', 'ming', 'kai'];
export function normalizeBoardFont(value) {
  return BOARD_FONTS.includes(value) ? value : null;
}

export const BACKGROUND_CATEGORIES = [
  { id: 'solid', name: '純色' },
  { id: 'gradient', name: '漸層' },
  { id: 'texture', name: '紋理' },
  { id: 'photo', name: '照片' },
  { id: 'art', name: '插畫' },
  { id: 'upload', name: '自訂' },
];

// 每列由淺入深。同一色系放在一起，舊版預設色仍能依色碼找到。
export const SOLID_BACKGROUNDS = [
  { name: '雪白', color: '#f9fbfb' },
  { name: '銀灰', color: '#cbd2d6' },
  { name: '石墨灰', color: '#3b4149' },
  { name: '奶油白', color: '#fff9ed' },
  { name: '燕麥', color: '#d8c3ab' },
  { name: '可可', color: '#604b43' },
  { name: '玫瑰粉', color: '#f4dce2' },
  { name: '珊瑚', color: '#ee8986' },
  { name: '磚紅', color: '#a4413d' },
  { name: '杏仁', color: '#ffe4c3' },
  { name: '柑橘', color: '#f9a34b' },
  { name: '陶土', color: '#b6582d' },
  { name: '香草', color: '#fff8c3' },
  { name: '暖陽黃', color: '#f8dc99' },
  { name: '芥黃', color: '#cea238' },
  { name: '青檸', color: '#f0f5c5' },
  { name: '嫩芽', color: '#bfd96a' },
  { name: '橄欖', color: '#6c7338' },
  { name: '鼠尾草', color: '#d6e5d6' },
  { name: '草甸', color: '#82b678' },
  { name: '松葉', color: '#345b43' },
  { name: '水薄荷', color: '#d5f4e8' },
  { name: '翡翠', color: '#6bc5a7' },
  { name: '孔雀綠', color: '#146459' },
  { name: '淺水灣', color: '#d1eff1' },
  { name: '碧湖', color: '#60b2c1' },
  { name: '深海藍', color: '#24475b' },
  { name: '晴空藍', color: '#d5e7f5' },
  { name: '矢車菊', color: '#76a8ed' },
  { name: '群青', color: '#244990' },
  { name: '月白', color: '#e3e7fc' },
  { name: '鳶尾', color: '#929de0' },
  { name: '午夜藍', color: '#313961' },
  { name: '霧紫', color: '#e2dcf1' },
  { name: '紫藤', color: '#b398d9' },
  { name: '茄紫', color: '#604784' },
  { name: '丁香', color: '#f2dbf1' },
  { name: '蘭花', color: '#d992c9' },
  { name: '桑椹', color: '#823e75' },
  { name: '櫻花', color: '#ffe0ec' },
  { name: '覆盆莓', color: '#ef8bb1' },
  { name: '酒紅', color: '#923354' },
  ...VIVID.map(({ name, color }) => ({ name, color, vivid: true })),
];
export const TEXTURE_BACKGROUNDS = [
  {
    id: 'dots',
    name: '點點紙',
    color: '#fbf3df',
    image: 'radial-gradient(#bba77a 1.5px,transparent 1.5px)',
    size: '20px 20px',
  },
  {
    id: 'grid',
    name: '方格紙',
    color: '#edf4ed',
    image:
      'linear-gradient(#b9ceba66 1px,transparent 1px),linear-gradient(90deg,#b9ceba66 1px,transparent 1px)',
    size: '28px 28px',
  },
  {
    id: 'linen',
    name: '亞麻布',
    color: '#eae2d3',
    image:
      'repeating-linear-gradient(0deg,#fff6 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,#9e8d721f 0 1px,transparent 1px 4px)',
    size: 'auto',
  },
  {
    id: 'stripes',
    name: '斜紋',
    color: '#e8e4f1',
    image: 'repeating-linear-gradient(135deg,#fff4 0 10px,transparent 10px 20px)',
    size: 'auto',
  },
  {
    id: 'notebook',
    name: '筆記紙',
    color: '#f8faf5',
    image: 'repeating-linear-gradient(0deg,transparent 0 29px,#9dbccc66 29px 30px)',
    size: 'auto',
  },
  {
    id: 'confetti',
    name: '彩色圓點',
    color: '#f9eee2',
    image:
      'radial-gradient(#a6bdc999 2px,transparent 2px),radial-gradient(#d8ae9d99 3px,transparent 3px)',
    size: '40px 40px,65px 65px',
  },
  {
    id: 'gingham', name: '湖綠格紋', color: '#cce9e0',
    image: 'linear-gradient(90deg,#46968724 50%,transparent 50%),linear-gradient(#46968724 50%,transparent 50%)',
    size: '36px 36px',
  },
  {
    id: 'wood', name: '白橡木', color: '#ead2b2',
    image: 'repeating-linear-gradient(91deg,#9965240e 0 1px,transparent 2px 10px),repeating-linear-gradient(89deg,#fff3 0 2px,transparent 4px 15px)',
    size: 'auto',
  },
  {
    id: 'blueprint', name: '藍圖', color: '#294f74', dark: true,
    image: 'linear-gradient(#d5ecff24 1px,transparent 1px),linear-gradient(90deg,#d5ecff24 1px,transparent 1px)',
    size: '24px 24px',
  },
  {
    id: 'chalk', name: '黑板', color: '#26534d', dark: true,
    image: 'repeating-linear-gradient(8deg,#fff1 0 1px,transparent 1px 7px),repeating-linear-gradient(-12deg,#1b39391a 0 2px,transparent 2px 10px)',
    size: 'auto',
  },
  {
    id: 'fans', name: '青海波', color: '#c6e4ed',
    image: 'radial-gradient(circle at 50% 100%,transparent 8px,#ffffff70 8px 10px,transparent 10px 16px,#ffffff70 16px 18px,transparent 18px)',
    size: '36px 18px',
  },
  {
    id: 'honey', name: '蜂蜜小磚', color: '#fbe7b6',
    image: 'conic-gradient(from 30deg,#fff3 60deg,transparent 60deg 180deg,#cb902212 180deg 240deg,transparent 240deg)',
    size: '42px 24px',
  },
  {
    id: 'checkers', name: '奶茶棋盤', color: '#f6eddf',
    image: 'conic-gradient(#dec29b42 25%,transparent 0 50%,#dec29b42 0 75%,transparent 0)',
    size: '44px 44px',
  },
  {
    id: 'plaid', name: '櫻桃格紋', color: '#f7dedd',
    image: 'repeating-linear-gradient(45deg,#fff5 0 9px,transparent 9px 23px),repeating-linear-gradient(-45deg,#ca858530 0 9px,transparent 9px 23px)',
    size: 'auto',
  },
  {
    id: 'ink-dots', name: '夜空星點', color: '#303758', dark: true,
    image: 'radial-gradient(#e0d8f49c 1px,transparent 1.6px)',
    size: '18px 18px',
  },
  {
    id: 'corduroy', name: '藍色燈芯絨', color: '#738fa5',
    image: 'repeating-linear-gradient(90deg,#2139492e 0 1px,#ffffff1a 2px 5px,transparent 6px 9px)',
    size: 'auto',
  },
  {
    id: 'cross-stitch', name: '紫丁香十字繡', color: '#eae4f5',
    image: 'linear-gradient(90deg,transparent 45%,#aa96cc55 45% 55%,transparent 55%),linear-gradient(transparent 45%,#aa96cc55 45% 55%,transparent 55%)',
    size: '21px 21px',
  },
  {
    id: 'rings', name: '水紋', color: '#b2d7da',
    image: 'radial-gradient(circle,transparent 11px,#ffffff5c 11px 13px,transparent 13px 22px,#ffffff5c 22px 24px,transparent 24px)',
    size: '56px 56px',
  },
];
export const GRADIENT_BACKGROUNDS = [
  { id: 'sunrise', name: '晨曦', image: 'linear-gradient(135deg,#ffd6b5,#ffeaa7 55%,#fff2cf)' },
  { id: 'ocean', name: '海天', image: 'linear-gradient(135deg,#c7e8f3,#a8d8dc 50%,#dcecc4)' },
  { id: 'lavender', name: '薰衣草', image: 'linear-gradient(135deg,#d2d7f5,#e9d8ef 55%,#f9dce3)' },
  { id: 'mint', name: '薄荷', image: 'linear-gradient(135deg,#b8d8c4,#e2efcb 55%,#fff4cd)' },
  { id: 'dusk', dark: true, name: '暮色', image: 'linear-gradient(135deg,#34496c,#7c6d9f 55%,#e6a6a1)' },
  { id: 'peach', name: '蜜桃', image: 'linear-gradient(135deg,#f5c4ce,#f9d0af 55%,#f8e6bb)' },
  { id: 'shell', name: '貝殼粉', image: 'radial-gradient(ellipse at 88% 16%,#fff9de,transparent 62%),linear-gradient(35deg,#ffaeae,#fad7ec 68%,#c1c4fb)' },
  { id: 'citrus', name: '橙花', image: 'radial-gradient(ellipse at 24% 86%,#ffe994,transparent 58%),linear-gradient(115deg,#ffc3a8,#e9b2ba)' },
  { id: 'sorbet', name: '檸檬冰', image: 'radial-gradient(ellipse at 80% 90%,#fff8a3,transparent 59%),linear-gradient(155deg,#c2eece,#eef9da)' },
  { id: 'spring-mist', name: '春霧', image: 'radial-gradient(ellipse at 50% 10%,#fffbe4,transparent 60%),linear-gradient(130deg,#9ad7b9,#c0ebea)' },
  { id: 'glacier', name: '冰河', image: 'radial-gradient(ellipse at 15% 90%,#c2f6f3,transparent 60%),linear-gradient(140deg,#b2dcff,#cbd3fc)' },
  { id: 'lilac', name: '丁香花園', image: 'radial-gradient(ellipse at 15% 48%,#f8d0e9,transparent 54%),linear-gradient(140deg,#d4bced,#b2deef)' },
  { id: 'lagoon', name: '潟湖', dark: true, image: 'radial-gradient(ellipse at 76% 86%,#46ac9b,transparent 62%),linear-gradient(125deg,#1f476b,#126574)' },
  { id: 'evergreen', name: '常青', dark: true, image: 'radial-gradient(ellipse at 88% 82%,#a3b95c,transparent 63%),linear-gradient(120deg,#1c503f,#357961)' },
  { id: 'northern-night', name: '極夜', dark: true, image: 'radial-gradient(ellipse at 64% 105%,#378d9e,transparent 55%),linear-gradient(135deg,#1e274c,#344f8a)' },
  { id: 'stardust', name: '星塵', dark: true, image: 'radial-gradient(ellipse at 80% 30%,#8c72bc,transparent 54%),linear-gradient(150deg,#423464,#526eaa)' },
  { id: 'orchid', name: '夜蘭', dark: true, image: 'radial-gradient(ellipse at 80% 95%,#c0719f,transparent 66%),linear-gradient(130deg,#422b60,#793872)' },
  { id: 'maple', name: '紅楓', dark: true, image: 'radial-gradient(ellipse at 75% 92%,#ed9c68,transparent 56%),linear-gradient(120deg,#73364b,#b54f48)' },
  // 鮮豔漸層在所有色段使用同一種對比字色。僅儲存預設代號。
  { id: 'pop-sunset', vivid: true, name: '蜜桃日落', image: 'linear-gradient(125deg,#ff608c,#ff9128 54%,#ffdc15)' },
  { id: 'pop-lime', vivid: true, name: '青檸蘇打', image: 'linear-gradient(130deg,#ffe41b,#92ef39 54%,#12df9c)' },
  { id: 'pop-bay', vivid: true, name: '南島晴空', image: 'linear-gradient(125deg,#13e7a5,#0ddcea 48%,#30abff)' },
  { id: 'pop-space', vivid: true, dark: true, name: '星際藍紫', image: 'linear-gradient(128deg,#003cc5,#5730da 52%,#9414ba)' },
  { id: 'pop-plum', vivid: true, dark: true, name: '莓果花火', image: 'linear-gradient(120deg,#6111b8,#af087e 55%,#c60946)' },
  { id: 'pop-deep', vivid: true, dark: true, name: '深海極光', image: 'linear-gradient(120deg,#3325c4,#0043b4 50%,#006c73)' },
];
export const PHOTO_BACKGROUNDS = [
  {
    id: 'blue-horizon', name: '藍色海平線', dark: false,
    author: "Thomas Vimare",
    source: 'https://unsplash.com/photos/body-of-water-under-blue-and-white-sky-at-daytime-IZ01rjX0XQA',
  },
  {
    id: 'dawn-tide', name: '晨曦微潮', dark: false,
    author: "Conservation Commons",
    source: 'https://unsplash.com/photos/white-clouds-and-blue-sky-during-daytime-3t1fGjj1xD8',
  },
  {
    id: 'aqua-light', name: '水光', dark: false,
    author: "Tomi Saputra",
    source: 'https://unsplash.com/photos/rippling-clear-blue-water-surface-with-sunlight-reflections-Ai04joG_ox8',
  },
  {
    id: 'pink-breeze', name: '粉霞', dark: false,
    author: "Max van den Oetelaar",
    source: 'https://unsplash.com/photos/a-group-of-clouds-in-the-sky--T3urjuCyMg',
  },
  {
    id: 'mist-peaks', name: '雲嶺', dark: false,
    author: "Alessio Soggetti",
    source: 'https://unsplash.com/photos/mountains-covered-with-fogs-gdE-5Oui1Y0',
  },
  {
    id: 'blue-ridges', name: '藍山層疊', dark: false,
    author: "Alessio Soggetti",
    source: 'https://unsplash.com/photos/view-of-mountain-PdGBci-4jR8',
  },
  {
    id: 'fog-pines', name: '霧林', dark: false,
    author: "Inggrid Koe",
    source: 'https://unsplash.com/photos/gray-forest-with-fog-kbKEuU-YEIw',
  },
  {
    id: 'cloud-sea', name: '日出雲海', dark: false,
    author: "ki Zhang",
    source: 'https://unsplash.com/photos/mountains-emerge-from-a-sea-of-clouds-at-dawn-Nk9AlZ5WPu8',
  },
  {
    id: 'meadow-light', name: '朝陽草坡', dark: false,
    author: "Fabian Quintero",
    source: 'https://unsplash.com/photos/vibrant-green-rolling-hills-under-a-clear-blue-sky--VfDur8xH6s',
  },
  {
    id: 'pearl-cloud', name: '珍珠雲', dark: false,
    author: "Asa Akmelia",
    source: 'https://unsplash.com/photos/white-clouds-and-blue-sky-during-daytime-U15ZuWxjxYc',
  },
  {
    id: 'daisy-sky', name: '雛菊晴空', dark: false,
    author: "Annie Spratt",
    source: 'https://unsplash.com/photos/macro-photography-of-white-flowers-4CQ3sEkV-TE',
  },
  {
    id: 'spring-bloom', name: '春日花影', dark: false,
    author: "Foad Roshan",
    source: 'https://unsplash.com/photos/pink-and-white-flowers-in-tilt-shift-lens-TtDNu-Heh3Y',
  },
  {
    id: 'winter-moon', name: '雪丘月色', dark: false,
    author: "John Fowler",
    source: 'https://unsplash.com/photos/moon-over-white-sand-dunes-RsRTIofe0HE',
  },
  {
    id: 'snow-pine', name: '雪中孤杉', dark: false,
    author: "Cristina Gottardi",
    source: 'https://unsplash.com/photos/pine-tree-covered-with-snow-4L-AyDJM-yM',
  },
  {
    id: 'sand-light', name: '白沙丘', dark: false,
    author: "Will Goodman",
    source: 'https://unsplash.com/photos/rolling-sand-dunes-under-a-cloudy-sky-x5UsRM92bz4',
  },
  {
    id: 'silent-tide', name: '靜海夕光', dark: true,
    author: "Jonathan Bean",
    source: 'https://unsplash.com/photos/calm-sea-under-golden-clouds-ywnnwzcdR5o',
  },
  {
    id: 'polar-lights', name: '薄荷極光', dark: true,
    author: "Lucas Marcomini",
    source: 'https://unsplash.com/photos/northern-light-at-night-cVBz9q1T_9M',
  },
  {
    id: 'forest-coast',
    name: '森林海岸',
    author: 'Airspace Cinema',
    source: 'https://unsplash.com/photos/j8wr0SMYWJE',
  },
  {
    id: 'island-sunset',
    name: '島嶼夕照',
    author: 'Alex Wolfe',
    source: 'https://unsplash.com/photos/E7PJHPPsYa0',
  },
  {
    id: 'alpine-lake',
    name: '山間湖泊',
    author: 'Ansgar Scheffold',
    source: 'https://unsplash.com/photos/z_f2JrBRbOg',
  },
];
export const BACKGROUND_PRESETS = {
  solid: SOLID_BACKGROUNDS,
  gradient: GRADIENT_BACKGROUNDS,
  texture: TEXTURE_BACKGROUNDS,
  photo: PHOTO_BACKGROUNDS,
  art: ART_BACKGROUNDS,
};

// Only these structured values reach CSS. No arbitrary CSS or remote URL is accepted.
/**
 * normalizeBackgroundTheme：檢查背景類型、色碼與參數，拒絕未支援的外觀資料。
 */
export function normalizeBackgroundTheme(value) {
  // 主題識別碼已保存到舊看板。調整圖庫順序不應改變既有選擇，淘汰款式時需提供相容處理。
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.type === 'default' || value.type === 'upload') return { type: value.type };
  if (
    value.type === 'solid' &&
    typeof value.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(value.color)
  )
    return { type: 'solid', color: value.color.toLowerCase() };
  const list = typeof value.type === 'string' && value.type !== 'solid' && BACKGROUND_PRESETS[value.type];
  if (Array.isArray(list) && list.some((p) => p.id === value.preset))
    return { type: value.type, preset: value.preset };
  return null;
}
/**
 * appearanceTheme：從看板外觀取得有效主題，兼容既有資料格式。
 */
export function appearanceTheme(appearance) {
  return (
    normalizeBackgroundTheme(appearance?.theme) || {
      type: appearance?.background ? 'upload' : 'default',
    }
  );
}
/**
 * backgroundName：把背景主題轉為選單可顯示的名稱。
 */
export function backgroundName(theme) {
  if (theme.type === 'default') return '預設暖黃色背景';
  if (theme.type === 'upload') return '自訂上傳圖片';
  if (theme.type === 'solid')
    return (
      (SOLID_BACKGROUNDS.find((p) => p.color === theme.color)?.name || '自訂純色') +
      ' ' +
      theme.color.toUpperCase()
    );
  return BACKGROUND_PRESETS[theme.type]?.find?.((p) => p.id === theme.preset)?.name || '背景';
}
/**
 * backgroundStyle：將已驗證主題轉成 CSS 樣式，不直接接受使用者輸入的 CSS。
 */
export function backgroundStyle(value, photos = {}, uploadURL = '') {
  const theme = normalizeBackgroundTheme(value) || { type: 'default' },
    style = {
      backgroundColor: '',
      backgroundImage: '',
      backgroundSize: '',
      backgroundRepeat: '',
      backgroundPosition: '',
      backgroundAttachment: '',
    };
  if (theme.type === 'default') return style;
  style.backgroundColor = '#f8dc99';
  style.backgroundPosition = 'center';
  style.backgroundRepeat = 'no-repeat';
  style.backgroundSize = 'cover';
  style.backgroundAttachment = 'fixed';
  if (theme.type === 'solid') {
    style.backgroundColor = theme.color;
    style.backgroundImage = 'none';
  }
  if (theme.type === 'texture') {
    const p = TEXTURE_BACKGROUNDS.find((p) => p.id === theme.preset);
    style.backgroundColor = p.color;
    style.backgroundImage = p.image;
    style.backgroundSize = p.size;
    style.backgroundRepeat = 'repeat';
  }
  if (theme.type === 'gradient' || theme.type === 'art')
    style.backgroundImage = BACKGROUND_PRESETS[theme.type].find((p) => p.id === theme.preset).image;
  if (theme.type === 'photo' || theme.type === 'upload') {
    const url = theme.type === 'photo' ? photos[theme.preset] : uploadURL;
    if (
      typeof url === 'string' &&
      (/^(data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+=*)$/i.test(url) ||
        /^blob:[^"\\\s<>]+$/.test(url))
    )
      style.backgroundImage = 'linear-gradient(#fff9e522,#fff9e522),url("' + url + '")';
  }
  return style;
}

/** 透明標題區的文字對比：純色依亮度選字色，圖片只加文字陰影，不遮住整片底圖。 */
export function backgroundHeadingStyle(value) {
  const theme = normalizeBackgroundTheme(value) || { type: 'default' };
  const picture = theme.type === 'photo' || theme.type === 'upload';
  // 照片依標題所在的天空明暗選字色。既有三張照片與使用者上傳圖沿用白字加陰影。
  const preset = BACKGROUND_PRESETS[theme.type]?.find((p) => p.id === theme.preset);
  if (preset?.vivid || (theme.type === 'solid' && VIVID.some((p) => p.color === theme.color))) {
    const ink = preset?.dark ? '#ffffff' : vividInk;
    return { '--board-heading-color': ink, '--board-heading-muted': ink, '--board-heading-shadow': 'none' };
  }
  let lightText = preset?.dark ?? picture;
  if (theme.type === 'solid') {
    const channels = theme.color.slice(1).match(/.{2}/g).map((hex) => {
      const n = parseInt(hex, 16) / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    lightText = luminance < 0.25;
  }
  return {
    '--board-heading-color': lightText ? '#ffffff' : '#26352f',
    '--board-heading-muted': lightText ? '#fff4db' : '#675d42',
    '--board-heading-shadow': picture
      ? lightText ? '0 1px 3px #000d, 0 0 6px #0009' : '0 1px 3px #fffe, 0 0 6px #fffa'
      : 'none',
  };
}
