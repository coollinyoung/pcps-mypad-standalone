/**
 * 看板顯示比例只保存於此瀏覽器分頁（重新整理仍保留），不變更課程資料或其他使用者的畫面。
 * 對欄位套用 CSS zoom；主看板仍用原螢幕座標捲動、拖曳定位，對話框不縮放。
 */
export function zoomPercent(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 50 && n <= 150
    ? Math.round(n / 5) * 5
    : 100;
}
export function setupBoardZoom({
  board,
  slider,
  output,
  minus,
  plus,
  reset,
  store,
  refresh,
}) {
  let percent = zoomPercent(store.get("mypad:board-zoom"));
  function apply(value, save = true) {
    // 這是看板顯示比例。地圖另有地理縮放層級，不能用這個百分比直接計算圖釘經緯度。
    percent = zoomPercent(value);
    board.style.setProperty("--board-zoom", String(percent / 100));
    slider.value = String(percent);
    slider.setAttribute("aria-valuetext", percent + "%");
    output.textContent = percent + "%";
    minus.disabled = percent === 50;
    plus.disabled = percent === 150;
    if (save) store.set("mypad:board-zoom", String(percent));
    refresh();
  }
  slider.addEventListener("input", () => apply(slider.value));
  minus.onclick = () => apply(Math.max(50, percent - 5));
  plus.onclick = () => apply(Math.min(150, percent + 5));
  reset.onclick = () => apply(100);
  apply(percent, false);
  return {
    get percent() {
      return percent;
    },
  };
}
