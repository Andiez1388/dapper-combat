/* Dapper Combat — Quản trị: Mã cộng tác viên (CTV)
   - Giá CTV chung: chọn sản phẩm, nhập số tiền khách được giảm + hoa hồng CTV cho 1 cái (áp cho mọi mã).
   - Quy định: mỗi khách tối đa N sản phẩm cùng danh mục trong D ngày; hoa hồng chi sau khi giao xong H ngày (hết hạn đổi trả).
   - Mã CTV: admin tự đặt mã cho từng CTV (tên, SĐT, địa chỉ, STK), bật / khóa mã,
     deal riêng cho từng mã (khách giảm thêm, CTV thêm hoa hồng, miễn phí giao, chạy theo ngày, cho mọi sản phẩm hoặc sản phẩm chọn riêng).
   - Số liệu từng mã: đơn, doanh thu, hoa hồng chờ / trong hạn đổi trả / đủ điều kiện / đã chi; nút ghi "đã chuyển hoa hồng".
   Dữ liệu: GET / PUT /api/admin/ctv, POST /api/admin/ctv/:id/payout (máy chủ làm sạch + kiểm tra ở lib/ctv.js).
   Phép tính số tiền dùng chung với máy chủ: ctv-core.js (window.DCCtv). */
(function () {
  'use strict';
  var A = window.DCAdmin, C = window.DCCtv;
  if (!A || !C) return;
  var esc = A.esc, money = A.money;
  var S = { d: null, orig: '', stats: {}, today: '', err: '', busy: false, prods: [], open: {}, q: '' };
  var PICK = new WeakSet();   // deal đang ở chế độ "Chọn sản phẩm" (chưa chọn món nào)
  var ST = { wait: 'Chờ giao xong', hold: 'Trong hạn đổi trả', ready: 'Đủ điều kiện chi', paid: 'Đã chi', 'void': 'Đơn hủy' };
  var POLICY = 'Theo Chính sách Dropshipping Dapper Dudes (giá launching đến 25/01/2027): Kuki Hybrid giảm 200.000₫, hoa hồng 200.000₫ · ' +
    'Kuki Full Da Bò giảm 300.000₫, hoa hồng 200.000₫ · Hàm bảo hộ giảm 30.000₫, hoa hồng 40.000₫ · Áo Dapper Dudes giảm 30.000₫, hoa hồng 35.000₫.';

  function cfgOf(d) { return { on: d.on !== false, maxPerCat: d.maxPerCat, days: d.days, holdDays: d.holdDays, rules: d.rules || [], codes: d.codes || [] }; }
  function snap() { return JSON.stringify(cfgOf(S.d)); }
  function dirty() { return !!S.d && snap() !== S.orig; }
  function setData(r) { S.d = JSON.parse(JSON.stringify(cfgOf(r))); S.stats = r.stats || {}; S.today = r.today || C.today(); S.orig = snap(); }
  function blank() { return { id: '', code: '', name: '', phone: '', addr: '', bank: '', note: '', on: true, deals: [] }; }
  function blankDeal() { return { id: '', on: true, name: '', start: S.today, end: '', products: [], off: 0, comm: 0, freeship: false, note: '' }; }
  function prod(id) { return S.prods.filter(function (p) { return p.id === id; })[0]; }
  function inRules(id) { return S.d.rules.some(function (r) { return r.id === id; }); }
  function img(p) { var u = p && (A.safeImg(p.img) || (p.colors && p.colors[0] && A.safeImg(p.colors[0][4] || ''))); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span></span>'; }
  function fmtD(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
  function noMark(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'D').toUpperCase(); }
  function upCode(s) { return noMark(s).replace(/\s+/g, '').slice(0, 20); }
  function moneyVal(s) { var d = String(s == null ? '' : s).replace(/\D/g, ''); return d ? parseInt(d.slice(0, 9), 10) : 0; }
  function moneyIn(attr, v) {
    return '<span class="set-affix set-money"><input type="text" inputmode="numeric" autocomplete="off" data-ctv-money ' + attr + ' value="' + (v ? esc(Number(v).toLocaleString('vi-VN')) : '') + '" placeholder="0"><em>₫</em></span>';
  }
  // ô tiền: tự thêm dấu chấm hàng nghìn, giữ vị trí con trỏ
  function fmtMoney(inp) {
    var pos = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
    var before = inp.value.slice(0, pos).replace(/\D/g, '').length, raw = inp.value.replace(/\D/g, '');
    inp.value = raw === '' ? '' : moneyVal(raw).toLocaleString('vi-VN');
    var n = 0, i = 0;
    while (i < inp.value.length && n < before) { if (/\d/.test(inp.value[i])) n++; i++; }
    try { inp.setSelectionRange(i, i); } catch (e) { /* ô không hỗ trợ chọn chữ */ }
  }

  /* ─── Trạng thái + tóm tắt một mã ─── */
  function bomRate(s) { var m = s && s.month; return m && m.orders ? Math.round(m.cancelled / m.orders * 100) : 0; }
  function status(c) {
    if (!S.d.on) return ['off', 'Chương trình đang tắt'];
    if (!c.on) return ['off', 'Đã khóa'];
    if (!c.id) return ['wait', 'Chưa lưu'];
    var s = S.stats[c.id];
    if (s && s.month.cancelled >= 2 && bomRate(s) > 20) return ['warn', 'Hủy ' + bomRate(s) + '% tháng này'];
    return ['on', 'Đang dùng'];
  }
  function summary(c) {
    var s = c.id && S.stats[c.id], am = C.amounts(S.d, c, S.today), bits = [c.phone || 'chưa có SĐT'];
    if (s) bits.push(s.orders + ' đơn', 'chờ chi ' + money(s.wait + s.hold), 'đủ điều kiện ' + money(s.ready));
    if (am.deals.length) bits.push(am.deals.length + ' deal riêng đang chạy');
    return bits.join(' · ');
  }
  function headHtml(c) { return '<b><span class="ctv-code">' + esc(c.code || 'MÃ MỚI') + '</span> ' + esc(c.name || '') + '</b><small>' + esc(summary(c)) + '</small>'; }

  /* ─── Giá CTV chung + quy định ─── */
  function rulesHtml() {
    var d = S.d;
    var rows = d.rules.map(function (r, j) {
      var p = prod(r.id);
      return '<tr><td class="ctv-prod"><span class="ctv-pcell">' + img(p) + '<span><b>' + esc(p ? p.name : r.id + ' (sản phẩm đã xóa)') + '</b><small>' + esc(p ? A.catName(p.cat) : '') + (p && p.visible === false ? ' · đang ẩn' : '') + '</small></span></span></td>' +
        '<td class="c-money" data-label="Giá web">' + (p ? money(p.price) : '—') + '</td>' +
        '<td class="ctv-mcell" data-label="Khách được giảm">' + moneyIn('data-ctv-rule="' + j + ':off" aria-label="Khách được giảm cho 1 cái"', r.off) + '</td>' +
        '<td class="c-money" data-label="Khách trả" data-ctv-pay="' + j + '">' + (p ? '<b>' + money(p.price - Math.min(r.off, p.price)) + '</b>' : '—') + '</td>' +
        '<td class="ctv-mcell" data-label="Hoa hồng CTV">' + moneyIn('data-ctv-rule="' + j + ':comm" aria-label="Hoa hồng CTV cho 1 cái"', r.comm) + '</td>' +
        '<td class="c-act"><button type="button" class="btn btn--quiet btn--sm" data-ctv-rdel="' + j + '">Bỏ</button></td></tr>';
    }).join('');
    var left = S.prods.filter(function (p) { return !inRules(p.id); });
    return '<section class="panel ctv-sec"><h3 class="ctv-sec__h">Giá CTV chung <small>áp cho mọi mã · tính cho 1 cái</small></h3>' +
      (d.rules.length ? '<div class="table-wrap"><table class="tbl ctv-rules"><thead><tr><th>Sản phẩm · danh mục</th><th class="c-money">Giá web</th><th>Khách được giảm</th><th class="c-money">Khách trả</th><th>Hoa hồng CTV</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="ctv-empty">Chưa có sản phẩm nào có giá CTV. Thêm sản phẩm bên dưới.</p>') +
      (left.length ? '<label class="field ctv-radd"><span class="field__label">Thêm sản phẩm vào giá CTV</span><select data-ctv-radd><option value="">— Chọn sản phẩm —</option>' +
        left.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' · ' + esc(money(p.price)) + (p.visible === false ? ' (đang ẩn)' : '') + '</option>'; }).join('') + '</select></label>' : '') +
      '<p class="field__hint">' + esc(POLICY) + '</p>' +
      '<div class="ctv-set">' +
        '<label class="field"><span class="field__label">Mỗi khách mua tối đa</span><span class="set-affix"><input type="number" min="0" max="99" data-ctv-g="maxPerCat" value="' + esc(d.maxPerCat) + '"><em>sản phẩm / danh mục</em></span></label>' +
        '<label class="field"><span class="field__label">Trong</span><span class="set-affix"><input type="number" min="1" max="365" data-ctv-g="days" value="' + esc(d.days) + '"><em>ngày</em></span></label>' +
        '<label class="field"><span class="field__label">Chi hoa hồng sau khi giao xong</span><span class="set-affix"><input type="number" min="0" max="90" data-ctv-g="holdDays" value="' + esc(d.holdDays) + '"><em>ngày</em></span></label>' +
      '</div>' +
      '<p class="field__hint">Giới hạn tính theo SĐT hoặc địa chỉ nhận hàng, gộp mọi mã CTV; sản phẩm cùng danh mục tính chung (VD Kuki Hybrid + Kuki Full nếu cùng danh mục). Ghi 0 = không giới hạn. ' +
        'Hoa hồng chỉ tính cho đơn đã Hoàn tất và qua hết số ngày đổi trả ở trên; đơn hủy không có hoa hồng.</p></section>';
  }

  /* ─── Deal riêng ─── */
  function dealState(dl) {
    if (!dl.on) return ['off', 'Đang tắt'];
    if (dl.start && S.today < dl.start) return ['wait', 'Chạy từ ' + fmtD(dl.start)];
    if (dl.end && S.today > dl.end) return ['off', 'Đã hết hạn ' + fmtD(dl.end)];
    if (!dl.off && !dl.comm && !dl.freeship) return ['warn', 'Chưa có ưu đãi'];
    return ['on', dl.end ? 'Đang chạy · đến ' + fmtD(dl.end) : 'Đang chạy'];
  }
  function picker(k, dl) {
    return '<div class="bd-pick ctv-pick">' + S.prods.map(function (p) {
      var on = dl.products.indexOf(p.id) > -1;
      return '<button type="button" class="bd-chip' + (on ? ' on' : '') + '" data-ctv-dpick="' + k + '" data-id="' + esc(p.id) + '" aria-pressed="' + on + '">' +
        img(p) + '<span><b>' + esc(p.name) + '</b><small>' + esc(money(p.price)) + (inRules(p.id) ? ' · có giá CTV' : '') + '</small></span><i aria-hidden="true"></i></button>';
    }).join('') + '</div>' + (dl.products.length ? '' : '<p class="field__hint">Chưa chọn sản phẩm nào: deal đang áp cho mọi sản phẩm trong giá CTV chung.</p>');
  }
  function dealHtml(k, dl) {
    var st = dealState(dl), some = dl.products.length > 0 || PICK.has(dl), at = function (f) { return 'data-ctv-deal="' + k + ':' + f + '"'; };
    return '<div class="ctv-deal">' +
      '<div class="ctv-deal__top"><label class="check set-switch" title="Bật / tắt deal"><input type="checkbox" ' + at('on') + (dl.on ? ' checked' : '') + ' aria-label="Bật deal"><span class="switch__ui" aria-hidden="true"></span></label>' +
        '<input type="text" class="ctv-deal__name" ' + at('name') + ' value="' + esc(dl.name) + '" maxlength="60" placeholder="Tên deal, VD: Thưởng tháng 12" aria-label="Tên deal">' +
        '<span class="bd-st is-' + st[0] + '">' + esc(st[1]) + '</span>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-ctv-ddel="' + k + '">Bỏ</button></div>' +
      '<div class="ctv-deal__grid">' +
        '<label class="field"><span class="field__label">Khách giảm thêm / cái</span>' + moneyIn(at('off'), dl.off) + '</label>' +
        '<label class="field"><span class="field__label">CTV thêm hoa hồng / cái</span>' + moneyIn(at('comm'), dl.comm) + '</label>' +
        '<label class="field"><span class="field__label">Từ ngày</span><input type="date" ' + at('start') + ' value="' + esc(dl.start) + '"></label>' +
        '<label class="field"><span class="field__label">Đến hết ngày <small>(trống = đến khi tắt)</small></span><input type="date" ' + at('end') + ' value="' + esc(dl.end) + '"></label>' +
      '</div>' +
      '<label class="check set-switch ctv-deal__fs"><input type="checkbox" ' + at('freeship') + (dl.freeship ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>Miễn phí giao hàng cho đơn dùng mã này</span></label>' +
      '<div class="bd-segg ctv-deal__scope"><span class="field__label">Áp cho</span><div class="seg">' +
        '<button type="button" data-ctv-dscope="' + k + ':all" class="' + (some ? '' : 'on') + '">Mọi sản phẩm có giá CTV</button>' +
        '<button type="button" data-ctv-dscope="' + k + ':pick" class="' + (some ? 'on' : '') + '">Chọn sản phẩm</button></div></div>' +
      (some ? picker(k, dl) : '') +
      '<label class="field ctv-deal__note"><span class="field__label">Ghi chú deal (nội bộ)</span><input type="text" ' + at('note') + ' value="' + esc(dl.note) + '" maxlength="200" placeholder="VD: khai trương CLB, đạt 20 đơn tháng 11…"></label>' +
    '</div>';
  }

  /* ─── Xem trước: mã này hôm nay ─── */
  function prevHtml(c) {
    var am = C.amounts(S.d, c, S.today), ids = Object.keys(am.map);
    if (!ids.length) return '<p class="field__hint">Chưa có sản phẩm nào có giá CTV. Thêm ở mục “Giá CTV chung” phía trên.</p>';
    return '<table class="bd-prev"><thead><tr><th>Sản phẩm</th><th>Giá web</th><th>Khách trả</th><th>CTV nhận / cái</th></tr></thead><tbody>' + ids.map(function (id) {
      var p = prod(id), a = am.map[id], price = p ? p.price : 0, off = Math.min(a.off, price);
      return '<tr><td>' + esc(p ? p.name : id) + '</td><td>' + (p ? esc(money(price)) : '—') + '</td><td><b>' + (p ? esc(money(price - off)) : '—') + '</b>' + (off ? ' <small>(−' + esc(money(off)) + ')</small>' : '') + '</td>' +
        '<td class="ctv-comm">' + esc(money(a.comm)) + '</td></tr>';
    }).join('') + '</tbody></table>' +
      (am.deals.length ? '<p class="field__hint">Đã cộng deal đang chạy: ' + esc(am.deals.join(', ')) + '.</p>' : '') +
      (am.freeship ? '<p class="field__hint">Đơn dùng mã này được miễn phí giao hàng.</p>' : '');
  }

  /* ─── Đơn & hoa hồng ─── */
  function statsHtml(c) {
    if (!c.id) return '<p class="field__hint">Bấm Lưu để mã bắt đầu dùng được. Đơn và hoa hồng của mã sẽ hiện ở đây.</p>';
    var s = S.stats[c.id];
    if (!s) return '<p class="field__hint">Chưa có đơn nào dùng mã ' + esc(c.code) + '.</p>';
    var rate = bomRate(s), warn = s.month.cancelled >= 2 && rate > 20;
    var tiles = [['Đơn (không tính hủy)', String(s.orders)], ['Tháng này', s.month.orders + ' đơn · hủy ' + rate + '%', warn], ['Doanh thu', money(s.revenue)],
      ['Chờ giao xong', money(s.wait)], ['Trong hạn đổi trả', money(s.hold)], ['Đủ điều kiện chi', money(s.ready), false, true], ['Đã chi', money(s.paid)]];
    var h = '<div class="ctv-tiles">' + tiles.map(function (x) {
      return '<div class="ctv-tile' + (x[2] ? ' is-warn' : '') + (x[3] ? ' is-key' : '') + '"><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>';
    }).join('') + '</div>';
    if (warn) h += '<p class="inline-warn ctv-warn">Tỉ lệ hủy tháng này trên 20% — theo chính sách có thể khóa mã. Kiểm tra các đơn hủy bên dưới.</p>';
    h += '<div class="ctv-paybar"><button type="button" class="btn btn--primary btn--sm" data-ctv-payout' + (s.readyCount && !dirty() ? '' : ' disabled') + '>Ghi đã chuyển hoa hồng' +
      (s.readyCount ? ' · ' + s.readyCount + ' đơn · ' + esc(money(s.ready)) : '') + '</button>' +
      '<small data-ctv-paynote>' + (dirty() && s.readyCount ? 'Lưu thay đổi trước khi ghi chi hoa hồng. ' : '') + (c.bank ? 'Chuyển tới: ' + esc(c.bank) : 'Chưa ghi STK của CTV.') + '</small></div>';
    h += '<div class="table-wrap"><table class="tbl ctv-orders"><thead><tr><th>Đơn</th><th>Ngày đặt</th><th>Khách</th><th class="c-money">Tổng đơn</th><th class="c-money">Hoa hồng</th><th>Trạng thái hoa hồng</th></tr></thead><tbody>' +
      s.list.map(function (o) {
        return '<tr><td class="c-code"><a href="' + esc(A.idHref('orders', o.id)) + '">' + esc(o.code) + '</a></td><td class="c-when" data-label="Ngày đặt">' + esc(A.fmtDay(o.at)) + '</td><td class="c-name">' + esc(o.name) + '</td>' +
          '<td class="c-money" data-label="Tổng đơn">' + esc(money(o.total)) + '</td><td class="c-money" data-label="Hoa hồng">' + (o.state === 'void' ? '—' : esc(money(o.comm))) + '</td>' +
          '<td class="c-status"><span class="ctv-st is-' + esc(o.state) + '">' + esc(ST[o.state] || o.state) + '</span>' +
          (o.readyAt ? '<small class="ctv-when"> chi được từ ' + esc(A.fmtDay(o.readyAt)) + '</small>' : '') + (o.paidAt ? '<small class="ctv-when"> ' + esc(A.fmtDay(o.paidAt)) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (s.orders + s.cancelled > s.list.length ? '<p class="field__hint">Hiện ' + s.list.length + ' đơn gần nhất.</p>' : '');
    return h;
  }

  function card(c, i) {
    var st = status(c), open = !!S.open[i], at = function (f) { return 'data-ctv="' + f + '"'; };
    var h = '<article class="bd-card ctv-card' + (open ? ' is-open' : '') + (c.on ? '' : ' is-locked') + '" data-i="' + i + '">' +
      '<header class="bd-top">' +
        '<label class="check set-switch" title="Mã đang dùng / khóa mã"><input type="checkbox" ' + at('on') + (c.on ? ' checked' : '') + ' aria-label="Mã đang dùng"><span class="switch__ui" aria-hidden="true"></span></label>' +
        '<button type="button" class="bd-title" data-ctv-open aria-expanded="' + open + '" data-ctv-head="' + i + '">' + headHtml(c) + '</button>' +
        '<span class="bd-st is-' + st[0] + '" data-ctv-st="' + i + '">' + esc(st[1]) + '</span>' +
        '<span class="bd-acts"><button type="button" class="btn btn--quiet btn--sm" data-ctv-del>Xóa</button></span>' +
      '</header>';
    if (!open) return h + '</article>';
    return h + '<div class="bd-body">' +
      '<div class="grid2 ctv-info">' +
        '<label class="field"><span class="field__label">Mã CTV (admin đặt)</span><span class="ctv-codein"><input type="text" class="ctv-code-input" ' + at('code') + ' value="' + esc(c.code) + '" maxlength="20" placeholder="VD: DUY01" autocomplete="off" spellcheck="false">' +
          '<button type="button" class="btn btn--line btn--sm" data-ctv-suggest title="Tạo mã từ tên CTV">Gợi ý</button></span>' +
          '<small class="field__hint">Chữ không dấu, số, dấu - hoặc _ · 3–20 ký tự. CTV nhập mã này ở ô “Mã khuyến mãi” khi đặt hàng.</small></label>' +
        '<label class="field"><span class="field__label">Tên CTV</span><input type="text" ' + at('name') + ' value="' + esc(c.name) + '" maxlength="80" placeholder="VD: Nguyễn Văn An"></label>' +
        '<label class="field"><span class="field__label">SĐT CTV</span><input type="tel" ' + at('phone') + ' value="' + esc(c.phone) + '" maxlength="20" placeholder="09xx xxx xxx">' +
          '<small class="field__hint">Đơn có SĐT này không nhận mã (CTV không tự đặt cho mình).</small></label>' +
        '<label class="field"><span class="field__label">Địa chỉ CTV <small>(tùy chọn)</small></span><input type="text" ' + at('addr') + ' value="' + esc(c.addr) + '" maxlength="200" placeholder="Số nhà, đường, phường, tỉnh">' +
          '<small class="field__hint">Đơn giao về địa chỉ này cũng không nhận mã.</small></label>' +
        '<label class="field"><span class="field__label">Ngân hàng · STK nhận hoa hồng</span><input type="text" ' + at('bank') + ' value="' + esc(c.bank) + '" maxlength="160" placeholder="VD: Vietcombank · 0123456789 · NGUYEN VAN AN"></label>' +
        '<label class="field"><span class="field__label">Ghi chú nội bộ</span><input type="text" ' + at('note') + ' value="' + esc(c.note) + '" maxlength="500" placeholder="VD: HLV CLB Quận 7"></label>' +
      '</div>' +
      '<h4 class="bd-h"><span>1</span>Deal riêng <small>cộng thêm vào giá CTV chung, chỉ cho mã này</small></h4>' +
      (c.deals.length ? c.deals.map(function (dl, k) { return dealHtml(k, dl); }).join('') : '<p class="field__hint">Chưa có deal riêng: mã đang dùng giá CTV chung.</p>') +
      (c.deals.length < 20 ? '<button type="button" class="btn btn--line btn--sm" data-ctv-dadd>+ Thêm deal riêng</button>' : '') +
      '<h4 class="bd-h"><span>2</span>Hôm nay mã này áp dụng</h4><div data-ctv-prev="' + i + '">' + prevHtml(c) + '</div>' +
      '<h4 class="bd-h"><span>3</span>Đơn &amp; hoa hồng</h4>' + statsHtml(c) +
    '</div></article>';
  }

  function view(main) {
    var d = S.d;
    var html = A.pageHead('Mã cộng tác viên', { eyebrow: 'Bán hàng', count: false, stamp: false, refresh: false,
      actions: '<button class="btn btn--ghost" type="button" data-ctv-add' + (d ? '' : ' disabled') + '>+ Tạo mã CTV</button><button class="btn btn--primary" type="button" data-ctv-save' + (dirty() && !S.busy ? '' : ' disabled') + '>Lưu</button>' });
    if (!d) { main.innerHTML = html + (S.err ? A.errorHtml(S.err) : A.loadingHtml()); return; }
    var q = noMark(S.q).trim(), list = d.codes.map(function (c, i) { return { c: c, i: i }; }).filter(function (x) {
      return !q || !x.c.id || noMark(x.c.code + ' ' + x.c.name + ' ' + x.c.phone).indexOf(q) > -1;
    });
    html += '<section class="panel bd-intro ctv-intro">' +
      '<label class="check set-switch ctv-master"><input type="checkbox" data-ctv-g="on"' + (d.on ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span><b>Chương trình CTV đang chạy</b></span></label>' +
      '<p>Mỗi cộng tác viên có <b>một mã riêng do admin đặt</b>. CTV đặt hàng hộ khách trên web và nhập mã ở ô <b>Mã khuyến mãi</b>: khách được giảm theo giá CTV, CTV nhận hoa hồng theo từng sản phẩm.</p>' +
      '<p class="field__hint">Mã CTV không cộng với mã giảm giá hay combo mua kèm và không hiện trên email / phiếu xác nhận của khách. Tắt công tắc của một mã là khóa mã đó ngay. Muốn ưu đãi riêng cho một CTV thì mở thẻ của mã đó và thêm Deal riêng.</p></section>' +
      rulesHtml() +
      '<div class="ctv-listhead"><h3 class="ctv-sec__h">Mã CTV <small>' + d.codes.length + ' mã</small></h3>' +
        (d.codes.length > 6 ? '<input type="search" class="ctv-search" data-ctv-q value="' + esc(S.q) + '" placeholder="Tìm mã, tên, SĐT…" aria-label="Tìm mã CTV">' : '') + '</div>' +
      (d.codes.length ? (list.length ? '<div class="bd-list">' + list.map(function (x) { return card(x.c, x.i); }).join('') + '</div>' : A.emptyHtml('Không có mã nào khớp', 'Thử tìm bằng chữ khác.'))
        : '<section class="panel bd-empty"><p>Chưa có mã CTV nào.</p><button type="button" class="btn btn--primary" data-ctv-add>+ Tạo mã CTV đầu tiên</button></section>');
    main.innerHTML = html;
  }

  // cập nhật các ô tính sẵn mà không vẽ lại (giữ con trỏ trong ô đang gõ)
  function refresh(main) {
    syncSave();
    [].forEach.call(main.querySelectorAll('[data-ctv-pay]'), function (td) {
      var r = S.d.rules[+td.getAttribute('data-ctv-pay')], p = r && prod(r.id);
      if (p) td.innerHTML = '<b>' + esc(money(p.price - Math.min(r.off, p.price))) + '</b>';
    });
    [].forEach.call(main.querySelectorAll('[data-ctv-prev]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-prev')]; if (c) el.innerHTML = prevHtml(c); });
    [].forEach.call(main.querySelectorAll('[data-ctv-head]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-head')]; if (c) el.innerHTML = headHtml(c); });
    [].forEach.call(main.querySelectorAll('[data-ctv-st]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-st')]; if (c) { var st = status(c); el.className = 'bd-st is-' + st[0]; el.textContent = st[1]; } });
  }
  function syncSave() {
    var b = document.querySelector('[data-ctv-save]'); if (b) b.disabled = !dirty() || S.busy;
    [].forEach.call(document.querySelectorAll('[data-ctv-payout]'), function (x) {
      var c = S.d.codes[+x.closest('.ctv-card').getAttribute('data-i')], s = c && c.id && S.stats[c.id];
      x.disabled = dirty() || !s || !s.readyCount;
    });
  }
  function suggest(c) {
    var words = noMark(c.name).replace(/[^A-Z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    var base = words.length ? words[words.length - 1].slice(0, 10) : 'CTV';
    if (base.length < 2) base = 'CTV' + base;
    var taken = {};
    S.d.codes.forEach(function (x) { if (x !== c) taken[x.code] = 1; });
    for (var n = 1; n < 100; n++) { var k = base + (n < 10 ? '0' : '') + n; if (!taken[k]) return k; }
    return base + Date.now().toString().slice(-4);
  }
  function load(main) {
    S.err = ''; view(main);
    Promise.all([A.api('/admin/ctv'), A.api('/admin/products').catch(function () { return []; })]).then(function (r) {
      setData(r[0]);
      S.prods = (r[1] || []).map(function (p) { return { id: p.id, name: p.name, price: +p.price || 0, cat: p.cat, img: p.img, colors: p.colors, visible: p.visible, pos: p.pos || 9999 }; })
        .sort(function (a, b) { return a.pos - b.pos; });
      view(main);
    }, function (e) { S.err = (e && e.message) || 'Không tải được.'; view(main); });
  }
  function save(main) {
    S.busy = true; syncSave();
    A.api('/admin/ctv', { method: 'PUT', body: cfgOf(S.d) }).then(function (r) {
      S.busy = false; setData(r); var y = window.scrollY; view(main); window.scrollTo(0, y);
      A.toast('Đã lưu ' + r.codes.length + ' mã CTV.');
    }, function (er) { S.busy = false; syncSave(); A.apiFail(er); });
  }

  var BOUND = new WeakSet();
  function bind(main) {
    if (BOUND.has(main)) return; BOUND.add(main);
    var reRender = function () { var y = window.scrollY; view(main); window.scrollTo(0, y); };
    main.addEventListener('input', function (e) {
      var t = e.target; if (!S.d || !t.getAttribute) return;
      if (t.hasAttribute('data-ctv-q')) { S.q = t.value; var pos = t.selectionStart; reRender(); var n = main.querySelector('[data-ctv-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* bỏ qua */ } } return; }
      var g = t.getAttribute('data-ctv-g'), r = t.getAttribute('data-ctv-rule'), f = t.getAttribute('data-ctv'), dd = t.getAttribute('data-ctv-deal');
      var cardEl = t.closest('.ctv-card'), c = cardEl ? S.d.codes[+cardEl.getAttribute('data-i')] : null;
      if (t.hasAttribute('data-ctv-money')) fmtMoney(t);
      if (g) {
        if (g === 'on') { S.d.on = t.checked; reRender(); return; }
        S.d[g] = Math.max(0, parseInt(t.value, 10) || 0);
      } else if (r) {
        var q = r.split(':'); S.d.rules[+q[0]][q[1]] = moneyVal(t.value);
      } else if (f && c) {
        if (f === 'on') { c.on = t.checked; reRender(); return; }
        if (f === 'code') { var v = upCode(t.value); if (v !== t.value) { var p0 = t.selectionStart; t.value = v; try { t.setSelectionRange(Math.min(p0, v.length), Math.min(p0, v.length)); } catch (er) { /* bỏ qua */ } } c.code = v; }
        else c[f] = t.value;
      } else if (dd && c) {
        var p = dd.split(':'), dl = c.deals[+p[0]];
        if (!dl) return;
        if (p[1] === 'on' || p[1] === 'freeship') { dl[p[1]] = t.checked; reRender(); return; }
        dl[p[1]] = p[1] === 'off' || p[1] === 'comm' ? moneyVal(t.value) : t.value;
      } else return;
      refresh(main);
    });
    main.addEventListener('change', function (e) {
      var t = e.target; if (!S.d) return;
      if (t.hasAttribute('data-ctv-radd')) { if (t.value) { S.d.rules.push({ id: t.value, off: 0, comm: 0 }); reRender(); } return; }
      if (t.type === 'date' && t.hasAttribute('data-ctv-deal')) reRender();   // trạng thái deal (đang chạy / hết hạn) theo ngày
    });
    main.addEventListener('click', function (e) {
      if (!S.d) return;
      var el = e.target.closest('button'); if (!el) return;
      var cardEl = el.closest('.ctv-card'), i = cardEl ? +cardEl.getAttribute('data-i') : -1, L = S.d.codes, c = L[i];
      if (el.hasAttribute('data-ctv-add')) {
        L.unshift(blank()); S.open = { 0: true }; S.q = ''; reRender();
        var inp = main.querySelector('.ctv-card[data-i="0"] [data-ctv="name"]'); if (inp) inp.focus();
        return;
      }
      if (el.hasAttribute('data-ctv-save')) { save(main); return; }
      if (el.hasAttribute('data-ctv-rdel')) { S.d.rules.splice(+el.getAttribute('data-ctv-rdel'), 1); reRender(); return; }
      if (!c) return;
      if (el.hasAttribute('data-ctv-open')) { S.open[i] = !S.open[i]; reRender(); return; }
      if (el.hasAttribute('data-ctv-suggest')) { c.code = suggest(c); reRender(); return; }
      if (el.hasAttribute('data-ctv-dadd')) { c.deals.push(blankDeal()); reRender(); return; }
      var dk = el.getAttribute('data-ctv-ddel');
      if (dk !== null) { c.deals.splice(+dk, 1); reRender(); return; }
      var sc = el.getAttribute('data-ctv-dscope');
      if (sc) { var sp = sc.split(':'), dl = c.deals[+sp[0]]; if (sp[1] === 'all') { dl.products = []; PICK.delete(dl); } else PICK.add(dl); reRender(); return; }
      var pk = el.getAttribute('data-ctv-dpick');
      if (pk !== null) {
        var d2 = c.deals[+pk], id = el.getAttribute('data-id'), at = d2.products.indexOf(id);
        if (at > -1) d2.products.splice(at, 1); else d2.products.push(id);
        PICK.add(d2); reRender(); return;
      }
      if (el.hasAttribute('data-ctv-del')) {
        var s = c.id && S.stats[c.id], n = s ? s.orders + s.cancelled : 0;
        A.confirmDialog({ title: 'Xóa mã ' + (c.code || 'mới') + (c.name ? ' (' + c.name + ')' : '') + '?',
          body: (n ? 'Mã đã có ' + n + ' đơn: đơn cũ vẫn giữ thông tin hoa hồng nhưng sẽ không còn hiện trong mục này. ' : '') + 'Sau khi bấm Lưu, CTV không dùng được mã nữa. Muốn tạm dừng thì tắt công tắc (khóa mã) thay vì xóa.',
          ok: 'Xóa', cancel: 'Giữ lại' }).then(function (yes) { if (yes) { L.splice(i, 1); S.open = {}; reRender(); } });
        return;
      }
      if (el.hasAttribute('data-ctv-payout')) {
        var st = S.stats[c.id];
        if (!st || !st.readyCount || dirty()) return;
        A.confirmDialog({ title: 'Ghi đã chuyển hoa hồng cho ' + c.code + '?',
          body: st.readyCount + ' đơn · ' + money(st.ready) + (c.bank ? ' · chuyển tới ' + c.bank : '') + '. Các đơn này sẽ chuyển sang “Đã chi” và có dòng ghi trong lịch sử đơn. Chỉ bấm khi đã chuyển khoản xong.',
          ok: 'Đã chuyển, ghi lại', cancel: 'Chưa' }).then(function (yes) {
          if (!yes) return;
          A.api('/admin/ctv/' + encodeURIComponent(c.id) + '/payout', { method: 'POST', body: {} }).then(function (r) {
            setData(r); reRender(); A.toast('Đã ghi chi ' + money(r.amount) + ' hoa hồng cho ' + r.count + ' đơn.');
          }, A.apiFail);
        });
      }
    });
  }

  A.register('ctv', {
    title: 'Mã CTV',
    mount: function (main) { bind(main); load(main); },
    update: function (main, manual) { if (manual && !dirty()) load(main); },
    isDirty: dirty,
    dirtyText: function () { return 'Mã CTV có thay đổi chưa lưu.'; },
    discard: function () { S.d = null; S.orig = ''; },
    reset: function () { S.d = null; S.orig = ''; S.err = ''; S.open = {}; S.q = ''; },
  });
})();
