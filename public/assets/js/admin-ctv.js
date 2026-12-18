/* Dapper Combat — Quản trị: Mã cộng tác viên (CTV)
   - Chương trình CTV: bảng liệt kê sẵn từng dòng sản phẩm (gộp các màu / mẫu theo tên), nhập số tiền khách được giảm + CTV được hưởng cho 1 cái (áp cho mọi mã); đặt riêng từng mẫu được.
   - Quy định: mỗi khách tối đa N sản phẩm cùng loại (phần tên trước “·” đầu tiên) trong D ngày; hoa hồng chi sau khi giao xong H ngày (hết hạn đổi trả).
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
  var S = { d: null, orig: '', stats: {}, today: '', err: '', busy: false, prods: [], open: {}, q: '', groups: [], gopen: {}, added: {}, month: null };
  var PICK = new WeakSet();   // deal đang ở chế độ "Chọn sản phẩm" (chưa chọn món nào)
  var ST = { wait: 'Chờ giao xong', hold: 'Trong hạn đổi trả', ready: 'Đủ điều kiện chi', paid: 'Đã chi', 'void': 'Đơn hủy · không hoa hồng', back: 'Đã chi · đơn hủy → trừ lần chi sau' };
  var POLICY = 'Theo Chính sách Dropshipping Dapper Dudes (giá launching đến 25/01/2027): Kuki Hybrid giảm 200.000₫, hoa hồng 200.000₫ · ' +
    'Kuki Full Da Bò giảm 300.000₫, hoa hồng 200.000₫ · Hàm bảo hộ giảm 30.000₫, hoa hồng 40.000₫ · Áo Dapper Dudes (niêm yết 530.000₫) giảm 50.000₫, hoa hồng 50.000₫ · Mỗi khách tối đa 2 Kuki, 2 hàm, 2 áo / 30 ngày.';

  function byId(a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; }
  function cfgOf(d) { return { on: d.on !== false, selfOk: d.selfOk !== false, selfMax: d.selfMax == null ? 1 : d.selfMax, maxPerCat: d.maxPerCat, days: d.days, holdDays: d.holdDays, rules: (d.rules || []).slice().sort(byId), codes: d.codes || [] }; }
  function snap() { return JSON.stringify(cfgOf(S.d)); }
  function dirty() { return !!S.d && snap() !== S.orig; }
  function setData(r) { S.added = {}; S.d = JSON.parse(JSON.stringify(cfgOf(r))); S.stats = r.stats || {}; S.today = r.today || C.today(); S.orig = snap(); }
  function blank() { return { id: '', code: '', name: '', phone: '', addr: '', bank: '', note: '', on: true, deals: [] }; }
  function blankDeal() { return { id: '', on: true, name: '', start: S.today, end: '', products: [], off: 0, comm: 0, freeship: false, note: '' }; }
  function prod(id) { return S.prods.filter(function (p) { return p.id === id; })[0]; }
  function inRules(id) { return S.d.rules.some(function (r) { return r.id === id; }); }
  function ruleOf(id) { return S.d.rules.filter(function (r) { return r.id === id; })[0]; }
  // đặt số tiền cho 1 sản phẩm; cả 2 ô về 0 thì bỏ sản phẩm khỏi chương trình
  function setRule(id, f, v) {
    var r = ruleOf(id);
    if (!r) { if (!v) return; r = { id: id, off: 0, comm: 0 }; S.d.rules.push(r); }
    r[f] = v;
    if (!r.off && !r.comm) S.d.rules.splice(S.d.rules.indexOf(r), 1);
  }
  // dòng sản phẩm = tên bỏ phần sau dấu " · " cuối (thường là màu / mẫu): "DD Kuki · Hybrid · Mint Green" → "DD Kuki · Hybrid"
  function lineKey(name) { var s = String(name || '').trim(), i = s.lastIndexOf(' · '); return i > 0 ? s.slice(0, i) : s; }
  function buildGroups() {
    var map = {}, out = [];
    S.prods.forEach(function (p) { var k = lineKey(p.name); if (!map[k]) { map[k] = { key: k, items: [] }; out.push(map[k]); } map[k].items.push(p); });
    out.forEach(function (g) { g.shown = g.items.some(function (p) { return p.visible !== false; }); });
    return out.filter(function (g) { return g.shown; }).concat(out.filter(function (g) { return !g.shown; }));
  }
  function gLabel(g) { return g.items.length > 1 ? g.key : g.items[0].name; }
  // giá trị chung của cả dòng (null = các mẫu khác nhau)
  function gVal(g, f) {
    var v = g.items.map(function (p) { var r = ruleOf(p.id); return r ? r[f] : 0; });
    return v.every(function (x) { return x === v[0]; }) ? v[0] : null;
  }
  function range(list) {
    var lo = Math.min.apply(null, list), hi = Math.max.apply(null, list);
    return lo === hi ? money(lo) : money(lo) + ' – ' + money(hi);
  }
  function gPay(g) {
    return range(g.items.map(function (p) { var r = ruleOf(p.id); return p.price - Math.min(r ? r.off : 0, p.price); }));
  }
  function img(p) { var u = p && (A.safeImg(p.img) || (p.colors && p.colors[0] && A.safeImg(p.colors[0][4] || ''))); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span></span>'; }
  function fmtD(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
  function noMark(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'D').toUpperCase(); }
  function upCode(s) { return noMark(s).replace(/\s+/g, '').slice(0, 20); }
  function moneyVal(s) { var d = String(s == null ? '' : s).replace(/\D/g, ''); return d ? parseInt(d.slice(0, 9), 10) : 0; }
  function moneyIn(attr, v, ph) {
    return '<span class="set-affix set-money"><input type="text" inputmode="numeric" autocomplete="off" data-ctv-money ' + attr + ' value="' + (v ? esc(Number(v).toLocaleString('vi-VN')) : '') + '" placeholder="' + esc(ph || '0') + '"><em>₫</em></span>';
  }
  function moneyTxt(v) { return v ? Number(v).toLocaleString('vi-VN') : ''; }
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

  /* ─── Chương trình CTV (giá cho khách + hoa hồng theo dòng sản phẩm) + quy định ─── */
  // dòng đang trong chương trình: có số tiền, hoặc admin vừa thêm (chưa nhập số)
  function inProg(g) { return !!S.added[g.key] || g.items.some(function (p) { return inRules(p.id); }); }
  function rowHtml(g, gi) {
    var p0 = g.items[0], many = g.items.length > 1, open = many && !!S.gopen[g.key], hidden = !g.shown;
    var off = gVal(g, 'off'), comm = gVal(g, 'comm'), on = g.items.some(function (p) { return inRules(p.id); });
    var sub = [A.catName(p0.cat)];
    if (many) sub.push(g.items.length + ' mẫu / màu');
    if (hidden) sub.push('đang ẩn trên web');
    var h = '<tr class="ctv-grow' + (on ? ' is-on' : '') + '" data-ctv-gkey="' + esc(g.key) + '"><td class="ctv-prod"><span class="ctv-pcell">' + img(p0) + '<span><b>' + esc(gLabel(g)) + '</b><small>' + esc(sub.join(' · ')) + '</small></span></span></td>' +
      '<td class="c-money" data-label="Giá web">' + esc(range(g.items.map(function (p) { return p.price; }))) + '</td>' +
      '<td class="ctv-mcell" data-label="Khách được giảm">' + moneyIn('data-ctv-grp="' + gi + ':off" aria-label="Khách được giảm cho 1 ' + esc(gLabel(g)) + '"', off, off === null ? 'khác nhau' : '0') + '</td>' +
      '<td class="c-money" data-label="Khách trả" data-ctv-gpay="' + gi + '"><b>' + esc(gPay(g)) + '</b></td>' +
      '<td class="ctv-mcell" data-label="CTV được">' + moneyIn('data-ctv-grp="' + gi + ':comm" aria-label="CTV được hưởng cho 1 ' + esc(gLabel(g)) + '"', comm, comm === null ? 'khác nhau' : '0') + '</td>' +
      '<td class="c-act"><span class="ctv-acts">' + (many ? '<button type="button" class="btn btn--quiet btn--sm" data-ctv-gopen="' + esc(g.key) + '" aria-expanded="' + open + '">' + (open ? 'Thu gọn' : 'Từng mẫu') + '</button>' : '') +
        '<button type="button" class="btn btn--quiet btn--sm ctv-del" data-ctv-gdel="' + gi + '" title="Bỏ khỏi chương trình CTV">Xóa</button></span></td></tr>';
    if (open) h += g.items.map(function (p) {
      var r = ruleOf(p.id);
      return '<tr class="ctv-sub' + (r ? '' : ' is-out') + '"><td class="ctv-prod"><span class="ctv-pcell">' + img(p) + '<span><b>' + esc(p.name) + '</b>' + (p.visible === false || !r ? '<small>' + esc([p.visible === false ? 'đang ẩn' : '', r ? '' : 'không bán qua CTV'].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></span></td>' +
        '<td class="c-money" data-label="Giá web">' + esc(money(p.price)) + '</td>' +
        '<td class="ctv-mcell" data-label="Khách được giảm">' + moneyIn('data-ctv-pr="' + esc(p.id) + ':off" aria-label="Khách được giảm cho 1 ' + esc(p.name) + '"', r ? r.off : 0) + '</td>' +
        '<td class="c-money" data-label="Khách trả" data-ctv-ppay="' + esc(p.id) + '"><b>' + esc(money(p.price - Math.min(r ? r.off : 0, p.price))) + '</b></td>' +
        '<td class="ctv-mcell" data-label="CTV được">' + moneyIn('data-ctv-pr="' + esc(p.id) + ':comm" aria-label="CTV được hưởng cho 1 ' + esc(p.name) + '"', r ? r.comm : 0) + '</td>' +
        '<td class="c-act">' + (r ? '<button type="button" class="btn btn--quiet btn--sm ctv-del" data-ctv-pdel="' + esc(p.id) + '" title="Không bán mẫu này qua CTV">Xóa</button>' : '') + '</td></tr>';
    }).join('');
    return h;
  }
  function rulesHtml() {
    var d = S.d, G = S.groups = buildGroups();
    var rows = G.map(function (g, gi) { return inProg(g) ? rowHtml(g, gi) : ''; }).join('');
    var left = G.map(function (g, gi) { return { g: g, gi: gi }; }).filter(function (x) { return !inProg(x.g); });
    var orphans = d.rules.filter(function (r) { return !prod(r.id); }).length;
    var active = G.filter(inProg).length;
    return '<section class="panel ctv-sec"><h3 class="ctv-sec__h">Chương trình CTV <small>sản phẩm CTV được bán · khách được giảm · CTV được hưởng · tính cho 1 sản phẩm, áp cho mọi mã</small></h3>' +
      '<p class="field__hint ctv-lead">Chọn sản phẩm cho CTV bán ở ô bên dưới, rồi nhập số tiền. Mỗi dòng áp cho mọi màu / mẫu của sản phẩm đó (bấm <b>Từng mẫu</b> để đặt riêng hoặc xóa một màu). Bấm <b>Xóa</b> để thôi bán qua CTV. Nhớ bấm <b>Lưu</b>. ' +
        (active ? 'Đang có ' + active + ' sản phẩm trong chương trình.' : '') + '</p>' +
      (rows ? '<div class="table-wrap"><table class="tbl ctv-rules"><thead><tr><th>Sản phẩm</th><th class="c-money">Giá web</th><th>Khách được giảm</th><th class="c-money">Khách trả</th><th>CTV được</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="ctv-empty">Chưa có sản phẩm nào cho CTV bán. Chọn sản phẩm ở ô bên dưới để thêm.</p>') +
      (left.length ? '<label class="field ctv-gadd"><span class="field__label">+ Thêm sản phẩm cho CTV bán</span><select data-ctv-gadd><option value="">— Chọn sản phẩm —</option>' +
        left.map(function (x) {
          var g = x.g;
          return '<option value="' + x.gi + '">' + esc(gLabel(g)) + (g.items.length > 1 ? ' (' + g.items.length + ' mẫu)' : '') + ' · ' + esc(range(g.items.map(function (p) { return p.price; }))) + (g.shown ? '' : ' · đang ẩn trên web') + '</option>';
        }).join('') + '</select></label>' : (G.length ? '<p class="field__hint">Mọi sản phẩm đều đã có trong chương trình.</p>' : '<p class="field__hint">Chưa có sản phẩm nào trên web. Thêm ở mục Sản phẩm trước.</p>')) +
      (orphans ? '<p class="field__hint">Còn giá CTV của ' + orphans + ' sản phẩm đã xóa. <button type="button" class="btn btn--quiet btn--sm" data-ctv-rclean>Bỏ</button></p>' : '') +
      '<p class="field__hint">' + esc(POLICY) + '</p>' +
      '<div class="ctv-set">' +
        '<label class="field"><span class="field__label">Mỗi khách mua tối đa</span><span class="set-affix"><input type="number" min="0" max="99" data-ctv-g="maxPerCat" value="' + esc(d.maxPerCat) + '"><em>sản phẩm mỗi loại</em></span></label>' +
        '<label class="field"><span class="field__label">Trong</span><span class="set-affix"><input type="number" min="1" max="365" data-ctv-g="days" value="' + esc(d.days) + '"><em>ngày</em></span></label>' +
        '<label class="field"><span class="field__label">Chi hoa hồng sau khi giao xong</span><span class="set-affix"><input type="number" min="0" max="90" data-ctv-g="holdDays" value="' + esc(d.holdDays) + '"><em>ngày</em></span></label>' +
      '</div>' +
      '<label class="check set-switch ctv-self"><input type="checkbox" data-ctv-g="selfOk"' + (d.selfOk !== false ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span>' +
        '<span><b>Cho CTV dùng mã cho đơn của chính mình</b><small>' + (d.selfOk !== false
          ? 'Đang bật: đơn trùng SĐT hoặc địa chỉ của CTV vẫn được giảm và CTV vẫn có hoa hồng' + (d.selfMax ? ', nhưng mỗi CTV chỉ được ' + esc(d.selfMax) + ' lần' + (d.selfMax === 1 ? ' duy nhất' : '') + ' — từ đơn sau đó mã không áp dụng.' : ', không giới hạn số lần (vẫn tính vào giới hạn mỗi khách).')
          : 'Đang tắt: đơn trùng SĐT hoặc địa chỉ đã ghi của CTV không nhận mã — CTV chỉ đặt hộ khách.') + '</small></span></label>' +
      (d.selfOk !== false ? '<label class="field ctv-selfmax"><span class="field__label">Mỗi CTV được tự mua bằng mã của mình tối đa</span><span class="set-affix"><input type="number" min="0" max="99" data-ctv-g="selfMax" value="' + esc(d.selfMax) + '"><em>lần</em></span>' +
        '<small class="field__hint">1 = một lần duy nhất · 0 = không giới hạn. Đơn đã hủy hoặc đã xóa không tính là một lần.</small></label>' : '') +
      '<p class="field__hint">Giới hạn tính theo SĐT hoặc địa chỉ nhận hàng, gộp mọi mã CTV. <b>Loại</b> = phần tên sản phẩm trước dấu “·” đầu tiên: mọi “DD Kuki · …” (Hybrid và Genuine Leather, mọi màu) tính chung, hàm bảo hộ và áo tính riêng — không phụ thuộc danh mục Shop. Ghi 0 = không giới hạn. ' +
        'Hoa hồng chỉ tính cho đơn đã Hoàn tất và qua hết số ngày đổi trả ở trên; <b>đơn hủy hoặc bị xóa không có hoa hồng</b>. Đơn đã chi hoa hồng rồi mới hủy: khoản đó tự trừ vào lần ghi chi sau (đơn đã chi thì không xóa được, chỉ chuyển “Đã hủy”).</p></section>';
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
        img(p) + '<span><b>' + esc(p.name) + '</b><small>' + esc(money(p.price)) + (inRules(p.id) ? ' · trong chương trình' : '') + '</small></span><i aria-hidden="true"></i></button>';
    }).join('') + '</div>' + (dl.products.length ? '' : '<p class="field__hint">Chưa chọn sản phẩm nào: deal đang áp cho mọi sản phẩm trong chương trình CTV.</p>');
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
        '<button type="button" data-ctv-dscope="' + k + ':all" class="' + (some ? '' : 'on') + '">Mọi sản phẩm trong chương trình</button>' +
        '<button type="button" data-ctv-dscope="' + k + ':pick" class="' + (some ? 'on' : '') + '">Chọn sản phẩm</button></div></div>' +
      (some ? picker(k, dl) : '') +
      '<label class="field ctv-deal__note"><span class="field__label">Ghi chú deal (nội bộ)</span><input type="text" ' + at('note') + ' value="' + esc(dl.note) + '" maxlength="200" placeholder="VD: khai trương CLB, đạt 20 đơn tháng 11…"></label>' +
    '</div>';
  }

  /* ─── Xem trước: mã này hôm nay ─── */
  function prevHtml(c) {
    var am = C.amounts(S.d, c, S.today), ids = Object.keys(am.map);
    if (!ids.length) return '<p class="field__hint">Chưa có sản phẩm nào trong chương trình CTV. Nhập số tiền ở mục “Chương trình CTV” phía trên.</p>';
    // gộp các màu / mẫu cùng dòng, cùng giá và cùng số tiền thành một dòng
    var rows = {}, order = [];
    ids.forEach(function (id) {
      var p = prod(id), a = am.map[id], price = p ? p.price : 0, off = Math.min(a.off, price), key = p ? lineKey(p.name) : id;
      var k = key + '|' + price + '|' + off + '|' + a.comm;
      if (!rows[k]) { rows[k] = { p: p, id: id, key: key, n: 0, price: price, off: off, comm: a.comm }; order.push(k); }
      rows[k].n++;
    });
    return '<table class="bd-prev"><thead><tr><th>Sản phẩm</th><th>Giá web</th><th>Khách trả</th><th>CTV nhận / cái</th></tr></thead><tbody>' + order.map(function (k) {
      var r = rows[k], name = r.n > 1 ? r.key + ' (' + r.n + ' mẫu)' : (r.p ? r.p.name : r.id);
      return '<tr><td>' + esc(name) + '</td><td>' + (r.p ? esc(money(r.price)) : '—') + '</td><td><b>' + (r.p ? esc(money(r.price - r.off)) : '—') + '</b>' + (r.off ? ' <small>(−' + esc(money(r.off)) + ')</small>' : '') + '</td>' +
        '<td class="ctv-comm">' + esc(money(r.comm)) + '</td></tr>';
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
    if (s.back) tiles.push(['Cần trừ lại (đã chi, đơn hủy)', '−' + money(s.back) + ' · ' + s.backCount + ' đơn', true]);
    var h = '<div class="ctv-tiles">' + tiles.map(function (x) {
      return '<div class="ctv-tile' + (x[2] ? ' is-warn' : '') + (x[3] ? ' is-key' : '') + '"><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>';
    }).join('') + '</div>';
    if (warn) h += '<p class="inline-warn ctv-warn">Tỉ lệ hủy tháng này trên 20% — theo chính sách có thể khóa mã. Kiểm tra các đơn hủy bên dưới.</p>';
    h += '<div class="ctv-paybar"><button type="button" class="btn btn--primary btn--sm" data-ctv-payout' + (s.readyCount && !dirty() ? '' : ' disabled') + '>Ghi đã chuyển hoa hồng' +
      (s.readyCount ? ' · ' + s.readyCount + ' đơn · ' + esc(money(s.net)) : '') + '</button>' +
      '<small data-ctv-paynote>' + (dirty() && s.readyCount ? 'Lưu thay đổi trước khi ghi chi hoa hồng. ' : '') +
        (s.readyCount && s.deduct ? 'Chuyển ' + esc(money(s.net)) + ' = ' + esc(money(s.ready)) + ' − ' + esc(money(s.deduct)) + ' đã chi cho đơn bị hủy. ' : '') +
        (c.bank ? 'Chuyển tới: ' + esc(c.bank) : 'Chưa ghi STK của CTV.') + '</small></div>';
    h += '<div class="table-wrap"><table class="tbl ctv-orders"><thead><tr><th>Đơn</th><th>Ngày đặt</th><th>Khách</th><th class="c-money">Tổng đơn</th><th class="c-money">Hoa hồng</th><th>Trạng thái hoa hồng</th></tr></thead><tbody>' +
      s.list.map(function (o) {
        return '<tr><td class="c-code"><a href="' + esc(A.idHref('orders', o.id)) + '">' + esc(o.code) + '</a></td><td class="c-when" data-label="Ngày đặt">' + esc(A.fmtDay(o.at)) + '</td><td class="c-name">' + esc(o.name) + '</td>' +
          '<td class="c-money" data-label="Tổng đơn">' + esc(money(o.total)) + '</td><td class="c-money" data-label="Hoa hồng">' + (o.state === 'void' ? '—' : o.state === 'back' ? '−' + esc(money(o.comm)) : esc(money(o.comm))) + '</td>' +
          '<td class="c-status"><span class="ctv-st is-' + esc(o.state) + '">' + esc(ST[o.state] || o.state) + '</span>' +
          (o.readyAt ? '<small class="ctv-when"> chi được từ ' + esc(A.fmtDay(o.readyAt)) + '</small>' : '') + (o.paidAt && o.state !== 'void' ? '<small class="ctv-when"> ' + esc(A.fmtDay(o.paidAt)) + '</small>' : '') + (o.backAt && o.state === 'void' ? '<small class="ctv-when"> đã trừ lại ' + esc(A.fmtDay(o.backAt)) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (s.orders + s.cancelled > s.list.length ? '<p class="field__hint">Hiện ' + s.list.length + ' đơn gần nhất.</p>' : '');
    return h;
  }

  /* ─── Đối soát hoa hồng (cuối tháng): mỗi CTV còn bao nhiêu chưa chi, đã chi bao nhiêu, chuyển tới đâu ───
     Hai cột "chưa chi" là số HIỆN TẠI (không theo kỳ): Cần chuyển ngay = đơn đã hoàn tất + qua hạn đổi trả, đã trừ khoản đã chi cho đơn hủy;
     Chưa tới hạn = đơn chưa giao xong hoặc còn trong hạn đổi trả. Hai cột "Đã chi" và "Phát sinh" tính theo kỳ đang chọn (S.month: 'YYYY-MM', '' = từ trước đến nay).
     Đã chi gồm cả khoản CTV tự giữ lại khi chuyển tiền đơn (ghi ở chi tiết đơn) — khoản đó không phải chuyển nữa. */
  function mLabel(m) { return m ? 'Tháng ' + (+m.slice(5, 7)) + '/' + m.slice(0, 4) : 'Từ trước đến nay'; }
  function reconData() {
    var cur = S.today.slice(0, 7), months = {}, m = S.month == null ? cur : S.month, rows = [];
    months[cur] = 1;
    S.d.codes.forEach(function (c, i) {
      var s = c.id && S.stats[c.id]; if (!s) return;
      Object.keys(s.byMonth || {}).forEach(function (k) { months[k] = 1; });
      var b = m ? (s.byMonth || {})[m] || { comm: 0, orders: 0, paid: 0, kept: 0 } : { comm: s.wait + s.hold + s.ready + s.paid, orders: s.orders, paid: s.paid, kept: s.kept || 0 };
      rows.push({ c: c, i: i, s: s, net: s.net || 0, pend: s.wait + s.hold, paid: b.paid, kept: b.kept, comm: b.comm, orders: b.orders });
    });
    rows.sort(function (a, b) { return b.net - a.net || b.pend - a.pend || b.paid - a.paid; });
    var T = { net: 0, pend: 0, paid: 0, kept: 0, comm: 0, orders: 0, who: 0, ready: 0 };
    rows.forEach(function (r) { T.net += r.net; T.pend += r.pend; T.paid += r.paid; T.kept += r.kept; T.comm += r.comm; T.orders += r.orders; if (r.net > 0) T.who++; T.ready += r.s.readyCount || 0; });
    return { m: m, months: Object.keys(months).sort().reverse(), rows: rows, T: T };
  }
  function reconHtml() {
    var R = reconData(), T = R.T, per = mLabel(R.m).toLowerCase(), hold = S.d.holdDays;
    var h = '<section class="panel ctv-recon" data-ctv-recon><div class="ctv-listhead"><h3 class="ctv-sec__h">Đối soát hoa hồng <small>cuối tháng xem ở đây để chuyển khoản cho CTV</small></h3>' +
      '<span class="ctv-recon__ctl"><label>Kỳ <select data-ctv-month aria-label="Kỳ đối soát">' + R.months.map(function (k) { return '<option value="' + k + '"' + (k === R.m ? ' selected' : '') + '>' + esc(mLabel(k)) + '</option>'; }).join('') +
        '<option value=""' + (R.m ? '' : ' selected') + '>Từ trước đến nay</option></select></label>' +
        '<button type="button" class="btn btn--line btn--sm" data-ctv-recon-csv' + (R.rows.length ? '' : ' disabled') + '>Xuất CSV</button></span></div>';
    if (!R.rows.length) return h + '<p class="field__hint">Chưa có đơn nào dùng mã CTV nên chưa có hoa hồng để đối soát.</p></section>';
    var tile = function (lbl, val, sub, cls) { return '<div class="ctv-tile' + (cls || '') + '"><small>' + esc(lbl) + '</small><b>' + esc(val) + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>'; };
    h += '<div class="ctv-tiles ctv-recon__tiles">' +
      tile('Chưa chi · cần chuyển ngay', money(T.net), T.net ? T.who + ' CTV · ' + T.ready + ' đơn' : 'Không còn khoản nào tới hạn', ' is-key') +
      tile('Chưa chi · chưa tới hạn', money(T.pend), 'Đơn chưa giao xong' + (hold ? ' hoặc còn trong ' + hold + ' ngày đổi trả' : '')) +
      tile('Đã chi · ' + per, money(T.paid), T.kept ? 'Trong đó CTV tự giữ lại khi chuyển tiền đơn: ' + money(T.kept) : '') +
      tile('Hoa hồng phát sinh · ' + per, money(T.comm), T.orders + ' đơn (không tính đơn hủy)') + '</div>';
    h += '<div class="table-wrap"><table class="tbl ctv-recon__tb"><thead><tr><th>CTV</th><th class="c-money">Cần chuyển ngay</th><th class="c-money">Chưa tới hạn</th><th class="c-money">Đã chi</th><th class="c-money">Phát sinh</th><th>Chuyển tới</th><th></th></tr></thead><tbody>' +
      R.rows.map(function (r) {
        var s = r.s, c = r.c;
        return '<tr><td class="c-name"><b class="ctv-code">' + esc(c.code) + '</b> ' + esc(c.name || '') + (c.on ? '' : ' <small>(mã đang khóa)</small>') + '</td>' +
          '<td class="c-money" data-label="Cần chuyển ngay">' + (r.net ? '<strong>' + esc(money(r.net)) + '</strong><small class="c-money__sub">' + s.readyCount + ' đơn' + (s.deduct ? ' · đã trừ ' + esc(money(s.deduct)) + ' của đơn hủy' : '') + '</small>' : '<span class="muted">0₫</span>') +
            (s.back && !s.deduct ? '<small class="c-money__sub">còn phải trừ lại ' + esc(money(s.back)) + ' (đơn hủy)</small>' : '') + '</td>' +
          '<td class="c-money" data-label="Chưa tới hạn">' + (r.pend ? esc(money(r.pend)) : '<span class="muted">0₫</span>') + '</td>' +
          '<td class="c-money" data-label="Đã chi">' + (r.paid ? esc(money(r.paid)) + (r.kept ? '<small class="c-money__sub">CTV tự giữ lại ' + esc(money(r.kept)) + '</small>' : '') : '<span class="muted">0₫</span>') + '</td>' +
          '<td class="c-money" data-label="Phát sinh">' + (r.comm ? esc(money(r.comm)) + '<small class="c-money__sub">' + r.orders + ' đơn</small>' : '<span class="muted">0₫</span>') + '</td>' +
          '<td class="ctv-recon__bank" data-label="Chuyển tới">' + (c.bank ? esc(c.bank) : '<span class="muted">Chưa ghi STK</span>') + '</td>' +
          '<td class="ctv-recon__act"><button type="button" class="btn btn--primary btn--sm" data-ctv-payrow="' + r.i + '"' + (s.readyCount && !dirty() ? '' : ' disabled') + '>Ghi đã chuyển</button>' +
            '<button type="button" class="btn btn--quiet btn--sm" data-ctv-jump="' + r.i + '">Xem đơn</button></td></tr>';
      }).join('') + '</tbody><tfoot><tr><td>Cộng ' + R.rows.length + ' CTV</td><td class="c-money">' + esc(money(T.net)) + '</td><td class="c-money">' + esc(money(T.pend)) + '</td><td class="c-money">' + esc(money(T.paid)) + '</td><td class="c-money">' + esc(money(T.comm)) + '</td><td colspan="2"></td></tr></tfoot></table></div>' +
      '<p class="field__hint">“Cần chuyển ngay” và “Chưa tới hạn” là số hiện tại, không đổi theo kỳ. “Đã chi” và “Phát sinh” tính theo kỳ đang chọn (' + esc(per) + '). Chuyển khoản xong thì bấm <b>Ghi đã chuyển</b> ở dòng của CTV đó.' +
      (dirty() ? ' Đang có thay đổi chưa lưu: bấm Lưu trước khi ghi chi.' : '') + '</p></section>';
    return h;
  }
  function reconCsv() {
    var R = reconData();
    A.downloadCsv('doi-soat-hoa-hong-ctv-' + (R.m || 'tat-ca'), ['Kỳ', 'Mã CTV', 'Tên CTV', 'SĐT', 'Ngân hàng · STK', 'Cần chuyển ngay', 'Số đơn tới hạn', 'Đã trừ của đơn hủy', 'Chưa tới hạn', 'Đã chi trong kỳ', 'Trong đó CTV tự giữ lại', 'Phát sinh trong kỳ', 'Số đơn trong kỳ'],
      R.rows.map(function (r) { return [mLabel(R.m), r.c.code, r.c.name, r.c.phone ? '\t' + r.c.phone : '', r.c.bank || '', r.net, r.s.readyCount || 0, r.s.deduct || 0, r.pend, r.paid, r.kept, r.comm, r.orders]; }));
  }
  // hỏi lại rồi ghi "đã chuyển hoa hồng" cho mọi đơn tới hạn của một mã (dùng chung cho thẻ mã và bảng đối soát)
  function payoutAsk(c, reRender) {
    var st = c && c.id && S.stats[c.id];
    if (!st || !st.readyCount || dirty()) return;
    A.confirmDialog({ title: 'Ghi đã chuyển hoa hồng cho ' + c.code + '?',
      body: st.readyCount + ' đơn · ' + (st.deduct ? 'chuyển ' + money(st.net) + ' (' + money(st.ready) + ' − ' + money(st.deduct) + ' hoa hồng đã chi cho đơn bị hủy)' : money(st.ready)) + (c.bank ? ' · chuyển tới ' + c.bank : '') + '. Các đơn này sẽ chuyển sang “Đã chi” và có dòng ghi trong lịch sử đơn. Chỉ bấm khi đã chuyển khoản xong.',
      ok: 'Đã chuyển, ghi lại', cancel: 'Chưa' }).then(function (yes) {
      if (!yes) return;
      A.api('/admin/ctv/' + encodeURIComponent(c.id) + '/payout', { method: 'POST', body: {} }).then(function (r) {
        setData(r); reRender(); A.toast('Đã ghi chi ' + money(r.amount) + ' hoa hồng cho ' + r.count + ' đơn' + (r.deducted ? ' (đã trừ ' + money(r.deducted) + ' của ' + r.backCount + ' đơn hủy)' : '') + '.');
      }, A.apiFail);
    });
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
          '<small class="field__hint">' + (S.d.selfOk !== false ? 'Để liên hệ và đối soát. CTV tự đặt cho mình bằng mã này được giảm và có hoa hồng' + (S.d.selfMax ? ', tối đa ' + esc(S.d.selfMax) + ' lần' : '') + ' (nút “Cho CTV dùng mã cho đơn của chính mình” đang bật).' : 'Đơn có SĐT này không nhận mã (nút “Cho CTV dùng mã cho đơn của chính mình” đang tắt).') + '</small></label>' +
        '<label class="field"><span class="field__label">Địa chỉ CTV <small>(tùy chọn)</small></span><input type="text" ' + at('addr') + ' value="' + esc(c.addr) + '" maxlength="200" placeholder="Số nhà, đường, phường, tỉnh">' +
          '<small class="field__hint">' + (S.d.selfOk !== false ? 'Để liên hệ và gửi hàng mẫu.' : 'Đơn giao về địa chỉ này cũng không nhận mã.') + '</small></label>' +
        '<label class="field"><span class="field__label">Ngân hàng · STK nhận hoa hồng</span><input type="text" ' + at('bank') + ' value="' + esc(c.bank) + '" maxlength="160" placeholder="VD: Vietcombank · 0123456789 · NGUYEN VAN AN"></label>' +
        '<label class="field"><span class="field__label">Ghi chú nội bộ</span><input type="text" ' + at('note') + ' value="' + esc(c.note) + '" maxlength="500" placeholder="VD: HLV CLB Quận 7"></label>' +
      '</div>' +
      '<h4 class="bd-h"><span>1</span>Deal riêng <small>cộng thêm vào chương trình CTV chung, chỉ cho mã này</small></h4>' +
      (c.deals.length ? c.deals.map(function (dl, k) { return dealHtml(k, dl); }).join('') : '<p class="field__hint">Chưa có deal riêng: mã đang dùng chương trình CTV chung.</p>') +
      (c.deals.length < 20 ? '<button type="button" class="btn btn--line btn--sm" data-ctv-dadd>+ Thêm deal riêng</button>' : '') +
      // tiêu đề trung tính "Bảng giá của mã này" + ghi rõ trạng thái: mã chưa lưu / đang tắt thì CHƯA dùng được (bảng chỉ là xem trước)
      '<h4 class="bd-h"><span>2</span>Bảng giá của mã này <small>' + (!c.id ? '<b class="ctv-notyet">Chưa dùng được</b> · mã chưa lưu — đây là bảng xem trước, bấm Lưu thì mã mới có hiệu lực'
        : S.d.on === false ? '<b class="ctv-notyet">Chưa dùng được</b> · chương trình CTV đang tắt'
        : c.on === false ? '<b class="ctv-notyet">Chưa dùng được</b> · mã đang tắt'
        : 'mã đang bật · khách đặt bằng mã này hôm nay được giảm và CTV nhận như bảng dưới') + '</small></h4><div data-ctv-prev="' + i + '">' + prevHtml(c) + '</div>' +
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
      reconHtml() + rulesHtml() +
      '<div class="ctv-listhead"><h3 class="ctv-sec__h">Mã CTV <small>' + d.codes.length + ' mã</small></h3>' +
        (d.codes.length > 6 ? '<input type="search" class="ctv-search" data-ctv-q value="' + esc(S.q) + '" placeholder="Tìm mã, tên, SĐT…" aria-label="Tìm mã CTV">' : '') + '</div>' +
      (d.codes.length ? (list.length ? '<div class="bd-list">' + list.map(function (x) { return card(x.c, x.i); }).join('') + '</div>' : A.emptyHtml('Không có mã nào khớp', 'Thử tìm bằng chữ khác.'))
        : '<section class="panel bd-empty"><p>Chưa có mã CTV nào.</p><button type="button" class="btn btn--primary" data-ctv-add>+ Tạo mã CTV đầu tiên</button></section>');
    main.innerHTML = html;
  }

  // cập nhật các ô tính sẵn mà không vẽ lại (giữ con trỏ trong ô đang gõ)
  function refresh(main) {
    syncSave();
    [].forEach.call(main.querySelectorAll('[data-ctv-gpay]'), function (td) {
      var g = S.groups[+td.getAttribute('data-ctv-gpay')];
      if (g) { td.innerHTML = '<b>' + esc(gPay(g)) + '</b>'; td.closest('tr').classList.toggle('is-on', g.items.some(function (p) { return inRules(p.id); })); }
    });
    [].forEach.call(main.querySelectorAll('[data-ctv-ppay]'), function (td) {
      var p = prod(td.getAttribute('data-ctv-ppay')), r = p && (ruleOf(p.id) || { off: 0 });
      if (p) td.innerHTML = '<b>' + esc(money(p.price - Math.min(r.off, p.price))) + '</b>';
    });
    // ô của dòng ↔ ô từng mẫu: cập nhật các ô không đang gõ
    var act = document.activeElement;
    [].forEach.call(main.querySelectorAll('[data-ctv-grp]'), function (inp) {
      if (inp === act) return;
      var q = inp.getAttribute('data-ctv-grp').split(':'), g = S.groups[+q[0]]; if (!g) return;
      var v = gVal(g, q[1]); inp.value = v === null ? '' : moneyTxt(v); inp.placeholder = v === null ? 'khác nhau' : '0';
    });
    [].forEach.call(main.querySelectorAll('[data-ctv-pr]'), function (inp) {
      if (inp === act) return;
      var a = inp.getAttribute('data-ctv-pr'), at = a.lastIndexOf(':'), r = ruleOf(a.slice(0, at));
      inp.value = moneyTxt(r ? r[a.slice(at + 1)] : 0);
    });
    [].forEach.call(main.querySelectorAll('[data-ctv-prev]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-prev')]; if (c) el.innerHTML = prevHtml(c); });
    [].forEach.call(main.querySelectorAll('[data-ctv-head]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-head')]; if (c) el.innerHTML = headHtml(c); });
    [].forEach.call(main.querySelectorAll('[data-ctv-st]'), function (el) { var c = S.d.codes[+el.getAttribute('data-ctv-st')]; if (c) { var st = status(c); el.className = 'bd-st is-' + st[0]; el.textContent = st[1]; } });
  }
  function syncSave() {
    var b = document.querySelector('[data-ctv-save]'); if (b) b.disabled = !dirty() || S.busy;
    [].forEach.call(document.querySelectorAll('[data-ctv-payrow]'), function (x) {
      var c2 = S.d.codes[+x.getAttribute('data-ctv-payrow')], s2 = c2 && c2.id && S.stats[c2.id];
      x.disabled = dirty() || !s2 || !s2.readyCount;
    });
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
    main.addEventListener('change', function (e) {
      var t = e.target; if (S.d && t.hasAttribute && t.hasAttribute('data-ctv-month')) { S.month = t.value; reRender(); }
    });
    main.addEventListener('input', function (e) {
      var t = e.target; if (!S.d || !t.getAttribute) return;
      if (t.hasAttribute('data-ctv-month')) return;
      if (t.hasAttribute('data-ctv-q')) { S.q = t.value; var pos = t.selectionStart; reRender(); var n = main.querySelector('[data-ctv-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* bỏ qua */ } } return; }
      var g = t.getAttribute('data-ctv-g'), grp = t.getAttribute('data-ctv-grp'), pr = t.getAttribute('data-ctv-pr'), f = t.getAttribute('data-ctv'), dd = t.getAttribute('data-ctv-deal');
      var cardEl = t.closest('.ctv-card'), c = cardEl ? S.d.codes[+cardEl.getAttribute('data-i')] : null;
      if (t.hasAttribute('data-ctv-money')) fmtMoney(t);
      if (g) {
        if (g === 'on' || g === 'selfOk') { S.d[g] = t.checked; reRender(); return; }
        S.d[g] = Math.max(0, parseInt(t.value, 10) || 0);
      } else if (grp) {
        var gq = grp.split(':'), G = S.groups[+gq[0]], gv = moneyVal(t.value);
        if (G) { S.added[G.key] = true; G.items.forEach(function (p) { setRule(p.id, gq[1], gv); }); }
      } else if (pr) {
        var at = pr.lastIndexOf(':'), pp = prod(pr.slice(0, at)); if (pp) S.added[lineKey(pp.name)] = true; setRule(pr.slice(0, at), pr.slice(at + 1), moneyVal(t.value));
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
      if (t.hasAttribute('data-ctv-gadd')) {
        var GA = S.groups[+t.value]; if (!GA) return;
        S.added[GA.key] = true; reRender();
        var row = main.querySelector('tr[data-ctv-gkey="' + (window.CSS && CSS.escape ? CSS.escape(GA.key) : GA.key) + '"]'), first = row && row.querySelector('[data-ctv-grp]');
        if (first) { row.scrollIntoView({ block: 'center' }); first.focus(); }
        return;
      }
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
      // bảng Đối soát hoa hồng
      if (el.hasAttribute('data-ctv-recon-csv')) { reconCsv(); return; }
      if (el.hasAttribute('data-ctv-payrow')) { payoutAsk(L[+el.getAttribute('data-ctv-payrow')], reRender); return; }
      if (el.hasAttribute('data-ctv-jump')) {
        var ji = +el.getAttribute('data-ctv-jump'); S.q = ''; S.open[ji] = true; view(main);
        var jc = main.querySelector('.ctv-card[data-i="' + ji + '"]'); if (jc) jc.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      var gk = el.getAttribute('data-ctv-gopen');
      if (gk !== null) { S.gopen[gk] = !S.gopen[gk]; reRender(); return; }
      var gd = el.getAttribute('data-ctv-gdel');
      if (gd !== null) { var GD = S.groups[+gd]; if (GD) { GD.items.forEach(function (p) { setRule(p.id, 'off', 0); setRule(p.id, 'comm', 0); }); delete S.added[GD.key]; delete S.gopen[GD.key]; } reRender(); return; }
      var pd = el.getAttribute('data-ctv-pdel');
      if (pd !== null) { setRule(pd, 'off', 0); setRule(pd, 'comm', 0); reRender(); return; }
      if (el.hasAttribute('data-ctv-rclean')) { S.d.rules = S.d.rules.filter(function (r) { return !!prod(r.id); }); reRender(); return; }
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
      if (el.hasAttribute('data-ctv-payout')) payoutAsk(c, reRender);
    });
  }

  A.register('ctv', {
    title: 'Mã CTV',
    mount: function (main) { bind(main); load(main); },
    update: function (main, manual) { if (manual && !dirty()) load(main); },
    isDirty: dirty,
    dirtyText: function () { return 'Mã CTV có thay đổi chưa lưu.'; },
    discard: function () { S.d = null; S.orig = ''; },
    reset: function () { S.d = null; S.orig = ''; S.err = ''; S.open = {}; S.q = ''; S.month = null; },
  });
})();
