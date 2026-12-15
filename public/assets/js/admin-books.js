/* Dapper Combat — Quản trị: Kho hàng + Kế toán nội bộ
   #/stock  Kho hàng (nhân viên + admin): tồn kho theo sản phẩm / size / màu, giá vốn, phiếu Nhập · Xuất · Kiểm kê, Bán offline, Lịch sử kho
   #/books  Kế toán nội bộ (admin): báo cáo Ngày · Tuần · Tháng · Quý · Năm · Tùy chọn (so với kỳ trước), kết quả kinh doanh,
            sổ thu chi (có / không hóa đơn), ghi chi phí / thu khác / bán offline
   Doanh thu đơn web (SePay / chuyển khoản / COD / tiền mặt) tự vào sổ khi đơn được ghi "đã nhận tiền" — không nhập tay.
   API: routes/books.js · tính toán: lib/books.js */
(function () {
  'use strict';
  var A = window.DCAdmin;
  if (!A) return;
  var esc = A.esc;
  var money = function (n) { n = Math.round(Number(n) || 0); return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('vi-VN') + '₫'; };
  var num = function (n) { return (Math.round(Number(n) || 0)).toLocaleString('vi-VN'); };
  var digits = function (v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; };
  var META = null, PRODS = null, SHEET = null;
  var dmy = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
  var dm = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; };
  var hm = function (t) { var d = new Date(Number(t) + 7 * 3600e3); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); };
  var vnToday = function () { return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); };
  var ICO = {
    in: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 17v4h16v-4"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M4 17v4h16v-4"/></svg>',
    count: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v17H5zM9 9h6M9 13h6M9 17h3"/></svg>',
    sale: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-1.4 13H5.4zM9 7V5a3 3 0 0 1 6 0v2"/></svg>',
    exp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/></svg>',
    inc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M5 11l7-7 7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    clip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12.5l6.5-6.5a3 3 0 0 1 4.2 4.2l-8 8a5 5 0 0 1-7-7l7.5-7.5"/></svg>',
  };
  // điện thoại: bảng thành thẻ — mỗi ô cần nhãn cột (data-label) như các bảng khác của trang quản trị
  function labelize(root) {
    [].forEach.call(root.querySelectorAll('table.tbl'), function (t) {
      var hs = [].map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      [].forEach.call(t.querySelectorAll('tbody tr'), function (tr) { [].forEach.call(tr.children, function (td, i) { if (hs[i] && !td.hasAttribute('colspan')) td.setAttribute('data-label', hs[i]); }); });
    });
  }
  function loadMeta() { return META ? Promise.resolve(META) : A.api('/admin/books/meta').then(function (m) { META = m; return m; }); }
  function loadProds() { return A.api('/admin/stock').then(function (d) { PRODS = d; return d; }); }
  function pById(id) { return PRODS ? PRODS.products.filter(function (p) { return p.id === id; })[0] : null; }
  function vlabel(p, key) {
    var i = key.lastIndexOf('::'), s = key.slice(0, i), c = key.slice(i + 2), col = (p.colors || []).filter(function (x) { return x[0] === c; })[0];
    var parts = [];
    if (s && !((p.sizes || []).length <= 1 && /^one size$/i.test(s))) parts.push(s);
    if ((p.colors || []).length > 1) parts.push(col && col[2] || c);
    return parts.join(' · ') || key;
  }
  function thumb(p) { var u = p && A.safeImg(p.img || (p.colors && p.colors[0] && p.colors[0][4]) || ''); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span class="bk-noimg"></span>'; }

  /* ══════════ Khung nhập liệu (sheet bên phải) ══════════ */
  // kind: in | out | count | sale | expense | income ; data: dòng sổ đang sửa (expense / income)
  var SHEET_T = { in: 'Nhập hàng vào kho', out: 'Xuất kho', count: 'Kiểm kê kho', sale: 'Bán offline', expense: 'Ghi chi phí', income: 'Ghi khoản thu khác' };
  function openSheet(kind, data, after) {
    Promise.all([loadMeta(), PRODS ? Promise.resolve(PRODS) : loadProds()]).then(function () {
      var t = META.today;
      SHEET = { kind: kind, after: after, date: t, lines: [], edit: data || null, busy: false,
        reason: kind === 'in' ? 'purchase' : kind === 'out' ? 'sample' : '', channel: 'walkin', pay: 'cash', method: 'cash', record: true,
        invoice: false, invoiceNo: '', vendor: '', note: '', discount: 0, cname: '', cphone: '', amount: 0, cat: kind === 'income' ? 'other_in' : '', file: '' };
      if (data) Object.assign(SHEET, { date: data.date, cat: data.cat, amount: data.amount, invoice: !!data.invoice, invoiceNo: data.invoiceNo || '', vendor: data.vendor || '', method: data.method || 'cash', note: data.note || '', file: data.file || '', auto: !!data.auto });
      if (['in', 'out', 'count', 'sale'].indexOf(kind) > -1) SHEET.lines.push(blankLine());
      var ov = document.createElement('div');
      ov.className = 'bk-ov'; ov.innerHTML = '<div class="bk-sheet" role="dialog" aria-modal="true" aria-labelledby="bkSheetT"></div>';
      document.body.appendChild(ov); document.documentElement.classList.add('is-locked');
      SHEET.el = ov;
      ov.addEventListener('click', onSheetClick); ov.addEventListener('input', onSheetInput); ov.addEventListener('change', onSheetChange);
      ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
      renderSheet(true);
    }, A.apiFail);
  }
  function blankLine() { return { id: '', key: '', qty: 1, cost: '', price: '', actual: '' }; }
  function sheetDirty() { var s = SHEET; return s && (s.lines.some(function (l) { return l.id; }) || (s.amount && !s.edit) || s.note); }
  function closeSheet(force) {
    if (!SHEET) return;
    var go = function () { SHEET.el.remove(); document.documentElement.classList.remove('is-locked'); SHEET = null; };
    if (force || !sheetDirty()) return go();
    A.confirmDialog({ title: 'Bỏ phiếu đang nhập?', body: 'Thông tin vừa nhập chưa được lưu.', ok: 'Bỏ phiếu', cancel: 'Nhập tiếp' }).then(function (ok) { if (ok) go(); });
  }
  function seg(name, opts, cur) {
    return '<div class="bk-seg" role="group">' + Object.keys(opts).map(function (k) {
      return '<button type="button" class="' + (k === cur ? 'on' : '') + '" data-bk-seg="' + name + '" data-v="' + esc(k) + '" aria-pressed="' + (k === cur) + '">' + esc(opts[k]) + '</button>';
    }).join('') + '</div>';
  }
  function moneyIn(name, v, ph, extra) {
    return '<input class="bk-money" type="text" inputmode="numeric" autocomplete="off" data-bk="' + name + '" value="' + (v ? num(v) : '') + '" placeholder="' + esc(ph || '0') + '"' + (extra || '') + '>';
  }
  function prodOptions(cur, kind) {
    var cats = A.categories(), list = PRODS.products, groups = cats.map(function (c) { return [c.name && c.name.vi || c.id, list.filter(function (p) { return p.cat === c.id; })]; });
    var rest = list.filter(function (p) { return !cats.some(function (c) { return c.id === p.cat; }); });
    if (rest.length) groups.push(['Khác', rest]);
    return '<option value="">— Chọn sản phẩm —</option>' + groups.filter(function (g) { return g[1].length; }).map(function (g) {
      return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (p) {
        var off = (kind === 'out' || kind === 'sale') && p.stock <= 0;
        return '<option value="' + esc(p.id) + '"' + (p.id === cur ? ' selected' : '') + (off && p.id !== cur ? ' disabled' : '') + '>' + esc(p.name + ' · tồn ' + p.stock + (p.visible ? '' : ' · ẩn')) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  // giá niêm yết của dòng: giá bán + phần cộng thêm theo size (Quản trị → Sản phẩm → Giá theo size)
  function lp(p, l) {
    if (!p) return 0;
    var i = l && l.key ? l.key.lastIndexOf('::') : -1, size = i > -1 ? l.key.slice(0, i) : p.sizes[0];
    var add = p.sizeAdd && Object.prototype.hasOwnProperty.call(p.sizeAdd, size) ? Number(p.sizeAdd[size]) || 0 : 0;
    return p.price + add;
  }
  function haveOf(p, key) { return p.stockBy ? Number(p.stockBy[key]) || 0 : p.stock; }
  function lineHtml(l, i, kind) {
    var p = l.id ? pById(l.id) : null, adm = PRODS.admin;
    var v = p && p.stockBy ? '<label class="bk-l-var"><span class="sr">Size / màu</span><select data-bk-l="key" data-i="' + i + '"><option value="">— Size / màu —</option>' +
      Object.keys(p.stockBy).map(function (k) { return '<option value="' + esc(k) + '"' + (k === l.key ? ' selected' : '') + '>' + esc(vlabel(p, k) + ' · tồn ' + p.stockBy[k]) + '</option>'; }).join('') + '</select></label>' : '';
    var have = p && (!p.stockBy || l.key) ? haveOf(p, l.key) : null;
    var qtyName = kind === 'count' ? 'actual' : 'qty';
    var qty = '<label class="bk-l-qty"><span class="bk-l-k">' + (kind === 'count' ? 'Đếm thực tế' : 'SL') + '</span><input type="number" min="' + (kind === 'count' ? 0 : 1) + '" max="99999" inputmode="numeric" data-bk-l="' + qtyName + '" data-i="' + i + '" value="' + esc(l[qtyName]) + '"></label>';
    var price = '', total = 0, info = [];
    if (kind === 'in' && SHEET.reason !== 'return') {
      price = '<label class="bk-l-price"><span class="bk-l-k">Giá nhập / cái</span>' + moneyIn('l-cost', l.cost, p && p.cost ? num(p.cost) : '0', ' data-i="' + i + '"') + '</label>';
      total = digits(l.cost) * (Number(l.qty) || 0);
    } else if (kind === 'sale') {
      price = '<label class="bk-l-price"><span class="bk-l-k">Giá bán / cái</span>' + moneyIn('l-price', l.price !== '' ? l.price : p ? lp(p, l) : '', '0', ' data-i="' + i + '"') + '</label>';
      total = (l.price !== '' ? digits(l.price) : p ? lp(p, l) : 0) * (Number(l.qty) || 0);
    } else if (p && adm) total = (p.cost || 0) * (kind === 'count' ? (l.actual === '' ? 0 : Number(l.actual) - (have || 0)) : Number(l.qty) || 0);
    if (p) {
      if (have != null) info.push('Tồn hiện tại <b>' + have + '</b>');
      if (kind === 'count' && have != null && l.actual !== '') { var d = Number(l.actual) - have; info.push(d === 0 ? 'Khớp' : d > 0 ? '<b>Dư +' + d + '</b>' : '<b class="bk-neg">Thiếu ' + (-d) + '</b>'); }
      if ((kind === 'out' || kind === 'sale') && have != null && Number(l.qty) > have) info.push('<b class="bk-neg">Không đủ hàng</b>');
      if (adm && p.cost) info.push('Giá vốn ' + money(p.cost));
      if (adm && !p.cost && kind !== 'in') info.push('<span class="bk-warn">Chưa có giá vốn</span>');
      if (kind === 'sale' && l.price !== '' && digits(l.price) !== lp(p, l)) info.push('Giá niêm yết ' + money(lp(p, l)));
      if (kind === 'in' && SHEET.reason === 'purchase' && adm && digits(l.cost) && p.cost && p.stock > 0) {
        var nc = Math.round((p.stock * p.cost + (Number(l.qty) || 0) * digits(l.cost)) / (p.stock + (Number(l.qty) || 0)));
        info.push('Giá vốn mới ≈ <b>' + money(nc) + '</b>');
      }
    }
    var showTotal = kind === 'in' && SHEET.reason !== 'return' || kind === 'sale' || adm;
    return '<li class="bk-line">' +
      '<span class="bk-line__img">' + thumb(p) + '</span>' +
      '<div class="bk-line__main"><div class="bk-line__row">' +
        '<label class="bk-l-prod"><span class="sr">Sản phẩm</span><select data-bk-l="id" data-i="' + i + '">' + prodOptions(l.id, kind) + '</select></label>' + v + qty + price +
        (showTotal && p ? '<span class="bk-l-total">' + (kind === 'count' && total < 0 ? money(total) : money(Math.abs(total))) + '</span>' : '') +
        '<button type="button" class="bk-l-del" data-bk-del="' + i + '" aria-label="Bỏ dòng" title="Bỏ dòng">' + ICO.x + '</button></div>' +
        (info.length ? '<p class="bk-line__info">' + info.join(' <i>·</i> ') + '</p>' : '') +
      '</div></li>';
  }
  function sumLines(kind) {
    var s = 0, cogs = 0, units = 0, loss = 0;
    SHEET.lines.forEach(function (l) {
      var p = l.id && pById(l.id); if (!p) return;
      var q = Number(l.qty) || 0;
      if (kind === 'in') s += digits(l.cost) * q;
      if (kind === 'sale') s += (l.price !== '' ? digits(l.price) : lp(p, l)) * q;
      if (kind === 'out') s += (p.cost || 0) * q;
      if (kind === 'count' && l.actual !== '' && (!p.stockBy || l.key)) { var d = Number(l.actual) - haveOf(p, l.key); if (d < 0) loss += -d * (p.cost || 0); }
      cogs += (p.cost || 0) * q; units += q;
    });
    return { s: s, cogs: cogs, units: units, loss: loss };
  }
  function renderSheet(first) {
    var s = SHEET, k = s.kind, adm = PRODS.admin, h = '';
    var head = '<header class="bk-sheet__head"><span class="bk-sheet__ico">' + (ICO[k === 'expense' ? 'exp' : k === 'income' ? 'inc' : k]) + '</span><div><p class="eyebrow">' +
      (k === 'expense' || k === 'income' ? 'Sổ thu chi' : k === 'sale' ? 'Bán hàng' : 'Phiếu kho') + '</p><h2 id="bkSheetT">' + esc(s.edit ? (k === 'income' ? 'Sửa khoản thu' : 'Sửa chi phí') : SHEET_T[k]) + '</h2></div>' +
      '<button type="button" class="btn btn--quiet btn--icon" data-bk-close aria-label="Đóng">' + ICO.x + '</button></header>';
    h += '<div class="bk-sheet__body">';
    if (k === 'in') h += field('Loại nhập', seg('reason', META.moveIn, s.reason), s.reason === 'purchase' ? 'Hàng mua về: giá vốn tự tính lại theo bình quân gia quyền.' : s.reason === 'return' ? 'Khách trả / hàng quay về kho: không đổi giá vốn, không ghi tiền.' : 'Số hàng có sẵn khi bắt đầu dùng sổ — nhập kèm giá vốn để báo cáo lãi đúng.');
    if (k === 'out') h += field('Lý do xuất', seg('reason', META.moveOut, s.reason), 'Giá trị hàng (theo giá vốn) tự ghi vào chi phí — không phải tiền chi ra.');
    if (k === 'sale') h += field('Bán ở đâu', seg('channel', { walkin: 'Tại cửa hàng', event: 'Sự kiện', agent: 'Đại lý', facebook: 'Facebook', zalo: 'Zalo', phone: 'Điện thoại', other: 'Khác' }, s.channel));
    if (k === 'expense' || k === 'income') {
      var cats = k === 'income' ? META.income : META.expense, list = Object.keys(cats).filter(function (c) { return k === 'income' || (c !== 'purchase' && META.nonCash.indexOf(c) < 0) || c === s.cat; });
      if (s.auto) h += '<p class="bk-note">Dòng này tự ghi từ phiếu kho — chỉ sửa được thông tin hóa đơn và ghi chú. Muốn đổi số tiền: hủy phiếu ở Kho hàng → Lịch sử và lập lại.</p>';
      h += '<div class="bk-amount"><label><span class="field__label">Số tiền</span>' + moneyIn('amount', s.amount, '0', s.auto ? ' disabled' : ' autofocus') + '<i>₫</i></label><p class="field__hint" data-bk-words></p></div>';
      h += field(k === 'income' ? 'Loại thu' : 'Loại chi phí', '<div class="bk-cats">' + list.map(function (c) {
        return '<button type="button" class="bk-cat' + (c === s.cat ? ' on' : '') + '" data-bk-seg="cat" data-v="' + c + '"' + (s.auto ? ' disabled' : '') + '>' + esc(cats[c]) + '</button>';
      }).join('') + '</div>', k === 'expense' ? 'Nhập hàng, hàng mẫu cho đại lý, hàng tặng, hàng hỏng: ghi qua Kho hàng để tồn kho và giá vốn khớp.' : '');
    }
    h += '<div class="bk-grid2">' + field(k === 'sale' ? 'Ngày bán' : k === 'expense' || k === 'income' ? 'Ngày chứng từ' : 'Ngày', '<input type="date" data-bk="date" max="' + META.today + '" value="' + esc(s.date) + '"' + (s.auto ? ' disabled' : '') + '>');
    if (k === 'sale') h += field('Khách (không bắt buộc)', '<input type="text" data-bk="cname" maxlength="80" placeholder="Khách lẻ" value="' + esc(s.cname) + '">') + '</div><div class="bk-grid2">' +
      field('SĐT khách', '<input type="tel" data-bk="cphone" maxlength="20" placeholder="—" value="' + esc(s.cphone) + '">') + field('Thanh toán', seg('pay', { cash: 'Tiền mặt', bank: 'Chuyển khoản', momo: 'MoMo' }, s.pay));
    else if (k === 'in' || k === 'out' || k === 'expense' || k === 'income') h += field(k === 'in' ? 'Nhà cung cấp' : k === 'out' ? 'Người nhận / đại lý' : k === 'income' ? 'Thu từ ai' : 'Chi cho ai / nhà cung cấp',
      '<input type="text" data-bk="vendor" maxlength="120" value="' + esc(s.vendor) + '" placeholder="' + (k === 'out' ? 'VD: Đại lý Quận 1, KOL…' : 'VD: Xưởng may A') + '"' + (s.auto ? ' disabled' : '') + '>');
    h += '</div>';
    if (k === 'in' || k === 'out' || k === 'count' || k === 'sale') {
      h += '<div class="bk-lines"><p class="field__label">' + (k === 'count' ? 'Sản phẩm kiểm kê' : 'Sản phẩm') + '</p><ul>' + s.lines.map(function (l, i) { return lineHtml(l, i, k); }).join('') + '</ul>' +
        '<div class="bk-lines__add"><button type="button" class="btn btn--line btn--sm" data-bk-add>' + ICO.plus + '<span>Thêm dòng</span></button>' +
        (k === 'count' ? '<button type="button" class="btn btn--quiet btn--sm" data-bk-addall>Đếm toàn bộ kho</button>' : '') + '</div></div>';
    }
    if (k === 'sale') h += '<div class="bk-grid2">' + field('Giảm giá cả đơn', moneyIn('discount', s.discount, '0')) + '<span></span></div>';
    if (k === 'in' && s.reason === 'purchase' || k === 'expense' || k === 'income') {
      h += '<div class="bk-inv' + (s.invoice ? ' on' : '') + '">' +
        '<div class="bk-inv__top">' + field('Chứng từ', seg('invoice', { '1': 'Có hóa đơn', '0': 'Không hóa đơn' }, s.invoice ? '1' : '0')) +
        (k !== 'income' ? field('Trả bằng', seg('method', META.methods, s.method)) : field('Nhận qua', seg('method', META.methods, s.method))) + '</div>' +
        (s.invoice ? '<div class="bk-grid2">' + field('Số hóa đơn', '<input type="text" data-bk="invoiceNo" maxlength="60" value="' + esc(s.invoiceNo) + '" placeholder="VD: 0001234">') +
          field('Ảnh / PDF hóa đơn', s.file ? '<span class="bk-file"><a href="' + esc(s.file) + '" target="_blank" rel="noopener">' + ICO.clip + 'Xem file</a><button type="button" class="btn btn--quiet btn--sm" data-bk-unfile>Bỏ</button></span>'
            : '<label class="btn btn--line btn--sm bk-up">' + ICO.clip + '<span>Đính kèm</span><input type="file" accept="image/*,application/pdf" data-bk-file hidden></label>') + '</div>' : '') + '</div>';
      if (k === 'in') h += '<label class="check set-switch bk-rec"><input type="checkbox" data-bk="record"' + (s.record ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>Ghi tiền nhập hàng vào sổ thu chi <small>(tắt nếu đã ghi riêng)</small></span></label>';
    }
    h += field('Ghi chú', '<textarea data-bk="note" rows="2" maxlength="500" placeholder="' + (k === 'out' ? 'VD: mẫu trưng bày quầy đại lý' : 'Không bắt buộc') + '">' + esc(s.note) + '</textarea>');
    h += '<p class="form-msg" data-bk-msg role="alert" hidden></p></div>';
    // tổng kết + nút lưu
    var sum = sumLines(k), foot = '';
    if (k === 'in') foot = s.reason === 'return' ? '<b>' + sum.units + '</b> cái vào kho' : 'Tổng tiền hàng <b>' + money(sum.s) + '</b>';
    if (k === 'out') foot = '<b>' + sum.units + '</b> cái' + (adm ? ' · chi phí theo giá vốn <b>' + money(sum.s) + '</b>' : '');
    if (k === 'count') foot = adm && sum.loss ? 'Hao hụt ghi chi phí <b>' + money(sum.loss) + '</b>' : 'Tồn kho sẽ đặt theo số đếm';
    if (k === 'sale') { var tot = Math.max(0, sum.s - digits(s.discount)); foot = 'Khách trả <b>' + money(tot) + '</b>' + (adm ? '<small>Giá vốn ' + money(sum.cogs) + ' · Lãi gộp <b class="' + (tot - sum.cogs < 0 ? 'bk-neg' : '') + '">' + money(tot - sum.cogs) + '</b></small>' : ''); }
    if (k === 'expense' || k === 'income') foot = (k === 'income' ? 'Thu ' : 'Chi ') + '<b>' + money(s.amount) + '</b>' + (s.invoice ? ' · có hóa đơn' : ' · không hóa đơn');
    var label = { in: 'Lưu phiếu nhập', out: 'Lưu phiếu xuất', count: 'Lưu kiểm kê', sale: 'Ghi đơn bán', expense: s.edit ? 'Lưu thay đổi' : 'Ghi chi phí', income: s.edit ? 'Lưu thay đổi' : 'Ghi khoản thu' }[k];
    var footer = '<footer class="bk-sheet__foot"><p class="bk-sum">' + foot + '</p><div><button type="button" class="btn btn--quiet" data-bk-close>Hủy</button>' +
      '<button type="button" class="btn btn--primary" data-bk-save>' + esc(label) + '</button></div></footer>';
    var box = s.el.querySelector('.bk-sheet'), focus = document.activeElement, fk = focus && focus.closest && focus.closest('.bk-sheet') ? [focus.getAttribute('data-bk') || focus.getAttribute('data-bk-l'), focus.getAttribute('data-i'), focus.selectionStart] : null;
    box.innerHTML = head + h + footer;
    if (first) { var af = box.querySelector('[autofocus]') || box.querySelector('[data-bk-l="id"]'); if (af) af.focus(); }
    else if (fk && fk[0]) {
      var sel = '[data-bk="' + fk[0] + '"],[data-bk-l="' + fk[0] + '"]' , cand = [].slice.call(box.querySelectorAll(sel)).filter(function (x) { return x.getAttribute('data-i') === fk[1]; })[0] || box.querySelector(sel);
      if (cand) { cand.focus(); try { if (fk[2] != null && cand.type === 'text') cand.setSelectionRange(cand.value.length, cand.value.length); } catch (e) { /* bỏ qua */ } }
    }
    words();
  }
  function words() {
    var w = SHEET && SHEET.el.querySelector('[data-bk-words]'); if (!w) return;
    var n = SHEET.amount; w.textContent = n >= 1e6 ? '≈ ' + (Math.round(n / 1e5) / 10).toLocaleString('vi-VN') + ' triệu đồng' : n >= 1e3 ? '≈ ' + Math.round(n / 1e3).toLocaleString('vi-VN') + ' nghìn đồng' : '';
  }
  function field(label, inner, hint) { return '<div class="field"><span class="field__label">' + esc(label) + '</span>' + inner + (hint ? '<p class="field__hint">' + esc(hint) + '</p>' : '') + '</div>'; }
  function fmtMoneyInput(t) { var n = digits(t.value); t.value = n ? num(n) : ''; return n; }
  function onSheetInput(e) {
    var t = e.target, s = SHEET, k = t.getAttribute('data-bk'), lk = t.getAttribute('data-bk-l'), i = Number(t.getAttribute('data-i'));
    if (k === 'amount') { s.amount = fmtMoneyInput(t); words(); return softFoot(); }
    if (k === 'discount') { s.discount = fmtMoneyInput(t); return softFoot(); }
    if (k === 'l-cost') { s.lines[i].cost = fmtMoneyInput(t) || ''; return renderSheet(); }
    if (k === 'l-price') { s.lines[i].price = t.value === '' ? '' : fmtMoneyInput(t); return renderSheet(); }
    if (k && ['vendor', 'note', 'invoiceNo', 'cname', 'cphone'].indexOf(k) > -1) { s[k] = t.value; return; }
    if (lk === 'qty' || lk === 'actual') { s.lines[i][lk] = t.value === '' ? '' : Math.max(0, parseInt(t.value, 10) || 0); return renderSheet(); }
  }
  function softFoot() { renderSheet(); }
  function onSheetChange(e) {
    var t = e.target, s = SHEET, lk = t.getAttribute('data-bk-l'), i = Number(t.getAttribute('data-i'));
    if (lk === 'id') { s.lines[i] = Object.assign(blankLine(), { id: t.value, qty: s.lines[i].qty || 1 }); var p = pById(t.value); if (p && p.stockBy) { var ks = Object.keys(p.stockBy); if (ks.length === 1) s.lines[i].key = ks[0]; } if (s.kind === 'in' && p && p.cost && PRODS.admin) s.lines[i].cost = p.cost; if (i === s.lines.length - 1 && t.value) s.lines.push(blankLine()); return renderSheet(); }
    if (lk === 'key') { s.lines[i].key = t.value; return renderSheet(); }
    var k = t.getAttribute('data-bk');
    if (k === 'date') { s.date = t.value || META.today; return; }
    if (k === 'record') { s.record = t.checked; return; }
    if (t.hasAttribute('data-bk-file') && t.files && t.files[0]) {
      var f = t.files[0];
      if (f.size > 15 * 1024 * 1024) return A.toast('File tối đa 15MB.', 'err');
      A.toast('Đang tải file…');
      A.uploadRaw(f).then(function (d) { s.file = d.url; renderSheet(); A.toast('Đã đính kèm hóa đơn.'); }, function (er) { A.toast(er.message, 'err'); });
    }
  }
  function onSheetClick(e) {
    var s = SHEET, t = e.target;
    if (t === s.el) return closeSheet();
    var b = t.closest('button'); if (!b) return;
    if (b.hasAttribute('data-bk-close')) return closeSheet();
    if (b.hasAttribute('data-bk-seg')) {
      var name = b.getAttribute('data-bk-seg'), v = b.getAttribute('data-v');
      if (name === 'invoice') s.invoice = v === '1'; else s[name] = v;
      if (name === 'reason' && s.kind === 'in' && v === 'return') s.lines.forEach(function (l) { l.cost = ''; });
      return renderSheet();
    }
    if (b.hasAttribute('data-bk-add')) { s.lines.push(blankLine()); renderSheet(); var sels = s.el.querySelectorAll('[data-bk-l="id"]'); if (sels.length) sels[sels.length - 1].focus(); return; }
    if (b.hasAttribute('data-bk-addall')) {
      s.lines = [];
      PRODS.products.forEach(function (p) { if (p.stockBy) Object.keys(p.stockBy).forEach(function (k) { s.lines.push({ id: p.id, key: k, actual: '', qty: 0, cost: '', price: '' }); }); else s.lines.push({ id: p.id, key: '', actual: '', qty: 0, cost: '', price: '' }); });
      return renderSheet();
    }
    if (b.hasAttribute('data-bk-del')) { s.lines.splice(Number(b.getAttribute('data-bk-del')), 1); if (!s.lines.length) s.lines.push(blankLine()); return renderSheet(); }
    if (b.hasAttribute('data-bk-unfile')) { s.file = ''; return renderSheet(); }
    if (b.hasAttribute('data-bk-save')) return saveSheet(b);
  }
  function saveSheet(btn) {
    var s = SHEET, k = s.kind, msg = s.el.querySelector('[data-bk-msg]'), bad = function (m) { A.setMsg(msg, m, 'err'); return false; };
    var lines = s.lines.filter(function (l) { return l.id; }), body, url, method = 'POST';
    if (['in', 'out', 'count', 'sale'].indexOf(k) > -1) {
      if (k === 'count') lines = lines.filter(function (l) { return l.actual !== ''; });
      if (!lines.length) return bad(k === 'count' ? 'Nhập số đếm thực tế cho ít nhất 1 sản phẩm.' : 'Chọn ít nhất 1 sản phẩm.');
      var nov = lines.filter(function (l) { var p = pById(l.id); return p.stockBy && !l.key; })[0];
      if (nov) return bad('Chọn size / màu cho “' + pById(nov.id).name + '”.');
      if (k === 'in' && s.reason === 'purchase' && lines.some(function (l) { return !digits(l.cost); })) return bad('Nhập giá nhập cho từng sản phẩm (để tính giá vốn).');
      if ((k === 'out' || k === 'sale') && lines.some(function (l) { return Number(l.qty) > haveOf(pById(l.id), l.key); })) return bad('Có sản phẩm không đủ hàng trong kho — nhập kho trước hoặc bớt số lượng.');
    }
    if (k === 'sale') {
      url = '/admin/books/sale';
      body = { date: s.date, channel: s.channel, pay: s.pay, discount: digits(s.discount), note: s.note, customer: { name: s.cname, phone: s.cphone },
        items: lines.map(function (l) { var p = pById(l.id), i = l.key.lastIndexOf('::'); return { id: l.id, qty: l.qty, price: l.price !== '' ? digits(l.price) : lp(p, l), size: l.key ? l.key.slice(0, i) : p.sizes[0], color: l.key ? l.key.slice(i + 2) : p.colors[0][0] }; }) };
    } else if (k === 'in' || k === 'out' || k === 'count') {
      url = '/admin/stock/moves';
      body = { type: k, reason: s.reason, date: s.date, vendor: s.vendor, note: s.note, invoice: s.invoice, invoiceNo: s.invoiceNo, method: s.method, record: s.record,
        lines: lines.map(function (l) { return { id: l.id, key: l.key, qty: l.qty, actual: l.actual, cost: k === 'in' && s.reason !== 'return' ? digits(l.cost) : undefined }; }) };
    } else {
      if (!s.amount) return bad('Nhập số tiền.');
      if (!s.cat) return bad('Chọn loại ' + (k === 'income' ? 'thu.' : 'chi phí.'));
      url = '/admin/books/entries' + (s.edit ? '/' + s.edit.id : ''); method = s.edit ? 'PUT' : 'POST';
      body = { kind: k, cat: s.cat, amount: s.amount, date: s.date, invoice: s.invoice, invoiceNo: s.invoice ? s.invoiceNo : '', vendor: s.vendor, method: s.method, note: s.note, file: s.invoice ? s.file : '' };
    }
    A.setBusy(btn, true);
    A.api(url, { method: method, body: body }).then(function (r) {
      var after = s.after;
      closeSheet(true);
      A.toast(k === 'sale' ? 'Đã ghi đơn bán ' + r.code + ' · ' + money(r.total) + ' — đã trừ kho' : k === 'expense' || k === 'income' ? 'Đã ghi vào sổ thu chi.' : 'Đã lưu phiếu ' + r.code + '.');
      PRODS = null;
      if (k === 'sale') A.refreshData && A.refreshData(false);
      if (after) after(r);
    }, function (e) { A.setBusy(btn, false); A.setMsg(msg, e.message, 'err'); if (e.status === 401 || e.status === 403) A.apiFail(e); });
  }

  /* ══════════ #/stock — Kho hàng ══════════ */
  var K = { tab: 'list', q: '', f: 'all', h: null, hp: '30', hid: '', from: '', to: '', err: '' };
  function stockMount(main) {
    main.innerHTML = A.pageHead('Kho hàng', { eyebrow: 'Kho & kế toán', count: false, actions:
      '<button type="button" class="btn btn--line" data-bk-open="in">' + ICO.in + '<span>Nhập hàng</span></button>' +
      '<button type="button" class="btn btn--line" data-bk-open="out">' + ICO.out + '<span>Xuất kho</span></button>' +
      '<button type="button" class="btn btn--line" data-bk-open="count">' + ICO.count + '<span>Kiểm kê</span></button>' +
      '<button type="button" class="btn btn--primary" data-bk-open="sale">' + ICO.sale + '<span>Bán offline</span></button>' }) +
      '<div data-k-body>' + A.loadingHtml('Đang tải kho…') + '</div>';
    if (!main._bk) {
      main._bk = 1;
      main.addEventListener('click', function (e) { var b = e.target.closest('[data-bk-open]'); if (b && main.contains(b)) openSheet(b.getAttribute('data-bk-open'), null, function () { stockLoad(main); }); });
    }
    stockBind(main);
    stockLoad(main);
  }
  function stockLoad(main) {
    K.err = '';
    return loadProds().then(function () { K.h = null; stockRender(main); if (K.tab === 'hist') histLoad(main); }, function (e) { K.err = e.message; stockRender(main); A.apiFail(e); });
  }
  function stockBind(main) {
    if (main._bks) return; main._bks = 1;
    main.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !main.contains(b)) return;
      if (b.hasAttribute('data-k-tab')) { K.tab = b.getAttribute('data-k-tab'); stockRender(main); if (K.tab === 'hist' && !K.h) histLoad(main); return; }
      if (b.hasAttribute('data-k-f')) { K.f = b.getAttribute('data-k-f'); return stockRender(main); }
      if (b.hasAttribute('data-k-hp')) { K.hp = b.getAttribute('data-k-hp'); if (K.hp !== 'custom') histLoad(main); else stockRender(main); return; }
      if (b.hasAttribute('data-k-hist')) { K.tab = 'hist'; K.hid = b.getAttribute('data-k-hist'); histLoad(main); return; }
      if (b.hasAttribute('data-k-void')) return voidMove(main, b.getAttribute('data-k-void'), b.getAttribute('data-code'));
      if (b.hasAttribute('data-k-csv')) return histCsv();
      if (b.hasAttribute('data-k-cost')) return editCost(main, b.getAttribute('data-k-cost'));
      if (b.hasAttribute('data-retry')) return stockLoad(main);
    });
    main.addEventListener('input', function (e) { if (e.target.hasAttribute('data-k-q')) { K.q = e.target.value; stockRender(main, true); } });
    main.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-k-hid')) { K.hid = t.value; histLoad(main); }
      if (t.hasAttribute('data-k-from')) { K.from = t.value; if (K.from && K.to) histLoad(main); }
      if (t.hasAttribute('data-k-to')) { K.to = t.value; if (K.from && K.to) histLoad(main); }
    });
  }
  function editCost(main, id) {
    var p = pById(id); if (!p) return;
    var v = window.prompt('Giá vốn 1 cái của “' + p.name + '” (₫)\nDùng khi chưa có phiếu nhập. Về sau mỗi lần nhập mua, giá vốn tự tính lại theo bình quân.', p.cost ? String(p.cost) : '');
    if (v == null) return;
    A.api('/admin/stock/cost', { method: 'PUT', body: { id: id, cost: digits(v) } }).then(function () { A.toast('Đã lưu giá vốn.'); stockLoad(main); }, A.apiFail);
  }
  function stockRender(main, keepFocus) {
    var box = main.querySelector('[data-k-body]'); if (!box) return;
    if (K.err) { box.innerHTML = A.errorHtml(K.err); return; }
    if (!PRODS) return;
    var d = PRODS, adm = d.admin, list = d.products;
    var units = list.reduce(function (s, p) { return s + p.stock; }, 0), value = list.reduce(function (s, p) { return s + (p.value || 0); }, 0);
    var out = list.filter(function (p) { return p.stock <= 0; }), low = list.filter(function (p) { return p.stock > 0 && p.low; }), nocost = list.filter(function (p) { return p.stock > 0 && !p.cost; });
    var kpi = '<div class="bk-kpis bk-kpis--4">' +
      kp('Tổng tồn kho', num(units) + ' <small>cái</small>', list.length + ' sản phẩm') +
      (adm ? kp('Giá trị tồn (giá vốn)', money(value), nocost.length ? nocost.length + ' SP chưa có giá vốn' : 'Đủ giá vốn', nocost.length ? 'warn' : '') : '') +
      kp('Sắp hết', String(low.length), 'Tồn ≤ ' + d.lowStock, low.length ? 'warn' : '') +
      kp('Hết hàng', String(out.length), out.length ? out.slice(0, 2).map(function (p) { return p.name; }).join(', ') + (out.length > 2 ? '…' : '') : 'Không có', out.length ? 'bad' : '') + '</div>';
    var tabs = '<div class="bk-tabs" role="tablist"><button type="button" role="tab" data-k-tab="list" class="' + (K.tab === 'list' ? 'on' : '') + '">Tồn kho</button>' +
      '<button type="button" role="tab" data-k-tab="hist" class="' + (K.tab === 'hist' ? 'on' : '') + '">Lịch sử nhập · xuất</button></div>';
    var body = K.tab === 'list' ? stockTable(list, adm, low, out, nocost) : histHtml();
    if (keepFocus) { var tb = box.querySelector('[data-k-table]'); if (tb && K.tab === 'list') { tb.outerHTML = stockRows(list, adm); labelize(box); return; } }
    box.innerHTML = kpi + tabs + body;
    labelize(box);
  }
  function kp(label, val, sub, tone) { return '<div class="bk-kpi' + (tone ? ' is-' + tone : '') + '"><p>' + esc(label) + '</p><strong>' + val + '</strong>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'; }
  function stockTable(list, adm, low, out, nocost) {
    var F = { all: 'Tất cả · ' + list.length, low: 'Sắp hết · ' + low.length, out: 'Hết hàng · ' + out.length };
    if (adm) F.nocost = 'Chưa giá vốn · ' + nocost.length;
    return '<div class="toolbar bk-tool"><div class="chips">' + Object.keys(F).map(function (k) { return '<button type="button" class="chip' + (K.f === k ? ' is-active' : '') + '" data-k-f="' + k + '">' + esc(F[k]) + '</button>'; }).join('') + '</div>' +
      '<label class="search"><span class="sr">Tìm</span><input type="search" data-k-q placeholder="Tìm sản phẩm…" value="' + esc(K.q) + '"></label></div>' + stockRows(list, adm);
  }
  function stockRows(list, adm) {
    var q = A.norm ? A.norm(K.q) : K.q.toLowerCase();
    var rows = list.filter(function (p) {
      if (K.f === 'low' && !(p.stock > 0 && p.low)) return false;
      if (K.f === 'out' && p.stock > 0) return false;
      if (K.f === 'nocost' && !(p.stock > 0 && !p.cost)) return false;
      return !q || (A.norm ? A.norm(p.name) : p.name.toLowerCase()).indexOf(q) > -1;
    });
    if (!rows.length) return '<div data-k-table>' + A.emptyHtml('Không có sản phẩm nào khớp.') + '</div>';
    return '<div class="table-wrap" data-k-table><table class="tbl bk-stock"><thead><tr><th>Sản phẩm</th><th>Theo size / màu</th><th class="c-num">Tồn</th>' +
      (adm ? '<th class="c-money">Giá vốn</th><th class="c-money">Giá trị tồn</th>' : '') + '<th class="c-money">Giá bán</th>' + (adm ? '<th class="c-num">Biên lãi</th>' : '') + '<th></th></tr></thead><tbody>' +
      rows.map(function (p) {
        var vars = p.stockBy ? Object.keys(p.stockBy).map(function (k) { var n = p.stockBy[k]; return '<span class="bk-v' + (n <= 0 ? ' is-out' : '') + '">' + esc(vlabel(p, k)) + ' <b>' + n + '</b></span>'; }).join('') : '<span class="bk-muted">—</span>';
        var mg = adm && p.cost && p.price ? Math.round((p.price - p.cost) / p.price * 100) : null;
        return '<tr><td><span class="bk-prod">' + thumb(p) + '<span><b>' + esc(p.name) + '</b><small>' + esc(A.catName ? A.catName(p.cat) : p.cat) + (p.visible ? '' : ' · đang ẩn') + '</small></span></span></td>' +
          '<td class="bk-vars">' + vars + '</td>' +
          '<td class="c-num"><span class="bk-qty' + (p.stock <= 0 ? ' is-out' : p.low ? ' is-low' : '') + '">' + num(p.stock) + '</span></td>' +
          (adm ? '<td class="c-money"><button type="button" class="bk-costbtn' + (p.cost ? '' : ' is-empty') + '" data-k-cost="' + esc(p.id) + '" title="Sửa giá vốn">' + (p.cost ? money(p.cost) : 'Nhập giá vốn') + '</button></td><td class="c-money">' + (p.value ? money(p.value) : '—') + '</td>' : '') +
          '<td class="c-money">' + money(p.price) + '</td>' + (adm ? '<td class="c-num">' + (mg == null ? '—' : '<span class="' + (mg < 0 ? 'bk-neg' : '') + '">' + mg + '%</span>') + '</td>' : '') +
          '<td class="c-act"><button type="button" class="btn btn--quiet btn--sm" data-k-hist="' + esc(p.id) + '">Lịch sử</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  var KIND = { in: ['Nhập', 'in'], out: ['Xuất', 'out'], count: ['Kiểm kê', 'count'], sale: ['Bán', 'sale'] };
  function histRange() {
    var t = vnToday();
    if (K.hp === 'custom') return { from: K.from || t, to: K.to || t };
    if (K.hp === 'month') return { from: t.slice(0, 8) + '01', to: t };
    var n = Number(K.hp) || 30; return { from: new Date(Date.parse(t) - (n - 1) * 864e5).toISOString().slice(0, 10), to: t };
  }
  function histLoad(main) {
    var r = histRange(); K.h = 'loading'; stockRender(main);
    A.api('/admin/stock/history?from=' + r.from + '&to=' + r.to + (K.hid ? '&id=' + encodeURIComponent(K.hid) : '')).then(function (d) { K.h = d; stockRender(main); }, function (e) { K.h = { err: e.message }; stockRender(main); A.apiFail(e); });
  }
  function reasonText(r) {
    if (r.kind === 'sale') return r.reason === 'offline' ? 'Bán offline' : 'Đơn web';
    if (r.kind === 'count') return 'Kiểm kê';
    return (r.kind === 'in' ? META && META.moveIn : META && META.moveOut || {})[r.reason] || r.reason;
  }
  function histHtml() {
    var adm = PRODS.admin, P = { '7': '7 ngày', '30': '30 ngày', month: 'Tháng này', '90': '90 ngày', custom: 'Tùy chọn' };
    var h = '<div class="toolbar bk-tool"><div class="chips">' + Object.keys(P).map(function (k) { return '<button type="button" class="chip' + (K.hp === k ? ' is-active' : '') + '" data-k-hp="' + k + '">' + P[k] + '</button>'; }).join('') + '</div>' +
      (K.hp === 'custom' ? '<span class="bk-range"><input type="date" data-k-from value="' + esc(K.from) + '" max="' + vnToday() + '"> → <input type="date" data-k-to value="' + esc(K.to) + '" max="' + vnToday() + '"></span>' : '') +
      '<label class="bk-sel"><span class="sr">Sản phẩm</span><select data-k-hid><option value="">Tất cả sản phẩm</option>' + PRODS.products.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === K.hid ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="btn btn--line btn--sm" data-k-csv>' + ICO.dl + '<span>Xuất CSV</span></button></div>';
    if (!K.h || K.h === 'loading') return h + A.loadingHtml('Đang tải lịch sử…');
    if (K.h.err) return h + A.errorHtml(K.h.err);
    var rows = K.h.rows;
    if (!rows.length) return h + A.emptyHtml('Chưa có nhập / xuất nào trong khoảng này.');
    var inQ = 0, outQ = 0; rows.forEach(function (r) { if (r.voided) return; if (r.qty > 0) inQ += r.qty; else outQ -= r.qty; });
    h += '<p class="bk-hsum">' + rows.length + ' dòng · vào kho <b>+' + num(inQ) + '</b> · ra kho <b>−' + num(outQ) + '</b></p>';
    var lastDay = '';
    h += '<div class="table-wrap"><table class="tbl bk-hist"><thead><tr><th>Giờ</th><th>Chứng từ</th><th>Loại</th><th>Sản phẩm</th><th class="c-num">SL</th><th class="c-num">Tồn sau</th>' + (adm ? '<th class="c-money">Giá vốn</th>' : '') + '<th>Ghi chú</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var day = r.date !== lastDay ? '<tr class="bk-day"><td colspan="' + (adm ? 9 : 8) + '">' + dmy(r.date) + '</td></tr>' : ''; lastDay = r.date;
        var kd = KIND[r.kind] || ['', ''];
        return day + '<tr class="' + (r.voided ? 'is-void' : '') + '"><td class="bk-muted">' + (new Date(Number(r.at) + 7 * 3600e3).toISOString().slice(0, 10) === r.date ? hm(r.at) : '—') + '</td><td class="bk-code">' + esc(r.code) + '</td>' +
          '<td><span class="bk-kind is-' + kd[1] + '">' + esc(reasonText(r)) + '</span>' + (r.voided ? ' <span class="tag tag--muted">' + (r.kind === 'sale' ? 'đơn hủy' : 'đã hủy') + '</span>' : '') + '</td>' +
          '<td><b>' + esc(r.name) + '</b>' + (r.label ? '<small class="bk-muted"> · ' + esc(r.label) + '</small>' : '') + '</td>' +
          '<td class="c-num"><b class="' + (r.qty < 0 ? 'bk-neg' : '') + '">' + (r.qty > 0 ? '+' : r.qty < 0 ? '−' : '') + Math.abs(r.qty) + '</b></td>' +
          '<td class="c-num bk-muted">' + (r.after != null ? r.after : '') + '</td>' + (adm ? '<td class="c-money bk-muted">' + (r.cost ? money(r.cost) : '—') + '</td>' : '') +
          '<td class="bk-note-c">' + esc(r.note || '') + (r.by ? '<small class="bk-muted">' + esc(r.by.split('@')[0]) + '</small>' : '') + '</td>' +
          '<td class="c-act">' + (adm && r.kind !== 'sale' && !r.voided ? '<button type="button" class="btn btn--quiet btn--sm" data-k-void="' + esc(r.ref) + '" data-code="' + esc(r.code) + '">Hủy phiếu</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return h;
  }
  function histCsv() {
    if (!K.h || !K.h.rows) return;
    A.csv.download('lich-su-kho', ['Ngày', 'Giờ', 'Chứng từ', 'Loại', 'Sản phẩm', 'Biến thể', 'SL', 'Tồn sau', 'Giá vốn', 'Ghi chú', 'Người ghi', 'Trạng thái'],
      K.h.rows.map(function (r) { return [dmy(r.date), hm(r.at), r.code, reasonText(r), r.name, r.label || '', r.qty, r.after != null ? r.after : '', r.cost || '', r.note || '', r.by || '', r.voided ? 'Đã hủy' : '']; }));
  }
  function voidMove(main, id, code) {
    A.confirmDialog({ title: 'Hủy phiếu ' + code + '?', body: 'Tồn kho trả về như trước khi lập phiếu, dòng chi phí tự ghi (nếu có) bị bỏ khỏi sổ. Phiếu vẫn nằm trong lịch sử (gạch ngang).', ok: 'Hủy phiếu', cancel: 'Giữ phiếu' }).then(function (ok) {
      if (!ok) return;
      A.api('/admin/stock/moves/' + id + '/void', { method: 'POST', body: {} }).then(function () { A.toast('Đã hủy phiếu ' + code + '.'); stockLoad(main); }, function (e) { A.toast(e.message, 'err'); A.apiFail(e); });
    });
  }

  A.register('stock', {
    title: 'Kho hàng', staff: true,
    mount: function (main) { loadMeta().then(function () { stockMount(main); }, function (e) { main.innerHTML = A.errorHtml(e.message); A.apiFail(e); }); },
    update: function (main, manual) { if (manual) stockLoad(main); },
    isDirty: function () { return !!SHEET && sheetDirty(); },
    dirtyText: function () { return 'Phiếu đang nhập chưa được lưu.'; },
    discard: function () { if (SHEET) closeSheet(true); },
    reset: function () { K.h = null; K.tab = 'list'; },
  });

  /* ══════════ #/books — Kế toán nội bộ ══════════ */
  var UNITS = { day: 'Ngày', week: 'Tuần', month: 'Tháng', quarter: 'Quý', year: 'Năm', custom: 'Tùy chọn' };
  var B = { unit: 'month', anchor: '', from: '', to: '', rep: null, prev: null, err: '', jf: 'all', jq: '', page: 1 };
  var addD = function (d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); };
  function lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function periodOf(unit, a) {
    var y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7)), p = function (n) { return ('0' + n).slice(-2); };
    if (unit === 'day') return { from: a, to: a };
    if (unit === 'week') { var wd = (new Date(a + 'T00:00:00Z').getUTCDay() + 6) % 7, f = addD(a, -wd); return { from: f, to: addD(f, 6) }; }
    if (unit === 'month') return { from: y + '-' + p(m) + '-01', to: y + '-' + p(m) + '-' + lastDay(y, m) };
    if (unit === 'quarter') { var q0 = Math.floor((m - 1) / 3) * 3 + 1; return { from: y + '-' + p(q0) + '-01', to: y + '-' + p(q0 + 2) + '-' + lastDay(y, q0 + 2) }; }
    return { from: y + '-01-01', to: y + '-12-31' };
  }
  function shift(unit, a, n) {
    if (unit === 'day') return addD(a, n);
    if (unit === 'week') return addD(a, 7 * n);
    var y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7)) - 1, step = unit === 'month' ? 1 : unit === 'quarter' ? 3 : 12, t = new Date(Date.UTC(y, m + n * step, 1));
    return t.toISOString().slice(0, 10);
  }
  function curRange() { return B.unit === 'custom' ? { from: B.from, to: B.to } : periodOf(B.unit, B.anchor); }
  function prevRange(r) {
    if (B.unit === 'custom') { var len = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 864e5) + 1; return { from: addD(r.from, -len), to: addD(r.from, -1) }; }
    return periodOf(B.unit, shift(B.unit, B.anchor, -1));
  }
  function periodLabel(r) {
    var a = B.anchor, t = META.today;
    if (B.unit === 'day') return (a === t ? 'Hôm nay · ' : a === addD(t, -1) ? 'Hôm qua · ' : '') + dmy(a);
    if (B.unit === 'week') return 'Tuần ' + dm(r.from) + ' – ' + dmy(r.to);
    if (B.unit === 'month') return 'Tháng ' + Number(a.slice(5, 7)) + '/' + a.slice(0, 4);
    if (B.unit === 'quarter') return 'Quý ' + (Math.floor((Number(a.slice(5, 7)) - 1) / 3) + 1) + '/' + a.slice(0, 4);
    if (B.unit === 'year') return 'Năm ' + a.slice(0, 4);
    return dmy(r.from) + ' – ' + dmy(r.to);
  }
  var PREV_WORD = { day: 'hôm trước', week: 'tuần trước', month: 'tháng trước', quarter: 'quý trước', year: 'năm trước', custom: 'kỳ trước' };
  function booksMount(main) {
    if (!B.anchor) { B.anchor = META.today; B.from = META.today.slice(0, 8) + '01'; B.to = META.today; }
    main.innerHTML = A.pageHead('Kế toán nội bộ', { eyebrow: 'Kho & kế toán', count: false, actions:
      '<button type="button" class="btn btn--line" data-bk-new="income">' + ICO.inc + '<span>Thu khác</span></button>' +
      '<button type="button" class="btn btn--line" data-bk-new="sale">' + ICO.sale + '<span>Bán offline</span></button>' +
      '<button type="button" class="btn btn--primary" data-bk-new="expense">' + ICO.exp + '<span>Ghi chi phí</span></button>' }) +
      '<div data-b-period></div><div data-b-body>' + A.loadingHtml('Đang lập báo cáo…') + '</div>';
    if (!main._bb) {
      main._bb = 1;
      main.addEventListener('click', function (e) {
        var b = e.target.closest('button,[data-b-entry]'); if (!b || !main.contains(b)) return;
        if (b.hasAttribute('data-bk-new')) return openSheet(b.getAttribute('data-bk-new'), null, function () { booksLoad(main); });
        if (b.hasAttribute('data-b-unit')) { B.unit = b.getAttribute('data-b-unit'); if (B.unit !== 'custom') B.anchor = META.today; B.page = 1; return booksLoad(main); }
        if (b.hasAttribute('data-b-step')) { B.anchor = shift(B.unit, B.anchor, Number(b.getAttribute('data-b-step'))); B.page = 1; return booksLoad(main); }
        if (b.hasAttribute('data-b-now')) { B.anchor = META.today; return booksLoad(main); }
        if (b.hasAttribute('data-b-jf')) { B.jf = b.getAttribute('data-b-jf'); B.page = 1; return journalRender(main); }
        if (b.hasAttribute('data-b-more')) { B.page++; return journalRender(main); }
        if (b.hasAttribute('data-b-csv')) return journalCsv();
        if (b.hasAttribute('data-b-del')) return delEntry(main, b.getAttribute('data-b-del'));
        if (b.hasAttribute('data-b-entry')) return editEntry(main, b.getAttribute('data-b-entry'));
        if (b.hasAttribute('data-retry')) return booksLoad(main);
      });
      main.addEventListener('change', function (e) {
        var t = e.target;
        if (t.hasAttribute('data-b-from')) { B.from = t.value; if (B.from && B.to) booksLoad(main); }
        if (t.hasAttribute('data-b-to')) { B.to = t.value; if (B.from && B.to) booksLoad(main); }
      });
      main.addEventListener('input', function (e) { if (e.target.hasAttribute('data-b-q')) { B.jq = e.target.value; B.page = 1; journalRender(main, true); } });
    }
    booksLoad(main);
  }
  function booksLoad(main) {
    var r = curRange(), pr = prevRange(r);
    periodRender(main, r);
    var body = main.querySelector('[data-b-body]'); if (B.rep) body.classList.add('is-busy');
    Promise.all([A.api('/admin/books/report?from=' + r.from + '&to=' + r.to), A.api('/admin/books/report?from=' + pr.from + '&to=' + pr.to)]).then(function (x) {
      B.rep = x[0]; B.prev = x[1]; B.err = ''; booksRender(main);
    }, function (e) { B.err = e.message; booksRender(main); A.apiFail(e); });
  }
  function periodRender(main, r) {
    var box = main.querySelector('[data-b-period]'), t = META.today, nextFrom = B.unit === 'custom' ? '' : periodOf(B.unit, shift(B.unit, B.anchor, 1)).from;
    box.innerHTML = '<div class="bk-period"><div class="bk-seg bk-seg--units" role="group" aria-label="Xem theo">' + Object.keys(UNITS).map(function (u) {
      return '<button type="button" class="' + (u === B.unit ? 'on' : '') + '" data-b-unit="' + u + '" aria-pressed="' + (u === B.unit) + '">' + UNITS[u] + '</button>'; }).join('') + '</div>' +
      (B.unit === 'custom' ? '<span class="bk-range"><input type="date" data-b-from value="' + esc(B.from) + '" max="' + t + '"> → <input type="date" data-b-to value="' + esc(B.to) + '" max="' + t + '"></span>'
        : '<div class="bk-nav"><button type="button" class="btn btn--line btn--icon" data-b-step="-1" aria-label="Kỳ trước">‹</button><strong>' + esc(periodLabel(r)) + '</strong>' +
          '<button type="button" class="btn btn--line btn--icon" data-b-step="1" aria-label="Kỳ sau"' + (nextFrom > t ? ' disabled' : '') + '>›</button>' +
          (r.to < t ? '<button type="button" class="btn btn--quiet btn--sm" data-b-now>Về hiện tại</button>' : '') + '</div>') + '</div>';
  }
  function delta(cur, prev, invert) {
    if (!prev && !cur) return '';
    if (!prev) return '<em class="bk-d">mới · ' + PREV_WORD[B.unit] + ' 0₫</em>';
    var pct = Math.round((cur - prev) / Math.abs(prev) * 100), up = pct > 0, good = invert ? !up : up;
    if (!pct) return '<em class="bk-d">bằng ' + PREV_WORD[B.unit] + '</em>';
    return '<em class="bk-d ' + (good ? 'is-good' : 'is-bad') + '">' + (up ? '▲ ' : '▼ ') + Math.abs(pct) + '% so với ' + PREV_WORD[B.unit] + '</em>';
  }
  function bkpi(label, val, d, sub, tone) { return '<div class="bk-kpi' + (tone ? ' is-' + tone : '') + '"><p>' + esc(label) + '</p><strong>' + val + '</strong>' + (d || '') + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function booksRender(main) {
    var box = main.querySelector('[data-b-body]'); box.classList.remove('is-busy');
    if (B.err) { box.innerHTML = A.errorHtml(B.err); return; }
    var R = B.rep, T = R.totals, P = B.prev.totals;
    var h = '<div class="bk-kpis bk-kpis--5">' +
      bkpi('Doanh thu', money(T.revenue), delta(T.revenue, P.revenue), esc(T.orders + ' đơn · ' + num(T.units) + ' sản phẩm')) +
      bkpi('Giá vốn hàng bán', money(T.cogs), delta(T.cogs, P.cogs, true), T.revenue ? Math.round(T.cogs / T.revenue * 100) + '% doanh thu' : '—') +
      bkpi('Lãi gộp', money(T.gross), delta(T.gross, P.gross), 'Biên ' + T.grossPct + '%', T.gross < 0 ? 'bad' : '') +
      bkpi('Chi phí hoạt động', money(T.opex), delta(T.opex, P.opex, true), 'Có HĐ ' + money(T.opexInv) + ' · không HĐ ' + money(T.opexNoInv)) +
      bkpi('Lãi ròng', money(T.net), delta(T.net, P.net), 'Biên ' + T.netPct + '%', T.net < 0 ? 'bad' : 'hero') + '</div>';
    h += '<div class="bk-strip">' +
      strip('Tiền vào', money(T.cashIn)) + strip('Tiền ra', money(T.cashOut), 'gồm nhập hàng ' + money(T.purchase)) + strip('Dòng tiền ròng', money(T.cashNet), '', T.cashNet < 0) +
      strip('Chờ thu', money(T.pendingAmount), T.pendingCount + ' đơn chưa thanh toán') + strip('Cọc COD đang giữ', money(T.depositHeld)) +
      strip('Giá trị tồn kho', money(T.stockValue), num(T.stockUnits) + ' cái' + (T.noCost ? ' · ' + T.noCost + ' SP chưa giá vốn' : '')) + '</div>';
    if (T.noCost) h += '<p class="bk-note">Có ' + T.noCost + ' sản phẩm còn hàng nhưng chưa có giá vốn → lãi đang bị tính cao hơn thực tế. Nhập giá vốn ở <a href="#/stock">Kho hàng</a> (bấm “Nhập giá vốn”) hoặc lập phiếu Nhập hàng.</p>';
    h += '<div class="bk-cols"><section class="bk-card bk-card--chart"><header><h3>Doanh thu &amp; chi phí</h3><span class="bk-legend"><i class="l-rev"></i>Doanh thu <i class="l-cost"></i>Giá vốn + chi phí <i class="l-net"></i>Lãi ròng</span></header>' + chart(R) + '</section>' +
      '<section class="bk-card"><header><h3>Kết quả kinh doanh</h3><small>' + esc(dmy(R.from) + ' – ' + dmy(R.to)) + '</small></header>' + pnl(R) + '</section></div>';
    h += '<div class="bk-cols bk-cols--3">' +
      breakdown('Doanh thu theo kênh', R.byChannel, T.revenue) + breakdown('Theo phương thức thanh toán', R.byPay, T.revenue - T.revCourse - T.revOther) +
      costBreak(R.byCat, T.opex) + '</div>';
    h += topTable(R.top);
    h += '<section class="bk-card bk-journal" data-b-journal></section>';
    box.innerHTML = h;
    labelize(box);
    journalRender(main);
  }
  function strip(l, v, s, neg) { return '<div><p>' + esc(l) + '</p><b class="' + (neg ? 'bk-neg' : '') + '">' + v + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</div>'; }
  function chart(R) {
    var S = R.series, W = 720, H = 300, pl = 54, pr = 10, pt = 14, pb = 30, n = S.length || 1;
    var max = Math.max.apply(null, [1].concat(S.map(function (s) { return Math.max(s.revenue, s.cogs + s.opex); }))), min = Math.min.apply(null, [0].concat(S.map(function (s) { return s.net; })));
    var span = max - min, y = function (v) { return pt + (max - v) / span * (H - pt - pb); };
    var step = Math.pow(10, Math.floor(Math.log10(span / 4 || 1))), tick = [1, 2, 2.5, 5, 10].map(function (k) { return k * step; }).filter(function (k) { return span / k <= 5; })[0] || step * 10;
    var g = '', bw = (W - pl - pr) / n, bar = Math.max(2, Math.min(28, bw * .34));
    for (var v = Math.ceil(min / tick) * tick; v <= max; v += tick) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="' + (v === 0 ? 'c-zero' : 'c-grid') + '"/><text x="' + (pl - 8) + '" y="' + (y(v) + 4) + '" class="c-ax" text-anchor="end">' + short(v) + '</text>';
    var every = Math.ceil(n / 12), pts = [];
    S.forEach(function (s, i) {
      var cx = pl + bw * i + bw / 2, c = s.cogs + s.opex;
      g += '<g class="c-b"><title>' + esc(s.label + '\nDoanh thu ' + money(s.revenue) + '\nGiá vốn ' + money(s.cogs) + '\nChi phí ' + money(s.opex) + '\nLãi ròng ' + money(s.net)) + '</title>' +
        '<rect x="' + (pl + bw * i) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pt - pb) + '" class="c-hit"/>' +
        '<rect x="' + (cx - bar - 1) + '" y="' + y(s.revenue) + '" width="' + bar + '" height="' + Math.max(0, y(0) - y(s.revenue)) + '" class="c-rev"/>' +
        '<rect x="' + (cx + 1) + '" y="' + y(c) + '" width="' + bar + '" height="' + Math.max(0, y(0) - y(c)) + '" class="c-cost"/></g>';
      pts.push(cx + ',' + y(s.net));
      if (i % every === 0) g += '<text x="' + cx + '" y="' + (H - 10) + '" class="c-ax" text-anchor="middle">' + esc(s.label) + '</text>';
    });
    if (pts.length > 1) g += '<polyline points="' + pts.join(' ') + '" class="c-net"/>';
    pts.forEach(function (p) { var a = p.split(','); g += '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="2.6" class="c-netd"/>'; });
    return '<svg class="bk-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Biểu đồ doanh thu và chi phí theo ' + (R.unit === 'day' ? 'ngày' : R.unit === 'week' ? 'tuần' : 'tháng') + '">' + g + '</svg>';
  }
  function short(v) { var a = Math.abs(v), s = a >= 1e9 ? (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'tỷ' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.0', '') + 'tr' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : String(Math.round(a)); return (v < 0 ? '−' : '') + s.replace('.', ','); }
  function pnl(R) {
    var T = R.totals, row = function (l, v, cls, pct) { return '<tr class="' + (cls || '') + '"><td>' + l + '</td><td class="c-money">' + money(v) + '</td><td class="c-num bk-muted">' + (pct != null ? pct : T.revenue ? Math.round(v / T.revenue * 1000) / 10 + '%' : '') + '</td></tr>'; };
    var h = '<table class="bk-pnl"><tbody>' +
      row('Bán qua website', T.revWeb, 'is-sub') + row('Bán offline', T.revOffline, 'is-sub') + (T.revCourse ? row('Học phí khóa học', T.revCourse, 'is-sub') : '') + (T.revOther ? row('Thu khác', T.revOther, 'is-sub') : '') +
      row('<b>Tổng doanh thu</b>', T.revenue, 'is-total', '100%') + row('Giá vốn hàng bán', -T.cogs, 'is-sub') + row('<b>Lãi gộp</b>', T.gross, 'is-total') +
      R.byCat.map(function (c) { return row(esc(c.label), -c.amount, 'is-sub'); }).join('') +
      (R.byCat.length ? '' : '<tr class="is-sub"><td class="bk-muted">Chưa có chi phí trong kỳ</td><td></td><td></td></tr>') +
      row('<b>Lãi ròng</b>', T.net, 'is-grand' + (T.net < 0 ? ' is-neg' : '')) + '</tbody></table>';
    return h + '<p class="field__hint">Doanh thu ghi theo ngày nhận tiền (web: SePay / chuyển khoản / thẻ khi về tiền, COD khi giao xong & đã thu, tiền mặt khi ghi nhận). Tiền nhập hàng không trừ thẳng vào lãi — tính dần qua giá vốn khi bán.</p>';
  }
  function breakdown(title, list, total) {
    return '<section class="bk-card"><header><h3>' + esc(title) + '</h3></header>' + (list.length ? '<ul class="bk-bars">' + list.map(function (x) {
      var p = total ? Math.round(x.amount / total * 100) : 0;
      return '<li><span class="bk-bars__l">' + esc(x.label) + '<small>' + x.count + ' lần</small></span><span class="bk-bars__v">' + money(x.amount) + '<small>' + p + '%</small></span><i style="--w:' + Math.max(1, p) + '%"></i></li>';
    }).join('') + '</ul>' : '<p class="bk-empty">Chưa có doanh thu trong kỳ.</p>') + '</section>';
  }
  function costBreak(list, total) {
    return '<section class="bk-card"><header><h3>Chi phí theo loại</h3><span class="bk-legend"><i class="l-inv"></i>Có HĐ <i class="l-noinv"></i>Không HĐ</span></header>' + (list.length ? '<ul class="bk-bars bk-bars--split">' + list.map(function (x) {
      var p = total ? Math.round(x.amount / total * 100) : 0, ip = x.amount ? Math.round(x.inv / x.amount * 100) : 0;
      return '<li><span class="bk-bars__l">' + esc(x.label) + '<small>' + x.count + ' khoản</small></span><span class="bk-bars__v">' + money(x.amount) + '<small>' + p + '%</small></span><i style="--w:' + Math.max(1, p) + '%;--s:' + ip + '%"></i></li>';
    }).join('') + '</ul>' : '<p class="bk-empty">Chưa ghi chi phí nào trong kỳ.</p>') + '</section>';
  }
  function topTable(top) {
    if (!top.length) return '';
    return '<section class="bk-card"><header><h3>Sản phẩm bán chạy trong kỳ</h3></header><div class="table-wrap bk-flat"><table class="tbl"><thead><tr><th>Sản phẩm</th><th class="c-num">SL bán</th><th class="c-money">Doanh thu</th><th class="c-money">Giá vốn</th><th class="c-money">Lãi gộp</th><th class="c-num">Biên</th></tr></thead><tbody>' +
      top.map(function (x) { var m = x.revenue ? Math.round(x.profit / x.revenue * 100) : 0; return '<tr><td><b>' + esc(x.name) + '</b></td><td class="c-num">' + x.qty + '</td><td class="c-money">' + money(x.revenue) + '</td><td class="c-money bk-muted">' + money(x.cogs) + '</td><td class="c-money"><b class="' + (x.profit < 0 ? 'bk-neg' : '') + '">' + money(x.profit) + '</b></td><td class="c-num">' + m + '%</td></tr>'; }).join('') +
      '</tbody></table></div></section>';
  }
  var JF = { all: 'Tất cả', in: 'Tiền vào', out: 'Chi ra', inv: 'Có hóa đơn', noinv: 'Không hóa đơn', stock: 'Từ kho' };
  var JT = { sale_web: 'Bán web', sale_off: 'Bán offline', course: 'Học phí', refund: 'Hoàn tiền khách', income: 'Thu khác', expense: 'Chi phí', purchase: 'Nhập hàng', stockcost: 'Hàng xuất kho' };
  function jRows() {
    var q = A.norm ? A.norm(B.jq) : B.jq.toLowerCase();
    return B.rep.journal.filter(function (j) {
      if (B.jf === 'in' && !j.inAmt) return false;
      if (B.jf === 'out' && !j.outAmt) return false;
      if (B.jf === 'inv' && !(j.outAmt && j.invoice)) return false;
      if (B.jf === 'noinv' && !(j.outAmt && !j.invoice)) return false;
      if (B.jf === 'stock' && !j.auto) return false;
      return !q || (A.norm ? A.norm(j.label + ' ' + j.desc + ' ' + (j.invoiceNo || '')) : (j.label + ' ' + j.desc).toLowerCase()).indexOf(q) > -1;
    });
  }
  function journalRender(main, keep) {
    var box = main.querySelector('[data-b-journal]'); if (!box || !B.rep) return;
    var rows = jRows(), shown = rows.slice(0, B.page * 40), sIn = 0, sOut = 0;
    rows.forEach(function (j) { sIn += j.inAmt; sOut += j.outAmt; });
    var table = !rows.length ? A.emptyHtml('Không có dòng nào khớp.') : '<div class="table-wrap bk-flat"><table class="tbl bk-jt"><thead><tr><th>Ngày</th><th>Loại</th><th>Diễn giải</th><th>Phương thức</th><th>Hóa đơn</th><th class="c-money">Thu</th><th class="c-money">Chi</th><th></th></tr></thead><tbody>' +
      shown.map(function (j) {
        var inv = j.outAmt || j.entry ? (j.invoice ? '<span class="tag tag--ink">Có HĐ' + (j.invoiceNo ? ' · ' + esc(j.invoiceNo) : '') + '</span>' + (j.file ? ' <a class="bk-clip" href="' + esc(j.file) + '" target="_blank" rel="noopener" title="Xem hóa đơn">' + ICO.clip + '</a>' : '') : '<span class="tag tag--muted">Không HĐ</span>') : '';
        var link = j.type === 'sale_web' || j.type === 'sale_off' ? A.idHref('orders', j.ref) : j.type === 'course' ? A.idHref('registrations', j.ref) : j.type === 'refund' ? A.idHref(j.refKind || 'orders', j.ref) : '';
        return '<tr' + (j.entry ? ' data-b-entry="' + esc(j.ref) + '" tabindex="0"' : '') + '><td class="bk-muted">' + dm(j.date) + '</td><td><span class="bk-jtype is-' + j.type + '">' + esc(j.type === 'expense' || j.type === 'stockcost' || j.type === 'purchase' || j.type === 'income' ? j.label : JT[j.type]) + '</span></td>' +
          '<td class="bk-desc">' + (link ? '<a href="' + esc(link) + '">' + esc(j.desc) + '</a>' : esc(j.desc || '—')) + (j.nonCash ? '<small class="bk-muted">Giá trị hàng theo giá vốn — không phải tiền chi ra</small>' : '') + '</td>' +
          '<td class="bk-muted">' + esc(j.method || '') + '</td><td>' + inv + '</td>' +
          '<td class="c-money">' + (j.inAmt ? '<b>' + money(j.inAmt) + '</b>' : '') + '</td><td class="c-money">' + (j.outAmt ? money(j.outAmt) : '') + '</td>' +
          '<td class="c-act">' + (j.entry && !j.auto ? '<button type="button" class="btn btn--quiet btn--sm" data-b-del="' + esc(j.ref) + '" aria-label="Xóa dòng">Xóa</button>' : '') + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td colspan="5">Cộng ' + rows.length + ' dòng</td><td class="c-money"><b>' + money(sIn) + '</b></td><td class="c-money"><b>' + money(sOut) + '</b></td><td></td></tr></tfoot></table></div>' +
      (rows.length > shown.length ? '<div class="bk-more"><button type="button" class="btn btn--line btn--sm" data-b-more>Xem thêm ' + Math.min(40, rows.length - shown.length) + ' dòng</button></div>' : '');
    if (keep) { var tw = box.querySelector('[data-b-jtable]'); if (tw) { tw.innerHTML = table; labelize(tw); return; } }
    box.innerHTML = '<header><h3>Sổ thu chi · lịch sử</h3><small>Bấm vào dòng chi phí / thu khác để sửa</small></header>' +
      '<div class="toolbar bk-tool"><div class="chips">' + Object.keys(JF).map(function (k) { return '<button type="button" class="chip' + (B.jf === k ? ' is-active' : '') + '" data-b-jf="' + k + '">' + JF[k] + '</button>'; }).join('') + '</div>' +
      '<label class="search"><span class="sr">Tìm</span><input type="search" data-b-q placeholder="Tìm mã đơn, khách, nhà cung cấp, số HĐ…" value="' + esc(B.jq) + '"></label>' +
      '<button type="button" class="btn btn--line btn--sm" data-b-csv>' + ICO.dl + '<span>Xuất CSV</span></button></div><div data-b-jtable>' + table + '</div>';
    labelize(box);
  }
  function journalCsv() {
    A.csv.download('so-thu-chi-' + B.rep.from + '-' + B.rep.to, ['Ngày', 'Loại', 'Diễn giải', 'Phương thức', 'Hóa đơn', 'Số HĐ', 'Thu', 'Chi', 'Giá vốn', 'Người ghi'],
      jRows().map(function (j) { return [dmy(j.date), JT[j.type] === 'Chi phí' || !JT[j.type] ? j.label : JT[j.type] + (j.label && j.type.indexOf('sale') < 0 ? ' · ' + j.label : ''), j.desc, j.method || '', j.outAmt || j.entry ? (j.invoice ? 'Có' : 'Không') : '', j.invoiceNo || '', j.inAmt || '', j.outAmt || '', j.cogs || '', j.by || '']; }));
  }
  function editEntry(main, id) {
    A.api('/admin/books/entries?from=2000-01-01&to=' + META.today).then(function (list) {
      var e = list.filter(function (x) { return x.id === id; })[0]; if (!e) return A.toast('Không tìm thấy dòng này.', 'err');
      openSheet(e.kind === 'income' ? 'income' : 'expense', e, function () { booksLoad(main); });
    }, A.apiFail);
  }
  function delEntry(main, id) {
    A.confirmDialog({ title: 'Xóa dòng này khỏi sổ?', body: 'Báo cáo sẽ tính lại ngay. Không hoàn tác được.', ok: 'Xóa', cancel: 'Giữ lại' }).then(function (ok) {
      if (!ok) return;
      A.api('/admin/books/entries/' + id, { method: 'DELETE' }).then(function () { A.toast('Đã xóa.'); booksLoad(main); }, function (e) { A.toast(e.message, 'err'); A.apiFail(e); });
    });
  }

  A.register('books', {
    title: 'Kế toán nội bộ',
    mount: function (main) { loadMeta().then(function () { booksMount(main); }, function (e) { main.innerHTML = A.errorHtml(e.message); A.apiFail(e); }); },
    update: function (main, manual) { if (manual) booksLoad(main); },
    isDirty: function () { return !!SHEET && sheetDirty(); },
    dirtyText: function () { return 'Phiếu đang nhập chưa được lưu.'; },
    discard: function () { if (SHEET) closeSheet(true); },
    reset: function () { B.rep = null; },
  });
})();
