/** 桌面捷徑與管理頁共用同一入口，避免 127.0.0.1 與校園網址分散登入狀態。 */
function teachingHomeUrl(service) {
  if (service.school && !service.school.origin) throw Error("請先完成專屬網址驗證。");
  const networks = service.lanUrls();
  const selected = service.store.setting("shareOrigin");
  // 只開啟目前電腦實際提供的位址；換網路後不開舊 IP，也不信任任意外部網址。
  const base = [service.localUrl, ...networks].includes(selected)
    ? selected
    : networks[0] || service.localUrl;
  const url = new URL("/", service.school?.origin || base);
  // 固定從「我的看板」開始。指定單一看板的邀請連結另有入口，不能共用這個導向參數。
  url.searchParams.set("view", "home");
  return url.href;
}
module.exports = { teachingHomeUrl };
