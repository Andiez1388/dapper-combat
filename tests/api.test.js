/*
 * Kiểm tra API + trang do server dựng (không cần trình duyệt).
 * Chạy trên máy chủ thử (tests/lib/sandbox.js) — dữ liệu tạm, không đụng dữ liệu thật.
 */
const fs = require('fs');
const path = require('path');

module.exports = async function apiTests(env, t) {
  const B = env.base;
  let ip = 0;
  const req = async (url, o = {}) => {
    const r = await fetch(B + url, {
      method: o.method || 'GET', redirect: 'manual',
      // mỗi lượt gọi một IP giả (máy chủ tin X-Forwarded-For từ chính máy) → không vướng giới hạn chống spam
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.' + (++ip >> 8 & 255) + '.' + (ip & 255), ...(o.tok ? { Authorization: 'Bearer ' + o.tok } : {}), ...(o.headers || {}) },
      body: o.raw != null ? o.raw : o.body ? JSON.stringify(o.body) : undefined,
    });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* HTML */ }
    return { s: r.status, j, t: text, h: r.headers };
  };
  const PW = 'Thu-nghiem-' + Date.now();
  let T = '';   // phiên quản trị sau khi đổi mật khẩu
  env.adminPassword = PW;

  t.section('Đăng nhập & bảo mật');
  await t.run('đăng nhập', async () => {
    const secret = path.join(env.data, '.jwt-secret');
    t.ok(fs.existsSync(secret) && fs.readFileSync(secret, 'utf8').trim().length >= 64, 'tự tạo khóa đăng nhập ngẫu nhiên (data/.jwt-secret)');
    let r = await req('/api/auth/login', { method: 'POST', body: { email: ' ADMIN@DapperCombat.com ', password: 'admin123' } });
    t.ok(r.s === 200 && r.j.user.mustChange === true && !('password' in r.j.user), 'tài khoản mặc định: đăng nhập được (email không phân biệt hoa thường), bị bắt đổi mật khẩu', r.j);
    const t1 = r.j.token;
    const users = JSON.parse(fs.readFileSync(path.join(env.data, 'users.json'), 'utf8'));
    t.ok(String(users[0].password).startsWith('scrypt$'), 'mật khẩu lưu bằng scrypt');
    r = await req('/api/orders', { tok: t1 });
    t.ok(r.s === 403 && r.j.mustChange === true, 'chưa đổi mật khẩu → API quản trị bị chặn (403)', r);
    r = await req('/api/auth/change-password', { method: 'POST', tok: t1, body: { currentPassword: 'admin123', newPassword: 'admin123' } });
    t.ok(r.s === 400, 'không cho đặt lại admin123');
    r = await req('/api/auth/change-password', { method: 'POST', tok: t1, body: { currentPassword: 'admin123', newPassword: PW } });
    t.ok(r.s === 200 && r.j.token && r.j.user.mustChange === false, 'đổi mật khẩu → nhận phiên mới', r.j);
    T = r.j.token;
    env.adminToken = T;
    t.ok((await req('/api/orders', { tok: t1 })).s === 401, 'phiên cũ hết hiệu lực sau khi đổi mật khẩu');
    t.ok((await req('/api/orders', { tok: T })).s === 200, 'phiên mới dùng được');
    t.ok((await req('/api/auth/login', { method: 'POST', body: { email: 'admin@dappercombat.com', password: 'admin123' } })).s === 401, 'admin123 không còn đăng nhập được');
    r = await fetch(B + '/', { headers: { Origin: 'https://evil.example' } });
    t.ok(!r.headers.get('access-control-allow-origin'), 'không mở CORS cho trang khác');
    r = await req('/shop/%E0%A4%A');
    t.ok(r.s === 404 && !/URIError|node_modules|\bat \w/.test(r.t), 'đường dẫn lỗi → 404, không lộ chi tiết máy chủ');
    r = await req('/api/orders', { method: 'POST', raw: '{bad json' });
    t.ok(r.s === 400 && r.j && r.j.error === 'Yêu cầu không hợp lệ', 'JSON hỏng → 400 gọn', r.j);
  });

  t.section('Sản phẩm, mã giảm giá, đơn hàng, tồn kho');
  await t.run('đơn hàng', async () => {
    const prods = (await req('/api/products')).j;
    t.ok(Array.isArray(prods) && prods.length >= 1, 'có danh sách sản phẩm', prods);
    const p = prods[0];
    t.ok(p.reviews === 0 && p.rating === 0, 'sản phẩm mẫu không có số đánh giá giả');
    const cmsjs = (await req('/assets/data/cms.js')).t;
    t.ok(!/DAPPER10|GIAM100|FREESHIP/.test(cmsjs), 'danh sách mã giảm giá không gửi ra trình duyệt');
    // file trong public/ ai cũng tải được (kể cả JS trang quản trị) → không được nhắc tên mã giảm giá, kể cả trong chú thích
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|html|css|json|txt|xml)$/i.test(e.name) ? [path.join(d, e.name)] : []);
    const leaks = walk(path.join(__dirname, '..', 'public')).filter(f => /DAPPER10|GIAM100|FREESHIP/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(path.join(__dirname, '..'), f));
    t.ok(leaks.length === 0, 'file công khai không lộ tên mã giảm giá', leaks);
    let r = await req('/api/promo', { method: 'POST', body: { code: 'dapper10' } });
    t.ok(r.s === 200 && r.j.code === 'DAPPER10' && r.j.pct === 0.1, 'kiểm tra mã giảm giá qua server', r.j);
    r = await req('/api/promo', { method: 'POST', body: { code: 'XYZ', lang: 'en' } });
    t.ok(r.s === 404 && /Invalid/.test(r.j.error), 'mã sai → báo lỗi tiếng Anh khi khách xem EN', r.j);
    const order = (city, ship, extra = {}) => ({ customer: { name: 'Khách Thử', phone: '0901234567', address: '12 Đường Số 1', city }, items: [{ id: p.id, qty: 2, size: p.sizes[0], color: p.colors[0][0] }], pay: 'bank', ship, ...extra });
    r = await req('/api/orders', { method: 'POST', body: { ...order('HCM', 'std'), customer: { name: 'K', phone: '1' }, lang: 'en' } });
    t.ok(r.s === 400 && r.j.error === 'Please enter your name', 'lỗi đặt hàng bằng tiếng Anh', r.j);
    // giao ngay: ngoài khung giờ nhận đơn (giờ VN) → từ chối; trong khung → phí đồng giá expressFee
    const vnH = new Date(Date.now() + 7 * 3600e3).getUTCHours(), hh = h => String(h % 24).padStart(2, '0') + ':00';
    await req('/api/settings', { method: 'PUT', tok: T, body: { shop: { now: { from: hh(vnH + 3), to: hh(vnH + 4) } } } });
    r = await req('/api/orders', { method: 'POST', body: order('Tp. Hồ Chí Minh', 'exp') });
    t.ok(r.s === 400 && /Giao ngay nhận đơn từ/.test(r.j.error), 'giao ngay ngoài khung giờ bị từ chối', r.j);
    await req('/api/settings', { method: 'PUT', tok: T, body: { shop: { now: { from: '00:00', to: '23:59' } } } });
    r = await req('/api/orders', { method: 'POST', body: order('Hà Nội', 'exp') });
    t.ok(r.s === 400 && /TP\.HCM/.test(r.j.error), 'giao ngay ngoài TP.HCM bị từ chối', r.j);
    const stockOf = async id => (await req('/api/admin/products', { tok: T })).j.find(x => x.id === id).stock;
    const s0 = await stockOf(p.id);
    r = await req('/api/orders', { method: 'POST', body: order('Tp. Hồ Chí Minh', 'exp', { promo: 'DAPPER10' }) });
    t.ok(r.s === 201 && r.j.discount === Math.round(p.price * 2 * 0.1) && r.j.slip && r.j.slip.k, 'đặt hàng hỏa tốc TP.HCM + mã giảm 10% (server tự tính)', r.j);
    t.ok(r.j.shipping === 35000, 'giao ngay: phí đồng giá, không cộng phí tiêu chuẩn', r.j.shipping);
    const oid = r.j.id; env.order = r.j;
    t.ok(await stockOf(p.id) === s0 - 2, 'đặt hàng trừ tồn kho');
    const put = st => req('/api/orders/' + oid, { method: 'PUT', tok: T, body: { status: st } });
    await put('cancelled'); t.ok(await stockOf(p.id) === s0, 'hủy đơn → trả hàng về kho');
    await put('confirmed'); t.ok(await stockOf(p.id) === s0 - 2, 'mở lại đơn → trừ kho lại');
    await put('cancelled'); await put('cancelled'); t.ok(await stockOf(p.id) === s0, 'hủy nhiều lần chỉ trả kho 1 lần');
    const hist = (await req('/api/orders', { tok: T })).j.find(o => o.id === oid).history;
    t.ok(hist[hist.length - 1].by === 'admin@dappercombat.com', 'lịch sử ghi người đổi trạng thái');
    r = await req('/api/orders', { method: 'POST', body: order('HCM', 'std') });
    r = await req('/api/orders/' + r.j.id, { method: 'DELETE', tok: T });
    t.ok(r.j && r.j.restocked === true && await stockOf(p.id) === s0, 'xóa đơn chưa giao → trả hàng về kho', r.j);
    const full = (await req('/api/admin/products', { tok: T })).j.find(x => x.id === p.id);
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...full, stock: 1 } });
    r = await put('new');
    t.ok(r.s === 409 && /Không đủ hàng/.test(r.j.error), 'mở lại đơn khi kho không đủ → báo lỗi', r.j);
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...full, stock: 0 } });
    r = await req('/api/orders', { method: 'POST', body: { ...order('HCM', 'std'), lang: 'en' } });
    t.ok(r.s === 409 && /sold out/.test(r.j.error), 'hết hàng → không đặt được', r.j);
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...full, stock: 3 } });
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...full, stock: 5, stockWas: 5 } });
    t.ok(r.j.stock === 3, 'lưu sản phẩm không sửa ô tồn kho → giữ số hiện tại', r.j && r.j.stock);
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...full } });
  });

  t.section('Trường sản phẩm mới, đường dẫn, SEO');
  await t.run('sản phẩm', async () => {
    const list = (await req('/api/admin/products', { tok: T })).j, p = list[0], q = list[1];
    const old = (await req('/sitemap.xml')).t.match(/\/shop\/([a-z0-9-]+)<\/loc>/)[1];
    let r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...p, nameEn: 'Test EN', features: [{ vi: 'Điểm 1', en: 'Point 1' }, { vi: '' }], video: '/assets/uploads/x.mp4', seoTitle: 'Tiêu đề SEO', seoDesc: 'Mô tả SEO', slug: 'Đường Dẫn Mới!', colors: [[p.colors[0][0], p.colors[0][1]], ['__x', 'sai', 'Xanh lá', 'Green']] } });
    t.ok(r.s === 200 && r.j.nameEn === 'Test EN' && r.j.features.length === 1 && r.j.slug === 'duong-dan-moi' && r.j.video === '/assets/uploads/x.mp4', 'lưu tên EN, điểm nổi bật, video, đường dẫn (tự bỏ dấu)', r.j);
    t.ok(JSON.stringify(r.j.colors[1]) === JSON.stringify(['x', '#141414', 'Xanh lá', 'Green']), 'màu tự đặt tên', r.j.colors);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { colors: [['black', '#111111', '', '', '/assets/uploads/den.jpg'], ['red', '#c8102e', 'Đỏ', 'Red', 'javascript:x'], ['navy', '#18264a']] } });
    t.ok(r.s === 200 && r.j.colors[0][4] === '/assets/uploads/den.jpg' && r.j.colors[0].length === 5 && r.j.colors[1].length === 4 && r.j.colors[2].length === 2, 'ảnh riêng từng màu: nhận link hợp lệ, bỏ link lạ', r.j.colors);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { contactCustom: true, contactNote: { vi: '<b>Nhắn</b> tụi mình', en: '' }, badge: 'limited' } });
    t.ok(r.s === 200 && r.j.contactCustom === true && r.j.contactNote.vi.indexOf('<') < 0 && r.j.badge === 'limited', 'custom qua tin nhắn + nhãn giới hạn', r.j);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { contactCustom: false, contactNote: { vi: '', en: '' } } });
    t.ok(r.s === 200 && !('contactCustom' in r.j) && !('contactNote' in r.j), 'tắt custom qua tin nhắn', r.j);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { guide: 'groin' } });
    t.ok(r.s === 200 && r.j.guide === 'groin', 'bảng size riêng của sản phẩm (Groin guard)', r.j.guide);
    // đánh giá từ khách hàng: ≤ 8 ảnh đã tải lên web + ≤ 8 link TikTok (bỏ link lạ, bỏ trùng, bỏ ?tham số)
    {
      const im = Array.from({ length: 10 }, (_, i) => '/assets/uploads/rv' + i + '.jpg').concat(['/etc/passwd', 'https://evil.com/x.jpg', '/assets/uploads/x.svg']);
      const tl = Array.from({ length: 20 }, (_, i) => 'https://www.tiktok.com/@khach.' + i + '/video/73000000000000000' + (10 + i)).concat(['https://www.tiktok.com/@khach.0/video/7300000000000000010?is_from_webapp=1', 'https://evil.com/@a/video/7300000000000000099', 'javascript:alert(1)']);
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revImgs: im, tiktok: tl } });
      t.ok(r.s === 200 && r.j.revImgs.length === 8 && r.j.revImgs.every(u => /^\/assets\/uploads\/rv\d\.jpg$/.test(u)), 'ảnh review: tối đa 8, chỉ ảnh đã tải lên web', r.j.revImgs);
      t.ok(r.j.tiktok.length === 16 && r.j.tiktok.every(x => /^https:\/\/www\.tiktok\.com\/@khach\.\d+\/video\/\d+$/.test(x.src) && /^\d+$/.test(x.tt) && x.handle.startsWith('khach.')), 'video TikTok: tối đa 16, bỏ link lạ / trùng, lấy mã video + tên tài khoản từ link', r.j.tiktok.map(x => x.src));
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { name: r.j.name } });
      t.ok(r.j.tiktok && r.j.tiktok.length === 16 && r.j.revImgs.length === 8, 'lưu phần khác của sản phẩm: giữ nguyên ảnh review + video');
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { tiktok: ['https://www.tiktok.com/@khach.1/video/7300000000000000011', '/assets/uploads/clip1.mp4', 'https://evil.example/x.mp4', '/assets/uploads/../x.mp4', '/assets/uploads/x.mov'] } });
      t.ok(r.s === 200 && r.j.tiktok.length === 1 && r.j.revVids && r.j.revVids.length === 1 && r.j.revVids[0].src === '/assets/uploads/clip1.mp4',
        'video MP4 nằm trong ô link (bản trước) → chuyển sang mục Video tải lên; bỏ file ngoài / đường dẫn lạ', [r.j.tiktok.map(x => x.src), r.j.revVids]);
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { tiktok: [], revVids: [{ src: '/assets/uploads/v2.mp4', poster: '/assets/uploads/v2.jpg' }, '/assets/uploads/v3.webm', { src: '/assets/uploads/v2.mp4' }, { src: 'https://evil.example/v.mp4' }, { src: '/assets/uploads/v4.mp4', poster: 'https://evil.example/p.jpg' }] } });
      {
        const many = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revVids: Array.from({ length: 20 }, (_, i) => '/assets/uploads/m' + i + '.mp4') } });
        t.ok(many.s === 200 && many.j.revVids.length === 16, 'video tải lên: tối đa 16', many.j.revVids.length);
      }
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { tiktok: [], revVids: [{ src: '/assets/uploads/v2.mp4', poster: '/assets/uploads/v2.jpg' }, '/assets/uploads/v3.webm', { src: '/assets/uploads/v2.mp4' }, { src: 'https://evil.example/v.mp4' }, { src: '/assets/uploads/v4.mp4', poster: 'https://evil.example/p.jpg' }] } });
      t.ok(r.s === 200 && !('tiktok' in r.j) && r.j.revVids.length === 3 && r.j.revVids[0].poster === '/assets/uploads/v2.jpg' && !('poster' in r.j.revVids[2]),
        'video tải lên: chỉ file trên web, bỏ trùng, ảnh bìa phải là ảnh đã tải lên', r.j.revVids);
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revVids: [] } });
      t.ok(r.s === 200 && !('revVids' in r.j), 'xóa hết video tải lên → bỏ hẳn');
      {
        const { coverFromHtml } = require('../lib/clips');
        const pg = '{"x":{"cover":"https:\\u002F\\u002Fp16-a.tiktokcdn.com\\u002Fkhac.jpg"},"itemInfo":{"itemStruct":{"id":"771","video":{"cover":"https:\\u002F\\u002Fp16-common-sign.tiktokcdn.com\\u002Fb~tplv.image?x-expires=2&x-signature=a%2Bb"}}}}';
        t.ok(coverFromHtml(pg, '771') === 'https://p16-common-sign.tiktokcdn.com/b~tplv.image?x-expires=2&x-signature=a%2Bb' && coverFromHtml('{"cover":"https://evil.example/x.jpg"}', '1') === '',
          'ảnh bìa TikTok lấy từ trang video: đúng video, chỉ nhận ảnh của TikTok');
      }
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revTexts: [
        { name: 'An <b>', stars: 9, date: '2026-11-30', text: 'Dài\r\n\r\n\r\n\r\nRất tốt <script>', img: '/assets/uploads/abc123.jpg' },
        { name: 'Bình', stars: 4, text: '   ' },
        { name: 'Chi', stars: 2, date: 'hôm qua', text: 'Ổn', img: 'https://evil.example/x.jpg' },
        { name: 'Dũng', stars: 0, text: 'Đường dẫn ảnh lạ', img: '/assets/uploads/../x.jpg' }] } });
      const rt = r.j.revTexts || [];
      t.ok(r.s === 200 && rt.length === 3 && rt[0].stars === 5 && rt[0].text === 'Dài\n\nRất tốt script' && !/[<>]/.test(rt[0].name) && rt[0].date === '2026-11-30' && !('date' in rt[1]),
        'đánh giá bằng chữ: giữ xuống dòng, bỏ thẻ HTML, sao 1–5, bỏ đánh giá trống, ngày sai định dạng thì bỏ', rt);
      t.ok(rt[0].img === '/assets/uploads/abc123.jpg' && !('img' in rt[1]) && !('img' in rt[2]) && rt[2].stars === 5,
        'mỗi đánh giá kèm 1 ảnh: chỉ nhận ảnh đã tải lên web, bỏ link ngoài / đường dẫn lạ', rt);
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { name: p.name } });
      t.ok((r.j.revTexts || []).length === 3, 'lưu phần khác của sản phẩm: giữ nguyên đánh giá');
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revImgs: [], tiktok: [], revTexts: [] } });
      t.ok(r.s === 200 && !('revImgs' in r.j) && !('tiktok' in r.j) && !('revTexts' in r.j), 'xóa hết → bỏ hẳn (trang sản phẩm ẩn mục Đánh giá từ khách hàng)');
    }
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { guide: 'lung-tung' } });
    t.ok(r.s === 200 && !('guide' in r.j), 'bảng size lạ → bỏ (theo danh mục)', r.j.guide);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { pos: '3' } });
    t.ok(r.s === 200 && r.j.pos === 3, 'thứ tự hiển thị lưu thành số', r.j.pos);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { pos: '' } });
    t.ok(r.s === 200 && !('pos' in r.j), 'xóa thứ tự hiển thị', r.j.pos);
    // tối đa 6 ảnh / màu: [ảnh đầu, [ảnh thêm]] — bỏ link lạ, ảnh trùng; ảnh đầu sai thì ảnh thêm đầu tiên lên thay
    const six = n => Array.from({ length: n }, (_, i) => '/assets/uploads/c' + i + '.jpg');
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { box: '/assets/uploads/hop.jpg', colors: [['black', '#111111', '', '', six(1)[0], six(8).slice(1).concat(['javascript:x', six(1)[0]])], ['red', '#c8102e', '', '', 'javascript:x', ['/assets/uploads/do1.jpg', '/assets/uploads/do2.jpg']], ['navy', '#18264a', '', '', '', 'khong-phai-mang']] } });
    t.ok(r.s === 200 && r.j.box === '/assets/uploads/hop.jpg' && JSON.stringify([r.j.colors[0][4]].concat(r.j.colors[0][5])) === JSON.stringify(six(6))
      && JSON.stringify(r.j.colors[1].slice(4)) === JSON.stringify(['/assets/uploads/do1.jpg', ['/assets/uploads/do2.jpg']]) && r.j.colors[2].length === 2, 'ảnh hộp + tối đa 6 ảnh mỗi màu', { box: r.j.box, colors: r.j.colors });
    // trả lại màu như trước cho các bước sau
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { box: 'javascript:alert(1)', colors: [['black', '#111111', '', '', '/assets/uploads/den.jpg'], ['red', '#c8102e', 'Đỏ', 'Red'], ['navy', '#18264a']] } });
    t.ok(r.s === 200 && r.j.box === '' && r.j.colors[0].length === 5, 'ảnh hộp: bỏ link lạ', { box: r.j.box, colors: r.j.colors });
    for (const [u, ok] of [['/assets/uploads/hd.mp4', true], ['https://youtu.be/dQw4w9WgXcQ', true], ['https://www.youtube.com/shorts/abc123XYZ', true], ['https://evil.example/x.html', false], ['javascript:alert(1)', false]]) {
      r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { howto: u } });
      t.ok(r.s === 200 && r.j.howto === (ok ? u : ''), 'video hướng dẫn: ' + u + (ok ? ' được nhận' : ' bị bỏ'), r.j.howto);
    }
    r = await req('/shop/' + old);
    t.ok(r.s === 301 && r.h.get('location') === '/shop/duong-dan-moi', 'đường dẫn cũ → chuyển 301 sang đường dẫn mới', r.s);
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { rating: 0, reviews: 0, revTexts: [{ name: 'Khoa', stars: 5, date: '2026-12-01', text: 'Rất vừa', img: '/assets/uploads/k1.jpg' }, { name: 'Hà', stars: 4, text: 'Ổn' }] } });
    {
      const h = (await req('/shop/duong-dan-moi')).t, ld = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])), pr = ld.flatMap(x => x['@graph'] || [x]).find(x => x['@type'] === 'Product') || {};
      t.ok(pr.aggregateRating && pr.aggregateRating.ratingValue === 4.5 && pr.aggregateRating.reviewCount === 2 && (pr.review || []).length === 2 && pr.review[0].author.name === 'Khoa' && pr.review[0].datePublished === '2026-12-01' && /\/assets\/uploads\/k1\.jpg$/.test(pr.review[0].image),
        'đánh giá thật gửi cho Google: số sao trung bình + từng đánh giá (tên, sao, ngày, ảnh)', pr.aggregateRating);
    }
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { brand: 'Dapper Dudes', spec: { brandNote: { vi: 'Thương hiệu Việt Nam · <b>Đã đăng ký bảo hộ</b>' } } } });
    t.ok(r.s === 200 && r.j.spec && r.j.spec.brandNote.vi === 'Thương hiệu Việt Nam · bĐã đăng ký bảo hộ/b', 'ghi chú thương hiệu: lưu, bỏ thẻ HTML', r.j.spec);
    {
      const h = (await req('/shop/duong-dan-moi')).t;
      t.ok(/"name":"Thương hiệu","value":"Dapper Dudes — Thương hiệu Việt Nam · bĐã đăng ký bảo hộ\/b"/.test(h) || h.includes('Dapper Dudes — Thương hiệu Việt Nam'), 'bảng thông số có dòng Thương hiệu + ghi chú (gửi cho Google)');
    }
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { spec: { material: { vi: 'Da Microfiber mặt trước  \r\n\r\n\r\n\r\nLót EVA 2 lớp' }, warranty: { vi: '1 năm\nKhông bảo hành lỗi do người dùng' } } } });
    t.ok(r.s === 200 && r.j.spec.material.vi === 'Da Microfiber mặt trước\n\nLót EVA 2 lớp' && r.j.spec.warranty.vi === '1 năm\nKhông bảo hành lỗi do người dùng', 'chất liệu, bảo hành: giữ xuống dòng, gộp dòng trống thừa', r.j.spec);
    {
      const h = (await req('/shop/duong-dan-moi')).t;
      t.ok(h.includes('"name":"Chất liệu","value":"Da Microfiber mặt trước; Lót EVA 2 lớp"'), 'dữ liệu gửi Google: xuống dòng đổi thành dấu ;');
    }
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { brand: 'Dapper Combat', spec: { brandNote: { vi: '' } } } });
    t.ok(r.s === 200 && !(r.j.spec && r.j.spec.brandNote), 'xóa ghi chú thương hiệu → bỏ hẳn', r.j.spec);
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { revTexts: [] } });
    {
      // nhân bản: giữ giá, size, màu, mô tả, thông số; bản sao ẩn, tồn kho 0, không chép đánh giá / ảnh / tiêu đề Google
      const before = ((await req('/api/admin/products', { tok: T })).j || []).find(x => x.id === p.id) || {}, srcImg = before.img, srcSeo = before.seoTitle, srcStock = before.stock;
      await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { img: '/assets/uploads/goc.jpg', revTexts: [{ name: 'A', text: 'Tốt' }], seoTitle: 'Tiêu đề riêng', stock: 7 } });
      const src = ((await req('/api/admin/products', { tok: T })).j || []).find(x => x.id === p.id) || {};
      const c = await req('/api/products/' + p.id + '/copy', { method: 'POST', tok: T, body: { count: 3 } });
      const cp = c.j || [];
      t.ok(c.s === 201 && cp.length === 3 && cp.every(x => x.visible === false && x.stock === 0 && !x.img && !x.revTexts && !x.seoTitle && x.price === src.price && JSON.stringify(x.sizes) === JSON.stringify(src.sizes) && JSON.stringify(x.spec) === JSON.stringify(src.spec)) &&
        new Set(cp.map(x => x.id)).size === 3 && cp[0].name.endsWith('(bản sao 1)') && cp[2].name.endsWith('(bản sao 3)'),
        'nhân bản 3 bản: đang ẩn, tồn kho 0, giữ giá / size / thông số, bỏ ảnh / đánh giá / tiêu đề Google', cp.map(x => x.name));
      const c2 = await req('/api/products/' + p.id + '/copy', { method: 'POST', tok: T, body: { count: 1, images: true } });
      t.ok(c2.s === 201 && c2.j[0].img === '/assets/uploads/goc.jpg' && c2.j[0].name.endsWith('(bản sao 4)'), 'nhân bản kèm ảnh; tên không trùng bản sao cũ', c2.j[0].name);
      t.ok((await req('/api/products/' + p.id + '/copy', { method: 'POST', body: { count: 1 } })).s === 401, 'nhân bản: cần đăng nhập');
      for (const x of cp.concat(c2.j)) await req('/api/products/' + x.id, { method: 'DELETE', tok: T });
      await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { img: srcImg || '', revTexts: [], seoTitle: srcSeo || '', stock: srcStock } });
    }
    r = await req('/shop/duong-dan-moi');
    t.ok(r.s === 200 && /<title[^>]*>Tiêu đề SEO<\/title>/.test(r.t) && /content="Mô tả SEO"/.test(r.t) && /"@type":"Product"/.test(r.t), 'trang sản phẩm: tiêu đề / mô tả SEO riêng + dữ liệu sản phẩm cho Google');
    r = await req('/api/products/' + q.id, { method: 'PUT', tok: T, body: { ...q, slug: 'duong-dan-moi' } });
    t.ok(r.s === 400, 'trùng đường dẫn sản phẩm khác → báo lỗi');
    r = await req('/shop/khong-co-san-pham-nay');
    t.ok(r.s === 404 && r.t.includes('__DC_NOTFOUND=1'), 'link sản phẩm sai → 404 + thông báo trên trang');
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...p } });
  });

  t.section('SEO & trang công khai');
  await t.run('seo', async () => {
    let r = await req('/robots.txt');
    t.ok(r.s === 200 && /Sitemap: .*\/sitemap\.xml/.test(r.t) && /Disallow: \/admin/.test(r.t), 'robots.txt');
    r = await req('/sitemap.xml');
    t.ok(r.s === 200 && /<loc>[^<]*\/khoa-hoc<\/loc>/.test(r.t) && /\/shop\/[a-z0-9-]+<\/loc>/.test(r.t), 'sitemap.xml có trang chính + sản phẩm');
    r = await req('/');
    t.ok(/rel="canonical"/.test(r.t) && /"ExerciseGym"/.test(r.t) && /"@type":"Organization"/.test(r.t) && /"@type":"WebSite"/.test(r.t), 'Trang chủ: link chuẩn + doanh nghiệp, website, phòng tập');
    t.ok(/<noscript><section[^>]*><h2>Sản phẩm/.test(r.t), 'Trang chủ: danh sách sản phẩm có sẵn trong HTML cho máy đọc không chạy JS');
    const lds = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    r = await req('/robots.txt');
    t.ok(/User-agent: GPTBot\nAllow: \//.test(r.t) && /User-agent: PerplexityBot/.test(r.t) && /llms\.txt/.test(r.t), 'robots.txt: cho phép máy đọc AI + chỉ tới llms.txt');
    r = await req('/llms.txt');
    const prods = (await req('/api/products')).j;
    t.ok(r.s === 200 && /^# Dapper Combat/.test(r.t) && r.t.includes('## Khóa học & học phí') && r.t.includes(prods[0].name) && /\/shop\/[a-z0-9-]+\) — [\d.]+₫/.test(r.t), 'llms.txt: doanh nghiệp, sản phẩm + giá, học phí');
    r = await req('/khoa-hoc');
    let L = lds(r.t);
    t.ok(L.some(x => x['@type'] === 'ItemList' && x.itemListElement[0].item['@type'] === 'Course' && x.itemListElement[0].item.offers.price > 0) && L.some(x => x['@type'] === 'FAQPage' && x.mainEntity.length >= 3), 'Khóa học: danh sách khóa + học phí, hỏi đáp (FAQPage)', L.map(x => x['@type']));
    r = await req('/shop/' + (await req('/sitemap.xml')).t.match(/\/shop\/([a-z0-9-]+)<\/loc>/)[1]);
    L = lds(r.t);
    const P = L.find(x => x['@type'] === 'Product');
    t.ok(P && P.offers.shippingDetails && /MerchantReturnNotPermitted/.test(P.offers.hasMerchantReturnPolicy.returnPolicyCategory) && P.additionalProperty.length >= 2 && L.some(x => x['@type'] === 'FAQPage'), 'Sản phẩm: giao hàng, đổi trả, thông số, hỏi đáp', P && Object.keys(P));
    t.ok(/id="dName">[^<]+</.test(r.t) && /id="dPrice">[\d.]+₫</.test(r.t) && /class="spec-table"><tr>/.test(r.t), 'Sản phẩm: tên, giá, thông số có sẵn trong HTML');
    t.ok((r.t.match(/<h1[\s>]/g) || []).length === 1 && /<h1 class="pdp-name"/.test(r.t), 'Sản phẩm: đúng 1 thẻ H1 (tên sản phẩm)');
    t.ok((((await req('/shop')).t).match(/<h1[\s>]/g) || []).length === 1, 'Shop: đúng 1 thẻ H1');
    r = await req('/truyen-nghe');
    t.ok(/<noscript><main class="tn-seo"><h1>/.test(r.t) && lds(r.t).some(x => x['@type'] === 'FAQPage' && x.mainEntity.length >= 5 && !/\{\w+\}/.test(JSON.stringify(x))), 'Truyền Nghề: chữ có sẵn trong HTML + hỏi đáp có cấu trúc (đã điền học phí, độ tuổi)');
    r = await req('/dich-vu-setup');
    t.ok(/<noscript><main class="svc-seo"><h1>/.test(r.t) && lds(r.t).some(x => x['@type'] === 'FAQPage'), 'Dịch vụ Setup: chữ có sẵn trong HTML + hỏi đáp có cấu trúc');
    r = await req('/sitemap.xml');
    t.ok(!/\/dich-vu-setup<\/loc>/.test(r.t), 'sitemap: bỏ trang đang tắt trên menu (Dịch vụ Setup mặc định tắt)');
    r = await req('/llms-full.txt');
    t.ok(r.s === 200 && r.t.includes('# Toàn văn — Chính sách') && !/<[a-z][^>]*>/i.test(r.t.split('# Toàn văn')[1] || ''), 'llms-full.txt: toàn văn chính sách / bài viết, không còn thẻ HTML');
    r = await req('/0123456789abcdef0123456789abcdef.txt');
    t.ok(r.s === 404, 'IndexNow: file khóa sai → 404');
    r = await req('/shop/checkout');
    t.ok(/name="robots" content="noindex"/.test(r.t), 'trang thanh toán không cho Google lập chỉ mục');
    for (const u of ['/', '/shop', '/khoa-hoc', '/dich-vu-setup']) {
      r = await req(u);
      t.ok(r.s === 200 && !/\{(found|gt|hssv|mem|ship|promo|hours|sched)\.[^}]*\}/.test(r.t), u + ' — không còn biến {…} chưa điền');
    }
    const pg = (await req('/api/pages', { tok: T })).j;
    t.ok(pg.length >= 4 && pg.every(x => !x.published), 'có sẵn 4 trang chính sách ở dạng nháp');
    t.ok(['chinh-sach-gia', 'tiep-nhan-giai-quyet-khieu-nai', 'dieu-kien-han-che-cung-cap', 'chinh-sach-thanh-toan'].every(sl => pg.some(x => x.slug === sl)), 'có sẵn các trang công khai theo NĐ 248/2026 (giá, khiếu nại, điều kiện cung cấp, thanh toán)');
    t.ok(/hoàn tiền/i.test((pg.find(x => x.slug === 'chinh-sach-doi-tra') || { title: {} }).title.vi) && !pg.some(x => x.slug === 'chinh-sach-giao-hang-thanh-toan'), 'giao hàng + đổi trả + hoàn tiền gộp 1 trang');
    {
      const pg = (await req('/api/pages', { tok: T })).j.find(x => x.slug === 'chinh-sach-gia');
      await req('/api/pages/' + pg.id, { method: 'PUT', tok: T, body: { published: true, seoTitle: 'Bảng giá & phí giao hàng — Dapper Combat' } });
      const h = (await req('/trang/chinh-sach-gia')).t;
      t.ok(/<title>Bảng giá &amp; phí giao hàng — Dapper Combat<\/title>/.test(h) && lds(h).some(x => x['@type'] === 'WebPage' && x.publisher && x.publisher.logo) && /property="og:image"/.test(h),
        'trang phụ: tiêu đề Google riêng, WebPage (đơn vị phát hành + logo), ảnh chia sẻ');
      await req('/api/pages/' + pg.id, { method: 'PUT', tok: T, body: { published: false, seoTitle: '' } });
    }
    r = await req('/trang/chinh-sach-giao-hang-thanh-toan');
    t.ok(r.s === 301 && /\/trang\/chinh-sach-doi-tra$/.test(r.h.get('location') || ''), 'đường dẫn giao hàng cũ → chuyển sang trang đã gộp (301)');
    r = await req('/');
    t.ok(!/href="\/trang\//.test(r.t), 'link tới trang chính sách chưa bật bị ẩn');
    // đầu trang chủ: chưa tải ảnh banner → video; tải ảnh banner → ảnh (bỏ video); dùng lại ảnh gốc → video
    t.ok(/<video class="hero-video"/.test(r.t) && !/class="hero-img"/.test(r.t), 'đầu trang: chưa có ảnh banner → dùng video');
    await req('/api/cms', { method: 'PUT', tok: T, body: { media: { 'home.hero.p1': '/assets/uploads/banner-thu.jpg' } } });
    r = await req('/');
    t.ok(/class="hero hero--img"/.test(r.t) && /<img class="hero-img"[^>]*src="\/assets\/uploads\/banner-thu\.jpg"/.test(r.t) && !/<video class="hero-video"/.test(r.t), 'đầu trang: tải ảnh banner → dùng ảnh, bỏ video');
    await req('/api/cms', { method: 'PUT', tok: T, body: { media: { 'home.hero.p2': '/assets/uploads/banner-dt.jpg' } } });
    r = await req('/');
    t.ok(/<picture class="hero-pic"><source media="\(max-width: 600px\)" srcset="\/assets\/uploads\/banner-dt\.jpg"><img class="hero-img"/.test(r.t) && !/class="hero-img-m"/.test(r.t), 'đầu trang: có ảnh banner điện thoại → điện thoại dùng ảnh riêng');
    await req('/api/cms', { method: 'PUT', tok: T, body: { media: { 'home.hero.p1': null, 'home.hero.p2': null } } });
    r = await req('/');
    t.ok(/<video class="hero-video"/.test(r.t) && !/class="hero-img"/.test(r.t), 'đầu trang: dùng lại ảnh gốc → quay lại video');
  });

  t.section('Đăng ký khóa học, tư vấn, nhận tin, phiếu xác nhận');
  await t.run('biểu mẫu', async () => {
    let r = await req('/api/registrations', { method: 'POST', body: { name: 'A', phone: '0901234567', program: 'trial', lang: 'en' } });
    t.ok(r.s === 400 && r.j.error === 'Please enter your name', 'đăng ký: lỗi tiếng Anh');
    r = await req('/api/registrations', { method: 'POST', body: { name: 'Học Viên Thử', phone: '0901234567', program: 'gt', pkg: '12', opt: 'pm', pay: 'full', lang: 'vi' } });
    t.ok(r.s === 201 && /^#DC-REG-/.test(r.j.code) && r.j.slip, 'đăng ký Group Training 12 tháng', r.j);
    env.reg = r.j;
    const regs = (await req('/api/registrations', { tok: T })).j;
    t.ok(regs[0].total > 0 && regs[0].due === regs[0].total, 'server tự tính học phí + số cần trả', regs[0]);
    // Truyền Nghề: học phí theo khóa (course.careerPriceCoach / careerPriceFighter), chưa thu tiền khi đăng ký
    for (const [program, name] of [['coach', 'Học Viên Coach'], ['fighter', 'Học Viên Võ Sĩ']]) {
      r = await req('/api/registrations', { method: 'POST', body: { name, phone: '0907654321', program, programName: 'Truyền Nghề · ' + program, detail: 'Khai giảng 20.02.2027', lang: 'vi' } });
      t.ok(r.s === 201 && /^#DC-REG-/.test(r.j.code), 'đăng ký Truyền Nghề · ' + program, r.j);
    }
    const tn = (await req('/api/registrations', { tok: T })).j.filter(x => x.program === 'coach' || x.program === 'fighter');
    t.ok(tn.length === 2 && tn.every(x => x.total === (x.program === 'coach' ? 85000000 : 65000000) && x.due === 0), 'Truyền Nghề: học phí Coach 85.000.000đ, Võ sĩ 65.000.000đ, chưa thu khi đăng ký', tn.map(x => [x.program, x.total, x.due]));
    // chọn đặt cọc / đóng đủ: số cần trả theo tiền cọc trong Thiết lập (0 = không nhận cọc)
    const dueOf = async (pay, program = 'coach') => {
      const x = await req('/api/registrations', { method: 'POST', body: { name: 'Học Viên Cọc', phone: '0907654322', program, pay, lang: 'vi' } });
      return (await req('/api/registrations', { tok: T })).j.find(e => e.code === x.j.code).due;
    };
    t.ok(await dueOf('deposit') === 2000000 && await dueOf('full') === 85000000 && await dueOf('full', 'fighter') === 65000000, 'Truyền Nghề: tiền cọc mặc định 2.000.000đ; đóng đủ = cả học phí của khóa');
    await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerDeposit: 0 } } });
    t.ok(await dueOf('deposit') === 0, 'Truyền Nghề: tiền cọc 0 (không nhận cọc) → chọn cọc vẫn chưa thu');
    await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerDeposit: 5000000, careerSeats: 2000 } } });
    t.ok(await dueOf('deposit', 'fighter') === 5000000 && await dueOf('') === 0, 'Truyền Nghề: tiền cọc 5.000.000đ → chọn đặt cọc cần trả 5.000.000đ, tư vấn trước vẫn 0đ');
    r = await req('/api/settings', { tok: T });
    t.ok(r.j.course.careerSeats === 999, 'Truyền Nghề: số chỗ mỗi khóa tối đa 999', r.j.course.careerSeats);
    await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerDeposit: 2000000, careerSeats: 0 } } });
    r = await req('/api/consults', { method: 'POST', body: { name: 'Khách Setup', phone: '0901234567', city: 'Đà Nẵng', lang: 'vi' } });
    t.ok(r.s === 201 && /^#DC-SVC-/.test(r.j.code), 'gửi yêu cầu tư vấn setup', r.j);
    r = await req('/api/subscribe', { method: 'POST', body: { email: 'x', lang: 'en' } });
    t.ok(r.s === 400 && /valid email/.test(r.j.error), 'nhận tin: email sai → lỗi tiếng Anh');
    r = await req('/api/subscribe', { method: 'POST', body: { email: 'thu@example.com' } });
    t.ok(r.s === 201, 'nhận tin: email đúng');
    const s = env.order.slip;
    r = await req(`/api/slip/${s.code}?k=${s.k}`);
    t.ok(r.s === 200 && r.j.type === 'order' && r.j.status, 'phiếu xác nhận: đọc được bằng đúng khóa', r.j);
    r = await req(`/api/slip/${s.code}?k=sai`);
    t.ok(r.s === 404, 'phiếu xác nhận: sai khóa → 404');
    r = await req(`/api/slip/${s.code}/qr/sai`);
    t.ok(r.s === 404, 'ảnh mã QR của phiếu (khóa trong đường dẫn): sai khóa → 404');
    // CDN của Hostinger coi đường dẫn đuôi .png là file tĩnh và bỏ ?k=… → mã QR phải dùng /qr/<khóa>, không dùng /qr.png?k=
    const qrPng = ['assets/js/slip.js', 'assets/js/shop-site.js', 'assets/js/site.js', 'phieu.html'].filter(f => /qr\.png\?/.test(fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8')));
    t.ok(qrPng.length === 0, 'trang không gọi ảnh mã QR bằng đường dẫn .png?k= (CDN bỏ khóa → mất mã QR)', qrPng);
    await req(`/api/slip/${s.code}?k=${s.k}&view=1`);
    await req(`/api/slip/${s.code}/download`, { method: 'POST', body: { k: s.k } });
    const o = (await req('/api/orders', { tok: T })).j.find(x => x.id === env.order.id);
    t.ok(o.confirm.slip.views === 1 && o.confirm.slip.downloads === 1, 'đếm lượt khách xem / tải phiếu', o.confirm.slip);
  });

  t.section('Thiết lập & dữ liệu hỏng');
  await t.run('thiết lập', async () => {
    let r = await req('/api/settings', { method: 'PUT', tok: T, body: { course: { foundStart: '2030-05-06' }, shop: { lowStock: 25, eta: { stdMin: 3, stdMax: 1 } } } });
    t.ok(r.s === 200 && r.j.course.foundStart === '2030-05-06' && r.j.shop.lowStock === 25 && r.j.shop.eta.stdMax === 3, 'lưu ngày khai giảng, ngưỡng sắp hết, thời gian giao', r.j && r.j.shop);
    r = await req('/khoa-hoc');
    t.ok(r.t.includes('06.05.2030'), 'ngày khai giảng mới hiện trên trang Khóa học');
    r = await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerPriceFighter: 40000000, careerStart: '2027-13-40' } } });
    t.ok(r.s === 200 && r.j.course.careerPriceFighter === 40000000 && r.j.course.careerStart === '2027-02-20', 'Truyền Nghề: lưu học phí, bỏ qua ngày khai giảng sai', r.j && r.j.course);
    r = await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerPriceFighter: 65000000, careerStart: '2027-02-20' } } });
    t.ok(r.s === 200 && r.j.course.careerPriceFighter === 65000000, 'Truyền Nghề: trả lại học phí mặc định');
    r = await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerCohort: '  K02 <b> ' } } });
    t.ok(r.s === 200 && r.j.course.careerCohort === 'K02 b', 'Truyền Nghề: lưu tên khóa, bỏ ký tự lạ', r.j && r.j.course && r.j.course.careerCohort);
    r = await req('/api/settings', { method: 'PUT', tok: T, body: { course: { careerCohort: '' } } });
    t.ok(r.s === 200 && r.j.course.careerCohort === 'K01', 'Truyền Nghề: tên khóa để trống → K01');
    r = await req('/truyen-nghe');
    t.ok(r.s === 200 && /Truyền Nghề/.test(r.t) && /HVP Academy/.test(r.t) && /The Corner/.test(r.t), 'trang /truyen-nghe mở được');
    r = await req('/dao-tao');
    t.ok(r.s === 301 && r.h.get('location') === '/truyen-nghe', '/dao-tao chuyển về /truyen-nghe', r.s);
    r = await req('/sitemap.xml');
    t.ok(r.t.includes('/truyen-nghe</loc>'), 'sitemap có /truyen-nghe');
    fs.writeFileSync(path.join(env.data, 'consults.json'), '[{"hong":');
    r = await req('/api/consults', { tok: T });
    const moved = fs.readdirSync(env.data).filter(f => f.startsWith('consults.json.hong-'));
    t.ok(r.s === 200 && Array.isArray(r.j) && moved.length === 1, 'file dữ liệu hỏng → cất bản hỏng sang bên, không ghi đè mất');
  });

  t.section('Bố cục trang: khối mới thêm vào HTML');
  await t.run('bố cục', async () => {
    const { layout } = require('../lib/cms-html');
    const html = ['a', 'b', 'new', 'c'].map(id => '<section data-cms-block="' + id + '">' + id + '</section>').join('');
    const ids = s => [...s.matchAll(/data-cms-block="([^"]+)"/g)].map(m => m[1]).join(',');
    t.ok(ids(layout(html, { order: ['c', 'a', 'b'] }, new Set())) === 'new,c,a,b', 'khối mới đứng ngay trước khối liền sau nó (c)', ids(layout(html, { order: ['c', 'a', 'b'] }, new Set())));
    t.ok(ids(layout(html, { order: ['b', 'a', 'c'] }, new Set())) === 'b,a,new,c', 'khối mới giữ chỗ trên “c” khi đã đổi thứ tự khối khác');
  });

  t.section('Dữ liệu lạ không làm hỏng trang');
  await t.run('dữ liệu lạ', async () => {
    const p = (await req('/api/admin/products', { tok: T })).j[0];
    let r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...p, seoTitle: '', slug: 'gang-ky-tu-la', name: 'Găng <img src=x onerror=alert(1)> "Pro" $\' $&', img: 'javascript:alert(1)' } });
    t.ok(r.s === 200 && !/[<>"]/.test(r.j.name) && r.j.img === p.img, 'tên sản phẩm bỏ < > "; ảnh không hợp lệ → giữ ảnh cũ', r.j && [r.j.name, r.j.img]);
    r = await req('/shop/gang-ky-tu-la');
    t.ok(r.s === 200 && /<title[^>]*>[^<]*\$' \$&amp;/.test(r.t) && (r.t.match(/<\/html>/gi) || []).length === 1 && !/<img src=x/.test(r.t), "tên có $' $& vẫn hiện đúng, trang sản phẩm không bị nhân đôi", { s: r.s, title: (r.t.match(/<title[^>]*>[^<]*/) || [])[0], html: (r.t.match(/<\/html>/gi) || []).length, img: /<img src=x/.test(r.t) });
    await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { ...p, slug: p.slug || '' } });
    r = await req('/api/orders', { method: 'POST', body: { customer: { name: 'Khách Thử', phone: '0901234567', address: '12 Đường Số 1', city: 'HCM' }, items: [null, 5], pay: 'bank', ship: 'std' } });
    t.ok(r.s === 400, 'giỏ hàng có món rỗng → 400, không treo', r.s);
    r = await req('/api/registrations', { method: 'POST', body: { name: 'Học Viên Lạ', phone: '0901234567', program: 'toString', lang: 'vi' } });
    t.ok(r.s === 400 && /Chương trình/.test(r.j.error), 'đăng ký chương trình không có → 400', r.j);
    const s = env.order.slip;
    r = await req(`/api/slip/${s.code}?k=` + encodeURIComponent('é'.repeat(24)));
    t.ok(r.s === 404, 'phiếu xác nhận: khóa có chữ có dấu → 404, không lỗi máy chủ', r.s);
    const { cleanSvg } = require('../lib/cms-html');
    const svgOut = x => { const o = cleanSvg(x); return o ? o.svg || Buffer.from(o.url.split(',')[1], 'base64').toString() : ''; };
    const bad = [
      '<svg><img src=x onerror=alert(1)></svg>',
      '<svg><rect/onload=alert(1)></svg>',
      '<svg><a href="javascript:alert(1)"><rect/></a></svg>',
      '<svg><![CDATA[</svg><img src=x onerror=alert(1)>]]></svg>',
      '<svg><!--<img src=x onerror=alert(1)>--><path d="M0 0"/></svg>',
      '<svg><style>rect{}</style><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>',
    ].filter(x => /<img|\son\w+\s*=|\/on\w+\s*=|javascript:/i.test(svgOut(x)));
    t.ok(!bad.length, 'SVG tải lên: bỏ mã chạy được (onerror, onload, javascript:, CDATA, chú thích)', bad.map(svgOut));
    t.ok(/<path d="M0 0h10v10z" fill="#fff"\/>/.test(svgOut('<svg viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#fff"/></svg>')), 'SVG bình thường giữ nguyên hình');
  });

  t.section('Clip đánh giá dọc (TikTok / MP4)');
  await t.run('clip đánh giá', async () => {
    let r = await req('/api/clips?home=1');
    t.ok(r.s === 200 && r.j.length === 8 && r.j.every(c => c.demo && /\.mp4$/.test(c.src) && c.poster), 'chưa lưu: 8 clip mẫu ở trang chủ', r.j && r.j.length);
    r = await req('/api/admin/clips', { method: 'PUT', body: { items: [] } });
    t.ok(r.s === 401, 'sửa clip cần đăng nhập', r.s);
    const items = [
      { src: 'https://www.tiktok.com/@khach.that/video/7312345678901234567?is_from_webapp=1&lang=vi', name: 'Khách <b>Thật</b>', caption: { vi: 'Găng êm', en: '' }, home: true, products: [] },
      { src: '/assets/media/clip-mau-1.mp4', name: 'Clip SP', home: false, products: ['p1'] },
      { src: '/assets/media/clip-mau-2.mp4', name: 'Clip chung shop', home: false, shop: true },
      { src: 'https://evil.example.com/x.mp4', name: 'Lạ' },
      { src: 'javascript:alert(1)', name: 'Lạ 2' },
      { src: '/assets/media/clip-mau-3.mp4', name: 'Đang ẩn', visible: false },
    ];
    r = await req('/api/admin/clips', { method: 'PUT', tok: T, body: { items } });
    const tt = r.j && r.j.items[0];
    t.ok(r.s === 200 && r.j.items.length === 4 && tt.tt === '7312345678901234567' && tt.handle === 'khach.that' && !/[?<>]/.test(tt.src + tt.name), 'lưu: link TikTok bỏ tham số, lấy mã video + tài khoản; bỏ link lạ; tên bỏ < >', r.j);
    r = await req('/api/clips?home=1');
    t.ok(r.s === 200 && r.j.length === 1 && r.j[0].tt && r.j[0].url && !r.j[0].src, 'trang chủ: chỉ clip bật trang chủ, đang hiện', r.j);
    r = await req('/api/clips?product=p1');
    t.ok(r.s === 200 && r.j.map(c => c.name).join('|') === 'Clip SP|Clip chung shop', 'trang sản phẩm: clip gắn sản phẩm lên trước, rồi clip chung của shop', r.j && r.j.map(c => c.name));
    r = await req('/api/admin/clips/preview', { method: 'POST', tok: T, body: { src: 'https://www.youtube.com/watch?v=abc' } });
    t.ok(r.s === 400, 'thêm link không phải TikTok → báo lỗi', r.s);
    await req('/api/admin/clips/reset', { method: 'POST', tok: T, body: {} });
    r = await req('/api/clips?home=1');
    t.ok(r.j.length === 8, 'khôi phục → lại 8 clip mẫu', r.j.length);
  });

  t.section('Combo mua kèm (bundle)');
  await t.run('combo mua kèm', async () => {
    const ps = (await req('/api/products')).j.filter(p => p.price > 0 && !p.stockBy && (p.stock == null || p.stock > 5));
    const [m, a1, a2, a3] = ps;
    const order = (ids, promo) => ({ customer: { name: 'Khách Combo', phone: '0901234567', address: '12 Đường Số 1', city: 'Hà Nội' }, items: ids.map(id => ({ id, qty: 1 })), pay: 'bank', ship: 'std', ...(promo ? { promo } : {}) });
    let r = await req('/api/admin/bundles', { method: 'PUT', body: { items: [] } });
    t.ok(r.s === 401, 'sửa combo cần đăng nhập', r.s);
    r = await req('/api/admin/bundles', { method: 'PUT', tok: T, body: { items: [
      { name: { vi: 'Combo <b>thử</b>' }, main: [m.id], items: [a1.id, a2.id, a3.id], type: 'pct', scope: 'all', tiers: [{ min: 2, value: 10 }, { min: 1, value: 5 }, { min: 3, value: 200 }] },
      { name: { vi: 'Combo hết hạn' }, main: [a1.id], items: [a2.id], tiers: [{ min: 1, value: 50 }], end: '2026-10-01' },
    ] } });
    const b0 = r.j && r.j.items[0];
    t.ok(r.s === 200 && b0.tiers.map(x => x.min + ':' + x.value).join(',') === '1:5,2:10,3:90' && !/[<>]/.test(b0.name.vi), 'lưu combo: bậc giảm xếp theo số món, % tối đa 90, tên bỏ < >', b0);
    r = await req('/api/bundles');
    t.ok(r.s === 200 && r.j.length === 1, 'trang web chỉ thấy combo đang chạy (bỏ combo hết hạn)', r.j && r.j.length);
    const R = x => Math.round(x / 1000) * 1000;
    r = await req('/api/orders', { method: 'POST', body: order([m.id, a1.id, a2.id]) });
    let want = R((m.price + a1.price + a2.price) * 0.10);
    t.ok(r.s === 201 && r.j.bundleDiscount === want && r.j.discount === want && r.j.total === r.j.subtotal - want + r.j.shipping, 'món chính + 2 món mua kèm → giảm 10% cả combo (máy chủ tự tính)', [r.j.bundleDiscount, want]);
    r = await req('/api/orders', { method: 'POST', body: order([a1.id, a2.id]) });
    t.ok(r.s === 201 && !r.j.bundleDiscount, 'thiếu món chính → không giảm', r.j.bundleDiscount);
    await req('/api/admin/bundles', { method: 'PUT', tok: T, body: { items: [{ name: { vi: 'Combo tiền' }, main: [m.id], items: [a1.id], type: 'amount', scope: 'items', tiers: [{ min: 1, value: 50000 }] }] } });
    r = await req('/api/orders', { method: 'POST', body: order([m.id, a1.id]) });
    t.ok(r.s === 201 && r.j.bundleDiscount === Math.min(50000, a1.price), 'giảm số tiền cố định mỗi combo', r.j.bundleDiscount);
    await req('/api/admin/bundles', { method: 'PUT', tok: T, body: { items: [] } });
  });

  t.section('Kho hàng & kế toán nội bộ');
  await t.run('kho + kế toán', async () => {
    const all = (await req('/api/admin/stock', { tok: T })).j;
    t.ok(all && all.admin === true && all.products.length > 0 && 'cost' in all.products[0], 'admin xem tồn kho kèm giá vốn', all && all.products && all.products[0]);
    const p = all.products.find(x => !x.stockBy && x.price > 0), v = all.products.find(x => x.stockBy && Object.keys(x.stockBy).length);
    let r = await req('/api/admin/stock', {});
    t.ok(r.s === 401, 'kho cần đăng nhập', r.s);
    // tồn đầu: đặt về 10 cái giá vốn 100.000 qua phiếu kiểm kê + sửa giá vốn
    await req('/api/admin/stock/cost', { method: 'PUT', tok: T, body: { id: p.id, cost: 100000 } });
    r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'count', lines: [{ id: p.id, actual: p.stock === 10 ? 11 : 10 }] } });
    if (p.stock === 10) await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'count', lines: [{ id: p.id, actual: 10 }] } });
    t.ok(r.s === 201 && r.j.code.startsWith('KK-'), 'phiếu kiểm kê: đặt tồn theo số đếm thực tế', r.j);
    r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'in', reason: 'purchase', vendor: 'Xưởng A', invoice: true, invoiceNo: 'HD001', lines: [{ id: p.id, qty: 10, cost: 160000 }] } });
    t.ok(r.s === 201 && r.j.value === 1600000 && r.j.lines[0].after === 20 && r.j.entryId, 'nhập mua 10 cái → tồn 20, tự ghi chi nhập hàng 1.600.000', r.j);
    const pin = r.j;
    let st = (await req('/api/admin/stock', { tok: T })).j.products.find(x => x.id === p.id);
    t.ok(st.cost === 130000 && st.stock === 20, 'giá vốn bình quân gia quyền (10×100k + 10×160k)/20 = 130k', st);
    r = await req('/api/products');
    t.ok(r.j.every(x => !('cost' in x)), 'trang web không lộ giá vốn');
    r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'out', reason: 'sample', vendor: 'Đại lý Q1', lines: [{ id: p.id, qty: 2 }] } });
    t.ok(r.s === 201 && r.j.value === 260000 && r.j.lines[0].after === 18, 'xuất 2 hàng mẫu cho đại lý → trừ kho, chi phí theo giá vốn 260k', r.j);
    r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'out', reason: 'gift', lines: [{ id: p.id, qty: 999 }] } });
    t.ok(r.s === 409, 'xuất quá tồn → chặn', r.s);
    if (v) {
      r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'in', reason: 'purchase', lines: [{ id: v.id, qty: 1, cost: 1000 }] } });
      t.ok(r.s === 400, 'sản phẩm chia size / màu: phải chọn biến thể', r.s);
    }
    // bán offline với giá tự nhập
    r = await req('/api/admin/books/sale', { method: 'POST', tok: T, body: { channel: 'event', customer: { name: 'Anh Tuấn' }, pay: 'cash', items: [{ id: p.id, qty: 3, price: 200000 }], discount: 50000 } });
    t.ok(r.s === 201 && r.j.total === 550000 && r.j.cogs === 390000, 'bán offline 3 cái giá 200k, giảm 50k → thu 550k, giá vốn 390k', r.j);
    st = (await req('/api/admin/stock', { tok: T })).j.products.find(x => x.id === p.id);
    t.ok(st.stock === 15, 'bán offline trừ kho', st.stock);
    // chi phí có / không hóa đơn
    r = await req('/api/admin/books/entries', { method: 'POST', tok: T, body: { cat: 'rent', amount: 5000000, invoice: true, invoiceNo: 'HD-MB-11', method: 'bank' } });
    t.ok(r.s === 201 && r.j.invoice === true, 'ghi chi phí có hóa đơn', r.j);
    const rent = r.j;
    r = await req('/api/admin/books/entries', { method: 'POST', tok: T, body: { cat: 'ads', amount: 1200000 } });
    t.ok(r.s === 201 && r.j.invoice === false, 'ghi chi phí không hóa đơn', r.j);
    r = await req('/api/admin/books/entries', { method: 'POST', tok: T, body: { cat: 'sample', amount: 1 } });
    t.ok(r.s === 400, 'hàng mẫu nhập tay vào sổ → bắt đi qua phiếu kho', r.s);
    r = await req('/api/admin/books/entries', { method: 'POST', tok: T, body: { cat: 'rent', amount: 0 } });
    t.ok(r.s === 400, 'số tiền 0 → báo lỗi', r.s);
    r = await req('/api/admin/books/entries/' + pin.entryId, { method: 'DELETE', tok: T });
    t.ok(r.s === 400, 'dòng tự ghi từ phiếu kho không xóa tay được', r.s);
    // báo cáo hôm nay
    const d = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    r = await req('/api/admin/books/report?from=' + d + '&to=' + d, { tok: T });
    const R = r.j && r.j.totals;
    t.ok(r.s === 200 && R.revOffline >= 550000 && R.cogs >= 390000 && R.purchase >= 1600000 && R.opexInv >= 5000000 && R.opexNoInv >= 1200000 + 260000 && R.nonCash >= 260000,
      'báo cáo: doanh thu offline, giá vốn, tiền nhập hàng, chi có / không hóa đơn, chi phí hàng mẫu (không phải tiền ra)', R);
    t.ok(R.net === R.revenue - R.cogs - R.opex && R.cashOut >= 1600000 + 6200000, 'lãi ròng = doanh thu − giá vốn − chi phí; tiền ra gồm nhập hàng', R);
    t.ok(r.j.journal.some(j => j.type === 'sale_off') && r.j.journal.some(j => j.type === 'stockcost') && r.j.series.length === 1, 'sổ nhật ký gộp bán hàng + chi phí; biểu đồ theo ngày', r.j.series);
    r = await req('/api/admin/books/report?from=2026-01-01&to=2026-12-31', { tok: T });
    t.ok(r.s === 200 && r.j.unit === 'month' && r.j.series.length === 12, 'báo cáo năm chia 12 tháng', r.j && r.j.series.length);
    // lịch sử + hủy phiếu
    r = await req('/api/admin/stock/history?id=' + p.id, { tok: T });
    t.ok(r.s === 200 && r.j.rows.some(x => x.kind === 'sale' && x.reason === 'offline') && r.j.rows.some(x => x.kind === 'in'), 'lịch sử kho: phiếu nhập + hàng bán offline', r.j.rows.length);
    r = await req('/api/admin/stock/moves/' + pin.id + '/void', { method: 'POST', tok: T, body: {} });
    st = (await req('/api/admin/stock', { tok: T })).j.products.find(x => x.id === p.id);
    const led = (await req('/api/admin/books/entries?from=' + d + '&to=' + d, { tok: T })).j;
    t.ok(r.s === 200 && r.j.voided && st.stock === 5 && st.cost === 130000 && !led.some(e => e.id === pin.entryId), 'hủy phiếu nhập (đã bán bớt) → trả tồn, giữ giá vốn đang dùng, bỏ dòng chi tự ghi', [st.stock, st.cost]);
    r = await req('/api/admin/stock/moves', { method: 'POST', tok: T, body: { type: 'in', reason: 'purchase', lines: [{ id: p.id, qty: 5, cost: 200000 }] } });
    await req('/api/admin/stock/moves/' + r.j.id + '/void', { method: 'POST', tok: T, body: {} });
    st = (await req('/api/admin/stock', { tok: T })).j.products.find(x => x.id === p.id);
    t.ok(st.stock === 5 && st.cost === 130000, 'hủy phiếu nhập vừa tạo → giá vốn về đúng số cũ', st);
    await req('/api/admin/books/entries/' + rent.id, { method: 'DELETE', tok: T });
  });

  t.section('Thông số kỹ thuật riêng từng sản phẩm');
  await t.run('spec sản phẩm', async () => {
    const list = (await req('/api/admin/products', { tok: T })).j, p = list[0];
    let r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { spec: { material: { vi: 'Cao su <b>mật độ</b> cao' }, origin: { vi: 'Thái Lan' }, weight: '~30g', warranty: { vi: '6 tháng' }, rows: [{ k: { vi: 'SKU' }, v: { vi: 'DD-0621-669' } }, { k: { vi: '' }, v: { vi: 'bỏ' } }] } } });
    t.ok(r.s === 200 && r.j.spec && r.j.spec.material.vi === 'Cao su bmật độ/b cao' && r.j.spec.rows.length === 1 && r.j.spec.weight === '~30g', 'lưu thông số riêng, lọc thẻ html, bỏ dòng trống', r.j && r.j.spec);
    r = await req('/api/products');
    t.ok(r.j.find(x => x.id === p.id).spec.origin.vi === 'Thái Lan', 'trang web nhận thông số riêng');
    r = await req('/api/products/' + p.id, { method: 'PUT', tok: T, body: { spec: { material: { vi: '' }, origin: { vi: '' }, weight: '', warranty: { vi: '' }, rows: [] } } });
    t.ok(r.s === 200 && !r.j.spec, 'xóa hết ô → quay về thông số danh mục', r.j && r.j.spec);
  });

  t.section('Kiến thức Boxing (bài viết)');
  await t.run('blog', async () => {
    let r = await req('/kien-thuc');
    t.ok(r.s === 200 && /Kiến thức Boxing/.test(r.t), '/kien-thuc mở được khi chưa có bài');
    r = await req('/');
    t.ok(!/data-cms-sec="home\.blog"/.test(r.t), 'Trang chủ: chưa có bài → ẩn mục Kiến thức');
    const body = { slug: 'bai-test-kien-thuc', title: { vi: 'Bài test kiến thức' }, desc: { vi: 'Mô tả bài test' }, kind: 'article', topic: 'Người mới', date: '2026-11-30', cover: '/assets/img/kien-thuc/cover-tu-the.jpg', published: true,
      body: { vi: '<h2>Trả lời nhanh</h2><p>Nội dung.</p><figure><img src="/assets/img/kien-thuc/so-do-tu-the.webp" alt="x"><figcaption>chú thích</figcaption></figure><h2>3 bước làm thử</h2><ol><li>Bước một: chuẩn bị.</li><li>Bước hai: làm.</li><li>Bước ba: kiểm tra.</li></ol><h2>Câu hỏi thường gặp</h2><h3>Hỏi một?</h3><p>Đáp một.</p><h3>Hỏi hai?</h3><p>Đáp hai.</p>' } };
    r = await req('/api/pages', { method: 'POST', tok: T, body });
    t.ok(r.s === 201 && r.j.kind === 'article' && r.j.topic === 'Người mới' && r.j.date === '2026-11-30' && r.j.body.vi.includes('<figure>'), 'tạo bài Kiến thức (chủ đề, ngày, hình)', r.j);
    const id = r.j.id;
    r = await req('/kien-thuc');
    t.ok(r.t.includes('href="/kien-thuc/bai-test-kien-thuc"') && /"@type":"CollectionPage"/.test(r.t), 'danh sách có bài + dữ liệu CollectionPage');
    r = await req('/kien-thuc/bai-test-kien-thuc');
    const L = [...r.t.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const F = L.find(x => x['@type'] === 'FAQPage');
    t.ok(r.s === 200 && L.some(x => x['@type'] === 'BlogPosting' && x.datePublished === '2026-11-30') && F && F.mainEntity.length === 2 && F.mainEntity[0].name === 'Hỏi một?', 'bài: BlogPosting + FAQPage từ mục Câu hỏi thường gặp', L.map(x => x['@type']));
    const HT = L.find(x => x['@type'] === 'HowTo'), BP = L.find(x => x['@type'] === 'BlogPosting');
    t.ok(HT && HT.step.length === 3 && HT.step[0].position === 1 && BP.wordCount > 5 && BP.isPartOf['@type'] === 'Blog', 'bài: HowTo từ mục "… bước" + số chữ + thuộc chuyên mục', HT);
    t.ok(/property="og:image" content="[^"]*cover-tu-the\.jpg"/.test(r.t) && r.t.includes('kt-cta'), 'bài: ảnh chia sẻ + khung kêu gọi học thử');
    r = await req('/trang/bai-test-kien-thuc');
    t.ok(r.s === 301 && r.h.get('location') === '/kien-thuc/bai-test-kien-thuc', '/trang/<bài> → chuyển 301 sang /kien-thuc', r.s);
    r = await req('/');
    t.ok(/data-cms-sec="home\.blog"/.test(r.t) && r.t.includes('href="/kien-thuc/bai-test-kien-thuc"'), 'Trang chủ: mục Kiến thức hiện bài mới');
    r = await req('/sitemap.xml');
    t.ok(r.t.includes('/kien-thuc</loc>') && r.t.includes('/kien-thuc/bai-test-kien-thuc</loc>') && !r.t.includes('/trang/bai-test-kien-thuc</loc>'), 'sitemap: /kien-thuc + bài');
    r = await req('/llms.txt');
    t.ok(r.t.includes('## Kiến thức Boxing') && r.t.includes('/kien-thuc/bai-test-kien-thuc'), 'llms.txt có bài viết');
    r = await req('/kien-thuc/chinh-sach-doi-tra');
    t.ok(r.s === 404, 'trang thường không mở qua /kien-thuc');
    await req('/api/pages/' + id, { method: 'DELETE', tok: T });
  });
};
