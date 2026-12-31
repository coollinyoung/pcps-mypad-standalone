import { models as testModels } from './ai-format.js';
// One in-memory credential per live teacher/board. Never put the key in board state or a form value again.
const external = (service) => service === 'gemini' || service === 'openai';
function owner({ token, identity, subject, board, boardId, inactive }) {
  const user = subject || identity?.sub;
  if (!token || !user || inactive || board?.role !== 'teacher' || board.studentView || board.deleted)
    return '';
  return JSON.stringify([token, user, boardId ?? document.body.dataset.board ?? '']);
}

export function createModelSession() {
  let current;
  function clear() {
    current = undefined;
  }
  function provider(ctx) {
    if (current && current.owner !== owner(ctx)) clear();
    return current?.service || '';
  }
  function apply(ctx, service, value) {
    clear();
    const id = owner(ctx);
    const key = value.trim();
    // Mirror the request format checks, and never send a recognizable key to the wrong service.
    if (!id || !external(service) || !/^[\x21-\x7e]{10,512}$/.test(key) || key.startsWith('mp1.')) return false;
    if (service === 'gemini' ? key.startsWith('sk-') : /^(AIza|AQ\.)/.test(key)) return false;
    current = { owner: id, service, key };
    return true;
  }
  function read(ctx, service) {
    if (!external(service) || provider(ctx) !== service) return '';
    return current.key;
  }
  function tested(ctx, service) {
    if (provider(ctx) === service) return current?.tested;
  }
  async function probe(ctx, service, name, send) {
    const key = read(ctx, service), model = name.trim() || testModels[service];
    if (!key || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,89}$/.test(model) ||
        /^(sk-|AIza|AQ\.|mp1\.)/.test(model) || model === key)
      throw Error('請檢查模型名稱與服務。');
    const session = current;
    if (session.busy) throw Error('測試進行中。');
    session.busy = true;
    try {
      await send('aiAssistant', ctx.token, { action:'generate', provider:service, key, model,
        topic:'連線測試，請只回傳一篇內容為「成功」的短貼文。', count:1, sectionCount:0 });
      if (session === current) session.tested = { model, at:Date.now() };
    } finally { session.busy = false; }
  }
  return { apply, provider, read, clear, probe, tested };
}
export const modelSession = createModelSession();

const serviceName = (service) => service === 'openai' ? 'OpenAI' : 'Gemini';
export function modelKeyLinks(service) {
  const guide = 'https://coollinyoung.github.io/mypad/MyPad-AI-API.html';
  return service === 'openai'
    ? { account: 'https://platform.openai.com/api-keys', guide: guide + '#p4' }
    : { account: 'https://aistudio.google.com/apikey', guide: guide + '#p2' };
}

function available(ctx) {
  return window.isSecureContext && !window.MYPAD_DEMO && !document.body.dataset.embed && !!owner(ctx);
}

