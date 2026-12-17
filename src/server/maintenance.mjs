/** 關閉更新前先擋住新請求並等待既有非同步工作。
 * 瀏覽器斷線不代表資料寫入已結束，所以另外追蹤 route Promise。
 */
export function maintenanceGate(app, busy = () => false) {
  let blocked = false, responses = 0, tasks = 0;
  app.use((_req, res, next) => {
    if (blocked) { res.status(503).set('Retry-After', '30').json({ ok: false, error: { code: 'UPDATING', message: '老師正在更新 MyPad，請保留草稿，稍後重新整理。' } }); return; }
    responses++;
    let ended = false;
    const done = () => { if (!ended) { ended = true; responses--; } };
    res.once('finish', done); res.once('close', done); next();
  });
  for (const method of ['get', 'post']) {
    const register = app[method].bind(app);
    app[method] = (...args) => register(...args.map(fn => typeof fn === 'function' && fn.constructor.name === 'AsyncFunction' ? async function (...parameters) {
      tasks++; try { return await fn(...parameters); } finally { tasks--; }
    } : fn));
  }
  return {
    async drain(timeout = 30000) {
      // 先停止接受新工作，再等回應與背景工作都歸零。修改逾時流程時要確認未升級的主機能恢復服務。
      blocked = true; const start = Date.now();
      while (responses || tasks || busy()) {
        if (Date.now() - start >= timeout) { blocked = false; throw Error('仍有投稿、教材或分享工作未完成，更新已暫停；請稍後重試。'); }
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    },
    resume() { blocked = false; },
  };
}
