/*
 * Chế độ riêng tư (/admin → Thương hiệu & menu): khách thấy "Sắp ra mắt", trình duyệt có vé xem trước thấy website.
 * Chạy sau api.test.js (dùng phiên quản trị env.adminToken). Cuối bài tắt lại để các kiểm tra sau không bị ảnh hưởng.
 */
module.exports = async function privateTests(env, t) {
  const B = env.base;
  const admin = { Authorization: 'Bearer ' + env.adminToken, 'Content-Type': 'application/json' };
  const get = (url, headers = {}) => fetch(B + url, { headers, redirect: 'manual' });
  const setPrivate = on => fetch(B + '/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ brand: { private: on } }) });

  t.section('Chế độ riêng tư');
  await t.run('chế độ riêng tư', async () => {
    let r = await get('/');
    t.ok(r.status === 200, 'mặc định: website mở cho mọi người', r.status);

    r = await setPrivate(true);
    const saved = await r.json();
    t.ok(r.status === 200 && saved.brand && saved.brand.private === true, 'admin bật chế độ riêng tư → lưu được', saved);

    for (const url of ['/', '/shop', '/khoa-hoc', '/xep-hang', '/shop.html', '/assets/data/products.js', '/sitemap.xml']) {
      r = await get(url);
      const html = await r.text();
      t.ok(r.status === 503 && /RA MẮT/.test(html) && /noindex/.test(r.headers.get('x-robots-tag') || ''), 'khách mở ' + url + ' → trang "Sắp ra mắt", Google không lập chỉ mục', r.status);
    }
    r = await get('/robots.txt');
    t.ok(/Disallow: \/\n/.test(await r.text()), 'robots.txt chặn toàn bộ khi đang riêng tư');

    r = await get('/admin');
    t.ok(r.status === 200, 'trang quản trị vẫn mở được để đăng nhập', r.status);
    r = await get('/assets/js/site.js');
    t.ok(r.status === 200, 'CSS / JS vẫn tải được', r.status);
    r = await get('/api/settings', { Authorization: admin.Authorization });
    t.ok(r.status === 200, 'API quản trị vẫn chạy', r.status);

    r = await fetch(B + '/api/auth/preview', { method: 'POST' });
    t.ok(r.status === 401, 'không đăng nhập thì không xin được vé xem trước', r.status);
    r = await fetch(B + '/api/auth/preview', { method: 'POST', headers: admin });
    const setCookie = r.headers.get('set-cookie') || '';
    const cookie = (setCookie.match(/dc_pv=[^;]+/) || [''])[0];
    t.ok(r.status === 200 && cookie && /HttpOnly/i.test(setCookie), 'đăng nhập quản trị → nhận vé xem trước (cookie HttpOnly)', setCookie);

    r = await get('/', { Cookie: cookie });
    t.ok(r.status === 200 && !/RA MẮT/.test(await r.text()), 'có vé xem trước → xem website như bình thường', r.status);
    r = await get('/shop', { Cookie: cookie });
    t.ok(r.status === 200, 'có vé → mở được Shop', r.status);
    r = await get('/', { Cookie: 'dc_pv=gia-mao' });
    t.ok(r.status === 503, 'vé giả → vẫn chặn', r.status);
    r = await get('/api/settings', { Authorization: 'Bearer ' + cookie.slice(6) });
    t.ok(r.status === 401, 'vé xem trước không dùng thay đăng nhập API được', r.status);

    r = await fetch(B + '/api/auth/preview', { method: 'DELETE' });
    t.ok(/dc_pv=;.*Max-Age=0/i.test(r.headers.get('set-cookie') || ''), 'đăng xuất → xóa vé xem trước', r.headers.get('set-cookie'));

    r = await setPrivate(false);
    t.ok(r.status === 200, 'tắt chế độ riêng tư', r.status);
    r = await get('/');
    t.ok(r.status === 200, 'tắt xong → khách mở website bình thường', r.status);
  });
  await setPrivate(false).catch(() => {});

  t.section('Logo riêng ở trang quản trị');
  await t.run('logo trang quản trị', async () => {
    const setLogo = logo => fetch(B + '/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ brand: { logo } }) });
    let html = await (await get('/admin')).text();
    t.ok((html.match(/brand__mark/g) || []).length >= 3 && !/brand__logo"/.test(html), 'chưa tải logo → dùng logo mặc định');
    const r = await setLogo('/assets/img/__test-logo.png');
    t.ok(r.status === 200, 'lưu logo riêng', r.status);
    html = await (await get('/admin')).text();
    t.ok((html.match(/<img class="brand__logo" src="\/assets\/img\/__test-logo.png"/g) || []).length === 3 && !/<span class="brand__word">Dapper Combat/.test(html),
      'có logo riêng → màn đăng nhập, thanh trên, menu trái đều dùng logo đó, bỏ chữ lặp');
    await setLogo('');
  });

  t.section('Pháp lý: thông tin doanh nghiệp, chính sách, đồng ý, xác minh Google');
  await t.run('pháp lý', async () => {
    const put = (url, body) => fetch(B + url, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
    let r = await put('/api/cms', { contact: { company: 'CÔNG TY CỔ PHẦN THỬ', taxId: '0318379975', email: 'cskh@example.com', bizDate: '29/03/2024',
      regAddr: '27/13 đường số 13, Tam Bình', legalRep: 'Nguyễn Văn A', moitUrl: 'https://evil.example.com/x', moitImg: 'http://online.gov.vn/logo.png' } });
    t.ok(r.status === 200, 'lưu thông tin doanh nghiệp', r.status);
    const cj = await (await get('/assets/data/cms.js')).text();
    t.ok(/0318379975/.test(cj) && /27\/13 đường số 13/.test(cj) && !/evil\.example/.test(cj) && /online\.gov\.vn/.test(cj), 'trang nhận MST, trụ sở; link logo Bộ Công Thương chỉ nhận tên miền .gov.vn');
    // trang chính sách dùng biến {biz.*}
    const list = await (await fetch(B + '/api/pages', { headers: admin })).json();
    const pg = list.find(p => p.slug === 'chinh-sach-bao-mat');
    r = await put('/api/pages/' + pg.id, { ...pg, published: true, body: { vi: '<p>{biz.name} — MST {biz.tax} — <a href="mailto:{biz.email}">mail</a> <a href="tel:{biz.phone}">gọi</a></p>', en: '<p>{biz.name} open {hours.days}</p>' } });
    t.ok(r.status === 200, 'lưu trang chính sách', r.status);
    const html = await (await get('/trang/chinh-sach-bao-mat')).text();
    t.ok(/CÔNG TY CỔ PHẦN THỬ — MST 0318379975/.test(html) && /href="mailto:cskh@example.com"/.test(html) && /href="tel:/.test(html), 'trang chính sách tự điền tên công ty, MST, email, link gọi', html.match(/<article data-lang-body="vi">[\s\S]{0,300}/));
    t.ok(/data-lang-body="en"[^>]*>[^<]*<p>CÔNG TY CỔ PHẦN THỬ open (Mon|Every)/.test(html), 'bản tiếng Anh điền biến bằng tiếng Anh');
    await put('/api/pages/' + pg.id, { ...pg });
    // đồng ý chính sách → lưu thời điểm
    r = await fetch(B + '/api/consults', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.9.9.9' }, body: JSON.stringify({ type: 'gym', name: 'Khách Đồng Ý', phone: '0912000444', consent: true }) });
    const id = (await r.json()).id;
    const c = (await (await fetch(B + '/api/consults', { headers: admin })).json()).find(x => x.id === id);
    t.ok(c && c.consentAt > 0, 'yêu cầu tư vấn lưu thời điểm khách đồng ý chính sách bảo mật', c);
    // mã xác minh Google / Bing
    r = await put('/api/settings', { brand: { verifyGoogle: '<meta name="google-site-verification" content="abcDEF123_-xyz" />', verifyBing: 'B1C2D3E4F5' } });
    const home = await (await get('/')).text();
    t.ok(/<meta name="google-site-verification" content="abcDEF123_-xyz">/.test(home) && /<meta name="msvalidate.01" content="B1C2D3E4F5">/.test(home), 'dán thẻ meta Google / mã Bing → trang có thẻ xác minh');
    await put('/api/settings', { brand: { verifyGoogle: '', verifyBing: '' } });
    await put('/api/cms', { contact: { company: null, taxId: null, email: null, bizDate: null, regAddr: null, legalRep: null, moitUrl: null, moitImg: null } });
    // 4 link ở khối “Phòng tập & cửa hàng” (Facebook, Zalo, Chỉ đường Google Maps, Gọi hotline) lấy theo mục Liên hệ
    const btn = (h, key) => (h.match(new RegExp('<a [^>]*data-cms-link="' + key + '"[^>]*>')) || [''])[0];
    let h0 = await (await get('/')).text();
    t.ok(/google\.com\/maps\/dir/.test(btn(h0, 'home.locate.12')) && /facebook\.com\/dappercombat/.test(btn(h0, 'home.locate.ln1')) && /zalo\.me\/dappercombat/.test(btn(h0, 'home.locate.ln2')), 'chưa cài: 4 nút dùng link mặc định');
    const cj0 = await (await get('/assets/data/cms.js')).text();
    t.ok(cj0.includes(btn(h0, 'home.locate.12').match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&')), 'link chỉ đường mặc định (chân trang, email) trùng link của nút trên trang chủ');
    r = await put('/api/cms', { contact: { maps: 'https://maps.app.goo.gl/ThuLink123', zalo: 'https://zalo.me/0900000001', facebook: 'https://facebook.com/trang.thu', phone: '0911 222 333' } });
    h0 = await (await get('/')).text();
    t.ok(r.status === 200 && btn(h0, 'home.locate.12').includes('href="https://maps.app.goo.gl/ThuLink123"') && !/google\.com\/maps\/dir/.test(h0), 'Liên hệ › Link chỉ đường → nút “Chỉ đường Google Maps” đổi theo', btn(h0, 'home.locate.12'));
    t.ok(btn(h0, 'home.locate.ln1').includes('https://facebook.com/trang.thu') && btn(h0, 'home.locate.ln2').includes('https://zalo.me/0900000001') && btn(h0, 'home.locate.13').includes('href="tel:0911222333"'), 'Facebook, Zalo, Gọi hotline đổi theo mục Liên hệ');
    // hai số điện thoại có tên riêng (vd Khóa học / Hợp tác)
    t.ok(/<p data-cms="home\.locate\.7"/.test(h0) && !h0.includes('loc-tels'), 'chưa đặt tên số, chưa có số thứ 2 → vẫn là dòng “Hotline: …” như cũ');
    r = await put('/api/cms', { contact: { phone: '0948752505', phoneName: 'Khóa học', phone2: '0907 766 775', phone2Name: 'Đối tác & sỉ | Partners' } });
    h0 = await (await get('/')).text();
    const tels = (h0.match(/<ul class="loc-tels">[\s\S]*?<\/ul>/) || [''])[0];
    t.ok(r.status === 200 && !/<p data-cms="home\.locate\.7"/.test(h0) && (tels.match(/<li>/g) || []).length === 2, 'đặt tên + số thứ 2 → khối Liên hệ hiện 2 dòng “tên · số”', tels);
    t.ok(tels.includes('data-en="Courses">Khóa học</span><span class="loc-tel__v"><a class="loc-tel__n" href="tel:0948752505">0948 752 505</a>') && tels.includes('data-en="Partners">Đối tác &amp; sỉ</span><span class="loc-tel__v"><a class="loc-tel__n" href="tel:0907766775">0907 766 775</a>'),
      'mỗi dòng: tên (tiếng Anh có sẵn hoặc ghi sau dấu |), số bấm để gọi', tels);
    t.ok(btn(h0, 'home.locate.13').includes('href="tel:0948752505"'), 'nút “Gọi hotline” vẫn gọi số thứ nhất');
    r = await put('/api/cms', { contact: { phone2: 'gọi tôi nhé', phone2Name: null } });
    h0 = await (await get('/')).text();
    t.ok(h0.includes('href="tel:0907766775"') && h0.includes('>Hotline 2</span>'), 'số thứ 2 sai định dạng → không lưu, giữ số cũ; bỏ tên → “Hotline 2”');
    // ô số điện thoại ghi chữ tự do (tên người nghe máy): chữ chỉ hiện ở khối Liên hệ; nút gọi, chân trang, dữ liệu Google chỉ lấy số
    r = await put('/api/cms', { contact: { phone: '0948752505 (Phong)', phone2: 'Anh Duy: 0907 766 775', phoneName: null } });
    h0 = await (await get('/')).text();
    const tels2 = (h0.match(/<ul class="loc-tels">[\s\S]*?<\/ul>/) || [''])[0];
    t.ok(r.status === 200 && tels2.includes('href="tel:0948752505">0948 752 505</a><span class="loc-tel__s">(Phong)</span>') && tels2.includes('<span class="loc-tel__s">Anh Duy:</span><a class="loc-tel__n" href="tel:0907766775">0907 766 775</a>'),
      'số kèm chữ tự do → khối Liên hệ hiện đủ chữ, link gọi chỉ lấy số', tels2);
    const rest = h0.replace(tels2, ''), cj2 = await (await get('/assets/data/cms.js')).text();
    t.ok(!rest.includes('(Phong)') && !rest.includes('Anh Duy:') && btn(h0, 'home.locate.13').includes('href="tel:0948752505"') && /"telephone":"0948752505"/.test(h0) && /"phone":"0948752505"/.test(cj2) && /"phone2":"0907 766 775"/.test(cj2),
      'ngoài khối Liên hệ (nút gọi, chân trang, dữ liệu Google) chỉ dùng phần số');
    r = await put('/api/cms', { contact: { phone: '0948752505', phone2: '0907 766 775', phoneName: null } });
    await put('/api/cms', { contact: { phone2: null, phoneName: null } });
    h0 = await (await get('/')).text();
    t.ok(/<p data-cms="home\.locate\.7"[^>]*>Hotline: 0948752505<\/p>/.test(h0), 'xóa tên và số thứ 2 → trở lại dòng “Hotline: …”');
    await put('/api/cms', { contact: { maps: null, zalo: null, facebook: null, phone: null } });
  });

  t.section('Trang danh mục cho Google (/shop/danh-muc/…)');
  await t.run('trang danh mục', async () => {
    const put = (url, body) => fetch(B + url, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
    const sm = await (await get('/sitemap.xml')).text();
    const paths = [...sm.matchAll(/<loc>[^<]*(\/shop\/danh-muc\/[a-z0-9-]+)<\/loc>/g)].map(m => m[1]);
    t.ok(paths.length >= 1 && paths.every(x => /boxing/.test(x)), 'sitemap có trang của từng danh mục đang có sản phẩm, đường dẫn tự thêm “boxing”', paths);
    let h = await (await get(paths[0])).text();
    const h1s = h.match(/<h1[\s>]/g) || [];
    t.ok(h1s.length === 1 && /<h1 class="v3-coll-h">[^<]*Boxing<\/h1>/.test(h) && /<h2[^>]*class="shop-h"/.test(h), 'trang danh mục: đúng 1 thẻ H1 là tên danh mục có từ khóa, khẩu hiệu thành H2');
    t.ok(h.includes('<link rel="canonical" href="') && h.includes(paths[0] + '"') && /"@type":"FAQPage"/.test(h) && /"@type":"ItemList"/.test(h) && /class="cat-seo"/.test(h) && /window\.__DC_CAT="/.test(h),
      'có canonical riêng, dữ liệu FAQPage + ItemList, khối giới thiệu + hỏi đáp');
    const st = await (await fetch(B + '/api/settings', { headers: admin })).json();
    const cats = st.shop.categories, id = (h.match(/__DC_CAT="([^"]+)"/) || [])[1], c0 = cats.find(c => c.id === id);
    let r = await get('/shop?cat=' + id);
    t.ok(r.status === 301 && (r.headers.get('location') || '').endsWith(paths[0]), 'link lọc cũ /shop?cat=… chuyển hẳn (301) sang trang danh mục', r.status);
    r = await get('/shop/danh-muc/khong-co-danh-muc-nay');
    t.ok(r.status === 302 && /\/shop$/.test(r.headers.get('location') || ''), 'đường dẫn danh mục sai → về Shop');
    // sửa trong admin: tên có từ khóa, đường dẫn, tiêu đề, giới thiệu, hỏi đáp
    r = await put('/api/settings', { shop: { categories: cats.map(c => (c.id === id ? { ...c, h1: 'Găng đấm bốc <b>thử</b>', slug: 'Găng Đấm Bốc', seoTitle: 'Tiêu đề thử danh mục', intro: 'Đoạn một.\nĐoạn hai.', faq: [{ q: 'Hỏi thử?', a: 'Đáp thử.' }, { q: '', a: 'thiếu câu hỏi' }] } : c)) } });
    h = await (await get('/shop/danh-muc/gang-dam-boc')).text();
    t.ok(r.status === 200 && /<h1 class="v3-coll-h">Găng đấm bốc bthử\/b<\/h1>/.test(h) && /<title[^>]*>Tiêu đề thử danh mục<\/title>/.test(h) && h.includes('<p>Đoạn một.</p><p>Đoạn hai.</p>') && h.includes('<summary>Hỏi thử?</summary><p>Đáp thử.</p>') && !h.includes('thiếu câu hỏi'),
      'sửa ở Danh mục sản phẩm → trang dùng đúng tên, đường dẫn, tiêu đề, giới thiệu, hỏi đáp (bỏ dấu < >, bỏ dòng thiếu)');
    r = await get(paths[0]);
    t.ok(r.status === 302, 'đổi đường dẫn → link cũ về Shop');
    const cj = await (await get('/assets/data/cms.js')).text();
    t.ok(/"slug":"gang-dam-boc"/.test(cj) && !/Đoạn một/.test(cj), 'trình duyệt nhận đường dẫn + tên danh mục, không nhận đoạn giới thiệu');
    const prod = (sm.match(/<loc>[^<]*(\/shop\/(?!danh-muc)[a-z0-9-]+)<\/loc>/g) || []).map(x => x.replace(/<\/?loc>/g, '').replace(/^https?:\/\/[^/]+/, ''));
    let found = '';
    for (const u of prod) { const ph = await (await get(u)).text(); if (ph.includes('href="/shop/danh-muc/gang-dam-boc" data-v3="cat"')) { found = ph; break; } }
    t.ok(/<title[^>]*>[^<]* — Găng đấm bốc bthử\/b( \| Dapper Combat)?<\/title>/.test(found) && /"category":"Găng đấm bốc bthử\/b"/.test(found), 'trang sản phẩm: tiêu đề + dữ liệu Google có tên danh mục (từ khóa), đường dẫn trỏ về trang danh mục');
    const ll = await (await get('/llms.txt')).text();
    t.ok(ll.includes('## Danh mục sản phẩm') && ll.includes('/shop/danh-muc/gang-dam-boc'), 'llms.txt có mục Danh mục sản phẩm');
    await put('/api/settings', { shop: { categories: cats } });
    h = await (await get(paths[0])).text();
    t.ok(/class="cat-seo"/.test(h) && (c0 ? true : true), 'trả danh mục về như cũ → đường dẫn cũ chạy lại');
  });

  t.section('Nguồn dữ liệu sản phẩm cho Google Merchant Center');
  await t.run('feed Google', async () => {
    const r = await get('/feed/google.xml'), x = await r.text();
    const items = x.split('<item>').slice(1);
    t.ok(r.status === 200 && /xml/.test(r.headers.get('content-type') || '') && x.includes('xmlns:g="http://base.google.com/ns/1.0"') && items.length > 0, 'có /feed/google.xml đúng chuẩn RSS của Google', items.length);
    t.ok(items.every(i => /<g:id>[^<]+<\/g:id>/.test(i) && /<g:link>http[^<]+\/shop\/[^<]+<\/g:link>/.test(i) && /<g:image_link>http[^<]+<\/g:image_link>/.test(i) && /<g:price>\d+ VND<\/g:price>/.test(i) && /<g:availability>(in_stock|out_of_stock)<\/g:availability>/.test(i)),
      'mỗi dòng đủ mã, link, ảnh, giá VND, tình trạng còn hàng');
    const ids = items.map(i => i.match(/<g:id>([^<]+)/)[1]);
    t.ok(new Set(ids).size === ids.length && items.some(i => /<g:item_group_id>/.test(i) && /<g:size>/.test(i)), 'mã không trùng; sản phẩm nhiều size tách theo size, chung item_group_id');
    t.ok(!/[<&](?!\/?(g:|item|rss|channel|title|link|description|\?xml)|amp;|lt;|gt;)/.test(x.replace(/<\?xml[^>]*>/, '')), 'ký tự đặc biệt trong tên / mô tả đã được mã hóa');
  });

  t.section('Xác thực 2 bước + sao lưu tự động');
  await t.run('xác thực 2 bước', async () => {
    const crypto = require('crypto');
    const totp = (secret, step = 0) => {   // cùng thuật toán với ứng dụng xác thực (RFC 6238)
      const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
      for (const ch of secret.replace(/[^A-Z2-7]/g, '')) bits += A.indexOf(ch).toString(2).padStart(5, '0');
      const key = Buffer.from((bits.match(/.{8}/g) || []).map(b => parseInt(b, 2))), c = Buffer.alloc(8);
      c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + step));
      const h = crypto.createHmac('sha1', key).update(c).digest(), o = h[h.length - 1] & 15;
      return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0');
    };
    const post = (url, body, headers = admin) => fetch(B + url, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    const email = (await (await fetch(B + '/api/auth/me', { headers: admin })).json()).email, pw = env.adminPassword;
    const login = code => post('/api/auth/login', code ? { email, password: pw, code } : { email, password: pw }, { 'Content-Type': 'application/json' });
    let r = await post('/api/auth/2fa/setup'), su = await r.json();
    t.ok(r.status === 200 && /^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/.test(su.secret) && /^otpauth:\/\/totp\//.test(su.uri) && /<svg/.test(su.qr || ''), 'tạo khóa bí mật + link otpauth + mã QR (SVG)');
    r = await login();
    t.ok(r.status === 200, 'mới tạo mã QR, chưa xác nhận → đăng nhập vẫn chỉ cần mật khẩu');
    r = await post('/api/auth/2fa/enable', { code: '000000' });
    t.ok(r.status === 400, 'mã sai → không bật');
    r = await post('/api/auth/2fa/enable', { code: totp(su.secret) }); const en = await r.json();
    t.ok(r.status === 200 && en.codes.length === 8 && new Set(en.codes).size === 8, 'mã đúng → bật, nhận 8 mã dự phòng');
    r = await login(); let j = await r.json();
    t.ok(r.status === 401 && j.need2fa === true && !j.token, 'đăng nhập chỉ có mật khẩu → bị chặn, báo cần mã 2 bước');
    r = await login('123456'); j = await r.json();
    t.ok(r.status === 401 && j.need2fa === true, 'mã 6 số sai → bị chặn');
    r = await login(totp(su.secret)); j = await r.json();
    t.ok(r.status === 200 && j.token && j.user.twoFa === true && !('totp' in j.user), 'mật khẩu + mã đúng → vào được; thông tin trả về không lộ khóa bí mật');
    r = await login(en.codes[0]);
    const again = await login(en.codes[0]);
    t.ok(r.status === 200 && again.status === 401, 'mã dự phòng dùng được đúng 1 lần');
    const us = await (await fetch(B + '/api/users', { headers: admin })).text();
    t.ok(/"twoFa":true/.test(us) && !/"totp"|"secret"|"rec"/.test(us), 'danh sách tài khoản: chỉ có cờ đã bật, không có khóa / mã dự phòng');
    r = await post('/api/auth/2fa/disable', { password: 'sai-mat-khau' });
    t.ok(r.status === 400, 'tắt mà sai mật khẩu → từ chối');
    r = await post('/api/auth/2fa/disable', { password: pw });
    t.ok(r.status === 200 && (await login()).status === 200, 'đúng mật khẩu → tắt, đăng nhập lại chỉ cần mật khẩu');
    r = await post('/api/auth/2fa/setup', {}, { 'Content-Type': 'application/json' });
    t.ok(r.status === 401, 'chưa đăng nhập → không gọi được');
  });
  await t.run('sao lưu tự động', async () => {
    let r = await fetch(B + '/api/backup/auto', { method: 'POST', headers: admin }), j = await r.json();
    t.ok(r.status === 201 && /^tu-dong-\d{8}-\d{4}\.json$/.test(j.name) && j.list.some(x => x.name === j.name && x.size > 100), 'tạo được một bản sao lưu trên máy chủ', j.name);
    r = await fetch(B + '/api/backup/auto/' + j.name, { headers: admin }); const bk = await r.json();
    t.ok(r.status === 200 && bk.app === 'dapper-combat' && bk.files && bk.files['products.json'] && !bk.files['backups'], 'tải về: cùng định dạng với bản sao lưu tải tay');
    r = await get('/api/backup/auto'); const r2 = await fetch(B + '/api/backup/auto/..%2Fusers.json', { headers: admin });
    t.ok(r.status === 401 && r2.status === 404, 'không đăng nhập → 401; tên file lạ → 404');
  });

  t.section('Header bảo mật');
  await t.run('header bảo mật', async () => {
    let r = await get('/');
    const csp = r.headers.get('content-security-policy') || '';
    t.ok(r.headers.get('x-content-type-options') === 'nosniff' && r.headers.get('x-frame-options') === 'SAMEORIGIN' && /camera=\(\)/.test(r.headers.get('permissions-policy') || ''), 'có nosniff, chống nhúng khung, Permissions-Policy');
    t.ok(/object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && /frame-ancestors 'self'/.test(csp) && /default-src 'self' https:/.test(csp), 'CSP: không plugin, không đổi <base>, chỉ nguồn https', csp);
    t.ok(!r.headers.get('strict-transport-security') && !/upgrade-insecure-requests|form-action/.test(csp), 'chạy http (máy thử) → không gửi HSTS, không ép nâng https');
    r = await get('/', { 'x-forwarded-proto': 'https' });
    t.ok(/max-age=31536000/.test(r.headers.get('strict-transport-security') || '') && /form-action 'self' https:; upgrade-insecure-requests/.test(r.headers.get('content-security-policy') || ''), 'chạy https (web thật) → có HSTS 1 năm, form chỉ gửi về nguồn https, nâng link http lên https');
    r = await get('/api/orders');
    t.ok(r.status === 401 && r.headers.get('content-security-policy'), 'API cũng có header bảo mật, không đăng nhập → 401');
  });

  t.section('Mã phiên bản cho CSS / JS');
  await t.run('mã phiên bản', async () => {
    for (const url of ['/', '/shop', '/admin', '/khoa-hoc']) {
      const html = await (await get(url)).text();
      const plain = html.match(/(?:src|href)="\/assets\/(?:js|css)\/[\w.-]+\.(?:js|css)"/g);
      t.ok(/\/assets\/js\/[\w.-]+\.js\?v=[0-9a-f]{10}"/.test(html) && !plain, url + ': mọi file CSS / JS có ?v=… (cập nhật xong khách tải bản mới ngay)', plain);
    }
    const r = await get('/assets/js/site.js?v=abc');
    t.ok(r.status === 200, 'file có ?v= vẫn tải được', r.status);
  });
};