let active, editor, sendProbe;
export function testFailure(reason) {
  const text = String(reason?.message || '');
  if (/401|金鑰無效|金鑰已失效/.test(text)) return '金鑰無效，請清除後重新設定。';
  if (/403|404|權限|無權|模型名稱|停用|限制，須允許/.test(text)) return '請核對模型名稱、服務啟用狀態與存取權限。';
  if (/速率|限流/.test(text)) return '請求過於頻繁，請稍候重試或檢查用量限制。';
  if (/額度|計費|402/.test(text)) return '請檢查專案額度與計費設定。';
  if (/429/.test(text)) return '服務限流，請稍後再試。';
  if (/網路|逾時|連線失敗|timeout|fetch|network|408/i.test(text)) return '網路連線失敗或逾時。';
  return '無法確認相容性，請核對服務與模型，稍後再試。';
}
export function forgetModelKey() {
  modelSession.clear();
  editor?.dismiss();
  active?.refresh();
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', forgetModelKey);

// Exactly one input for the whole page. Shortcuts only open this editor.
function createEditor() {
  const dialog = document.createElement('dialog');
  dialog.id = 'modelKeyDialog';
  dialog.setAttribute('aria-labelledby', 'modelKeyHeading');
  dialog.innerHTML = `
    <style>
      #modelKeyDialog{padding:0;width:min(470px,94vw);max-width:94vw;max-height:92dvh;border:0;border-radius:18px;background:white;color:#183d43;text-align:left;overflow:auto;line-height:1.55;box-shadow:0 20px 80px #07282c42}
      #modelKeyDialog::backdrop{background:#0a2638a8}
      #modelKeyDialog [hidden]{display:none!important}
      #modelKeyDialog .mk-panel{padding:clamp(16px,4vw,24px);font-size:15px}
      #modelKeyDialog h2{font-size:22px;color:inherit;margin:0}
      #modelKeyDialog p{margin:6px 0 16px;color:#445d64;line-height:1.6}
      #modelKeyDialog label{font-weight:600;display:block;margin-top:12px}
      #modelKeyDialog :is(input,select){font:inherit;font-weight:400;display:block;width:100%;box-sizing:border-box;margin:5px 0;padding:10px;background:#f7faf9;border:1px solid #aac3c1;border-radius:9px;color:#153a43}
      #modelKeyDialog a{color:#006960;font-weight:600;display:inline-block;margin:3px 0}
      #modelKeyDialog .mk-guide{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;box-sizing:border-box;padding:8px 10px;border:1px solid #9acbc5;border-radius:9px;background:#eff9f7;text-decoration:none}
      #modelKeyDialog .mk-guide svg{flex:none;width:19px;height:19px}
      #modelKeyDialog .mk-guide:hover{background:#def2ef}
      #modelKeyDialog .mk-guide:focus-visible{outline:3px solid #086c61;outline-offset:2px}
      #modelKeyDialog .mk-actions{display:flex;justify-content:flex-end;gap:10px}
      #modelKeyDialog button{border:none;border-radius:9px;font:inherit;font-weight:600;padding:10px 18px;min-height:44px;color:#153e43;background:#e8f0ee;cursor:pointer}
      #modelKeyDialog .mk-apply{color:white;background:#086c61}
      #modelKeyDialog .mk-hint{border-top:1px solid #dae7e4;padding-top:12px;font-size:14px;margin-top:15px}
    </style>
    <div class="mk-panel">
      <h2 id="modelKeyHeading">AI 共用金鑰</h2>
      <p>設定一次，AI 助教與 AI 學習評量就能共用。</p>
      <a class="mk-guide" target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>
        查看 API 金鑰申請圖解 <span aria-hidden="true">↗</span>
      </a>
      <div class="mk-entry">
        <label>模型服務<select id="modelKeyService"><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option></select></label>
        <label>模型 API 金鑰<input id="modelKeyInput" type="password" autocomplete="off" spellcheck="false" placeholder="請貼上所選服務的 API 金鑰"></label>
        <a class="mk-provider" target="_blank" rel="noopener noreferrer"></a>
      </div>
      <strong role="status" hidden></strong>
      <section class="mk-check" hidden>
        <label>測試模型<input class="mk-model" maxlength="90" autocomplete="off" spellcheck="false"></label>
        <p>預設為本服務的生成模型。更改型號後請重測相容性，助教與評量若有指定模型，請填入相同型號。測試可能計費。</p>
        <button type="button" class="mk-test">測試 API 連線</button>
        <p class="mk-result" role="status"></p>
        <small class="mk-last"></small>
      </section>
      <p class="mk-hint">僅限本看板分頁使用。切換服務、重新整理或登出會清除。請勿輸入看板金鑰或登入密碼。</p>
      <div class="mk-actions">
        <button type="button" class="mk-cancel">取消</button>
        <button type="button" class="mk-clear" hidden>清除金鑰</button>
        <button type="button" class="mk-apply">套用</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const input = find('input'), service = find('select');
  const link = find('.mk-provider'), guide = find('.mk-guide');
  const apply = find('.mk-apply'), clear = find('.mk-clear'), cancel = find('.mk-cancel');
  let source;
  function resetInput() {
    input.value = '';
    input.setCustomValidity('');
  }
  function dismiss() {
    resetInput();
    source = undefined;
    if (dialog.open) dialog.close();
  }
  function valid() {
    return source && available(source.context()) && source.id === owner(source.context()) &&
      (!source.tool || source.tool === active);
  }
  function updateLink() {
    resetInput();
    link.textContent = '取得 ' + serviceName(service.value) + ' 金鑰 ↗';
    const links = modelKeyLinks(service.value);
    link.href = links.account;
    guide.href = links.guide;
    guide.setAttribute('aria-label', '查看 API 金鑰申請圖解（' + serviceName(service.value) + '，另開分頁）');
  }
  const model = find('.mk-model'), probe = find('.mk-test'), result = find('.mk-result');
  function history() {
    const last = modelSession.tested(source.context(), service.value);
    find('.mk-last').textContent = last ? '本次金鑰最近測試成功 · ' + last.model + ' · ' +
      new Date(last.at).toLocaleString('zh-TW') : '本次金鑰尚無成功測試紀錄';
  }
  model.oninput = () => { result.textContent = '型號已變更，請重新測試。'; };
  probe.onclick = async () => {
    if (!valid() || probe.disabled || !confirm('將送出一筆不含學生資料的短文生成測試，可能產生 API 費用。確定繼續？')) return;
    const before = source;
    model.disabled = probe.disabled = true;
    result.textContent = '正在測試連線與短文生成…';
    let message;
    try {
      await modelSession.probe(source.context(), service.value, model.value, sendProbe);
      message = '模型已回應，短文生成測試成功。';
    } catch (e) { message = testFailure(e); }
    finally { model.disabled = probe.disabled = false; }
    if (source === before && valid()) { result.textContent = message; history(); }
  };
  function open(context, tool) {
    const ctx = context();
    if (!available(ctx) || dialog.open) return;
    source = { id: owner(ctx), context, tool };
    const stored = modelSession.provider(ctx);
    service.value = stored || tool?.service() || 'gemini';
    updateLink();
    find('.mk-entry').hidden = apply.hidden = !!stored;
    find('.mk-check').hidden = !stored || !sendProbe;
    const specified=tool?.model?.();
    model.value = tool ? (specified || testModels[service.value]) :
      modelSession.tested(ctx, stored)?.model || testModels[service.value];
    result.textContent = '';
    history();
    clear.hidden = find('strong').hidden = !stored;
    find('strong').textContent = stored ? serviceName(stored) + ' 金鑰已設定' : '';
    cancel.textContent = stored ? '完成' : '取消';
    dialog.showModal();
    (stored ? cancel : input).focus();
  }
  service.onchange = updateLink;
  input.oninput = () => input.setCustomValidity('');
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      apply.click();
    }
  };
  apply.onclick = () => {
    if (!valid() || apply.hidden) return dismiss();
    if (!modelSession.apply(source.context(), service.value, input.value)) {
      input.setCustomValidity('請核對服務與金鑰，勿貼入看板金鑰。');
      input.reportValidity();
      return;
    }
    const tool = source.tool;
    dismiss();
    tool?.applied(service.value);
  };
  clear.onclick = forgetModelKey;
  cancel.onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  dialog.onclose = () => { if (!dialog.open) dismiss(); };
  return { open, dismiss, sync() { if (source && !valid()) dismiss(); } };
}

function openEditor(context, tool) {
  if (!available(context())) return;
  editor ??= createEditor();
  editor.open(context, tool);
}

export function setupModelKeyMenu(context, api) {
  sendProbe = api;
  const button = document.createElement('button');
  button.type = 'button';
  button.hidden = true;
  button.id = 'modelKeyButton';
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="8" cy="9" r="5"/><path d="m12 13 8 8m-3-3 3-3m-6 0 2-2"/></svg><span>AI 共用金鑰</span>';
  document.getElementById('aiAssistantButton').after(button);
  button.onclick = () => openEditor(context);
  document.addEventListener('close', event => {
    if (event.target.id === 'modelKeyDialog') sync();
  }, true);
  return sync;
  function sync() {
    const ctx = context();
    button.hidden = !available(ctx);
    const service = modelSession.provider(ctx);
    button.querySelector('span').textContent = service ? 'AI 共用金鑰 · 已設定' : 'AI 共用金鑰';
    editor?.sync();
  }
}

// Leave the default blank on the wire so a previously opened tab does not pin an old model.
export function resetModelInput(input, provider, defaults) {
  const model = defaults[provider];
  input.value = '';
  input.placeholder = model ? '預設 ' + model : provider === 'ollama' ? '輸入已安裝的模型名稱' : '預設模型或指定名稱';
  const summary = input.closest('details')?.querySelector('summary');
  if (summary && input.id === 'aiModel') {
    const update = () => {
      summary.textContent = input.value.trim() ? '指定模型 · 自訂' : '指定模型 · ' + model;
    };
    input.oninput = update;
    update();
  }
  let list = input.list;
  if (!list) {
    list = document.createElement('datalist');
    list.id = input.id === 'aiModel' ? 'aiModels' : 'laModels';
    input.setAttribute('list', list.id);
    input.after(list);
  }
  list.replaceChildren();
  if (model) {
    const alternative = provider === 'openai' ? 'gpt-5.4-mini' : 'gemini-3.5-flash-lite';
    for (const value of [model, alternative]) list.append(new Option(value, value));
  }
}

export function mountModelKey(host, select, context, invalidate = () => {}) {
  active?.detach();
  const initial = owner(context());
  const ready = () => active === control && available(context()) && initial === owner(context());
  const control = {
    service: () => select.value,
    model: () => host.closest('dialog')?.querySelector('#aiModel, [name="model"]')?.value.trim(),
    detach() {
      if (active !== control) return;
      active = undefined;
      editor?.dismiss();
      host.replaceChildren();
    },
    refresh,
    applied(provider) {
      if (!ready()) return;
      if (provider !== select.value) {
        select.value = provider;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        invalidate();
        refresh();
      }
    },
    change() {
      if (active !== control) return;
      if (select.value !== modelSession.provider(context())) modelSession.clear();
      invalidate();
      refresh();
    },
    read(service) {
      return ready() && service === select.value ? modelSession.read(context(), service) : '';
    },
  };
  function refresh() {
    host.replaceChildren();
    const service = select.value;
    host.hidden = !external(service);
    if (host.hidden) return;
    if (!ready()) {
      host.textContent = '請在正式看板以教師身分使用 HTTPS 或安全的本機連線。示範頁不收取金鑰。';
      return;
    }
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    const hint = document.createElement('small');
    hint.style.cssText = 'display:block;margin:5px 0;line-height:1.55';
    hint.textContent = 'AI 助教與學習評量共用，限本看板分頁。切換服務、重新整理或登出會清除。';
    if (control.read(service)) {
      const status = document.createElement('strong');
      status.setAttribute('role', 'status');
      status.textContent = serviceName(service) + ' 金鑰已設定';
      hint.textContent = '設定時不會驗證權限或額度。' + hint.textContent;
      button.textContent = '清除金鑰';
      button.onclick = () => {
        if (active !== control) return;
        invalidate();
        forgetModelKey();
        host.querySelector('button')?.focus();
      };
      const test=document.createElement('button');
      test.type='button';test.className='secondary';test.textContent = '測試 API 連線';
      test.onclick=()=>{if(ready())openEditor(context,control);};
      row.append(status,test);
    } else {
      button.textContent = '設定共用金鑰';
      button.onclick = () => { if (ready()) openEditor(context, control); };
    }
    row.append(button);
    host.append(row, hint);
  }
  active = control;
  const service = modelSession.provider(context());
  if (service) select.value = service;
  refresh();
  return control;
}

