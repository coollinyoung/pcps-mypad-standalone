/** 貼文與留言共用刪除確認。畫面只傳識別碼與閱讀時的版號，伺服器另行核對權限。 */
export function addDeleteIcon(button) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7');
  svg.append(path);
  button.prepend(svg);
}

export function setupDeletion({ $, context, id, removePost }) {
  const dialog = $('deleteDialog'), confirm = $('confirmDelete'), cancel = $('cancelDelete');
  cancel.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (!dialog.open) confirm.onclick = null;
  });
  dialog.addEventListener('cancel', (event) => {
    if (cancel.disabled) event.preventDefault();
  });

  function askDelete(post, comment, removeComment) {
    // 同一個確認畫面也處理教師代刪。摘要須指向實際要刪除的項目，尤其要區分留言與其回覆。
    const { token, board } = context();
    if (dialog.open || board?.studentView) return;
    const kind = comment ? (comment.parentId ? '回覆' : '留言') : '貼文';
    const author = (comment || post).authorName;
    $('deleteTitle').textContent = comment
      ? '刪除「' + author + '」的' + kind + '？'
      : '刪除' + (post.isMine ? '' : '「' + author + '」的貼文') + '「' + post.title + '」？';
    $('deleteDescription').textContent = comment
      ? '「' + comment.body.slice(0, 80) + (comment.body.length > 80 ? '…' : '') +
        '」將移到「已刪留言」。其他留言與回覆會保留。'
      : '貼文將移到' + (post.isMine ? '「我的回收區」' : '原作者的回收區') +
        '，只有原作者可以還原。附件與討論會保留。';
    $('deleteError').textContent = '';
    confirm.textContent = '刪除' + kind;
    confirm.disabled = cancel.disabled = false;
    const input = {
      postId: post.id,
      ...(comment ? { commentId: comment.id } : {}),
      baseRevision: (comment || post).revision,
      operationId: id(),
    };
    confirm.onclick = async () => {
      if (confirm.disabled || !dialog.open) return;
      if (token !== context().token || context().board?.studentView) return dialog.close();
      if (comment) {
        // 留言沿用原本的保存、重試與衝突提示。
        dialog.close();
        removeComment(input);
        return;
      }
      confirm.disabled = cancel.disabled = true;
      try {
        await removePost(input);
      } catch (error) {
        $('deleteError').textContent = error.message || '刪除未完成，請重試。';
      } finally {
        confirm.disabled = cancel.disabled = false;
      }
    };
    dialog.showModal();
    cancel.focus();
  }

  function decorate(card, post) {
    const { board } = context();
    if (board?.role !== 'teacher' || board.studentView || !post.canDelete) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'post-delete';
    button.title = '刪除貼文';
    button.setAttribute('aria-label', '刪除貼文：' + post.authorName + ' · ' + post.title);
    addDeleteIcon(button);
    button.onclick = () => askDelete(post);
    card.querySelector('.badge, .post-highlights, h3').before(button);
  }

  return { askDelete, decorate };
}
