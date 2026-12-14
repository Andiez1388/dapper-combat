/* Dapper Combat — Clip đánh giá dạng dọc (kiểu TikTok), dùng chung trang chủ + trang sản phẩm
   <div data-clips="home"></div>  hoặc  DCClips.mount(el, { product: id })
   Dữ liệu: GET /api/clips?home=1 | ?product=ID (sửa ở /admin → Clip đánh giá).
   Thẻ dọc 9:16: ảnh bìa, rê chuột (máy tính) là clip MP4 tự chạy không tiếng; bấm → trình xem toàn màn hình,
   lướt qua lại giữa các clip (phím ←/→, vuốt, nút). Clip TikTok phát bằng trình phát chính chủ TikTok. */
(function () {
  'use strict';
  var DC = window.DC || {};
  var lang = function () { return document.documentElement.lang === 'en' ? 'en' : 'vi'; };
  var T = function (k, vi, en) { return DC.tx ? DC.tx(k, vi, en) : (lang() === 'en' ? en : vi); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var cap = function (c) { return (c && (lang() === 'en' ? c.en || c.vi : c.vi || c.en)) || ''; };
  var CACHE = {};
  function load(q) {
    if (!CACHE[q]) CACHE[q] = fetch('/api/clips?' + q).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    return CACHE[q];
  }
  var TT_IC = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor" stroke="none"/></svg>';
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l10.5-6.5z"/></svg>';

  function card(c, i, bare) {
    var who = c.name || (c.handle ? '@' + c.handle : '');
    return '<button type="button" class="clip-card' + (c.tt ? ' is-tt' : '') + '" data-ci="' + i + '" aria-label="' + esc(T('clips.play', 'Xem clip', 'Play clip') + (who ? ' · ' + who : '')) + '">' +
      '<span class="clip-media">' +
        (c.poster ? '<img src="' + esc(c.poster) + '" alt="" loading="lazy" decoding="async">' : (c.src ? '<video src="' + esc(c.src) + '#t=0.1" muted playsinline preload="metadata"></video>' : '<span class="clip-ph">' + TT_IC + '</span>')) +
        (c.src && c.poster ? '<video class="clip-hover" muted playsinline loop preload="none" data-src="' + esc(c.src) + '"></video>' : '') +
      '</span>' +
      '<span class="clip-play">' + PLAY + '</span>' +
      (c.tt ? '<span class="clip-badge">TikTok</span>' : '') +
      (bare ? '' : '<span class="clip-meta">' + (who ? '<b>' + esc(who) + '</b>' : '') + (c.handle && c.name ? '<small>@' + esc(c.handle) + '</small>' : '') +
        (cap(c.caption) ? '<em>' + esc(cap(c.caption)) + '</em>' : '') + '</span>') +
    '</button>';
  }

  function mount(el, opt) {
    if (!el) return;
    opt = opt || {};
    var q = opt.product ? 'product=' + encodeURIComponent(opt.product) : 'home=1';
    // opt.extra: video gắn riêng sản phẩm (lên trước) · opt.grid: lưới 2 hàng × 4 thay cho hàng chạy ngang · opt.max · opt.more (lưới: số video hiện trước, còn lại sau nút "Xem thêm video") · opt.title · opt.done(số clip)
    var extra = Array.isArray(opt.extra) ? opt.extra : [];
    var key = q + '|' + lang() + '|' + (opt.grid ? 'g' : '') + extra.map(function (x) { return x.tt || x.src; }).join(',');
    if (el.getAttribute('data-ck') === key) { if (opt.done) opt.done(el.hidden ? 0 : (el._clips || []).length); return; }
    el.setAttribute('data-ck', key);
    load(q).then(function (api) {
      if (el.getAttribute('data-ck') !== key) return;
      var seen = {}, list = extra.concat(api).filter(function (c) { var k = c.tt || c.src; if (!k || seen[k]) return false; seen[k] = 1; return true; });
      if (opt.max) list = list.slice(0, opt.max);
      if (!list.length) { el.hidden = true; el.innerHTML = ''; if (opt.done) opt.done(0); return; }
      el.hidden = false;
      el.classList.toggle('is-grid', !!opt.grid);
      el.innerHTML = '<div class="clips-head"><div class="clips-l"><div class="clips-k">' + esc(opt.title || T('clips.k', 'Clip từ khách hàng', 'Clips from customers')) + '</div>' +
        '<span class="clips-n">' + list.length + ' clip</span></div>' +
        (opt.grid ? '' : '<div class="clips-nav"><button type="button" class="clips-arr" data-cs="-1" aria-label="' + esc(T('clips.prev', 'Xem trước', 'Previous')) + '">‹</button>' +
        '<button type="button" class="clips-arr" data-cs="1" aria-label="' + esc(T('clips.next', 'Xem tiếp', 'Next')) + '">›</button></div>') + '</div>' +
        '<div class="' + (opt.grid ? 'clips-grid' : 'clips-rail') + '">' + list.map(function (c, i) { var h = card(c, i, !!opt.grid); return opt.grid && opt.more && i >= opt.more ? h.replace('class="clip-card', 'class="clip-card is-more') : h; }).join('') + '</div>' +
        (opt.grid && opt.more && list.length > opt.more ? '<div class="clips-more"><button type="button" class="clips-more-btn" data-cmore>' + esc(T('clips.more', 'Xem thêm video', 'More videos')) + ' (' + (list.length - opt.more) + ')</button></div>' : '');
      el._clips = list;
      if (opt.done) opt.done(list.length);
      if (opt.grid) return;
      var rail = el.querySelector('.clips-rail');
      var arrows = function () {
        var a = el.querySelectorAll('.clips-arr'), max = rail.scrollWidth - rail.clientWidth - 4;
        a[0].disabled = rail.scrollLeft <= 4; a[1].disabled = rail.scrollLeft >= max;
        el.querySelector('.clips-nav').hidden = max <= 0;
      };
      rail.addEventListener('scroll', arrows, { passive: true }); window.addEventListener('resize', arrows); setTimeout(arrows, 60);
    });
    if (el._bound) return; el._bound = true;
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-cmore]')) { el.querySelectorAll('.clip-card.is-more').forEach(function (c) { c.classList.remove('is-more'); }); var mb = el.querySelector('.clips-more'); if (mb) mb.remove(); return; }
      var a = e.target.closest('[data-cs]');
      if (a) { var r = el.querySelector('.clips-rail'), c = r.querySelector('.clip-card'); var st = c ? c.offsetWidth + (parseFloat(getComputedStyle(r).columnGap) || 0) : r.clientWidth; r.scrollBy({ left: +a.getAttribute('data-cs') * Math.max(st, Math.floor(r.clientWidth / st) * st), behavior: 'smooth' }); return; }
      var b = e.target.closest('[data-ci]'); if (!b || !el._clips || b.classList.contains('clip-live')) return;
      // lưới trang sản phẩm trên máy tính: phát ngay tại ô (trình phát chính chủ TikTok); điện thoại: mở khung xem toàn màn hình cho dễ xem
      if (el.classList.contains('is-grid') && window.matchMedia && matchMedia('(min-width: 769px)').matches) { live(el, +b.getAttribute('data-ci')); return; }
      open(el._clips, +b.getAttribute('data-ci'));
    });
    // máy tính: rê chuột vào thẻ là clip chạy không tiếng (chỉ clip MP4 tải lên)
    if (window.matchMedia && matchMedia('(hover:hover)').matches) {
      el.addEventListener('mouseover', function (e) {
        var b = e.target.closest('.clip-card'); if (!b || b._hv) return; var v = b.querySelector('video.clip-hover'); if (!v) return;
        b._hv = true; if (!v.src) v.src = v.getAttribute('data-src'); b.classList.add('is-hover'); var p = v.play(); if (p && p.catch) p.catch(function () {});
      });
      el.addEventListener('mouseout', function (e) {
        var b = e.target.closest('.clip-card'); if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return;
        b._hv = false; b.classList.remove('is-hover'); var v = b.querySelector('video.clip-hover'); if (v) { v.pause(); try { v.currentTime = 0; } catch (_) {} }
      });
    }
  }

  /* ---- phát ngay trong ô (lưới trang sản phẩm) — mỗi lúc 1 clip ---- */
  function live(el, i) {
    el.querySelectorAll('.clip-live').forEach(function (x) { var j = +x.getAttribute('data-ci'); x.outerHTML = card(el._clips[j], j, true); });
    var b = el.querySelector('.clips-grid > [data-ci="' + i + '"]'), c = el._clips[i]; if (!b || !c) return;
    var who = c.name || (c.handle ? '@' + c.handle : 'TikTok');
    b.outerHTML = '<div class="clip-card clip-live' + (c.tt && c.url ? ' has-tt' : '') + '" data-ci="' + i + '">' + (c.tt
      ? '<iframe src="https://www.tiktok.com/player/v1/' + esc(c.tt) + '?autoplay=1&loop=1&rel=0&music_info=0&description=0&closed_caption=0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen title="' + esc(who) + '"></iframe>'
      : '<video src="' + esc(c.src) + '"' + (c.poster ? ' poster="' + esc(c.poster) + '"' : '') + ' controls autoplay playsinline loop></video>') +
      // TikTok không cho phát ngoài TikTok một số video (màn hình đen) → luôn có lối mở video gốc
      (c.tt && c.url ? '<a class="clip-live-tt" href="' + esc(c.url) + '" target="_blank" rel="noopener nofollow">' + TT_IC + T('clips.open', 'Xem trên TikTok', 'Watch on TikTok') + ' ↗</a>' : '') + '</div>';
    var v = el.querySelector('.clip-live video'); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () {}); }); }
  }

  /* ---- trình xem toàn màn hình ---- */
  var V = null;
  function open(list, i) {
    if (!V) {
      V = document.createElement('div');
      V.className = 'clipv'; V.setAttribute('role', 'dialog'); V.setAttribute('aria-modal', 'true'); V.hidden = true;
      V.innerHTML = '<div class="clipv-bg" data-cv="x"></div><button type="button" class="clipv-x" data-cv="x" aria-label="Đóng">×</button>' +
        '<button type="button" class="clipv-arr prev" data-cv="-1" aria-label="Clip trước">‹</button>' +
        '<div class="clipv-stage"><div class="clipv-frame"></div><div class="clipv-info"></div></div>' +
        '<button type="button" class="clipv-arr next" data-cv="1" aria-label="Clip tiếp">›</button>';
      document.body.appendChild(V);
      V.addEventListener('click', function (e) {
        var b = e.target.closest('[data-cv]'); if (!b) return;
        var k = b.getAttribute('data-cv'); if (k === 'x') close(); else go(+k);
      });
      document.addEventListener('keydown', function (e) {
        if (V.hidden) return;
        if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
      });
      var sx = 0, sy = 0;
      V.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      V.addEventListener('touchend', function (e) {
        var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? 1 : -1); else if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
    V._list = list; V._i = i; V.hidden = false;
    document.documentElement.classList.add('clipv-open');
    show();
  }
  function go(d) { var n = V._list.length, j = V._i + d; if (j < 0 || j >= n) return; V._i = j; show(); }
  function close() {
    V.hidden = true; document.documentElement.classList.remove('clipv-open');
    V.querySelector('.clipv-frame').innerHTML = '';
  }
  function show() {
    var c = V._list[V._i], f = V.querySelector('.clipv-frame'), who = c.name || (c.handle ? '@' + c.handle : '');
    f.className = 'clipv-frame' + (c.tt ? ' is-tt' : '');
    f.innerHTML = c.tt
      ? '<iframe src="https://www.tiktok.com/player/v1/' + esc(c.tt) + '?autoplay=1&loop=1&rel=0&music_info=0&description=0&closed_caption=0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen title="' + esc(who || 'TikTok') + '"></iframe>'
      : '<video src="' + esc(c.src) + '"' + (c.poster ? ' poster="' + esc(c.poster) + '"' : '') + ' controls autoplay playsinline loop></video>';
    var v = f.querySelector('video'); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () {}); }); }
    var link = c.url ? '<a class="clipv-tt" href="' + esc(c.url) + '" target="_blank" rel="noopener nofollow">' + TT_IC + T('clips.open', 'Xem trên TikTok', 'Watch on TikTok') + ' ↗</a>' : '';
    V.querySelector('.clipv-info').innerHTML = (who ? '<b>' + esc(who) + '</b>' : '') + (c.handle && c.name ? '<small>@' + esc(c.handle) + '</small>' : '') +
      (cap(c.caption) ? '<p>' + esc(cap(c.caption)) + '</p>' : '') + link + '<span class="clipv-n">' + (V._i + 1) + ' / ' + V._list.length + '</span>';
    V.querySelector('.clipv-arr.prev').disabled = V._i === 0;
    V.querySelector('.clipv-arr.next').disabled = V._i === V._list.length - 1;
  }

  function auto() {
    document.querySelectorAll('[data-clips="home"]').forEach(function (el) { mount(el, {}); });
    document.querySelectorAll('[data-clips-product]').forEach(function (el) { mount(el, el._clipsOpt || { product: el.getAttribute('data-clips-product') }); }); // trang sản phẩm gửi sẵn tùy chọn (lưới, video riêng)
  }
  window.DCClips = { mount: mount, open: open };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
  // đổi ngôn ngữ → vẽ lại chú thích
  new MutationObserver(auto)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
