/**
 * 新版新北登入只用此儲存區保留活動目的地；身分持有證明改由 HttpOnly Cookie 負責。
 * 相容舊入口時仍以「原分頁」保存短期 verifier。
 * 官方登入會在同一分頁離開 MyPad 再回來；sessionStorage 可跨該次導頁與重整保留，
 * 且不同分頁彼此隔離。不能使用 localStorage：桌面再次開啟建立教學空間時，
 * 另一分頁會覆寫 verifier，讓第一個合法回跳被後端拒絕。
 * 舊版共用資料不讀入、不遷移，避免把其他分頁的身分交接混入本次登入。
 */
export function createPendingLoginStore(win, boardId = "") {
  // 同一分頁可能先後開啟不同看板，用看板 ID 區隔尚未完成的登入。回跳時必須使用與出發時相同的鍵。
  const key = "mypad:pending-login" + (boardId ? ":board:" + boardId : "");
  return {
    get() {
      try {
        return JSON.parse(win.sessionStorage.getItem(key) || "null");
      } catch {
        return null;
      }
    },
    set(value) {
      // 必須確認瀏覽器真的寫入；只存在記憶體的 verifier 在導頁後會消失。
      try {
        const encoded = JSON.stringify(value);
        win.sessionStorage.setItem(key, encoded);
        if (win.sessionStorage.getItem(key) !== encoded)
          throw Error("not persisted");
      } catch {
        throw Error(
          "瀏覽器無法保存登入資料。請允許此 MyPad 網址儲存網站資料後重試；首次使用請回到桌面 MyPad，重新按「使用新北帳號建立教學空間」。",
        );
      }
    },
    clear() {
      // 完成交換後即使清除失敗也不阻擋已取得的 session；伺服器交接碼只能用一次。
      try {
        win.sessionStorage.removeItem(key);
      } catch {}
    },
  };
}
