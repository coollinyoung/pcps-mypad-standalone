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
  return { apply, provider, read, clear };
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

let active, editor;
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
  function open(context, tool) {
    const ctx = context();
    if (!available(ctx) || dialog.open) return;
    source = { id: owner(ctx), context, tool };
    const stored = modelSession.provider(ctx);
    service.value = stored || tool?.service() || 'gemini';
    updateLink();
    find('.mk-entry').hidden = apply.hidden = !!stored;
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

export function setupModelKeyMenu(context) {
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
      row.append(status);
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

