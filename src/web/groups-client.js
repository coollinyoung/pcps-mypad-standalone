/**
 * 【繁體中文註解版】分組與欄位權限設定畫面
 * 搜尋、勾選學生後批次套用組別，再指定每個欄位可投稿組別。
 * 切換登入或學生檢視時清除私人名單；畫面權限不是服務端授權的替代。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupGroups — 搜尋、勾選學生後批次套用組別，再指定每個欄位可投稿組別。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupGroups({ api, context, id, apply, handle, lab, showStudents }) {
  const $ = (key) => document.getElementById(key),
    dialog = $('groupsDialog');
  let practice = false, roster = null,
    busy = false,
    generation = 0,
    lastMemberCount = null,
    pending = null,
    selected = new Set();
  const allowed = () =>
    context().board?.role === 'teacher' &&
    !context().board?.studentView &&
    !context().board?.deleted;
  const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const status = (text) => {
    $('groupsStatus').textContent = text;
  };
  const groupName = (gid) => roster?.groups.find((g) => g.id === gid)?.name || '未分組';
  const joined = () => (roster?.students || []).filter(s => s.status === 'joined');
  function autoControls() {
    const people = joined(), n = people.length, count = $('groupCount').valueAsNumber;
    const max = Math.min(n, 50), valid = Number.isInteger(count) && count >= 1 && count <= max;
    $('groupCount').max = String(max || 1);
    $('groupAuto').disabled = busy || !!pending || !valid;
    $('groupJoinedCount').textContent = practice
      ? '本次分組使用 ' + n + ' 位測試學生，不受篩選或勾選影響。'
      : '已加入本看板 ' + n + ' 位學生。只分配已加入的學生，不受搜尋、篩選或勾選影響。';
    const hint = $('groupAutoHint');
    if (!n || !valid) {
      hint.textContent = n ? '請輸入 1 到 ' + max + ' 之間的整數。' : practice ? '請先還原已移除的測試學生。' : '請讓學生登入並加入看板，名單會自動更新。';
      return;
    }
    const size = Math.floor(n / count), extra = n % count;
    const order = $('groupMethod').value === 'random' ? '先打亂學生順序' : practice ? '按測試學生編號依序排滿每組' : '按首次登入並加入本看板的順序，依序排滿每組';
    const existing = roster.groups.length;
    hint.textContent = order + '。' + (extra
      ? '前 ' + extra + ' 組各 ' + (size + 1) + ' 人，其餘每組 ' + size + ' 人。'
      : '每組 ' + size + ' 人。') + (existing ? '沿用前 ' + Math.min(existing, count) + ' 個組別，保留原組名和欄位。' : '');
  }
  function autoAssign() {
    // 搜尋和勾選只影響畫面或手動分配。自動分組的母數由目前名單內所有有效學生決定。
    if (!roster || $('groupAuto').disabled) return;
    mutate({
      action: 'auto', count: $('groupCount').valueAsNumber, method: $('groupMethod').value,
      joinedCount: joined().length, createSections: $('groupAutoSections').checked,
      sectionsRevision: roster.sectionsRevision,
    });
  }
  function controls() {
    dialog.querySelectorAll('button,input,select').forEach((e) => (e.disabled = busy || !!pending));
    if (!roster) {
      dialog.querySelectorAll('.classroom-step button,.classroom-step input,.classroom-step select').forEach(e => e.disabled = true);
      $('groupsReload').disabled = busy;
    }
    $('groupsClose').disabled = busy;
    $('groupsRetry').hidden = !pending;
    $('groupsRetry').disabled = busy;
    $('groupAssign').disabled = busy || !!pending || !selected.size;
    $('groupRename').disabled = busy || !!pending || !$('groupEdit').value;
    $('groupDelete').disabled = $('groupRename').disabled;
    autoControls();
  }
  function options(select, first) {
    const previous = select.value;
    select.replaceChildren(new Option(first, ''));
    for (const g of roster.groups) select.add(new Option(g.name, g.id));
    select.value = previous;
    if (select.selectedIndex < 0) select.value = '';
  }
  function visible() {
    const text = $('groupSearch').value.trim().toLowerCase(),
      filter = $('groupFilter').value;
    return (roster?.students || []).filter(
      (s) =>
        (!text || (s.name + ' ' + s.email + ' ' + groupName(s.groupId)).toLowerCase().includes(text)) &&
        (filter === 'all' || (filter === 'none' ? !s.groupId : s.groupId === filter)),
    );
  }
  function confirmStudent(person, restore) {
    // 移除和還原會改變參與資格。確認內容要標明目前名單來源，避免將練習操作套到正式學生。
    if (!allowed() || busy || pending || !roster) return;
    const dialog = $('groupMemberDialog');
    const target = person.name + (person.email ? '（' + person.email + '）' : '');
    const verb = restore ? '還原' : '移除';
    $('groupMemberTitle').textContent = verb + (practice ? '測試學生' : '學生');
    const effect = restore
      ? (practice ? '將回到測試名單，組別須重新指定。' : '將恢復此看板的存取資格，組別須重新指定。')
      : practice ? '只從練習名單移除，可隨時還原。'
      : person.status === 'pending' ? '只刪除本看板尚未加入的匯入名單項目，可重新匯入。原 Classroom 名單不變。'
      : '將取消分組並停止此學生存取目前看板，還原前無法用班級代碼加入。帳號、作品與其他看板都會保留。';
    $('groupMemberMessage').textContent = '確定要' + verb + '「' + target + '」嗎？' + effect;
    $('groupMemberConfirm').textContent = '確認' + verb;
    $('groupMemberConfirm').onclick = () => {
      dialog.close();
      mutate({ action: restore ? 'restoreStudent' : 'removeStudent', studentKey: person.key, studentStatus: person.status });
    };
    dialog.showModal();
    $('groupMemberCancel').focus();
  }
  function memberRow(s, info, restore = false) {
    const row = el('div', null, 'group-member-row');
    const button = el('button', restore ? '還原' : '移除', restore ? 'secondary small' : 'quiet small danger-text');
    button.type = 'button';
    button.setAttribute('aria-label', (restore ? '還原學生 ' : '移除學生 ') + s.name);
    button.onclick = () => confirmStudent(s, restore);
    row.append(info, button);
    return row;
  }
  function paintRemoved() {
    const removed = roster?.removedStudents || [];
    $('groupRemoved').hidden = !removed.length;
    $('groupRemovedTitle').textContent = '已移除的' + (practice ? '測試學生' : '學生') + '（' + removed.length + '）';
    const list = $('groupRemovedRows');
    list.replaceChildren();
    for (const person of removed) {
      const info = el('div', null, 'group-student'), name = el('span', person.name);
      if (person.email) name.append(el('small', person.email));
      info.append(name);
      list.append(memberRow(person, info, true));
    }
  }
  function paintStudents() {
    const rows = visible(),
      list = $('groupStudents');
    list.replaceChildren();
    for (const s of rows) {
      const row = el('label', null, 'group-student'),
        check = el('input');
      check.type = 'checkbox';
      check.value = s.key;
      check.checked = selected.has(s.key);
      check.onchange = () => {
        if (check.checked) selected.add(s.key);
        else selected.delete(s.key);
        paintSelection();
        controls();
      };
      const info = el('span'), line = el('span', null, 'group-student-name');
      const tag = groupName(s.groupId);
      line.append(el('strong', s.name), el('span', tag, 'group-tag' + (s.groupId ? ' assigned' : '')));
      check.setAttribute('aria-label', '選取 ' + s.name + '，' + tag);
      info.append(line, el('small', [practice ? '已登入' : s.status === 'joined' ? '已加入' : '尚未加入', s.email].filter(Boolean).join(' · ')));
      row.append(check, info);
      list.append(memberRow(s, row));
    }
    if (!rows.length)
      list.append(
        el(
          'p',
          roster?.students.length
            ? '沒有符合的學生。'
            : practice ? '請在下方還原測試學生。' : '尚無學生。請先讓學生登入並加入看板。',
          'hint',
        ),
      );
    $('groupAll').checked = !!rows.length && rows.every((s) => selected.has(s.key));
    paintSelection();
    controls();
  }
  function paintSelection() {
    const rows = visible(),
      count = rows.filter((s) => selected.has(s.key)).length;
    $('groupAll').checked = !!rows.length && count === rows.length;
    $('groupAll').indeterminate = count > 0 && count < rows.length;
    $('groupSelection').textContent =
      '已選 ' + selected.size + ' 名／名單 ' + (roster?.students.length || 0) + ' 名';
  }
  function paintCounts() {
    const totals = $('groupCounts'), people = joined();
    totals.replaceChildren();
    for (const group of roster.groups) {
      const n = people.filter(s => s.groupId === group.id).length;
      totals.append(el('span', group.name + ' · ' + n + ' 人', 'group-tag'));
    }
    const free = people.filter(s => !s.groupId).length;
    if (free) totals.append(el('span', '未分組 · ' + free + ' 人', 'group-tag'));
  }
  function paint() {
    paintCounts();
    paintRemoved();
    options($('groupEdit'), '選擇要修改的組別');
    options($('groupAssignTarget'), '取消分組');
    const filter = $('groupFilter').value;
    $('groupFilter').replaceChildren(new Option('全部學生', 'all'), new Option('未分組', 'none'));
    for (const g of roster.groups) $('groupFilter').add(new Option(g.name, g.id));
    $('groupFilter').value = filter;
    if ($('groupFilter').selectedIndex < 0) $('groupFilter').value = 'all';
    $('groupName').value = roster.groups.find((g) => g.id === $('groupEdit').value)?.name || '';
    const list = $('groupSections');
    list.replaceChildren();
    for (const section of roster.sections) {
      const row = el('div', null, 'group-section'),
        label = el('label', section.name),
        select = el('select');
      select.setAttribute('aria-label', section.name + '可投稿組別');
      select.add(new Option('全班可投稿', ''));
      for (const g of roster.groups) select.add(new Option('僅限 ' + g.name, g.id));
      select.value = section.groupId || '';
      label.append(select);
      const save = el('button', '儲存', 'secondary small');
      save.type = 'button';
      save.onclick = () =>
        mutate({ action: 'restrict', sectionId: section.id, groupId: select.value || null });
      row.dataset.section = section.id;
      row.append(label, save);
      list.append(row);
    }
    paintStudents();
  }
  // 沿用看板的同步節奏。有人加入或離開才取名單，不重設老師正在修改的欄位或勾選。
  async function refreshStudents() {
    if (practice || $('groupMemberDialog').open) return;
    const { token, board } = context();
    const count = board.memberCount;
    if (!Number.isInteger(count) || count === lastMemberCount || busy || pending || !roster ||
        $('groupAutoDialog').open || $('groupDeleteDialog').open) return;
    const run = ++generation;
    lastMemberCount = count;
    try {
      const next = await api('getStudentGroups', token);
      if (run !== generation || token !== context().token || !dialog.open || !allowed()) return;
      if (next.revision !== roster.revision || next.sectionsRevision !== roster.sectionsRevision) {
        status('分組或欄位設定已變動，請按「重新載入名單與設定」。');
        return;
      }
      roster.students = next.students;
      roster.removedStudents = next.removedStudents;
      paintRemoved();
      const keys = new Set(next.students.map(s => s.key));
      selected = new Set([...selected].filter(key => keys.has(key)));
      paintCounts();
      paintStudents();
    } catch (e) {
      if (run !== generation || !dialog.open) return;
      status('名單更新未完成，請按「重新載入名單與設定」。');
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    }
  }
  async function load() {
    if (busy || !allowed() || pending) return;
    lastMemberCount = context().board.memberCount;
    const run = ++generation,
      token = context().token;
    busy = true;
    controls();
    status('正在載入學生與分組…');
    try {
      const next = await api(practice ? 'getStudentBoard' : 'getStudentGroups', token);
      if (run !== generation || token !== context().token || !allowed()) return;
      const data = practice ? lab.openGroups(context(), next) : next;
      if (!roster && data.students.filter(s => s.status === 'joined').length === 1)
        $('groupCount').value = '1';
      roster = data;
      selected.clear();
      paint();
      status(practice ? '正在編輯測試名單。每位測試學生可指定一組。' : '正在編輯正式名單。每位學生可指定一組。');
    } catch (e) {
      if (run === generation) {
        status(e.message || '載入未完成，請重試。');
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    } finally {
      if (run === generation) {
        busy = false;
        controls();
      }
    }
  }
  const definitive = new Set([
    'FORBIDDEN',
    'JOIN_REQUIRED',
    'INVALID_INPUT',
    'INVALID_STUDENT',
    'CLASS_FULL',
    'GROUP_CONFLICT',
    'GROUP_EXISTS',
    'GROUP_IN_USE',
    'GROUP_NOT_FOUND',
    'GROUP_LIMIT',
    'SECTION_NOT_FOUND',
    'SECTION_LIMIT',
    'OPERATION_CONFLICT',
  ]);
  // 只把組數交給主機。重試沿用同一憑據；亂數與學生身分僅在試教副本處理。
  let layout;
  async function fillPractice(token, run) {
    const input = pending;
    const valid = () => run === generation && token === context().token && allowed() && pending === input;
    if (layout?.operationId !== input.operationId) {
      const current = await api('getStudentGroups', token);
      if (!valid()) return;
      if (current.sectionsRevision !== context().board.sectionsRevision)
        throw Object.assign(Error('欄位有異動，請重新載入。'), { code: 'GROUP_CONFLICT' });
      layout = { action: 'practiceSections', count: input.count, operationId: input.operationId,
        method: 'sequential', joinedCount: 0, createSections: true,
        baseRevision: current.revision, sectionsRevision: current.sectionsRevision };
    }
    const saved = await api('manageStudentGroups', token, layout);
    if (!valid() || !saved.saved) return;
    apply(saved.board);
    const view = await api('getStudentBoard', token);
    if (!valid()) return;
    if (view.version !== saved.board.version || view.version !== context().board.version)
      throw Object.assign(Error('看板已更新，請重新載入測試名單。'), { code: 'GROUP_CONFLICT' });
    return lab.assignSections(context(), view, saved.roster.groups, input);
  }
  async function commit() {
    // 練習名單的修改只留在目前分頁，正式名單則交給服務端。兩條路徑都要重畫組別與可選欄位。
    if (busy || !pending || !allowed()) return;
    const run = ++generation,
      token = context().token;
    busy = true;
    controls();
    status('正在儲存分組設定…');
    try {
      const result = practice
        ? pending.action === 'auto' && pending.createSections
          ? await fillPractice(token, run) : lab.updateGroups(context(), pending)
        : await api('manageStudentGroups', token, pending);
      if (run !== generation || token !== context().token || !allowed()) return;
      if (!result.saved) throw Error('尚未確認保存，請重試。');
      const action = pending.action;
      const automatic = pending.action === 'auto', count = pending.count;
      pending = null;
      roster = result.roster;
      if (!practice) lastMemberCount = result.board.memberCount;
      if (automatic) {
        $('groupSearch').value = '';
        $('groupFilter').value = 'all';
      }
      selected.clear();
      if (!practice) apply(result.board);
      paint();
      status(action === 'removeStudent' ? '已從目前名單移除。' :
        action === 'restoreStudent' ? '已還原，請視需要重新指定組別。' : automatic
        ? '已將 ' + joined().length + (practice ? ' 位測試學生分為 ' : ' 位學生分為 ') + count + ' 組。' + (practice && layout?.operationId === result.layoutId && result.layoutId ? '已補齊看板欄位與投稿權限。' : '請在學生總表查看結果。')
        : practice ? '已更新練習副本，正式看板不受影響。' : '已儲存。欄位投稿權限會同步更新。');
    } catch (e) {
      if (run !== generation) return;
      if (definitive.has(e.code)) pending = null;
      status((e.message || '連線中斷。') + (pending ? ' 請按「確認／重試」，不會重複建立。' : ''));
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        controls();
      }
    }
  }
  function mutate(input) {
    if (!roster || busy || pending || !allowed()) return;
    pending = { ...input, operationId: id(), baseRevision: roster.revision };
    commit();
  }
  async function selectSource(testing) {
    // 來源切換時，勾選、搜尋與尚未送出的操作都要留意所屬名單，不能只替換標題。
    if (busy || pending || !allowed()) return;
    practice = testing;
    roster = null;
    selected.clear();
    $('groupsReal').setAttribute('aria-pressed', String(!testing));
    $('groupsPractice').setAttribute('aria-pressed', String(testing));
    $('practiceTools').hidden = !testing;
    $('groupsTitle').textContent = testing ? '測試學生分組與欄位投稿權限' : '學生分組與欄位投稿權限';
    $('groupSearch').value = $('groupNewName').value = $('groupName').value = '';
    $('groupCount').value = '2';
    $('groupMethod').value = 'sequential';
    $('groupAutoSections').checked = true;
    $('groupRemoved').open = false;
    for (const key of ['groupEdit', 'groupAssignTarget', 'groupFilter', 'groupCounts', 'groupSections']) $(key).replaceChildren();
    paintRemoved();
    paintStudents();
    dialog.scrollTop = 0;
    await load();
  }
  async function open(sectionId, testing = false) {
    if (!allowed() || busy) return;
    $('functionDrawer').close();
    dialog.showModal();
    if (!pending) await selectSource(testing);
    else if (testing !== practice) status('請先確認上次分組操作，再切換名單。');
    if (sectionId)
      Array.from($('groupSections').children)
        .find((e) => e.dataset.section === sectionId)
        ?.scrollIntoView({ block: 'center' });
  }
  function reset() {
    generation++;
    busy = false;
    roster = null;
    pending = null;
    selected.clear();
    dialog.close();
    $('groupDeleteDialog').close();
    $('groupMemberDialog').close();
    $('groupMemberConfirm').onclick = null;
    $('groupMemberMessage').textContent = '';
    paintRemoved();
    $('groupAutoDialog').close();
    $('groupCounts').replaceChildren();
    $('groupSearch').value = '';
    $('groupFilter').value = 'all';
    $('groupCount').value = '2';
    $('groupMethod').value = 'sequential';
    $('groupAutoSections').checked = true;
    for (const key of ['groupEdit', 'groupAssignTarget', 'groupFilter']) $(key).replaceChildren();
    $('groupJoinedCount').textContent = $('groupAutoHint').textContent = '';
    $('groupsButton').hidden = true;
    $('groupStudents').replaceChildren();
    $('groupSections').replaceChildren();
  }
  function sync() {
    $('groupsButton').hidden = !allowed();
    if (!allowed() && dialog.open) reset();
    else if (dialog.open) refreshStudents();
  }
  $('groupMemberCancel').onclick = () => $('groupMemberDialog').close();
  $('groupsReal').onclick = () => { if (practice) selectSource(false); };
  $('groupsPractice').onclick = () => { if (!practice) selectSource(true); };
  $('groupTryStudent').onclick = () => {
    if (!practice || !allowed() || busy || pending) return;
    dialog.close();
    showStudents();
  };
  $('groupsButton').onclick = () => open();
  $('groupsClose').onclick = () => dialog.close();
  $('groupsReload').onclick = load;
  $('groupsRetry').onclick = commit;
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $('groupCount').oninput = autoControls;
  $('groupMethod').onchange = autoControls;
  $('groupAuto').onclick = () => {
    if (!joined().some(s => s.groupId)) return autoAssign();
    $('groupAutoMessage').textContent = '依「' + $('groupMethod').selectedOptions[0].text +
      '」將 ' + joined().length + (practice ? ' 位測試學生重新分為 ' : ' 位已加入學生重新分為 ') + $('groupCount').value +
      (practice ? ' 組。只會取代這些測試學生的分組，正式名單不變。' : ' 組。原本的學生分組會被取代，既有欄位、貼文及互評任務會保留。');
    $('groupAutoDialog').showModal();
  };
  $('groupAutoCancel').onclick = () => $('groupAutoDialog').close();
  $('groupAutoConfirm').onclick = () => {
    $('groupAutoDialog').close();
    autoAssign();
  };
  $('groupCreate').onclick = () => mutate({ action: 'create', name: $('groupNewName').value });
  $('groupEdit').onchange = () => {
    $('groupName').value = roster.groups.find((g) => g.id === $('groupEdit').value)?.name || '';
    controls();
  };
  $('groupRename').onclick = () =>
    mutate({ action: 'rename', groupId: $('groupEdit').value, name: $('groupName').value });
  $('groupDelete').onclick = () => {
    $('groupDeleteMessage').textContent =
      '刪除「' +
      groupName($('groupEdit').value) +
      '」後，組員將變成未分組，貼文不會刪除。仍有欄位使用此組時須先調整欄位。';
    $('groupDeleteDialog').showModal();
  };
  $('groupDeleteCancel').onclick = () => $('groupDeleteDialog').close();
  $('groupDeleteConfirm').onclick = () => {
    $('groupDeleteDialog').close();
    mutate({ action: 'delete', groupId: $('groupEdit').value });
  };
  $('groupAssign').onclick = () =>
    mutate({
      action: 'assign',
      studentKeys: [...selected],
      groupId: $('groupAssignTarget').value || null,
    });
  $('groupSearch').oninput = paintStudents;
  $('groupFilter').onchange = paintStudents;
  $('groupAll').onchange = () => {
    for (const s of visible())
      if ($('groupAll').checked) selected.add(s.key);
      else selected.delete(s.key);
    paintStudents();
  };
  return {
    sync,
    reset,
    openPractice: () => open(null, true),
    decorate(head, section) {
      if (section.postingGroupId)
        head.append(el('span', '僅限 ' + section.postingGroupName + ' 投稿', 'group-column-badge'));
      if (!allowed()) return;
      const actions = head.querySelector('.column-menu-actions'),
        button = el('button', '設定投稿組別');
      button.type = 'button';
      button.onclick = () => {
        head.querySelector('details').open = false;
        open(section.id);
      };
      actions?.append(button);
    },
  };
}
