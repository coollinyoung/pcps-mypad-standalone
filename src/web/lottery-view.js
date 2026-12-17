/**
 * 【繁體中文註解版】抽籤圓盤與外圈方塊動畫
 * 根據已決定的中籤者計算旋轉或亮框停靠位置。
 * 此模組負責視覺回饋，不存取 Drive，也不授予學生抽籤管理權限。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
export function wheelTarget(rotation, index, count) {
  // 畫面轉動角度來自抽中項目在候選清單的位置。調整繪製起始角度時須同步校正指針。
  const target = (360 - ((index + 0.5) * 360) / count) % 360;
  return rotation + 5 * 360 + ((target - (rotation % 360) + 360) % 360);
}
/**
 * ringPath：計算外圈方塊的繞行順序，供抽籤動畫停靠。
 */
export function ringPath(side) {
  const cells = [];
  for (let x = 0; x < side; x++) cells.push([x, 0]);
  for (let y = 1; y < side; y++) cells.push([side - 1, y]);
  for (let x = side - 2; x >= 0; x--) cells.push([x, side - 1]);
  for (let y = side - 2; y > 0; y--) cells.push([0, y]);
  return cells;
}
/**
 * rosterLines：將抽籤名單轉成每行一人的編輯文字。
 */
export function rosterLines(text) {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
