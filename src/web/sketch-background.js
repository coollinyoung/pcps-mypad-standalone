// COL-07　只上傳教師選定的畫面。PDF.js 使用看板既有的本機資源，不公開原始檔或其餘頁面。
const badPage = '無法讀取這一頁，請換頁或另選 PDF。';
async function pdfPage(file, loadPdf, valid) {
  const task = loadPdf(new Uint8Array(await file.arrayBuffer()));
  const dialog = document.createElement('dialog');
  dialog.id = 'sketchPageDialog';
  dialog.setAttribute('aria-label', '選擇 PDF 底圖頁面');
  dialog.style.cssText = 'max-width:94vw;width:480px;padding:20px;border:0;border-radius:16px;color:#193e3c';
  dialog.innerHTML = '<strong>選擇 PDF 底圖頁面</strong><p>只上傳選取的頁面，不會分享整份 PDF。</p>' +
    '<canvas style="display:block;width:100%;height:40vh;object-fit:contain;background:#edf4f3"></canvas>' +
    '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:14px">' +
    '<label>頁碼 <input aria-label="頁碼" type="number" min="1" value="1" style="width:80px"></label>' +
    '<span></span><button type="button">取消</button><button type="button" disabled>使用此頁</button></div>' +
    '<div role="status"></div>';
  const input = dialog.querySelector('input'), canvas = dialog.querySelector('canvas');
  const [cancel, apply] = dialog.querySelectorAll('button');
  const status = dialog.querySelector('[role=status]');
  let render, run = 0;
  try {
    const pdf = await task.promise;
    if (!valid()) return null;
    input.max = String(pdf.numPages);
    dialog.querySelector('span').textContent = '/ ' + pdf.numPages;
    async function show() {
      const current = ++run, n = input.valueAsNumber;
      apply.disabled = true;
      render?.cancel();
      if (!Number.isInteger(n) || n < 1 || n > pdf.numPages) {
        status.textContent = '請輸入有效頁碼。';
        return;
      }
      status.textContent = '讀取中…';
      try {
        const page = await pdf.getPage(n);
        if (run !== current) return;
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 3000 / Math.max(size.width, size.height) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        render = page.render({ canvasContext: canvas.getContext('2d'), viewport });
        await render.promise;
        if (run !== current) return;
        apply.disabled = false;
        status.textContent = '';
      } catch {
        if (run === current) status.textContent = badPage;
      }
    }
    input.oninput = show;
    document.body.append(dialog);
    const chosen = await new Promise((resolve) => {
      dialog.onclose = () => resolve(dialog.returnValue === 'use');
      cancel.onclick = () => dialog.close();
      apply.onclick = () => dialog.close('use');
      dialog.showModal();
      show();
    });
    return chosen ? canvas : null;
  } finally {
    run++;
    render?.cancel();
    dialog.remove();
    await task.destroy();
  }
}

export async function readSketchFile(file, loadPdf, valid) {
  if (!file.size || file.size > 100 * 1024 ** 2) throw Error('請選擇非空白且不超過 100 MB 的圖片或 PDF。');
  const type = file.type.toLowerCase();
  let canvas;
  if (type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    try {
      canvas = await pdfPage(file, loadPdf, valid);
      if (!canvas) return null;
    } catch {
      throw Error('無法讀取 PDF，請選擇完整且未加密的檔案。');
    }
  } else {
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(type) && !/\.(jpe?g|png|webp|gif)$/i.test(file.name))
      throw Error('請選擇 JPG、PNG、WebP、GIF 圖片或 PDF。');
    const image = new Image(), url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      const ratio = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } catch {
      throw Error('圖片無法解碼，請改用其他圖片。');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob || blob.type !== 'image/jpeg') throw Error('無法建立底圖，請換一個檔案。');
  return blob;
}

// 位移跟著 SVG 的邏輯座標儲存。縮圖和放大檢視共用同一投影，不會變更上層筆跡。
export function placeBackground(node, bg, width, height) {
  const scale = bg.zoom / 100;
  node.setAttribute('width', width * scale);
  node.setAttribute('height', height * scale);
  node.setAttribute('x', (1 - scale) * width / 2 + bg.x);
  node.setAttribute('y', (1 - scale) * height / 2 + bg.y);
  node.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  node.style.pointerEvents = 'none';
}

// 同一教室的卡片與對話框共用在途請求；切換帳號、看板或撤回可見性後捨棄舊內容。
export function backgroundImages(getContext) {
  const loaded = new Map();
  let key;
  function clear() {
    loaded.clear();
  }
  function prune(activeId) {
    const context = getContext();
    if (context.key !== key || !context.valid) clear();
    key = context.key;
    const ids = new Set((context.board?.posts || []).map((p) => p.sketch?.background?.assetId));
    for (const id of loaded.keys()) if (activeId !== id && !ids.has(id)) loaded.delete(id);
  }
  function display(node, bg, postId, file, error) {
    if (!bg) {
      node.removeAttribute('href');
      delete node.dataset.asset;
      return;
    }
    const context = getContext(), id = bg.assetId;
    if (context.key !== key) { clear(); key = context.key; }
    if (node.dataset.asset === id && loaded.has(id)) return;
    node.dataset.asset = id;
    node.removeAttribute('href');
    const valid = () => getContext().key === context.key && getContext().valid;
    async function read() {
      const blob = file || await context.readImage(postId, id);
      if (blob.type !== 'image/jpeg' || !valid()) throw Error('底圖已無法存取。');
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
    const task = loaded.get(id) || read();
    loaded.set(id, task);
    task.then((url) => {
      if (valid() && node.dataset.asset === id && loaded.get(id) === task) node.setAttribute('href', url);
    }).catch(() => {
      if (loaded.get(id) === task) loaded.delete(id);
      if (node.dataset.asset === id) {
        delete node.dataset.asset;
        if (valid()) error?.();
      }
    });
  }
  return { display, prune, clear };
}
