/**
 * 獨立的教師測試名單。選人前重新取得教師專用學生檢視；
 * 登出、關閉或切換看板後，任何遲到的回應都不能啟動測試。
 */
import { studentKey } from './group-access.js';
import { testStudents, practiceGroups } from './student-lab.js';

export function setupStudentLab({ state, lab, fetchView, switchView, handle, openGroups }) {
  const $ = id => document.getElementById(id);
  const button = $('testStudentButton'), menu = $('testStudentMenu');
  const dialog = $('testStudentDialog'), list = $('testStudentList');
  const status = $('testStudentStatus'), group = $('testStudentGroup');
  let generation = 0, selected = -1;
  function sync(allowed) {
    const active = lab.active;
    document.body.classList.toggle('testing-student', active);
    button.hidden = !active && !allowed;
    menu.hidden = !allowed || active;
    button.disabled = !!state.switchingView;
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? '返回授課教師' : '測試學生';
    button.title = active ? lab.current.name + ' · ' + (lab.group || '未分組') + '，按一下返回原教師身分' : '選擇已登入的測試學生';
    button.setAttribute('aria-label', active ? lab.current.name + '，返回授課教師' : '測試學生');
    if (!allowed && dialog.open) dialog.close();
  }
  function open() {
    if (button.hidden || lab.active || state.switchingView || state.board?.role !== 'teacher') return;
    const data = lab.roster(state);
    const groups = data?.groups || practiceGroups(state.board);
    const active = new Map(data?.students.map(s => [s.key, s.groupId]));
    const count = data ? active.size : testStudents.length;
    $('testStudentHelp').textContent = count + ' 位測試學生已登入。點選姓名進入學生畫面，再按頁首「返回授課教師」。';
    group.replaceChildren(new Option('依序分配各組', 'auto'), new Option('未分組', ''));
    for (const g of groups) group.add(new Option(g.name, g.id));
    if (data) {
      group.add(new Option('依分組名單', 'assigned'), 0);
      group.value = 'assigned';
    }
    $('testStudentGroupField').hidden = !groups.length;
    const paint = () => {
      list.replaceChildren();
      testStudents.forEach((person, index) => {
        const key = studentKey(person);
        if (data && !active.has(key)) return;
        const assigned = group.value === 'assigned';
        const target = group.value === 'auto' && groups.length ? groups[index % groups.length]
          : groups.find(g => g.id === (assigned ? active.get(key) : group.value));
        const row = document.createElement('button'), label = document.createElement('strong');
        const detail = document.createElement('span');
        row.type = 'button';
        row.className = 'test-student-row';
        label.textContent = person.name;
        detail.textContent = '已登入' + (groups.length ? ' · ' + (target?.name || '未分組') : '');
        row.append(label, detail);
        row.dataset.studentIndex = String(index);
        row.onclick = () => choose(index, assigned ? undefined : target?.id || null);
        list.append(row);
      });
    };
    group.onchange = paint;
    paint();
    status.textContent = count ? '' : '所有測試學生均已移除，可在「測試學生分組」中還原。';
    $('testStudentFields').disabled = false;
    if (!dialog.open) dialog.showModal();
    (list.querySelector('[data-student-index="' + selected + '"]') || list.firstElementChild || $('testStudentGroups')).focus();
  }
  async function choose(index, groupId) {
    // 切換前先核對目前練習名單。被移除的學生即使仍在舊選單中也不能再次進入。
    if (!dialog.open || $('testStudentFields').disabled || state.board?.role !== 'teacher') return;
    const key = ++generation, token = state.token;
    $('testStudentFields').disabled = true;
    status.textContent = '正在開啟 ' + testStudents[index].name + ' 的畫面…';
    let timer;
    try {
      const view = await Promise.race([
        fetchView(token),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('載入逾時，請重新選擇學生。')), 20000);
        }),
      ]);
      if (key !== generation || !dialog.open || token !== state.token || state.board?.role !== 'teacher') return;
      lab.checkEntry(state, index, groupId, view);
      selected = index;
      await switchView({ index, groupId, view });
      if (dialog.open) status.textContent = '請先完成目前的操作，再選擇學生。';
    } catch (error) {
      if (key !== generation) return;
      if (['LOGIN_REQUIRED', 'BOARD_DELETED', 'FORBIDDEN'].includes(error.code)) {
        dialog.close();
        handle(error);
      } else status.textContent = error.message || '無法切換，請重新選擇學生。';
    } finally {
      clearTimeout(timer);
      if (key === generation) $('testStudentFields').disabled = false;
    }
  }
  dialog.onclose = () => { generation++; };
  $('testStudentClose').onclick = () => dialog.close();
  $('testStudentReset').onclick = () => {
    if (!lab.active && confirm('清除這 12 位測試學生的練習內容？正式看板不受影響。')) {
      lab.clear(state);
      selected = -1;
      open();
      status.textContent = '已清除本頁練習內容。';
    }
  };
  $('testStudentGroups').onclick = () => {
    dialog.close();
    openGroups();
  };
  menu.onclick = open;
  button.onclick = () => lab.active ? switchView() : open();
  // 畫面清理和清除練習資料是不同操作。關閉選單不應誤刪其他測試學生的練習成果。
  return { sync, open, reset() {
    generation++;
    selected = -1;
    if (dialog.open) dialog.close();
    lab.clear(state);
  } };
}
