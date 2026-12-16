/* Dapper Combat — Quản trị: Hợp tác với chúng tôi (/hop-tac, tab đỏ trên thanh menu)
   Ảnh + thông tin liên hệ, chữ đầu trang (cũng là chữ trên tab), bảng so sánh Cộng tác viên / Đại lý, chữ cuối trang. VI / EN.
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

  // thẻ xem trước: ảnh trên nền tối + bảng tên, giống góc đài trên web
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
    html += '<section class="panel fd-a">' + sw('on', 'Hiện tab và trang trên web', '/hop-tac') +
      '<p class="field__hint">Tắt thì tab đỏ trên thanh menu, mục trong menu điện thoại và trang /hop-tac đều ẩn. Nội dung vẫn được giữ.</p>' +
      '<p class="field__hint">Đổi chữ tiếng Việt mà không sửa phần English: bản tiếng Anh cũ được bỏ và AI dịch lại. Chưa có tiếng Anh thì trang tiếng Anh tạm hiện tiếng Việt.</p></section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Ảnh và liên hệ</h2><div class="pt-a-contact">' + card() + '<div class="fd-a-body">' +
      '<div class="grid2">' + field('Tên', inp('name', 40)) + field('Tên thân mật', inp('nick', 24, 'VD: Duy'), 'Hiện trong ngoặc sau tên. Có thể để trống.') + '</div>' +
      '<div class="grid2">' + field('Chức danh', inp('role.vi', 40)) + field('Chức danh (English)', inp('role.en', 40)) + '</div>' +
      '<div class="grid2">' + field('Số điện thoại', inp('phone', 24, '+84 907 766 775', 'tel'), 'Hiện lớn trên trang và gắn vào nút Gọi ngay, Chép số.') + field('Zalo', inp('zalo', 160, 'Dùng số điện thoại ở bên'), 'Số điện thoại hoặc link zalo.me/… Để trống thì dùng số điện thoại.') + '</div></div></div></section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Chữ đầu trang và trên tab đỏ</h2>' +
      '<div class="grid2">' + field('Dòng 1 (chữ lớn, màu đỏ)', inp('title1.vi', 16), 'Tối đa 16 chữ cái. Cũng là dòng trên của tab.') + field('Dòng 2', inp('title2.vi', 22), 'Tối đa 22 chữ cái. Cũng là dòng dưới của tab.') + '</div>' +
      field('Lời mời', ta('lead.vi', 300, 3)) +
      en('<div class="grid2">' + field('Line 1', inp('title1.en', 16)) + field('Line 2', inp('title2.en', 22)) + '</div>' + field('Intro', ta('lead.en', 300, 3))) + '</section>' +

      '<section class="panel fd-a"><header class="fd-a-sec"><h2 class="panel__title">Bảng so sánh</h2></header>' + sw('ways.on', 'Hiện bảng so sánh') +
      field('Tiêu đề', inp('ways.title.vi', 80)) + field('Lời dẫn', ta('ways.sub.vi', 240, 2)) +
      '<div class="grid2">' + field('Tên cột đỏ (bên trái)', inp('ways.a.vi', 24)) + field('Tên cột đen (bên phải)', inp('ways.b.vi', 24)) + '</div>' +
      en(field('Title', inp('ways.title.en', 80)) + field('Intro', ta('ways.sub.en', 240, 2)) + '<div class="grid2">' + field('Red column', inp('ways.a.en', 24)) + field('Black column', inp('ways.b.en', 24)) + '</div>') +
      '<div class="fd-a-list">' + w.rows.map(function (r, i) { return row(i, w.rows.length); }).join('') + '</div>' +
      (w.rows.length < MAX_ROWS ? '<div><button type="button" class="btn btn--line btn--sm" data-pt-add>+ Thêm dòng</button></div>' : '<p class="field__hint">Tối đa ' + MAX_ROWS + ' dòng.</p>') +
      field('Ghi chú dưới bảng', ta('ways.note.vi', 240, 2)) + en(field('Note', ta('ways.note.en', 240, 2))) + '</section>' +

      '<section class="panel fd-a"><h2 class="panel__title">Cuối trang (hai găng chạm nhau)</h2>' +
      field('Tiêu đề', inp('touch.title.vi', 60)) + field('Lời mời', ta('touch.sub.vi', 240, 2)) +
      en(field('Title', inp('touch.title.en', 60)) + field('Text', ta('touch.sub.en', 240, 2))) + '</section>';
    main.innerHTML = html;
  }
  function msg(t) { var m = document.querySelector('[data-pt-msg]'); if (m) m.textContent = t || ''; }
  function syncSave() { var b = document.querySelector('[data-pt-save]'); if (b) b.disabled = !dirty() || P.busy; }
  function loaded(main, d) { P.d = d; P.orig = JSON.stringify(d); view(main); }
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
      var b = e.target.closest('[data-pt-reset],[data-pt-save],[data-pt-add],[data-pt-del],[data-pt-mv],[data-pt-nophoto]'); if (!b || !P.d) return;
      var R = P.d.ways.rows;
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
