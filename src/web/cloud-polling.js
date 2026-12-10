/**
 * 【繁體中文註解版】文字雲讀取排程器
 * 單一請求完成後才開始下一輪等待，並隨機錯開全班讀取，避免壅塞時繼續增加請求。
 * 停止排程不代表已發出的網路請求被取消，使用端仍需核對活動／身分及回應版號。
 * 閱讀索引：docs/WORD-CLOUD-RELIABILITY.md；本版改為回應結束後等待，壅塞時退避。
 */
export function createCloudPolling({
  run,
  enabled,
  failures,
  interval,
  random = Math.random,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let timer = null,
    stopped = false;
  const flights = new Set();
  function clear() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }
  function schedule() {
    clear();
    if (!enabled()) {
      stopped = true;
      return;
    }
    stopped = false;
    if (flights.size) return;
    const base = interval(),
      count = failures(),
      delay = Math.min(60000, base * 2 ** Math.min(count, 4)) * (1 + random() * 0.5);
    timer = setTimer(() => {
      timer = null;
      request();
    }, delay);
  }
  function request() {
    clear();
    if (!enabled()) return Promise.resolve();
    stopped = false;
    if (flights.size) return [...flights][0];
    const result = Promise.resolve().then(run);
    flights.add(result);
    schedule();
    const finish = () => {
      flights.delete(result);
      if (!stopped) schedule();
    };
    result.then(finish, finish);
    return result;
  }
  function stop() {
    stopped = true;
    clear();
  }
  return { request, schedule, stop };
}
