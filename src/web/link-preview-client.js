/**
 * 預覽卡先顯示名稱／類型，進入可視範圍才載入縮圖；最多兩個工作同時執行。
 * 既有貼文不需重新編輯。所有文字使用 textContent，網址與圖片來源另行驗證。
 * 私人附件沿用已授權下載；小 PDF 可在瀏覽器繪製第一頁，不載入遠端文件腳本。
 */
import { postPreviewLinks, previewURL, documentLabel } from "./link-preview.js";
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
    return postPreviewLinks(post)
      .filter((url) => !parseYouTube(url))
      .map((url) => {
        const host = new URL(url).hostname,
          label = documentLabel(url),
          card = frame(
            "a",
            label === "LINK" ? "↗" : label,
            label === "LINK" ? host : "線上文件 · " + label,
            host + " · 另開分頁",
          );
        card.href = url;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
        card.title = url;
        const token = context().token;
        watch(
          card,
          post.id + ":link:" + url,
          () => api("getLinkPreview", token, post.id, url),
          (result) => {
            if (result.title)
              card.querySelector("strong").textContent = result.title;
            if (result.description) {
              const description = node(
                "span",
                "resource-preview-description",
                result.description,
              );
              card
                .querySelector(".resource-preview-copy")
                .insertBefore(description, card.querySelector("small"));
            }
            thumbnail(card, result);
          },
        );
        return card;
      });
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
  return { links, attachment, reset };
}
