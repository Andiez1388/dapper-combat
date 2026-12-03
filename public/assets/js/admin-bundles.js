/* Dapper Combat — Quản trị: Combo mua kèm (bundle)
   Mỗi combo: chọn món chính (combo hiện trên trang của các món này) + món mua kèm, mức giảm theo bậc
   (chọn từ N món → giảm X% / X₫), áp cho cả combo hoặc chỉ món mua kèm, ngày chạy chiến dịch, bật / tắt.
   Có khung "Khách sẽ thấy" tính sẵn giá combo bằng đúng phép tính của web (bundle-core.js).
   Dữ liệu: GET / PUT /api/admin/bundles (máy chủ làm sạch ở lib/bundles.js). */
(function () {
  'use strict';
  var A = window.DCAdmin;
  if (!A) return;
  var esc = A.esc, money = function (n) { return A.money ? A.money(n) : (Math.round(n) || 0).toLocaleString('vi-VN') + '₫'; };
  var S = { d: null, orig: '', err: '', busy: false, prods: [], open: {}, today: '' };
  function dirty() { return !!S.d && JSON.stringify(S.d.items) !== S.orig; }
  function blank() { return { id: '', on: true, name: { vi: 'Combo mua kèm', en: '' }, note: { vi: '', en: '' }, main: [], items: [], type: 'pct', scope: 'all', tiers: [{ min: 1, value: 10 }], start: '', end: '' }; }
  function prod(id) { return S.prods.filter(function (p) { return p.id === id; })[0]; }
  function img(p) { var u = A.safeImg(p.img) || (p.colors && p.colors[0] && A.safeImg(p.colors[0][4] || '')); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span></span>'; }
  function status(b) {
    if (!b.on) return ['off', 'Đang tắt'];
    if (!b.main.length || !b.items.length) return ['warn', 'Thiếu món'];
    if (!b.tiers.length) return ['warn', 'Chưa có mức giảm'];
    if (b.start && S.today < b.start) return ['wait', 'Chạy từ ' + fmtD(b.start)];
    if (b.end && S.today > b.end) return ['off', 'Đã hết hạn ' + fmtD(b.end)];
    return ['on', b.end ? 'Đang chạy · đến ' + fmtD(b.end) : 'Đang chạy'];
  }
  function fmtD(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
  function offTxt(b, v) { return b.type === 'amount' ? money(v) : v + '%'; }

  function picker(i, key, b) {
    var other = key === 'main' ? b.items : b.main;
    return '<div class="bd-pick">' + S.prods.map(function (p) {
      var on = b[key].indexOf(p.id) > -1, dis = !on && key === 'items' && b.items.length >= 8;
      return '<button type="button" class="bd-chip' + (on ? ' on' : '') + (other.indexOf(p.id) > -1 ? ' other' : '') + '" data-bd-pick="' + key + '" data-id="' + esc(p.id) + '"' + (dis ? ' disabled' : '') + ' aria-pressed="' + on + '">' +
        img(p) + '<span><b>' + esc(p.name) + '</b><small>' + money(p.price) + (p.visible === false ? ' · đang ẩn' : '') + '</small></span><i aria-hidden="true"></i></button>';
    }).join('') + '</div>';
  }
  function preview(b) {
    var m = prod(b.main[0]), acc = b.items.map(prod).filter(function (p) { return p && (!m || p.id !== m.id); });
    if (!m || !acc.length || !window.DCBundle) return '<p class="field__hint">Chọn ít nhất 1 món chính và 1 món mua kèm để xem giá combo.</p>';
    var rows = [], n;
    for (n = 1; n <= acc.length; n++) {
      var t = DCBundle.tierFor(b, n), pick = acc.slice(0, n), full = m.price + pick.reduce(function (s, p) { return s + p.price; }, 0), sv = DCBundle.save(b, m.price, pick.map(function (p) { return p.price; }));
      rows.push('<tr><td>' + esc(m.name) + ' + ' + pick.map(function (p) { return esc(p.name); }).join(' + ') + '</td><td>' + money(full) + '</td><td>' + (t ? '−' + offTxt(b, t.value) : '—') + '</td><td><b>' + money(full - sv) + '</b></td><td class="bd-sv">' + (sv ? money(sv) : 'Chưa giảm') + '</td></tr>');
    }
    return '<table class="bd-prev"><thead><tr><th>Khách chọn</th><th>Giá gốc</th><th>Mức giảm</th><th>Giá combo</th><th>Tiết kiệm</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
      '<p class="field__hint">Ví dụ tính trên món chính đầu tiên (' + esc(m.name) + '). Trên web, khách bấm chọn / bỏ từng món mua kèm và thấy giá thay đổi ngay; giỏ hàng tự trừ tiền khi đủ món.</p>';
  }
  function card(b, i, n) {
    var st = status(b), open = S.open[i] !== false && (S.open[i] || n === 1 || !b.id);
    var sum = b.main.length + ' món chính · ' + b.items.length + ' món mua kèm · ' + (b.tiers.length ? b.tiers.map(function (t) { return 'từ ' + t.min + ' món −' + offTxt(b, t.value); }).join(', ') : 'chưa có mức giảm');
    var h = '<article class="bd-card' + (open ? ' is-open' : '') + '" data-i="' + i + '">' +
      '<header class="bd-top">' +
        '<label class="check set-switch" title="Bật / tắt combo"><input type="checkbox" data-bd="on"' + (b.on ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span></label>' +
        '<button type="button" class="bd-title" data-bd-open><b>' + esc(b.name.vi || 'Combo') + '</b><small>' + esc(sum) + '</small></button>' +
        '<span class="bd-st is-' + st[0] + '">' + esc(st[1]) + '</span>' +
        '<span class="bd-acts"><button type="button" class="btn btn--quiet btn--sm" data-bd-mv="-1"' + (i ? '' : ' disabled') + ' title="Ưu tiên lên">↑</button>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-bd-mv="1"' + (i < n - 1 ? '' : ' disabled') + ' title="Ưu tiên xuống">↓</button>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-bd-dup title="Nhân bản">Nhân bản</button>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-bd-del>Xóa</button></span>' +
      '</header>';
    if (!open) return h + '</article>';
    h += '<div class="bd-body">' +
      '<div class="grid2"><label class="field"><span class="field__label">Tên combo (khách thấy)</span><input type="text" data-bd="name.vi" value="' + esc(b.name.vi) + '" maxlength="60" placeholder="VD: Combo tập Boxing"></label>' +
      '<label class="field"><span class="field__label">Câu giới thiệu ngắn</span><input type="text" data-bd="note.vi" value="' + esc(b.note.vi) + '" maxlength="160" placeholder="VD: Đủ đồ cho buổi tập đầu tiên, rẻ hơn mua lẻ"></label></div>' +
      '<details class="bd-en"><summary>English</summary><div class="grid2"><label class="field"><span class="field__label">Name</span><input type="text" data-bd="name.en" value="' + esc(b.name.en) + '" maxlength="60"></label>' +
      '<label class="field"><span class="field__label">Short pitch</span><input type="text" data-bd="note.en" value="' + esc(b.note.en) + '" maxlength="160"></label></div></details>' +

      '<h4 class="bd-h"><span>1</span>Món chính <small>— combo hiện trên trang sản phẩm của các món này (khách mua 1 trong số đó)</small></h4>' + picker(i, 'main', b) +
      '<h4 class="bd-h"><span>2</span>Món mua kèm <small>— khách bấm chọn / bỏ từng món, tối đa 8 món · đang chọn ' + b.items.length + '</small></h4>' + picker(i, 'items', b) +

      '<h4 class="bd-h"><span>3</span>Ưu đãi</h4>' +
      '<div class="bd-seg">' +
        '<div class="bd-segg"><span class="field__label">Kiểu giảm</span><div class="seg">' +
          '<button type="button" data-bd-set="type:pct" class="' + (b.type === 'pct' ? 'on' : '') + '">Giảm %</button><button type="button" data-bd-set="type:amount" class="' + (b.type === 'amount' ? 'on' : '') + '">Giảm số tiền</button></div></div>' +
        '<div class="bd-segg"><span class="field__label">Giảm trên</span><div class="seg">' +
          '<button type="button" data-bd-set="scope:all" class="' + (b.scope === 'all' ? 'on' : '') + '">Cả combo</button><button type="button" data-bd-set="scope:items" class="' + (b.scope === 'items' ? 'on' : '') + '">Chỉ món mua kèm</button></div></div>' +
      '</div>' +
      '<div class="bd-tiers">' + b.tiers.map(function (t, j) {
        return '<div class="bd-tier"><span>Khách chọn từ</span><input type="number" min="1" max="10" data-bd-tier="' + j + ':min" value="' + t.min + '"><span>món mua kèm → giảm</span>' +
          '<input type="number" min="0" ' + (b.type === 'pct' ? 'max="90" step="0.5"' : 'step="1000"') + ' data-bd-tier="' + j + ':value" value="' + t.value + '"><span>' + (b.type === 'pct' ? '%' : '₫ mỗi combo') + '</span>' +
          (b.tiers.length > 1 ? '<button type="button" class="btn btn--quiet btn--sm" data-bd-tdel="' + j + '">Bỏ</button>' : '') + '</div>';
      }).join('') + (b.tiers.length < 5 ? '<button type="button" class="btn btn--line btn--sm" data-bd-tadd>+ Thêm bậc giảm</button>' : '') +
      '<p class="field__hint">Nhiều bậc để khách chọn thêm món, vd từ 1 món giảm 5%, từ 2 món giảm 10%, đủ 3 món giảm 15%. Số tiền giảm được làm tròn đến nghìn đồng và cộng dồn với mã giảm giá (mã áp trên giá sau combo).</p></div>' +

      '<h4 class="bd-h"><span>4</span>Thời gian chiến dịch <small>— để trống = chạy đến khi tắt</small></h4>' +
      '<div class="bd-dates"><label class="field"><span class="field__label">Bắt đầu</span><input type="date" data-bd="start" value="' + esc(b.start) + '"></label>' +
      '<label class="field"><span class="field__label">Kết thúc (hết ngày này)</span><input type="date" data-bd="end" value="' + esc(b.end) + '"></label></div>' +

      '<h4 class="bd-h"><span>5</span>Khách sẽ thấy</h4>' + preview(b) +
    '</div></article>';
    return h;
  }
  function view(main) {
    var d = S.d;
    var html = A.pageHead('Combo mua kèm', { eyebrow: 'Bán hàng', count: d ? d.items.length : false, stamp: false, refresh: false,
      actions: '<button class="btn btn--ghost" type="button" data-bd-add>+ Tạo combo</button><button class="btn btn--primary" type="button" data-bd-save' + (dirty() && !S.busy ? '' : ' disabled') + '>Lưu</button>' });
    if (!d) { main.innerHTML = html + (S.err ? A.errorHtml(S.err) : A.loadingHtml()); return; }
    html += '<section class="panel bd-intro"><p>Combo hiện thành khối <b>“Mua kèm tiết kiệm hơn”</b> trên trang của món chính. Khách tự chọn món mua kèm, thấy ngay giá combo và số tiền tiết kiệm. Giỏ hàng tự trừ tiền khi đủ món, kể cả khi khách thêm từng món riêng lẻ. Không bắt buộc, chỉ là gợi ý thêm.</p>' +
      '<p class="field__hint">Một sản phẩm thuộc nhiều combo đang chạy thì trang sản phẩm hiện combo xếp trên cùng. Dùng ↑ ↓ để chọn ưu tiên. Tắt combo hoặc hết ngày chiến dịch thì combo tự ẩn và giỏ hàng thôi giảm.</p></section>' +
      (d.items.length ? '<div class="bd-list">' + d.items.map(function (b, i) { return card(b, i, d.items.length); }).join('') + '</div>'
        : '<section class="panel bd-empty"><p>Chưa có combo nào.</p><button type="button" class="btn btn--primary" data-bd-add>+ Tạo combo đầu tiên</button></section>');
    main.innerHTML = html;
  }
  function setPath(o, path, v) { var ks = path.split('.'); for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; }
  function syncSave() { var b = document.querySelector('[data-bd-save]'); if (b) b.disabled = !dirty() || S.busy; }
  function load(main) {
    S.err = ''; view(main);
    Promise.all([A.api('/admin/bundles'), A.api('/admin/products').catch(function () { return []; })]).then(function (r) {
      S.d = { items: r[0].items }; S.today = r[0].today || ''; S.orig = JSON.stringify(S.d.items);
      S.prods = (r[1] || []).map(function (p) { return { id: p.id, name: p.name, price: +p.price || 0, img: p.img, colors: p.colors, visible: p.visible, pos: p.pos || 9999 }; })
        .sort(function (a, b) { return a.pos - b.pos; });
      view(main);
    }, function (e) { S.err = (e && e.message) || 'Không tải được.'; view(main); });
  }
  var BOUND = new WeakSet();
  function bind(main) {
    if (BOUND.has(main)) return; BOUND.add(main);
    var reRender = function () { var y = window.scrollY; view(main); window.scrollTo(0, y); };
    main.addEventListener('input', function (e) {
      var t = e.target, c = t.closest && t.closest('.bd-card'); if (!c || !S.d) return;
      var b = S.d.items[+c.getAttribute('data-i')], p = t.getAttribute('data-bd'), tr = t.getAttribute('data-bd-tier');
      if (p) { setPath(b, p, t.type === 'checkbox' ? t.checked : t.value); syncSave(); if (p === 'on') reRender(); return; }
      if (tr) { var q = tr.split(':'); b.tiers[+q[0]][q[1]] = Math.max(0, Number(t.value) || 0); syncSave(); }
    });
    main.addEventListener('change', function (e) {
      var t = e.target; if (!S.d || !(t.closest && t.closest('.bd-card'))) return;
      if (t.hasAttribute('data-bd-tier') || t.type === 'date') {
        var b = S.d.items[+t.closest('.bd-card').getAttribute('data-i')];
        b.tiers.sort(function (x, y) { return x.min - y.min; }); reRender();
      }
    });
    main.addEventListener('click', function (e) {
      if (!S.d) return;
      var el = e.target.closest('button'); if (!el) return;
      var c = el.closest('.bd-card'), i = c ? +c.getAttribute('data-i') : -1, L = S.d.items, b = L[i];
      if (el.hasAttribute('data-bd-add')) { L.unshift(blank()); S.open = { 0: true }; reRender(); return; }
      if (el.hasAttribute('data-bd-open')) { S.open[i] = !c.classList.contains('is-open'); reRender(); return; }
      if (el.hasAttribute('data-bd-pick')) {
        var k = el.getAttribute('data-bd-pick'), id = el.getAttribute('data-id'), arr = b[k], at = arr.indexOf(id);
        if (at > -1) arr.splice(at, 1); else arr.push(id);   // 1 món vừa là món chính vừa là món mua kèm: combo tự bỏ qua khi trùng với món đang xem
        reRender(); syncSave(); return;
      }
      if (el.hasAttribute('data-bd-set')) { var kv = el.getAttribute('data-bd-set').split(':'); b[kv[0]] = kv[1]; if (kv[0] === 'type') b.tiers = b.tiers.map(function (t) { return { min: t.min, value: kv[1] === 'pct' ? Math.min(t.value, 30) || 10 : t.value > 100 ? t.value : 50000 }; }); reRender(); return; }
      if (el.hasAttribute('data-bd-tadd')) { var last = b.tiers[b.tiers.length - 1] || { min: 0, value: 0 }; b.tiers.push({ min: last.min + 1, value: b.type === 'pct' ? last.value + 5 : last.value + 50000 }); reRender(); return; }
      if (el.hasAttribute('data-bd-tdel')) { b.tiers.splice(+el.getAttribute('data-bd-tdel'), 1); reRender(); return; }
      if (el.hasAttribute('data-bd-dup')) { var cp = JSON.parse(JSON.stringify(b)); cp.id = ''; cp.on = false; cp.name.vi = (cp.name.vi + ' (bản sao)').slice(0, 60); L.splice(i + 1, 0, cp); S.open = {}; S.open[i + 1] = true; reRender(); return; }
      if (el.hasAttribute('data-bd-mv')) { var j = i + +el.getAttribute('data-bd-mv'); if (j >= 0 && j < L.length) { var tmp = L[i]; L[i] = L[j]; L[j] = tmp; S.open = {}; reRender(); } return; }
      if (el.hasAttribute('data-bd-del')) {
        A.confirmDialog({ title: 'Xóa combo “' + (b.name.vi || '') + '”?', body: 'Khối combo sẽ biến mất khỏi trang sản phẩm sau khi bấm Lưu. Muốn tạm dừng thì tắt công tắc thay vì xóa.', ok: 'Xóa', cancel: 'Giữ lại' })
          .then(function (yes) { if (yes) { L.splice(i, 1); S.open = {}; reRender(); } });
        return;
      }
      if (el.hasAttribute('data-bd-save')) {
        S.busy = true; syncSave();
        A.api('/admin/bundles', { method: 'PUT', body: { items: L } }).then(function (d) {
          S.busy = false; S.d = { items: d.items }; S.orig = JSON.stringify(d.items); reRender(); A.toast('Đã lưu ' + d.items.length + ' combo.');
        }, function (er) { S.busy = false; syncSave(); A.apiFail(er); });
      }
    });
  }
  A.register('bundles', {
    title: 'Combo mua kèm',
    mount: function (main) { bind(main); load(main); },
    update: function (main, manual) { if (manual && !dirty()) load(main); },
    isDirty: dirty,
    dirtyText: function () { return 'Combo mua kèm có thay đổi chưa lưu.'; },
    discard: function () { S.d = null; S.orig = ''; },
    reset: function () { S.d = null; S.orig = ''; S.err = ''; S.open = {}; },
  });
})();
