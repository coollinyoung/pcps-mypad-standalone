import { readSketchFile, placeBackground, backgroundImages } from './sketch-background.js';
import { inkWidths } from './wall-ink.js';
import { sketchBounds, sketchMarks, nextStep, pageWidth, pageHeight } from './sketch-board.js';

const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join('');
const svgNS = 'http://www.w3.org/2000/svg';
const viewBox = (height = pageHeight) => '0 0 ' + pageWidth + ' ' + height;
const style = `
#sketchDialog {position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;
  margin:0;border:0;padding:0;border-radius:0;background:white;color:#193e3c;box-sizing:border-box;
  font:500 15px/1.4 system-ui,sans-serif;overscroll-behavior:contain;}
#sketchDialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
#sketchDialog [hidden]{display:none!important}
#sketchDialog header,#sketchDialog footer,#sketchTools,#sketchDialog .sketchControls{
  display:flex;align-items:center;flex-wrap:wrap;gap:6px;position:static;margin:0;min-width:0}
#sketchDialog header,#sketchDialog footer{padding:10px 14px;background:#f3f8f7;color:#193e3c}
#sketchDialog header{border-bottom:1px solid #cee1de}
#sketchDialog footer{justify-content:center;border-top:1px solid #cee1de;padding-bottom:max(10px,env(safe-area-inset-bottom))}
#sketchDialog :is(input,button,select){font:inherit;line-height:1.35;height:auto;width:auto;min-height:40px;
  box-sizing:border-box;max-width:100%;padding:7px 11px;border:1px solid #c5d9d5;border-radius:11px;
  background:white;color:#193e3c;box-shadow:none;margin:0;white-space:nowrap}
#sketchDialog button{cursor:pointer;font-weight:600}
#sketchDialog :is(button,select):disabled{opacity:.46;cursor:default}
#sketchDialog :is(button,select):focus-visible{outline:3px solid #9864dd;outline-offset:1px}
#sketchDialog button[aria-pressed=true],#sketchDialog #sketchSave{background:#116e68;color:#fff;border-color:#116e68}
#sketchDialog #sketchTitle{flex:1 1 150px;min-width:90px;font-weight:700}
#sketchDialog #sketchSection{max-width:min(40vw,240px)}
#sketchInfo{flex:1 1 130px;overflow-wrap:anywhere}
#sketchLabel{max-width:40vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#sketchDialog #sketchNotice{font-size:14px;color:#356563;line-height:1.45;overflow-wrap:anywhere}
#sketchDialog #sketchNotice[data-error=true]{color:#ac2517}
#sketchDialog main{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;min-height:0;min-width:0;max-width:none;width:auto;
  position:static;margin:0;padding:0;background:#e4edeb;overflow:hidden}
#sketchSurface{display:block;touch-action:none;user-select:none;background:white;width:100%;height:100%;outline:none}
#sketchDialog #sketchTools{justify-content:center}
#sketchDialog #sketchView{display:flex;align-items:center;justify-content:center;gap:6px;max-width:100%;min-width:0}
#sketchDialog #sketchViewZoom{width:clamp(88px,14vw,210px);min-width:54px;accent-color:#116e68;padding:0;cursor:pointer}
#sketchViewPercent{min-width:4ch;text-align:right;font-variant-numeric:tabular-nums}
#sketchDialog #sketchHand:disabled{opacity:1}
#sketchDialog #sketchTools svg,#sketchDialog #sketchHand svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;
  stroke-linecap:round;stroke-linejoin:round;vertical-align:middle;margin-right:4px}
#sketchDialog #sketchBackgroundTools{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
#sketchDialog #sketchImageControls{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
#sketchDialog #sketchZoom{width:clamp(95px,13vw,200px);min-height:30px;accent-color:#116e68;padding:0}
#sketchDialog #sketchPercent{width:44px;font-variant-numeric:tabular-nums}
#sketchDialog #sketchRemove{color:#a63825}
#sketchDialog #sketchColors{gap:3px}
#sketchDialog #sketchColors button{border-radius:50%;background:var(--ink);border:5px solid white;min-height:34px;
  width:34px;padding:0;box-shadow:0 0 0 1px #c6d7d5}
#sketchDialog #sketchColors [aria-pressed=true]{box-shadow:0 0 0 2px #214442}
#sketchDialog #sketchClear{color:#a63825}
#sketchDialog footer>div:last-child{justify-content:center}
@media(max-width:1000px){
 #sketchDialog header #sketchInfo:empty,#sketchDialog header #sketchLabel:empty{display:none}
 #sketchDialog header #sketchSection,#sketchDialog header #sketchMode{max-width:25vw}
 #sketchDialog header #sketchTitle{flex-basis:100px}
 #sketchDialog #sketchSave{margin-left:auto}
}
@media(max-width:760px){
 #sketchDialog header,#sketchDialog footer{padding:6px;gap:4px}
 #sketchDialog :is(button,select,input){font-size:14px;padding:6px;min-height:36px}
 #sketchDialog #sketchTools svg{display:none}
 #sketchDialog .sketchControls,#sketchDialog #sketchTools{gap:4px}
}
#sketchDialog #sketchOptions{justify-content:center}
#sketchDialog #sketchBadge{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;
  width:min(356px,calc(100vw - 20px));max-width:100%}
#sketchDialog #sketchBadge button{display:grid;justify-items:center;gap:2px;padding:3px 0;
  border:2px solid transparent;background:transparent;font-size:clamp(12px,3.45vw,14px);line-height:1.25}
#sketchDialog #sketchBadge button:hover{background:#e7f2f0}
#sketchDialog #sketchBadge button[aria-pressed=true]{border-color:#108279;color:#085851;background:#e1f3ef}
#sketchDialog #sketchBadge svg{width:clamp(28px,8.8vw,37px);height:auto;aspect-ratio:1}
@media(max-width:480px){
 #sketchDialog #sketchView{width:100%;font-size:14px;gap:4px}
 #sketchDialog #sketchViewZoom{flex:1}
}
@media(max-height:480px){
 #sketchDialog header,#sketchDialog footer{gap:3px;padding:3px 6px}
 #sketchDialog :is(button,select,input){min-height:32px;padding:4px 6px;font-size:13px}
 #sketchDialog footer{max-height:42dvh;overflow:auto}
 #sketchDialog #sketchBadge svg{width:25px}
 #sketchDialog #sketchBadge button{font-size:12px;gap:0;padding:1px 0}
}
body:has(#sketchDialog[open]){overflow:hidden}
`;

