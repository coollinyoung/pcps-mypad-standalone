import {mediaType,mediaAccess} from './media-policy.js';
/**
 * 【繁體中文註解版】貼文放大閱讀器
 * 將主內容與側邊資訊放在近滿版視窗，支援貼文切換、相片、PDF、影片及留言。
 * 關閉時釋放媒體資源、還原焦點與捲動；在全螢幕看板內開啟時保留外層狀態。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { pinnedFirst } from './post-highlights.js';
import { sectionPosts } from './board-layout.js';
import { youtubeVideos, youtubeEmbedUrl } from './youtube.js';
const postMedia = (post) => [...(post?.attachments || []), ...youtubeVideos(post)];
export const previewKind = (asset) =>
  /^image\/(png|jpeg|webp|gif)$/.test(asset?.mime)
    ? 'image'
    : asset?.mime === 'application/pdf'
      ? 'pdf'
      : 'file';
/**
 * orderedVisiblePosts：依目前可見貼文與欄位順序整理放大閱讀導覽清單。
 */
export function orderedVisiblePosts(board) {
  const readable = (board?.posts || []).filter((p) => !p.hiddenByTeacher);
  const posts = (board?.sections || []).flatMap((s) =>
    sectionPosts(readable, s.id, board.appearance?.boardLayout),
  );
  return board?.appearance?.boardLayout === 'wall' ? pinnedFirst(posts) : posts;
}
/**
 * shouldOpenPost：判斷點擊是否應開啟閱讀器，避免攔截按鈕、連結或輸入操作。
 */
export function shouldOpenPost(event, card) {
  if (
    event.defaultPrevented ||
    event.button > 0 ||
    event.target.closest(
      'button,a,input,textarea,select,summary,details,video,audio,.mp-player,.post-responses,.poll-results,.post-menu',
    )
  )
    return false;
  if (globalThis.getSelection?.()?.toString()) return false;
  return !card.closest('#postViewer');
}
/**
 * setupPostViewer：建立近滿版閱讀器，串接 PDF、圖片及貼文互動，關閉時恢復原看板位置。
 */
