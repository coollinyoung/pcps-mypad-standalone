// 只在教師打開工具時建立工作區。所有外部文字用 value/textContent 顯示。
import { aiColors, aiPosts, buildAiPrompt, models, parseAiText } from './ai-format.js';
import { pinColors } from './map-pin.js';

const shell = `
<header class="ai-top">
  <div class="ai-logo" aria-hidden="true">✦</div><div><h2 id="aiHeading">AI 助教</h2><div id="aiBoard"></div></div>
  <button type="button" class="secondary" id="aiClose" aria-label="關閉 AI 助教">×</button>
</header>
<nav aria-label="AI 助教功能">
 <button data-tab="compose">生成貼文</button><button data-tab="import">匯入</button>
 <button data-tab="inbox">收件匣</button><button data-tab="history">紀錄</button><button data-tab="access">API 串接</button>
</nav>
<div id="aiStatus" role="status" aria-live="polite"></div>
<div id="aiScroll">
 <div id="aiTarget"><label>預設發布欄位<select id="aiSection"></select></label></div>
 <section data-pane="compose">
  <div class="ai-line"><label>生成服務<select id="aiProvider"><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option></select></label>
   <label>篇數<input id="aiCount" type="number" min="1" max="20" value="3"></label></div>
  <label>想和學生探討什麼？<textarea id="aiTopic" rows="5" maxlength="4000" placeholder="例如，為國小五年級設計三篇淡水河環境觀察任務，每篇提出一個問題。"></textarea></label>
  <div class="ai-tags">
   <button class="secondary small" data-topic="為國小五年級設計河川生態觀察任務，從生活經驗引導到小組討論。">課堂引導</button>
   <button class="secondary small" data-topic="設計臺灣古蹟地圖走讀，每篇選一處古蹟，附上地圖圖釘、地名、正確經緯度和觀察問題。">地圖走讀</button>
   <button class="secondary small" data-topic="出不同情境的網路識讀練習，每篇都有情境和開放式提問，不要直接給答案。">分組練習</button>
  </div>
  <label>服務 API 金鑰<input id="aiSecret" type="password" autocomplete="off" placeholder="僅用於本次生成"></label>
  <details><summary>指定模型</summary><label>模型名稱<input id="aiModel" maxlength="90"></label></details>
  <p>只會傳送教學需求與篇數。請勿輸入學生個資。使用模型 API 可能產生費用，生成內容需經您確認。</p>
  <button id="aiGenerate">✦　生成並預覽</button>
  <div class="ai-aside"><strong>使用網頁版 ChatGPT 或 Gemini？</strong><p>複製提示詞交給 AI，再到「匯入」貼上回覆。這個方式不需要金鑰。</p>
  <button class="secondary" id="aiPrompt">複製提示詞</button><textarea id="aiPromptText" readonly hidden aria-label="提示詞"></textarea></div>
 </section>
 <section data-pane="import" hidden>
  <label>貼上 AI 產生的 JSON<textarea id="aiJson" spellcheck="false" rows="11" maxlength="64000" placeholder='{"posts":[{"title":"課前觀察","body":"你看到哪些變化？"}]}'></textarea></label>
  <p>每批最多 20 篇。未指定欄位的貼文會使用上方選項。</p>
  <div class="ai-tags"><button id="aiRead">預覽貼文</button><button class="secondary" id="aiExample">載入範例</button></div>
 </section>
 <section data-pane="inbox" hidden><h3>待審草稿</h3><p>外部 AI 送來的草稿只有您可以在此審核。請先確認內容與位置。</p><div id="aiDrafts"></div></section>
 <section data-pane="history" hidden><h3>我的操作紀錄</h3><p>每批新增的貼文可整批移至回收區。已有修改或互動時，請改為逐篇確認。</p><div id="aiLog"></div></section>
 <section data-pane="access" hidden>
  <h3>授權外部 AI</h3>
  <p>金鑰只適用於這個看板，效期 7 天。可取得看板標題與可見欄位名稱，無法讀取貼文或學生名單。</p>
  <label>串接網址<input readonly id="aiEndpoint"></label>
  <div class="ai-aside"><strong id="aiAccessState"></strong><p id="aiExpiry"></p><button class="secondary small" id="aiRevoke">撤銷金鑰</button></div>
  <label>授權範圍<select id="aiMode"><option value="draft">只送到收件匣，老師審核後發布</option><option value="direct">直接發布、新增欄位與修改本次授權發布的貼文</option></select></label>
  <p>重新產生會立即取代舊金鑰。請將金鑰保存在串接工具，不要貼在 AI 對話中。</p>
  <button id="aiIssue">產生看板金鑰</button>
  <div id="aiOnce" hidden><label>只在這次顯示<input type="password" id="aiKey" readonly autocomplete="off"></label><button class="secondary" id="aiCopyKey">複製金鑰</button></div>
 </section>
 <section data-pane="preview" hidden>
  <div class="ai-line"><h3 id="aiSummary"></h3><button id="aiBack" class="secondary small">返回</button></div>
  <p>可直接修改草稿，或移除不需要的貼文。請核對事實、連結與地圖位置，時間以台北為準。</p>
  <div id="aiCards"></div>
 </section>
</div>
<footer id="aiBar" hidden><button id="aiPublish">確認發布</button></footer>`;
const dateLabel = (value) =>
  new Date(value).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
