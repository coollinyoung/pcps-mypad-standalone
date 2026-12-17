/**
 * 【繁體中文註解版】看板自動更新排程器
 * 以前一次請求的開始時間計算下一次間隔，避免把網路等待時間再加一次。一般前景間隔為 3 秒。
 * 最多一個讀取在途；多個手動更新合併成一次後續讀取。連續錯誤時退避，避免不斷增加 Google 服務壓力。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Start-to-start cadence: server response time is not added to the interval.
// There is only one read in flight, and explicit refreshes share one follow-up.
export const FOREGROUND_SYNC_MS = 3000,
  BACKGROUND_SYNC_MS = 5000;
/**
 * createBoardPolling：建立不重疊的輪詢排程，合併更新要求並在錯誤時退避。
 */
export function createBoardPolling({
  run,
  enabled,
  hidden,
  failures,
  interval,
  now = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let timer = null,
    flight = null,
    queued = null,
    started = null;
  function clear() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }
  function schedule() {
    clear();
    if (!enabled() || flight) return;
    const base = interval ? interval() : hidden() ? BACKGROUND_SYNC_MS : FOREGROUND_SYNC_MS,
      count = failures();
    const delay = count
      ? Math.min(60000, base * 2 ** Math.min(count, 5))
      : Math.max(250, base - (started === null ? 0 : now() - started));
    timer = setTimer(() => {
      timer = null;
      request();
    }, delay);
  }
  function start() {
    started = now();
    const result = Promise.resolve().then(run);
    flight = result;
    const finish = () => {
      // 輪詢等待前一個請求收尾。若改為固定間隔重複發送，慢速網路下會累積過期請求。
      flight = null;
      if (queued) {
        const next = queued;
        queued = null;
        if (enabled()) start().then(next.resolve, next.reject);
        else next.resolve();
      } else schedule();
    };
    result.then(finish, finish);
    return result;
  }
  function request() {
    clear();
    if (!enabled()) return Promise.resolve();
    if (flight) {
      if (!queued) {
        let resolve, reject;
        const promise = new Promise((a, b) => {
          resolve = a;
          reject = b;
        });
        queued = { promise, resolve, reject };
      }
      return queued.promise;
    }
    return start();
  }
  function stop() {
    clear();
    if (queued) {
      queued.resolve();
      queued = null;
    }
  }
  return { request, schedule, stop };
}
