import { guide } from './learning-rules.js';
/**
 * 【繁體中文註解版】貼文留言、回覆及按讚介面
 * 以貼文回應資料建立留言串，處理自己的留言編輯／刪除／還原，以及貼文與留言的切換按讚。
 * 同一功能在看板卡片與放大閱讀中可能同時出現，保存後須同步兩處；晚到的回應不能覆蓋已切換的身分。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { clientWindow, windowLabel, activityNow } from './activity-time.js';
import { createContentTimestamps } from './content-time.js';
import { setupReactionPicker } from './reactions-client.js';
import { reactionLabel } from './reactions.js';
import { addDeleteIcon } from './delete-client.js';
/**
 * setupResponses — 以貼文回應資料建立留言串，處理自己的留言編輯／刪除／還原，以及貼文與留言的切換按讚。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupResponses({ api, askDelete, commentPreview, id, context, apply, refresh, render, tell, handle, store }) {
  const reactions = setupReactionPicker();
  const originalEdits = new WeakMap();
  const changedEdit = edit => !!edit && edit.body !== originalEdits.get(edit);
  const drafts = new Map(),
    opened = new Set(),
    archived = new Set(),
    pending = new Set(),
    requests = new Map(),
    messages = new Map();
  let focus = null,
    generation = 0;
  const scrolls = new Map();
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls || '';
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const key = (p) => 'mypad:comment:' + context().identity?.sub + ':' + p;
  function draft(post) {
    if (!drafts.has(post)) {
      let d;
      try {
        if (!context().board?.studentView) d = JSON.parse(store.get(key(post)) || 'null');
      } catch {}
      drafts.set(post, d && typeof d.text === 'string' ? d : { text: '', request: null });
    }
    return drafts.get(post);
  }
  function save(post) {
    if (context().board?.studentView) return;
    store.set(key(post), JSON.stringify(draft(post)));
  }
  function redraw() {
    render(true);
  }
  async function mutate(kind, post, input) {
    // 發表、編輯和刪除共用非同步處理。只清除已確認成功的草稿，等待期間新輸入的文字要保留。
    if (pending.has(post)) return;
    const { token } = context(),
      epoch = generation;
    pending.add(post);
    messages.set(post, '保存中…');
    redraw();
    try {
      const r = await api(kind, token, input);
      if (epoch !== generation || token !== context().token) return;
      if (!r.saved) throw { message: '尚未確認保存，請重試。' };
      if (kind === 'addComment') {
        if (input.parentId) delete draft(post).reply;
        else {
          draft(post).text = '';
          draft(post).request = null;
        }
        save(post);
      }
      if (kind === 'updateComment') {
        delete draft(post).edit;
        save(post);
      }
      requests.delete(post);
      messages.delete(post);
      pending.delete(post);
      apply(r.board);
      tell(
        kind === 'addComment'
          ? input.parentId
            ? '回覆已保存。'
            : '留言已保存。'
          : kind === 'updateComment'
            ? '留言已更新。'
            : kind === 'deleteComment'
              ? '留言已刪除，可在「已刪留言」還原。'
              : kind === 'restoreComment'
                ? '留言已還原。'
                : input.liked
                  ? '已送出「' + reactionLabel(input.reaction) + '」。'
                  : '已取消表情。',
      );
    } catch (error) {
      if (epoch !== generation || token !== context().token) return;
      const definite = [
        'ACTIVITY_TIME_CLOSED',
        'FEATURE_DISABLED',
        'INVALID_INPUT',
        'FORBIDDEN',
        'JOIN_REQUIRED',
        'RESPONSE_UNAVAILABLE',
        'COMMENT_NOT_FOUND',
        'COMMENT_DELETED',
        'COMMENT_CONFLICT',
        'LIKE_CONFLICT',
        'COMMENT_LIMIT',
        'PROTOTYPE_LIMIT',
        'OPERATION_CONFLICT',
      ].includes(error.code);
      if (definite) {
        requests.delete(post);
        if (kind === 'addComment') {
          if (input.parentId && draft(post).reply) draft(post).reply.request = null;
          else draft(post).request = null;
          save(post);
        }
        if (kind === 'updateComment' && draft(post).edit) {
          draft(post).edit.request = null;
          save(post);
        }
      }
      messages.set(
        post,
        (error.message || '連線中斷。') + (definite ? '' : ' 尚未確認保存，請按「重試保存」。'),
      );
      if (error.code === 'LOGIN_REQUIRED') {
        handle(error);
        return;
      }
      if (definite) refresh();
    } finally {
      if (epoch === generation) {
        pending.delete(post);
        redraw();
      }
    }
  }
  function start(kind, p, input) {
    requests.set(p.id, { kind, input });
    mutate(kind, p.id, input);
  }
  function decorate(card, p) {
    card.dataset.responsePost = p.id;
    const r = p.responses || {
      likeCount: 0,
      liked: false,
      likeRevision: 0,
      comments: [],
      deletedComments: [],
    };
    const box = el('section', 'post-responses'),
      bar = el('div', 'response-bar');
    box.setAttribute('aria-label', '留言與表情：' + p.title);
    const commentsTime = clientWindow(context().board, 'comments', p.sectionId),
      likesTime = clientWindow(context().board, 'likes', p.sectionId),
      commentsEnabled = context().board?.settings?.comments !== false && commentsTime.open,
      likesEnabled = context().board?.settings?.likes !== false && likesTime.open;
    if (commentsTime.configured)
      box.append(
        el('small', 'activity-time-hint', '留言：' + windowLabel(commentsTime, activityNow())),
      );
    if (likesTime.configured)
      box.append(
        el('small', 'activity-time-hint', '表情：' + windowLabel(likesTime, activityNow())),
      );
    const available = p.status === 'published',
      busy = pending.has(p.id) || !!context().board?.studentView,
      d = draft(p.id);
    if (d.request && !requests.has(p.id))
      requests.set(p.id, { kind: 'addComment', input: d.request });
    if (d.edit?.request && !requests.has(p.id))
      requests.set(p.id, { kind: 'updateComment', input: d.edit.request });
    if (d.reply?.request && !requests.has(p.id))
      requests.set(p.id, { kind: 'addComment', input: d.reply.request });
    const uncertain = requests.has(p.id);
    const like = reactions.create({
      key: p.id,
      view: r,
      label: p.title,
      disabled: !available || busy || uncertain || !likesEnabled,
      choose: (reaction) =>
        start('setPostLike', p, {
          operationId: id(),
          postId: p.id,
          liked: !!reaction,
          reaction,
          baseRevision: r.likeRevision,
        }),
    });
    const visibleComments = r.comments.filter((c) => !c.deleted),
      replyCount = visibleComments.filter((c) => c.parentId).length;
    bar.append(
      like,
      el(
        'span',
        'response-count',
        replyCount
          ? visibleComments.length - replyCount + ' 則留言 · ' + replyCount + ' 則回覆'
          : visibleComments.length + ' 則留言',
      ),
    );
    box.append(bar);
    if (!commentsEnabled || !likesEnabled)
      box.append(
        el(
          'small',
          'response-hint',
          (!commentsEnabled ? '留言與回覆已暫停。 ' : '') +
            (!likesEnabled ? '按讚已暫停。 ' : '') +
            '原有紀錄仍保留。',
        ),
      );
    if (!available) {
      box.append(el('small', 'response-hint', '發布後即可留言與按讚。'));
      card.append(box);
      return;
    }
    const details = el('details', 'comments-panel'),
      summary = el(
        'summary',
        '',
        r.comments.length ? '查看留言／回應' : commentsEnabled ? '寫下第一則留言' : '留言已暫停',
      );
    details.open = opened.has(p.id) || !!d.edit || !!d.reply;
    summary.dataset.responseFocus = 'comments';
    details.ontoggle = () => {
      if (!details.isConnected) return;
      if (details.open) opened.add(p.id);
      else opened.delete(p.id);
    };
    details.append(summary);
    const list = el('div', 'comment-list');
    list.dataset.commentScroll = p.id;
    const commentById = new Map([...r.deletedComments, ...r.comments].map((c) => [c.id, c]));
    function replyForm(parent) {
      const reply = d.reply,
        active = parent && !parent.deleted && !parent.deletedAt,
        form = el('form', 'comment-form comment-reply-form'),
        label = el('label', '', '回覆這則留言'),
        input = el('textarea'),
        actions = el('div', 'comment-edit-actions'),
        cancel = el('button', 'comment-cancel', '取消回覆'),
        submit = el('button', 'comment-submit', busy ? '保存中…' : '送出回覆');
      input.id = 'reply-comment-' + p.id;
      label.htmlFor = input.id;
      input.rows = 3;
      input.maxLength = 1000;
      input.value = reply.body;
      input.placeholder = '針對這則留言，寫下你的想法…';
      input.dataset.responseFocus = 'reply-draft:' + reply.parentId;
      input.readOnly = busy || !!reply.request || !commentsEnabled;
      const blocked = busy || uncertain || !active || !commentsEnabled;
      submit.type = 'submit';
      submit.disabled = blocked || !input.value.trim();
      submit.dataset.responseFocus = 'reply-send:' + reply.parentId;
      input.oninput = () => {
        reply.body = input.value;
        save(p.id);
        submit.disabled = blocked || !input.value.trim();
      };
      cancel.type = 'button';
      cancel.disabled = busy || uncertain;
      cancel.onclick = () => {
        if (reply.body.trim() && !confirm('回覆尚未送出，確定取消回覆？')) return;
        delete d.reply;
        save(p.id);
        messages.delete(p.id);
        redraw();
      };
      form.append(
        label,
        el(
          'small',
          'response-hint',
          active
            ? '回覆 ' + parent.authorName + '：' + parent.body.slice(0, 80)
            : '原留言已刪除或無法使用；草稿保留，請先還原原留言。',
        ),
        input,
        el('small', 'response-hint', '最多 1,000 字 · 回覆將顯示在原留言下方'),
      );
      form.onsubmit = (e) => {
        e.preventDefault();
        if (submit.disabled) return;
        if (!guide(context(), reply.body)) return;
        reply.request = {
          operationId: id(),
          postId: p.id,
          parentId: reply.parentId,
          body: reply.body,
        };
        save(p.id);
        start('addComment', p, reply.request);
      };
      actions.append(cancel, submit);
      form.append(actions);
      return form;
    }
    function item(c, deleted = false) {
      // 原留言被刪除後仍以原 ID 留下佔位，讓既有回覆可保留上下文。一般討論串不能在這裡重新顯示已刪除的內容。
      if (c.deleted && !deleted) {
        const placeholder = el('div', 'comment-item comment-placeholder', '原留言已刪除');
        placeholder.dataset.commentId = c.id;
        if (d.reply?.parentId === c.id) placeholder.append(replyForm(c));
        return placeholder;
      }
      const row = el('div', 'comment-item'),
        meta = el('div', 'comment-meta');
      row.dataset.commentId = c.id;
      const actions = el('div', 'comment-actions');
      if (c.parentId) {
        const parent = commentById.get(c.parentId);
        row.append(
          el(
            'small',
            'comment-reply-target',
            '↳ 回覆 ' +
              (parent && !parent.deleted && !parent.deletedAt ? parent.authorName : '已刪除留言'),
          ),
        );
      }
      meta.append(el('strong', '', c.authorName + (c.isMine ? ' · 我' : '')));
      const body = el('p', 'comment-body', c.body);
      row.append(meta, body);
      if (!deleted && commentPreview) row.append(...commentPreview(p, c, body));
      if (!deleted)
        actions.append(
          reactions.create({
            key: p.id + ':' + c.id,
            comment: true,
            view: c,
            label: c.authorName + '：' + c.body.slice(0, 30),
            disabled: busy || uncertain || !likesEnabled,
            choose: (reaction) =>
              start('setCommentLike', p, {
                operationId: id(),
                postId: p.id,
                commentId: c.id,
                liked: !!reaction,
                reaction,
                baseRevision: c.likeRevision || 0,
              }),
          }),
        );
      if (!deleted) {
        const reply = el('button', 'comment-action', '回覆');
        reply.type = 'button';
        reply.disabled = busy || uncertain || !!d.edit || !!d.reply || !commentsEnabled;
        reply.dataset.responseFocus = 'reply:' + c.id;
        reply.setAttribute('aria-label', '回覆留言：' + c.authorName + '：' + c.body.slice(0, 30));
        reply.onclick = () => {
          d.reply = { parentId: c.id, body: '', request: null };
          save(p.id);
          opened.add(p.id);
          redraw();
          document.getElementById('reply-comment-' + p.id)?.focus();
        };
        actions.append(reply);
      }
      if (c.isMine && !deleted) {
        const edit = el('button', 'comment-action comment-edit-action', '編輯留言');
        edit.type = 'button';
        edit.disabled = busy || uncertain || !!d.edit || !!d.reply || !commentsEnabled;
        edit.dataset.responseFocus = 'edit:' + c.id;
        edit.setAttribute('aria-label', '編輯自己的留言：' + c.body.slice(0, 30));
        edit.onclick = () => {
          d.edit = { commentId: c.id, body: c.body, baseRevision: c.revision, request: null };
          save(p.id);
          opened.add(p.id);
          redraw();
          document.getElementById('edit-comment-' + p.id)?.focus();
        };
        actions.append(edit);
      }
      if (c.canManage) {
        const kind = c.parentId ? '回覆' : '留言';
        const action = el('button', 'comment-action', (deleted ? '還原' : '刪除') + kind);
        if (!deleted) {
          action.classList.add('comment-delete');
          addDeleteIcon(action);
        }
        action.type = 'button';
        action.disabled = busy || uncertain;
        action.dataset.responseFocus = (deleted ? 'restore:' : 'delete:') + c.id;
        action.setAttribute(
          'aria-label',
          (deleted ? '還原' : '刪除') + kind + '：' + c.authorName + ' · ' + c.body.slice(0, 30),
        );
        action.onclick = () => {
          if (!deleted) {
            askDelete(p, c, (input) => start('deleteComment', p, input));
            return;
          }
          start('restoreComment', p, {
            operationId: id(),
            postId: p.id,
            commentId: c.id,
            baseRevision: c.revision,
          });
        };
        if (deleted) actions.append(action);
        else meta.append(action);
      }
      meta.append(createContentTimestamps(c, 'comment'));
      row.append(actions);
      if (!deleted && d.reply?.parentId === c.id) row.append(replyForm(c));
      return row;
    }
    const children = new Map(),
      liveIds = new Set(r.comments.map((c) => c.id)),
      rendered = new Set();
    for (const c of r.comments) {
      const parent = c.parentId && liveIds.has(c.parentId) ? c.parentId : null;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(c);
    }
    function thread(c, depth) {
      if (rendered.has(c.id)) return null;
      rendered.add(c.id);
      const group = el('div', 'comment-thread');
      group.dataset.threadId = c.id;
      group.append(item(c));
      if (children.has(c.id)) {
        const replies = el('div', 'comment-replies' + (depth >= 2 ? ' comment-replies-deep' : ''));
        replies.setAttribute('aria-label', '此留言的回覆');
        for (const child of children.get(c.id)) {
          const node = thread(child, depth + 1);
          if (node) replies.append(node);
        }
        group.append(replies);
      }
      return group;
    }
    for (const c of children.get(null) || []) {
      const node = thread(c, 0);
      if (node) list.append(node);
    }
    details.append(list);
    if (d.reply && !liveIds.has(d.reply.parentId)) details.append(replyForm(null));
    if (d.edit) {
      const edit = d.edit,
        current = r.comments.find((c) => c.id === edit.commentId && !c.deleted),
        stale = current && current.revision !== edit.baseRevision;
      if (current && !originalEdits.has(edit)) originalEdits.set(edit, current.body);
      const editor = el('form', 'comment-form comment-editor'),
        editLabel = el('label', '', '編輯我的留言'),
        field = el('textarea'),
        actions = el('div', 'comment-edit-actions'),
        cancel = el('button', 'comment-cancel', '取消編輯'),
        commit = el('button', 'comment-submit', busy ? '保存中…' : '儲存修改');
      field.id = 'edit-comment-' + p.id;
      editLabel.htmlFor = field.id;
      field.rows = 3;
      field.maxLength = 1000;
      field.value = edit.body;
      field.dataset.responseFocus = 'edit-draft:' + edit.commentId;
      field.readOnly = busy || !!edit.request || !commentsEnabled;
      commit.type = 'submit';
      commit.dataset.responseFocus = 'edit-save:' + edit.commentId;
      const blocked = busy || uncertain || !current || stale || !commentsEnabled;
      commit.disabled = blocked || !field.value.trim();
      field.oninput = () => {
        edit.body = field.value;
        save(p.id);
        commit.disabled = blocked || !field.value.trim();
      };
      cancel.type = 'button';
      cancel.disabled = busy || uncertain;
      cancel.dataset.responseFocus = 'edit-cancel:' + edit.commentId;
      cancel.onclick = () => {
        if (changedEdit(edit) && !confirm('留言修改尚未儲存，確定取消編輯？')) return;
        delete d.edit;
        save(p.id);
        messages.delete(p.id);
        redraw();
      };
      editor.append(
        editLabel,
        field,
        el('small', 'response-hint', '最多 1,000 字 · 儲存後會標示「已編輯」'),
      );
      if (!current)
        editor.append(
          el('p', 'comment-conflict', '原留言已刪除或無法使用；修改草稿仍保留，請先還原留言。'),
        );
      else if (stale) {
        const warning = el('div', 'comment-conflict'),
          rebase = el('button', 'comment-rebase', '保留草稿，以最新版本繼續');
        warning.append(
          el('p', '', '留言已在其他視窗變更。請先確認目前已保存的內容：'),
          el('p', 'comment-body', current.body),
        );
        rebase.type = 'button';
        rebase.disabled = busy || uncertain;
        rebase.onclick = () => {
          originalEdits.set(edit, current.body);
          edit.baseRevision = current.revision;
          save(p.id);
          messages.delete(p.id);
          redraw();
        };
        warning.append(rebase);
        editor.append(warning);
      }
      editor.onsubmit = (e) => {
        e.preventDefault();
        if (commit.disabled) return;
        if (!guide(context(), edit.body, true)) return;
        edit.request = {
          operationId: id(),
          postId: p.id,
          commentId: edit.commentId,
          baseRevision: edit.baseRevision,
          body: edit.body,
        };
        save(p.id);
        start('updateComment', p, edit.request);
      };
      actions.append(cancel, commit);
      editor.append(actions);
      details.append(editor);
    }
    const form = el('form', 'comment-form'),
      label = el('label', '', '回應這則貼文'),
      input = el('textarea'),
      submit = el('button', 'comment-submit', busy ? '保存中…' : '送出留言');
    input.id = 'comment-' + p.id;
    label.htmlFor = input.id;
    input.rows = 2;
    input.maxLength = 1000;
    input.placeholder = '寫下你的想法…';
    input.value = d.text;
    input.dataset.responseFocus = 'draft';
    input.readOnly = busy || !!d.request || !commentsEnabled;
    submit.type = 'submit';
    submit.dataset.responseFocus = 'send';
    submit.disabled = busy || uncertain || !input.value.trim() || !commentsEnabled;
    input.oninput = () => {
      d.text = input.value;
      save(p.id);
      submit.disabled = !input.value.trim() || busy || uncertain || !commentsEnabled;
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      if (!guide(context(), input.value)) return;
      d.request = { operationId: id(), postId: p.id, body: input.value };
      save(p.id);
      opened.add(p.id);
      start('addComment', p, d.request);
    };
    form.append(
      label,
      input,
      el('small', 'response-hint', '最多 1,000 字 · 留言直接顯示，老師可管理'),
      submit,
    );
    form.hidden = !!d.edit || !!d.reply;
    details.append(form);
    if (r.deletedComments.length) {
      const trash = el('details', 'comment-trash'),
        title = el('summary', '', '已刪留言（' + r.deletedComments.length + '）');
      trash.open = archived.has(p.id);
      trash.ontoggle = () => {
        if (!trash.isConnected) return;
        if (trash.open) archived.add(p.id);
        else archived.delete(p.id);
      };
      trash.append(title);
      r.deletedComments.forEach((c) => trash.append(item(c, true)));
      details.append(trash);
    }
    box.append(details);
    if (messages.has(p.id)) {
      const status = el('p', 'response-status', messages.get(p.id));
      status.setAttribute('role', 'status');
      box.append(status);
    }
    if (uncertain && !busy) {
      const retry = el('button', 'response-retry', '重試保存');
      retry.onclick = () => {
        const req = requests.get(p.id);
        if (req) mutate(req.kind, p.id, req.input);
      };
      box.append(retry);
    }
    if (context().board?.studentView)
      box.append(el('small', 'response-hint', '學生檢視為唯讀；返回老師模式後可參與互動。'));
    card.append(box);
  }
  return {
    hasUnsaved() {
      for (const d of drafts.values()) {
        if (d.text.trim() || d.reply?.body?.trim() || changedEdit(d.edit)) return true;
      }
      return false;
    },
    decorate,
    capture() {
      // 定期刷新會換掉留言用的 DOM。重畫前擷取狀態，之後由 restore 找回對應的輸入位置。
      document
        .querySelectorAll('[data-comment-scroll]')
        .forEach((e) => scrolls.set(e.dataset.commentScroll, e.scrollTop));
      const active = document.activeElement,
        post = active?.closest('[data-response-post]');
      focus =
        post && active.dataset.responseFocus
          ? {
              post: post.dataset.responsePost,
              key: active.dataset.responseFocus,
              start: active.selectionStart,
              end: active.selectionEnd,
            }
          : null;
      reactions.capture();
    },
    restore() {
      // 重畫後用貼文 ID 與控制項識別值找回焦點。若留言已被移除，請勿用原本的陣列索引改去聚焦別人的留言。
      document.querySelectorAll('[data-comment-scroll]').forEach((e) => {
        e.scrollTop = scrolls.get(e.dataset.commentScroll) || 0;
      });
      if (focus) {
        const card = [...document.querySelectorAll('[data-response-post]')].find(
            (c) => c.dataset.responsePost === focus.post,
          ),
          target =
            card &&
            [...card.querySelectorAll('[data-response-focus]')].find(
              (e) => e.dataset.responseFocus === focus.key,
            );
        if (target && !target.disabled) {
          target.focus({ preventScroll: true });
          if (target.tagName === 'TEXTAREA') target.setSelectionRange(focus.start, focus.end);
        }
        focus = null;
      }
      reactions.restore();
    },
    reset() {
      generation++;
      reactions.reset();
      scrolls.clear();
      drafts.clear();
      opened.clear();
      archived.clear();
      pending.clear();
      requests.clear();
      messages.clear();
      focus = null;
    },
  };
}
