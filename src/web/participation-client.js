import { forgetModelKey } from './model-key.js';
import { setupLearning } from './learning-client.js';
/**
 * ACT-07 教師唯讀報表。一次讀取後在本頁篩選、查看和匯出，關閉即釋放快照。
 */
import { activityKinds, inScope, columnNames, participationRows, localTime, reportTables } from './participation-data.js';
import { REACTIONS } from './reactions.js';
import { workbook } from './share-data.js';
import { postVisibleAt } from './post-time.js';
import { participationCSS } from './participation-style.js';

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function aliasesFor(students) {
  const codes = students.map((_,i) => '學生 ' + String(i+1).padStart(2,'0'));
  const random = crypto.getRandomValues(new Uint32Array(codes.length));
  for (let i=codes.length-1;i>0;i--) {
    const j = random[i] % (i+1);
    [codes[i],codes[j]] = [codes[j],codes[i]];
  }
  return codes;
}

export function setupParticipation({api, context, showPost, showNote, handle, tell}) {
  const launcher = el('button');
  launcher.id = 'participationButton';
  launcher.type = 'button';
  launcher.hidden = true;
  launcher.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3v18h18M8 16V9m5 7V4m5 12v-5"/></svg><span>學生參與統計</span>';
  document.getElementById('lotteryButton').after(launcher);
  const dialog = el('dialog');
  dialog.id = 'participationDialog';
  dialog.setAttribute('aria-labelledby','spTitle');
  dialog.innerHTML = `
    <div class="sp-top">
      <h2 id="spTitle">學生參與統計</h2>
      <div class="sp-actions">
        <label><input type="checkbox">匿名投影</label>
        <button data-act="refresh">重新整理</button>
        <button data-act="learn" hidden>AI 學習評量</button>
        <button data-act="export" class="sp-primary">匯出 Excel</button>
        <button data-act="close" aria-label="關閉統計" autofocus>關閉</button>
      </div>
    </div>
    <div class="sp-tools">
      <label>看板欄位<select name="section"></select></label>
      <label>活動類型<select name="kind"></select></label>
      <label>指定貼文<select name="post"></select></label>
      <label>貼文表情<select name="reaction"></select></label>
    </div>
    <div class="sp-status" role="status"></div>
    <div class="sp-grid" tabindex="0" role="region" aria-label="學生參與統計表，可左右滑動"></div>
    <div class="sp-end"></div>
    <section class="sp-detail" id="spDetail" aria-label="參與明細" hidden></section>`;
  document.head.append(el('style',participationCSS));
  document.body.append(dialog);
  const find = s => dialog.querySelector(s), action = k => find('[data-act="'+k+'"]');
  const anon = find('input'), grid = find('.sp-grid'), info = find('.sp-status'),
    detail = find('.sp-detail'), hint = find('.sp-end'), tools = find('.sp-tools');
  const selects = Object.fromEntries([...tools.querySelectorAll('select')].map(s=>[s.name,s]));
  let data, rows, opts, key, generation=0, hover, expiry, anchor, pinned=false, timer, lastPointer, returning=false;
  const learningUI=setupLearning({api,context,locate,handle,launcher,
    allow:()=>dialog.open && !anon.checked && current()===key,
    restore:()=>{ if(dialog.open && key===current()) void load(); }});
  action('learn').onclick=()=>{
    if(data && !anon.checked && current()===key) learningUI.open({section:opts.section,kind:opts.kind,post:opts.post});
  };
  function current() {
    const {token, subject, boardId, board, inactive} = context();
    return !inactive && token && subject && board?.role === 'teacher' && !board.deleted && !board.studentView
      ? JSON.stringify([token, subject, boardId]) : '';
  }
  function dismiss(restore=false) {
    clearTimeout(hover);
    clearTimeout(timer);
    const button=anchor;
    button?.setAttribute('aria-expanded','false');
    anchor=null;
    pinned=false;
    detail.hidden=true;
    detail.replaceChildren();
    if (restore && button) {
      returning=true;
      button.focus({preventScroll:true});
      returning=false;
    }
  }
  function clearTable() {
    clearTimeout(expiry);
    dismiss();
    grid.replaceChildren();
    hint.textContent=info.textContent='';
    for (const s of Object.values(selects)) s.replaceChildren();
    tools.hidden=true;
    data=rows=null;
    action('learn').hidden=true;
    action('export').disabled=true;
  }
  function reset() {
    learningUI.reset();
    generation++;
    if (dialog.open) dialog.close();
    key=opts=null;
    clearTable();
    anon.checked=false;
    dialog.classList.remove('anonymous');
    launcher.hidden=true;
  }
  function sync() {
    learningUI.sync();
    const user=current();
    if (key && key!==user) reset();
    launcher.hidden=!user;
    if (data && (context().board?.version>data.version ||
        (data.nextChange && Date.now()>=data.nextChange))) {
      clearTable();
      info.textContent='看板已變更，請按「重新整理」取得最新統計。';
    }
  }
  function close() {
    reset();
    sync();
  }
  function setOptions(name, list) {
    const select=selects[name];
    select.replaceChildren(...list.map(([v,t])=>new Option(t,v)));
    if (!list.some(([v])=>v===opts[name])) opts[name]=list[0][0];
    select.value=opts[name];
  }
  function filters() {
    setOptions('section',[['','全部欄位'],...data.sections.map((s,i)=>[s.id,anon.checked?'欄位 '+(i+1):s.name])]);
    setOptions('kind',Object.entries(activityKinds));
    setOptions('reaction',[...REACTIONS.map(r=>[r.key,r.label]),['all','全部表情']]);
    setOptions('post',[['','所有貼文'],...data.posts.filter(p=>inScope(p,opts)).map((p,i)=>
      [p.id,anon.checked?'貼文 '+(i+1):(i+1)+' · '+p.title+'（'+p.author+'）'])]);
    tools.hidden=false;
  }
  async function load() {
    if (!key || current()!==key) return reset();
    const run=++generation;
    clearTable();
    info.textContent='正在讀取本看板的參與紀錄…';
    action('refresh').disabled=true;
    try {
      const report=await api('getParticipation',context().token);
      if (run!==generation || !dialog.open) return;
      if (key!==current()) return reset();
      data=report;
      if (data.nextChange) expiry=setTimeout(sync,Math.min(2147483647,Math.max(0,data.nextChange-Date.now()+80)));
      opts.aliases=anon.checked ? aliasesFor(data.students) : null;
      filters();
      draw();
      sync();
    } catch(error) {
      if (run!==generation || !dialog.open) return;
      clearTable();
      info.textContent='無法取得統計，請確認看板權限後重新整理。';
      handle(error);
    } finally {
      if (run===generation) action('refresh').disabled=false;
    }
  }
  function draw() {
    dismiss();
    rows=participationRows(data,opts);
    const labels=columnNames(opts.reaction);
    const columns=opts.aliases ? [['name','學生代號']] : [['name','學生'],['group','組別']];
    labels.forEach((label,i)=>columns.push([i,label]));
    const table=el('table'), head=table.createTHead().insertRow(), body=table.createTBody();
    table.setAttribute('aria-label','本看板學生參與次數');
    for (const [id,name] of columns) {
      const th=el('th'), selected=opts.sort===id;
      th.scope='col';
      const sort=el('button',name+(selected?(opts.direction===1?' ↑':' ↓'):' ↕'));
      sort.setAttribute('aria-label','依'+name+'排序');
      if (selected) th.setAttribute('aria-sort',opts.direction===1?'ascending':'descending');
      sort.onclick=()=>{
        opts.direction=selected?-opts.direction:typeof id==='number'?-1:1;
        opts.sort=id;
        draw();
        grid.querySelector('th[aria-sort] button')?.focus({preventScroll:true});
      };
      th.append(sort);
      head.append(th);
    }
    for (const row of rows) {
      const tr=body.insertRow();
      tr.insertCell().textContent=row.name;
      if (!opts.aliases) tr.insertCell().textContent=row.group;
      row.counts.forEach((n,i)=>{
        const cell=tr.insertCell();
        if (!n || opts.aliases) {cell.textContent=String(n);return;}
        const button=el('button',n);
        const title=row.name+' · '+labels[i]+' '+n;
        button.setAttribute('aria-label',title+'，檢視明細');
        button.setAttribute('aria-controls','spDetail');
        button.setAttribute('aria-expanded','false');
        const preview=()=>explain(button,title,row.details[i],i);
        button.onpointerenter=e=>{
          if (e.pointerType==='touch' || pinned) return;
          clearTimeout(hover);
          hover=setTimeout(()=>{if (!pinned && button.isConnected && button.matches(':hover')) preview();},160);
        };
        button.onpointerleave=()=>{clearTimeout(hover);deferDismiss();};
        button.onpointerdown=e=>{lastPointer=e.pointerType;};
        button.onfocus=()=>{if (!returning && !pinned && lastPointer!=='touch') preview();};
        button.onblur=deferDismiss;
        button.onclick=e=>{
          if (pinned && anchor===button) return dismiss();
          const touch=lastPointer==='touch'||e.pointerType==='touch';
          lastPointer=null;
          if (!touch && e.detail && row.details[i].length===1) return locate(row.details[i][0],i);
          preview();
          pinned=true;
          if (!e.detail) detail.querySelector('.sp-jump')?.focus();
        };
        cell.append(button);
      });
    }
    grid.replaceChildren(table);
    if (!rows.length) grid.append(el('div','目前沒有已加入的學生。','sp-empty'));
    grid.scrollTop=0;
    info.textContent='全班 '+rows.length+' 人　·　有參與 '+rows.filter(r=>r.counts.slice(0,4).some(Boolean)).length+' 人　·　'+localTime(data.asOf)+' 更新';
    hint.textContent=opts.aliases?'匿名投影中，已隱藏組別、原文及明細，Excel 僅匯出代號、數字與範圍。':
      '停在數字上看明細，點選可查看原文。留言含回覆，收到的互動只計其他學生在本人貼文的互動。';
    action('learn').hidden=!!opts.aliases;
    action('export').disabled=false;
  }
  function deferDismiss() {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if (!pinned && !detail.matches(':hover,:focus-within') && !anchor?.matches(':hover,:focus')) dismiss();
    },230);
  }
  function explain(button,title,events,col) {
    if (!data || opts.aliases || current()!==key || !button.isConnected) return;
    dismiss();
    anchor=button;
    anchor.setAttribute('aria-expanded','true');
    const hide=el('button','×','sp-dismiss');
    hide.setAttribute('aria-label','關閉明細');
    hide.onclick=()=>dismiss(true);
    detail.append(hide,el('strong',title));
    const groups=new Map();
    for (const item of events) {
      if (!groups.has(item.post)) groups.set(item.post,[]);
      groups.get(item.post).push(item);
    }
    for (const entries of groups.values()) {
      const {section,author,title}=entries[0];
      detail.append(el('p',section+' · '+title+' · '+author+(entries.length>1?'（'+entries.length+' 筆）':'')));
      for (const item of entries) {
        const go=el('button',null,'sp-jump');
        go.append(el('b',item.by+' · '+item.label+'　查看原文 ↗'));
        if (item.time || item.text) go.append(el('small',[localTime(item.time),item.text].filter(Boolean).join('\n')));
        go.onclick=()=>locate(item,col);
        detail.append(go);
      }
    }
    detail.hidden=false;
    detail.scrollTop=0;
    const box=dialog.getBoundingClientRect(), cell=button.getBoundingClientRect();
    const w=detail.offsetWidth, h=detail.offsetHeight;
    // 優先放在當列上方或下方，避免遮住同一位學生的相鄰數字。
    let left=(cell.left+cell.right-w)/2, top=cell.top-h-8;
    if (top<box.top+4) {
      top=cell.bottom+8;
      if (top+h>box.bottom-4) {
        left=cell.right+8+w<=box.right ? cell.right+8 : cell.left-w-8;
        top=cell.top-12;
      }
    }
    detail.style.left=Math.max(5,Math.min(box.width-w-5,left-box.left))+'px';
    detail.style.top=(dialog.scrollTop+Math.max(4,Math.min(box.height-h-4,top-box.top)))+'px';
  }
  async function locate(item,col) {
    sync();
    if (!key || anon.checked || key!==current()) return;
    const {board}=context();
    const p=board.posts.find(p=>p.id===item.post);
    if (!p || (col!==1 && ![...document.querySelectorAll('#board .card[data-post-id]')].some(n=>n.dataset.postId===p.id)) ||
        p.deletedAt || p.status!=='published' || !postVisibleAt(p) ||
        !board.sections.some(s=>s.id===p.sectionId && !s.hidden) ||
        (col===1 && !p.whiteboardEnabled) ||
        ((col===3 || col===5) && !p.responses?.comments?.some(c=>c.id===item.target && !c.deleted))) {
      dismiss();
      info.textContent='原文已變更或無法檢視，請重新整理看板與統計。';
      return;
    }
    const user=key;
    close();
    try {
      if (col===1) await showNote(p);
      else showPost(p);
      if (current()!==user) return;
      const target=col===1 ? [...document.querySelectorAll('dialog[open] [data-note-id]')].find(n=>n.dataset.noteId===item.target)
        : item.target ? [...document.querySelectorAll('#postViewer [data-comment-id]')].find(n=>n.dataset.commentId===item.target)
          : document.querySelector('#postViewer .card');
      if (!target) return tell('原文位置已變更，請重新整理後再試。',true);
      for (let n=target.parentElement;n;n=n.parentElement) if (n.tagName==='DETAILS') n.open=true;
      target.scrollIntoView({block:'center',inline:'center'});
      target.classList.add('sp-located');
      setTimeout(()=>target.classList.remove('sp-located'),3000);
    } catch(error) {handle(error);}
  }
  function download() {
    sync();
    if (!data) return;
    try {
      const bytes=workbook(reportTables(rows,opts,data));
      const file=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      const a=el('a');
      a.download='MyPad-學生參與統計'+(opts.aliases?'-匿名':'')+'.xlsx';
      a.href=URL.createObjectURL(file);
      dialog.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    } catch {
      info.textContent='無法產生試算表，請縮小統計範圍再試。';
    }
  }
  launcher.onclick=()=>{
    if (!current()) return;
    document.getElementById('functionDrawer').close();
    key=current();
    opts={section:'',kind:'all',post:'',reaction:'like',sort:'name',direction:1,aliases:null};
    dialog.showModal();
    void load();
  };
  anon.onchange=()=>{
    dismiss();
    if(anon.checked) { forgetModelKey(); learningUI.reset(); }
    dialog.classList.toggle('anonymous',anon.checked);
    opts.sort='name';
    opts.direction=1;
    if (!data) return;
    opts.aliases=anon.checked ? aliasesFor(data.students) : null;
    filters();
    draw();
  };
  tools.onchange=e=>{
    if (!data) return;
    opts[e.target.name]=e.target.value;
    filters();
    draw();
  };
  action('refresh').onclick=load;
  action('export').onclick=download;
  action('close').onclick=close;
  detail.onpointerenter=()=>clearTimeout(timer);
  detail.onpointerleave=deferDismiss;
  detail.onfocusout=deferDismiss;
  grid.onscroll=()=>dismiss();
  dialog.onpointerdown=e=>{
    if (anchor && !detail.contains(e.target) && !anchor.contains(e.target)) dismiss();
  };
  dialog.oncancel=e=>{if (anchor) {e.preventDefault();dismiss(true);}};
  dialog.onclose=()=>{if (!dialog.open && key) close();};
  return {sync,reset,hasUnsaved:learningUI.dirty,assess(post){
    launcher.click();
    if(current() && dialog.open && key===current())learningUI.open({section:'',kind:'all',post});
  }};
}