// 使用與牆面相同的 SVG 繪製函式。對話框獨立於看板重繪，輪詢不會中斷筆勢。
export function setupSketch({
  api,
  getContext,
  refresh,
  path,
  tools,
  palette,
  stampChoices,
  figurePicker, figureBox, inkCursor, eraseBox, intersectsInk,
  icon,
  choices,
  closeTools,
}) {
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'sketchLaunch';
  launch.className = 'tool';
  launch.hidden = true;
  launch.innerHTML =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="15" rx="2"/><path d="M12 18v4m-5 0h10M6 13l4-5 3 4 4-5"/></svg>共作白板';
  launch.style.whiteSpace = 'nowrap';
  choices.append(launch);
  const dialog = document.createElement('dialog');
  dialog.id = 'sketchDialog';
  dialog.setAttribute('aria-label', '共作白板');
  dialog.innerHTML = `<style>${style}</style>
    <header><strong id="sketchLabel">共作白板</strong>
      <input id="sketchTitle" maxlength="120" aria-label="白板標題" placeholder="白板標題">
      <select id="sketchSection" aria-label="發文欄位"></select>
      <select id="sketchMode" aria-label="共作範圍"></select>
      <div id="sketchBackgroundTools" hidden>
        <button type="button" id="sketchChoose">上傳底圖</button>
        <input hidden type="file" id="sketchFile" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf">
        <div id="sketchImageControls" hidden>
          <input type="range" id="sketchZoom" min="10" max="500" step="1" value="100" aria-label="底圖縮放百分比">
          <output id="sketchPercent" for="sketchZoom">100%</output>
          <button type="button" id="sketchPan" aria-pressed="false">移動底圖</button>
          <button type="button" id="sketchCenter" title="還原 100% 並置中">重設底圖</button>
          <button type="button" id="sketchRemove">移除底圖</button>
        </div>
      </div>
      <span id="sketchInfo"></span>
      <button id="sketchCancel">取消</button><button id="sketchSave">收回並發文</button>
    </header>
    <main><svg id="sketchSurface" tabindex="-1" autofocus viewBox="${viewBox()}" aria-label="白板畫布" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <image id="sketchBackground"/><g id="sketchDrawn"></g><g id="sketchLive"></g>
    </svg></main>
    <footer>
      <div id="sketchView" role="group" aria-label="個人視角">
        <button type="button" id="sketchHand" aria-pressed="false" title="拖曳整張白板，也可用雙指或三指平移">手型</button>
        <label for="sketchViewZoom">畫面</label>
        <input type="range" id="sketchViewZoom" min="10" max="600" step="1" value="100" aria-label="畫面縮放百分比" title="在白板上滾動滑鼠滾輪，以游標位置縮放">
        <output id="sketchViewPercent" for="sketchViewZoom">100%</output>
        <button type="button" id="sketchOrigin" title="回到初始位置與 100%">回復原點</button>
      </div>
      <div id="sketchTools" role="group" aria-label="白板工具"></div>
      <div class="sketchControls" id="sketchOptions">
        <div id="sketchColors" class="sketchControls" aria-label="顏色"></div>
        <div id="sketchBadge" role="group" aria-label="獎勵圖章" hidden></div>
        <select id="sketchWidth" aria-label="筆畫粗細"><option>細</option><option selected>中</option><option>粗</option></select>
        <button id="sketchUndo">復原</button><button id="sketchClear">清空</button>
      </div>
      <div class="sketchControls"><span id="sketchNotice" role="status" aria-live="polite"></span><button id="sketchRetry" hidden>重試</button></div>
    </footer>`;
  document.body.append(dialog);
  const el = (key) => dialog.querySelector('#sketch' + key);
  const surface = el('Surface'),
    paper = surface.parentElement;
  const board = () => getContext().board;
  let session = null,
    gesture = null,
    tool = 'pen',
    selectedStamp = 0,
    color = 0;
  const isOwner = () => board()?.role === 'teacher' && board().isBoardOwner && !board().studentView;
  const enabled = () => getContext().valid && board()?.settings?.sketchBoard === true;
  const canWrite = (state) => enabled() && state?.write === true;
  const accessNotice = (state) => (canWrite(state) ? '每筆自動儲存' : '目前僅供檢視');
  function fit() {
    const s = session;
    if (!s || !paper.clientWidth || !paper.clientHeight) return;
    if (!s.postId && !s.state.height) {
      const ratio = paper.clientHeight / paper.clientWidth;
      s.state.height = Math.max(400, Math.min(2000, Math.round(pageWidth * ratio)));
    }
    const height = s.state.height || pageHeight;
    // 只有視窗移動。底圖與筆跡永遠使用同一套白板座標。
    const scale = Math.min(paper.clientWidth / pageWidth, paper.clientHeight / height) * s.zoom / 100;
    const width = paper.clientWidth / scale, visibleHeight = paper.clientHeight / scale;
    const left = (pageWidth - width) / 2 + s.offsetX, top = (height - visibleHeight) / 2 + s.offsetY;
    surface.setAttribute('viewBox', [left, top, width, visibleHeight].join(' '));
    // 空白區仍可依點陣辨認拖曳方向。
    const gap = 32 * scale * 2 ** Math.round(Math.log2(1 / scale));
    surface.style.backgroundImage = s.hand || s.offsetX || s.offsetY || s.zoom !== 100
      ? 'radial-gradient(circle, #d7e5e3 1px, transparent 1.2px)' : 'none';
    surface.style.backgroundSize = gap + 'px ' + gap + 'px';
    surface.style.backgroundPosition = (-left * scale - gap / 2) + 'px ' + (-top * scale - gap / 2) + 'px';
    el('ViewZoom').value = s.zoom;
    el('ViewPercent').textContent = s.zoom + '%';
  }
  el('Hand').insertAdjacentHTML('afterbegin', icon('hand'));
  el('Hand').onclick = () => {
    if (!session || gesture || !canWrite(session.state)) return;
    session.hand = !session.hand;
    session.pan = false;
    renderTools();
    fit();
  };
  el('ViewZoom').oninput = () => {
    if (!session) return;
    if (!gesture) session.zoom = Number(el('ViewZoom').value);
    fit();
  };
  el('Origin').onclick = () => {
    if (!session || gesture) return;
    session.zoom = 100;
    session.offsetX = session.offsetY = 0;
    fit();
  };
  new ResizeObserver(fit).observe(paper);
  function report(text, error = false) {
    el('Notice').textContent = text;
    el('Notice').dataset.error = String(error);
  }
  function currentSection() {
    return board().sections.find(
      (s) => s.id === (session.postId ? session.sectionId : el('Section').value),
    );
  }
  function scopes(selectDefault = false) {
    const section = currentSection(),
      group = section?.postingGroupId;
    const options = [new Option('僅教師書寫', 'teacher')];
    if (group && section.postingGroupName)
      options.push(new Option('小組共作 · ' + section.postingGroupName, 'group'));
    if (section && !group) options.push(new Option('全班共作', 'class'));
    el('Mode').replaceChildren(...options);
    const mode = selectDefault ? (group ? 'group' : 'teacher') : session.state.mode;
    if (
      !selectDefault &&
      ((mode === 'group' && group !== session.state.groupId) || (mode === 'class' && group))
    ) {
      const changed = new Option('欄位已改組 · 請重新指定', 'changed');
      changed.disabled = true;
      el('Mode').add(changed);
      el('Mode').value = 'changed';
    } else el('Mode').value = options.some((o) => o.value === mode) ? mode : 'teacher';
  }
  function selectedScope() {
    return { mode: el('Mode').value, groupId: currentSection()?.postingGroupId || null };
  }
  // 新白板等確認發文才上傳。既有白板的底圖與筆跡使用同一佇列，避免尚未存妥便離開。
  const images = backgroundImages(getContext);
  const controls = el('BackgroundTools');
  const manage = (s) => isOwner() && canWrite(s?.state);
  function background(s) {
    const queued = s.pending.find((op) => op.sketchAction === 'background');
    return s.preview || (queued ? queued.background : s.state.background);
  }
  function paintBackground(s) {
    const bg = background(s);
    const node = el('Background');
    if (bg) {
      placeBackground(node, bg, pageWidth, s.state.height || pageHeight);
      el('Zoom').value = bg.zoom;
      el('Percent').textContent = bg.zoom + '%';
    }
    images.display(node, bg, s.postId, bg?.assetId === s.localAssetId ? s.localImage : null, () => report('底圖讀取失敗，請重新開啟白板。', true));
  }
  function backgroundTools(s, busy) {
    controls.hidden = !manage(s);
    const exists = !!background(s);
    el('ImageControls').hidden = !exists;
    el('Choose').textContent = exists ? '更換底圖' : '上傳底圖';
    for (const control of controls.querySelectorAll('button,input')) control.disabled = busy || !!s.loading;
    el('Choose').disabled ||= board().settings?.uploads === false;
    el('Choose').title = board().settings?.uploads === false ? '請先開啟檔案上傳' : 'JPG、PNG、WebP、GIF 或 PDF（選取一頁），原檔上限 100 MB';
    if (!manage(s) || !exists) s.pan = false;
    el('Pan').setAttribute('aria-pressed', String(!!s.pan));
    paintBackground(s);
  }
  function uploadImage(s, file, assetId) {
    return getContext().uploadImage({
      file, id: assetId, name: 'MyPad-白板底圖.jpg', source: 'upload', mime: 'image/jpeg',
    }, () => {
      if (session !== s || !manage(s)) throw Error('目前無法修改底圖。');
    });
  }
  function setBackground(s, next) {
    s.preview = null;
    if (!manage(s) || session !== s || s.loading || s.blocked || s.publishing || s.pending.length) {
      if (session === s) paintBackground(s);
      return;
    }
    if (!s.postId) {
      s.state.background = next;
      if (!next) s.localImage = null;
      renderTools();
    } else enqueue('background', { background: next, backgroundRevision: s.state.backgroundRevision || 0 });
  }
  el('Choose').onclick = () => el('File').click();
  el('File').onchange = async () => {
    const s = session, file = el('File').files[0];
    el('File').value = '';
    if (!file || !manage(s) || s.loading) return;
    s.loading = true;
    const previous = s.state.backgroundRevision;
    renderTools();
    report('準備底圖中…');
    try {
      const image = await readSketchFile(file, getContext().loadPdf, () => session === s && manage(s));
      if (session !== s || !manage(s)) return;
      if (!image) return report('已取消選擇底圖。');
      const assetId = uid();
      if (s.postId) {
        report('上傳底圖中…');
        await uploadImage(s, image, assetId);
      }
      if (session !== s || !manage(s)) return;
      if (s.state.backgroundRevision !== previous) throw Error('底圖已更新，請重新選取。');
      s.loading = false;
      s.pan = false;
      s.localImage = image;
      s.localAssetId = assetId;
      setBackground(s, { assetId, zoom: 100, x: 0, y: 0 });
      if (!s.postId) report('底圖已加入草稿，收回並發文後保存。');
    } catch (err) {
      if (session === s) report(err.message || '底圖上傳失敗。', true);
    } finally {
      if (session === s) { s.loading = false; renderTools(); }
    }
  };
  el('Zoom').oninput = () => {
    const s = session;
    if (!manage(s) || !background(s)) return;
    const zoom = Number(el('Zoom').value);
    s.preview = { ...background(s), zoom };
    const clamp = (v, size) => Math.sign(v) * Math.min(Math.abs(v), Math.floor(size * zoom / 200));
    s.preview.x = clamp(s.preview.x, pageWidth);
    s.preview.y = clamp(s.preview.y, s.state.height);
    paintBackground(s);
  };
  el('Zoom').onchange = () => {
    if (session?.preview) setBackground(session, session.preview);
  };
  el('Pan').onclick = () => {
    session.hand = false;
    session.pan = !session.pan;
    renderTools();
    report(session.pan ? '拖曳調整底圖位置，再按「移動底圖」返回畫筆。' : '已返回畫筆。');
  };
  el('Center').onclick = () => setBackground(session, { ...background(session), zoom: 100, x: 0, y: 0 });
  el('Remove').onclick = () => {
    if (confirm('只移除底圖？白板筆跡會保留。')) setBackground(session, null);
  };
  let selectedFigure = 'rectangle';
  const picker = figurePicker(dialog, key => {
    if (!session || !canWrite(session.state)) return;
    session.hand = session.pan = false;
    tool = 'figure';
    selectedFigure = key;
    renderTools();
  });
  function renderTools() {
    const s = session;
    if (!s) return;
    const view = !canWrite(s.state),
      busy = s.loading || s.publishing || s.blocked || !!s.pending.length;
    if (view) picker.close();
    el('Hand').disabled = view;
    el('Hand').setAttribute('aria-pressed', String(s.hand || view));
    el('Tools').hidden = el('Options').hidden = view;
    el('Mode').hidden = view || !isOwner();
    el('Mode').disabled = busy;
    el('Clear').hidden = view || !isOwner();
    el('Clear').disabled = busy || !s.marks.length;
    el('Undo').disabled = !s.marks.some((m) => m.mine) || s.publishing;
    el('Badge').hidden = view || tool !== 'stamp';
    for (const button of el('Badge').children)
      button.setAttribute('aria-pressed', Number(button.dataset.stamp) === selectedStamp);
    el('Colors').hidden = tool === 'stamp' || tool === 'eraser' || tool === 'box';
    el('Width').hidden = tool === 'eraser' || tool === 'box';
    el('Save').textContent = !s.postId ? '收回並發文' : view ? '關閉' : '收回白板';
    el('Save').disabled = s.loading || s.publishing || (!!s.pending.length && !s.blocked);
    el('Cancel').hidden = !!s.postId;
    el('Cancel').disabled = el('Title').disabled = el('Section').disabled = s.publishing;
    el('Retry').hidden = !s.blocked;
    // 先確認底圖仍可移動。平移和唯讀導覽優先於九種書寫、標記與擦除工具。
    backgroundTools(s, busy);
    surface.style.cursor = gesture?.hand ? 'grabbing' : view || s.hand ? 'grab' : s.pan ? 'move' : inkCursor;
    for (const b of el('Tools').children) b.setAttribute('aria-pressed', !s.hand && !s.pan && b.dataset.kind === tool);
    for (const [i, b] of Array.from(el('Colors').children).entries())
      b.setAttribute('aria-pressed', i === color);

    const group = s.state.groupName;
    el('Info').textContent = s.postId
      ? (s.state.mode === 'group' ? group || '原組別' : s.state.mode === 'class' ? '全班' : '教師') +
        (view ? ' · 唯讀' : ' · 可書寫')
      : '';
  }
  for (const [key, label] of tools) {
    if (key === 'hand') continue;
    const b = document.createElement('button');
    b.dataset.kind = key;
    b.innerHTML = (key === 'step' ? '' : icon(key)) + label;
    b.onclick = () => {
      if (key === 'figure') { picker.open(selectedFigure); return; }
      if (session) session.hand = session.pan = false;
      tool = key;
      if (key === 'hi') color = 3;
      if (key === 'box') report(board().role === 'teacher' ? '拖出矩形，放開擦除範圍內相交的整筆。' : '拖出矩形，放開只擦除自己的筆跡。');
      else report('');
      renderTools();
    };
    el('Tools').append(b);
  }
  palette.forEach(([c, name], i) => {
    const b = document.createElement('button');
    b.style.setProperty('--ink', c);
    b.setAttribute('aria-label', name + '色');
    b.onclick = () => {
      color = i;
      renderTools();
    };
    el('Colors').append(b);
  });
  // 重用牆面畫筆的圖章圖文，兩組工具的選取狀態各自獨立。
  for (const source of stampChoices.children) {
    const button = source.cloneNode(true);
    button.type = 'button';
    button.onclick = () => {
      if (!canWrite(session?.state)) return;
      session.hand = session.pan = false;
      selectedStamp = Number(button.dataset.stamp);
      renderTools();
    };
    el('Badge').append(button);
  }

  // 本機尚未確認的操作套到最新投影。即使另一組員先寫入，也不會用舊畫面覆蓋新作品。
  function draw() {
    const s = session;
    let marks = [...s.state.marks];
    for (const op of s.pending) {
      if (op.sketchAction === 'append' && !marks.some((m) => m.id === op.operationId))
        marks.push({ ...op.mark, id: op.operationId, mine: true });
      if (op.sketchAction === 'erase') {
        const ids = new Set(op.markIds || [op.markId]);
        marks = marks.filter((m) => !ids.has(m.id));
      }
    }
    s.marks = marks;
    el('Drawn').replaceChildren(
      ...marks.map((m) => {
        const node = path(m);
        node.dataset.mark = m.id;
        node.style.pointerEvents = 'painted';
        return node;
      }),
    );
    renderTools();
  }
  function reset() {
    picker.close();
    launch.hidden = true;
    touches.clear();
    session = gesture = null;
    document.getElementById('sketchPageDialog')?.close();
    images.display(el('Background'), null);
    images.prune();
    el('Live').replaceChildren();
    el('Drawn').replaceChildren();
    el('Title').value = '';
    el('Section').replaceChildren();
    el('Mode').replaceChildren();
    el('Label').textContent = el('Info').textContent = '';
    report('');
    if (dialog.open) dialog.close();
  }
  function leave() {
    reset();
    update();
  }
  function update() {
    images.prune(session && background(session)?.assetId);
    launch.hidden = !enabled() || !isOwner();
    const s = session;
    if (!s) return;
    const b = board();
    if (!getContext().valid || !b || s.key !== getContext().key) return reset();
    const revision = b.settingRevisions.sketchBoard;
    const changed = s.settingRevision !== revision;
    if (!s.postId) {
      if (!enabled() || !isOwner() || changed) reset();
      return;
    }
    const p = b.posts.find((p) => p.id === s.postId),
      x = p?.sketch;
    if (!Array.isArray(x?.marks)) return reset();
    if (x.rev < s.state.rev && !changed) return;
    // 開關或權限變更時保留已開啟的作品。換掉操作佇列，讓舊的儲存回應無法恢復畫筆。
    if (changed || x.epoch !== s.state.epoch || x.write !== s.state.write) {
      const interrupted = !!gesture || !!s.pending.length;
      touches.clear();
      gesture = null;
      el('Live').replaceChildren();
      document.getElementById('sketchPageDialog')?.close();
      session = { ...s, loading: false, pan: false, preview: null, settingRevision: revision, pending: [], blocked: false, writing: false };
      report(
        interrupted ? '共作權限已變更，請確認畫面上的筆跡。' : accessNotice(x),
        interrupted,
      );
    }
    if (session.state.backgroundRevision !== x.backgroundRevision) {
      session.preview = null;
      if (gesture?.pan) gesture = null;
    }
    session.state = x;
    session.sectionId = p.sectionId;
    el('Label').textContent = p.title;
    scopes();
    draw();
  }
  function open(postId) {
    const b = board();
    if (session || !getContext().valid || !b || b.deleted) return;
    // 點擊時重新查詢可見貼文，避免使用切換權限或隱藏貼文前的縮圖資料。
    const p = postId ? b.posts.find((post) => post.id === postId) : null;
    if (postId ? !Array.isArray(p?.sketch?.marks) : !enabled() || !isOwner()) return;
    session = {
      key: getContext().key,
      settingRevision: b.settingRevisions.sketchBoard,
      zoom: 100, offsetX: 0, offsetY: 0, hand: false,
      createId: uid(),
      postId: p?.id,
      sectionId: p?.sectionId,
      state: p?.sketch || { marks: [], write: true, mode: 'teacher', next: 1 },
      pending: [],
      blocked: false,
      publishing: false,
      writing: false,
    };
    tool = 'pen';
    color = 0;
    el('Label').textContent = p?.title || '';
    el('Section').hidden = el('Title').hidden = !!p;
    el('Title').value = '';
    el('Section').replaceChildren(...b.sections.map((s) => new Option(s.name, s.id)));
    scopes(!p);
    report(p ? accessNotice(p.sketch) : '選擇欄位及共作範圍，也可以發出空白白板。');
    draw();
    dialog.showModal();
    fit();
  }
  launch.onclick = (e) => {
    e.stopPropagation();
    closeTools();
    open();
  };
  el('Section').onchange = () => scopes(true);
  el('Mode').onchange = () => {
    if (session?.postId && isOwner()) enqueue('scope', selectedScope());
  };
  async function flush() {
    const s = session;
    if (!s || s.writing || s.blocked || !s.pending.length) return;
    s.writing = true;
    report('儲存中…');
    try {
      while (session === s && s.pending.length && !s.blocked) {
        const op = s.pending[0];
        const response = await api('saveWallInk', getContext().token, op);
        if (session !== s || s.pending[0] !== op) return;
        if (response.sketch.rev >= s.state.rev) s.state = response.sketch;
        if (op.sketchAction === 'scope') scopes();
        if (op.sketchAction === 'background') s.localImage = null;
        s.pending.shift();
        draw();
      }
      if (session === s) {
        report('已儲存');
        refresh();
      }
    } catch (error) {
      if (session !== s) return;
      s.blocked = true;
      report(error.message || '無法儲存，請重試。', true);
      renderTools();
      refresh();
    } finally {
      s.writing = false;
    }
  }
  el('Retry').onclick = () => {
    session.blocked = false;
    renderTools();
    flush();
  };
  window.addEventListener('online', async () => {
    const s=session;
    if(!s?.blocked || s.pending[0]?.sketchAction!=='append')return;
    try { await refresh(); } catch { return; }
    if(s!==session || !s.blocked || s.key!==getContext().key || !canWrite(s.state) ||
       s.pending[0]?.epoch!==s.state.epoch || s.settingRevision!==board().settingRevisions.sketchBoard)return;
    // 原操作識別提供冪等確認，不重播清除或刪除。
    if(s.pending.some(op=>op.sketchAction!=='append'))return;
    s.blocked=false;renderTools();flush();
  });
  function enqueue(action, data = {}) {
    const s = session;
    if (!canWrite(s?.state) || s.publishing || s.blocked) return;
    if (!s.postId) {
      if (action === 'append') s.state.marks.push({ ...data.mark, mine: true, id: uid() });
      if (action === 'erase') {
        const ids = new Set(data.markIds || [data.markId]);
        s.state.marks = s.state.marks.filter((m) => !ids.has(m.id));
      }
      if (action === 'clear') s.state.marks = [];
      s.state.next = nextStep(s.state.marks);
      draw();
      return;
    }
    s.pending.push({
      operationId: uid(),
      sketchAction: action,
      postId: s.postId,
      epoch: s.state.epoch,
      rev: s.state.rev,
      settingRevision: s.settingRevision,
      ...data,
    });
    draw();
    flush();
  }
  function cancel() {
    const s = session;
    if (!s || s.publishing) return;
    if (s.pending.length && !confirm('仍有筆跡未確認儲存。確定要離開嗎？')) return;
    if (!s.postId && (s.marks.length || s.localImage || el('Title').value.trim()) && !confirm('捨棄這份尚未發文的白板嗎？')) return;
    leave();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    if (gesture) { touches.clear(); discardInput(); return; }
    cancel();
  };
  el('Cancel').onclick = cancel;
  el('Save').onclick = async () => {
    const s = session;
    if (!s || s.publishing || s.loading) return;
    if (s.postId) {
      cancel();
      return;
    }
    const title = el('Title').value.trim() || '共作白板';
    if (!currentSection()) {
      report('請先新增發文欄位。', true);
      return;
    }
    s.publishing = true;
    renderTools();
    report('發文中…');
    try {
      if (s.localImage) await uploadImage(s, s.localImage, s.state.background.assetId);
      if (session !== s) return;
      await api('saveWallInk', getContext().token, {
        sketchAction: 'create',
        operationId: s.createId,
        settingRevision: s.settingRevision,
        sectionId: el('Section').value,
        title,
        ...selectedScope(),
        height: s.state.height,
        ...(s.state.background ? { background: s.state.background } : {}),
        marks: sketchMarks(s.marks, s.state.height),
      });
      if (session !== s) return;
      leave();
      refresh();
    } catch (error) {
      if (session !== s) return;
      s.publishing = false;
      report(error.message || '未能發文，請重試。', true);
      renderTools();
    }
  };
  el('Undo').onclick = () => {
    const mark = [...session.marks].reverse().find((m) => m.mine);
    if (mark) enqueue('erase', { markId: mark.id });
  };
  el('Clear').onclick = () => {
    if (isOwner() && confirm('清空這張白板的所有筆跡？')) enqueue('clear');
  };

  // 個人視角只留在目前視窗。滾輪前後讓游標下的白板座標保持不變。
  const limitOffset = (v) => Math.max(-950000, Math.min(950000, v));
  const touches = new Map();
  const centroid = () => {
    let x = 0, y = 0;
    for (const p of touches.values()) { x += p.x; y += p.y; }
    return { x: x / touches.size, y: y / touches.size };
  };
  function anchorHand(s) {
    gesture = { multi: true, hand: true, ...centroid(), ox: s.offsetX, oy: s.offsetY,
      scale: surface.getScreenCTM().a };
    surface.style.cursor = 'grabbing';
  }
  function moveHand(s, p) {
    const { x, y, ox, oy, scale } = gesture;
    s.offsetX = limitOffset(ox - (p.x - x) / scale);
    s.offsetY = limitOffset(oy - (p.y - y) / scale);
    fit();
  }
  surface.addEventListener('wheel', (e) => {
    const s = session;
    if (!s || !e.cancelable || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (gesture || touches.size) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? paper.clientHeight : 1);
    const factor = Math.exp(-Math.max(-300, Math.min(300, delta)) / 600);
    const step = Math.sign(-delta);
    const next = Math.min(600, Math.max(10, Math.round(s.zoom * factor) === s.zoom
      ? s.zoom + step : Math.round(s.zoom * factor)));
    if (next === s.zoom) return;
    const [x, y] = point(e);
    const ratio = 1 - s.zoom / next;
    s.offsetX = limitOffset(s.offsetX + (x - pageWidth / 2 - s.offsetX) * ratio);
    s.offsetY = limitOffset(s.offsetY + (y - (s.state.height || pageHeight) / 2 - s.offsetY) * ratio);
    s.zoom = next;
    fit();
  }, { passive: false });
  function discardInput() {
    if (gesture?.pan && session) { session.preview = null; paintBackground(session); }
    gesture = null;
    el('Live').replaceChildren();
    if (session) renderTools();
  }
  dialog.addEventListener('close', () => touches.clear());
  window.addEventListener('blur', () => {
    touches.clear();
    if (session && gesture) discardInput();
  });
  // 指數改變就重設拖曳基準。最後一指離開前不重新落筆或切換原先工具。
  function endTouch(e) {
    if (!touches.delete(e.pointerId) || !gesture?.multi) return false;
    if (touches.size && session) anchorHand(session);
    else discardInput();
    return true;
  }

  function point(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(surface.getScreenCTM().inverse());
    return [p.x, p.y].map((v) => Math.round(v * 100) / 100);
  }
  surface.onpointerdown = (e) => {
    const s = session;
    if (!s || e.button !== 0) return;
    if (e.pointerType === 'touch') {
      if (gesture && !touches.size) return;
      e.preventDefault();
      surface.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        discardInput();
        anchorHand(s);
        return;
      }
    }
    if (gesture) return;
    if (s.hand || !canWrite(s.state)) {
      e.preventDefault();
      surface.setPointerCapture(e.pointerId);
      gesture = { id: e.pointerId, hand: true, x: e.clientX, y: e.clientY,
        ox: s.offsetX, oy: s.offsetY, scale: surface.getScreenCTM().a };
      surface.style.cursor = 'grabbing';
      return;
    }
    if (
      !canWrite(s?.state) ||
      s.blocked ||
      s.loading ||
      s.publishing ||
      s.pending.some((op) => ['scope', 'clear'].includes(op.sketchAction))
    )
      return;
    e.preventDefault();
    if (s.pan && manage(s) && background(s)) {
      if (s.pending.length) return;
      surface.setPointerCapture(e.pointerId);
      gesture = { id: e.pointerId, pan: true, start: point(e), bg: background(s) };
      return;
    }
    if (tool === 'box') {
      surface.setPointerCapture(e.pointerId);
      const box = eraseBox(point(e), 1 / surface.getScreenCTM().a);
      gesture = { id: e.pointerId, box, candidates: new Set(s.marks.map(m => m.id)) };
      el('Live').replaceChildren(box.el);
      return;
    }
    if (tool === 'eraser') {
      const id = e.target.closest('[data-mark]')?.dataset.mark;
      const mark = s.marks.find((m) => m.id === id);
      if (!mark) return;
      if (mark.mine || board().role === 'teacher') {
        // 觸控先保留擦除意圖，等放開才提交，讓第二指有機會改為平移。
        if (e.pointerType === 'touch') gesture = { id: e.pointerId, erase: id };
        else enqueue('erase', { markId: id });
      }
      else report('只能擦除自己的筆跡。', true);
      return;
    }
    const p = point(e);
    const mark = {
      type: tool,
      a: '',
      points: [p],
      w: inkWidths[tool][el('Width').selectedIndex],
      c: palette[color][0],
    };
    if (tool === 'figure') {
      mark.figure = selectedFigure;
      mark.points = figureBox(selectedFigure, p, p, 1 / surface.getScreenCTM().a);
    }
    if (tool === 'stamp') mark.badge = selectedStamp;
    if (tool === 'step') mark.number = Math.max(s.state.next, nextStep(s.marks));
    if (tool === 'arrow' || tool === 'line') {
      mark.end = '';
      mark.points.push(p);
    }
    surface.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, mark, start: p };
    el('Live').replaceChildren(path(mark));
  };
  surface.onpointermove = (e) => {
    if (touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (gesture?.multi) {
        if (touches.size === 2 || touches.size === 3) moveHand(session, centroid());
        return;
      }
    }
    if (gesture?.id !== e.pointerId || gesture.erase) return;
    if (gesture.box) { gesture.box.move(point(e)); return; }
    if (gesture.hand) {
      moveHand(session, { x: e.clientX, y: e.clientY });
      return;
    }
    if (gesture.pan) {
      const { start, bg } = gesture, p = point(e);
      const offset = (v, size) => Math.round(Math.sign(v) * Math.min(Math.abs(v), size * bg.zoom / 200));
      session.preview = { ...bg,
        x: offset(bg.x + p[0] - start[0], pageWidth),
        y: offset(bg.y + p[1] - start[1], session.state.height) };
      paintBackground(session);
      return;
    }
    const { mark } = gesture,
      pts = mark.points;
    if (mark.type === 'step' || mark.type === 'stamp') return;
    const p = point(e),
      last = pts[pts.length - 1];
    if (mark.type === 'figure') mark.points = figureBox(mark.figure, gesture.start, p, 1 / surface.getScreenCTM().a);
    else if (mark.type === 'arrow' || mark.type === 'line') pts[1] = p;
    else if (pts.length < 5000 && Math.hypot(last[0] - p[0], last[1] - p[1]) >= 1.5) pts.push(p);
    el('Live').replaceChildren(path(mark));
  };
  surface.onpointerup = (e) => {
    if (endTouch(e) || gesture?.id !== e.pointerId) return;
    if (gesture.box) {
      const { box, candidates } = gesture;
      box.move(point(e));
      discardInput();
      if (!box.valid || !canWrite(session?.state)) return;
      // 只送出開始框選時已看見且有權擦除的筆跡，保留同學剛補上的內容。
      const teacher = board().role === 'teacher';
      const markIds = session.marks.filter(m => candidates.has(m.id) && (teacher || m.mine) &&
        intersectsInk(m, box)).map(m => m.id);
      if (markIds.length) enqueue('erase', { markIds });
      else report('範圍內沒有可擦除的筆跡。');
      return;
    }
    if (gesture.erase) {
      const markId = gesture.erase;
      gesture = null;
      enqueue('erase', { markId });
      return;
    }
    surface.onpointermove(e);
    if (gesture.hand) {
      gesture = null;
      surface.style.cursor = 'grab';
      return;
    }
    if (gesture.pan) {
      gesture = null;
      setBackground(session, session.preview);
      return;
    }
    const { mark } = gesture;
    gesture = null;
    el('Live').replaceChildren();
    if (mark.type === 'line' && Math.hypot(mark.points[1][0] - mark.points[0][0],
      mark.points[1][1] - mark.points[0][1]) * surface.getScreenCTM().a < 2) return;
    if (mark.type === 'arrow' && mark.points[0].every((v, i) => v === mark.points[1][i])) {
      const [x, y] = mark.points[0];
      mark.points[0] = [x + (x < 80 ? 70 : -70), y + (y < 60 ? 50 : -50)];
    }
    try {
      sketchMarks([...session.marks, mark], session.state.height);
    } catch {
      report('白板容量已滿，請復原部分筆跡或另開白板。', true);
      return;
    }
    enqueue('append', { mark });
  };
  surface.onpointercancel = surface.onlostpointercapture = (e) => {
    if (e.type === 'lostpointercapture' && e.target !== surface) return;
    if (!endTouch(e) && gesture?.id === e.pointerId) discardInput();
  };

  function card(p) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sketchCard';
    b.style.cssText =
      'display:grid;width:100%;min-width:0;padding:8px;gap:8px;background:#f1f8f6;color:#145451;border:1px solid #c8ded9;border-radius:12px;overflow:hidden;font-size:15px;white-space:normal';
    if (!Array.isArray(p.sketch.marks)) {
      b.disabled = true;
      b.textContent = '未取得白板內容，請重新整理看板。';
      return b;
    }
    const thumb = document.createElementNS(svgNS, 'svg');
    thumb.setAttribute('viewBox', sketchBounds(p.sketch).join(' '));
    thumb.setAttribute('aria-hidden', 'true');
    thumb.setAttribute('fill', 'none');
    thumb.setAttribute('stroke-linecap', 'round');
    thumb.setAttribute('stroke-linejoin', 'round');
    thumb.style.cssText =
      'background:white;border-radius:6px;width:100%;height:auto;max-height:300px;pointer-events:none';
    if (p.sketch.background && getContext().valid) {
      const node = document.createElementNS(svgNS, 'image');
      placeBackground(node, p.sketch.background, pageWidth, p.sketch.height || pageHeight);
      thumb.append(node);
      images.display(node, p.sketch.background, p.id);
    }
    thumb.append(...p.sketch.marks.map(path));
    const label = canWrite(p.sketch) ? '開啟白板 · 可書寫' : '開啟白板 · 唯讀';
    b.append(thumb, document.createTextNode(label));
    if (!getContext().valid) b.disabled = true;
    b.onclick = (e) => {
      e.stopPropagation();
      open(p.id);
    };
    return b;
  }
  return {
    hasUnsaved: () => !!(session && (session.pending.length || session.publishing ||
      (!session.postId && (session.marks.length || session.localImage || el('Title').value.trim())))),
    card, update, reset };
}
