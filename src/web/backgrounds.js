/**
 * 【繁體中文註解版】背景主題資料驗證與 CSS 表示
 * 只接受程式定義的背景類型與參數，將資料轉成可重現的色彩、圖樣或漸層。
 * 自訂照片在資料中以附件引用表示；背景資料不能成為注入任意 CSS 或網址的通道。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// 看板只保存字型代號，實際顯示由本機字型與 CSS 候補順序決定。
export const BOARD_FONTS = ['default', 'hei', 'ming', 'kai'];
export function normalizeBoardFont(value) {
  return BOARD_FONTS.includes(value) ? value : null;
}

export const BACKGROUND_CATEGORIES = [
  { id: 'solid', name: '純色' },
  { id: 'texture', name: '紋理' },
  { id: 'gradient', name: '漸層' },
  { id: 'photo', name: '照片' },
  { id: 'upload', name: '自訂上傳' },
];
export const SOLID_BACKGROUNDS = [
  { name: '奶油白', color: '#fff9ed' },
  { name: '暖陽黃', color: '#f8dc99' },
  { name: '鼠尾草', color: '#d6e5d6' },
  { name: '晴空藍', color: '#d5e7f5' },
  { name: '玫瑰粉', color: '#f4dce2' },
  { name: '霧紫', color: '#e2dcf1' },
  { name: '深海藍', color: '#24475b' },
  { name: '石墨灰', color: '#3b4149' },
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
];
export const GRADIENT_BACKGROUNDS = [
  { id: 'sunrise', name: '晨曦', image: 'linear-gradient(135deg,#ffd6b5,#ffeaa7 55%,#fff2cf)' },
  { id: 'ocean', name: '海天', image: 'linear-gradient(135deg,#c7e8f3,#a8d8dc 50%,#dcecc4)' },
  { id: 'lavender', name: '薰衣草', image: 'linear-gradient(135deg,#d2d7f5,#e9d8ef 55%,#f9dce3)' },
  { id: 'mint', name: '薄荷', image: 'linear-gradient(135deg,#b8d8c4,#e2efcb 55%,#fff4cd)' },
  { id: 'dusk', name: '暮色', image: 'linear-gradient(135deg,#34496c,#7c6d9f 55%,#e6a6a1)' },
  { id: 'peach', name: '蜜桃', image: 'linear-gradient(135deg,#f5c4ce,#f9d0af 55%,#f8e6bb)' },
];
export const PHOTO_BACKGROUNDS = [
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
// Only these structured values reach CSS. No arbitrary CSS or remote URL is accepted.
/**
 * normalizeBackgroundTheme：檢查背景類型、色碼與參數，拒絕未支援的外觀資料。
 */
export function normalizeBackgroundTheme(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.type === 'default' || value.type === 'upload') return { type: value.type };
  if (
    value.type === 'solid' &&
    typeof value.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(value.color)
  )
    return { type: 'solid', color: value.color.toLowerCase() };
  const list = {
    texture: TEXTURE_BACKGROUNDS,
    gradient: GRADIENT_BACKGROUNDS,
    photo: PHOTO_BACKGROUNDS,
  }[value.type];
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
  return (
    (
      { texture: TEXTURE_BACKGROUNDS, gradient: GRADIENT_BACKGROUNDS, photo: PHOTO_BACKGROUNDS }[
        theme.type
      ] || []
    ).find((p) => p.id === theme.preset)?.name || '背景'
  );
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
  if (theme.type === 'gradient')
    style.backgroundImage = GRADIENT_BACKGROUNDS.find((p) => p.id === theme.preset).image;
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
  // 內建漸層只有「暮色」的標題位置為深色；其餘紋理／漸層均採淺底。
  let lightText = picture || (theme.type === 'gradient' && theme.preset === 'dusk');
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
    '--board-heading-shadow': picture ? '0 1px 3px #000d, 0 0 6px #0009' : 'none',
  };
}
