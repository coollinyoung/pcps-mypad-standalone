/**
 * 【繁體中文註解版】表情抽屜與鍵盤互動
 * 滑鼠停留、觸控長按或鍵盤開啟抽屜，再選取四種表情；Esc 與點外部可收起。
 * 尊重減少動畫偏好；畫面總數由已保存的伺服器狀態更新。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { REACTIONS, reactionLabel } from './reactions.js';
import { reactionIcon } from './reaction-icons.js';

// A picker uses the browser top layer so that horizontal columns, scrollable
// comments and the enlarged-post dialog do not clip its drawer animation.
/**
 * setupReactionPicker — 滑鼠停留、觸控長按或鍵盤開啟抽屜，再選取四種表情；Esc 與點外部可收起。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupReactionPicker() {
  const controls = new Map(),
    viewport = document.defaultView;
  let active = null,
    remember = null;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const close = (focus = false) => {
    const old = active;
    active = null;
    old?.hide(focus);
  };
  function create({ key, view, disabled, label, comment = false, choose }) {
    const selected = view.reaction ?? (view.liked ? 'like' : null),
      counts = view.reactionCounts || { like: view.likeCount || 0 };
    const wrap = el('div', 'reaction-control'),
      button = el(
        'button',
        'like-button reaction-button' +
          (selected ? ' liked' : '') +
          (comment ? ' comment-like' : ''),
      );
    button.type = 'button';
    button.disabled = disabled;
    button.dataset.responseFocus = comment
      ? 'comment-like:' + key.split(':').slice(1).join(':')
      : 'like';
    button.setAttribute(
      'aria-label',
      (selected ? '取消' + reactionLabel(selected) : '讚') +
        '：' +
        label +
        '。停留、長按或按向下鍵選擇表情',
    );
    button.setAttribute('aria-pressed', String(!!selected));
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-haspopup', 'menu');
    button.title = disabled
      ? '表情互動目前無法使用'
      : '點一下' +
        (selected ? '取消' + reactionLabel(selected) : '送出讚') +
        '；停留或長按選擇表情';
    button.append(
      reactionIcon(selected || 'like'),
      el('span', 'reaction-total', String(view.likeCount || 0)),
      el('span', 'reaction-chevron', '⌃'),
    );
    wrap.append(button);
    const total = el('span', 'reaction-breakdown');
    total.setAttribute(
      'aria-label',
      REACTIONS.map((r) => r.label + ' ' + (counts[r.key] || 0)).join('，'),
    );
    for (const r of REACTIONS.filter((r) => counts[r.key] > 0)) {
      const item = el('span', 'reaction-tally');
      item.title = r.label + ' ' + counts[r.key];
      item.append(reactionIcon(r.key), el('span', '', String(counts[r.key])));
      total.append(item);
    }
    if (total.childNodes.length) wrap.append(total);
    let tray = null,
      hoverTimer = null,
      leaveTimer = null,
      pressTimer = null,
      pressed = null,
      suppressClick = false;
    function clearTimers() {
      clearTimeout(hoverTimer);
      clearTimeout(leaveTimer);
      clearTimeout(pressTimer);
    }
    function hide(focus) {
      clearTimers();
      pressed = null;
      button.setAttribute('aria-expanded', 'false');
      if (tray) {
        if (tray.hidePopover)
          try {
            tray.hidePopover();
          } catch {}
        tray.remove();
        tray = null;
      }
      if (focus && button.isConnected && !button.disabled) button.focus({ preventScroll: true });
    }
    const control = {
      key,
      button,
      hide,
      open,
      dispose: () => {
        clearTimers();
        hide(false);
      },
    };
    controls.set(key, control);
    function open(keyboard = false) {
      clearTimers();
      if (button.disabled || !button.isConnected) return;
      if (active !== control) close();
      active = control;
      if (!tray) {
        tray = el('div', 'reaction-picker');
        tray.setAttribute('role', 'menu');
        tray.setAttribute('aria-label', '選擇表情');
        tray.setAttribute('popover', 'manual');
        const row = el('div', 'reaction-options');
        for (const r of REACTIONS) {
          const option = el('button', 'reaction-option');
          option.type = 'button';
          option.dataset.reaction = r.key;
          option.setAttribute('role', 'menuitemradio');
          option.setAttribute('aria-checked', String(selected === r.key));
          option.setAttribute(
            'aria-label',
            r.label +
              (counts[r.key] ? '，' + counts[r.key] + ' 人' : '') +
              (selected === r.key ? '，已選取，再按取消' : ''),
          );
          option.append(reactionIcon(r.key), el('span', 'reaction-label', r.label));
          option.onclick = (e) => {
            e.stopPropagation();
            close();
            choose(selected === r.key ? null : r.key);
          };
          row.append(option);
        }
        tray.append(row, el('div', 'reaction-instruction', '選一種心情 · 再按一次取消'));
        wrap.append(tray);
        if (tray.showPopover) tray.showPopover();
        const rect = button.getBoundingClientRect(),
          width = Math.min(284, viewport.innerWidth - 16),
          height = tray.getBoundingClientRect().height || 124;
        tray.style.width = width + 'px';
        tray.style.left = Math.max(8, Math.min(rect.left, viewport.innerWidth - width - 8)) + 'px';
        const above = rect.top > height + 12;
        tray.style.top =
          Math.max(
            8,
            Math.min(
              above ? rect.top - height - 8 : rect.bottom + 8,
              viewport.innerHeight - height - 8,
            ),
          ) + 'px';
        tray.dataset.side = above ? 'above' : 'below';
        tray.onpointerenter = () => clearTimeout(leaveTimer);
        tray.onpointerleave = () => scheduleClose();
        tray.onfocusout = () =>
          queueMicrotask(() => {
            if (
              active === control &&
              !tray?.contains(document.activeElement) &&
              document.activeElement !== button
            )
              close();
          });
        tray.onkeydown = (e) => {
          const options = [...tray.querySelectorAll('button')],
            index = options.indexOf(document.activeElement);
          if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? options.length - 1
                  : (index +
                      (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) +
                      options.length) %
                    options.length;
            options[next].focus();
          }
        };
      }
      button.setAttribute('aria-expanded', 'true');
      if (keyboard) tray.querySelector('[aria-checked="true"],button')?.focus();
    }
    function scheduleClose() {
      clearTimeout(hoverTimer);
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        if (active === control && !tray?.contains(document.activeElement)) close();
      }, 240);
    }
    button.onpointerenter = (e) => {
      clearTimeout(leaveTimer);
      if (e.pointerType !== 'touch') hoverTimer = setTimeout(() => open(), 450);
    };
    // Touch emits pointerleave when the finger lifts. Keep the drawer open so
    // the user has time to lift, read, and tap an option with a second touch.
    button.onpointerleave = (e) => {
      clearTimeout(pressTimer);
      pressed = null;
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') scheduleClose();
    };
    button.onpointerdown = (e) => {
      if (button.disabled || e.button > 0) return;
      suppressClick = false;
      clearTimeout(hoverTimer);
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        pressed = { x: e.clientX, y: e.clientY };
        pressTimer = setTimeout(() => {
          suppressClick = true;
          open();
        }, 500);
      }
    };
    button.onpointermove = (e) => {
      if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 12) {
        clearTimeout(pressTimer);
        pressed = null;
      }
    };
    button.onpointerup = () => {
      clearTimeout(pressTimer);
      pressed = null;
    };
    button.onpointercancel = () => {
      clearTimers();
      pressed = null;
      suppressClick = false;
    };
    button.oncontextmenu = (e) => {
      if (active === control) e.preventDefault();
    };
    button.onclick = (e) => {
      e.stopPropagation();
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        return;
      }
      close();
      choose(selected ? null : 'like');
    };
    button.onkeydown = (e) => {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        open(true);
      }
    };
    return wrap;
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (
        active &&
        !e.target.closest('.reaction-picker') &&
        e.target !== active.button &&
        !active.button.contains(e.target)
      )
        close();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (active && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close(true);
      }
    },
    true,
  );
  // Scrolling closes the floating drawer rather than leaving it detached from
  // its post. A regular board refresh instead reopens it on the updated control.
  document.addEventListener('scroll', () => close(), true);
  viewport.addEventListener('resize', () => close());
  return {
    create,
    capture() {
      remember = active
        ? { key: active.key, keyboard: !!document.activeElement?.closest('.reaction-picker') }
        : null;
      close();
      for (const c of controls.values()) c.dispose();
      controls.clear();
    },
    restore() {
      // 看板重畫後卡片節點已改變。恢復選單前需確認原目標仍在目前可見的貼文或留言中。
      if (remember) {
        controls.get(remember.key)?.open(remember.keyboard);
        remember = null;
      }
    },
    reset() {
      remember = null;
      close();
      for (const c of controls.values()) c.dispose();
      controls.clear();
    },
  };
}
