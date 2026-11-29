/* Dapper Combat — Combo mua kèm (bundle): phép tính dùng chung cho máy chủ (routes/api.js) và trình duyệt (shop).
   Một combo = 1 sản phẩm chính (chọn 1 trong danh sách "main") + các món mua kèm ("items").
   Giảm theo bậc: chọn từ N món mua kèm → giảm X% hoặc X₫; áp cho cả combo (scope "all") hoặc chỉ các món mua kèm ("items").
   Giỏ hàng tự nhận combo: có món chính + đủ số món mua kèm → giảm, mỗi món trong giỏ chỉ được tính cho 1 combo. */
(function (root) {
  'use strict';
  var R1000 = function (x) { return Math.round(x / 1000) * 1000; };
  function active(b, today) {
    return !!(b && b.on && b.main && b.main.length && b.items && b.items.length && b.tiers && b.tiers.length &&
      (!b.start || today >= b.start) && (!b.end || today <= b.end));
  }
  // bậc giảm cao nhất mà n món mua kèm đạt được (null = chưa đủ)
  function tierFor(b, n) {
    var t = null;
    (b.tiers || []).forEach(function (x) { if (n >= x.min && (!t || x.min >= t.min)) t = x; });
    return t;
  }
  // số tiền giảm cho 1 bộ: giá món chính + giá các món mua kèm đã chọn
  function save(b, mainPrice, accPrices) {
    var t = tierFor(b, accPrices.length); if (!t) return 0;
    var acc = accPrices.reduce(function (s, x) { return s + x; }, 0), base = (b.scope === 'items' ? 0 : mainPrice) + acc;
    var v = b.type === 'amount' ? Math.min(t.value, base) : R1000(base * t.value / 100);
    return Math.max(0, Math.min(v, base));
  }
  // lines: [{ id, qty, price }] (không tính đồ thiết kế riêng) → { amount, list: [{ id, name, sets, amount, ids }] }
  function apply(bundles, lines, today) {
    var have = {}, price = {};
    (lines || []).forEach(function (l) { if (!l || !l.id || !(l.qty > 0)) return; have[l.id] = (have[l.id] || 0) + l.qty; price[l.id] = l.price; });
    var out = { amount: 0, list: [] };
    (bundles || []).forEach(function (b) {
      if (!active(b, today)) return;
      for (var guard = 0; guard < 20; guard++) {
        var m = b.main.filter(function (id) { return have[id] > 0; })[0]; if (!m) return;
        var acc = b.items.filter(function (id) { return id !== m && have[id] > 0; });
        if (!tierFor(b, acc.length)) return;
        var sets = Math.min.apply(null, [have[m]].concat(acc.map(function (id) { return have[id]; })));
        var per = save(b, price[m], acc.map(function (id) { return price[id]; })); if (!per) return;
        have[m] -= sets; acc.forEach(function (id) { have[id] -= sets; });
        out.amount += per * sets;
        out.list.push({ id: b.id, name: b.name, sets: sets, amount: per * sets, ids: [m].concat(acc) });
      }
    });
    return out;
  }
  // ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD)
  function today(now) { return new Date((now || Date.now()) + 7 * 3600e3).toISOString().slice(0, 10); }
  var api = { active: active, tierFor: tierFor, save: save, apply: apply, today: today };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DCBundle = api;
})(this);
