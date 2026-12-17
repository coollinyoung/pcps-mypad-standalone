
/* 研習簡報與安裝首頁共用。QR 圖隨檔帶走，播放與投影無須連線。 */
(() => {
  const pick = id => document.getElementById(id);
  const project = pick('wsProject'), panel = pick('wsInstall');
  const intro = pick('wsCover');
  if (intro) {
    const first = document.querySelector('.slide.cover');
    first.replaceChildren(intro.content.cloneNode(true));
    first.classList.add('ws-cover');
  }
  const qr = (kind, target) => {
    // 投影圖、複製網址和下載 PNG 都從同一個參照項目取得。切換程式下載和研習教材時要一起替換，防止畫面和掃碼目的地不一致。
    const reference = document.querySelector('[data-ws-qr="'+kind+'"]');
    if (!reference) return;
    const url = reference.dataset.url;
    const png = reference.querySelector('img').src;
    project.querySelector('strong').textContent = kind==='install'?'掃碼開啟程式下載頁':'掃碼取得研習教材';
    project.querySelector('img').src = png;
    const link = project.querySelector('.ws-target');
    link.href = url; link.textContent = url;
    const pngLink = project.querySelector('[download]');
    pngLink.href = png;
    pngLink.download = document.body.dataset.workshop+(kind==='install'?'-download':'-workshop')+'.png';
    project.querySelector('[data-ws-copy]').dataset.wsCopy = url;
    openDialog(project, target);
  };
  function openDialog(dialog, opener) {
    const field = dialog.querySelector('.ws-url');
    field.hidden = true;
    dialog.querySelector('.ws-status').textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.addEventListener('close', () => {if(opener?.isConnected)opener.focus({preventScroll:true})},{once:true});
  }
  async function copy(button) {
    const dialog = button.closest('dialog, #download'), status = dialog.querySelector('.ws-status');
    const field = dialog.querySelector('.ws-url'), url = button.dataset.wsCopy;
    field.hidden = true;
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = '已複製連結。';
    } catch {
      field.value = url;
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = '請複製選取的網址。';
    }
  }
  document.addEventListener('click', event => {
    const action = event.target.closest('button,a');
    if (!action) return;
    if (action.matches('[data-ws-close]')) action.closest('dialog').close();
    if (action.matches('[data-ws-copy]')) copy(action);
    if (action.matches('[data-ws-open]')) openDialog(panel,action);
    if (action.matches('[data-ws-qr]')) qr(action.dataset.wsQr,action);
    if (action.matches('[data-ws-start]')) pick('next').click();
    if (action.matches('[data-ws-jump]')) location.hash = action.dataset.wsJump;
    if (action.matches('[data-ws-theme]') || (location.protocol==='file:' && action.id==='theme-link')) {
      event.preventDefault();
      const root = document.documentElement, green = root.dataset.theme !== 'forest';
      root.dataset.theme = green?'forest':'blue';
      action.textContent = green?'霧藍版':'墨綠版';
    }
  });
  if (panel) panel.addEventListener('click', e=>{ if(e.target===panel) panel.close() });
})();
