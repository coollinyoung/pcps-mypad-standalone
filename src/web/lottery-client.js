/**
 * 【繁體中文註解版】教師抽籤操作與保存流程
 * 收集抽籤名單、模式與不重複設定，先取得服務端結果再播放動畫。
 * resetRound 是開新輪次，必須由老師操作；動畫結束不代表另一次抽籤。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；首次帶入課程學生，保存後才更動正式抽籤名單。
 */
import { clientWindow, windowLabel, activityNow } from './activity-time.js';
import { lotteryCandidates, normalizeLotteryNames } from './lottery.js';
import { wheelTarget, ringPath, rosterLines } from './lottery-view.js';

/**
 * setupLottery — 收集抽籤名單、模式與不重複設定，先取得服務端結果再播放動畫。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupLottery({ api, context, id, store, handle }) {
  const $ = (name) => document.getElementById(name),
    dialog = $('lotteryDialog');
  const ui = {
    data: null,
    busy: false,
    dirty: false,
    style: 'wheel',
    rotation: 0,
    page: 0,
    highlight: null,
    pending: null,
    epoch: 0,
    animation: null,
  };
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls || '';
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const key = () => 'mypad:lottery:' + context().identity?.sub;
  function persist() {
    if (!context().identity) return;
    store.set(
      key(),
      JSON.stringify({
        style: ui.style,
        pending: ui.pending,
        draft: ui.dirty
          ? { names: $('lotteryNames').value, withoutReplacement: $('lotteryExclude').checked }
          : null,
      }),
    );
  }
  function message(text, error = false) {
    $('lotteryMessage').textContent = text;
    $('lotteryMessage').classList.toggle('error', error);
  }
  function namesToForm() {
    if (!ui.data) return;
    $('lotteryNames').value = ui.data.entries.map((e) => e.label).join('\n');
    $('lotteryExclude').checked = ui.data.withoutReplacement;
    ui.dirty = false;
  }
  function available() {
    return ui.data ? lotteryCandidates(ui.data) : [];
  }
  // 載入只建立草稿；老師保存才開始新輪次，避免新學生加入時清除既有已抽紀錄。
  function joinedNamesToForm() {
    const names = ui.data?.joinedNames || [];
    if (!names.length) return false;
    $('lotteryNames').value = names.join('\n');
    ui.dirty = true;
    persist();
    return true;
  }
  function joinedRoster() {
    const names = ui.data?.joinedNames || [];
    $('lotteryJoinedSummary').textContent = '已加入課程學生（' + names.length + ' 位）';
    const list = $('lotteryJoinedList');
    list.replaceChildren();
    names.forEach((name, index) => {
      const group = ui.data.joinedGroups?.[index];
      list.append(make('li', '', name + (group ? '（' + group + '）' : '')));
    });
    $('lotteryJoinedEmpty').hidden = !!names.length;
  }
  function controls() {
    const saved = !!ui.data,
      paused = context().board?.settings?.lottery === false,
      blocked = paused || ui.busy || !!ui.pending;
    dialog.querySelectorAll('button,input,textarea').forEach((e) => (e.disabled = ui.busy));
    [
      'saveLottery',
      'lotteryReset',
      'lotteryNames',
      'lotteryExclude',
      'generateSeats',
      'seatCount',
      'loadLotteryNames',
      'loadJoinedLotteryNames',
    ].forEach((k) => ($(k).disabled = blocked || !saved));
    $('lotteryStart').disabled =
      blocked ||
      !saved ||
      ui.dirty ||
      !available().length ||
      !clientWindow(context().board, 'lottery').open;
    $('retryLottery').hidden = !ui.pending;
    $('retryLottery').disabled = ui.busy;
    $('lotteryReset').disabled = blocked || !ui.data?.entries.length;
    $('lotteryRemaining').textContent = saved
      ? '可抽 ' +
        available().length +
        ' / ' +
        ui.data.entries.length +
        ' 位 · 第 ' +
        ui.data.round +
        ' 輪'
      : '載入名單中…';
    if (clientWindow(context().board, 'lottery').configured)
      $('lotteryRemaining').textContent +=
        ' · ' + windowLabel(clientWindow(context().board, 'lottery'), activityNow());
    $('lotteryDraftNotice').hidden = !ui.dirty;
    $('lotteryWheelTab').setAttribute('aria-pressed', String(ui.style === 'wheel'));
    $('lotteryRingTab').setAttribute('aria-pressed', String(ui.style === 'ring'));
    $('lotteryWheel').hidden = ui.style !== 'wheel';
    $('lotteryRing').hidden = ui.style !== 'ring';
    $('ringPaging').hidden = ui.style !== 'ring' || (ui.data?.entries.length || 0) <= 24;
    $('ringPrevious').disabled = ui.busy || ui.page === 0;
    $('ringNext').disabled =
      ui.busy || ui.page >= Math.ceil((ui.data?.entries.length || 0) / 24) - 1;
    $('lotteryStart').textContent = ui.busy
      ? '抽籤進行中…'
      : available().length
        ? '開始抽籤'
        : '請先設定名單或開始新一輪';
  }
  function wheel() {
    const canvas = $('lotteryCanvas'),
      ctx = canvas.getContext('2d'),
      entries = ui.data?.entries || [],
      size = 800,
      r = 377,
      c = 400;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    const colors = ['#d4eadd', '#ffe9a6', '#e8dcf5', '#d6e8f7', '#f9dce1', '#ffdfbf'];
    if (!entries.length) {
      ctx.fillStyle = '#e5eee7';
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();
    }
    entries.forEach((e, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / entries.length,
        b = a + (2 * Math.PI) / entries.length,
        excluded = ui.data.withoutReplacement && ui.data.excluded.includes(e.id);
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, r, a, b);
      ctx.closePath();
      ctx.fillStyle = excluded ? '#dce0dd' : colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = entries.length > 60 ? 1 : 3;
      ctx.stroke();
      if (entries.length <= 48) {
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate((a + b) / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = excluded ? '#8c938c' : '#29483d';
        ctx.font =
          (entries.length > 24 ? 'bold 17px' : 'bold 23px') + ' "Microsoft JhengHei",sans-serif';
        const label =
          entries.length > 24
            ? String(i + 1)
            : e.label.length > 10
              ? e.label.slice(0, 9) + '…'
              : e.label;
        ctx.fillText(label, r - 24, 0);
        ctx.restore();
      }
    });
    canvas.style.transform = 'rotate(' + ui.rotation + 'deg)';
    $('wheelHint').textContent =
      entries.length > 24
        ? '名單較多，圓盤以色塊' +
          (entries.length <= 48 ? '及編號' : '') +
          '呈現；完整姓名見名單與抽中結果。'
        : '上方指針停下的位置，就是本次抽中的人。';
  }
  function ring() {
    const all = ui.data?.entries || [],
      pageCount = Math.ceil(all.length / 24) || 1;
    ui.page = Math.min(ui.page, pageCount - 1);
    const entries = all.slice(ui.page * 24, ui.page * 24 + 24),
      side = Math.max(3, Math.ceil(entries.length / 4) + 1),
      path = ringPath(side),
      box = $('ringCells');
    box.replaceChildren();
    box.style.gridTemplateColumns = 'repeat(' + side + ',minmax(0,1fr))';
    box.style.gridTemplateRows = 'repeat(' + side + ',minmax(0,1fr))';
    path.forEach(([x, y], i) => {
      const tile = make('div', 'ring-tile'),
        entryIndex = entries.findIndex(
          (_, n) => Math.floor((n * path.length) / entries.length) === i,
        ),
        entry = entries[entryIndex];
      tile.style.gridColumn = x + 1;
      tile.style.gridRow = y + 1;
      if (entry) {
        tile.textContent = entry.label;
        tile.title = entry.label;
        tile.dataset.entryId = entry.id;
        tile.classList.toggle(
          'excluded',
          ui.data.withoutReplacement && ui.data.excluded.includes(entry.id),
        );
        tile.classList.toggle('lit', entry.id === ui.highlight);
      } else {
        tile.classList.add('blank');
        tile.setAttribute('aria-hidden', 'true');
      }
      box.append(tile);
    });
    const center = make('div', 'ring-center');
    center.style.gridColumn = '2 / ' + side;
    center.style.gridRow = '2 / ' + side;
    center.append(
      make('span', '', '幸運一圈'),
      make('strong', '', ui.busy ? '準備揭曉' : '下一位，就是你？'),
    );
    box.append(center);
    $('ringPageLabel').textContent = '第 ' + (ui.page + 1) + ' / ' + pageCount + ' 頁';
    $('ringHint').textContent =
      all.length > 24
        ? '外圈每頁顯示 24 位，抽籤時自動換頁；會從全部可抽人員中抽出。'
        : '亮框沿著方塊外圈繞行，停下後揭曉人選。';
  }
  function result(value = ui.data?.lastResult) {
    $('lotteryWinner').textContent = value?.label || '下一位，會是誰？';
    $('lotteryResultMeta').textContent = value
      ? '第 ' +
        value.round +
        ' 輪 · 第 ' +
        value.number +
        ' 抽 · ' +
        (window.MYPAD_DEMO ? '預覽結果' : '已保存至老師電腦')
      : '先保存名單，再按下開始抽籤。';
  }
  function history() {
    const list = $('lotteryHistory');
    list.replaceChildren();
    if (!ui.data?.history.length) list.append(make('li', 'empty-history', '還沒有抽籤紀錄。'));
    (ui.data?.history || []).forEach((h) => {
      const row = make('li'),
        name = make('strong', '', h.label),
        meta = make(
          'small',
          '',
          '第 ' +
            h.round +
            ' 輪 / 第 ' +
            h.number +
            ' 抽 · ' +
            new Date(h.createdAt).toLocaleTimeString('zh-TW', {
              hour: '2-digit',
              minute: '2-digit',
            }),
        );
      row.append(name, meta);
      list.append(row);
    });
  }
  function render() {
    controls();
    joinedRoster();
    wheel();
    ring();
    result();
    history();
  }
  async function open() {
    if (context().role !== 'teacher' || context().board?.settings?.lottery === false) return;
    ui.epoch++;
    const epoch = ui.epoch;
    dialog.showModal();
    message('正在讀取抽籤名單…');
    ui.busy = true;
    ui.data = null;
    render();
    try {
      const saved = await api('getLotteryState', context().token);
      if (epoch !== ui.epoch) return;
      ui.data = saved;
      namesToForm();
      let local;
      try {
        local = JSON.parse(store.get(key()) || 'null');
      } catch {}
      ui.pending = local?.pending || null;
      ui.style = local?.style === 'ring' ? 'ring' : 'wheel';
      if (local?.draft) {
        $('lotteryNames').value = local.draft.names;
        $('lotteryExclude').checked = local.draft.withoutReplacement;
        ui.dirty = true;
      }
      // 只在沒有保存名單、沒有本機草稿／待確認操作時自動帶入，舊課程設定保持原樣。
      const autoLoaded = !local?.draft && !ui.pending && !saved.entries.length && joinedNamesToForm();
      ui.highlight = saved.lastResult?.entryId || null;
      ui.page = Math.max(0, Math.floor(saved.entries.findIndex((e) => e.id === ui.highlight) / 24));
      const index = saved.entries.findIndex((e) => e.id === ui.highlight);
      ui.rotation = index >= 0 ? wheelTarget(0, index, saved.entries.length) % 360 : 0;
      message(
        ui.pending
          ? '上次操作尚未確認，請按「重試未確認操作」取回結果；不會多抽一次。'
          : autoLoaded
            ? '已帶入 ' + saved.joinedNames.length + ' 位已加入學生；請按「儲存名單並開始新一輪」後開始抽籤。'
          : ui.dirty
            ? '已還原尚未保存的名單，保存後才會套用。'
            : '名單與紀錄僅供老師查看，可放大畫面投影給全班。',
      );
    } catch (e) {
      message(e.message || '載入失敗，請關閉後再試。', true);
      handle(e);
    } finally {
      if (epoch === ui.epoch) {
        ui.busy = false;
        render();
      }
    }
  }
  function animate(winner) {
    // 動畫只呈現已決定的結果。中途重新整理或使用者關閉視窗，不應因此再抽一次。
    const entries = ui.data.entries,
      index = entries.findIndex((e) => e.id === winner.entryId);
    if (index < 0) return Promise.resolve();
    const from = ui.rotation,
      to = wheelTarget(from, index, entries.length),
      duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3600,
      epoch = ui.epoch;
    return new Promise((resolve) => {
      const start = performance.now();
      let last = -1;
      const frame = (now) => {
        if (epoch !== ui.epoch) {
          resolve();
          return;
        }
        const progress = duration ? Math.min(1, (now - start) / duration) : 1,
          ease = 1 - Math.pow(1 - progress, 4);
        ui.rotation = from + (to - from) * ease;
        if (ui.style === 'wheel')
          $('lotteryCanvas').style.transform = 'rotate(' + ui.rotation + 'deg)';
        else {
          const step = Math.floor((entries.length * 3 + index) * ease),
            active = progress === 1 ? index : step % entries.length;
          if (active !== last) {
            last = active;
            ui.highlight = entries[active].id;
            ui.page = Math.floor(active / 24);
            ring();
          }
        }
        if (progress < 1) {
          ui.animation = { raf: requestAnimationFrame(frame), resolve };
        } else {
          ui.animation = null;
          ui.rotation = to % 360;
          ui.highlight = winner.entryId;
          resolve();
        }
      };
      ui.animation = { raf: requestAnimationFrame(frame), resolve };
    });
  }
  async function mutate(kind, input) {
    // 每次抽取沿用同一個操作識別碼直到取得結果，才能在回應遺失後取回原次抽籤。
    if (ui.busy) return;
    const epoch = ui.epoch,
      token = context().token;
    ui.pending = { kind, input };
    ui.busy = true;
    persist();
    controls();
    message(kind === 'drawLottery' ? '正在抽籤並保存結果…' : '正在保存設定…');
    $('lotteryStage').classList.add('waiting');
    if (kind === 'drawLottery') {
      $('lotteryWinner').textContent = '準備揭曉…';
      $('lotteryResultMeta').textContent = '請稍候，結果確認保存後顯示。';
    }
    try {
      const response = await api(kind, token, input);
      if (epoch !== ui.epoch) return;
      if (!response.saved) throw { message: '尚未確認保存，請重試同一次操作。' };
      ui.pending = null;
      ui.data = response.state;
      if (kind !== 'drawLottery') namesToForm();
      persist();
      $('lotteryStage').classList.remove('waiting');
      if (kind === 'drawLottery') {
        await animate(response.result);
        if (epoch !== ui.epoch) return;
        result(response.result);
        message(window.MYPAD_DEMO ? '預覽抽籤完成；資料只存在此頁面。' : '抽籤完成，結果已保存。');
      } else {
        ui.highlight = null;
        ui.rotation = 0;
        ui.page = 0;
        result();
        message('名單已就緒，開始新一輪；過去紀錄仍保留。');
      }
      history();
      joinedRoster();
    } catch (e) {
      if (epoch !== ui.epoch) return;
      const definite = [
        'FORBIDDEN',
        'INVALID_INPUT',
        'INVALID_ROSTER',
        'DUPLICATE_NAME',
        'LOTTERY_CONFLICT',
        'OPERATION_CONFLICT',
        'EMPTY_ROSTER',
        'DRAW_EMPTY',
        'DRAW_FAILED',
      ].includes(e.code);
      if (definite) {
        ui.pending = null;
        persist();
        if (e.code === 'LOTTERY_CONFLICT') {
          try {
            ui.data = await api('getLotteryState', token);
          } catch {}
        }
      }
      message(e.message || '連線中斷，請重試同一次操作以確認結果。', true);
      result();
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (epoch === ui.epoch) {
        ui.busy = false;
        $('lotteryStage').classList.remove('waiting');
        controls();
        wheel();
        ring();
        history();
      }
    }
  }
  function newInput() {
    return { operationId: id(), baseRevision: ui.data.revision };
  }
  $('lotteryButton').onclick = open;
  $('closeLottery').onclick = () => {
    if (ui.busy) return;
    persist();
    dialog.close();
  };
  dialog.addEventListener('cancel', (e) => {
    if (ui.busy) e.preventDefault();
    else persist();
  });
  $('lotteryNames').oninput = $('lotteryExclude').onchange = () => {
    ui.dirty = true;
    persist();
    controls();
  };
  $('generateSeats').onclick = () => {
    const count = Number($('seatCount').value);
    if (!Number.isInteger(count) || count < 1 || count > 250) {
      message('座號人數須為 1～250。', true);
      return;
    }
    $('lotteryNames').value = Array.from({ length: count }, (_, i) => i + 1 + ' 號').join('\n');
    ui.dirty = true;
    persist();
    controls();
    message('已產生座號，請保存名單後開始抽籤。');
  };
  $('loadLotteryNames').onclick = () => {
    namesToForm();
    persist();
    controls();
    message('已載入保存的名單。');
  };
  $('loadJoinedLotteryNames').onclick = async () => {
    if (ui.busy || ui.pending) return;
    const epoch = ui.epoch;
    ui.busy = true;
    controls();
    message('正在讀取已加入課程的學生…');
    try {
      const saved = await api('getLotteryState', context().token);
      if (epoch !== ui.epoch) return;
      ui.data = saved;
      message(joinedNamesToForm()
        ? '已帶入 ' + saved.joinedNames.length + ' 位學生；保存後開始新一輪，過去抽籤紀錄仍保留。'
        : '目前沒有已加入的學生。請先讓學生用班級代碼加入；原名單保持不變。');
    } catch (e) {
      if (epoch !== ui.epoch) return;
      message(e.message || '無法讀取學生名單，原名單保持不變。', true);
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (epoch === ui.epoch) {
        ui.busy = false;
        render();
      }
    }
  };
  $('saveLottery').onclick = () => {
    try {
      const names = normalizeLotteryNames(rosterLines($('lotteryNames').value));
      mutate('saveLotterySettings', {
        ...newInput(),
        names,
        withoutReplacement: $('lotteryExclude').checked,
      });
    } catch (e) {
      message(e.message, true);
    }
  };
  $('lotteryStart').onclick = () => mutate('drawLottery', { ...newInput(), style: ui.style });
  $('retryLottery').onclick = () => {
    if (ui.pending) mutate(ui.pending.kind, ui.pending.input);
  };
  $('lotteryReset').onclick = () => {
    $('lotteryResetConfirm').hidden = false;
  };
  $('cancelLotteryReset').onclick = () => {
    $('lotteryResetConfirm').hidden = true;
  };
  $('confirmLotteryReset').onclick = () => {
    $('lotteryResetConfirm').hidden = true;
    mutate('resetLotteryRound', newInput());
  };
  for (const style of ['wheel', 'ring'])
    $(style === 'wheel' ? 'lotteryWheelTab' : 'lotteryRingTab').onclick = () => {
      ui.style = style;
      persist();
      render();
    };
  $('ringPrevious').onclick = () => {
    ui.page--;
    ring();
    controls();
  };
  $('ringNext').onclick = () => {
    ui.page++;
    ring();
    controls();
  };
  $('lotteryExpand').onclick = () => {
    dialog.classList.toggle('projecting');
    $('lotteryExpand').textContent = dialog.classList.contains('projecting')
      ? '回到名單設定'
      : '放大展示';
  };
  return {
    hasUnsaved() {
      if (ui.pending) return true;
      if (!ui.dirty || !ui.data) return false;
      // 未建立名單時會預填已加入的學生。檢視預填名單並非修改。
      const names = $('lotteryNames').value;
      const saved = ui.data.entries.map(e => e.label).join('\n');
      const suggested = !ui.data.entries.length && (ui.data.joinedNames || []).join('\n');
      return $('lotteryExclude').checked !== ui.data.withoutReplacement ||
        (names !== saved && names !== suggested);
    },
    sync() {
      if (dialog.open) controls();
    },
    reset() {
      ui.epoch++;
      if (ui.animation) {
        cancelAnimationFrame(ui.animation.raf);
        ui.animation.resolve();
        ui.animation = null;
      }
      ui.busy = false;
      ui.pending = null;
      ui.data = null;
      ui.dirty = false;
      ui.highlight = null;
      ui.page = 0;
      ui.rotation = 0;
      $('lotteryNames').value = '';
      $('lotteryResetConfirm').hidden = true;
      message('');
      render();
      dialog.close();
    },
  };
}
