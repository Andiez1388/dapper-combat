'use strict';
/* Giá theo size (Quản trị → Sản phẩm → Thông tin bán hàng → "Giá theo size").
   sizeAdd = { "<tên size>": số tiền cộng thêm vào giá bán }. Size không có trong danh sách / 0 đồng = giá bán gốc.
   Giá khách trả cho 1 cái = giá bán + phần cộng thêm của size đã chọn; giá gốc (gạch ngang) cũng cộng thêm cùng số tiền
   để khoản "tiết kiệm" giữ nguyên. Máy chủ luôn tự tính lại giá theo size, không tin giá trình duyệt gửi lên. */
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_ADD = 1e8;
const own = (o, k) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, k);

// số tiền cộng thêm của size (0 nếu không đặt)
function sizeAdd(p, size) {
  if (!p || BAD_KEYS.has(String(size)) || !own(p.sizeAdd, String(size))) return 0;
  const n = Math.round(Number(p.sizeAdd[String(size)]));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_ADD) : 0;
}
// giá bán 1 cái của size
function sizePrice(p, size) { return (Number(p && p.price) || 0) + sizeAdd(p, size); }

// làm sạch dữ liệu từ form quản trị: chỉ giữ size đang có của sản phẩm, số nguyên > 0; cần ít nhất 2 size
function clean(raw, sizes) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(sizes) || sizes.length < 2) return null;
  const out = {};
  for (const s of sizes) {
    if (BAD_KEYS.has(s) || !own(raw, s)) continue;
    const n = Math.round(Number(raw[s]));
    if (Number.isFinite(n) && n > 0) out[s] = Math.min(n, MAX_ADD);
  }
  return Object.keys(out).length ? out : null;
}

module.exports = { sizeAdd, sizePrice, clean };
