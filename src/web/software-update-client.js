/** 從我的看板與課程功能表開啟同一個桌面更新流程。 */
export function setupSoftwareUpdates({ api, context }) {
  const $ = id => document.getElementById(id), dialog = $('softwareUpdateDialog');
  let generation = 0, snapshot = null, homeTeacher = false;
  const permitted = () => !!context().identity && !context().board?.studentView && !document.body.dataset.embed;
  function sync() {
    const allowed = permitted();
    $('softwareUpdateButton').hidden = !allowed || context().board?.role !== 'teacher';
    $('homeSoftwareUpdate').hidden = !allowed || !homeTeacher;
    if (!allowed) reset();
  }
  function reset() {
    generation++; snapshot = null; homeTeacher = false;
    dialog.close(); $('softwareUpdateButton').hidden = $('homeSoftwareUpdate').hidden = true;
    $('softwareUpdateOpen').disabled = true;
  }
  async function open() {
    // 每次開啟都先停用舊的更新入口。等主機回報目前身分能否操作，再更新按鈕和這個版本的下載連結。
    if (!permitted()) return;
    const epoch = ++generation, token = context().token;
    snapshot = null; $('softwareUpdateOpen').disabled = true;
    $('softwareUpdateVersion').textContent = '';
    $('softwareUpdateStatus').textContent = '正在確認版本與更新權限…';
    $('softwareUpdateDownload').hidden = true;
    $('functionDrawer').close(); dialog.showModal();
    try {
      const result = await api('getSoftwareUpdateInfo', token);
      if (epoch !== generation || token !== context().token || !dialog.open) return;
      snapshot = result;
      $('softwareUpdateVersion').textContent = result.product + ' · ' + result.label;
      $('softwareUpdateStatus').textContent = result.message;
      $('softwareUpdateOpen').disabled = !result.canOpen;
      $('softwareUpdateDownload').href = result.releaseUrl;
      $('softwareUpdateDownload').hidden = false;
    } catch (error) {
      if (epoch === generation) $('softwareUpdateStatus').textContent = error.message || '無法確認更新，請稍後重試。';
    }
  }
  $('softwareUpdateButton').onclick = $('homeSoftwareUpdate').onclick = open;
  $('softwareUpdateClose').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { generation++; snapshot = null; });
  $('softwareUpdateOpen').onclick = async () => {
    if (!snapshot?.canOpen || !permitted()) return;
    const epoch = generation, token = context().token;
    $('softwareUpdateOpen').disabled = true;
    try {
      await api('openSoftwareUpdate', token);
      if (epoch !== generation || token !== context().token) return;
      $('softwareUpdateStatus').textContent = '已開啟桌面 MyPad 的「軟體更新」。請在桌面視窗查看結果；上課結束後再確認安裝。';
    } catch (error) {
      if (epoch === generation) $('softwareUpdateStatus').textContent = error.message || '無法開啟更新頁，請回到桌面 MyPad 操作。';
    } finally {
      if (epoch === generation) $('softwareUpdateOpen').disabled = !snapshot?.canOpen;
    }
  };
  return { sync, reset, syncHome(teacher) { homeTeacher = !!teacher; sync(); } };
}
