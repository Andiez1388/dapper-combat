/* Dapper Combat — Quản trị: Clip đánh giá dạng dọc (kiểu TikTok)
   Dán link TikTok của khách (máy chủ tự lấy tên, chú thích, ảnh bìa) hoặc tải clip MP4 lên.
   Chọn nơi hiện: trang chủ (hàng dưới mục Đánh giá), mọi trang sản phẩm, hoặc vài sản phẩm cụ thể. Kéo thứ tự bằng ↑ ↓.
   Dữ liệu: GET / PUT /api/admin/clips (máy chủ làm sạch ở lib/clips.js), POST /api/admin/clips/preview. */
(function () {
  'use strict';
  var A = window.DCAdmin;
  if (!A) return;
  var esc = A.esc;
  var S = { d: null, orig: '', err: '', busy: false, prods: [], open: {} };
  function dirty() { return !!S.d && JSON.stringify(S.d) !== S.orig; }
  function isTT(c) { return /tiktok\.com/i.test(c.src); }
  function blank(src) { return { id: '', src: src, poster: '', name: '', handle: '', caption: { vi: '', en: '' }, home: true, shop: false, products: [], visible: true }; }

  function thumb(c) {
    if (c.poster) return '<img src="' + esc(c.poster) + '" alt="">';
    if (!isTT(c)) return '<video src="' + esc(c.src) + '#t=0.1" muted playsinline preload="metadata"></video>';
    return '<span>TikTok</span>';
  }
  function row(c, i, n) {
    var pn = S.prods.filter(function (p) { return c.products.indexOf(p.id) >= 0; }).map(function (p) { return p.name; });
    return '<article class="cl-row' + (c.visible ? '' : ' is-off') + '" data-i="' + i + '">' +
      '<div class="cl-thumb">' + thumb(c) + '<em>' + (isTT(c) ? 'TikTok' : 'MP4') + '</em>' + (c.demo ? '<i>Mẫu</i>' : '') + '</div>' +
      '<div class="cl-body">' +
        '<div class="cl-top"><b>#' + (i + 1) + '</b>' +
          (isTT(c) ? '<a href="' + esc(c.src) + '" target="_blank" rel="noopener" class="cl-src">' + esc(c.src.replace(/^https:\/\/(www\.)?/, '')) + ' ↗</a>' : '<a href="' + esc(c.src) + '" target="_blank" rel="noopener" class="cl-src">Xem clip ↗</a>') +
          '<span class="cl-acts">' +
            '<label class="check set-switch" title="Hiện trên web"><input type="checkbox" data-cl="visible"' + (c.visible ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>Hiện</span></label>' +
            '<button type="button" class="btn btn--quiet btn--sm" data-cl-mv="-1"' + (i ? '' : ' disabled') + ' title="Đưa lên">↑</button>' +
            '<button type="button" class="btn btn--quiet btn--sm" data-cl-mv="1"' + (i < n - 1 ? '' : ' disabled') + ' title="Đưa xuống">↓</button>' +
            '<button type="button" class="btn btn--quiet btn--sm" data-cl-del title="Xóa clip">Xóa</button>' +
          '</span></div>' +
        '<div class="grid3">' +
          '<label class="field"><span class="field__label">Tên khách</span><input type="text" data-cl="name" value="' + esc(c.name) + '" maxlength="60" placeholder="VD: Minh Khoa"></label>' +
          '<label class="field"><span class="field__label">Tài khoản TikTok</span><input type="text" data-cl="handle" value="' + esc(c.handle) + '" maxlength="40" placeholder="ten.tai.khoan (không cần @)"></label>' +
          '<div class="field"><span class="field__label">Ảnh bìa</span><label class="btn btn--line btn--sm"><input type="file" accept="image/jpeg,image/png,image/webp" data-cl-poster hidden>' + (c.poster ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa') + '</label>' + (c.poster ? ' <button type="button" class="btn btn--quiet btn--sm" data-cl-nopo>Bỏ</button>' : '') + '</div>' +
        '</div>' +
        '<label class="field"><span class="field__label">Chú thích (hiện dưới tên, 1–2 câu)</span><input type="text" data-cl="caption.vi" value="' + esc(c.caption.vi) + '" maxlength="220"></label>' +
        '<details class="cl-en"><summary>English</summary><label class="field"><span class="field__label">Caption</span><input type="text" data-cl="caption.en" value="' + esc(c.caption.en) + '" maxlength="220"></label></details>' +
        '<div class="cl-where"><span class="field__label">Hiện ở</span>' +
          '<label class="check set-switch"><input type="checkbox" data-cl="home"' + (c.home ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>Trang chủ</span></label>' +
          '<label class="check set-switch"><input type="checkbox" data-cl="shop"' + (c.shop ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>Mọi trang sản phẩm</span></label>' +
          '<details class="cl-prods"' + (S.open[i] ? ' open' : '') + '><summary>Sản phẩm cụ thể' + (pn.length ? ': <b>' + esc(pn.join(', ')) + '</b>' : '') + '</summary><div class="cl-plist">' +
            S.prods.map(function (p) { return '<label class="check set-switch"><input type="checkbox" data-cl-prod="' + esc(p.id) + '"' + (c.products.indexOf(p.id) >= 0 ? ' checked' : '') + '><span class="switch__ui" aria-hidden="true"></span><span>' + esc(p.name) + '</span></label>'; }).join('') +
          '</div></details>' +
        '</div>' +
      '</div></article>';
  }
  function view(main) {
    var d = S.d;
    var html = A.pageHead('Clip đánh giá', { eyebrow: 'Nội dung', count: d ? d.items.length : false, stamp: false, refresh: false,
      actions: '<a class="btn btn--ghost" href="/#danh-gia" target="_blank" rel="noopener">Xem trang chủ ↗</a><button class="btn btn--primary" type="button" data-cl-save' + (dirty() && !S.busy ? '' : ' disabled') + '>Lưu</button>' });
    if (!d) { main.innerHTML = html + (S.err ? A.errorHtml(S.err) : A.loadingHtml()); return; }
    var demo = d.items.filter(function (c) { return c.demo; }).length;
    html += '<section class="panel cl-p cl-add"><h2 class="panel__title">Thêm clip</h2>' +
      '<p class="field__hint">Clip dọc kiểu TikTok, hiện ở hàng dưới mục <b>Đánh giá</b> (trang chủ) và dưới phần đánh giá của trang sản phẩm. Khách bấm vào là mở trình xem toàn màn hình, lướt qua lại giữa các clip.</p>' +
      '<div class="cl-add-row"><input type="url" data-cl-link placeholder="Dán link TikTok — vd https://www.tiktok.com/@ten/video/123… hoặc https://vm.tiktok.com/…">' +
      '<button type="button" class="btn btn--line" data-cl-addlink>Thêm link TikTok</button>' +
      '<label class="btn btn--line"><input type="file" accept="video/mp4,video/webm" multiple data-cl-files hidden>Tải clip MP4 lên</label></div>' +
      '<p class="cl-msg" data-cl-msg role="status"></p>' +
      '<p class="field__hint">Link TikTok: máy chủ tự lấy tên tài khoản, chú thích và ảnh bìa; clip phát bằng trình phát của TikTok, có nút “Xem trên TikTok” dẫn về kênh của khách. Clip MP4: tối đa 80MB, nên quay dọc 9:16, dài dưới 60 giây.</p>' +
      (demo ? '<div class="cl-demo"><span>Đang có <b>' + demo + ' clip mẫu</b> để xem giao diện.</span><button type="button" class="btn btn--line btn--sm" data-cl-nodemo>Xóa clip mẫu</button></div>' : '') +
      '</section>' +
      '<section class="panel cl-p"><h2 class="panel__title">Danh sách · ' + d.items.length + ' clip</h2>' +
      (d.items.length ? '<div class="cl-list">' + d.items.map(function (c, i) { return row(c, i, d.items.length); }).join('') + '</div>' : '<p class="field__hint">Chưa có clip nào — mục clip sẽ tự ẩn trên web.</p>') +
      '</section>';
    main.innerHTML = html;
  }
  function msg(t, bad) { var m = document.querySelector('[data-cl-msg]'); if (m) { m.textContent = t || ''; m.classList.toggle('is-err', !!bad); } }
  function syncSave() { var b = document.querySelector('[data-cl-save]'); if (b) b.disabled = !dirty() || S.busy; }
  function setPath(o, path, v) { var ks = path.split('.'); for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; }
  function load(main) {
    S.err = ''; view(main);
    Promise.all([A.api('/admin/clips'), A.api('/admin/products').catch(function () { return []; })]).then(function (r) {
      S.d = r[0]; S.orig = JSON.stringify(r[0]);
      S.prods = (r[1] || []).map(function (p) { return { id: p.id, name: p.name }; });
      view(main);
    }, function (e) { S.err = (e && e.message) || 'Không tải được.'; view(main); });
  }
  var BOUND = new WeakSet();
  function bind(main) {
    if (BOUND.has(main)) return; BOUND.add(main);
    main.addEventListener('input', function (e) {
      var t = e.target, p = t.getAttribute && t.getAttribute('data-cl'), r = t.closest && t.closest('.cl-row'); if (!p || !r || !S.d) return;
      setPath(S.d.items[+r.getAttribute('data-i')], p, t.type === 'checkbox' ? t.checked : t.value); syncSave();
      if (p === 'visible') r.classList.toggle('is-off', !t.checked);
    });
    main.addEventListener('toggle', function (e) { var r = e.target.closest && e.target.closest('.cl-row'); if (r && e.target.classList.contains('cl-prods')) S.open[+r.getAttribute('data-i')] = e.target.open; }, true);
    main.addEventListener('change', function (e) {
      var t = e.target, r = t.closest('.cl-row'); if (!S.d) return;
      if (t.hasAttribute('data-cl-prod') && r) {
        var c = S.d.items[+r.getAttribute('data-i')], id = t.getAttribute('data-cl-prod');
        c.products = c.products.filter(function (x) { return x !== id; }); if (t.checked) c.products.push(id);
        view(main); return;
      }
      if (t.hasAttribute('data-cl-poster') && r && t.files[0]) {
        var it = S.d.items[+r.getAttribute('data-i')]; msg('Đang tải ảnh bìa…');
        A.uploadRaw(t.files[0]).then(function (x) { it.poster = x.url; view(main); msg('Đã tải ảnh bìa — nhớ bấm Lưu.'); }, function (er) { msg((er && er.message) || 'Tải ảnh thất bại.', true); });
        return;
      }
      if (t.hasAttribute('data-cl-files') && t.files.length) {
        var files = Array.prototype.slice.call(t.files), done = 0; t.value = '';
        var big = files.filter(function (f) { return f.size > 80 * 1024 * 1024; });
        if (big.length) { msg(big.map(function (f) { return f.name; }).join(', ') + ' lớn hơn 80MB — nén lại hoặc đăng TikTok rồi dán link.', true); files = files.filter(function (f) { return big.indexOf(f) < 0; }); }
        if (!files.length) return;
        msg('Đang tải ' + files.length + ' clip…');
        files.reduce(function (pr, f) {
          return pr.then(function () { return A.uploadRaw(f).then(function (x) { S.d.items.unshift(blank(x.url)); done++; msg('Đã tải ' + done + '/' + files.length + ' clip…'); }); });
        }, Promise.resolve()).then(function () { view(main); msg('Đã thêm ' + done + ' clip lên đầu danh sách — điền tên khách rồi bấm Lưu.'); },
          function (er) { view(main); msg('Dừng ở clip ' + (done + 1) + ': ' + ((er && er.message) || 'tải lên thất bại'), true); });
      }
    });
    main.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-cl-link')) { e.preventDefault(); var b = main.querySelector('[data-cl-addlink]'); if (b) b.click(); } });
    main.addEventListener('click', function (e) {
      if (!S.d) return;
      var b = e.target.closest('[data-cl-save],[data-cl-addlink],[data-cl-del],[data-cl-mv],[data-cl-nodemo],[data-cl-nopo]'); if (!b) return;
      var r = b.closest('.cl-row'), i = r ? +r.getAttribute('data-i') : -1, L = S.d.items;
      if (b.hasAttribute('data-cl-addlink')) {
        var inp = main.querySelector('[data-cl-link]'), v = (inp.value || '').trim(); if (!v) { inp.focus(); return; }
        b.disabled = true; msg('Đang lấy thông tin clip TikTok…');
        A.api('/admin/clips/preview', { method: 'POST', body: { src: v } }).then(function (o) {
          o.id = ''; L.unshift(o); inp.value = ''; view(main);
          msg(o.poster || o.name ? 'Đã thêm clip của ' + (o.name || '@' + o.handle) + ' — kiểm tra rồi bấm Lưu.' : 'Đã thêm link. TikTok chưa trả ảnh bìa — bạn có thể chọn ảnh bìa, rồi bấm Lưu.');
        }, function (er) { b.disabled = false; msg((er && er.message) || 'Link chưa đúng.', true); });
        return;
      }
      if (b.hasAttribute('data-cl-nodemo')) { S.d.items = L.filter(function (c) { return !c.demo; }); view(main); msg('Đã bỏ clip mẫu — bấm Lưu để áp dụng.'); return; }
      if (b.hasAttribute('data-cl-nopo')) { L[i].poster = ''; view(main); return; }
      if (b.hasAttribute('data-cl-del')) {
        A.confirmDialog({ title: 'Xóa clip #' + (i + 1) + '?', body: 'Clip sẽ biến mất khỏi web sau khi bấm Lưu.', ok: 'Xóa', cancel: 'Giữ lại' })
          .then(function (yes) { if (yes) { L.splice(i, 1); S.open = {}; view(main); } });
        return;
      }
      if (b.hasAttribute('data-cl-mv')) { var j = i + +b.getAttribute('data-cl-mv'); if (j >= 0 && j < L.length) { var t = L[i]; L[i] = L[j]; L[j] = t; S.open = {}; view(main); } return; }
      S.busy = true; syncSave(); msg('Đang lưu…');
      A.api('/admin/clips', { method: 'PUT', body: S.d }).then(function (d) {
        S.busy = false; S.d = d; S.orig = JSON.stringify(d); view(main); A.toast('Đã lưu ' + d.items.length + ' clip đánh giá.');
      }, function (er) { S.busy = false; syncSave(); msg(''); A.apiFail(er); });
    });
  }
  A.register('clips', {
    title: 'Clip đánh giá',
    mount: function (main) { bind(main); load(main); },
    update: function (main, manual) { if (manual && !dirty()) load(main); },
    isDirty: dirty,
    dirtyText: function () { return 'Clip đánh giá có thay đổi chưa lưu.'; },
    discard: function () { S.d = null; S.orig = ''; },
    reset: function () { S.d = null; S.orig = ''; S.err = ''; },
  });
})();
