/**
 * 【繁體中文註解版】YouTube 網址辨識與預覽
 * 接受支援的 YouTube 網址形式並解析影片 ID，產生縮圖與放大播放內容。
 * 只從驗證後的 ID 組合嵌入網址；不可直接把使用者貼上的任意 iframe HTML 放入頁面。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
/**
 * startSeconds：解析 YouTube 起始播放時間，轉成秒數。
 */
function startSeconds(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Math.min(604800, Number(value));
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
  return match
    ? Math.min(
        604800,
        Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0),
      )
    : 0;
}
// Never pass an arbitrary user URL to an iframe. Build trusted URLs from a
// validated video ID, discarding all unrelated query parameters.
/**
 * parseYouTube：辨識支援的 YouTube 網址與影片識別碼，拒絕偽裝網域。
 */
export function parseYouTube(value) {
  // 不同分享網址會指向相同影片。先取出受支援的識別碼與開始時間，再獨立產生嵌入網址。
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const raw = value.trim(),
      url = new URL(/^www\./i.test(raw) ? 'https://' + raw : raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port)
      return null;
    const host = url.hostname.toLowerCase(),
      parts = url.pathname.split('/').filter(Boolean);
    let videoId;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      if (parts.length === 1) videoId = parts[0];
    } else if (HOSTS.has(host)) {
      if (url.pathname === '/watch') videoId = url.searchParams.get('v');
      else if (parts.length === 2 && ['embed', 'shorts', 'live'].includes(parts[0]))
        videoId = parts[1];
    } else if (
      ['youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host) &&
      parts.length === 2 &&
      parts[0] === 'embed'
    )
      videoId = parts[1];
    if (!VIDEO_ID.test(videoId || '')) return null;
    const hash = new URLSearchParams(url.hash.slice(1)),
      start = startSeconds(
        url.searchParams.get('start') || url.searchParams.get('t') || hash.get('t'),
      );
    return {
      id: 'youtube:' + videoId + ':' + start,
      kind: 'youtube',
      videoId,
      start,
      name: 'YouTube 影片 · ' + videoId,
      watchUrl: 'https://www.youtube.com/watch?v=' + videoId + (start ? '&t=' + start + 's' : ''),
      thumbnailUrl: 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg',
    };
  } catch {
    return null;
  }
}
/**
 * youtubeVideos：從貼文連結整理可播放的 YouTube 影片。
 */
export function youtubeVideos(post) {
  const urls = [
    ...(post?.links || []),
    ...(String(post?.body || '').match(
      /(?:https?:\/\/|www\.)[^\s<>"'，。！？；、（）【】「」『』]+/gi,
    ) || []),
  ];
  const videos = new Map();
  for (const url of urls) {
    const video = parseYouTube(url.replace(/[.,!?;:)\]}]+$/, ''));
    if (video && !videos.has(video.id)) videos.set(video.id, video);
    if (videos.size >= 20) break;
  }
  return [...videos.values()];
}
/**
 * youtubeEmbedUrl：由已解析影片資料建立合法嵌入播放網址。
 */
export function youtubeEmbedUrl(video) {
  const checked = parseYouTube(video?.watchUrl);
  if (!checked || checked.videoId !== video.videoId || checked.start !== video.start)
    throw new Error('Invalid YouTube video');
  return (
    'https://www.youtube-nocookie.com/embed/' +
    checked.videoId +
    '?playsinline=1&rel=0' +
    (checked.start ? '&start=' + checked.start : '')
  );
}
/**
 * createYouTubePreview：建立可點擊放大的 YouTube 預覽卡片。
 */
export function createYouTubePreview(video, onOpen) {
  const card = document.createElement('div');
  card.className = 'youtube-card';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'youtube-preview';
  button.setAttribute('aria-label', '放大觀看 YouTube 影片：' + video.videoId);
  const image = document.createElement('img');
  image.src = video.thumbnailUrl;
  image.alt = 'YouTube 影片縮圖';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.referrerPolicy = 'strict-origin-when-cross-origin';
  image.onerror = () => {
    image.hidden = true;
  };
  const play = document.createElement('span');
  play.className = 'youtube-play';
  play.textContent = '▶';
  play.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('span');
  caption.className = 'youtube-caption';
  caption.textContent = 'YouTube · 點擊放大觀看';
  button.append(image, play, caption);
  button.onclick = () => onOpen(video);
  card.append(button);
  return card;
}
