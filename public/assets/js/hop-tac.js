/* Trang Hợp tác với chúng tôi: nút chép số điện thoại + hai găng chạm nhau khi cuộn tới */
(function () {
  'use strict';
  var root = document.documentElement, en = function () { return root.lang === 'en'; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ht-copy]'); if (!b) return;
    var num = b.getAttribute('data-ht-copy'), span = b.querySelector('span');
    var say = function (ok) {
      span.textContent = ok ? (en() ? 'Copied' : 'Đã chép số') : num;
      clearTimeout(b._t); b._t = setTimeout(function () { span.textContent = span.getAttribute(en() ? 'data-pg-en' : 'data-pg-vi'); }, 2200);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(num).then(function () { say(true); }, function () { say(false); });
    else say(false);   // không chép được → hiện số để khách tự chọn
  });
  var touch = document.querySelector('[data-ht-touch]');
  if (!touch || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('ht-js');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (x) { if (x.isIntersecting) { touch.classList.add('in'); io.disconnect(); } });
  }, { threshold: 0.35 });
  io.observe(touch.querySelector('.ht-gloves'));
})();
