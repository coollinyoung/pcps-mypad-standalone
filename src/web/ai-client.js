import { mountModelKey, forgetModelKey, resetModelInput } from './model-key.js';
// 只在教師打開工具時建立工作區。所有外部文字用 value/textContent 顯示。
import { vividPaper } from './vivid-colors.js';
import { aiBatch, aiColors, buildAiPrompt, models, parseAiText } from './ai-format.js';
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
 <div id="aiScope" role="group" aria-label="生成內容">
  <button data-kind="both">欄位與貼文</button>
  <button data-kind="sections">只建欄位</button>
  <button data-kind="posts">只寫貼文</button>
 </div>
 <div id="aiTarget"><label>預設發布欄位<select id="aiSection"></select></label></div>
 <section data-pane="compose">
  <div class="ai-line" id="aiNumbers">
   <label>欄位數<input id="aiSectionCount" type="number" min="1" max="50" value="3"></label>
   <label>貼文總篇數<input id="aiCount" type="number" min="1" max="20" value="3"></label>
  </div>
  <label>想和學生探討什麼？<textarea id="aiTopic" rows="4" maxlength="4000" placeholder="例如，規劃淡水河生態課程，分成課前觀察、小組討論、學習回顧，每欄設計一個任務。"></textarea></label>
  <div class="ai-tags">
   <button class="secondary small" data-topic="為國小五年級設計河川生態觀察任務，從生活經驗引導到小組討論。">課堂引導</button>
   <button class="secondary small" data-topic="設計臺灣古蹟地圖走讀，每篇選一處古蹟，附上地圖圖釘、地名、正確經緯度和觀察問題。">地圖走讀</button>
   <button class="secondary small" data-topic="出不同情境的網路識讀練習，每篇都有情境和開放式提問，不要直接給答案。">分組練習</button>
  </div>
  <label>生成服務<select id="aiProvider"><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option></select></label>
  <div id="aiModelKey"></div>
  <details><summary>指定模型</summary><label>模型名稱<input id="aiModel" maxlength="90"></label></details>
  <p>只傳送教學需求、欄位數和篇數。請勿輸入學生個資。模型 API 可能產生費用，預覽後由您確認發布。</p>
  <button id="aiGenerate">✦　生成並預覽</button>
  <div class="ai-aside"><strong>使用網頁版 ChatGPT 或 Gemini？</strong><p>複製提示詞交給 AI，再到「匯入」貼上回覆。這個方式不需要金鑰。</p>
  <button class="secondary" id="aiPrompt">複製提示詞</button><textarea id="aiPromptText" readonly hidden aria-label="提示詞"></textarea></div>
 </section>
 <section data-pane="import" hidden>
  <label>貼上 AI 產生的 JSON<textarea id="aiJson" spellcheck="false" rows="11" maxlength="64000" placeholder='{"posts":[{"title":"課前觀察","body":"你看到哪些變化？"}]}'></textarea></label>
  <p>可一次建立欄位與最多 20 篇貼文。沿用同名的可見欄位，未指定位置的貼文會放在上方預設欄位。</p>
  <div class="ai-tags"><button id="aiRead">預覽貼文</button><button class="secondary" id="aiPlanExample">欄位與貼文範例</button><button class="secondary" id="aiExample">載入範例</button></div>
 </section>
 <section data-pane="inbox" hidden><h3>待審草稿</h3><p>外部 AI 送來的草稿只有您可以在此審核。請先確認內容與位置。</p><div id="aiDrafts"></div></section>
 <section data-pane="history" hidden><h3>我的操作紀錄</h3><p>整批撤回會將貼文移至回收區，並封存這批新增的欄位。既有欄位會保留。已有修改或互動時，請逐項確認。</p><div id="aiLog"></div></section>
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
  <div id="aiPlan" class="ai-aside">
   <div class="ai-line"><strong>新增欄位</strong><button class="secondary small" id="aiAddSection">＋ 加入欄位</button></div>
   <p id="aiPlanHint"></p>
   <div id="aiSectionRows"></div>
  </div>
  <p id="aiPostHint">可調整每篇的欄位及內容。請核對事實、連結與地圖位置，時間以台北為準。</p>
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
    ...vividPaper,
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
  const lng = field(loc, '經度', 'input', pin?.lng, {
    type: 'number',
    step: 'any',
    min: -180,
    max: 180,
  });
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
    section,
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
  let current = null, keys, owner, resume, dirty, choice;
  const identity = () => {
    const { token, subject, boardId, board } = context();
    return JSON.stringify([token, subject, boardId, board?.id, board?.role, board?.isBoardOwner]);
  };
  const hasUnsaved = () => owner === identity() && !!dirty?.();
  function reset() {
    choice?.remove();
    choice = resume = dirty = owner = null;
    keys?.detach();
    if (current) {
      current.close();
      current.remove();
      current = null;
    }
  }
  function open() {
    const { board, token } = context();
    if (!token || board?.role !== 'teacher' || board.studentView || document.body.dataset.embed) return;
    if (current && owner === identity()) {
      if (!current.open) resume?.();
      return;
    }
    reset();
    owner = identity();
    const dialog = el('dialog');
    current = dialog;
    dialog.id = 'aiDialog';
    dialog.setAttribute('aria-labelledby', 'aiHeading');
    dialog.innerHTML = shell;
    document.body.append(dialog);
    const $ = (name) => dialog.querySelector('#ai' + name);
    const alive = () =>
      current === dialog && identity() === owner && context().token === token && context().board?.role === 'teacher';
    const allSections = () => context().board.sectionVisibility || context().board.sections;
    const visible = () => allSections().filter((s) => !s.hidden);
    function updateTargets() {
      // 欄位選項取自目前看板。刷新或切換課程後，先前選擇的欄位可能已隱藏或刪除。
      const previous = $('Section').value;
      const sections = visible();
      $('Section').replaceChildren(...sections.map((s) => new Option(s.name, s.id)));
      if (sections.some((s) => s.id === previous)) $('Section').value = previous;
      if (!sections.length) $('Section').add(new Option('目前無可見欄位，請先建立欄位', ''));
    }
    let tab = '',
      origin = '',
      kind = 'both',
      cards = [],
      planned = [],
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
              () => reject(Error('等待逾時。若剛才已確認發布，請先查閱紀錄再重試。')),
              90000,
            );
          }),
        ]);
      } catch (e) {
        if (alive() && ['LOGIN_REQUIRED', 'FORBIDDEN', 'JOIN_REQUIRED'].includes(e.code)) forgetModelKey();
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
    const updateScope = () => {
      $('Scope').hidden = tab !== 'compose';
      for (const b of $('Scope').querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
      $('Target').hidden = tab !== 'import' && !(tab === 'compose' && kind === 'posts');
      $('SectionCount').closest('label').hidden = kind === 'posts';
      $('Count').closest('label').hidden = kind === 'sections';
      $('Topic').placeholder = {
        both: '例如，規劃淡水河生態課程，分成課前觀察、小組討論、學習回顧，每欄設計一個任務。',
        sections: '例如，依照河川踏查的學習步驟，設計簡短易懂的欄位名稱。',
        posts: '例如，為國小五年級設計淡水河環境觀察任務，每篇提出一個問題。',
      }[kind];
      $('PromptText').hidden = true;
    };
    for (const b of $('Scope').querySelectorAll('button'))
      b.onclick = () => {
        kind = b.dataset.kind;
        updateScope();
        note();
      };
    const generation = () => {
      const topic = $('Topic').value.trim();
      const sectionCount = kind === 'posts' ? 0 : $('SectionCount').valueAsNumber;
      const count = kind === 'sections' ? 0 : $('Count').valueAsNumber;
      if ((kind !== 'posts' && sectionCount < 1) || (kind !== 'sections' && count < 1))
        throw Error('欄位數和貼文篇數請至少填 1。');
      const prompt = buildAiPrompt(topic, count, sectionCount);
      return { topic, sectionCount, count, prompt };
    };
    const show = (name) => {
      tab = name;
      note();
      if (name !== 'compose') {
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
      for (const item of dialog.querySelectorAll('[data-pane]'))
        item.hidden = item.dataset.pane !== name;
      updateScope();
      if (name === 'compose' || name === 'import') updateTargets();
      $('Bar').hidden = name !== 'preview';
      $('Scroll').scrollTop = 0;
    };
    const totals = (n, p) => [n && n + ' 欄', p && p + ' 篇'].filter(Boolean).join('、');
    const count = () => {
      cards.forEach((item, i) => {
        item.card.querySelector('strong').textContent = '貼文 ' + (i + 1);
      });
      const summary = totals(planned.length, cards.length);
      $('Summary').textContent = '預覽與編輯 · ' + summary;
      $('Publish').textContent = (cards.length ? '確認發布 ' : '確認建立 ') + summary;
      $('PostHint').hidden = !cards.length;
      for (const [i, p] of planned.entries()) {
        p.input.setAttribute('aria-label', '新欄位 ' + (i + 1));
        const used = cards.filter((c) => c.section.value === p.id).length;
        p.usage.textContent = used + ' 篇';
      }
    };
    function confirmBatch() {
      // 讓教師確認的是整批變更，包括要新增的欄位。調整預覽時須保留每篇貼文與目標欄位的對應。
      const names = planned.map((p) => p.input.value.trim());
      const posts = cards.map((c) => {
        const { sectionId, ...post } = c.read();
        const i = planned.findIndex((s) => s.id === sectionId);
        return i < 0 ? { ...post, sectionId } : { ...post, section: names[i] };
      });
      const batch = aiBatch({ sections: names, posts }, allSections());
      if (batch.sections.length !== names.length)
        throw Error('新欄名已存在，請更名或將貼文改放既有欄位，再移除這個新欄。');
      return batch;
    }
    let serial = 0;
    function addRow(name) {
      const row = line($('SectionRows'));
      const input = field(row, '', 'input', name, { maxLength: 80, placeholder: '輸入新欄位名稱' });
      const usage = el('span');
      const s = { id: 'new:' + ++serial, input, usage };
      planned.push(s);
      input.oninput = () => {
        for (const c of cards) {
          const opt = [...c.section.options].find((o) => o.value === s.id);
          opt.textContent = '新增 · ' + (input.value.trim() || '未命名');
        }
      };
      row.append(
        usage,
        button('移除欄位', () => {
          if (!cards.length && planned.length === 1) return note('請至少保留一個欄位。', true);
          if (cards.some((c) => c.section.value === s.id))
            return note('請先把這一欄的貼文移至其他欄位，或移除相關貼文。', true);
          for (const c of cards) [...c.section.options].find((o) => o.value === s.id).remove();
          planned = planned.filter((p) => p !== s);
          row.remove();
          note();
          count();
        }),
      );
      for (const c of cards) c.section.add(new Option('新增 · 未命名', s.id));
      return input;
    }
    $('AddSection').onclick = () => {
      if (planned.length + allSections().length >= 50) return note('每個看板最多 50 個欄位。', true);
      note();
      addRow('').focus();
      count();
    };
    function preview(items, source = null) {
      // 模型輸出和手動貼上的 JSON 都屬於外部資料，預覽時要使用與實際寫入相同的格式規則。
      const fallback = tab === 'import' || (tab === 'compose' && kind === 'posts');
      const data = aiBatch(items, allSections(), fallback ? $('Section').value : undefined);
      origin = tab;
      draftId = source;
      requestId = id();
      cards = [];
      planned = [];
      $('SectionRows').replaceChildren();
      data.sections.forEach(addRow);
      const reused = (items.sections?.length || 0) - planned.length;
      $('PlanHint').textContent =
        (reused ? '沿用 ' + reused + ' 個同名欄位。' : '') +
        '新欄會依序加在看板末端。改名時，貼文會跟著更新。';
      const sections = visible().concat(
        planned.map((s) => ({ id: s.id, name: '新增 · ' + s.input.value })),
      );
      cards = data.posts.map((p) => {
        const sectionId = p.sectionId ?? planned.find((s) => s.input.value === p.section).id;
        const item = renderCard({ ...p, sectionId }, sections, () => {
          if (cards.length === 1 && !planned.length) {
            note('至少保留一個新欄位或一篇貼文。若不發布，請按返回。', true);
            return;
          }
          item.card.remove();
          cards = cards.filter((c) => c !== item);
          count();
        });
        item.section.onchange = count;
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
      // 收件匣可能在另一分頁被處理。每次操作後重新取得狀態，不從目前清單長度推算結果。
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
        entry(
          $('Drafts'),
          (d.posts[0]?.title || d.sections?.[0]) + ' · ' + totals(d.sections?.length, d.posts.length),
          dateLabel(d.at),
          [
            button('預覽', () =>
              run('', async () => preview({ sections: d.sections, posts: d.posts }, d.id)),
            ),
            button('捨棄', () => {
              if (confirm('確定捨棄這份待審草稿？'))
                run('處理中…', async () => {
                  await rpc('discard', { draftId: d.id, requestId: id() });
                  await reload();
                  note('已捨棄草稿。');
                });
            }),
          ],
        );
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
          messages[h.type] +
            ' · ' +
            (h.sectionCount ? totals(h.sectionCount, h.count) : h.count + ' 筆') +
            (h.undone ? '（已撤回）' : ''),
          dateLabel(h.at),
          !h.undone && ['publish', 'api'].includes(h.type)
            ? [
                button('整批撤回', () => {
                  if (
                    confirm(
                      h.sectionCount
                        ? '要撤回這批新增的欄位與貼文嗎？欄位會封存，貼文會移至回收區，既有欄位會保留。'
                        : '要將這批貼文移至我的回收區嗎？',
                    )
                  )
                    run('撤回中…', async () => {
                      await rpc('undo', { batchId: h.id, requestId: id() });
                      await refresh();
                      await reload();
                      note(h.sectionCount ? '已撤回這批新增的內容。' : '這批貼文已移至回收區。');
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
    for (const b of dialog.querySelectorAll('[data-topic]'))
      b.onclick = () => {
        $('Topic').value = b.dataset.topic;
      };
    let credentials = mountModelKey($('ModelKey'), $('Provider'), context);
    keys = credentials;
    resetModelInput($('Model'), $('Provider').value, models);
    $('Provider').onchange = () => {
      credentials.change();
      resetModelInput($('Model'), $('Provider').value, models);
    };
    $('Prompt').onclick = async () => {
      try {
        $('PromptText').value = generation().prompt;
        await copy($('PromptText'), '提示詞已複製。取得回覆後請選「匯入」。');
      } catch (e) {
        note(e.message, true);
      }
    };
    $('PlanExample').onclick = () => {
      if ($('Json').value.trim() && !confirm('使用範例取代輸入內容？')) return;
      $('Json').value = JSON.stringify(
        {
          sections: ['河岸觀察', '小組討論', '行動提案'],
          posts: [
            {
              section: '河岸觀察',
              title: '找一條河',
              body: '河岸上有哪些生物？畫下你觀察到的樣子。',
              color: 'mint',
            },
            {
              section: '小組討論',
              title: '河川與生活',
              body: '哪一項人類活動對這條河影響最大？為什麼？',
              color: 'blue',
            },
            {
              section: '行動提案',
              title: '從今天開始',
              body: '提出一件全班這週能做到的護河行動。',
              color: 'amber',
            },
          ],
        },
        null,
        2,
      );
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
        const { topic, count, sectionCount } = generation();
        const key = credentials.read($('Provider').value);
        if (!key) throw Error('請按「設定共用金鑰」完成設定，或使用「複製提示詞」。');
        const batch = await rpc('generate', {
          key,
          topic,
          count,
          sectionCount,
          provider: $('Provider').value,
          model: $('Model').value.trim(),
        });
        preview(batch);
        if (count !== cards.length || sectionCount !== (batch.sections?.length || 0))
          note('模型回覆的數量與要求不同，請核對欄位及篇數。');
      });
    $('Publish').onclick = () =>
      run('正在確認保存…', async () => {
        const batch = confirmBatch();
        const result = await rpc('publish', { ...batch, draftId, requestId });
        $('Json').value = '';
        $('Topic').value = '';
        $('Cards').replaceChildren();
        $('SectionRows').replaceChildren();
        cards = [];
        planned = [];
        show('compose');
        const message = [
          result.sections?.length && '已建立 ' + result.sections.length + ' 欄',
          result.posts.length && '已發布 ' + result.posts.length + ' 篇',
        ]
          .filter(Boolean)
          .join('，');
        note(message + '。可在紀錄中撤回。');
        await refresh();
        if (alive()) updateTargets();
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
    // Keep the actual preview controls (including section edits) only in this tab.
    dirty = () => busy || tab === 'preview' || !!($('Topic').value.trim() || $('Json').value.trim());
    function requestClose() {
      if (!alive() || !dirty()) return reset();
      if (choice?.open) return;
      const prompt = choice = el('dialog');
      prompt.setAttribute('aria-label', 'AI 助教草稿');
      prompt.style.cssText = 'max-width:min(92vw,28rem);padding:1.3rem;border:0;border-radius:1rem;line-height:1.7';
      const cancel = () => { prompt.remove(); choice = null; };
      prompt.oncancel = (e) => { e.preventDefault(); cancel(); };
      prompt.append(el('p', busy ? '正在處理，請稍候。關閉不會撤銷已送出的要求。' :
        '尚有未發布的內容。草稿只保留在本分頁，登出、換板或重新整理會清除。'),
        button('繼續編輯', cancel));
      if (!busy) prompt.append(button('保留草稿', () => {
        cancel();
        $('Key').value = '';
        $('Once').hidden = true;
        credentials.detach();
        resume = () => {
          resume = null;
          keys = credentials = mountModelKey($('ModelKey'), $('Provider'), context);
          updateTargets();
          dialog.showModal();
          note('已恢復本分頁草稿，請核對欄位後發布。');
        };
        dialog.close();
      }));
      prompt.append(button(busy ? '關閉視窗' : '放棄內容', reset));
      document.body.append(prompt);
      prompt.showModal();
    }
    $('Close').onclick = requestClose;
    dialog.oncancel = (e) => { e.preventDefault(); requestClose(); };
    dialog.onclose = () => {
      if (current === dialog && !dialog.open && !resume) reset();
    };
    if (window.MYPAD_DEMO) {
      // 離線示範沒有串接伺服器，避免要求輸入任何服務金鑰。
      for (const b of dialog.querySelectorAll('[data-tab]')) {
        if (['inbox', 'access'].includes(b.dataset.tab)) b.hidden = true;
        if (b.dataset.tab === 'compose') b.textContent = '製作提示詞';
      }
      $('Provider').closest('label').hidden = true;
      $('ModelKey').hidden = true;
      $('Model').closest('details').hidden = true;
      $('Generate').previousElementSibling.hidden = true;
      $('Generate').hidden = true;
      show('import');
      note('離線試用，請按「載入範例」。這裡的操作只會影響示範看板。');
    } else show('compose');
    dialog.showModal();
  }
  return { open, reset, hasUnsaved };
}
