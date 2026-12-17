/**
 * 【繁體中文註解版】PDF 翻頁與縮放控制
 * 接收 PDF 載入器並管理頁碼、縮放、畫布與讀取狀態。
 * 快速換頁可能產生交錯繪製，舊的渲染工作必須取消或忽略；關閉時清理文件與畫布。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// One canvas/render task at a time; generation guards discard work after closing
// or choosing another attachment. The surrounding post viewer owns its Blob URL.
export function createPdfReader({
  load,
  canvas,
  stage,
  status,
  controls,
  onError = () => {},
  pixelRatio = () => globalThis.devicePixelRatio || 1,
}) {
  let task = null,
    doc = null,
    renderTask = null,
    epoch = 0,
    renderEpoch = 0,
    pageNumber = 1,
    zoom = 'fit',
    queue = Promise.resolve();
  function labels() {
    controls.page.value = String(pageNumber);
    controls.page.max = String(doc?.numPages || 1);
    controls.total.textContent = '/ ' + (doc?.numPages || '—') + ' 頁';
    controls.previous.disabled = !doc || pageNumber <= 1;
    controls.next.disabled = !doc || pageNumber >= doc.numPages;
    controls.page.disabled = !doc;
    controls.zoom.disabled = !doc;
  }
  async function dispose() {
    // 翻頁和關閉都可能發生在頁面繪製中。收尾時應處理未完成的工作，防止舊畫面蓋到新文件。
    epoch++;
    renderEpoch++;
    renderTask?.cancel();
    renderTask = null;
    const previous = task;
    task = null;
    doc = null;
    pageNumber = 1;
    zoom = 'fit';
    canvas.width = canvas.height = 1;
    labels();
    if (previous)
      try {
        await previous.destroy();
      } catch {}
  }
  function paint() {
    const run = epoch,
      revision = ++renderEpoch,
      pdf = doc,
      number = pageNumber;
    renderTask?.cancel();
    queue = queue
      .catch(() => {})
      .then(async () => {
        if (!pdf || run !== epoch || revision !== renderEpoch) return;
        status.textContent = '正在顯示第 ' + number + ' 頁…';
        const page = await pdf.getPage(number);
        if (run !== epoch || revision !== renderEpoch) return;
        const base = page.getViewport({ scale: 1 }),
          fit = Math.max(0.15, (stage.clientWidth - 40) / base.width),
          scale = zoom === 'fit' ? Math.min(3, fit) : Number(zoom),
          viewport = page.getViewport({ scale });
        const ratio = Math.min(
          2,
          pixelRatio(),
          Math.sqrt(16000000 / (viewport.width * viewport.height)),
        );
        canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
        canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
        canvas.style.width = viewport.width + 'px';
        canvas.style.height = viewport.height + 'px';
        canvas.setAttribute('aria-label', 'PDF 第 ' + number + ' 頁，共 ' + pdf.numPages + ' 頁');
        const rendering = page.render({
          canvasContext: canvas.getContext('2d'),
          viewport,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null,
        });
        renderTask = rendering;
        try {
          await rendering.promise;
          if (run === epoch && revision === renderEpoch) status.textContent = '';
        } finally {
          if (renderTask === rendering) renderTask = null;
        }
      })
      .catch((error) => {
        if (
          run !== epoch ||
          revision !== renderEpoch ||
          error.name === 'RenderingCancelledException'
        )
          return;
        status.textContent = 'PDF 無法顯示，可重新載入或下載檔案查看。';
        onError(error);
      });
    return queue;
  }
  async function open(bytes) {
    const cleanup = dispose(),
      run = epoch;
    await cleanup;
    if (run !== epoch) return;
    task = load(bytes);
    status.textContent = '正在讀取 PDF…';
    try {
      const pdf = await task.promise;
      if (run !== epoch) return;
      doc = pdf;
      controls.zoom.value = 'fit';
      labels();
      await paint();
    } catch (error) {
      if (run !== epoch) return;
      status.textContent =
        error.name === 'PasswordException'
          ? '這份 PDF 需要密碼，請下載後開啟。'
          : 'PDF 無法讀取，可重新載入或下載檔案查看。';
      onError(error);
    }
  }
  function go(value) {
    if (!doc) return;
    const next = Number(value);
    if (!Number.isInteger(next) || next < 1 || next > doc.numPages) {
      labels();
      return;
    }
    pageNumber = next;
    stage.scrollTop = 0;
    labels();
    paint();
  }
  controls.previous.onclick = () => go(pageNumber - 1);
  controls.next.onclick = () => go(pageNumber + 1);
  controls.page.onchange = () => go(controls.page.value);
  controls.zoom.onchange = () => {
    const value = controls.zoom.value;
    if (!['fit', '0.5', '0.75', '1', '1.5', '2'].includes(value)) return;
    zoom = value;
    paint();
  };
  labels();
  return {
    open,
    reset: dispose,
    resize() {
      if (doc && zoom === 'fit') paint();
    },
  };
}
