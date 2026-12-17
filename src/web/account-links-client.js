/** 顯示經伺服器驗證的目前身分；舊帳號轉換只在原生管理程式進行。 */
export function setupAccountLinks({ document, api, context, handle }) {
  const $ = (id) => document.getElementById(id),
    dialog = $("accountLinksDialog");
  let generation = 0;
  const open = async () => {
    // 登入身分和 Drive 授權帳號可能不同。畫面分別列出兩者，遲到的查詢結果不可用在下一位登入者身上。
    const epoch = ++generation,
      token = context().token;
    try {
      const result = await api("getLoginAccounts", token);
      if (epoch !== generation || token !== context().token) return;
      $("functionDrawer").close();
      $("accountLinksIdentity").textContent = [
        'MyPad 登入方式：新北教育帳號',
        (result.identity.loginProfile || result.identity).name,
        (result.identity.loginProfile || result.identity).email,
        (result.identity.loginProfile || result.identity).school,
        result.identity.googleDriveAccount ? '已連接 Google Drive：' + result.identity.googleDriveAccount.email : '尚未連接 Google Drive（瀏覽器登入 Google 不會自動授權 MyPad）',
      ]
        .filter(Boolean)
        .join(" · ");
      dialog.showModal();
    } catch (e) {
      handle(e);
    }
  };
  $("accountLinksButton").onclick = $("homeAccountLinks").onclick = open;
  $("accountLinksClose").onclick = () => dialog.close();
  return {
    reset() {
      generation++;
      dialog.close();
      $("accountLinksIdentity").textContent = "";
    },
  };
}
