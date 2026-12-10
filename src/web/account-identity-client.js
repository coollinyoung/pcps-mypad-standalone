/**
 * 【繁體中文註解版】登入者姓名與 Email 顯示
 * 把目前 session 的身分放入頁首，方便教師分辨同名的 Gmail 與學校帳號。
 * 以文字節點輸出，不把姓名或信箱當成 HTML；未登入時清空 Email，避免殘留上個使用者的身分。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Show only the current signed-in user's identity; never a board owner's email.
export function showAccountIdentity(nameElement, emailElement, identity, placeholder = '尚未登入') {
  const profile = identity?.loginProfile || identity;
  nameElement.textContent = profile?.name || identity?.name || identity?.email || placeholder;
  if (emailElement) {
    const google = identity?.googleDriveAccount;
    // 保留新北登入來源。Google 是選用的教材帳號，不以同名或信箱合併兩個 MyPad 身分。
    emailElement.textContent = google?.email
      ? 'Google Drive：' + google.email + (profile?.email ? ' · 新北：' + profile.email : ' · 新北帳號登入')
      : profile?.email || (identity?.authProvider === 'ntpc' ? '新北教育帳號登入' : '');
    emailElement.hidden = !emailElement.textContent;
  }
}
