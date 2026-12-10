/** 手機輸入與貼上時接受全形數字及前後空白；不能刪除中間字元或遺失開頭的 0。 */
export function classCodeText(value) {
  return typeof value === 'string'
    ? value.trim().replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    : '';
}

/** 伺服器必須再檢查六位數字，不能信任瀏覽器的表單驗證。 */
export function validClassCode(value) {
  if (typeof value !== 'string' || value.length > 32) return null;
  const code = classCodeText(value);
  return /^[0-9]{6}$/.test(code) ? code : null;
}
