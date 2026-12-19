/* Xác thực 2 bước cho tài khoản quản trị (tùy chọn): mật khẩu + mã 6 số từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, Authy…).
   Mở từ nút “Xác thực 2 bước” ở menu trái. API: /api/auth/2fa/setup · enable · disable (routes/api.js). */
(function () {
  'use strict';
  var A = window.DCAdmin, dlg = document.getElementById('tfaDlg'), body = dlg && dlg.querySelector('[data-tfa-body]');
  if (!A || !dlg || !body) return;
  var esc = A.esc, S = { step: 'load' };
  function show() { if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', ''); }
  function close() { if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open'); S = { step: 'load' }; }
  function msg() { return S.err ? '<p class="form-msg" role="alert">' + esc(S.err) + '</p>' : ''; }
  var CLOSE = '<button class="btn" type="button" data-tfa-close>Đóng</button>';
  function render() {
    var h;
    if (S.step === 'load') h = '<p class="dlg__body muted">Đang kiểm tra…</p><div class="dlg__actions">' + CLOSE + '</div>';
    else if (S.step === 'off') h =
      '<p class="dlg__body">Khi bật, mỗi lần đăng nhập cần <strong>mật khẩu</strong> và <strong>mã 6 số</strong> trên điện thoại của bạn. Người khác có biết mật khẩu cũng không vào được trang quản trị.</p>' +
      '<p class="dlg__body">Cần một ứng dụng xác thực trên điện thoại: Google Authenticator, Microsoft Authenticator hoặc Authy (miễn phí).</p>' + msg() +
      '<div class="dlg__actions">' + CLOSE + '<button class="btn btn--primary" type="button" data-tfa-setup>Bật xác thực 2 bước</button></div>';
    else if (S.step === 'setup') h =
      '<ol class="tfa__steps"><li>Mở ứng dụng xác thực trên điện thoại, chọn thêm tài khoản rồi <strong>quét mã QR</strong> này.' +
        (S.setup.qr ? '<div class="tfa__qr">' + S.setup.qr + '</div>' : '') +
        '<p class="field__hint">Không quét được? Chọn “nhập khóa thiết lập” và gõ khóa: <code class="tfa__key">' + esc(S.setup.secret) + '</code></p></li>' +
      '<li><label class="field" for="tfaCode"><span class="field__label">Nhập mã 6 số ứng dụng đang hiện</span>' +
        '<input id="tfaCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" spellcheck="false" data-tfa-code></label></li></ol>' + msg() +
      '<div class="dlg__actions"><button class="btn" type="button" data-tfa-close>Hủy</button><button class="btn btn--primary" type="button" data-tfa-enable>Xác nhận và bật</button></div>';
    else if (S.step === 'codes') h =
      '<p class="dlg__body"><strong>Đã bật xác thực 2 bước.</strong> Đây là 8 mã dự phòng, mỗi mã dùng được một lần khi bạn không có điện thoại. Mã chỉ hiện lần này: hãy chép và cất ở nơi an toàn.</p>' +
      '<ul class="tfa__codes">' + S.codes.map(function (c) { return '<li><code>' + esc(c) + '</code></li>'; }).join('') + '</ul>' +
      '<div class="dlg__actions"><button class="btn" type="button" data-tfa-copy>Chép 8 mã</button><button class="btn btn--primary" type="button" data-tfa-close>Tôi đã lưu mã</button></div>';
    else if (S.step === 'on') h =
      '<p class="dlg__body"><strong>Đang bật.</strong> Tài khoản này đăng nhập bằng mật khẩu và mã 6 số từ ứng dụng xác thực.</p>' +
      '<label class="field" for="tfaPw"><span class="field__label">Muốn tắt: nhập mật khẩu hiện tại</span><input id="tfaPw" type="password" autocomplete="current-password" data-tfa-pw></label>' + msg() +
      '<div class="dlg__actions">' + CLOSE + '<button class="btn btn--line" type="button" data-tfa-disable>Tắt xác thực 2 bước</button></div>';
    else h = msg() + '<div class="dlg__actions">' + CLOSE + '</div>';
    body.innerHTML = h;
    var f = body.querySelector('[data-tfa-code],[data-tfa-pw]'); if (f) f.focus();
  }
  function fail(er) { S.err = (er && er.message) || 'Đã có lỗi xảy ra.'; render(); }
  function open() {
    S = { step: 'load' }; render(); show();
    A.api('/auth/me').then(function (me) { S.step = me && me.twoFa ? 'on' : 'off'; render(); }, function (er) { S.step = 'err'; fail(er); });
  }
  function enable() {
    var code = (body.querySelector('[data-tfa-code]') || {}).value || '';
    if (code.replace(/\D/g, '').length !== 6) { S.err = 'Nhập đủ 6 số đang hiện trong ứng dụng xác thực.'; render(); return; }
    A.api('/auth/2fa/enable', { method: 'POST', body: { code: code } }).then(function (r) { S = { step: 'codes', codes: r.codes || [] }; render(); A.toast('Đã bật xác thực 2 bước.'); }, fail);
  }
  function disable() {
    var pw = (body.querySelector('[data-tfa-pw]') || {}).value || '';
    if (!pw) { S.err = 'Nhập mật khẩu hiện tại để tắt.'; render(); return; }
    A.api('/auth/2fa/disable', { method: 'POST', body: { password: pw } }).then(function () { S = { step: 'off' }; render(); A.toast('Đã tắt xác thực 2 bước.'); }, fail);
  }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!(t instanceof Element)) return;
    if (t.closest('[data-tfa-open]')) { open(); return; }
    if (!dlg.contains(t)) return;
    if (t.closest('[data-tfa-close]')) close();
    else if (t.closest('[data-tfa-setup]')) A.api('/auth/2fa/setup', { method: 'POST' }).then(function (r) { S = { step: 'setup', setup: r }; render(); }, fail);
    else if (t.closest('[data-tfa-enable]')) enable();
    else if (t.closest('[data-tfa-disable]')) disable();
    else if (t.closest('[data-tfa-copy]')) A.copyText((S.codes || []).join('\n')).then(function (ok) { A.toast(ok ? 'Đã chép 8 mã dự phòng.' : 'Trình duyệt không cho chép tự động — hãy chép tay.', ok ? 'ok' : 'info'); });
  });
  dlg.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !(e.target instanceof Element)) return;
    if (e.target.matches('[data-tfa-code]')) { e.preventDefault(); enable(); } else if (e.target.matches('[data-tfa-pw]')) { e.preventDefault(); disable(); }
  });
  dlg.addEventListener('close', function () { S = { step: 'load' }; });
})();