const taipei = (value) =>
  value ? new Date(Date.parse(value) + 28800000).toISOString().slice(0, -1) : '';
function el(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}
function button(label, click) {
  const b = el('button', label);
  b.type = 'button';
  b.className = 'secondary small';
  b.onclick = click;
  return b;
}
function field(parent, caption, tag, value, attrs = {}) {
  const label = el('label', caption),
    node = el(tag);
  Object.assign(node, attrs);
  node.value = value ?? '';
  label.append(node);
  parent.append(label);
  return node;
}
function select(parent, caption, pairs, value) {
  const node = field(parent, caption, 'select', '');
  for (const [v, t] of pairs) node.add(new Option(t, v));
  node.value = value;
  return node;
}
function line(parent) {
  const row = el('div');
  row.className = 'ai-line';
  parent.append(row);
  return row;
}
function renderCard(p, sections, remove) {
  const card = el('article'),
    head = line(card);
  head.append(el('strong', '貼文'), button('移除', remove));
  const swatches = {
    ink: '#243435',
    white: '#e2ebeb',
    rose: '#e8a5b5',
    amber: '#eab441',
    mint: '#69bc99',
    blue: '#6ba3ca',
    violet: '#aa8cd6',
  };
  const title = field(card, '標題', 'input', p.title, { maxLength: 120 });
  const body = field(card, '內文', 'textarea', p.body, { rows: 4, maxLength: 10000 });
  const row = line(card);
  const section = select(
    row,
    '欄位',
    sections.map((s) => [s.id, s.name]),
    p.sectionId,
  );
  const color = select(row, '卡片顏色', Object.entries(aiColors), p.color);
  color.onchange = () => {
    card.style.borderInlineStart = '6px solid ' + swatches[color.value];
  };
  color.onchange();
  const more = el('details');
  card.append(more);
  more.open = !!(p.publishAt || p.hideAt || p.mapPin || p.links.length);
  more.append(el('summary', '排程、地圖圖釘與連結'));
  const times = line(more);
  const from = field(times, '發布時間', 'input', taipei(p.publishAt), {
    type: 'datetime-local',
    step: '0.001',
  });
  const to = field(times, '隱藏時間', 'input', taipei(p.hideAt), {
    type: 'datetime-local',
    step: '0.001',
  });
  const pin = p.mapPin,
    loc = line(more);
  const lat = field(loc, '緯度', 'input', pin?.lat, { type: 'number', step: 'any', min: -90, max: 90 });
  const lng = field(loc, '經度', 'input', pin?.lng, { type: 'number', step: 'any', min: -180, max: 180 });
  const labels = line(more);
  const place = field(labels, '地名', 'input', pin?.label, { maxLength: 60 });
  const dot = select(
    labels,
    '圖釘顏色',
    Object.entries(pinColors).map(([k, [v]]) => [k, v]),
    pin?.color || 'teal',
  );
  const links = field(more, '連結（每行一個）', 'textarea', p.links.join('\n'), { rows: 2 });
  return {
    card,
    read: () => ({
      title: title.value,
      body: body.value,
      sectionId: section.value,
      color: color.value,
      publishAt: from.value,
      hideAt: to.value,
      mapPin:
        lat.value || lng.value || place.value
          ? { lat: lat.valueAsNumber, lng: lng.valueAsNumber, label: place.value, color: dot.value }
          : null,
      links: links.value
        .split('\n')
        .map((v) => v.trim())
        .filter(Boolean),
    }),
  };
}

