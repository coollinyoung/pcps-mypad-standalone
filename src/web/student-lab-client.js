/**
 * 獨立的教師測試名單。選人前重新取得教師專用學生檢視；
 * 登出、關閉或切換看板後，任何遲到的回應都不能啟動測試。
 */
import { testStudents, practiceGroups } from './student-lab.js';

export function setupStudentLab({ state, lab, fetchView, switchView, handle }) {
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
    const groups = practiceGroups(state.board);
    group.replaceChildren(new Option('依序分配各組', 'auto'), new Option('未分組', ''));
    for (const g of groups) group.add(new Option(g.name, g.id));
    $('testStudentGroupField').hidden = !groups.length;
    const paint = () => {
      list.replaceChildren();
      testStudents.forEach((person, index) => {
        const target = group.value === 'auto' && groups.length ? groups[index % groups.length] : groups.find(g => g.id === group.value);
        const row = document.createElement('button'), label = document.createElement('strong');
        const detail = document.createElement('span');
        row.type = 'button';
        row.className = 'test-student-row';
        label.textContent = person.name;
        detail.textContent = '已登入' + (groups.length ? ' · ' + (target?.name || '未分組') : '');
        row.append(label, detail);
        row.onclick = () => choose(index, target?.id);
        list.append(row);
      });
    };
    group.onchange = paint;
    paint();
    status.textContent = '';
    $('testStudentFields').disabled = false;
    dialog.showModal();
    list.children[selected < 0 ? 0 : selected].focus();
  }
  async function choose(index, groupId) {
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
      if (!view?.studentView || view.deleted || view.role !== 'student' ||
          (groupId && !practiceGroups(view).some(g => g.id === groupId)))
        throw Error('看板權限或組別已變更，請關閉後重試。');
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
      status.textContent = '已清除本頁練習內容。';
    }
  };
  menu.onclick = open;
  button.onclick = () => lab.active ? switchView() : open();
  return { sync, reset() {
    generation++;
    selected = -1;
    if (dialog.open) dialog.close();
    lab.clear(state);
  } };
}
