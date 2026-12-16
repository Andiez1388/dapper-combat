/* Dapper Combat — lớp dùng chung cho mọi trang: gọi API, giỏ hàng dùng chung, nhớ ngôn ngữ, dữ liệu sản phẩm */
(function () {
  var DC = window.DC = {};

  /* Facebook Pixel (/admin → Thiết lập → Thương hiệu & menu): gửi sự kiện chuẩn khi trang đã gắn Pixel
     (không gửi khi /admin mở trang để "Xem trên trang") */
  DC.track = function (ev, params) {
    try { if (typeof window.fbq === 'function' && !/[?&]cms=/.test(location.search)) window.fbq('track', ev, params || {}); } catch (e) { /* bỏ qua */ }
  };
  // gửi xong đơn hàng / đăng ký / yêu cầu tư vấn → Purchase / Lead
  var trackSent = function (path, body, d) {
    if (path === '/orders') DC.track('Purchase', { value: d.total, currency: 'VND', content_type: 'product', content_ids: (body.items || []).map(function (i) { return i.id; }), num_items: (body.items || []).reduce(function (n, i) { return n + (i.qty || 0); }, 0) });
    else if (path === '/registrations') DC.track('Lead', { content_name: body.program || 'registration' });
    else if (path === '/consults') DC.track('Lead', { content_name: 'setup' });
    else if (path === '/subscribe') DC.track('Lead', { content_name: 'newsletter' });
  };

  // lỗi trả về có err.status: mã HTTP (vd 404), 0 = mất mạng
  /* ô "đồng ý chính sách bảo mật" (Luật Bảo vệ dữ liệu cá nhân 2025) cho form đặt hàng, đăng ký khóa học, tư vấn:
     DC.consent.html() vẽ ô (giữ trạng thái khi form vẽ lại); DC.api chặn gửi nếu ô đang hiện mà chưa tick, có tick thì gửi kèm consent: true */
  var CONSENT_PATHS = { '/orders': 1, '/registrations': 1, '/consults': 1 };
  DC.consent = {
    on: false,
    html: function (cls) {
      var en = DC.lang() === 'en';
      return '<label class="dc-consent' + (cls ? ' ' + cls : '') + '"><input type="checkbox" data-dc-consent' + (DC.consent.on ? ' checked' : '') + '><span>' +
        DC.tx('global.consent.1', 'Tôi đã đọc và đồng ý với ', 'I have read and agree to the ') +
        '<a href="/trang/chinh-sach-bao-mat" target="_blank" rel="noopener">' + DC.tx('global.consent.2', 'Chính sách bảo mật', 'Privacy policy') + '</a>' +
        DC.tx('global.consent.3', ' và ', ' and ') +
        '<a href="/trang/dieu-khoan-su-dung" target="_blank" rel="noopener">' + DC.tx('global.consent.4', 'Điều khoản sử dụng', 'Terms of use') + '</a>' +
        DC.tx('global.consent.5', ' của Dapper Combat.', '.') + '</span></label>';
    },
    // ô đang hiện trên trang (form đang mở)
    box: function () { return [].filter.call(document.querySelectorAll('[data-dc-consent]'), function (b) { return b.offsetParent !== null || b.getClientRects().length; })[0] || null; },
  };
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.matches && t.matches('[data-dc-consent]')) {
      DC.consent.on = t.checked;
      [].forEach.call(document.querySelectorAll('[data-dc-consent]'), function (b) { b.checked = t.checked; b.closest('.dc-consent').classList.remove('is-err'); });
    }
  });
  DC.api = function (path, body, method) {
    if (body && !method && CONSENT_PATHS[path]) {
      var box = DC.consent.box();
      if (box && !box.checked) {
        var lab = box.closest('.dc-consent'); lab.classList.add('is-err');
        try { lab.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* bỏ qua */ }
        var ce = new Error(DC.tx('global.consent.err', 'Vui lòng tick ô đồng ý với Chính sách bảo mật để tiếp tục.', 'Please tick the box to agree to the Privacy policy.'));
        ce.status = 400; ce.consent = true;
        return Promise.reject(ce);
      }
      if (box) body.consent = true;
    }
    return fetch('/api' + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || DC.tx('global.err.send', 'Không gửi được, vui lòng thử lại.', 'Could not send, please try again.')); e.status = r.status; e.data = d; throw e; }
        if (body && !method) trackSent(path, body, d);
        return d;
      });
    }, function () {
      var e = new Error(DC.tx('global.err.net', 'Mất kết nối mạng. Kiểm tra mạng rồi thử lại.', 'Network error. Check your connection and try again.'));
      e.status = 0;
      throw e;
    });
  };

  /* thiết lập trong /admin → Thiết lập (phí giao hàng, học phí, mã giảm giá…) */
  DC.setting = function (path, def) {
    var v = String(path).split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, window.__CMS && window.__CMS.s);
    return v == null ? def : v;
  };
  // số tiền theo tên biến (vd "found.price", "gt.from") — giống lib/settings.js
  DC.fee = function (name) {
    var c = DC.setting('course', null), sh = DC.setting('shop', null);
    if (!c || !sh) return null;
    var v = {
      'found.price': c.foundPrice, 'found.deposit': c.foundDeposit, 'hssv.month': c.hssvMonth, 'hssv.price': c.hssvMonth * c.hssvMonths,
      'mem.price': c.memMonth, 'ship.free': sh.freeShip, 'ship.fee': sh.shipFee, 'ship.express': sh.expressFee,
    };
    var min = Infinity;
    DC.gtPackages().forEach(function (k) { v['gt.' + k.months] = k.price; v['gt.' + k.months + '.mo'] = k.mo; v['gt.' + k.months + '.save'] = k.save; min = Math.min(min, k.mo); });
    v['gt.from'] = min === Infinity ? 0 : min;
    return v[name] == null ? null : v[name];
  };
  // gói Group Training (/admin → Thiết lập → Học phí) kèm giá mỗi tháng và tiền tiết kiệm so với gói ít tháng nhất — giống lib/settings.js
  DC.gtPackages = function () {
    var list = DC.setting('course.gtPackages', []) || [];
    var base = list.slice().sort(function (a, b) { return a.months - b.months; })[0], per = base ? base.price / base.months : 0;
    return list.map(function (k) { return { months: k.months, price: k.price, note: k.note || {}, label: k.label || {}, best: !!k.best, isBase: k === base,
      mo: Math.round(k.price / k.months / 1000) * 1000, save: Math.max(0, Math.round(per * k.months - k.price)) }; });
  };
  // thời gian giao (ngày làm việc) — /admin → Thiết lập → Bán hàng
  DC.eta = function () { var e = DC.setting('shop.eta', null) || {}, d = { stdMin: 2, stdMax: 4, exp: 1, cutoff: 15 }; Object.keys(d).forEach(function (k) { if (e[k] != null && !isNaN(e[k])) d[k] = +e[k]; }); return d; };
  // ngày có lớp (T2…CN): ≥ 3 ngày liền nhau → "T2 – T7", còn lại "T2 · T4 · T6" — giống lib/settings.js
  var DAYS = { vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };
  var HOURS_DAYS = { '1-6': ['Thứ 2 – Thứ 7', 'Mon – Sat'], '0-6': ['Thứ 2 – Chủ nhật', 'Mon – Sun'], '1-5': ['Thứ 2 – Thứ 6', 'Mon – Fri'], '1-6,0': ['Thứ 2 – Chủ nhật', 'Mon – Sun'] };
  DC.daysText = function (days, en) {
    var names = DAYS[en ? 'en' : 'vi'], on = [0, 1, 2, 3, 4, 5, 6].filter(function (i) { return days && days[i]; });
    if (on.length >= 3 && on[on.length - 1] - on[0] === on.length - 1) return names[on[0]] + ' – ' + names[on[on.length - 1]];
    return on.map(function (i) { return names[i]; }).join(' · ');
  };
  // biến của lịch tập: {sched.<chương trình>.<lớp/ca>} giờ học, {….days} ngày có lớp (hàng đầu tiên khớp)
  DC.schedTokens = function (en) {
    var t = {};
    (DC.setting('course.scheduleRows', []) || []).forEach(function (r) {
      if (!r || !r.prog) return;
      var k = 'sched.' + r.prog + (r.opt ? '.' + r.opt : '');
      if (t[k] != null) return;
      t[k] = r.time || ''; t[k + '.days'] = DC.daysText(r.days, en);
    });
    return t;
  };
  // điền biến trong chữ — giống lib/settings.js: {found.price} → 8.900.000 (VI) / 8,900,000 (EN); {found.start} → 02.01.2026;
  // {ship.eta} → 2–4; {hours.days} → Thứ 2 – Thứ 7; {sched.gt.am} → 06:00 – 07:30 …; biến không có → ""
  DC.tok = function (text, en) {
    if (typeof text !== 'string' || text.indexOf('{') < 0) return text;
    var sched = null;
    // "{ship.free}đ" → "{ship.free}₫" (chữ in hoa biến đ thành Đ, trông như số 0: "1.000.0000") — giống lib/settings.js
    text = text.replace(/(\{(?:found|gt|hssv|mem|ship)\.[A-Za-z0-9.-]+\})đ/g, '$1₫');
    return text.replace(/\{((?:found|gt|hssv|mem|ship|promo|hours|sched|biz|vat|cod)\.[A-Za-z0-9.-]+)\}/g, function (m, k) {
      if (k === 'vat.pct') return String(DC.setting('shop.vatNow', 8));
      if (k === 'cod.pct') return String(DC.setting('shop.checkout.codDeposit.pct', 20));
      if (k.indexOf('biz.') === 0) {
        var gym = [DC.cfg('addr1', ''), DC.cfg('addr2', '')].filter(Boolean).join(', ');
        var B = { name: DC.cfg('company', '') || 'Dapper Combat', tax: DC.cfg('taxId', ''), date: DC.cfg('bizDate', ''), office: DC.cfg('regAddr', '') || gym, gym: gym,
          rep: DC.cfg('legalRep', ''), phone: DC.cfg('phone', ''), email: DC.cfg('email', ''), zalo: DC.cfg('zalo', ''), site: location.host };
        return B[k.slice(4)] != null ? DC.esc(B[k.slice(4)]) : '';
      }
      if (k === 'hssv.months') return String(DC.setting('course.hssvMonths', 3));
      if (k === 'promo.codes') return '';                       // mã giảm giá không còn công khai (kiểm tra qua /api/promo)
      if (k === 'found.start') { var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(DC.setting('course.foundStart', ''))); return d ? d[3] + '.' + d[2] + '.' + d[1] : ''; }
      if (k === 'ship.eta') { var e = DC.eta(); return e.stdMin === e.stdMax ? String(e.stdMin) : e.stdMin + '–' + e.stdMax; }
      if (k === 'ship.eta.exp') return String(DC.eta().exp);
      if (k === 'ship.now.from') return DC.shipNow().from;
      if (k === 'ship.now.to') return DC.shipNow().to;
      if (k === 'ship.now.eta') { var w = DC.shipNow(); return w.hMin === w.hMax ? String(w.hMin) : w.hMin + '–' + w.hMax; }
      if (k === 'hours.open') return DC.cfg('hoursOpen', '06:00');
      if (k === 'hours.close') return DC.cfg('hoursClose', '21:30');
      if (k === 'hours.days') return (HOURS_DAYS[DC.cfg('hoursDays', '1-6')] || HOURS_DAYS['1-6'])[en ? 1 : 0];
      if (k.indexOf('sched.') === 0) { sched = sched || DC.schedTokens(en); return sched[k] != null ? sched[k] : ''; }
      var n = DC.fee(k);
      return n == null ? '' : Math.round(n).toLocaleString(en ? 'en-US' : 'vi-VN');
    });
  };
  /* giao ngay nội thành (Lalamove): khung giờ nhận đơn theo giờ Việt Nam — cùng phép thử với server (lib/settings.js nowOpen) */
  DC.shipNow = function () {
    var n = DC.setting('shop.now', null) || {};
    return { from: n.from || '08:00', to: n.to || '18:00', hMin: n.hMin != null ? +n.hMin : 1, hMax: n.hMax != null ? +n.hMax : 3, freeOk: !!n.freeOk };
  };
  DC.nowOpen = function () {
    var w = DC.shipNow(), m = function (v) { var p = String(v).split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
    var d = new Date(Date.now() + 7 * 3600e3), cur = d.getUTCHours() * 60 + d.getUTCMinutes(), a = m(w.from), b = m(w.to);
    return a <= b ? cur >= a && cur < b : cur >= a || cur < b;
  };
  // giao hỏa tốc chỉ trong TP.HCM: cùng phép thử với server
  DC.isHcm = function (c) { return /ho\s*chi\s*minh|hcm|sai\s*gon/i.test(String(c || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd')); };
  /* danh mục sản phẩm (/admin → Danh mục sản phẩm): [{ id, name:{vi,en}, desc, material, weight, warranty, guide, hidden }] */
  DC.cats = function () { return DC.setting('shop.categories', []) || []; };
  DC.cat = function (id) { return DC.cats().filter(function (c) { return c.id === id; })[0] || null; };
  DC.catName = function (id, en) { var c = DC.cat(id); return c ? (en && c.name.en ? c.name.en : c.name.vi) : id; };
  DC.warranty = function (def) {
    var w = DC.setting('shop.warranty', null), o = {};
    Object.keys(def).forEach(function (k) { o[k] = String(w && w[k] != null ? w[k] : def[k]); });
    return o;
  };

  /* nội dung sửa trong /admin: DC.x("khóa", 0 = VI | 1 = EN, "mặc định") — chữ đã ẩn trả về "" */
  // window.__CMS nạp ngay sau file này (/assets/data/cms.js) → luôn đọc lúc gọi
  var cms = function () { return window.__CMS || {}; };
  // "Xem trên trang" cho chữ do JS vẽ: đánh dấu chữ đó bằng ký tự ẩn để tìm lại sau khi trang vẽ xong
  var LOC = (location.search.match(/[?&]cms=([^&]+)/) || [])[1], MARK = '⁣';
  LOC = LOC ? decodeURIComponent(LOC) : '';
  // link do JS vẽ (trường loại "Đường dẫn"): bản sửa trong /admin nằm ở __CMS.ln
  DC.x = function (k, side, def) {
    if (cms().ln && cms().ln[k] != null) return cms().ln[k];
    if (cms().h && cms().h[k]) return '';
    var c = cms().t && cms().t[k];
    var v = DC.tok(c && c[side] != null && c[side] !== '' ? c[side] : def, side === 1);
    return k === LOC && typeof v === 'string' && v && !/^[\d.,\s/:#?=-]+$/.test(v) && !/^\/|^https?:/.test(v) ? MARK + v + MARK : v;
  };
  DC.m = function (k, def) { return (cms().m && cms().m[k]) || def; };
  DC.cfg = function (k, def) { return (cms().c && cms().c[k]) || def; };
  // icon trong JS: icon thay trong /admin (đã ghép sẵn kích thước của icon cũ), "" nếu đã ẩn
  DC.i = function (k, def) { if (cms().h && cms().h[k]) return ''; return (cms().i && cms().i[k]) || def; };
  /* danh sách do JS vẽ: DC.list("khóa", function ($k) { return [ …mục… ]; })
     /admin lưu { order: [mã mục…], add: { mã mới: { from: mã mục mẫu } } } — mục mới dựng lại từ mục mẫu với khóa chữ "…@mã mới" */
  var same = function (k) { return k; };
  same.v = same;
  DC.list = function (key, make) {
    var base = make(same), o = cms().l && cms().l[key];
    if (!o || !o.order) return base;
    var out = [];
    o.order.forEach(function (id) {
      if (/^\d+$/.test(id)) { if (base[id - 1] !== undefined) out.push(base[id - 1]); return; }
      var a = o.add && o.add[id];
      if (!a) return;
      var k = function (x) { return x + '@' + id; };
      k.v = function (x) { return x + '~' + id; };            // mã riêng (vd lựa chọn trong form) không trùng mục mẫu
      var it = make(k)[a.from - 1];
      if (it !== undefined) out.push(it);
    });
    return out;
  };

  /* mục menu (home / shop / course / services) có hiện không — bật / tắt ở /admin → Thiết lập → Thương hiệu; mục lạ (thêm ở Chữ trên trang) luôn hiện */
  DC.navOn = function (k) { var n = DC.setting('brand.nav', null); return !n || n[k] !== false; };
  /* menu máy tính: chốt nhãn + ẩn / hiện THEO ĐƯỜNG DẪN của từng mục (các trang gán theo thứ tự nên lệch khi có mục bị tắt),
     thêm mục "Founders' Story" cuối menu; menu điện thoại thêm Câu chuyện Founders. Bật / tắt ở /admin → Thiết lập → Thương hiệu & menu */
  (function () {
    var en = function () { return !!(DC.lang && DC.lang() === 'en'); };
    var NAV = {
      '/': ['home', 'global.mnav.1', 'Trang chủ', 'Home'], '/shop': ['shop', 'global.mnav.3', 'Cửa hàng', 'Shop'],
      '/khoa-hoc': ['course', 'global.mnav.5', 'Khóa học', 'Courses'], '/dich-vu-setup': ['services', 'global.mnav.7', 'Dịch vụ Setup', 'Gym Setup'],
      '/xep-hang': ['ranking', 'global.mnav.15', 'Academy Ranking', 'Academy Ranking'], '/truyen-nghe': ['career', 'global.mnav.20', 'Truyền Nghề', 'Pro Pathways'],
      '/cau-chuyen-founders': ['founders', '', 'Founders’ Story', 'Founders’ Story'], '/kien-thuc': ['blog', '', 'Kiến thức Boxing', 'Boxing Knowledge'],
    };
    /* tab "Hợp tác với chúng tôi" (/hop-tac): miếng đỏ bên phải logo + khối đỏ trong menu điện thoại — kiểu dáng ở hop-tac-tab.css */
    var glove = function (c) {
      return '<path fill="' + c + '" d="M1.6 14.6l6-1.4c.6-.1 1 .2 1 .8v16.4c0 .6-.4.9-1 .8l-6-1.4c-.4-.1-.6-.4-.6-.8V15.4c0-.4.2-.7.6-.8zM10.6 13.8C13 8.6 17.6 6 22.2 6c5.2 0 7.6 4 7.6 10.2v5.6c0 6.2-3.4 10-9.4 10-3.8 0-7.2-.8-9.8-2z"/>' +
        '<path d="M14.6 20.4 20.4 18" stroke="#D4372E" stroke-width="9.2" stroke-linecap="round"/><path d="M14.6 20.4 20.4 18" stroke="' + c + '" stroke-width="5.8" stroke-linecap="round"/>';
    };
    var gloves = function () {
      return '<svg viewBox="0 0 60.4 36" fill="none" aria-hidden="true"><g class="npt-l">' + glove('#fff') + '</g><g class="npt-r"><g transform="matrix(-1 0 0 1 60.4 0)">' + glove('#0b0b0b') + '</g></g>' +
        '<path class="npt-s" d="M30.2 3.6V-.8M25.6 4.2l-2-3.4M34.8 4.2l2-3.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';
    };
    function partner() {
      // chữ, tên người liên hệ, bật / tắt: /admin → Hợp tác với chúng tôi (window.__CMS.pt)
      var P = (window.__CMS && window.__CMS.pt) || { on: true, a: ['Hợp tác', 'Partner'], b: ['với chúng tôi', 'with us'], who: '', role: ['', ''] };
      var e = en(), i = e ? 1 : 0, a = P.a[i], b = P.b[i], cur = location.pathname === '/hop-tac', pm = document.querySelector('#pgMenu a[href="/hop-tac"]');
      if (!P.on) { if (pm) pm.remove(); return; }
      if (pm && pm.getAttribute('data-pg-vi') !== P.a[0] + ' ' + P.b[0]) { pm.setAttribute('data-pg-vi', P.a[0] + ' ' + P.b[0]); pm.setAttribute('data-pg-en', P.a[1] + ' ' + P.b[1]); pm.textContent = a + ' ' + b; }
      var box = document.querySelector('.nav .nav-right, .pg-nav .pg-right'), tab = box && box.querySelector('.npt');
      if (box && !tab) {
        box.insertAdjacentHTML('afterbegin', '<a class="npt" href="/hop-tac"' + (cur ? ' aria-current="page"' : '') + '>' + gloves() + '<span class="npt-tx"><b></b><small></small></span></a>');
        tab = box.querySelector('.npt');
        var nav = box.closest('.nav');
        if (nav) { var away = function () { nav.classList.toggle('npt-away', window.scrollY > 160); }; window.addEventListener('scroll', away, { passive: true }); away(); }
      }
      if (tab && tab.getAttribute('data-l') !== a) { tab.setAttribute('data-l', a); tab.classList.toggle('npt-long', a.length > 10 || b.length > 15); tab.querySelector('b').textContent = a; tab.querySelector('small').textContent = b; }
      var ml = document.querySelector('#mnPanel .mn-links');
      if (ml && !document.querySelector('#mnPanel .mn-partner')) {
        ml.insertAdjacentHTML('beforebegin', '<a class="mn-partner" href="/hop-tac">' + gloves() + '<span><b>' + DC.esc(a + ' ' + b) + '</b>' + (P.who ? '<small>' + DC.esc((e ? 'Talk to ' : 'Gặp ') + (P.role[i] ? P.role[i] + ' ' : '') + P.who) + '</small>' : '') + '</span><i aria-hidden="true">→</i></a>');
      }
    }
    function fix() {
      var ul = document.querySelector('.nav .nav-links');
      if (ul) {
        var li = ul.querySelector('[data-nav-k="founders"]');
        if (!li) { li = document.createElement('li'); li.setAttribute('data-nav-k', 'founders'); li.innerHTML = '<a href="/cau-chuyen-founders"></a>'; }
        if (li !== ul.lastElementChild) ul.appendChild(li);
        // mục "Kiến thức" (bài viết Boxing) đứng ngay trước Founders' Story
        var kt = ul.querySelector('[data-nav-k="blog"]');
        if (!kt) { kt = document.createElement('li'); kt.setAttribute('data-nav-k', 'blog'); kt.innerHTML = '<a href="/kien-thuc"></a>'; }
        if (kt.nextElementSibling !== li) ul.insertBefore(kt, li);
        Array.prototype.forEach.call(ul.children, function (item) {
          var a = item.querySelector(':scope>a'); if (!a) return;
          var m = NAV[a.getAttribute('href')]; if (!m) return;
          var label = m[1] ? DC.x(m[1], en() ? 1 : 0, en() ? m[3] : m[2]) : (en() ? m[3] : m[2]);
          if (m[0] === 'ranking' && /pro pathways|truyền nghề/i.test(label)) label = 'Academy Ranking';   // nhãn cũ bị gán nhầm
          if (m[0] === 'career') {
            // Truyền Nghề / Pro Pathways: chữ đỏ + dấu nhỏ "Độc quyền / Exclusive" bên dưới (chữ sửa ở Chữ trên trang: global.navpro.b)
            var badge = DC.x('global.navpro.b', en() ? 1 : 0, en() ? 'Exclusive' : 'Độc quyền'), sig = label + '|' + badge;
            if (a.getAttribute('data-pro') !== sig) {
              a.setAttribute('data-pro', sig); a.classList.add('nav-pro');
              a.innerHTML = '<span class="nav-pro-t">' + DC.esc(label) + '</span><span class="nav-pro-b" aria-hidden="true">' + DC.esc(badge) + '</span>';
            }
          } else if (a.textContent !== label) a.textContent = label;
          var show = DC.navOn(m[0]);
          if ((item.style.display === 'none') === show) item.style.display = show ? '' : 'none';
        });
      }
      // trang /truyen-nghe có menu riêng (.tn-site, chữ do trang tự đổi) → dấu vẽ bằng CSS từ thuộc tính data-pro-b
      var tp = document.querySelector('.tn-site a[href="/truyen-nghe"]');
      if (tp) { var tb = DC.x('global.navpro.b', en() ? 1 : 0, en() ? 'Exclusive' : 'Độc quyền'); if (tp.getAttribute('data-pro-b') !== tb) tp.setAttribute('data-pro-b', tb); if (!tp.classList.contains('tn-pro')) tp.classList.add('tn-pro'); }
      // menu điện thoại: mục Truyền Nghề cũng đỏ + dấu "Độc quyền"
      var mp = document.querySelector('.mn-links a[href="/truyen-nghe"]');
      if (mp && !mp.classList.contains('mn-pro')) {
        mp.classList.add('mn-pro');
        var mb = mp.querySelector('b');
        if (mb) mb.insertAdjacentHTML('afterend', '<span class="nav-pro-b mn-pro-b">' + DC.esc(DC.x('global.navpro.b', en() ? 1 : 0, en() ? 'Exclusive' : 'Độc quyền')) + '</span>');
      }
      partner();
      var mn = document.querySelector('.mn-links');
      if (mn && DC.navOn('blog') && !mn.querySelector('[data-mn-blog]')) {
        var kn = mn.querySelectorAll('.mn-link').length + 1;
        mn.insertAdjacentHTML('beforeend', '<a class="mn-link" data-mn-blog href="/kien-thuc"><em>' + (kn < 10 ? '0' : '') + kn + '</em><span><b>' + DC.esc(en() ? 'Boxing knowledge' : 'Kiến thức Boxing') +
          '</b><small>' + DC.esc(en() ? 'Guides · tips · gear' : 'Kỹ thuật · trang bị · lộ trình') + '</small></span><i>→</i></a>');
      }
      if (mn && DC.navOn('founders') && !mn.querySelector('[data-mn-founders]')) {
        var n = mn.querySelectorAll('.mn-link').length + 1;
        mn.insertAdjacentHTML('beforeend', '<a class="mn-link" data-mn-founders href="/cau-chuyen-founders"><em>' + (n < 10 ? '0' : '') + n + '</em><span><b>' + DC.esc(en() ? 'Founders’ Story' : 'Câu chuyện Founders') +
          '</b><small>' + DC.esc(en() ? 'Real people · real work' : 'Người thật · việc thật') + '</small></span><i>→</i></a>');
      }
    }
    /* hàng chữ menu chạm logo / nút bên phải (nhiều mục bật cùng lúc, nhãn dài như "Kiến thức Boxing"):
       thu gọn khoảng cách → chữ nhỏ hơn → nếu vẫn chật thì dùng nút menu ☰ như màn hình nhỏ */
    function fitNav() {
      var nav = document.querySelector('.nav'), ul = nav && nav.querySelector('.nav-links');
      if (!ul) return;
      nav.classList.remove('nav-fit1', 'nav-fit2', 'nav-compact');
      if (getComputedStyle(ul).display === 'none') return;
      var over = function () {
        // ô lưới của hàng menu rộng tới sát logo → đo theo chữ thật (mục cuối đang hiện), không theo khung ô
        var l = ul.getBoundingClientRect(), right = l.left;
        Array.prototype.forEach.call(ul.children, function (li) { var r = li.getBoundingClientRect(); if (r.width > 0) right = Math.max(right, r.right); });
        var lg = nav.querySelector('.nav-logo'), rg = nav.querySelector('.nav-right');
        var lr = lg && lg.getBoundingClientRect(), rr = rg && rg.getBoundingClientRect();
        var after = function (r) { return r && r.width > 0 && r.left > l.left + 40; };
        return (after(lr) && right > lr.left + 1) ||                       // chữ menu đè lên logo
          (after(lr) && after(rr) && rr.left > lr.left && lr.right > rr.left - 14) ||   // logo bị đẩy sát nút bên phải
          (after(rr) && right > rr.left - 14);                                  // chữ menu sát nút bên phải
      };
      if (!over()) return;
      nav.classList.add('nav-fit1'); if (!over()) return;
      nav.classList.add('nav-fit2'); if (!over()) return;
      nav.classList.add('nav-compact');
    }
    var fitT = 0, fitSoon = function () { clearTimeout(fitT); fitT = setTimeout(fitNav, 60); };
    window.addEventListener('resize', fitSoon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
    if (window.MutationObserver) document.addEventListener('DOMContentLoaded', function () {
      fix(); fitNav();
      new MutationObserver(function () { fix(); fitSoon(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  })();
  /* mục "Xếp hạng" trên menu máy tính: menu thả xuống Lịch sự kiện · Ranking võ sĩ · Thông tin võ sĩ (trang /su-kien, /xep-hang, /vo-si) */
  DC.navDrop = function (lang) {
    var s = lang === 'en' ? 1 : 0, cur = location.pathname;
    var item = function (k, url, vi, en) { return '<li><a href="' + url + '"' + (cur === url ? ' aria-current="page"' : '') + '>' + DC.esc(DC.x(k, s, s ? en : vi)) + '</a></li>'; };
    return '<li class="dc-dd" data-nav-k="ranking"><a href="/xep-hang" aria-haspopup="true">' + DC.esc(DC.x('global.mnav.15', s, 'Academy Ranking')) + '</a><ul class="dc-dd-menu">' +
      item('global.mnav.17', '/su-kien', 'Lịch sự kiện', 'Events') + item('global.mnav.18', '/xep-hang', 'Ranking võ sĩ', 'Fighter rankings') + item('global.mnav.19', '/vo-si', 'Thông tin võ sĩ', 'Fighters') + '</ul></li>';
  };
  /* mã VietQR thật (tài khoản cài ở /admin → Thanh toán): quét bằng app ngân hàng, MoMo hoặc ZaloPay, có sẵn số tiền + nội dung */
  DC.pay = function () { return (window.__CMS && window.__CMS.p) || null; };
  /* thanh toán online (/admin → Thanh toán online) đã bật + cấu hình: vnpay = thẻ, installment = trả góp VNPay (từ installmentMin đồng),
     auto = chuyển khoản tự xác nhận (SePay) */
  DC.payOnline = function () { var o = DC.setting('shop.payOnline', null) || {}; return { vnpay: !!o.vnpay, installment: !!o.installment, installmentMin: Number(o.installmentMin) || 0, auto: !!o.auto }; };
  // chưa cài tài khoản nhận tiền (/admin → Thanh toán): KHÔNG vẽ mã QR mẫu (khách có thể tưởng là mã thật) → báo sẽ gửi thông tin chuyển khoản sau
  DC.payPending = function () {
    return '<div class="dc-qr-wait" role="note"><b>' + DC.tx('global.qr.wait.t', 'Thông tin chuyển khoản', 'Bank transfer details') + '</b><span>' +
      DC.tx('global.qr.wait.d', 'Dapper Combat sẽ gửi số tài khoản và mã QR khi gọi xác nhận. Vui lòng chưa chuyển khoản trước khi được xác nhận.',
        'Dapper Combat will send the account number and QR code when we call to confirm. Please do not transfer before confirmation.') + '</span></div>';
  };
  // ảnh mã QR công ty (/admin → Thiết lập → Bán hàng → Trang thanh toán): dùng khi chọn "khách quét ảnh QR", hoặc khi chưa nhập số tài khoản
  DC.payQrImage = function () { var ck = DC.setting('shop.checkout', null) || {}; return ck.qrImage || ''; };
  DC.payQr = function (ref, amount) {
    var p = DC.pay(), ck = DC.setting('shop.checkout', null) || {}, img = ck.qrImage || '';
    if (img && (ck.qrMode === 'image' || !p)) {
      return '<img class="dc-vietqr dc-qr-static" src="' + DC.esc(img) + '" alt="' + DC.esc(DC.tx('global.qr.company', 'Mã QR công ty', 'Company QR code')) + '" width="200" height="200">' +
        '<p class="dc-qr-static-note">' + DC.tx('global.qr.static', 'Sau khi quét, nhập đúng số tiền và nội dung chuyển khoản bên cạnh.', 'After scanning, enter the exact amount and transfer note shown here.') + '</p>';
    }
    if (!p) return null;
    var note = DC.payNoteClean(ref);
    var url = 'https://img.vietqr.io/image/' + encodeURIComponent(p.bin) + '-' + encodeURIComponent(p.acc) + '-compact2.png?amount=' + (Math.round(amount) || 0) +
      '&addInfo=' + encodeURIComponent(note) + '&accountName=' + encodeURIComponent(p.holder);
    return '<img class="dc-vietqr" src="' + url + '" alt="VietQR ' + DC.esc(p.bank) + '" width="200" height="200">';
  };
  // nội dung chuyển khoản: chữ không dấu, số, khoảng trắng (mẫu ở Thiết lập → Bán hàng → Trang thanh toán, vd "DC871627 COC")
  DC.payNoteClean = function (ref) { return String(ref || '').replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); };
  // thông tin chuyển khoản dạng chữ (khi khách không quét được mã)
  DC.payLines = function (ref, noNote) {
    var p = DC.pay();
    if (!p) return '';
    var row = function (k, v) { return '<div><span>' + k + '</span><b>' + DC.esc(v) + '</b></div>'; };
    return '<div class="dc-paylines">' + row(DC.tx('global.slip.bank', 'Ngân hàng', 'Bank'), p.bank) + row(DC.tx('global.slip.acc', 'Số tài khoản', 'Account no.'), p.acc) +
      (p.holder ? row(DC.tx('global.slip.holder', 'Chủ tài khoản', 'Account name'), p.holder) : '') + (noNote ? '' : row(DC.tx('global.slip.note', 'Nội dung chuyển khoản', 'Transfer note'), DC.payNoteClean(ref))) + '</div>';
  };
  /* thông tin chuyển khoản kèm nút "Sao chép" từng dòng — khách chép số tài khoản / số tiền / nội dung vào app ngân hàng
     o = { amount: số tiền (chép dạng số trơn), amountText: số tiền đã định dạng, note: nội dung chuyển khoản } */
  DC.payCopyRows = function (o) {
    var p = DC.pay();
    if (!p) return '';
    o = o || {};
    var esc = DC.esc, T = DC.tx;
    var row = function (k, shown, copy, key) {
      return '<div class="dc-cprow' + (key ? ' is-key' : '') + '"><span>' + esc(k) + '</span><b>' + esc(shown) + '</b>' +
        (copy ? '<button type="button" class="dc-copy" data-dc-copy="' + esc(copy) + '">' + esc(T('global.copy', 'Sao chép', 'Copy')) + '</button>' : '<i></i>') + '</div>';
    };
    var amt = Math.round(Number(o.amount) || 0), note = o.note ? DC.payNoteClean(o.note) : '';
    return '<div class="dc-cprows">' + row(T('global.slip.bank', 'Ngân hàng', 'Bank'), p.bank) +
      row(T('global.slip.acc', 'Số tài khoản', 'Account no.'), p.acc, p.acc, true) +
      (p.holder ? row(T('global.slip.holder', 'Chủ tài khoản', 'Account name'), p.holder, p.holder) : '') +
      (amt ? row(T('global.slip.amount', 'Số tiền', 'Amount'), o.amountText || amt.toLocaleString('vi-VN') + '₫', String(amt), true) : '') +
      (note ? row(T('global.slip.note', 'Nội dung chuyển khoản', 'Transfer note'), note, note, true) : '') + '</div>';
  };
  // nút "Sao chép" (data-dc-copy): chép vào bộ nhớ tạm, đổi chữ thành "Đã chép ✓" một lúc
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dc-copy]');
    if (!b) return;
    e.preventDefault();
    var txt = b.getAttribute('data-dc-copy') || '';
    if (!b.getAttribute('data-lab')) b.setAttribute('data-lab', b.textContent);
    var done = function () {
      b.textContent = DC.tx('global.copied', 'Đã chép ✓', 'Copied ✓'); b.classList.add('ok');
      clearTimeout(b._dcT); b._dcT = setTimeout(function () { b.textContent = b.getAttribute('data-lab'); b.classList.remove('ok'); }, 1600);
    };
    var old = function () {   // trình duyệt cũ / trang không HTTPS: chép bằng ô chữ ẩn
      var t = document.createElement('textarea');
      t.value = txt; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch (x) { /* không chép được: vẫn báo để khách tự chọn chữ */ }
      t.remove(); done();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, old); else old();
  });
  /* lưu ảnh mã QR về máy: trên điện thoại không quét được mã đang hiện trên chính màn hình đó →
     lưu ảnh rồi mở app ngân hàng / MoMo / ZaloPay → quét mã từ ảnh trong thư viện.
     src cùng tên miền (/api/slip/…/qr/…, ảnh tải lên) → luôn ra file PNG; ảnh từ nơi khác → mở ảnh ở tab mới để khách nhấn giữ lưu */
  DC.qrSave = function (src, name) {
    name = String(name || 'VietQR').replace(/[^\w.-]+/g, '-') + '.png';
    var same = /^\/(?!\/)/.test(src) || src.indexOf(location.origin + '/') === 0;
    if (!same || !window.fetch || !window.URL) { window.open(src, '_blank', 'noopener'); return; }
    var give = function (blob) {
      var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
      // điện thoại (iPhone / Android): bảng chia sẻ có sẵn "Lưu ảnh"
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
        navigator.share({ files: [file] }).catch(function () {});
        return;
      }
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    };
    var toPng = function (blob) {   // VietQR có lúc trả SVG → vẽ lại thành PNG (thư viện ảnh / app ngân hàng không đọc SVG)
      if (blob.type === 'image/png') return give(blob);
      var img = new Image(), u = URL.createObjectURL(blob);
      img.onload = function () {
        var c = document.createElement('canvas'), w = Math.max(img.naturalWidth || 0, 600), h = Math.round(w * ((img.naturalHeight || 1) / (img.naturalWidth || 1)));
        c.width = w; c.height = h || w;
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { if (b) give(b); else window.open(src, '_blank', 'noopener'); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(u); window.open(src, '_blank', 'noopener'); };
      img.src = u;
    };
    fetch(src, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(toPng).catch(function () { window.open(src, '_blank', 'noopener'); });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dc-qrsave]');
    if (!b) return;
    e.preventDefault();
    DC.qrSave(b.getAttribute('data-dc-qrsave'), b.getAttribute('data-name'));
  });
  document.addEventListener('DOMContentLoaded', function () { if (DC.pay()) document.documentElement.classList.add('dc-pay-real'); });

  /* logo tải ở /admin → Thiết lập → Thương hiệu: thay biểu tượng DC trên thanh menu, chữ thương hiệu ở menu điện thoại, trang 404, phiếu, trang phụ */
  DC.logo = function () { return DC.setting('brand.logo', '') || ''; };
  // chữ thương hiệu dùng làm logo: có logo tải lên → ảnh logo (chữ thương hiệu làm chữ thay thế)
  DC.logoHtml = function (text) {
    var logo = DC.logo();
    return logo ? '<img class="dc-logo-img dc-brand-img" src="' + DC.esc(logo) + '" alt="' + DC.esc(String(text || '').replace(/<[^>]*>/g, '')) + '">' : text;
  };
  document.addEventListener('DOMContentLoaded', function () {
    var logo = DC.setting('brand.logo', '');
    if (!logo) return;
    document.querySelectorAll('[data-dc-logo]').forEach(function (el) { el.innerHTML = DC.logoHtml(el.textContent.trim()); });
    document.querySelectorAll('svg.nav-logo-mark').forEach(function (svg) {
      var r = svg.getBoundingClientRect(), img = document.createElement('img');
      img.src = logo; img.alt = ''; img.className = 'nav-logo-mark dc-logo-img';
      img.style.height = (r.height || 28) + 'px'; img.style.width = 'auto'; img.style.objectFit = 'contain';
      // logo tải lên thường đã có chữ thương hiệu → ẩn chữ đứng cạnh để không lặp, chữ đó thành alt của ảnh
      var link = svg.parentNode, word = link && link.querySelector('[data-cms="global.brand"]');
      if (word) { img.alt = word.textContent.trim(); word.style.display = 'none'; }
      svg.replaceWith(img);
    });
  });
  // chữ trong HTML đã sửa: đặt lại theo ngôn ngữ đang chọn (dùng cho trang có bộ dịch theo câu như Trang chủ)
  // onlyNew: chỉ mục thêm mới trong danh sách (khóa có "@") — bộ dịch sẵn của trang không biết các mục này
  DC.applyCms = function (onlyNew) {
    var t = cms().t || {}, side = DC.lang() === 'en' ? 1 : 0;
    Object.keys(t).forEach(function (k) {
      if (t[k][side] == null || (onlyNew && k.indexOf('@') < 0)) return;
      document.querySelectorAll('[data-cms="' + k + '"]').forEach(function (el) {
        var v = DC.tok(t[k][side], side === 1), attr = el.getAttribute('data-cms-attr');
        if (attr) el.setAttribute(attr, v.replace(/<[^>]*>/g, ''));
        else if (el.tagName !== 'TITLE' && el.tagName !== 'META') el.innerHTML = v;
      });
    });
  };
  // đổi ngôn ngữ (thuộc tính lang của <html>) → đặt lại chữ cho mục thêm mới
  if (window.MutationObserver) new MutationObserver(function () { DC.applyCms(true); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  /* khu vực đã ẩn trong /admin → ẩn luôn link mục lục / nút cuộn tới nó */
  function hideDeadLinks() {
    document.querySelectorAll('a[href^="#"], [data-go]').forEach(function (a) {
      var id = a.getAttribute('data-go') || (a.getAttribute('href') || '').slice(1);
      if (!id || !/^[\w-]+$/.test(id)) return;
      var t = document.getElementById(id);
      if (t && t.closest('[data-cms-off]')) a.style.display = 'none';
    });
  }
  window.addEventListener('load', function () { hideDeadLinks(); setTimeout(hideDeadLinks, 800); });

  DC.lang = function () { return document.documentElement.lang === 'en' ? 'en' : 'vi'; };
  DC.t = function (vi, en) { return DC.lang() === 'en' ? en : vi; };
  // chữ sửa được trong /admin theo ngôn ngữ đang chọn
  DC.tx = function (k, vi, en) { var e = DC.lang() === 'en'; return DC.x(k, e ? 1 : 0, e ? en : vi); };

  /* trang phụ (/trang/<slug>) đang hiển thị — link tới trang chưa đăng thì ẩn */
  DC.pageLive = function (slug) { var pg = cms().pg; return !Array.isArray(pg) || pg.indexOf(String(slug)) > -1; };
  DC.linkLive = function (href) { var m = /^\/trang\/([\w-]+)/.exec(String(href || '')); return !m || DC.pageLive(m[1]); };

  /* sản phẩm: đường dẫn, tên theo ngôn ngữ, tên màu */
  DC.pslug = function (p) { return p && p.slug ? String(p.slug) : DC.slug(p && p.name); };
  DC.pname = function (p, en) { if (!p) return ''; if (en === undefined) en = DC.lang() === 'en'; return en && p.nameEn ? p.nameEn : p.name; };
  var COLORS = { red: ['Đỏ', 'Red'], black: ['Đen', 'Black'], white: ['Trắng', 'White'], grey: ['Xám', 'Grey'], navy: ['Navy', 'Navy'], orange: ['Cam', 'Orange'] };
  // màu [mã, hex, tên VI, tên EN]: tên riêng của sản phẩm → tên màu chung (shop.col.<mã>) → mã màu
  DC.colorName = function (p, key, en) {
    if (en === undefined) en = DC.lang() === 'en';
    var c = p && Array.isArray(p.colors) ? p.colors.filter(function (x) { return x && x[0] === key; })[0] : null;
    if (c && en && c[3]) return c[3];
    if (c && !en && c[2]) return c[2];
    if (COLORS[key]) return DC.x('shop.col.' + key, en ? 1 : 0, COLORS[key][en ? 1 : 0]);
    return (c && c[2]) || key;
  };
  DC.product = function (id) { return (window.__DC_PRODUCTS || []).filter(function (p) { return p.id === id; })[0] || null; };

  /* chữ tĩnh có bản tiếng Anh trong thuộc tính data-en (chân trang, trang 404, trang phụ…): đổi theo ngôn ngữ;
     chữ đã sửa trong /admin (data-cms) lấy từ __CMS; aria-label tiếng Anh trong data-aria-en */
  var VI_TXT = typeof WeakMap === 'function' ? new WeakMap() : null;
  DC.applyEn = function () {
    if (!VI_TXT) return;
    var en = DC.lang() === 'en';
    document.querySelectorAll('[data-en]').forEach(function (el) {
      if (!VI_TXT.has(el)) VI_TXT.set(el, el.innerHTML);
      var k = el.getAttribute('data-cms'), d = el.getAttribute('data-en');
      el.innerHTML = en ? DC.tok(k ? DC.x(k, 1, d) : d, true) : VI_TXT.get(el);
    });
    document.querySelectorAll('[data-aria-en]').forEach(function (el) {
      if (el.dataset.ariaVi == null) el.dataset.ariaVi = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', en ? el.getAttribute('data-aria-en') : el.dataset.ariaVi);
    });
    DC.bizLine(); DC.seo(); DC.footer();
  };
  /* chân trang (footer.dcf — trang chủ, Khóa học, Shop): nút mạng xã hội ghi rõ tên, thêm hàng mạng xã hội nếu trang chưa có,
     nút "Lên đầu trang", chữ DAPPER COMBAT cỡ lớn ở đáy */
  DC.footer = function () {
    var c = cms().c || {}, en = DC.lang() === 'en';
    var NAMES = { fb: 'Facebook', facebook: 'Facebook', ig: 'Instagram', insta: 'Instagram', instagram: 'Instagram', yt: 'YouTube', youtube: 'YouTube', zalo: 'Zalo', tt: 'TikTok', tiktok: 'TikTok' };
    document.querySelectorAll('footer.dcf').forEach(function (f) {
      var brand = f.querySelector('.footer-grid > :first-child');
      if (brand && !f.querySelector('.footer-social')) {
        var links = [['Facebook', c.facebook || 'https://facebook.com/dappercombat'], ['Instagram', c.instagram], ['Zalo', c.zalo || 'https://zalo.me/dappercombat'], ['YouTube', c.youtube]].filter(function (x) { return /^https?:\/\//.test(x[1] || ''); });
        if (links.length) brand.insertAdjacentHTML('beforeend', '<div class="footer-social dcf-social-auto">' + links.map(function (x) { return '<a class="social-btn" href="' + DC.esc(x[1]) + '" target="_blank" rel="noopener">' + x[0] + '</a>'; }).join('') + '</div>');
      }
      f.querySelectorAll('.social-btn').forEach(function (a) {
        var t = (a.textContent || '').trim(), k = t.toLowerCase();
        if (NAMES[k]) a.textContent = NAMES[k];
        if (!a.querySelector('.dcf-arr')) a.insertAdjacentHTML('beforeend', '<span class="dcf-arr" aria-hidden="true">↗</span>');
      });
      var bottom = f.querySelector('.footer-bottom');
      if (bottom && !bottom.querySelector('.dcf-top')) {
        var right = document.createElement('div'); right.className = 'dcf-right';
        var badge = bottom.querySelector('.footer-badge'); if (badge) right.appendChild(badge);
        right.insertAdjacentHTML('beforeend', '<button type="button" class="dcf-top" data-aria-en="Back to top" aria-label="Lên đầu trang"><span data-en="Back to top">Lên đầu trang</span> ↑</button>');
        bottom.appendChild(right);
        right.querySelector('.dcf-top').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
      }
      var top = bottom && bottom.querySelector('.dcf-top span'); if (top) top.textContent = en ? 'Back to top' : 'Lên đầu trang';
      // dải thông tin: Liên hệ · Thanh toán · Giao hàng · Chứng nhận (lấy từ /admin → Liên hệ, Thiết lập)
      var band = f.querySelector('.dcf-band');
      if (!band) { band = document.createElement('div'); band.className = 'dcf-band'; var g = f.querySelector('.footer-grid'); if (g) g.insertAdjacentElement('afterend', band); }
      band.innerHTML = DC.footerBand(en);
      if (!f.querySelector('.dcf-mark')) f.insertAdjacentHTML('beforeend', '<div class="dcf-mark" aria-hidden="true"><span>DAPPER COMBAT</span></div>');
    });
    DC.footerFit();
  };
  DC.footerBand = function (en) {
    var c = cms().c || {}, esc = DC.esc, T = function (vi, e) { return en ? e : vi; };
    var I = {
      pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
      phone: '<path d="M6.6 3.5h2.6l1.4 4-2 1.4a12 12 0 0 0 6.5 6.5l1.4-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>',
      mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1"/><path d="M4 6.5l8 6 8-6"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
      bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
      truck: '<path d="M3 6.5h11v9H3zM14 9.5h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>',
      gift: '<rect x="4" y="9" width="16" height="11"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z"/>',
    };
    var ic = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[k] + '</svg>'; };
    var li = function (k, html) { return '<li>' + ic(k) + '<span>' + html + '</span></li>'; };
    var addr = [c.addr1, c.addr2].filter(Boolean).join(', ');
    var contact = (addr ? li('pin', c.maps ? '<a href="' + esc(c.maps) + '" target="_blank" rel="noopener">' + esc(addr) + '</a>' : esc(addr)) : '') +
      (c.phone ? li('phone', T('Hotline: ', 'Hotline: ') + '<a class="dcf-hot" href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(String(c.phone).replace(/^(\d{4})(\d{3})(\d{3,4})$/, '$1 $2 $3')) + '</a>') : '') +
      (c.email ? li('mail', '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>') : '') +
      li('clock', esc(DC.tok('{hours.days} · {hours.open}–{hours.close}', en)));
    // phương thức thanh toán: ẩn ô đã tắt ở Thiết lập → Thanh toán
    var ck = (DC.setting('shop.checkout', null) || {}).pay || {}, dep = (DC.setting('shop.checkout', null) || {}).codDeposit || {};
    var PM = [['bank', 'pm-qr', 'VietQR'], ['momo', 'pm-momo', 'MoMo'], ['zalopay', 'pm-zalo', 'ZaloPay'], ['vnpay', 'pm-visa', 'VISA'], ['vnpay', 'pm-mc', 'Mastercard'], ['vnpay', 'pm-atm', 'ATM'], ['installment', 'pm-isp', T('Trả góp', 'Instalments')], ['cod', 'pm-cod', 'COD']];
    var chips = PM.filter(function (x) { return ck[x[0]] !== false; }).map(function (x) { return '<span class="dcf-pm ' + x[1] + '" title="' + esc(x[2]) + '"><b>' + esc(x[2]) + '</b></span>'; }).join('');
    var payNote = [T('Quét mã QR chuyển khoản', 'Scan-to-pay QR transfer'), ck.cod !== false && dep.on ? T('COD đặt cọc ' + (dep.pct || 20) + '%', 'COD with ' + (dep.pct || 20) + '% deposit') : '', ck.installment !== false ? T('Trả góp qua thẻ tín dụng', 'Credit-card instalments') : ''].filter(Boolean).join(' · ');
    // giao hàng
    var now = DC.setting('shop.expressEnabled', true), free = DC.fee('ship.free');
    var ship = (now ? li('bolt', T('Giao ngay TP.HCM trong ', 'Same-day in HCMC within ') + esc(DC.tok('{ship.now.eta}', en)) + T(' tiếng', 'h') + ' · Lalamove') : '') +
      li('truck', T('Toàn quốc ', 'Nationwide ') + esc(DC.tok('{ship.eta}', en)) + T(' ngày làm việc', ' business days') + ' · Viettel Post') +
      (free ? li('gift', T('Miễn phí giao cho đơn từ ', 'Free shipping over ') + esc(Math.round(free).toLocaleString(en ? 'en-US' : 'vi-VN')) + '₫') : '');
    var col = function (cls, h, body) { return '<div class="dcf-b ' + cls + '"><h2>' + h + '</h2>' + body + '</div>'; };
    return col('dcf-contact', T('Liên hệ', 'Contact'), '<ul class="dcf-list">' + contact + '</ul>') +
      (chips ? col('dcf-pay', T('Phương thức thanh toán', 'Payment methods'), '<div class="dcf-pms">' + chips + '</div><p class="dcf-note">' + esc(payNote) + '</p>') : '') +
      col('dcf-ship', T('Giao hàng', 'Delivery'), '<ul class="dcf-list">' + ship + '</ul>');
  };
  // chữ DAPPER COMBAT ở đáy: tự canh cỡ chữ cho vừa đúng bề ngang chân trang
  DC.footerFit = function () {
    document.querySelectorAll('footer.dcf .dcf-mark').forEach(function (m) {
      var s = m.firstElementChild; if (!s) return;
      s.style.fontSize = '100px';
      var w = s.getBoundingClientRect().width, W = m.clientWidth;
      if (w > 0 && W > 0) s.style.fontSize = Math.floor(100 * W / w * 0.985) + 'px';
    });
  };
  window.addEventListener('resize', function () { clearTimeout(DC._ffT); DC._ffT = setTimeout(DC.footerFit, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { DC.footerFit && DC.footerFit(); });
  /* dòng thông tin doanh nghiệp ở chân trang: tên · MST · địa chỉ · điện thoại · email (/admin → Liên hệ); ẩn nếu chưa có tên và MST */
  DC.bizLine = function () {
    var c = cms().c || {}, en = DC.lang() === 'en', esc = DC.esc;
    var company = String(c.company || '').trim(), tax = String(c.taxId || '').trim(), mail = String(c.email || '').trim();
    var date = String(c.bizDate || '').trim(), office = String(c.regAddr || '').trim(), rep = String(c.legalRep || '').trim();
    var html = !company && !tax ? '' : [company ? esc(company) : '',
      tax ? esc(DC.x('global.biz.tax', en ? 1 : 0, en ? 'Tax ID: ' : 'MST: ') + tax + (date ? (en ? ', issued ' : ', cấp ngày ') + date : '')) : '',
      office ? esc((en ? 'Registered office: ' : 'Trụ sở: ') + office) : esc([c.addr1, c.addr2].filter(Boolean).join(', ')),
      rep ? esc((en ? 'Legal representative: ' : 'Người đại diện: ') + rep) : '',
      c.phone ? '<a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a>' : '',
      mail ? '<a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a>' : ''].filter(Boolean).join(' · ');
    // logo "Đã thông báo Bộ Công Thương" (chỉ có sau khi được xác nhận)
    // đúng đoạn mã Bộ Công Thương cấp: <a href title="Đã xác nhận với Bộ Công Thương"><img alt="Đã xác nhận" style="height:44px"></a>
    var moitTag = '<a class="dc-moit" href="' + esc(c.moitUrl || '') + '" target="_blank" rel="noopener" title="' + (en ? 'Confirmed with the Ministry of Industry and Trade' : 'Đã xác nhận với Bộ Công Thương') + '"><img src="' + esc(c.moitImg || '') + '" alt="' + (en ? 'Confirmed' : 'Đã xác nhận') + '" style="height:44px;" loading="lazy"></a>';
    if (html && /^https?:\/\/([\w-]+\.)*gov\.vn\//i.test(c.moitUrl || '') && /^https?:\/\/([\w-]+\.)*gov\.vn\//i.test(c.moitImg || ''))
      html += '<br>' + moitTag;
    // chân trang mới (footer.dcf): tên công ty 1 dòng riêng, các thông tin còn lại xếp gọn
    var parts = !company && !tax ? [] : [tax ? esc(DC.x('global.biz.tax', en ? 1 : 0, en ? 'Tax ID: ' : 'MST: ') + tax + (date ? (en ? ', issued ' : ', cấp ngày ') + date : '')) : '',
      office ? esc((en ? 'Registered office: ' : 'Trụ sở: ') + office) : esc([c.addr1, c.addr2].filter(Boolean).join(', ')),
      rep ? esc((en ? 'Legal representative: ' : 'Người đại diện: ') + rep) : '',
      c.phone ? '<a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a>' : '',
      mail ? '<a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a>' : ''].filter(Boolean);
    var hasMoit = html.indexOf('<a class="dc-moit"') > -1;
    var html2 = !html ? '' : '<span class="dcf-legal">' + (company ? '<b class="dcf-co">' + esc(company) + '</b>' : '') + '<span class="dcf-info">' + parts.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</span></span>' + (hasMoit ? moitTag : '');   // logo Bộ Công Thương bên phải thông tin doanh nghiệp
    var moitOk = /^https?:\/\/([\w-]+\.)*gov\.vn\//i.test(c.moitUrl || '') && /^https?:\/\/([\w-]+\.)*gov\.vn\//i.test(c.moitImg || '');
    if (!html2 && moitOk) html2 = '<span class="dcf-legal"></span>' + moitTag;   // chưa điền thông tin doanh nghiệp: vẫn hiện logo ở chân trang
    document.querySelectorAll('[data-dc-biz]').forEach(function (el) { var f = !!el.closest('footer.dcf'); el.innerHTML = f ? html2 : html; el.hidden = !(f ? html2 : html); });
    return html;
  };
  /* tiêu đề tab + mô tả theo ngôn ngữ (SEO tiếng Anh sửa ở /admin → Chữ trên trang → SEO) — trang tự đặt tiêu đề (Shop) thì dùng DC.onTitle */
  var SEO_EN = {
    home: ['Dapper Combat — Boxing & Fight Lifestyle in Saigon', 'Dapper Combat — structured Boxing classes, gear & apparel for fighters, and Boxing gym setup services in Ho Chi Minh City.'],
    shop: ['Shop — Dapper Combat', 'Dapper Combat Boxing gloves, tees, hoodies and training accessories. Nationwide delivery, free shipping on orders from {ship.free}₫.'],
    course: ['Boxing Courses — Dapper Combat', 'Boxing programs at Dapper Combat: 12-week Foundation, Group Training, student classes, Membership and 1-on-1 PT. Free trial for new students.'],
    services: ['Boxing Gym Setup — Dapper Combat', 'Design consulting, equipment supply and turnkey Boxing gym setup. Free survey in Ho Chi Minh City, builds nationwide.'],
  };
  var SEO_VI = null;
  DC.seo = function () {
    if (typeof DC.onTitle === 'function') { try { DC.onTitle(); } catch (e) {} }
    var t = document.querySelector('title[data-cms$=".seo.title"]'), d = document.querySelector('meta[name="description"][data-cms$=".seo.desc"]');
    if (!t && !d) return;
    if (!SEO_VI) SEO_VI = { t: document.title, d: d ? d.getAttribute('content') : '' };
    var en = DC.lang() === 'en', page = ((t || d).getAttribute('data-cms') || '').split('.')[0], def = SEO_EN[page] || [];
    if (t && typeof DC.onTitle !== 'function') document.title = en ? DC.tok(DC.x(page + '.seo.title', 1, def[0] || SEO_VI.t), true).replace(/<[^>]*>/g, '') : SEO_VI.t;
    if (d) d.setAttribute('content', en ? DC.tok(DC.x(page + '.seo.desc', 1, def[1] || SEO_VI.d), true).replace(/<[^>]*>/g, '') : SEO_VI.d);
  };
  /* nhóm link (vd "Chính sách") không còn link nào hiển thị (trang chưa đăng) → ẩn cả nhóm */
  DC.hideEmptyGroups = function () {
    document.querySelectorAll('[data-dc-hide-empty]').forEach(function (g) {
      var any = [].some.call(g.querySelectorAll('a[href]'), function (a) { return DC.linkLive(a.getAttribute('href')) && !a.closest('[data-cms-off]'); });
      [].forEach.call(g.querySelectorAll('a[href^="/trang/"]'), function (a) { if (!DC.linkLive(a.getAttribute('href'))) (a.closest('[data-cms-item]') || a).style.display = 'none'; });
      g.hidden = !any;
    });
  };
  document.addEventListener('DOMContentLoaded', function () { DC.applyEn(); DC.hideEmptyGroups(); });
  if (window.MutationObserver) new MutationObserver(function () { DC.applyEn(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  DC.esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // đăng ký nhận tin: trả về lỗi (vd email sai, mất mạng) để form báo cho khách
  DC.subscribe = function (email, source) { return DC.api('/subscribe', { email: email, source: source, lang: DC.lang() }); };

  /* giỏ hàng: { "id::size::color": số lượng } — Home và Shop dùng chung, đồng bộ giữa các tab */
  var CART = 'dc_cart';
  DC.cart = {
    load: function () {
      try { var o = JSON.parse(localStorage.getItem(CART) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
      catch (e) { return {}; }
    },
    save: function (o) { try { localStorage.setItem(CART, JSON.stringify(o || {})); } catch (e) {} },
    count: function (o) { o = o || DC.cart.load(); return Object.keys(o).reduce(function (s, k) { return s + (o[k] || 0); }, 0); },
    onChange: function (fn) { window.addEventListener('storage', function (e) { if (e.key === CART) fn(DC.cart.load()); }); },
    // giỏ giữ nhiều hơn số còn trong kho → bớt lại (theo tổng số của từng sản phẩm, mọi size / màu); trả về true nếu có đổi
    clamp: function (o, find) {
      var used = {}, changed = false;
      Object.keys(o).forEach(function (k) {
        var p = find(k.split('::')[0]);
        if (!p) return;
        var a = k.split('::');
        if (/^cx-/.test(a[2] || '')) { if (!DC.cx) return; if (!DC.cx.get(a[2]) || !(p.custom && p.custom.on)) { delete o[k]; changed = true; } else if (o[k] > 20) { o[k] = 20; changed = true; } return; }   // thiết kế riêng: làm theo đơn
        var left = DC.stock(p) - (used[p.id] || 0);
        if (DC.hasVariants(p)) left = Math.min(left, DC.vstock(p, a[1], a[2]));     // tồn kho theo size × màu
        var q = Math.min(o[k], left);
        if (q < o[k]) changed = true;
        if (q > 0) { o[k] = q; used[p.id] = (used[p.id] || 0) + q; } else delete o[k];
      });
      return changed;
    },
  };
  // số còn trong kho (server gửi kèm sản phẩm); thiếu số liệu → không giới hạn
  DC.stock = function (p) { return p && p.stock != null && !isNaN(p.stock) ? Math.max(0, Math.floor(+p.stock)) : Infinity; };
  DC.soldOut = function (p) { return DC.stock(p) <= 0; };
  /* tồn kho theo size × màu (stockBy = { "<size>::<mã màu>": số }): ô thiếu / 0 = hết hàng; không chia theo biến thể → theo cả sản phẩm */
  DC.hasVariants = function (p) { return !!(p && p.stockBy && typeof p.stockBy === 'object'); };
  DC.vstock = function (p, size, color) {
    if (!DC.hasVariants(p)) return DC.stock(p);
    var n = +p.stockBy[size + '::' + color];
    return isNaN(n) ? 0 : Math.max(0, Math.floor(n));
  };
  /* giá theo size (Quản trị → Sản phẩm → Giá theo size): sizeAdd = { "<size>": số tiền cộng thêm vào giá bán } */
  DC.sizeAdd = function (p, size) {
    var o = p && p.sizeAdd, n = o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, size) ? Math.round(+o[size]) : 0;
    return n > 0 && isFinite(n) ? n : 0;
  };
  DC.sizePrice = function (p, size) { return (+(p && p.price) || 0) + DC.sizeAdd(p, size); };
  // bản sao sản phẩm với giá / giá gốc của size (giá gốc cộng cùng số tiền → mức tiết kiệm giữ nguyên); size không cộng thêm → trả lại đúng sản phẩm
  DC.atSize = function (p, size) {
    var add = DC.sizeAdd(p, size);
    if (!add) return p;
    var q = {}; for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) q[k] = p[k];
    q.price = (+p.price || 0) + add; if (p.old) q.old = +p.old + add;
    return q;
  };
  // biến thể đầu tiên còn hàng (ưu tiên size / màu cho trước) → [size, màu]
  DC.firstVariant = function (p, size, color) {
    var sizes = size != null ? [size].concat(p.sizes) : p.sizes, cols = (p.colors || []).map(function (c) { return c[0]; });
    if (color != null) cols = [color].concat(cols);
    for (var i = 0; i < sizes.length; i++) for (var j = 0; j < cols.length; j++) if (DC.vstock(p, sizes[i], cols[j]) > 0) return [sizes[i], cols[j]];
    return [size != null ? size : p.sizes[0], color != null ? color : cols[0]];
  };

  /* sản phẩm yêu thích: danh sách mã sản phẩm trong localStorage "dc_fav", dùng chung Trang chủ và Shop */
  var FAV = 'dc_fav';
  DC.fav = {
    list: function () { try { var a = JSON.parse(localStorage.getItem(FAV) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } },
    has: function (id) { return DC.fav.list().indexOf(id) > -1; },
    set: function (id, on) {
      var a = DC.fav.list().filter(function (x) { return x !== id; });
      if (on) a.unshift(id);
      try { localStorage.setItem(FAV, JSON.stringify(a.slice(0, 100))); } catch (e) {}
      return on;
    },
    toggle: function (id) { return DC.fav.set(id, !DC.fav.has(id)); },
    onChange: function (fn) { window.addEventListener('storage', function (e) { if (e.key === FAV) fn(); }); },
  };

  /* sản phẩm từ server (window.__DC_PRODUCTS, nạp qua /assets/data/products.js); chưa có sản phẩm → danh sách trống (trang hiện "đang cập nhật") */
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  // chữ sản phẩm được chèn thẳng vào HTML ở nhiều trang → bỏ < > và đổi " thành ” (máy chủ cũng lọc khi lưu)
  var plain = function (s) { return typeof s === 'string' ? s.replace(/[<>]/g, '').replace(/"/g, '”') : s; };
  var plainPair = function (o) { return o && typeof o === 'object' ? { vi: plain(o.vi) || '', en: plain(o.en) || '' } : plain(o); };
  var SAFE_IMG = /^(\/assets\/(uploads|media|img)\/[\w.\/-]+|https:\/\/[^\s"'<>]+)$/;
  window.DCProducts = function () {
    var list = window.__DC_PRODUCTS;
    if (!Array.isArray(list) || !list.length) return [];
    var img = typeof IMG !== 'undefined' ? IMG : null, byUrl = {};
    if (img) Object.keys(img).forEach(function (k) { byUrl[img[k]] = k; });
    // thứ tự hiển thị (/admin → Sản phẩm → Thứ tự hiển thị): số nhỏ trước, chưa đặt → sau cùng, giữ thứ tự cũ khi bằng nhau
    list = list.map(function (p, i) { return [p, i]; }).sort(function (a, b) { var x = Number(a[0].pos) || 1e4, y = Number(b[0].pos) || 1e4; return x - y || a[1] - b[1]; }).map(function (x) { return x[0]; });
    return list.map(function (p) {
      p = Object.assign({}, p);
      p.name = plain(p.name); p.nameEn = plain(p.nameEn);
      if (p.img && !SAFE_IMG.test(p.img)) p.img = '';
      if (Array.isArray(p.sizes)) p.sizes = p.sizes.map(plain);
      if (Array.isArray(p.colors)) p.colors = p.colors.map(function (c) { return Array.isArray(c) ? [plain(String(c[0])), /^#[0-9a-f]{3,8}$/i.test(c[1]) ? c[1] : '#141414'].concat(c.slice(2).map(plain)) : c; });
      if (Array.isArray(p.features)) p.features = p.features.map(plainPair);
      if (p.desc) p.desc = plainPair(p.desc);
      if (p.full) p.full = plainPair(p.full);
      if (img) { if (byUrl[p.img]) p.img = byUrl[p.img]; else if (p.img) img[p.img] = p.img; else { p.img = 'blank'; img.blank = BLANK; } }
      if (!Array.isArray(p.sizes) || !p.sizes.length) p.sizes = ['One size'];
      if (!Array.isArray(p.colors) || !p.colors.length) p.colors = [['black', '#141414']];
      p.desc = p.desc || { vi: '', en: '' }; p.full = p.full || p.desc;
      p.rating = p.rating || 5; p.reviews = p.reviews || 0;
      if (!p.old) delete p.old;
      return p;
    });
  };
  DC.slug = function (s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);   // giống slugify ở máy chủ
  };

  /* ngôn ngữ: chọn VI/EN ở trang nào thì các trang khác cũng theo */
  var LANG = 'dc_lang';
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.lang-switch [data-lang]');
    if (b) try { localStorage.setItem(LANG, b.dataset.lang); } catch (err) {}
  }, true);
  document.addEventListener('DOMContentLoaded', function () {
    var want; try { want = localStorage.getItem(LANG); } catch (e) {}
    if (want && want !== DC.lang()) { var b = document.querySelector('.lang-switch [data-lang="' + want + '"]'); if (b) b.click(); }
  });

  /* bề rộng cửa sổ không tính thanh cuộn — cho các khối tràn viền */
  function vw() { document.documentElement.style.setProperty('--dc-vw', document.documentElement.clientWidth + 'px'); }
  vw(); window.addEventListener('resize', vw); document.addEventListener('DOMContentLoaded', vw);

  /* video nằm dưới màn hình đầu (<video data-autoplay preload="none">): chỉ tải và chạy khi sắp cuộn tới, ra khỏi màn hình thì dừng — trang mở nhanh hơn trên 4G */
  document.addEventListener('DOMContentLoaded', function () {
    var vs = [].slice.call(document.querySelectorAll('video[data-autoplay]'));
    var play = function (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    if (!vs.length) return;
    if (!('IntersectionObserver' in window)) return vs.forEach(play);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) play(e.target); else e.target.pause(); });
    }, { rootMargin: '400px 0px' });
    vs.forEach(function (v) { io.observe(v); });
  });

  /* "Xem trên trang" từ /admin: ?cms=<khóa>[&sec=<khu vực>][&item=<mã mục>] → mở đúng phần (giỏ hàng, form…), cuộn tới và viền đỏ
     khóa có thể là chữ, ảnh, icon, link, khối trang hoặc danh sách */
  var click = function (sel) { var b = document.querySelector(sel); if (b) b.click(); };
  var call = function (name) { var a = [].slice.call(arguments, 1); if (typeof window[name] === 'function') window[name].apply(null, a); };
  var REVEAL = {
    'global.mnav': function () { click(document.querySelector('.hamburger-btn') ? '.hamburger-btn' : '.mn-btn'); },   // Trang chủ dùng nút menu riêng
    'home.cart': function () { if (window.DCcart) DCcart.open(); },
    'shop.cart': function () { click('#openCart'); },
    'shop.sizeguide': function () { call('v3SgOpen'); },
    // trang thanh toán cần giỏ có hàng: giỏ trống thì thêm tạm 1 sản phẩm đầu tiên
    'shop.checkout': function () {
      var p = (window.__DC_PRODUCTS || [])[0];
      if (typeof count === 'function' && !count() && p) call('addToCart', p.id, (p.sizes || [])[0] || 'One size', ((p.colors || [])[0] || ['black'])[0], 1);
      call('showCheckout');
    },
    'course.drawer': function () { call('cv3Open', 'trial', {}); },
  };
  function findTarget(k, item) {
    var q = '"' + k.replace(/"/g, '') + '"';
    if (item) { var box = document.querySelector('[data-cms-list=' + q + ']'); return box && box.querySelector(':scope > [data-cms-item="' + item.replace(/"/g, '') + '"]'); }
    var el = document.querySelector(['data-cms', 'data-cms-block', 'data-cms-icon', 'data-cms-link', 'data-cms-list', 'data-cms-media', 'data-cms-poster'].map(function (a) { return '[' + a + '=' + q + ']:not([data-cms-attr])'; }).join(','));
    if (el) return el;
    // chữ do JS vẽ: tìm ký tự đánh dấu
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (n.nodeValue.indexOf(MARK) >= 0) return n.parentElement;
    return document.querySelector('[data-cms=' + q + ']');
  }
  window.addEventListener('load', function () {
    var p = new URLSearchParams(location.search), k = p.get('cms');
    if (!k) return;
    var sec = p.get('sec') || '', fn = REVEAL[sec];
    if (fn) try { fn(); } catch (e) {}
    // chữ chỉ hiện ở 1 bước / 1 lựa chọn khác: viền cả ngăn hoặc khu vực chứa nó
    var BOX = { 'global.mnav': '#mnPanel', 'home.cart': '#cartDrawer', 'shop.cart': '#cart', 'shop.sizeguide': '#v3Sg', 'shop.checkout': '#checkoutView', 'course.drawer': '#cv3Reg' };
    setTimeout(function () {
      var el = findTarget(k, p.get('item')) || (sec && document.querySelector(BOX[sec] || '[data-cms-sec="' + sec.replace(/"/g, '') + '"]'));
      if (!el) return;
      while (el.parentElement && !el.getClientRects().length) el = el.parentElement;   // phần tử ẩn → khung chứa gần nhất đang hiện
      var st = document.createElement('style');
      st.textContent = '.dc-cms-hl{outline:3px solid #D4372E!important;outline-offset:4px;animation:dcHl 1.2s ease-in-out 3;}@keyframes dcHl{50%{outline-color:transparent}}';
      document.head.appendChild(st);
      el.classList.add('dc-cms-hl');
      try { el.scrollIntoView({ block: 'center' }); } catch (e) { el.scrollIntoView(); }
    }, fn ? 700 : 150);
  });

  /* link nội bộ luôn mở cùng tab (trừ link đánh dấu data-newtab, vd nút "Xem / in phiếu" — giữ màn hình đặt hàng thành công) */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[target="_blank"]');
    if (a && a.origin === location.origin && !a.hasAttribute('data-newtab')) a.removeAttribute('target');
  }, true);
})();

/* Chuyển màu mềm giữa các section (mọi trang): chỗ nối giữa 2 section khác màu nền (tối ↔ sáng) có dải chuyển màu,
   ảnh / video sát mép section thì mép mờ dần vào màu section kế bên. Dải chỉ nằm trong khoảng trống ở mép section
   (không đè chữ, nút, ảnh nội dung). Tính theo vị trí thật trên trang nên vẫn đúng khi đổi thứ tự / ẩn section trong /admin.
   Dải đỏ điểm nhấn (vd "Đăng ký" ở Dịch vụ setup) giữ cạnh rõ. */
(function () {
  if (!window.getComputedStyle || !document.createRange) return;
  var MAX = 140, MIN = 28, GAP = 30, MEDIA = 'img,video,picture,canvas,iframe';
  function rgb(c) { var m = String(c || '').match(/[\d.]+/g); if (!m || m.length < 3 || (m.length > 3 && +m[3] < 0.95)) return null; return [+m[0], +m[1], +m[2]]; }
  function bgOf(el) { for (var p = el; p && p.nodeType === 1; p = p.parentElement) { var c = rgb(getComputedStyle(p).backgroundColor); if (c) return c; } return [255, 255, 255]; }
  function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
  function accent(c) { var l = lum(c); return l > 0.22 && l < 0.78; }
  function diff(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); }
  function col(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* các khối lớn nối tiếp nhau trên trang (bỏ thanh menu / dòng chạy / lớp phủ cố định) */
  function blocks() {
    var out = [];
    [].forEach.call(document.body.children, function (el) {
      if (/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) return;
      var cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.position === 'fixed' || cs.position === 'absolute' || cs.position === 'sticky') return;
      var r = el.getBoundingClientRect();
      if (r.height < 120 || r.width < innerWidth * 0.6) return;
      out.push({ el: el, r: r, bg: bgOf(el) });
    });
    return out;
  }
  /* màu thật ở mép ảnh (đọc vài điểm ảnh của chính ảnh; ảnh cùng tên miền) → để dải chuyển nằm ở section bên cạnh, ảnh giữ nguyên */
  var tint = {};
  function sample(m, top) {
    var img = m.tagName === 'PICTURE' ? m.querySelector('img') : m;
    if (!img || img.tagName !== 'IMG' || !img.complete || !img.naturalWidth) return null;
    var f = getComputedStyle(img).filter; if (f && f !== 'none') return null;
    var key = (img.currentSrc || img.src) + (top ? '|t' : '|b');
    if (key in tint) return tint[key];
    var c = null;
    try {
      var cv = document.createElement('canvas'), w = 24, h = Math.max(4, Math.round(24 * img.naturalHeight / img.naturalWidth));
      cv.width = w; cv.height = h;
      var x = cv.getContext('2d'); x.drawImage(img, 0, 0, w, h);
      var d = x.getImageData(0, top ? 0 : h - 2, w, 2).data, t = [0, 0, 0];
      for (var i = 0; i < d.length; i += 4) { t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; }
      var n = d.length / 4; c = [Math.round(t[0] / n), Math.round(t[1] / n), Math.round(t[2] / n)];
    } catch (e) { c = null; }
    return (tint[key] = c);
  }
  /* lớp phủ màu (vd lớp tối trên ảnh banner) che mép ảnh → màu mép coi như màu nền section */
  function covered(b, top) {
    var y = top ? b.r.top + 2 : b.r.bottom - 2, w = 0;
    [].forEach.call(b.el.querySelectorAll(':scope > *, :scope > * > *'), function (o) {
      if (o.matches(MEDIA) || o.classList.contains('dc-blend') || o.querySelector(MEDIA)) return;
      var cs = getComputedStyle(o);
      if (cs.position !== 'absolute' || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.2) return;
      var m = String(cs.backgroundColor).match(/[\d.]+/g), a = m ? (m.length > 3 ? +m[3] : 1) : 0;
      if (a < 0.2 && cs.backgroundImage === 'none') return;
      var r = o.getBoundingClientRect(); if (r.top > y || r.bottom < y) return;
      w += Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left);
    });
    return w >= b.r.width * 0.6;
  }
  /* ảnh / video phủ ≥ 60% bề ngang sát mép trên (top) hoặc mép dưới của khối
     → { h: chiều cao ảnh thấp nhất, c: màu ở mép (null = không đọc được, vd video) } */
  function edgeMedia(b, top) {
    var w = 0, h = Infinity, sum = [0, 0, 0], sw = 0, unknown = false;
    [].forEach.call(b.el.querySelectorAll(MEDIA), function (m) {
      if (m.closest('.dc-blend') || (m.tagName === 'IMG' && m.parentElement.tagName === 'PICTURE')) return;
      var r = m.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return;
      var d = top ? r.top - b.r.top : b.r.bottom - r.bottom;
      if (d > 3 || d < -3) return;
      var ww = Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left);
      w += ww; h = Math.min(h, r.height);
      var c = sample(m, top);
      if (c) { sum[0] += c[0] * ww; sum[1] += c[1] * ww; sum[2] += c[2] * ww; sw += ww; } else unknown = true;
    });
    if (w < b.r.width * 0.6) return null;
    if (covered(b, top)) return { h: h, c: b.bg };
    return { h: h, c: unknown || !sw ? null : [Math.round(sum[0] / sw), Math.round(sum[1] / sw), Math.round(sum[2] / sw)] };
  }
  /* khoảng trống từ mép khối tới chữ / nút / ảnh nội dung gần nhất */
  function clearance(b, top, skipMedia) {
    var best = Infinity, rg = document.createRange();
    var walker = document.createTreeWalker(b.el, NodeFilter.SHOW_TEXT, null, false), n;
    while ((n = walker.nextNode())) {
      if (!/\S/.test(n.nodeValue)) continue;
      var p = n.parentElement; if (!p || p.closest('script,style,noscript,template,.dc-blend')) continue;
      rg.selectNodeContents(n);
      var rs = rg.getClientRects(); if (!rs.length) continue;
      var r = rs[top ? 0 : rs.length - 1]; if (!r.width && !r.height) continue;
      best = Math.min(best, top ? r.top - b.r.top : b.r.bottom - r.bottom);
    }
    [].forEach.call(b.el.querySelectorAll(MEDIA + ',button,input,select,textarea,svg'), function (m) {
      if ((skipMedia && m.matches(MEDIA)) || m.closest('.dc-blend')) return;
      var r = m.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return;
      best = Math.min(best, top ? r.top - b.r.top : b.r.bottom - r.bottom);
    });
    return best;
  }
  function overlay(b, top, from, to, h) {
    var el = b.el;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    var d = document.createElement('div');
    d.className = 'dc-blend'; d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:absolute;left:0;right:0;' + (top ? 'top:0;' : 'bottom:0;') + 'height:' + Math.round(h) + 'px;pointer-events:none;z-index:3;background:linear-gradient(' + from + ',' + to + ');';
    el.appendChild(d);
  }
  function run() {
    [].forEach.call(document.querySelectorAll('.dc-blend'), function (d) { d.remove(); });
    if (location.pathname === '/' || location.pathname === '/index.html' || document.body.classList.contains('mn-home')) return;   // trang chủ: giữ cạnh rõ như cũ (chủ web không thích dải chuyển màu ở trang chủ)
    var bs = blocks();
    for (var i = 1; i < bs.length; i++) {
      var A = bs[i - 1], B = bs[i];
      var gap = B.r.top - A.r.bottom;
      if (gap < -2 || gap > 2) {                                         // không sát nhau: chỉ nối khi khoảng giữa là nền trang cùng màu 1 trong 2 khối
        if (gap < 0 || gap > 400 || (diff(bgOf(document.body), A.bg) > 8 && diff(bgOf(document.body), B.bg) > 8)) continue;
      }
      var mA = edgeMedia(A, false), mB = edgeMedia(B, true);
      if (mA && mB) continue;
      var eA = mA ? mA.c : A.bg, eB = mB ? mB.c : B.bg;                // màu thật ở 2 bên chỗ nối (null = ảnh/video không đọc được màu)
      if (eA && eB && diff(eA, eB) <= 8) continue;                       // cùng màu → liền một khối
      if ((!mA && accent(A.bg)) || (!mB && accent(B.bg))) continue;     // dải màu nhấn (đỏ…) giữ cạnh rõ
      var cA = clearance(A, false, mA ? 'edge' : false) - GAP, cB = clearance(B, true, mB ? 'edge' : false) - GAP;
      var hA = Math.min(MAX, cA, mA ? mA.h * 0.25 : Infinity), hB = Math.min(MAX, cB, mB ? mB.h * 0.25 : Infinity);
      // ưu tiên: dải nằm ở section không có ảnh, chuyển sang đúng màu mép ảnh → ảnh giữ nguyên, không bị phủ
      if (mB && eB && Math.min(MAX, cA) >= MIN) { overlay(A, false, col(eB, 0), col(eB, 1), Math.min(MAX, cA)); continue; }
      if (mA && eA && Math.min(MAX, cB) >= MIN) { overlay(B, true, col(eA, 1), col(eA, 0), Math.min(MAX, cB)); continue; }
      // ảnh / video không đọc được màu (vd video) → mép ảnh mờ dần vào màu section bên cạnh
      if (mA) { if (hA >= MIN) overlay(A, false, col(B.bg, 0), col(B.bg, 1), hA); continue; }
      if (mB) { if (hB >= MIN) overlay(B, true, col(A.bg, 1), col(A.bg, 0), hB); continue; }
      // hai section nền trơn: dải ở đầu section sau, không đủ chỗ thì ở cuối section trước
      if (hB >= MIN) overlay(B, true, col(A.bg, 1), col(A.bg, 0), hB);
      else if (hA >= MIN) overlay(A, false, col(B.bg, 0), col(B.bg, 1), hA);
    }
  }
  var t = 0;
  function later(ms) { clearTimeout(t); t = setTimeout(function () { try { run(); } catch (e) {} }, ms || 200); }
  (window.DC || (window.DC = {})).blend = run;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { later(50); }); else later(50);
  addEventListener('load', function () { later(100); setTimeout(later, 2500); });
  addEventListener('resize', function () { later(250); });
  document.addEventListener('load', function (e) { if (e.target && /^(IMG|VIDEO)$/.test(e.target.tagName)) later(400); }, true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { later(150); });
})();
