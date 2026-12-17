/**
 * 【繁體中文註解版】相片集選取、預覽與排序介面
 * 把多張圖片加入同一篇貼文，處理拖曳順序、刪除草稿圖片與張數提示。
 * 此處修改的是編輯草稿，發布成功後才成為所有學生可見的正式內容。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { albumPhotos } from './photo-album.js';

/**
 * setupAlbums — 把多張圖片加入同一篇貼文，處理拖曳順序、刪除草稿圖片與張數提示。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupAlbums({ context, fileURL, download, handle, onOpen }) {
  const $ = (id) => document.getElementById(id),
    dialog = $('albumViewer'),
    selected = new Map();
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  let viewing = null,
    generation = 0,
    touch = null;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          entry.target.loadPhoto();
        }
    },
    { rootMargin: '100px' },
  );
  function clearViewer() {
    generation++;
    viewing = null;
    touch = null;
    $('albumViewerImage').removeAttribute('src');
    $('albumViewerImage').hidden = true;
    $('albumViewerTitle').textContent = '';
    $('albumViewerCount').textContent = '';
    $('albumViewerName').textContent = '';
    $('albumViewerStatus').textContent = '';
  }
  function close() {
    if (dialog.open) dialog.close();
    clearViewer();
  }
  function current() {
    const p = context().board?.posts.find((p) => p.id === viewing?.postId),
      photos = albumPhotos(p);
    return { p, photos };
  }
  async function showViewer() {
    const { p, photos } = current();
    if (!p || !photos.length) {
      close();
      return;
    }
    let index = photos.findIndex((a) => a.id === viewing.assetId);
    if (index < 0) index = 0;
    const asset = photos[index],
      request = ++generation,
      token = context().token;
    viewing.assetId = asset.id;
    selected.set(p.id, asset.id);
    $('albumViewerTitle').textContent = p.title;
    $('albumViewerCount').textContent = index + 1 + ' / ' + photos.length;
    $('albumViewerName').textContent = asset.name;
    $('albumViewerPrevious').disabled = index === 0;
    $('albumViewerNext').disabled = index === photos.length - 1;
    const image = $('albumViewerImage');
    image.hidden = true;
    image.removeAttribute('src');
    image.alt = asset.name;
    $('albumViewerStatus').textContent = '正在載入照片…';
    try {
      const url = await fileURL(p, asset);
      if (request !== generation || token !== context().token || !dialog.open) return;
      image.onerror = () => {
        if (request === generation && dialog.open) {
          image.hidden = true;
          $('albumViewerStatus').textContent = '這張照片無法顯示，可重新載入或下載檢查。';
        }
      };
      image.src = url;
      image.hidden = false;
      $('albumViewerStatus').textContent = '';
    } catch (e) {
      if (request !== generation || !dialog.open) return;
      $('albumViewerStatus').textContent = '照片載入失敗，可按「重新載入」再試。';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    }
  }
  function open(post, asset) {
    viewing = {
      postId: post.id,
      assetId: asset.id,
      signature: JSON.stringify(albumPhotos(post).map((a) => a.id)),
    };
    dialog.showModal();
    showViewer();
  }
  function step(delta) {
    if (!viewing) return;
    const { photos } = current(),
      index = photos.findIndex((a) => a.id === viewing.assetId),
      next = photos[index + delta];
    if (next) {
      viewing.assetId = next.id;
      showViewer();
    }
  }
  function card(post) {
    const photos = albumPhotos(post);
    if (!photos.length) return null;
    const wrap = el('section', 'photo-album'),
      openButton = el('button', 'album-open'),
      image = el('img'),
      status = el('span', 'album-load-status', '正在載入照片…'),
      controls = el('div', 'album-controls'),
      previous = el('button', 'album-arrow', '‹'),
      next = el('button', 'album-arrow', '›'),
      count = el('span', 'album-count');
    wrap.setAttribute('aria-label', '相片集：' + post.title);
    openButton.type = previous.type = next.type = 'button';
    openButton.setAttribute('aria-label', '放大相片集：' + post.title);
    previous.setAttribute('aria-label', '上一張照片');
    next.setAttribute('aria-label', '下一張照片');
    count.setAttribute('aria-live', 'polite');
    image.hidden = true;
    image.draggable = false;
    let index = Math.max(
        0,
        photos.findIndex((a) => a.id === selected.get(post.id)),
      ),
      request = 0;
    function labels() {
      count.textContent = index + 1 + ' / ' + photos.length;
      previous.disabled = index === 0;
      next.disabled = index === photos.length - 1;
      image.alt = photos[index].name;
      selected.set(post.id, photos[index].id);
    }
    async function load() {
      // 相簿載入可能比切換貼文慢。套用影像前須確認仍是同一項目，離開後釋放不再使用的預覽。
      const seq = ++request,
        token = context().token;
      labels();
      image.hidden = true;
      image.removeAttribute('src');
      status.hidden = false;
      status.textContent = '正在載入照片…';
      if (photos[index].size > 5 * 1024 * 1024) {
        status.textContent = '大型照片 · 點此放大查看';
        return;
      }
      try {
        const url = await fileURL(post, photos[index]);
        if (seq !== request || !wrap.isConnected || token !== context().token) return;
        image.onerror = () => {
          if (seq === request && wrap.isConnected) {
            image.hidden = true;
            status.hidden = false;
            status.textContent = '照片無法顯示，點此放大後重試。';
          }
        };
        image.src = url;
        image.hidden = false;
        status.hidden = true;
      } catch {
        if (seq !== request || !wrap.isConnected) return;
        status.textContent = '照片暫時無法載入，點此放大後重試。';
      }
    }
    previous.onclick = () => {
      if (index > 0) {
        index--;
        load();
      }
    };
    next.onclick = () => {
      if (index < photos.length - 1) {
        index++;
        load();
      }
    };
    openButton.onclick = () => (onOpen ? onOpen(post, photos[index]) : open(post, photos[index]));
    openButton.append(image, status, el('span', 'album-expand', '⤢'));
    controls.append(previous, count, next);
    wrap.append(
      openButton,
      controls,
      el('div', 'album-card-hint', photos.length + ' 張照片 · 點照片放大'),
    );
    labels();
    wrap.loadPhoto = load;
    observer.observe(wrap);
    return wrap;
  }
  function sync() {
    // 點開的相簿也會隨看板更新。貼文被移除或權限改變時，舊的照片索引可能已無效。
    const posts = context().board?.posts || [],
      ids = new Set(posts.filter((p) => albumPhotos(p).length).map((p) => p.id));
    for (const key of selected.keys()) if (!ids.has(key)) selected.delete(key);
    if (!viewing) return;
    const { p, photos } = current();
    if (!p || !photos.length) {
      close();
      return;
    }
    $('albumViewerTitle').textContent = p.title;
    const signature = JSON.stringify(photos.map((a) => a.id));
    if (signature !== viewing.signature) {
      viewing.signature = signature;
      showViewer();
    }
  }
  $('closeAlbumViewer').onclick = close;
  $('albumViewerPrevious').onclick = () => step(-1);
  $('albumViewerNext').onclick = () => step(1);
  $('albumViewerRetry').onclick = () => {
    if (viewing) showViewer();
  };
  $('albumViewerDownload').onclick = () => {
    const { p, photos } = current(),
      a = photos.find((a) => a.id === viewing?.assetId);
    if (p && a) download(p, a, $('albumViewerDownload'));
  };
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) clearViewer();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  $('albumViewerStage').addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true },
  );
  $('albumViewerStage').addEventListener(
    'touchend',
    (e) => {
      if (!touch || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touch.x,
        dy = e.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
  return {
    card,
    sync,
    resetCards: () => observer.disconnect(),
    reset() {
      observer.disconnect();
      selected.clear();
      close();
    },
  };
}