export function setupPostViewer({ mediaPlayer, context, fileURL, download, createPdf, handle }) {
  const $ = (id) => document.getElementById(id),
    dialog = $('postViewer'),
    content = $('postViewerCard'),
    stage = $('postViewerStage'),
    status = $('postViewerStatus'),
    el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
  let selected = null,
    assetId = null,
    card = null,
    placeholder = null,
    focus = null,
    generation = 0,
    signature = '',
    ownedURL = null,
    reader = null,
    scroll = null,
    resizeTimer = null;
  const current = () => context().board?.posts.find((p) => p.id === selected && !p.hiddenByTeacher);
  function clearMedia() {
    generation++;
    reader?.reset();
    reader = null;
    if (ownedURL) URL.revokeObjectURL(ownedURL);
    ownedURL = null;
    $('postViewerImage').removeAttribute('src');
    $('postViewerImage').hidden = true;
    $('postViewerPdf').hidden = true;
    $('postViewerVideoFrame').replaceChildren();
    if($('viewerMediaFile')){ $('viewerMediaFile').hidden=true; $('viewerMediaFile').replaceChildren(); }
    $('postViewerVideo').hidden = true;
    $('postViewerWatchYouTube').removeAttribute('href');
    $('postViewerFallback').hidden = true;
    status.textContent = '';
  }
  function restoreCard() {
    if (card && placeholder?.isConnected) placeholder.replaceWith(card);
    else card?.remove();
    card = null;
    placeholder = null;
  }
  function close(restoreFocus = true) {
    clearMedia();
    restoreCard();
    selected = null;
    assetId = null;
    signature = '';
    if (dialog.open) dialog.close();
    document.body.classList.remove('post-viewing');
    if (scroll) {
      $('board').scrollLeft = scroll.board;
      for (const [section, top] of scroll.columns) {
        const list = [...$('board').querySelectorAll('.cards')].find(
          (c) => c.dataset.section === section,
        );
        if (list) list.scrollTop = top;
      }
      scroll = null;
    }
    if (restoreFocus) {
      const target = focus?.isConnected
        ? focus
        : document.querySelector(
            '[data-post-id="' + (focus?.dataset?.viewerPost || '') + '"] .post-open',
          );
      target?.focus({ preventScroll: true });
    }
    focus = null;
  }
  async function showMedia() {
    clearMedia();
    const p = current(),
      assets = postMedia(p),
      asset = assets.find((a) => a.id === assetId) || assets[0];
    assetId = asset?.id || null;
    dialog.classList.toggle('post-viewer-text', !asset);
    $('postViewerMedia').hidden = !asset;
    $('postViewerMediaSelect').replaceChildren();
    assets.forEach((a, index) => {
      const option = el('option', '', index + 1 + ' / ' + assets.length + ' · ' + a.name);
      option.value = a.id;
      $('postViewerMediaSelect').append(option);
    });
    $('postViewerMediaSelect').value = assetId || '';
    const index = assets.findIndex((a) => a.id === assetId);
    $('postViewerMediaPrevious').disabled = index <= 0;
    $('postViewerMediaNext').disabled = index < 0 || index >= assets.length - 1;
    $('postViewerDownload').disabled = !asset || asset.kind === 'youtube';
    $('postViewerDownload').hidden = asset?.kind === 'youtube';
    $('postViewerRetry').hidden = true;
    if (!p || !asset) return;
    if(mediaType(asset)){
      $('postViewerDownload').hidden=!mediaAccess(context().board,context().board.role==='teacher','download');
      $('viewerMediaFile').replaceChildren(mediaPlayer(p,asset));$('viewerMediaFile').hidden=false;return;
    }
    if (asset.kind === 'youtube') {
      const frame = el('iframe');
      frame.title = 'YouTube 影片播放器：' + p.title;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.src = youtubeEmbedUrl(asset);
      $('postViewerVideoFrame').append(frame);
      $('postViewerWatchYouTube').href = asset.watchUrl;
      $('postViewerVideo').hidden = false;
      return;
    }
    const kind = previewKind(asset);
    if (kind === 'file') {
      $('postViewerFallback').hidden = false;
      $('postViewerFallback').textContent = asset.name + '\n這類檔案請下載後開啟。';
      return;
    }
    const run = generation,
      token = context().token;
    status.textContent = kind === 'pdf' ? '正在載入 PDF…' : '正在載入照片…';
    try {
      const source = await fileURL(p, asset);
      if (run !== generation || token !== context().token || !dialog.open) return;
      const response = await fetch(source),
        blob = await response.blob();
      if (run !== generation || token !== context().token || !dialog.open) return;
      if (kind === 'pdf') {
        $('postViewerPdf').hidden = false;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (run !== generation || !dialog.open) return;
        reader = createPdf({
          canvas: $('postViewerCanvas'),
          stage: $('postViewerPdfStage'),
          status,
          controls: {
            page: $('postViewerPage'),
            total: $('postViewerPageTotal'),
            previous: $('postViewerPagePrevious'),
            next: $('postViewerPageNext'),
            zoom: $('postViewerZoom'),
          },
          onError: () => {
            $('postViewerRetry').hidden = false;
          },
        });
        await reader.open(bytes);
      } else {
        ownedURL = URL.createObjectURL(blob);
        const image = $('postViewerImage');
        image.alt = asset.name;
        image.onload = () => {
          if (run === generation) status.textContent = '';
        };
        image.onerror = () => {
          if (run === generation) {
            status.textContent = '照片無法顯示，可重新載入或下載檔案。';
            $('postViewerRetry').hidden = false;
          }
        };
        image.src = ownedURL;
        image.hidden = false;
      }
    } catch (error) {
      if (run !== generation || !dialog.open) return;
      status.textContent = '附件載入失敗，可重新載入或下載檔案。';
      $('postViewerRetry').hidden = false;
      if (error.code === 'LOGIN_REQUIRED') handle(error);
    }
  }
  function mountCard() {
    // 放大檢視須保留卡片原有的互動狀態。改動容器時要同步檢查 restoreCard 的還原位置。
    const next = [...$('board').querySelectorAll('.card[data-post-id]')].find(
      (n) => n.dataset.postId === selected,
    );
    if (!next) return;
    const top = content.scrollTop;
    card?.remove();
    card = next;
    placeholder = el('div', 'post-view-placeholder', '正在閱讀這則貼文');
    placeholder.style.height = Math.max(150, next.getBoundingClientRect().height) + 'px';
    next.replaceWith(placeholder);
    content.replaceChildren(next);
    content.scrollTop = top;
  }
  function sync() {
    // 目前貼文可能剛被刪除或到期。切換前後篇應依最新可見清單，不能只沿用舊索引。
    if (!selected) return;
    const p = current();
    if (!p) {
      close();
      return;
    }
    mountCard();
    $('postViewerTitle').textContent = p.title;
    $('postViewerLocation').textContent =
      (context().board.title || '') +
      ' / ' +
      (context().board.sections.find((s) => s.id === p.sectionId)?.name || '');
    const posts = orderedVisiblePosts(context().board),
      index = posts.findIndex((p) => p.id === selected);
    $('postViewerCount').textContent = index + 1 + ' / ' + posts.length;
    $('postViewerPrevious').disabled = index <= 0;
    $('postViewerNext').disabled = index >= posts.length - 1;
    const nextSignature = JSON.stringify(postMedia(p).map((a) => [a.id, a.name, a.mime]));
    if (signature !== nextSignature) {
      signature = nextSignature;
      showMedia();
    }
  }
  function open(post, asset) {
    if (!context().board?.posts.some((p) => p.id === post.id && !p.hiddenByTeacher)) return;
    if (!dialog.open) {
      focus = document.activeElement;
      scroll = {
        board: $('board').scrollLeft,
        columns: [...$('board').querySelectorAll('.cards')].map((c) => [
          c.dataset.section,
          c.scrollTop,
        ]),
      };
      dialog.showModal();
      document.body.classList.add('post-viewing');
    } else restoreCard();
    selected = post.id;
    assetId = asset?.id || null;
    signature = '';
    sync();
    $('closePostViewer').focus({ preventScroll: true });
  }
  function stepPost(delta) {
    const posts = orderedVisiblePosts(context().board),
      index = posts.findIndex((p) => p.id === selected);
    if (posts[index + delta]) open(posts[index + delta]);
  }
  function stepMedia(delta) {
    const assets = postMedia(current()),
      index = assets.findIndex((a) => a.id === assetId);
    if (assets[index + delta]) {
      assetId = assets[index + delta].id;
      showMedia();
    }
  }
  function decorate(node, post) {
    if (post.hiddenByTeacher) return;
    node.dataset.postId = post.id;
    const button = el('button', 'post-open', '⤢');
    button.type = 'button';
    button.dataset.viewerPost = post.id;
    button.setAttribute('aria-label', '放大閱讀：' + post.title);
    button.title = '放大閱讀';
    button.onclick = () => open(post);
    node.insertBefore(button, node.querySelector(".badge, .post-highlights, h3"));
    node.addEventListener('click', (event) => {
      if (shouldOpenPost(event, node)) {
        const asset = (post.attachments || []).find(
          (a) => a.id === event.target.closest('[data-attachment-id]')?.dataset.attachmentId,
        );
        open(post, asset);
      }
    });
  }
  $('closePostViewer').onclick = () => close();
  $('postViewerPrevious').onclick = () => stepPost(-1);
  $('postViewerNext').onclick = () => stepPost(1);
  $('postViewerMediaPrevious').onclick = () => stepMedia(-1);
  $('postViewerMediaNext').onclick = () => stepMedia(1);
  $('postViewerMediaSelect').onchange = () => {
    assetId = $('postViewerMediaSelect').value;
    showMedia();
  };
  $('postViewerRetry').onclick = showMedia;
  $('postViewerDownload').onclick = () => {
    const p = current(),
      a = p?.attachments?.find((a) => a.id === assetId);
    if (a) download(p, a, $('postViewerDownload'));
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    if (selected) close();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => reader?.resize(), 150);
  });
  observer.observe(stage);
  return { open, decorate, sync, reset: () => close(false), close };
}
