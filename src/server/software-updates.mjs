/** 瀏覽器僅能要求開啟桌面更新頁；下載與安裝仍由本機受限 IPC 處理。 */
import { fail } from '../web/core.js';

export class SoftwareUpdates {
  constructor({ store, boards, auth, metadata, openUpdates }) {
    Object.assign(this, { store, boards, auth, metadata, openUpdates });
  }
  status(token, local) {
    const { identity } = this.auth.session(token);
    if (!this.boards.canCreate(identity)) fail('FORBIDDEN', '軟體更新由授課電腦的管理教師操作。');
    const owner = this.store.setting('owner')?.sub === identity.sub;
    const desktop = typeof this.openUpdates === 'function';
    return {
      version: this.metadata.version,
      label: this.metadata.releaseLabel || 'v' + this.metadata.version,
      product: this.metadata.productName,
      releaseUrl: 'https://github.com/coollinyoung/' + this.metadata.name + '/releases/latest',
      canOpen: owner && local && desktop,
      message: !owner ? '請由這台授課電腦的管理教師執行更新。'
        : !local ? '請回到安裝 MyPad 的授課電腦，開啟看板的「軟體更新」。'
        : !desktop ? '請開啟 Windows 桌面 MyPad，再從「軟體更新」操作。'
        : '按下方按鈕會開啟桌面更新頁並檢查新版。下載時可繼續上課，安裝仍需您在桌面確認。',
    };
  }
  open(token, local) {
    // 瀏覽器只能請求主機打開更新介面。安裝檔選擇、驗證與執行都留在桌面程序。
    const status = this.status(token, local);
    if (!status.canOpen) fail('UPDATE_DESKTOP_REQUIRED', status.message);
    this.openUpdates();
    return { opened: true };
  }
}
