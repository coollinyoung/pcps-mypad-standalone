/** 本機登入只導向新北官方白名單，不使用外部回跳網站。 */
export function createLoginDestination(win) {
  return {
    navigate(value) {
      // 本機版由原分頁導向核准的教育帳號入口。收到任意網址不能直接交給瀏覽器。
      const url = new URL(value);
      if (
        url.origin !== "https://openid.ntpc.edu.tw" ||
        url.pathname !== "/OpenId/Provider" ||
        url.username ||
        url.password
      )
        throw Error("不是新北市教育帳號的官方登入網址。");
      win.location.assign(url.href);
    },
    cancel() {},
  };
}
