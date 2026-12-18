/* Dapper Combat — Quản trị: Hợp tác với chúng tôi (/hop-tac, nút đỏ trên thanh menu)
   Ảnh + thông tin liên hệ, chữ đầu trang (cũng là chữ trên nút ở thanh menu), hai thẻ chương trình (lời giới thiệu, 3 con số, quyền lợi, nút đăng ký),
   bảng so sánh Cộng tác viên / Đại lý, các bước bắt đầu, quyền lợi chung, hỏi đáp, chữ cuối trang. VI / EN.
   Danh sách thêm / xóa / đổi thứ tự dùng chung một bộ nút: data-pl-add="<đường dẫn>|<loại>", data-pl-del / data-pl-mv (loại khai ở KINDS).
   Dữ liệu: GET / PUT /api/admin/partner, POST /api/admin/partner/reset (máy chủ làm sạch ở lib/partner.js). */
(function () {
  'use strict';
  var A = window.DCAdmin;
  if (!A) return;
  var esc = A.esc, MAX_ROWS = 10;
  var P = { d: null, orig: '', err: '', busy: false };
  function dirty() { return !!P.d && JSON.stringify(P.d) !== P.orig; }
  function two() { return { vi: '', en: '' }; }
  function at(path) { return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, P.d); }
  function put(path, v) { var ks = path.split('.'), last = ks.pop(); (ks.length ? at(ks.join('.')) : P.d)[last] = v; }

  function field(lbl, html, hint) { return '<label class="field"><span class="field__label">' + lbl + '</span>' + html + (hint ? '<small class="field__hint">' + hint + '</small>' : '') + '</label>'; }
  function inp(path, max, ph, type) { return '<input type="' + (type || 'text') + '" data-pt="' + path + '" value="' + esc(at(path) || '') + '" maxlength="' + max + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>'; }
  function ta(path, max, rows) { return '<textarea data-pt="' + path + '" maxlength="' + max + '" rows="' + rows + '">' + esc(at(path) || '') + '</textarea>'; }
  function sw(path, title, note) { return '<label class="check set-switch"><input type="checkbox" data-pt="' + path + '"' + (at(path) ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span><strong>' + title + '</strong>' + (note ? ' · ' + note : '') + '</span></label>'; }
  function en(html) { return '<details class="fd-a-en"><summary>English</summary>' + html + '</details>'; }

  // danh sách sửa được (quyền lợi, bước, mục, câu hỏi): k '' = bản thân mục là cặp { vi, en }
  var KINDS = {
    point: { one: 'Quyền lợi', max: 8, f: [{ k: '', l: 'Nội dung', max: 170, rows: 2 }], blank: two },
    step: { one: 'Bước', max: 6, f: [{ k: 't', l: 'Tên bước', max: 40 }, { k: 'd', l: 'Mô tả', max: 200, rows: 2 }], blank: function () { return { t: two(), d: two() }; } },
    item: { one: 'Mục', max: 6, f: [{ k: 't', l: 'Tiêu đề', max: 50 }, { k: 'd', l: 'Mô tả', max: 220, rows: 2 }], blank: function () { return { t: two(), d: two() }; } },
    qa: { one: 'Câu hỏi', max: 12, f: [{ k: 'q', l: 'Câu hỏi', max: 140 }, { k: 'a', l: 'Trả lời', max: 420, rows: 3 }], blank: function () { return { q: two(), a: two() }; } }
  };
  function listEd(path, kind) {
    var K = KINDS[kind], L = at(path) || [], ref = path + '|' + kind;
    var fields = function (i, lang) {
      var h = K.f.map(function (x) { var pp = path + '.' + i + '.' + (x.k ? x.k + '.' : '') + lang; return field(x.l + (lang === 'en' ? ' (English)' : ''), x.rows ? ta(pp, x.max, x.rows) : inp(pp, x.max)); }).join('');
      return K.f.length > 1 ? '<div class="pt-a-2">' + h + '</div>' : h;
    };
    return '<div class="fd-a-list">' + L.map(function (it, i) {
      var n = K.one + ' ' + (i + 1);
      return '<article class="pt-a-row"><div class="fd-a-top"><b>' + n + '</b><span>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-pl-mv="' + ref + '|' + i + '|-1"' + (i ? '' : ' disabled') + ' title="Đưa lên" aria-label="Đưa ' + n + ' lên">↑</button>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-pl-mv="' + ref + '|' + i + '|1"' + (i < L.length - 1 ? '' : ' disabled') + ' title="Đưa xuống" aria-label="Đưa ' + n + ' xuống">↓</button>' +
        '<button type="button" class="btn btn--quiet btn--sm" data-pl-del="' + ref + '|' + i + '" aria-label="Xóa ' + n + '">Xóa</button></span></div>' +
        fields(i, 'vi') + en(fields(i, 'en')) + '</article>';
    }).join('') + '</div>' +
      (L.length < K.max ? '<div><button type="button" class="btn btn--line btn--sm" data-pl-add="' + ref + '">+ Thêm ' + K.one.toLowerCase() + '</button></div>' : '<p class="field__hint">Tối đa ' + K.max + ' ' + K.one.toLowerCase() + '.</p>');
  }
  // một thẻ chương trình (a = Cộng tác viên, b = Đại lý): lời giới thiệu, 3 con số, quyền lợi, chữ trên nút
  function planEd(side) {
    var p = 'plans.' + side + '.', name = '<span data-pt-h="' + side + '">' + esc(P.d.ways[side].vi) + '</span>';
    var stat = function (lang) {
      return '<div class="pt-a-stats">' + [0, 1, 2].map(function (i) {
        return '<div>' + field('Con số ' + (i + 1) + (lang === 'en' ? ' (English)' : ''), inp(p + 'stats.' + i + '.n.' + lang, 14, lang === 'vi' ? 'VD: 0đ' : '')) + field('Chú thích', inp(p + 'stats.' + i + '.t.' + lang, 70)) + '</div>';
      }).join('') + '</div>';
    };
    return '<div class="pt-a-plan"><h3 class="pt-a-h">Thẻ ' + (side === 'a' ? '1' : '2') + ' · ' + name + '</h3>' +
      field('Lời giới thiệu', ta(p + 'pitch.vi', 160, 2)) + stat('vi') +
      '<p class="field__hint">3 con số nổi bật (tối đa 14 ký tự mỗi số). Ô nào bỏ trống cả số lẫn chú thích thì không hiện.</p>' +
      field('Chữ trên nút đăng ký', inp(p + 'cta.vi', 32), 'Bấm nút là mở Zalo của người liên hệ.') +
      en(field('Intro', ta(p + 'pitch.en', 160, 2)) + stat('en') + field('Button', inp(p + 'cta.en', 32))) +
      '<span class="field__label">Quyền lợi</span>' + listEd('plans.' + side + '.points', 'point') + '</div>';
  }
  // 3 ô con số luôn có sẵn để điền (máy chủ bỏ ô trống khi lưu)
  function pad(d) {
    ['a', 'b'].forEach(function (s) { var st = d.plans[s].stats; while (st.length < 3) st.push({ n: two(), t: two() }); });
    return d;
  }

  // thẻ xem trước: ảnh trên nền tối + bảng tên, giống khung ảnh trên web
  function plate() { var d = P.d; return '<b>' + esc(d.name || 'Tên người liên hệ') + (d.nick ? ' <i>(' + esc(d.nick) + ')</i>' : '') + '</b><small>' + esc(d.role.vi) + '</small>'; }
  function card() {
    var d = P.d;
    return '<div class="pt-a-pic"><div class="pt-a-card">' + (d.photo ? '<img src="' + esc(d.photo) + '" alt="">' : '<span>Chưa có ảnh.<br>Trên web đang hiện logo.</span>') + '<div class="pt-a-plate" data-pt-plate>' + plate() + '</div></div>' +
      '<div class="pt-a-btns"><label class="btn btn--primary btn--sm"><input type="file" accept="image/jpeg,image/png,image/webp" data-pt-photo hidden>' + (d.photo ? 'Đổi ảnh' : 'Chọn ảnh') + '</label>' +
      (d.photo ? '<button type="button" class="btn btn--quiet btn--sm" data-pt-nophoto>Bỏ ảnh</button>' : '') + '</div>' +
      '<p class="field__hint">Ảnh dọc, chụp từ đầu đến ngang hông, cao từ 1.200 px. Ảnh hiện nguyên, không bị cắt; phần dưới cùng bị bảng tên che một chút. Ảnh tách nền (PNG) đẹp nhất. Ảnh nặng được tự thu nhỏ.</p>' +
      '<p class="fd-a-msg" data-pt-msg role="status"></p></div>';
  }
  function row(i, n) {
    var p = 'ways.rows.' + i + '.';
    return '<article class="pt-a-row"><div class="fd-a-top"><b>Dòng ' + (i + 1) + '</b><span>' +
      '<button type="button" class="btn btn--quiet btn--sm" data-pt-mv="' + i + ':-1"' + (i ? '' : ' disabled') + ' title="Đưa lên" aria-label="Đưa dòng ' + (i + 1) + ' lên">↑</button>' +
      '<button type="button" class="btn btn--quiet btn--sm" data-pt-mv="' + i + ':1"' + (i < n - 1 ? '' : ' disabled') + ' title="Đưa xuống" aria-label="Đưa dòng ' + (i + 1) + ' xuống">↓</button>' +
      '<button type="button" class="btn btn--quiet btn--sm" data-pt-del="' + i + '" aria-label="Xóa dòng ' + (i + 1) + '">Xóa</button></span></div>' +
      '<div class="pt-a-3">' + field('So sánh về', inp(p + 'k.vi', 30, 'VD: Vốn')) + field('<span data-pt-h="a">' + esc(P.d.ways.a.vi) + '</span>', ta(p + 'a.vi', 160, 2)) + field('<span data-pt-h="b">' + esc(P.d.ways.b.vi) + '</span>', ta(p + 'b.vi', 160, 2)) + '</div>' +
      en('<div class="pt-a-3">' + field('Label', inp(p + 'k.en', 30)) + field('<span data-pt-h="a">' + esc(P.d.ways.a.vi) + '</span> (English)', ta(p + 'a.en', 160, 2)) + field('<span data-pt-h="b">' + esc(P.d.ways.b.vi) + '</span> (English)', ta(p + 'b.en', 160, 2)) + '</div>') + '</article>';
  }
  function view(main) {
    var d = P.d;
    var html = A.pageHead('Hợp tác với chúng tôi', { eyebrow: 'Nội dung', count: false, stamp: false, refresh: false,
      actions: '<button class="btn btn--ghost" type="button" data-pt-reset title="Bỏ nội dung đã sửa, dùng lại nội dung mẫu">Khôi phục mẫu</button><a class="btn btn--ghost" href="/hop-tac" target="_blank" rel="noopener">Xem trang ↗</a><button class="btn btn--primary" type="button" data-pt-save' + (dirty() && !P.busy ? '' : ' disabled') + '>Lưu</button>' });
    if (!d) { main.innerHTML = html + (P.err ? A.errorHtml(P.err) : A.loadingHtml()); return; }
    var w = d.ways;
    html += '<section class="panel fd-a">' + sw('on', 'Hiện nút và trang trên web', '/hop-tac') +
      '<p class="field__hint">Tắt thì nút đỏ trên thanh menu, mục trong menu điện thoại và trang /hop-tac đều ẩn. Nội dung vẫn được giữ.</p>' +
      '<p class="field__hint">Đổi chữ tiếng Việt mà không sửa phần English: bản tiếng Anh cũ được bỏ và AI dịch lại. Chưa có tiếng Anh thì trang tiếng Anh tạm hiện tiếng Việt.</p></section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Ảnh và liên hệ</h2><div class="pt-a-contact">' + card() + '<div class="fd-a-body">' +
      '<div class="grid2">' + field('Tên', inp('name', 40)) + field('Tên thân mật', inp('nick', 24, 'VD: Duy'), 'Hiện trong ngoặc sau tên. Có thể để trống.') + '</div>' +
      '<div class="grid2">' + field('Chức danh', inp('role.vi', 40)) + field('Chức danh (English)', inp('role.en', 40)) + '</div>' +
      '<div class="grid2">' + field('Số điện thoại', inp('phone', 24, '+84 907 766 775', 'tel'), 'Hiện lớn trên trang và gắn vào nút Gọi ngay, Chép số.') + field('Zalo', inp('zalo', 160, 'Dùng số điện thoại ở bên'), 'Số điện thoại hoặc link zalo.me/… Để trống thì dùng số điện thoại.') + '</div></div></div></section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Chữ đầu trang và trên nút ở thanh menu</h2>' +
      '<div class="grid2">' + field('Dòng 1', inp('title1.vi', 16), 'Tối đa 16 chữ cái. Cũng là chữ trên nút ở thanh menu.') + field('Dòng 2', inp('title2.vi', 22), 'Tối đa 22 chữ cái. Cũng là phần chữ sau trên nút.') + '</div>' +
      field('Lời mời', ta('lead.vi', 300, 3)) +
      en('<div class="grid2">' + field('Line 1', inp('title1.en', 16)) + field('Line 2', inp('title2.en', 22)) + '</div>' + field('Intro', ta('lead.en', 300, 3))) +
      sw('roll', 'Chữ trên nút tự lật sang tên hai hình thức') +
      '<p class="field__hint">Bật: nút trên thanh menu lật qua lại giữa “' + esc(d.title1.vi + ' ' + d.title2.vi) + '” và “<span data-pt-h="a">' + esc(d.ways.a.vi) + '</span> · <span data-pt-h="b">' + esc(d.ways.b.vi) + '</span>” (tên hai cột ở phần Bảng so sánh). Tắt: nút chỉ hiện 2 dòng tiêu đề.</p>' + '</section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Hai thẻ chương trình</h2>' + sw('plans.on', 'Hiện hai thẻ chương trình') +
      '<p class="field__hint">Hai thẻ nằm ngang hàng ngay dưới đầu trang. Tên thẻ lấy theo “Tên cột 1 / 2” ở phần Bảng so sánh. Nên giữ số quyền lợi hai bên bằng nhau để hai thẻ cân đối.</p>' +
      field('Tiêu đề', inp('plans.title.vi', 80)) + field('Lời dẫn', ta('plans.sub.vi', 300, 2)) +
      en(field('Title', inp('plans.title.en', 80)) + field('Intro', ta('plans.sub.en', 300, 2))) +
      planEd('a') + planEd('b') + '</section>' +

      '<section class="panel fd-a"><header class="fd-a-sec"><h2 class="panel__title">Bảng so sánh</h2></header>' + sw('ways.on', 'Hiện bảng so sánh') +
      field('Tiêu đề', inp('ways.title.vi', 80)) + field('Lời dẫn', ta('ways.sub.vi', 240, 2)) +
      '<div class="grid2">' + field('Tên cột 1', inp('ways.a.vi', 24)) + field('Tên cột 2', inp('ways.b.vi', 24)) + '</div>' +
      en(field('Title', inp('ways.title.en', 80)) + field('Intro', ta('ways.sub.en', 240, 2)) + '<div class="grid2">' + field('Red column', inp('ways.a.en', 24)) + field('Black column', inp('ways.b.en', 24)) + '</div>') +
      '<div class="fd-a-list">' + w.rows.map(function (r, i) { return row(i, w.rows.length); }).join('') + '</div>' +
      (w.rows.length < MAX_ROWS ? '<div><button type="button" class="btn btn--line btn--sm" data-pt-add>+ Thêm dòng</button></div>' : '<p class="field__hint">Tối đa ' + MAX_ROWS + ' dòng.</p>') +
      field('Ghi chú dưới bảng', ta('ways.note.vi', 240, 2)) + en(field('Note', ta('ways.note.en', 240, 2))) + '</section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Các bước bắt đầu</h2>' + sw('steps.on', 'Hiện các bước bắt đầu') +
      field('Tiêu đề', inp('steps.title.vi', 80)) + field('Lời dẫn', ta('steps.sub.vi', 240, 2)) +
      en(field('Title', inp('steps.title.en', 80)) + field('Intro', ta('steps.sub.en', 240, 2))) +
      '<div class="pt-a-plan"><h3 class="pt-a-h">Cột 1 · <span data-pt-h="a">' + esc(w.a.vi) + '</span></h3>' + listEd('steps.a', 'step') + '</div>' +
      '<div class="pt-a-plan"><h3 class="pt-a-h">Cột 2 · <span data-pt-h="b">' + esc(w.b.vi) + '</span></h3>' + listEd('steps.b', 'step') + '</div></section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Quyền lợi chung</h2>' + sw('shared.on', 'Hiện phần quyền lợi chung') +
      field('Tiêu đề', inp('shared.title.vi', 80)) + field('Lời dẫn', ta('shared.sub.vi', 240, 2)) +
      en(field('Title', inp('shared.title.en', 80)) + field('Intro', ta('shared.sub.en', 240, 2))) + listEd('shared.items', 'item') + '</section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Hỏi đáp</h2>' + sw('faq.on', 'Hiện phần hỏi đáp') +
      '<p class="field__hint">Mỗi câu hỏi bấm vào mới mở câu trả lời. Google và các trợ lý AI cũng đọc được phần này.</p>' +
      field('Tiêu đề', inp('faq.title.vi', 60)) + en(field('Title', inp('faq.title.en', 60))) + listEd('faq.items', 'qa') + '</section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Cuối trang (khối liên hệ)</h2>' +
      field('Tiêu đề', inp('touch.title.vi', 60)) + field('Lời mời', ta('touch.sub.vi', 240, 2)) +
      en(field('Title', inp('touch.title.en', 60)) + field('Text', ta('touch.sub.en', 240, 2))) + '</section>';
    main.innerHTML = html;
  }
  function msg(t) { var m = document.querySelector('[data-pt-msg]'); if (m) m.textContent = t || ''; }
  function syncSave() { var b = document.querySelector('[data-pt-save]'); if (b) b.disabled = !dirty() || P.busy; }
  function loaded(main, d) { P.d = pad(d); P.orig = JSON.stringify(P.d); view(main); }
  function load(main) {
    P.err = ''; view(main);
    A.api('/admin/partner').then(function (d) { loaded(main, d); }, function (e) { P.err = (e && e.message) || 'Không tải được.'; view(main); });
  }
  var BOUND = new WeakSet();
  function bind(main) {
    if (BOUND.has(main)) return; BOUND.add(main);
    main.addEventListener('input', function (e) {
      var t = e.target, p = t.getAttribute && t.getAttribute('data-pt'); if (!p || !P.d) return;
      put(p, t.type === 'checkbox' ? t.checked : t.value); syncSave();
      if (/^(name|nick|role\.vi)$/.test(p)) { var pl = main.querySelector('[data-pt-plate]'); if (pl) pl.innerHTML = plate(); }
      if (p === 'ways.a.vi' || p === 'ways.b.vi') [].forEach.call(main.querySelectorAll('[data-pt-h="' + p.charAt(5) + '"]'), function (s) { s.textContent = t.value; });
    });
    main.addEventListener('change', function (e) {
      var t = e.target; if (!P.d || !t.hasAttribute('data-pt-photo') || !t.files[0]) return;
      var f = t.files[0]; msg('Đang tải ảnh lên…');
      // PNG / WebP: giữ nền trong suốt (ảnh tách nền)
      A.media.prep(f, { kind: 'image', w: 1000, maxKB: 450, alpha: /png|webp/.test(f.type) }).then(function (r) { return A.uploadRaw(r.file).then(function (u) { return { url: u.url, warn: r.warn }; }); }).then(function (r) {
        if (!P.d) return;
        P.d.photo = r.url; view(main); msg(['Đã tải ảnh. Bấm Lưu để đưa lên web.'].concat(r.warn || []).join(' '));
      }, function (er) { t.value = ''; msg((er && er.message) || 'Tải ảnh thất bại.'); });
    });
    main.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pt-reset],[data-pt-save],[data-pt-add],[data-pt-del],[data-pt-mv],[data-pt-nophoto],[data-pl-add],[data-pl-del],[data-pl-mv]'); if (!b || !P.d) return;
      var R = P.d.ways.rows;
      // danh sách dùng chung (quyền lợi, bước, mục, câu hỏi)
      var pl = b.getAttribute('data-pl-add') || b.getAttribute('data-pl-del') || b.getAttribute('data-pl-mv');
      if (pl) {
        var q = pl.split('|'), L = at(q[0]), K = KINDS[q[1]], ix = +q[2];
        if (!L || !K) return;
        if (b.hasAttribute('data-pl-add')) {
          if (L.length >= K.max) return;
          L.push(K.blank()); view(main);
          var f0 = main.querySelector('[data-pt^="' + q[0] + '.' + (L.length - 1) + '."]'); if (f0) f0.focus();
        } else if (b.hasAttribute('data-pl-mv')) {
          var to = ix + +q[3];
          if (to >= 0 && to < L.length) { var sw2 = L[ix]; L[ix] = L[to]; L[to] = sw2; view(main); }
        } else {
          A.confirmDialog({ title: 'Xóa ' + K.one.toLowerCase() + ' ' + (ix + 1) + '?', body: 'Mục này sẽ biến mất khỏi trang sau khi bấm Lưu.', ok: 'Xóa', cancel: 'Giữ lại' })
            .then(function (yes) { var L2 = P.d && at(q[0]); if (yes && L2) { L2.splice(ix, 1); view(main); } });
        }
        return;
      }
      if (b.hasAttribute('data-pt-reset')) {
        A.confirmDialog({ title: 'Khôi phục nội dung mẫu?', body: 'Ảnh, thông tin liên hệ và mọi chữ đã sửa trên trang Hợp tác sẽ được thay bằng nội dung mẫu ban đầu.', ok: 'Khôi phục', cancel: 'Thôi' }).then(function (yes) {
          if (yes) A.api('/admin/partner/reset', { method: 'POST', body: {} }).then(function (d) { loaded(main, d); A.toast('Đã khôi phục nội dung mẫu.'); }, A.apiFail);
        });
      } else if (b.hasAttribute('data-pt-nophoto')) { P.d.photo = ''; view(main); msg('Đã bỏ ảnh. Bấm Lưu để áp dụng.'); }
      else if (b.hasAttribute('data-pt-add')) { R.push({ k: two(), a: two(), b: two() }); view(main); var k = main.querySelector('[data-pt="ways.rows.' + (R.length - 1) + '.k.vi"]'); if (k) k.focus(); }
      else if (b.hasAttribute('data-pt-del')) {
        var di = +b.getAttribute('data-pt-del');
        A.confirmDialog({ title: 'Xóa dòng ' + (di + 1) + (R[di].k.vi ? ' “' + R[di].k.vi + '”' : '') + '?', body: 'Dòng này sẽ biến mất khỏi bảng so sánh sau khi bấm Lưu.', ok: 'Xóa', cancel: 'Giữ lại' })
          .then(function (yes) { if (yes && P.d) { P.d.ways.rows.splice(di, 1); view(main); } });
      } else if (b.hasAttribute('data-pt-mv')) {
        var mv = b.getAttribute('data-pt-mv').split(':'), x = +mv[0], y = x + +mv[1];
        if (y >= 0 && y < R.length) { var tmp = R[x]; R[x] = R[y]; R[y] = tmp; view(main); }
      } else {
        P.busy = true; syncSave();
        A.api('/admin/partner', { method: 'PUT', body: P.d }).then(function (d) { P.busy = false; loaded(main, d); A.toast('Đã lưu trang Hợp tác.'); }, function (er) { P.busy = false; syncSave(); A.apiFail(er); });
      }
    });
  }
  A.register('partner', {
    title: 'Hợp tác với chúng tôi',
    mount: function (main) { bind(main); load(main); },
    update: function (main, manual) { if (manual && !dirty()) load(main); },
    isDirty: dirty,
    dirtyText: function () { return 'Trang Hợp tác với chúng tôi có thay đổi chưa lưu.'; },
    discard: function () { P.d = null; P.orig = ''; },
    reset: function () { P.d = null; P.orig = ''; P.err = ''; P.busy = false; },
  });
})();
