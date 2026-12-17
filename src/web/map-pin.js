// 圖釘是貼文內容的一部分。未提供欄位的舊客戶端保留原值，null 代表移除。
export const pinColors = {
  coral: ['珊瑚紅', '#e74955'],
  orange: ['橘色', '#ed7827'],
  gold: ['金黃', '#dca010'],
  green: ['草綠', '#279659'],
  teal: ['湖綠', '#078989'],
  blue: ['海藍', '#2672e3'],
  purple: ['紫色', '#8154d6'],
  pink: ['粉紅', '#db438d'],
};

export function validMapPin(pin) {
  // 未定位的舊貼文可以沒有圖釘。有圖釘時只接受這四個欄位，新增屬性也要核對 sameMapPin 的比對規則。
  return (
    pin == null ||
    (typeof pin === 'object' &&
      !Array.isArray(pin) &&
      Number.isFinite(pin.lat) &&
      Math.abs(pin.lat) <= 90 &&
      Number.isFinite(pin.lng) &&
      Math.abs(pin.lng) <= 180 &&
      typeof pin.color === 'string' &&
      Object.prototype.hasOwnProperty.call(pinColors, pin.color) &&
      typeof pin.label === 'string' &&
      pin.label.length <= 60 &&
      !/[\x00-\x1f\x7f]/.test(pin.label) &&
      Object.keys(pin).every((key) => ['lat', 'lng', 'color', 'label'].includes(key)))
  );
}

export function sameMapPin(a, b) {
  return a == null || b == null
    ? a == null && b == null
    : a.lat === b.lat && a.lng === b.lng && a.label === b.label && a.color === b.color;
}
