/**
 * 預覽卡先顯示名稱／類型，進入可視範圍才載入縮圖；最多兩個工作同時執行。
 * 既有貼文不需重新編輯。所有文字使用 textContent，網址與圖片來源另行驗證。
 * 私人附件沿用已授權下載；小 PDF 可在瀏覽器繪製第一頁，不載入遠端文件腳本。
 */
import { commentLinks, postPreviewLinks, previewURL, documentLabel } from "./link-preview.js";
import { parseYouTube } from "./youtube.js";

export function setupPreviews({
  context,
  api,
  fileURL,
  loadPdf,
  openAttachment,
}) {
  const node = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  let epoch = 0,
    scope = "",
    active = 0,
    jobs = [],
    cache = new Map();
  const currentScope = () =>
    context().token + ":" + (context().board?.id || "root");
  function pump() {
    // 縮圖是輔助資訊，限制同時在途的預覽工作，避免大量留言連結阻塞主要內容。
    while (active < 2 && jobs.length) {
      const job = jobs.shift();
      if (job.scope !== currentScope()) {
        job.resolve({});
        continue;
      }
      active++;
      Promise.resolve()
        .then(job.work)
        .catch(() => ({}))
        .then(job.resolve)
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  function request(key, work) {
    if (!cache.has(key)) {
      if (cache.size >= 120) cache.delete(cache.keys().next().value);
      cache.set(
        key,
        new Promise((resolve) =>
          jobs.push({ scope: currentScope(), work, resolve }),
        ),
      );
      pump();
    }
    return cache.get(key);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          entry.target.loadPreview?.();
        }
    },
    { rootMargin: "100px" },
  );

  function reset() {
    epoch++;
    observer.disconnect();
    if (scope !== currentScope()) {
      scope = currentScope();
      cache.clear();
    }
  }
  function thumbnail(card, result, privateFile = false) {
    // 縮圖都由受限伺服器擷取或本機 PDF 渲染，不讓網頁圖片探測學生的內網。
    const src = /^data:image\/(png|jpeg|webp|gif);base64,[a-z\d+/=]+$/i.test(
      result.image || "",
    )
      ? result.image
      : null;
    if (!src) return;
    const img = node("img", "resource-preview-image");
    img.alt = privateFile ? "文件第一頁縮圖" : "網頁預覽圖片";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => {
      img.remove();
      card.classList.remove("has-preview-image");
    };
    img.onload = () => card.classList.add("has-preview-image");
    img.src = src;
    card.prepend(img);
  }
  function frame(tag, label, title, hint) {
    const card = node(tag, "resource-preview"),
      visual = node("span", "resource-preview-placeholder"),
      badge = node("span", "resource-preview-badge", label),
      copy = node("span", "resource-preview-copy");
    visual.setAttribute("aria-hidden", "true");
    visual.append(badge);
    copy.append(
      node("strong", "resource-preview-title", title),
      node("small", "resource-preview-hint", hint),
    );
    card.append(visual, copy);
    return card;
  }
  function watch(card, key, work, apply) {
    const version = epoch,
      session = currentScope();
    card.loadPreview = async () => {
      const result = await request(key, work);
      if (version === epoch && session === currentScope() && card.isConnected)
        apply(result);
    };
    observer.observe(card);
  }
  function links(post) {
    return postPreviewLinks(post).filter(url => !parseYouTube(url)).map(url => linkCard(post, url));
  }

  function linkCard(post, url, commentId, href = url) {
    const host = new URL(url).hostname, label = documentLabel(url);
    const video = commentId && parseYouTube(url);
    const card = frame('a', video ? '▶' : label === 'LINK' ? '↗' : label,
      video ? 'YouTube 影片' : label === 'LINK' ? host : '線上文件 · ' + label,
      commentId ? '另開分頁 ↗' : host + ' · 另開分頁');
    if (commentId) card.classList.add('comment-preview');
    card.href = href;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    card.title = href;
    const token = context().token;
    const load = () => commentId
      ? api('getLinkPreview', token, post.id, url, commentId)
      : api('getLinkPreview', token, post.id, url);
    watch(card, post.id + ':link:' + url, load, result => {
      if (!result) return;
      if (result.title) card.querySelector('strong').textContent = result.title;
      if (commentId && (result.title || video)) card.querySelector('small').textContent = host + ' ↗';
      if (!commentId && result.description) {
        const description = node('span', 'resource-preview-description', result.description);
        card.querySelector('.resource-preview-copy').insertBefore(description, card.querySelector('small'));
      }
      thumbnail(card, result);
    });
    return card;
  }

  // 不解析使用者提供的 HTML。即使網頁拒絕預覽或連線中斷，原文仍可點選。
  function comment(post, entry, body) {
    // 一則留言可能有多個網址與一般文字。保留原有順序，預覽失敗時也要能點選原網址。
    const parts = commentLinks(entry.body);
    if (!parts.length) return [];
    const cards = [];
    body.replaceChildren();
    let cursor = 0;
    for (const { start, label, href, preview } of parts) {
      let url;
      try { url = new URL(href); } catch { continue; }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
      const anchor = node('a', 'comment-link', label);
      anchor.href = url.href;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      body.append(entry.body.slice(cursor, start), anchor);
      cursor = start + label.length;
      if (preview) cards.push(linkCard(post, preview, entry.id, url.href));
    }
    body.append(entry.body.slice(cursor));
    return cards;
  }
  async function pdfThumbnail(post, a) {
    const url = await fileURL(post, a),
      bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const task = loadPdf(bytes);
    try {
      const pdf = await task.promise,
        page = await pdf.getPage(1),
        unit = page.getViewport({ scale: 1 });
      const view = page.getViewport({
        scale: Math.min(640 / unit.width, 420 / unit.height, 1.5),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(view.width);
      canvas.height = Math.ceil(view.height);
      await page.render({
        canvasContext: canvas.getContext("2d"),
        viewport: view,
      }).promise;
      return { image: canvas.toDataURL("image/jpeg", 0.8) };
    } finally {
      await task.destroy();
    }
  }
  function attachment(post, a) {
    const label = documentLabel(a.name, a.mime),
      card = frame(
        "button",
        label,
        a.name,
        label === "PDF" ? "點擊放大閱讀" : "點擊查看附件",
      );
    card.type = "button";
    card.classList.add("document-preview");
    card.setAttribute("aria-label", "預覽附件：" + a.name);
    card.onclick = () => openAttachment(post, a);
    // 本機附件沒有 Drive 縮圖 API；PDF 以既有授權下載在瀏覽器繪製。
    // Office／壓縮檔保留類型封面與檔名，不上傳文件至第三方轉檔服務。
    if (label === "PDF" && a.size <= 20 * 1024 * 1024)
      watch(
        card,
        post.id + ":file:" + a.id,
        () => pdfThumbnail(post, a),
        (result) => thumbnail(card, result, true),
      );
    return card;
  }
  return { links, comment, attachment, reset };
}
