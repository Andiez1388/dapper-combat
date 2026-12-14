/* Dapper Combat — Mã cộng tác viên (CTV): phép tính dùng chung cho máy chủ (lib/ctv.js) và trang quản trị (admin-ctv.js).
   - Giá CTV chung (rules): mỗi sản phẩm có số tiền khách được giảm + hoa hồng cho CTV, tính cho 1 cái. Áp cho mọi mã.
   - Deal riêng của từng mã (deals): cộng thêm giảm cho khách / hoa hồng cho CTV, có thể miễn phí giao,
     trong khoảng ngày, cho mọi sản phẩm trong bảng giá chung hoặc cho sản phẩm chọn riêng (kể cả sản phẩm ngoài bảng). */
(function (root) {
  'use strict';
  function dealActive(d, today) { return !!(d && d.on && (!d.start || today >= d.start) && (!d.end || today <= d.end)); }
  // số tiền cho 1 cái theo từng sản phẩm hôm nay: { map: { id: { off, comm } }, freeship, deals: [tên deal đang chạy] }
  function amounts(cfg, code, today) {
    var map = {}, deals = [], freeship = false;
    ((cfg && cfg.rules) || []).forEach(function (r) { if (r && r.id) map[r.id] = { off: r.off || 0, comm: r.comm || 0 }; });
    var base = Object.keys(map);
    ((code && code.deals) || []).forEach(function (d) {
      if (!dealActive(d, today)) return;
      var ids = d.products && d.products.length ? d.products : base;
      ids.forEach(function (id) { var m = map[id] = map[id] || { off: 0, comm: 0 }; m.off += d.off || 0; m.comm += d.comm || 0; });
      if (d.freeship) freeship = true;
      deals.push(d.name || 'Deal riêng');
    });
    Object.keys(map).forEach(function (id) { if (!map[id].off && !map[id].comm) delete map[id]; });
    return { map: map, freeship: freeship, deals: deals };
  }
  // lines: [{ id, qty, price }] (không gồm đồ thiết kế riêng) → { discount, comm, lines: { id: { off, comm } } }
  // khách được giảm tối đa bằng giá của món
  function apply(am, lines) {
    var out = { discount: 0, comm: 0, lines: {} };
    (lines || []).forEach(function (l) {
      var a = l && am.map[l.id]; if (!a || !(l.qty > 0)) return;
      var off = Math.min(a.off, Math.max(0, l.price || 0));
      out.discount += off * l.qty; out.comm += a.comm * l.qty;
      out.lines[l.id] = { off: off, comm: a.comm };
    });
    return out;
  }
  // loại sản phẩm để tính giới hạn mỗi khách: phần tên trước dấu " · " đầu tiên (đúng chính sách "tối đa 2 Kuki, 2 hàm, 2 áo")
  // VD "DD Kuki · Hybrid · Mint Green" và "DD Kuki · Genuine Leather · Deep Black" → cùng loại "DD Kuki"; "DD Mouth Guard - Hàm…" → loại riêng
  function kind(name) { return String(name || '').split(' · ')[0].replace(/\s+/g, ' ').trim(); }
  // ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD)
  function today(now) { return new Date((now || Date.now()) + 7 * 3600e3).toISOString().slice(0, 10); }
  var api = { dealActive: dealActive, amounts: amounts, apply: apply, today: today, kind: kind };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DCCtv = api;
})(this);