export function createAiAssistant({ context, api, refresh, id }) {
  let current = null;
  function reset() {
    if (current) {
      current.close();
      current.remove();
      current = null;
    }
  }
  function open() {
    const { board, token } = context();
    if (!token || board?.role !== 'teacher' || board.studentView || document.body.dataset.embed) return;
    reset();
    const dialog = el('dialog');
    current = dialog;
    dialog.id = 'aiDialog';
    dialog.setAttribute('aria-labelledby', 'aiHeading');
    dialog.innerHTML = shell;
    document.body.append(dialog);
    const $ = (name) => dialog.querySelector('#ai' + name);
    const alive = () =>
      current === dialog && context().token === token && context().board?.role === 'teacher';
    const sections = board.sections.filter((s) => !s.hidden);
    let tab = '',
      origin = '',
      cards = [],
      draftId = null,
      requestId = '',
      busy = false,
      turn = 0;
    const note = (message = '', error = false) => {
      $('Status').textContent = message;
      $('Status').classList.toggle('ai-error', error);
    };
    const rpc = async (action, args = {}) => {
      if (!alive()) throw Error('請重新進入看板。');
      const started = turn;
      const result = await api('aiAssistant', token, { action, ...args });
      if (!alive() || started !== turn) throw Error('此視窗已關閉。');
      return result;
    };
    const run = async (label, work) => {
      if (busy || !alive()) return;
      const seq = ++turn;
      busy = true;
      note(label);
      const controls = [...dialog.querySelectorAll('button:not(#aiClose),input,textarea,select')].filter(
        (e) => !e.disabled,
      );
      controls.forEach((e) => (e.disabled = true));
      let timer;
      try {
        await Promise.race([
          work(),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(Error('等待逾時。若剛才送出貼文，請先查閱紀錄再重試。')),
              90000,
            );
          }),
        ]);
      } catch (e) {
        if (alive()) note(e.message || '操作未完成，請稍後再試。', true);
      } finally {
        clearTimeout(timer);
        if (seq === turn) {
          turn++;
          busy = false;
          controls.forEach((e) => (e.disabled = false));
        }
      }
    };
    const copy = async (node, success) => {
      try {
        await navigator.clipboard.writeText(node.value);
        note(success);
      } catch {
        node.hidden = false;
        node.disabled = false;
        node.focus();
        node.select();
        note('已選取，請按 Ctrl+C 複製。');
      }
    };
    const show = (name) => {
      tab = name;
      note();
      if (name !== 'compose') {
        $('Secret').value = '';
        $('PromptText').hidden = true;
      }
      if (name === 'access') $('Mode').value = 'draft';
      if (name !== 'access') {
        $('Key').value = '';
        $('Once').hidden = true;
      }
      for (const item of dialog.querySelectorAll('[data-tab]')) {
        item.setAttribute('aria-pressed', String(item.dataset.tab === name));
      }
      for (const item of dialog.querySelectorAll('[data-pane]')) item.hidden = item.dataset.pane !== name;
      $('Target').hidden = !['compose', 'import'].includes(name);
      $('Bar').hidden = name !== 'preview';
      $('Scroll').scrollTop = 0;
    };
    const count = () => {
      cards.forEach((item, i) => {
        item.card.querySelector('strong').textContent = '貼文 ' + (i + 1);
      });
      $('Summary').textContent = '預覽與編輯 · ' + cards.length + ' 篇';
      $('Publish').textContent = '確認發布 ' + cards.length + ' 篇';
    };
    function preview(items, source = null) {
      if (!sections.length) throw Error('目前沒有可見欄位，請先在看板工具新增或顯示欄位。');
      const data = aiPosts(items, sections, $('Section').value);
      origin = tab;
      draftId = source;
      requestId = id();
      cards = data.map((p) => {
        const item = renderCard(p, sections, () => {
          if (cards.length === 1) {
            note('至少保留一篇。若不發布，請按返回。', true);
            return;
          }
          item.card.remove();
          cards = cards.filter((c) => c !== item);
          count();
        });
        return item;
      });
      $('Cards').replaceChildren(...cards.map((c) => c.card));
      count();
      show('preview');
    }
    function entry(parent, title, sub, actions) {
      const row = el('article');
      row.append(el('strong', title), el('p', sub), ...actions);
      parent.append(row);
    }
    async function reload() {
      const status = await rpc('status');
      const { grant, drafts, history } = status;
      $('Endpoint').value = status.endpoint;
      $('AccessState').textContent = !grant
        ? '尚未授權'
        : grant.mode === 'direct'
          ? '已授權直接發布'
          : '已授權送審';
      $('Expiry').textContent = grant
        ? '到期時間 ' + dateLabel(grant.expires)
        : '可隨時撤銷，已發布的貼文會保留。';
      $('Revoke').hidden = !grant;
      $('Drafts').replaceChildren();
      $('Log').replaceChildren();
      if (!drafts.length) $('Drafts').append(el('p', '目前沒有待審草稿。'));
      for (const d of drafts)
        entry($('Drafts'), d.posts[0].title + ' · ' + d.posts.length + ' 篇', dateLabel(d.at), [
          button('預覽', () => run('', async () => preview(d.posts, d.id))),
          button('捨棄', () => {
            if (confirm('確定捨棄這份待審草稿？'))
              run('處理中…', async () => {
                await rpc('discard', { draftId: d.id, requestId: id() });
                await reload();
                note('已捨棄草稿。');
              });
          }),
        ]);
      if (!history.length) $('Log').append(el('p', '尚無操作紀錄。'));
      const messages = {
        publish: '教師發布',
        api: 'API 直接發布',
        draft: '收到草稿',
        discard: '捨棄草稿',
        undo: '整批撤回',
        create_section: '新增欄位',
        update_post: '修改貼文',
        schedule_post: '變更排程',
        set_map_pin: '變更圖釘',
      };
      for (const h of history)
        entry(
          $('Log'),
          messages[h.type] + ' · ' + h.count + ' 筆' + (h.undone ? '（已撤回）' : ''),
          dateLabel(h.at),
          !h.undone && ['publish', 'api'].includes(h.type)
            ? [
                button('整批撤回', () => {
                  if (confirm('要將這批貼文移至我的回收區嗎？'))
                    run('撤回中…', async () => {
                      await rpc('undo', { batchId: h.id, requestId: id() });
                      await refresh();
                      await reload();
                      note('這批貼文已移至回收區。');
                    });
                }),
              ]
            : [],
        );
    }
    function navigate(name) {
      if (busy || (tab === 'preview' && !confirm('離開預覽將放棄此頁的編輯，確定返回嗎？'))) return;
      show(name);
      if (['inbox', 'history', 'access'].includes(name))
        run('讀取中…', async () => {
          await reload();
          note();
        });
    }
    for (const b of dialog.querySelectorAll('[data-tab]')) {
      if (['access', 'inbox'].includes(b.dataset.tab) && !board.isBoardOwner) b.hidden = true;
      b.onclick = () => navigate(b.dataset.tab);
    }
    $('Board').textContent = board.title;
    for (const s of sections) $('Section').add(new Option(s.name, s.id));
    for (const b of dialog.querySelectorAll('[data-topic]'))
      b.onclick = () => {
        $('Topic').value = b.dataset.topic;
      };
    $('Provider').onchange = () => {
      $('Model').value = models[$('Provider').value];
      $('Secret').value = '';
    };
    $('Provider').onchange();
    $('Prompt').onclick = async () => {
      try {
        $('PromptText').value = buildAiPrompt($('Topic').value, $('Count').valueAsNumber);
        await copy($('PromptText'), '提示詞已複製。取得回覆後請選「匯入」。');
      } catch (e) {
        note(e.message, true);
      }
    };
    $('Example').onclick = () => {
      if ($('Json').value.trim() && !confirm('使用範例取代輸入內容？')) return;
      $('Json').value = JSON.stringify(
        {
          posts: [
            {
              title: '臺北車站',
              body: '從車站出發，觀察不同的交通工具。',
              color: 'mint',
              mapPin: { lat: 25.0478, lng: 121.517, color: 'teal', label: '臺北車站' },
            },
            {
              title: '生活中的交通',
              body: '分享你最常搭乘的交通工具，說說選擇它的理由。',
              color: 'amber',
            },
          ],
        },
        null,
        2,
      );
    };
    $('Read').onclick = () => run('', async () => preview(parseAiText($('Json').value)));
    $('Generate').onclick = () =>
      run('正在生成草稿，關閉視窗不會發布…', async () => {
        if (!window.isSecureContext) throw Error('請使用老師電腦的本機網址或 HTTPS。');
        const count = $('Count').valueAsNumber,
          topic = $('Topic').value.trim();
        buildAiPrompt(topic, count);
        const key = $('Secret').value.trim();
        if (!key) throw Error('請輸入服務 API 金鑰，或使用下方的「複製提示詞」。');
        $('Secret').value = '';
        const posts = await rpc('generate', {
          key,
          topic,
          count,
          provider: $('Provider').value,
          model: $('Model').value.trim(),
        });
        preview(posts);
        if (count !== cards.length) note('模型回傳了 ' + cards.length + ' 篇，請確認篇數。');
      });
    $('Publish').onclick = () =>
      run('正在確認保存…', async () => {
        const posts = aiPosts(
          cards.map((c) => c.read()),
          sections,
        );
        await rpc('publish', { posts, draftId, requestId });
        $('Json').value = '';
        $('Cards').replaceChildren();
        cards = [];
        show('compose');
        note('已發布 ' + posts.length + ' 篇，指定時間的貼文將依排程顯示。可在紀錄中撤回。');
        await refresh();
      });
    $('Back').onclick = () => navigate(origin);
    $('Issue').onclick = () => {
      if (!window.isSecureContext) return note('請使用老師電腦的本機網址或 HTTPS。', true);
      if (
        !confirm(
          $('Mode').value === 'direct'
            ? '持有新金鑰的人可以跳過審核直接發布，舊金鑰會失效。確定授權？'
            : '確定產生送審金鑰？舊金鑰將失效。',
        )
      )
        return;
      run('授權中…', async () => {
        const result = await rpc('issue', { mode: $('Mode').value });
        $('Once').hidden = false;
        $('Key').value = result.key;
        await reload();
        note('請立即複製並妥善保管金鑰。');
        $('Scroll').scrollTop = $('Scroll').scrollHeight;
      });
    };
    $('CopyKey').onclick = () => copy($('Key'), '已複製看板金鑰。');
    $('Revoke').onclick = () => {
      if (confirm('確定立即撤銷這個看板的 API 金鑰？'))
        run('撤銷中…', async () => {
          await rpc('revoke');
          $('Key').value = '';
          $('Once').hidden = true;
          await reload();
          note('已撤銷，原金鑰無法再使用。');
        });
    };
    $('Close').onclick = reset;
    dialog.onclose = () => {
      if (current === dialog) reset();
    };
    if (window.MYPAD_DEMO) {
      // 離線示範沒有串接伺服器，避免要求輸入任何服務金鑰。
      for (const b of dialog.querySelectorAll('[data-tab]')) {
        if (['inbox', 'access'].includes(b.dataset.tab)) b.hidden = true;
        if (b.dataset.tab === 'compose') b.textContent = '製作提示詞';
      }
      $('Provider').closest('label').hidden = true;
      $('Secret').closest('label').hidden = true;
      $('Model').closest('details').hidden = true;
      $('Generate').previousElementSibling.hidden = true;
      $('Generate').hidden = true;
      show('import');
      note('離線試用，請按「載入範例」。這裡的操作只會影響示範看板。');
    } else show('compose');
    dialog.showModal();
  }
  return { open, reset };
}
