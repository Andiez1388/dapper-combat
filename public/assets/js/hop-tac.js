/* Trang Hợp tác với chúng tôi: nút sao chép số điện thoại */
(function () {
  'use strict';
  var root = document.documentElement, en = function () { return root.lang === 'en'; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ht-copy]'); if (!b) return;
    var num = b.getAttribute('data-ht-copy'), span = b.querySelector('span');
    var say = function (ok) {
      span.textContent = ok ? (en() ? 'Copied' : 'Đã sao chép') : num;
      clearTimeout(b._t); b._t = setTimeout(function () { span.textContent = span.getAttribute(en() ? 'data-pg-en' : 'data-pg-vi'); }, 2200);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(num).then(function () { say(true); }, function () { say(false); });
    else say(false);   // không chép được → hiện số để khách tự chọn
  });
})();
