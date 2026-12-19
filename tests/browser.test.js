/*
 * Kiểm tra trên trình duyệt thật (Chrome / Edge chạy ẩn):
 *   - mọi trang × tiếng Việt / tiếng Anh × 3 cỡ màn hình: không lỗi JavaScript, không tràn ngang, không còn {biến} chưa điền
 *   - đặt hàng (có mã giảm giá), phiếu xác nhận, đăng ký khóa học, yêu cầu tư vấn, trang quản trị
 * Cần chạy sau api.test.js (dùng phiên quản trị + đơn hàng đã tạo ở đó).
 */
const { sleep } = require('./lib/sandbox');
const fakeIsp = require('./lib/fake-isp');

const TOKEN_RE = /\{(found|gt|hssv|mem|ship|promo|hours|sched)\.[^}]*\}/;
const WIDTHS = [375, 820, 1366];

module.exports = async function browserTests(env, t, browser) {
  const B = env.base;
  const api = (url, o = {}) => fetch(B + url, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.adminToken }, body: o.body ? JSON.stringify(o.body) : undefined }).then(r => r.json());
  const page = await browser.newPage();
  const errs = label => { const e = page.takeErrors(); t.ok(!e.length, label + ' — không lỗi JavaScript', e); };

  // chuẩn bị: bật 1 trang chính sách để kiểm tra trang phụ
  const pages = await api('/api/pages');
  const terms = pages.find(p => p.slug === 'dieu-khoan-su-dung');
  if (terms) await api('/api/pages/' + terms.id, { method: 'PUT', body: { ...terms, published: true } });
  const prods = await api('/api/products');
  const p = prods[1] || prods[0];
  const slug = (await (await fetch(B + '/sitemap.xml')).text()).match(new RegExp('/shop/([a-z0-9-]+)</loc>'))[1];
  const s = env.order.slip;

  t.section('Mọi trang · VI / EN · 375 / 820 / 1366 px');
  const URLS = [['/', 'Trang chủ'], ['/shop', 'Shop'], ['/shop/' + slug, 'Trang sản phẩm'], ['/khoa-hoc', 'Khóa học'], ['/dich-vu-setup', 'Dịch vụ setup'],
    ['/trang/dieu-khoan-su-dung', 'Trang phụ'], [`/phieu/${s.code}?k=${s.k}&staff=1`, 'Phiếu xác nhận'], ['/khong-co-trang-nay', 'Trang 404'],
    ['/xep-hang', 'Ranking võ sĩ'], ['/vo-si', 'Danh sách võ sĩ'], ['/vo-si/nguyen-hoang-long', 'Hồ sơ võ sĩ'], ['/su-kien', 'Lịch sự kiện'], ['/su-kien?tab=res', 'Kết quả sự kiện'], ['/xep-hang?view=div', 'Ranking theo hạng cân'], ['/so-sanh?a=nguyen-hoang-long&b=le-duc-anh', 'So sánh võ sĩ'], ['/truyen-nghe', 'Truyền Nghề'], ['/hop-tac', 'Hợp tác'],
    ['/su-kien/' + (await (await fetch(B + '/api/ranking')).json()).events.find(e => e.status === 'done' && e.bouts.length).slug, 'Chi tiết sự kiện']];
  await page.goto(B + '/');
  const titles = {};
  for (const lang of ['vi', 'en']) {
    for (const [u, name] of URLS) {
      await t.run(name + ' ' + lang, async () => {
        await page.eval(`localStorage.setItem('dc_lang','${lang}');1`);
        await page.viewport(1366);
        await page.goto(B + u, { wait: 900 });
        const info = await page.eval(`({ title: document.title, desc: (document.querySelector('meta[name=description]') || {}).content || '', text: document.body.innerText })`);
        titles[u + lang] = info.title + ' | ' + info.desc;
        t.ok(!TOKEN_RE.test(info.text), `${name} (${lang}) — không còn {biến} chưa điền`, (info.text.match(TOKEN_RE) || [])[0]);
        const over = [];
        for (const w of WIDTHS) {
          await page.viewport(w);
          await sleep(250);
          const sw = await page.eval('document.documentElement.scrollWidth - innerWidth');
          if (sw > 1) over.push(w + 'px: tràn ' + sw + 'px');
        }
        t.ok(!over.length, `${name} (${lang}) — không tràn ngang ở 375 / 820 / 1366`, over);
        errs(`${name} (${lang})`);
      });
    }
  }
  for (const u of ['/', '/shop', '/khoa-hoc', '/dich-vu-setup']) t.ok(titles[u + 'vi'] && titles[u + 'en'] && titles[u + 'vi'] !== titles[u + 'en'], u + ' — tiêu đề / mô tả trang đổi sang tiếng Anh', [titles[u + 'vi'], titles[u + 'en']]);
  await page.viewport(1366);

  t.section('Đặt hàng trên trang (mã giảm giá, phiếu xác nhận)');
  await t.run('đặt hàng', async () => {
    await page.eval(`localStorage.setItem('dc_lang','vi'); localStorage.setItem('dc_cart', JSON.stringify({${JSON.stringify(p.id + '::' + p.sizes[0] + '::' + p.colors[0][0])}: 1})); 1`);
    await page.goto(B + '/shop/checkout', { wait: 1200 });
    const before = (await api('/api/orders')).length;
    const filled = await page.eval(`(() => {
      const f = document.getElementById('checkoutForm'); if (!f) return 'không thấy form';
      const set = (n, v) => { const el = f.elements[n]; if (!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('name', 'Khách Trình Duyệt'); set('phone', '0912345678'); set('email', 'khach@example.com'); set('address', '45 Lê Lợi');
      // địa chỉ CŨ: TP.HCM → Quận 1 → Phường Bến Nghé (máy chủ đổi sang Phường Sài Gòn)
      DCADDR.set({ type: 'old', pold: '79', dold: '760', wold: '26740' });
      const bank = f.querySelector('input[name=pay][value=bank]'); if (bank) bank.click();
      return 'ok';
    })()`);
    t.ok(filled === 'ok', 'điền form thanh toán', filled);
    const conv = await page.until(`(document.querySelector('.dc-addr-out') || {}).textContent.includes('Sài Gòn') && document.querySelector('#checkoutForm [name=city]').value`, 8000);
    t.ok(conv === 'TP. Hồ Chí Minh', 'địa chỉ cũ (Phường Bến Nghé, Quận 1) → hiện địa chỉ mới Phường Sài Gòn, TP. Hồ Chí Minh', conv);
    await page.eval(`(() => { document.getElementById('promoInput').value = 'DAPPER10'; document.getElementById('promoApply').click(); return 1; })()`);
    const promo = await page.until(`(document.getElementById('promoMsg').textContent.includes('DAPPER10')) && document.getElementById('promoMsg').textContent`);
    t.ok(promo, 'áp dụng mã DAPPER10 (server kiểm tra)', promo);
    // chưa tick ô đồng ý Chính sách bảo mật → không gửi được, báo lỗi ngay ô đó
    const before0 = (await api('/api/orders')).length;
    await page.eval(`document.getElementById('placeOrder').click(); 1`);
    const blocked = await page.until(`document.querySelector('.dc-consent.is-err') && (document.getElementById('dcOrderErr') || {}).textContent`, 5000);
    t.ok(blocked && /đồng ý/i.test(blocked) && (await api('/api/orders')).length === before0, 'chưa tick ô đồng ý chính sách bảo mật → không đặt được, báo lỗi', blocked);
    await page.eval(`(() => { document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); return 1; })()`);
    await page.eval(`document.getElementById('placeOrder').click(); 1`);
    const box = await page.until(`document.querySelector('.dc-slipbox') ? document.querySelector('.dc-slip-view').getAttribute('href') : ''`, 10000);
    t.ok(box, 'đặt hàng xong → hiện ô tải / xem phiếu xác nhận', await page.eval(`document.body.innerText.slice(0, 400)`));
    const orders = await api('/api/orders');
    const o = orders[0];
    t.ok(orders.length === before + 1 && o.customer.name === 'Khách Trình Duyệt' && o.promo === 'DAPPER10' && o.discount > 0 && o.pay === 'bank', 'đơn lưu đúng trên server (khách, mã giảm giá, chuyển khoản)', o);
    errs('Đặt hàng');
    if (box) {
      await page.goto(B + box, { wait: 1200 });
      const txt = await page.eval('document.body.innerText');
      t.ok(txt.includes(o.code.replace('#', '')) || txt.includes(o.code), 'mở phiếu xác nhận của đơn vừa đặt', txt.slice(0, 300));
      const after = (await api('/api/orders')).find(x => x.id === o.id);
      t.ok(after.confirm.slip.views >= 1, 'khách mở phiếu → admin thấy "đã xem"', after.confirm.slip);
      errs('Phiếu xác nhận');
    }
  });

  t.section('Mã CTV ở trang thanh toán');
  await t.run('mã CTV từng món', async () => {
    const prods = (await api('/api/admin/products')).filter(x => x.visible !== false && !x.custom && !x.stockBy && x.stock > 3);
    const [a, b] = prods;
    const was = await api('/api/admin/ctv');
    await api('/api/admin/ctv', { method: 'PUT', body: { on: true, maxPerCat: 2, days: 30, holdDays: 7, rules: [{ id: a.id, off: 50000, comm: 40000 }],
      codes: [{ code: 'BRCTV01', name: 'CTV Trình Duyệt', phone: '0911555666', deals: [] }] } });
    const key = x => x.id + '::' + x.sizes[0] + '::' + x.colors[0][0];
    await page.eval(`localStorage.setItem('dc_cart', JSON.stringify({${JSON.stringify(key(a))}: 2, ${JSON.stringify(key(b))}: 1})); 1`);
    await page.goto(B + '/shop/checkout', { wait: 1200 });
    await page.eval(`(() => { document.getElementById('promoInput').value = 'BRCTV01'; document.getElementById('promoApply').click(); return 1; })()`);
    const res = await page.until(`document.querySelectorAll('#sumItems .si-ctv').length && { n: document.querySelectorAll('#sumItems .si-ctv').length, txt: document.querySelector('#sumItems .si-ctv').textContent, disc: document.getElementById('sumDisc').textContent }`, 6000);
    t.ok(res && res.n === 1 && /50\.000/.test(res.txt) && /× 2/.test(res.txt) && res.disc.replace(/\D/g, '') === '100000',
      'trang thanh toán: món có giá CTV hiện "Mã CTV −50.000₫ × 2" dưới tên món, món không có giá CTV thì không; tổng giảm 100.000₫', res);
    errs('Mã CTV ở trang thanh toán');
    await page.eval(`localStorage.removeItem('dc_cart'); 1`);
    await api('/api/admin/ctv', { method: 'PUT', body: was });
  });

  t.section('Mục trên menu (bật / tắt ở Thiết lập → Thương hiệu & menu)');
  await t.run('menu', async () => {
    const st = await api('/api/settings');
    const n = st.brand.nav || {};
    t.ok(n.home === true && n.shop === true && n.course === true && n.services === false && n.ranking === true && n.career === true && n.founders === true && n.blog === true && Object.keys(n).length === 8, 'mặc định: ẩn "Dịch vụ Setup", các mục còn lại hiện', st.brand.nav);
    const look = async u => {
      await page.goto(B + u, { wait: 1000 });
      return page.eval(`(() => {
        const vis = el => getComputedStyle(el.closest('li') || el).display !== 'none';
        const top = [...document.querySelectorAll('.nav .nav-links a, .pg-links a')].filter(vis).map(a => a.getAttribute('href'));
        const b = document.querySelector('.mn-btn, .hamburger-btn'); if (b) b.click();
        const mob = [...document.querySelectorAll('#mnPanel .mn-link, #pgMenu a')].filter(a => getComputedStyle(a).display !== 'none').map(a => a.textContent.replace(/\\s+/g, ' ').trim());
        const x = document.querySelector('#mnPanel .mn-x'); if (x) x.click();
        return { top, mob };
      })()`);
    };
    const pg = (await api('/api/pages')).find(x => x.published);
    const urls = ['/', '/shop', '/khoa-hoc'].concat(pg ? ['/trang/' + pg.slug] : []);
    for (const u of urls) {
      const m = await look(u);
      t.ok(m.top.length >= 3 && !m.top.some(h => /dich-vu-setup/.test(h)) && !m.mob.some(s => /Dịch vụ Setup/.test(s)), u + ' — menu trên cùng + menu điện thoại không còn "Dịch vụ Setup"', m);
      t.ok(['/su-kien', '/xep-hang', '/vo-si'].every(h => m.top.includes(h)) && m.mob.some(s => /Academy Ranking|Ranking võ sĩ/.test(s)), u + ' — có mục "Academy Ranking" (menu thả xuống: Lịch sự kiện · Ranking võ sĩ · Thông tin võ sĩ)', m);
      t.ok(m.top.includes('/truyen-nghe') && m.mob.some(s => /Truyền Nghề/.test(s)) && m.mob.some(s => /Cửa hàng/.test(s)) && !m.mob.some(s => /\bShop\b/.test(s)), u + ' — có mục "Truyền Nghề", tiếng Việt ghi "Cửa hàng"', m);
    }
    let r = await api('/api/settings', { method: 'PUT', body: { brand: { nav: { services: true, shop: false, bogus: true } } } });
    t.ok(r.brand.nav.services === true && r.brand.nav.shop === false && !('bogus' in r.brand.nav), 'lưu bật / tắt từng mục (bỏ qua mục lạ)', r.brand.nav);
    const m = await look('/khoa-hoc');
    t.ok(m.top.some(h => /dich-vu-setup/.test(h)) && !m.top.some(h => h === '/shop') && m.mob.some(s => /Dịch vụ Setup/.test(s)) && m.mob.length === 5 && !m.mob.some(s => /Cửa hàng/.test(s)), 'bật "Dịch vụ Setup", tắt "Cửa hàng" → menu đổi theo ngay', m);
    await api('/api/settings', { method: 'PUT', body: { brand: { nav: { services: false, shop: true } } } });
    errs('Menu bật / tắt');
  });

  t.section('Dapper Combat Academy Ranking trên trang (kiểu BoxRec)');
  await t.run('xếp hạng', async () => {
    await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
    await page.goto(B + '/xep-hang', { wait: 1000 });
    let st = await page.eval(`({ rows: document.querySelectorAll('#xh .xh-table tbody tr').length, first: (document.querySelector('#xh .xh-table tbody tr .xh-name a') || {}).textContent, tab: (document.querySelector('.xh-tabs a.on') || {}).textContent })`);
    t.ok(st.rows === 13 && st.first === 'Nguyễn Hoàng Long' && st.tab === 'Ranking võ sĩ', 'ranking nam: 13 võ sĩ đang thi đấu, số 1 đứng đầu', st);
    st = await page.eval(`({ side: [...document.querySelectorAll('.xh-list small')].map(e => e.textContent).filter(s => /^Hạng /.test(s)), col: (document.querySelector('#xh .xh-table tbody tr td.dv') || {}).textContent })`);
    t.ok(st.side.includes('Hạng Ruồi (≤ 52 kg)') && st.side.includes('Hạng Gà (52–56 kg)') && st.side.includes('Hạng Nặng (> 81 kg)') && st.col === 'Hạng Nhẹ (60–64 kg)', 'tên hạng cân luôn kèm số kg (ô "Số 1 từng hạng cân", cột Hạng cân)', st);
    await page.eval(`document.querySelector('[data-seg="g"][data-v="f"]').click(); 1`);
    st = await page.eval(`({ rows: document.querySelectorAll('#xh .xh-table tbody tr').length, first: document.querySelector('#xh .xh-table tbody tr .xh-name a').textContent, url: location.search })`);
    t.ok(st.rows === 6 && st.first === 'Trần Ngọc Hân' && st.url === '?g=f', 'bấm "Nữ" → bảng nữ, nhớ lựa chọn trên đường dẫn', st);
    await page.eval(`(() => { const i = document.querySelector('.xh-search input'); i.value = 'rong den'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
    st = await page.eval(`[...document.querySelectorAll('#xhSugg a')].map(a => a.getAttribute('href'))`);
    t.ok(st.length === 1 && st[0] === '/vo-si/nguyen-hoang-long', 'ô tìm: gõ biệt danh không dấu "rong den" → gợi ý đúng võ sĩ', st);
    await page.goto(B + '/xep-hang', { wait: 1000 });
    st = await page.eval(`[...document.querySelectorAll('#xh .xh-table tbody tr')].map(r => r.querySelector('.xh-name a').textContent + '|' + r.children[1].textContent)`);
    t.ok(st.includes('Bùi Tuấn Kiệt|▲1') && st.includes('Phan Văn Hậu|▼2'), 'cột ± : thứ hạng lên / xuống so với trước sự kiện gần nhất', st);
    await page.eval(`document.querySelector('[data-seg="view"][data-v="div"]').click(); 1`);
    st = await page.eval(`({ heads: [...document.querySelectorAll('#xh .xh-day')].map(x => x.firstChild.textContent.trim()), tables: document.querySelectorAll('#xh .xh-table').length, url: location.search })`);
    t.ok(st.heads[0] === 'Hạng Ruồi' && st.heads.length === st.tables && st.heads.length >= 7 && st.url === '?view=div', 'xem "Theo hạng cân": mỗi hạng cân một bảng', st);
    await page.goto(B + '/so-sanh?a=nguyen-hoang-long&b=le-duc-anh', { wait: 1000 });
    st = await page.eval(`({ names: [...document.querySelectorAll('.xh-cmp-card b')].map(b => b.textContent), prob: [...document.querySelectorAll('.xh-cmp-prob .xh-prob span')].map(s => parseInt(s.textContent, 10)), h2h: [...document.querySelectorAll('#xh .xh-res')].map(x => x.textContent), radar: document.querySelectorAll('.xh-radar polygon[fill-opacity]').length, tab: document.querySelector('.xh-tabs a.on').textContent })`);
    t.ok(st.names.join() === 'Nguyễn Hoàng Long,Lê Đức Anh' && st.prob[0] + st.prob[1] === 100 && st.prob[0] > 50 && st.h2h.includes('T') && st.radar === 2 && st.tab === 'So sánh',
      'so sánh 2 võ sĩ: khả năng thắng, đối đầu trực tiếp, radar chồng 2 võ sĩ', st);
    st = await page.eval(`({ big: [...document.querySelectorAll('.xh-pr-big b')].map(b => parseInt(b.textContent, 10)), fx: document.querySelectorAll('.xh-pr-fx li').length })`);
    t.ok(st.big.length === 3 && Math.abs(st.big[0] + st.big[1] + st.big[2] - 100) <= 2 && st.big[0] > st.big[2] && st.fx >= 1, 'so sánh: kèo dự đoán (thắng / hòa / thua ~100%, yếu tố quyết định)', st);
    await page.eval(`document.querySelector('[data-seg="r"][data-v="5"]').click(); 1`);
    st = await page.eval(`({ url: location.search, kv: [...document.querySelectorAll('.xh-pr-kv dt')].map(x => x.textContent).join('|') })`);
    t.ok(/r=5/.test(st.url) && /5 hiệp/.test(st.kv), 'chọn 5 hiệp → tính lại kèo, nhớ trên đường dẫn', st);
    await page.goto(B + '/phieu-vo-si', { wait: 800 });
    st = await page.eval(`({ sheets: document.querySelectorAll('.sheet').length, h2: [...document.querySelectorAll('h2 b')].map(b => b.textContent).join(',') })`);
    t.ok(st.sheets === 2 && st.h2 === 'A1,A2,A3,A4,A5,A6,B1,B2,B3', 'phiếu thông tin võ sĩ in ra giấy: 2 trang, mục A1–A6, B1–B3', st);
    await page.goto(B + '/su-kien', { wait: 1000 });
    st = await page.eval(`document.querySelectorAll('#xh .xh-prob').length`);
    t.ok(st >= 6, 'trận sắp đấu có thanh khả năng thắng (theo điểm)', st);
    st = await page.eval(`({ feat: [...document.querySelectorAll('.xh-feat-f > span:not(.xh-rec)')].map(x => x.textContent), cd: document.querySelectorAll('.xh-feat [data-cd] b').length })`);
    t.ok(st.feat.join() === 'Nguyễn Hoàng Long,Phạm Gia Huy' && st.cd === 3, 'lịch sự kiện: trận tâm điểm của sự kiện sắp tới + đồng hồ đếm ngược', st);
    await page.goto(B + '/vo-si', { wait: 1000 });
    const cards = await page.eval(`document.querySelectorAll('#xh .xh-card').length`);
    await page.eval(`document.querySelector('[data-seg="role"][data-v="power"]').click(); 1`);
    st = await page.eval(`({ n: document.querySelectorAll('#xh .xh-card').length, url: location.search })`);
    t.ok(cards === 20 && st.n > 0 && st.n < 20 && st.url === '?role=power', 'thông tin võ sĩ: lưới 20 thẻ, lọc theo vai trò "Đấm nặng"', { cards, ...st });
    await page.goto(B + '/vo-si/nguyen-hoang-long', { wait: 1000 });
    st = await page.eval(`({ h1: document.querySelector('#xh h1').textContent, radar: !!document.querySelector('.xh-radar polygon[fill-opacity]'), chart: document.querySelectorAll('.xh-chart circle').length, bouts: document.querySelectorAll('#xh .xh-res').length, title: document.title, cmp: !!document.querySelector('.xh-cmp-form select[name=b]') })`);
    t.ok(st.h1 === 'Nguyễn Hoàng Long' && st.radar && st.chart === 4 && st.bouts >= 3 && /Rồng Đen/.test(st.title) && /Academy Ranking/.test(st.title) && st.cmp,
      'hồ sơ võ sĩ: tên, radar kỹ năng, biểu đồ diễn biến điểm, lịch sử thi đấu, ô so sánh', st);
    st = await page.eval(`(() => { document.querySelector('[data-ab="4"]').click(); return { keys: [...document.querySelectorAll('[data-ab] .xh-ab-k')].map(k => k.textContent).join(''), on: document.querySelector('[data-ab].on').getAttribute('data-ab'), name: document.querySelector('#xhAbD h3').textContent, sub: (document.querySelector('#xhAbD .xh-ab-sub') || {}).textContent }; })()`);
    t.ok(st.keys === 'PQWER' && st.on === '4' && st.name === 'Móc trái hạ màn' && st.sub === 'Áp đảo thẻ điểm',
      'hồ sơ kiểu trang tướng: bấm R → tuyệt chiêu HLV đặt tên, kèm cách thắng sở trường (2 lần thắng điểm tuyệt đối)', st);
    await page.eval(`document.querySelector('.xh-lang [data-lang="en"]').click(); 1`);
    st = await page.eval(`({ tab: document.querySelector('.xh-tabs a.on').textContent, th: document.querySelector('.xh-kv th').textContent, html: document.documentElement.lang })`);
    t.ok(st.tab === 'Fighters' && st.th === 'Ranking points' && st.html === 'en', 'bấm EN → giao diện bảng xếp hạng sang tiếng Anh', st);
    await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
    errs('Academy Ranking');
  });

  t.section('Cách thanh toán · trả góp VNPay (trên trang)');
  await t.run('trả góp', async () => {
    const ISP = { tmnCode: 'DCISP002', clientId: 'DCCLIENT', username: 'dapper', password: 'mat-khau-thu-123', secretKey: 'ISPSECRET-BROWSER' };
    const isp = await fakeIsp.start(ISP), MIN = 1000000;
    try {
      await api('/api/settings', { method: 'PUT', body: { pay: { installment: { enabled: true, apiUrl: isp.base, ...ISP, minAmount: MIN } } } });
      const all = await api('/api/admin/products');
      const big = all.find(x => x.stock >= 5 && !x.stockBy && x.visible !== false && x.price * 4 >= MIN) || all[0], qty = Math.max(1, Math.ceil(MIN / big.price));
      const cheap = all.find(x => x.stock >= 1 && !x.stockBy && x.visible !== false && x.price + 60000 < MIN);
      const shown = `[...document.querySelectorAll('#payOpts .pay-opt')].filter(l => getComputedStyle(l).display !== 'none').map(l => l.querySelector('input').value + (l.querySelector('input').disabled ? ':off' : ''))`;
      if (cheap) {
        await page.eval(`localStorage.setItem('dc_lang','vi'); localStorage.setItem('dc_cart', JSON.stringify({${JSON.stringify(cheap.id + '::' + cheap.sizes[0] + '::' + cheap.colors[0][0])}: 1})); 1`);
        await page.goto(B + '/shop/checkout', { wait: 1200 });
        const st = await page.eval(`({ opts: ${shown}, sub: document.querySelector('#payOpts [data-pay-opt="installment"] .po-sub').textContent })`);
        t.ok(st.opts.join() === 'bank,momo,zalopay,cod,vnpay:off,installment:off' && /1\.000\.000/.test(st.sub), 'đơn nhỏ: trả góp hiện nhưng khóa, ghi mức tối thiểu; có COD; thẻ hiện mờ “Sắp có”', st);
      }
      await page.eval(`localStorage.setItem('dc_cart', JSON.stringify({${JSON.stringify(big.id + '::' + big.sizes[0] + '::' + big.colors[0][0])}: ${qty}})); 1`);
      await page.goto(B + '/shop/checkout', { wait: 1200 });
      const opts = await page.eval(shown);
      t.ok(opts.join() === 'bank,momo,zalopay,cod,vnpay:off,installment', 'trang thanh toán: chuyển khoản, MoMo, ZaloPay, COD, trả góp (thẻ hiện mờ “Sắp có”, chưa chọn được khi chưa cài VNPay)', opts);
      await page.eval(`(() => {
        const f = document.getElementById('checkoutForm');
        const set = (n, v) => { const el = f.elements[n]; if (!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
        set('name', 'Nguyễn Trả Góp'); set('phone', '0912345679'); set('email', ''); set('address', '45 Lê Lợi');
        DCADDR.set({ type: 'new', pnew: '79', wnew: '26740' });
        f.querySelector('input[name=pay][value=installment]').click();
        return 1;
      })()`);
      await page.until(`DCADDR.state().wnew === '26740' && document.querySelector('#checkoutForm [name=city]').value`, 8000);
      await page.eval(`(() => {
        document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); 
        document.getElementById('placeOrder').click(); return 1;
      })()`);
      const banks = await page.until(`document.querySelectorAll('#dcIsp [data-isp-bank]').length`, 10000);
      t.ok(banks === 2, 'đặt hàng chọn trả góp → tự mở bảng chọn ngân hàng', await page.eval(`document.getElementById('dcIsp') ? document.getElementById('dcIsp').innerText.slice(0, 300) : 'lỗi trên form: ' + [...document.querySelectorAll('#checkoutForm .v3-err, #dcOrderErr')].map(e => e.textContent).join(' | ') + ' · city=' + document.querySelector('#checkoutForm [name=city]').value + ' · view=' + location.pathname`));
      await page.eval(`document.querySelector('#dcIsp [data-isp-bank="VIETCOMBANK"]').click(); 1`);
      await page.eval(`document.querySelector('#dcIsp [data-isp-scheme="VISA"]').click(); 1`);
      await page.eval(`document.querySelector('#dcIsp [data-isp-term="6"]').click(); 1`);
      const step = await page.eval(`({ terms: document.querySelectorAll('#dcIsp [data-isp-term]').length, email: !!document.querySelector('#dcIsp [data-isp-info="email"]'), go: !document.querySelector('#dcIsp [data-isp-go]').disabled,
        txt: document.getElementById('dcIsp').textContent.replace(/\\s+/g, ' ') })`);
      t.ok(step.terms === 3 && step.email && step.go && /6 tháng/.test(step.txt) && /\/tháng/.test(step.txt), 'chọn ngân hàng → loại thẻ → kỳ hạn (xem tiền mỗi tháng); khách chưa có email → hỏi thêm', step);
      await page.eval(`(() => { const i = document.querySelector('#dcIsp [data-isp-info="email"]'); i.value = 'gop@example.com'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#dcIsp [data-isp-go]').click(); return 1; })()`);
      for (let i = 0; i < 50 && !isp.pays.length; i++) await sleep(200);
      const init = isp.inits[isp.inits.length - 1], pay = isp.pays[0] || {};
      t.ok(!!init && init.ok && pay.tmnCode === ISP.tmnCode && /^dk\./.test(pay.dataKey || '') && /^6668219255/.test(pay.ispTxnId || ''),
        'bấm "Tiếp tục sang VNPay" → trình duyệt POST form sang trang trả góp VNPay', { init: init && { ok: init.ok, missing: init.missing }, pay });
      const o = (await api('/api/orders'))[0];
      t.ok(o.pay === 'installment' && o.customer.email === 'gop@example.com' && init.body.transaction.recurringNumberOfIsp === 6, 'đơn lưu cách trả góp + email khách vừa nhập', { pay: o.pay, email: o.customer.email });
      errs('Trả góp');
    } finally {
      await api('/api/settings', { method: 'PUT', body: { pay: { installment: { enabled: false } } } });
      await isp.stop();
    }
  });

  t.section('Đăng ký khóa học trên trang');
  await t.run('đăng ký', async () => {
    const before = (await api('/api/registrations')).length;
    await page.goto(B + '/khoa-hoc', { wait: 1000 });
    await page.eval(`cv3Open('trial'); 1`);
    for (let i = 0; i < 4; i++) {
      const hasForm = await page.eval(`!!document.getElementById('cv3Name')`);
      if (hasForm) {
        await page.eval(`(() => { const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('cv3Name', 'Học Viên Trình Duyệt'); set('cv3Phone', '0987654321'); return 1; })()`);
        await page.eval(`(() => { document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); document.querySelector('#cv3Reg [data-cv3="next"]').click(); return 1; })()`);
        break;
      }
      await page.eval(`(() => { document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); const b = document.querySelector('#cv3Reg [data-cv3="next"]'); if (b) b.click(); return 1; })()`);
      await sleep(300);
    }
    const ok = await page.until(`!!document.querySelector('#cv3Reg .dc-slipbox')`, 10000);
    t.ok(ok, 'đăng ký học thử xong → hiện phiếu xác nhận', await page.eval(`document.getElementById('cv3Reg').innerText.slice(0, 400)`));
    const regs = await api('/api/registrations');
    t.ok(regs.length === before + 1 && regs[0].name === 'Học Viên Trình Duyệt', 'đăng ký lưu trên server', regs[0]);
    errs('Đăng ký khóa học');
  });

  t.section('Truyền Nghề (/truyen-nghe): 2 con đường Coach / Võ sĩ, đăng ký giữ chỗ');
  await t.run('truyền nghề', async () => {
    await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
    await page.goto(B + '/truyen-nghe', { wait: 1200 });
    const look = () => page.eval(`({ path: document.body.dataset.path, h1: document.querySelector('.tn-hero h1').textContent, round1: document.querySelector('.tn-road h3').textContent, cells: document.querySelectorAll('.tn-wk-c').length,
      cell1: document.querySelector('.tn-wk-c b').textContent, out: document.querySelector('.tn-bell b').textContent, fee: document.querySelector('.tn-fee-v').textContent, start: document.querySelector('.tn-start b').textContent,
      skills: document.querySelectorAll('.tn-skills li').length, pains: document.querySelectorAll('.tn-pain-row').length, hash: location.hash, nav: [...document.querySelectorAll('.tn-site a')].filter(a => a.offsetParent).map(a => a.textContent) })`);
    let st = await look();
    t.ok(st.path === 'coach' && st.h1 === 'Truyền Nghề' && st.out === '100% cơ hội làm việc tại HVP Academy' && st.fee === '85.000.000đ' && st.start === 'Khai giảng 20.02.2027', 'mở trang: con đường Coach, học phí + ngày khai giảng từ thiết lập', st);
    const tr = await page.eval(`({ special: document.querySelector('.tn-special').textContent, form: document.querySelector('#dang-ky h2').textContent, apply: document.querySelector('.tn-strip-cta .tn-btn').textContent, cases: [...document.querySelectorAll('.tn-trial-cases b')].map(b => b.textContent).join(), faq: ['Không qua bài test thì sao?', 'Dừng giữa chừng có được hoàn học phí không?'].every(q => [...document.querySelectorAll('.tn-faq summary')].some(x => x.textContent === q)), guar: (document.querySelector('.tn-form-guar small') || {}).textContent, promise: document.querySelector('#cam-ket h2').textContent })`);
    t.ok(tr.special === 'Khóa truyền nghề boxingK01' && tr.form === 'Ghi danh khóa truyền nghề boxing K01' && tr.apply === 'Giữ chỗ khóa K01' && tr.cases === 'Học lại,Hoàn 100%,Không hoàn' && tr.faq && /không mất thêm học phí/.test(tr.guar) && tr.promise === 'Bạn đạt chuẩn, chúng tôi cam kết bằng hợp đồng', 'tên khóa K01; học lại tới khi thuần thục, tháng đầu không phù hợp hoàn 100%, tự dừng không hoàn; cam kết bằng hợp đồng', tr);
    t.ok(st.cells === 10 && st.skills === 12 && st.pains === 5 && st.nav.includes('Cửa hàng') && st.nav.includes('Truyền Nghề'), 'tuần học 5 ngày × 2 ca, 2 bộ × 6 kỹ năng, 5 nỗi lo theo khóa đang xem, menu có "Cửa hàng" + "Truyền Nghề"', st);
    const coachCell = st.cell1;
    await page.eval(`document.querySelector('.tn-seg .fighter').click(); 1`);
    st = await look();
    t.ok(st.path === 'fighter' && st.hash === '#vo-si' && st.round1 === 'Nền tảng và thể lực' && st.out === '100% thi đấu dưới màu cờ The Corner' && st.cells === 10 && st.cell1 !== coachCell, 'đổi sang Võ sĩ: cùng khung 10 ca, nội dung + đích đến đổi theo', st);
    await page.goto(B + '/', { wait: 300 });
    await page.goto(B + '/truyen-nghe#vo-si', { wait: 1000 });
    st = await look();
    t.ok(st.path === 'fighter', 'mở thẳng /truyen-nghe#vo-si → con đường Võ sĩ', st);
    // gửi thiếu tên → báo lỗi; gõ dở rồi đổi ngôn ngữ → chữ vẫn còn
    await page.eval(`(() => { const f = document.querySelector('.tn-form'); f.elements.phone.value = '0912 345 678'; f.querySelector('[type=submit]').click(); return 1; })()`);
    const err = await page.eval(`document.querySelector('.tn-err').hidden ? '' : document.querySelector('.tn-err').textContent`);
    t.ok(err === 'Nhập họ và tên', 'thiếu tên → báo lỗi rõ ràng', err);
    // độ tuổi tuyển: Võ sĩ 18–26, Coach 18–35 (tính theo năm khai giảng 2027)
    const ageErr = y => page.eval(`(() => { const f = document.querySelector('.tn-form'); f.elements.name.value = 'Người Thử Tuổi'; f.elements.year.value = '${y}'; f.querySelector('[type=submit]').click(); const e = document.querySelector('.tn-err'); return e.hidden ? '' : e.textContent; })()`);
    let ae = await ageErr('');
    t.ok(ae === 'Nhập năm sinh để kiểm tra độ tuổi tuyển', 'Truyền Nghề: năm sinh bắt buộc', ae);
    ae = await ageErr('1997');
    t.ok(ae === 'Khóa Võ sĩ nhận học viên từ 18 đến 26 tuổi (tính theo năm khai giảng 2027). Bạn vừa tuổi khóa Coach (18–35 tuổi).', '30 tuổi chọn Võ sĩ → báo quá tuổi, gợi ý khóa Coach', ae);
    ae = await ageErr('1985');
    t.ok(/18 đến 26 tuổi/.test(ae) && !/Coach/.test(ae), '42 tuổi → quá tuổi cả 2 khóa, không gợi ý', ae);
    st = await page.eval(`({ hero: document.querySelector('.tn-side.fighter small').textContent, pick: document.querySelector('.tn-pick .fighter .tn-pick-p').textContent, row: [...document.querySelectorAll('.tn-cmp-row')][0].textContent })`);
    t.ok(st.hero === 'Góc đỏ · Võ sĩ · 18–26 tuổi' && /18–26 tuổi/.test(st.pick) && /18–35 tuổi/.test(st.row), 'độ tuổi tuyển hiện ở đầu trang, form, bảng so sánh', st);
    await page.eval(`(() => { const f = document.querySelector('.tn-form'); f.elements.name.value = 'Võ Sĩ Trình Duyệt'; f.elements.year.value = '2003'; document.querySelector('.tn-lang [data-lang="en"]').click(); return 1; })()`);
    st = await page.eval(`({ h1: document.querySelector('.tn-hero h1').textContent, name: document.querySelector('.tn-form').elements.name.value, phone: document.querySelector('.tn-form').elements.phone.value, out: document.querySelector('.tn-bell b').textContent })`);
    t.ok(st.h1 === 'Pro Pathways' && st.out === '100% fighting in The Corner colours' && st.name === 'Võ Sĩ Trình Duyệt' && st.phone === '0912 345 678', 'tiếng Anh: đổi chữ, giữ thông tin đã gõ', st);
    const before = (await api('/api/registrations')).length;
    await page.eval(`(() => { document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); document.querySelector('.tn-form [type=submit]').click(); return 1; })()`);
    const ok = await page.until(`!!document.querySelector('.tn-ok')`, 8000);
    t.ok(ok && /DC-REG-/.test(await page.eval(`document.querySelector('.tn-ok').textContent`)), 'gửi đăng ký → hiện mã đăng ký');
    const regs = await api('/api/registrations');
    const r0 = regs[0];
    t.ok(regs.length === before + 1 && r0.name === 'Võ Sĩ Trình Duyệt' && r0.program === 'fighter' && r0.programName === 'Truyền Nghề · Võ sĩ' && r0.total === 65000000 && r0.due === 0 && /sinh năm 2003/.test(r0.detail) && r0.lang === 'en', 'đăng ký lưu trên server: khóa Võ sĩ, học phí 65 triệu, chưa thu tiền', r0);
    st = await page.eval(`({ stamped: !!document.querySelector('.tn-cert.stamped'), code: document.querySelector('[data-cert-code]').textContent, name: document.querySelector('[data-cert-name]').textContent, pay: !!document.querySelector('.tn-paybox') })`);
    t.ok(st.stamped && st.code === r0.code && st.name === 'Võ Sĩ Trình Duyệt' && !st.pay, 'giấy nhập môn đóng dấu "đã ghi danh", ghi mã đăng ký; tư vấn trước → không hiện mã QR', st);
    await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
    // trắc nghiệm "hợp góc nào" → kết quả → giữ chỗ đúng góc; giấy nhập môn đổi theo tên đang gõ
    await page.goto(B + '/', { wait: 300 });
    await page.goto(B + '/truyen-nghe', { wait: 1000 });
    st = await page.eval(`({ n: document.querySelector('.tn-q-n').textContent, parts: document.querySelectorAll('.tn-q-parts li').length, bars: document.querySelectorAll('.tn-q-parts i').length })`);
    t.ok(st.n === 'Câu 1 / 12' && st.parts === 4 && st.bars === 12, 'trắc nghiệm tự đánh giá: 12 câu chia 4 phần', st);
    // 9 câu chọn ý nghiêng Võ sĩ, 3 câu nghiêng Coach; lùi 1 câu → ý đã chọn vẫn sáng
    for (let i = 0; i < 12; i++) {
      await page.eval(`document.querySelector('.tn-q-a [data-lean=${i % 4 === 1 ? 'coach' : 'fighter'}]').click(); 1`);
      if (i === 4) { await page.eval(`document.querySelector('[data-quiz=back]').click(); 1`); st = await page.eval(`!!document.querySelector('.tn-q-a .on[data-lean=fighter]')`); t.ok(st, 'quay lại câu trước: ý đã chọn vẫn được đánh dấu'); await page.eval(`document.querySelector('.tn-q-a .on').click(); 1`); }
    }
    st = await page.eval(`({ h: (document.querySelector('.tn-q-res h3') || {}).textContent, mix: [...document.querySelectorAll('.tn-q-mix b')].map(b => b.textContent), dims: document.querySelectorAll('.tn-q-dims > div').length, fd: document.querySelectorAll('.tn-q-dims .fighter').length, age: document.querySelector('.tn-q-age').textContent })`);
    t.ok(st.h === 'Bạn thuộc góc đỏ: Võ sĩ' && st.mix[0] === '22%' && st.mix[1] === '78%' && st.dims === 4 && st.fd === 4 && st.age === 'Khóa Võ sĩ nhận học viên 18–26 tuổi.', 'trắc nghiệm 12 câu → góc đỏ, 22% / 78%, nhận xét 4 phần, độ tuổi khóa Võ sĩ', st);
    await page.eval(`document.querySelector('.tn-q-res [data-go="dang-ky"]').click(); 1`);
    await page.eval(`(() => { const n = document.querySelector('.tn-form [name=name]'); n.value = 'Trần Thị Bình'; n.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
    st = await page.eval(`({ path: document.body.dataset.path, name: document.querySelector('[data-cert-name]').textContent, out: document.querySelector('.tn-cert-dl div:nth-child(2) dd').textContent, pay: !!document.querySelector('[name=pay]') })`);
    t.ok(st.path === 'fighter' && st.name === 'Trần Thị Bình' && st.out === '100% thi đấu dưới màu cờ The Corner' && !st.pay, 'bấm "Giữ chỗ khóa Võ sĩ" → form chọn sẵn Võ sĩ, giấy nhập môn hiện tên đang gõ; chưa có tài khoản nhận tiền → chỉ đăng ký tư vấn', st);
    // có tài khoản nhận tiền + tiền cọc → chọn "Đặt cọc" → mã QR đúng số cọc ngay sau khi gửi
    await api('/api/cms', { method: 'PUT', body: { payment: { bankBin: '970436', bankAccount: '0123456789', bankHolder: 'DAPPER COMBAT' } } });
    await api('/api/settings', { method: 'PUT', body: { course: { careerDeposit: 5000000, careerSeats: 20 } } });
    await page.goto(B + '/', { wait: 300 });
    await page.goto(B + '/truyen-nghe#vo-si', { wait: 1000 });
    st = await page.eval(`({ opts: [...document.querySelectorAll('.tn-form [name=pay]')].map(x => x.value), seats: (document.querySelector('.tn-seats') || {}).textContent,
      strip: document.querySelector('.tn-strip-price b').textContent, dep: (document.querySelector('.tn-dep-band b') || {}).textContent, fee: document.querySelector('.tn-plan.fighter .tn-fee-v').textContent, coachFee: document.querySelector('.tn-plan.coach .tn-fee-v').textContent,
      rows: [...document.querySelectorAll('.tn-plan.fighter .tn-plan-get li > b')].map(b => b.textContent).join(' '), dock: document.querySelector('.tn-dock b').textContent })`);
    t.ok(st.opts.join() === 'consult,deposit,full' && st.seats === 'Mỗi khóa nhận tối đa 20 học viên' && st.strip === '5.000.000đ' && st.dep === '5.000.000đ' && st.fee === '65.000.000đ' && st.coachFee === '85.000.000đ' && st.rows === '520 4 6 1 100% 100%' && st.dock === 'Giữ chỗ chỉ 5 triệu',
      'có tài khoản nhận tiền + tiền cọc → mời "giữ chỗ chỉ 5 triệu", khu học phí liệt kê thứ nhận về, form có Tư vấn / Đặt cọc / Đóng đủ', st);
    await page.eval(`document.querySelector('.tn-strip-cta [data-pick-pay]').click(); 1`);
    st = await page.eval(`({ pay: (document.querySelector('.tn-form [name=pay]:checked') || {}).value, send: document.querySelector('.tn-form [data-send]').textContent })`);
    t.ok(st.pay === 'deposit' && st.send === 'Ghi danh và đặt cọc', 'bấm "Đặt cọc 5 triệu giữ chỗ" → form chọn sẵn đặt cọc', st);
    await page.eval(`document.querySelector('.tn-plan.coach [data-pick-pay]').click(); 1`);
    st = await page.eval(`({ path: document.body.dataset.path, pay: (document.querySelector('.tn-form [name=pay]:checked') || {}).value, full: document.querySelector('.tn-form [name=pay][value=full] + span b').textContent })`);
    t.ok(st.path === 'coach' && st.pay === 'deposit' && st.full === 'Đóng đủ 85.000.000đ', 'thẻ khóa Coach → bấm đặt cọc: chọn khóa Coach + đặt cọc, đóng đủ theo giá Coach', st);
    await page.eval(`document.querySelector('.tn-seg .fighter').click(); 1`);
    await page.eval(`(() => { const f = document.querySelector('.tn-form'); f.elements.name.value = 'Học Viên Đặt Cọc'; f.elements.phone.value = '0933 111 222'; f.elements.year.value = '2005'; document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); f.querySelector('[type=submit]').click(); return 1; })()`);
    await page.until(`!!document.querySelector('.tn-ok')`, 8000);
    st = await page.eval(`({ box: !!document.querySelector('.tn-paybox'), qr: (document.querySelector('.tn-paybox .dc-vietqr') || {}).src || '', text: (document.querySelector('.tn-paybox-t') || {}).textContent })`);
    const dep = (await api('/api/registrations'))[0];
    t.ok(st.box && /amount=5000000/.test(st.qr) && /5\.000\.000đ/.test(st.text) && dep.name === 'Học Viên Đặt Cọc' && dep.due === 5000000 && dep.payName === 'Đặt cọc giữ chỗ', 'đặt cọc → hiện mã QR 5.000.000đ, đăng ký lưu số cần trả 5.000.000đ', { st, due: dep.due, payName: dep.payName });
    // trang thanh toán: chọn Chuyển khoản → tài khoản nhận tiền + mã QR khóa (hình minh họa, chưa quét được: chưa có mã đơn)
    const cp = (await (await fetch(B + '/api/products')).json()).find(x => x.stock > 0);
    await page.eval(`localStorage.setItem('dc_cart', JSON.stringify({ ${JSON.stringify(cp.id + '::' + cp.sizes[0] + '::' + cp.colors[0][0])}: 1 })); 1`);
    await page.goto(B + '/shop/checkout', { wait: 1200 });
    st = await page.eval(`(() => { const r = document.querySelector('#payOpts input[value="bank"]'); if (r && !r.checked) r.click(); const p = document.getElementById('dcCkPay');
      return p && { shown: !p.hidden, lock: !!p.querySelector('[data-dc-qrlock] .dc-qrlock-art svg'), imgs: p.querySelectorAll('img').length, vietqr: /vietqr|\\/qr\\//.test(p.innerHTML),
        acc: (p.querySelector('[data-dc-copy="0123456789"]') || {}).tagName || '', txt: (p.querySelector('.dc-qrlock-t') || {}).textContent }; })()`);
    t.ok(st && st.shown && st.lock && st.imgs === 0 && !st.vietqr && st.acc === 'BUTTON' && /Bấm Đặt hàng để mở mã QR/.test(st.txt),
      'trang thanh toán → Chuyển khoản: hiện tài khoản nhận tiền (nút Sao chép) + mã QR khóa "Bấm Đặt hàng để mở mã QR" (không phải mã thật)', st);
    await page.eval(`localStorage.removeItem('dc_cart'); 1`);
    errs('Trang thanh toán — mã QR khóa');
    await api('/api/settings', { method: 'PUT', body: { course: { careerDeposit: 2000000, careerSeats: 0 } } });
    await api('/api/cms', { method: 'PUT', body: { payment: { bankBin: '', bankAccount: '', bankHolder: '' } } });
    // tắt mục "Truyền Nghề" trong /admin → menu các trang ẩn theo
    await api('/api/settings', { method: 'PUT', body: { brand: { nav: { career: false } } } });
    await page.goto(B + '/khoa-hoc', { wait: 1000 });
    const shown = await page.eval(`[...document.querySelectorAll('.nav .nav-links a')].some(a => a.getAttribute('href') === '/truyen-nghe' && getComputedStyle(a.closest('li')).display !== 'none')`);
    t.ok(!shown, 'tắt "Truyền Nghề" ở Thiết lập → menu trang Khóa học ẩn mục này');
    await api('/api/settings', { method: 'PUT', body: { brand: { nav: { career: true } } } });
    errs('Truyền Nghề');
  });

  t.section('Truyền Nghề + Academy Ranking: chữ, ảnh, SEO sửa ở /admin → Nội dung website');
  await t.run('nội dung trang JS', async () => {
    const cat = await api('/api/cms/catalog');
    const n = pg => cat.fields.filter(f => f.page === pg).length;
    t.ok(n('career') > 400 && n('ranking') > 250 && cat.media.filter(m => m.page === 'career').length === 5 && cat.pages.some(x => x.id === 'career') && cat.pages.some(x => x.id === 'ranking'),
      'danh mục có trang Truyền Nghề (' + n('career') + ' chữ, 5 ảnh) và Academy Ranking (' + n('ranking') + ' chữ)');
    const text = { 'career.h1': { vi: 'Truyền Nghề Thử' }, 'career.data.path.fighter.rounds.0.t': { vi: 'Hiệp nền thử' }, 'career.title': { vi: 'Tab Truyền Nghề thử' }, 'career.seo.desc': { vi: 'Mô tả Google thử' },
      'ranking.col.points': { vi: 'Điểm thử' }, 'ranking.rank.title': { vi: 'Bảng xếp hạng thử' }, 'ranking.seo.rank.desc': { vi: 'Mô tả ranking thử' } };
    await api('/api/cms', { method: 'PUT', body: { text, media: { 'career.help.img': '/assets/media/bd656e3427a9.jpg' } } });
    const tn = await fetch(B + '/truyen-nghe').then(r => r.text()), rk = await fetch(B + '/xep-hang').then(r => r.text());
    t.ok(tn.includes('<title>Tab Truyền Nghề thử</title>') && tn.includes('content="Mô tả Google thử"') && rk.includes('<title>Bảng xếp hạng thử — Dapper Combat Academy Ranking</title>') && rk.includes('content="Mô tả ranking thử"'),
      'tiêu đề tab + mô tả Google của 2 trang lấy từ /admin');
    await page.goto(B + '/truyen-nghe?cms=career.data.path.fighter.rounds.0.t', { wait: 1500 });
    let st = await page.eval(`({ h1: document.querySelector('h1').textContent, path: document.querySelector('.tn-side.fighter.on, .tn-side.on.fighter') ? 'fighter' : document.querySelector('.tn-plan.fighter.on') ? 'fighter' : 'coach',
      round: document.body.textContent.includes('Hiệp nền thử'), hl: (document.querySelector('.dc-cms-hl') || {}).textContent || '', help: document.querySelector('.tn-help-img img').getAttribute('src'), title: document.title })`);
    t.ok(st.h1 === 'Truyền Nghề Thử' && st.round && st.help === '/assets/media/bd656e3427a9.jpg' && st.title === 'Tab Truyền Nghề thử' && /Hiệp nền thử/.test(st.hl) && st.path === 'fighter',
      'Truyền Nghề: chữ, chữ trong lộ trình, ảnh đã sửa hiện trên trang; "Xem trên trang" mở góc Võ sĩ và viền đúng chữ', st);
    await page.goto(B + '/vo-si/_?cms=ranking.col.points', { wait: 300 });
    const fUrl = await page.eval('location.pathname + location.search');
    await page.goto(B + '/xep-hang', { wait: 1200 });
    st = await page.eval(`({ th: [...document.querySelectorAll('th')].some(e => e.textContent === 'Điểm thử'), title: document.title })`);
    t.ok(st.th && st.title === 'Bảng xếp hạng thử — Dapper Combat Academy Ranking' && /^\/vo-si\/[a-z0-9-]+\?cms=ranking\.col\.points$/.test(fUrl) && fUrl !== '/vo-si/_?cms=ranking.col.points',
      'Academy Ranking: chữ đã sửa hiện trên trang; /vo-si/_ mở võ sĩ đầu tiên (giữ ?cms=)', { st, fUrl });
    await api('/api/cms', { method: 'PUT', body: { text: Object.fromEntries(Object.keys(text).map(k => [k, null])), media: { 'career.help.img': null } } });
    errs('Truyền Nghề + Ranking sửa ở /admin');
  });

  t.section('SEO + Facebook Pixel (Thiết lập → Thương hiệu & menu)');
  await t.run('seo + pixel', async () => {
    const html = u => fetch(B + u).then(r => r.text());
    const ld = h => [...h.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map(m => JSON.parse(m[1])['@type']);
    const [tn, rk, sh] = await Promise.all(['/truyen-nghe', '/vo-si/nguyen-hoang-long', '/shop'].map(html));
    t.ok(ld(tn).join() === 'BreadcrumbList,Course,Course,FAQPage' && ld(rk).join() === 'BreadcrumbList,Person' && ld(sh).join() === 'BreadcrumbList,ItemList',
      'dữ liệu cho Google: breadcrumb + 2 khóa Truyền Nghề + hỏi đáp, hồ sơ võ sĩ, danh sách sản phẩm', [ld(tn), ld(rk), ld(sh)]);
    t.ok([tn, rk, sh].every(h => /<meta [^>]*property="og:image" content="https?:\/\/[^"]+">/.test(h) && h.includes('name="twitter:card"')), 'ảnh chia sẻ là đường dẫn đầy đủ, có twitter:card');

    const ID = '123456789012345', tag = "fbq('init','" + ID + "')";
    await api('/api/settings', { method: 'PUT', body: { brand: { fbPixel: "<script>fbq('init', '" + ID + "'); fbq('track', 'PageView');</script>" } } });
    const pub = ['/', '/shop', '/shop/' + slug, '/khoa-hoc', '/truyen-nghe', '/xep-hang', '/vo-si/nguyen-hoang-long', '/trang/dieu-khoan-su-dung'];
    const on = await Promise.all(pub.map(u => html(u).then(h => h.includes(tag))));
    const off = await Promise.all(['/admin', `/phieu/${s.code}?k=${s.k}`].map(u => html(u).then(h => h.includes('fbq('))));
    t.ok(on.every(Boolean) && !off.some(Boolean), 'dán cả đoạn mã Pixel → lấy đúng ID, gắn vào mọi trang công khai, không gắn ở /admin và phiếu xác nhận', { on, off });
    // chặn tải fbevents.js thật (không gọi Facebook khi kiểm tra) → lệnh fbq nằm lại trong hàng đợi
    await page.send('Network.enable');
    await page.send('Network.setBlockedURLs', { urls: ['*connect.facebook.net*'] });
    await page.goto(B + '/shop/' + slug, { wait: 1500 });
    await page.eval(`(() => { const p = PRODUCTS.find(x => x.id === detailId), v = DC.firstVariant(p); addToCart(p.id, v[0], v[1], 1); showCheckout(); return 1; })()`);
    const q = await page.eval(`(window.fbq && fbq.queue || []).map(a => a[0] + ':' + a[1])`);
    t.ok(['init:' + ID, 'track:PageView', 'track:ViewContent', 'track:AddToCart', 'track:InitiateCheckout'].every(x => q.includes(x)), 'Pixel gửi sự kiện: xem trang, xem sản phẩm, thêm vào giỏ, bắt đầu thanh toán', q);
    await page.eval(`localStorage.removeItem('dc_cart'); 1`);
    await page.send('Network.setBlockedURLs', { urls: [] });
    await api('/api/settings', { method: 'PUT', body: { brand: { fbPixel: '' } } });
    t.ok(!(await html('/')).includes('fbq('), 'xóa ID → gỡ Pixel khỏi trang');
    errs('SEO + Pixel');
  });

  t.section('Yêu cầu tư vấn setup trên trang');
  await t.run('tư vấn', async () => {
    const before = (await api('/api/consults')).length;
    await page.goto(B + '/dich-vu-setup', { wait: 1000 });
    await page.eval(`(() => {
      const chip = document.querySelector('[data-chips="type"] button, [data-chips="type"] [data-v], [data-chips="type"] > *'); if (chip) chip.click();
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('fName', 'Chủ Phòng Tập'); set('fPhone', '0909888777');
      document.querySelectorAll('[data-dc-consent]').forEach(b => { if (!b.checked) b.click(); }); const f = document.getElementById('svcForm'); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true }));
      return 1;
    })()`);
    const code = await page.until(`(document.body.innerText.match(/#DC-SVC-\\d+/) || [])[0]`, 10000);
    t.ok(code, 'gửi yêu cầu tư vấn → hiện mã tra cứu', await page.eval(`document.getElementById('svcForm') ? document.getElementById('svcForm').innerText.slice(0, 300) : ''`));
    t.ok((await api('/api/consults')).length === before + 1, 'yêu cầu tư vấn lưu trên server');
    errs('Tư vấn setup');
  });

  t.section('Tồn kho theo size × màu, phiếu đã thanh toán (trên trang)');
  await t.run('biến thể', async () => {
    const all = await api('/api/admin/products');
    const q = all.find(x => x.sizes.length >= 2 && x.visible !== false);
    const k0 = q.sizes[0] + '::' + q.colors[0][0];
    await api('/api/products/' + q.id, { method: 'PUT', body: { ...q, stockBy: { [k0]: 2 } } });
    const qs = (await (await fetch(B + '/api/products')).json()).find(x => x.id === q.id);
    await page.eval(`localStorage.setItem('dc_lang','vi'); localStorage.removeItem('dc_cart'); 1`);
    await page.goto(B + '/shop/' + (qs.slug || q.id), { wait: 1200 });
    const st = await page.eval(`({ oos: document.querySelectorAll('.oos').length, txt: document.body.textContent.replace(/\\s+/g, ' ') })`);
    t.ok(st.oos >= 1, 'trang sản phẩm gạch size / màu đã hết', st.oos);
    t.ok(/chỉ còn 2\b/i.test(st.txt), 'trang sản phẩm báo "Chỉ còn 2" theo đúng size / màu đang chọn', (st.txt.match(/.{0,80}(chỉ còn|còn hàng|hết hàng).{0,80}/i) || [''])[0]);
    errs('Trang sản phẩm có tồn kho theo size');
    await api('/api/products/' + q.id, { method: 'PUT', body: { ...q, stockBy: null } });
    await api('/api/orders/' + env.order.id, { method: 'PUT', body: { paid: true, carrier: 'GHN', trackingCode: 'GHN-TEST-1' } });
    await api('/api/orders/' + env.order.id + '/edit', { method: 'PUT', body: { carrier: 'GHN', trackingCode: 'GHN-TEST-1' } });
    await page.goto(B + `/phieu/${s.code}?k=${s.k}&staff=1`, { wait: 1200 });
    const slip = await page.eval('document.body.textContent');
    t.ok(/Đã thanh toán/.test(slip) && /GHN-TEST-1/.test(slip), 'phiếu xác nhận hiện "Đã thanh toán" + mã vận đơn', slip.slice(0, 400));
    // file PDF phiếu (gửi khách qua Zalo khi khách không có email): đúng cấu trúc PDF, bảng vị trí (xref) khớp từng đối tượng
    const pdf = await page.eval(`(async () => {
      const ref = { code: ${JSON.stringify(s.code)}, k: ${JSON.stringify(s.k)} }, d = await DC.slip.load(ref), b = await DC.slip.pdf(d, 'vi', ref);
      const u = new Uint8Array(await b.arrayBuffer()), txt = Array.from(u, c => String.fromCharCode(c)).join('');
      const xref = txt.slice(txt.lastIndexOf('\\nxref\\n') + 1).split('\\n').slice(3, 9).map(l => parseInt(l, 10));
      const start = parseInt(txt.slice(txt.lastIndexOf('startxref\\n') + 10), 10);
      const box = (txt.match(/\\/MediaBox \\[0 0 ([\\d.]+) ([\\d.]+)\\]/) || []).slice(1).map(Number);
      return { size: u.length, type: b.type, head: txt.slice(0, 8), tail: txt.slice(-6).trim(), img: /\\/Subtype \\/Image .*\\/Filter \\/DCTDecode/.test(txt),
        xrefOk: xref.length === 6 && xref.every((v, i) => txt.indexOf('\\n' + (i + 1) + ' 0 obj') + 1 === v) && txt.slice(start, start + 5) === 'xref\\n', xref, box, btn: (document.getElementById('slPdf') || {}).textContent };
    })()`);
    t.ok(pdf && pdf.type === 'application/pdf' && pdf.head === '%PDF-1.4' && pdf.tail === '%%EOF' && pdf.img && pdf.xrefOk && pdf.size > 20000 && pdf.box[0] === 595.28 && pdf.box[1] >= 841.89 && pdf.btn === 'Tải file PDF',
      'trang phiếu có nút "Tải file PDF" → tạo được file PDF khổ A4 hợp lệ (có ảnh phiếu, xref đúng)', pdf);
    errs('Phiếu đã thanh toán');
  });

  t.section('Cửa hàng: chỉ tab danh mục (không còn "Tất cả" / "Yêu thích")');
  await t.run('tab danh mục ở cửa hàng', async () => {
    await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
    const tabsAt = async url => {
      await page.goto(B + url, { wait: 1200 });
      return page.eval(`({ url: location.pathname + location.search, cat: V3L.cat, def: v3lDefCat(), n: document.querySelectorAll('#grid .v3c').length,
        tabs: [...document.querySelectorAll('#v3CollNav .v3-coll-cats a')].map(a => ({ k: a.dataset.v3cat || '', fav: a.hasAttribute('data-v3fav'), on: a.classList.contains('on') })) })`);
    };
    const a = await tabsAt('/shop');
    const cats = (await page.eval(`DC.cats().filter(c => !c.hidden).map(c => c.id)`));
    t.ok(a.tabs.length === cats.length && a.tabs.every(x => x.k && x.k !== 'all' && !x.fav), 'thanh tab chỉ có các danh mục, không còn "Tất cả" và "Yêu thích"', a.tabs);
    t.ok(a.url === '/shop' && a.cat === a.def && a.tabs[0].on && a.n > 0, 'vào /shop là mở sẵn tab danh mục đầu tiên', a);
    const b = await tabsAt('/shop?cat=' + cats[1]);
    const catUrl = await page.eval(`v3CatUrl(${JSON.stringify(cats[1])})`);
    t.ok(b.cat === cats[1] && b.tabs[1].on && /^\/shop\/danh-muc\/[a-z0-9-]+$/.test(catUrl) && b.url === catUrl, 'link cũ /shop?cat=<danh mục> chuyển sang trang danh mục và mở đúng tab đó', b);
    const cp = await page.eval(`({ h1: [...document.querySelectorAll('h1')].filter(h => h.offsetParent).map(h => h.textContent), seo: !!document.querySelector('.cat-seo:not([hidden])'), title: document.title,
      links: [...document.querySelectorAll('#v3CollNav .v3-coll-cats a')].map(a => a.getAttribute('href')) })`);
    t.ok(cp.h1.length === 1 && cp.seo && cp.links.every(h => /^\/shop\/danh-muc\//.test(h)) && !/^Shop/.test(cp.title), 'trang danh mục: 1 tiêu đề H1 nhìn thấy, có khối giới thiệu + hỏi đáp, các tab là link trang danh mục, tiêu đề tab giữ theo danh mục', cp);
    await page.eval(`document.querySelector('#v3CollNav .v3-coll-cats a').click(); 1`); await sleep(300);
    const back = await page.eval(`({ url: location.pathname, seo: !!document.querySelector('.cat-seo:not([hidden])') })`);
    t.ok(back.url === '/shop' && !back.seo, 'bấm tab danh mục đầu tiên → địa chỉ về /shop, khối giới thiệu của danh mục kia ẩn đi', back);
    const c = await tabsAt('/shop?cat=all');
    t.ok(c.cat === c.def && c.url === '/shop', 'link cũ /shop?cat=all → về tab đầu tiên', c);
    // Yêu thích vẫn xem được trong "Lọc & sắp xếp"; tắt đi là quay lại đúng tab đang xem
    await page.goto(B + '/shop?cat=' + cats[1], { wait: 1200 });
    const f = await page.eval(`(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#grid [data-v3h]').click(); document.getElementById('v3FilterBtn').click(); await w(200);
      document.querySelector('#v3F [data-f="fav"]').click(); await w(200); const on = { fav: V3L.fav, n: document.querySelectorAll('#grid .v3c').length };
      document.querySelector('#v3F [data-f="fav"]').click(); await w(200); const off = V3L.cat;
      document.querySelector('#v3F [data-f="close"]').click(); DC.fav.list().forEach(id => DC.fav.set(id, false));
      return { on, off, all: !!document.querySelector('#v3F [data-f="cat:all"]') }; })()`);
    t.ok(f.on.fav && f.on.n === 1 && f.off === cats[1] && !f.all, '"♥ Yêu thích" trong Lọc & sắp xếp vẫn chạy, tắt đi là về lại tab cũ; mục Danh mục không còn "Tất cả"', f);
    errs('Cửa hàng: tab danh mục');
  });

  t.section('Giá theo size (trên trang)');
  await t.run('giá theo size trên trang', async () => {
    const all = await api('/api/admin/products');
    const q = all.find(x => x.sizes.length >= 2 && x.visible !== false && !x.stockBy && x.stock > 3 && !x.custom);
    const s1 = q.sizes[1], add = 120000;
    await api('/api/products/' + q.id, { method: 'PUT', body: { ...q, sizeAdd: { [s1]: add } } });
    const qs = (await (await fetch(B + '/api/products')).json()).find(x => x.id === q.id);
    await page.eval(`localStorage.setItem('dc_lang','vi'); localStorage.removeItem('dc_cart'); 1`);
    await page.goto(B + '/shop/' + (qs.slug || q.id), { wait: 1200 });
    const num = s => Number(String(s || '').replace(/\D/g, '')) || 0;
    const before = num(await page.eval(`document.getElementById('dPrice').textContent`));
    await page.eval(`[...document.querySelectorAll('#dSizes [data-size]')].find(b => b.dataset.size === ${JSON.stringify(s1)}).click(); 1`);
    await sleep(200);
    const after = num(await page.eval(`document.getElementById('dPrice').textContent`));
    t.ok(before === q.price && after === q.price + add, 'bấm size có cộng thêm → giá trên trang sản phẩm tăng đúng số tiền', { before, after, base: q.price, add });
    const sub = await page.eval(`(function () { addToCart(${JSON.stringify(q.id)}, ${JSON.stringify(s1)}, ${JSON.stringify(q.colors[0][0])}, 2); return subtotal(); })()`);
    t.ok(sub === (q.price + add) * 2, 'giỏ hàng tính theo giá của size đã chọn', { sub, want: (q.price + add) * 2 });
    errs('Trang sản phẩm có giá theo size');
    await page.eval(`localStorage.removeItem('dc_cart'); 1`);
    await api('/api/products/' + q.id, { method: 'PUT', body: { ...q, sizeAdd: null } });
  });

  if (env.aiField) {
    t.section('Bấm EN → hiện bản AI dịch');
    await t.run('EN', async () => {
      await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
      await page.goto(B + '/', { wait: 900 });
      const sel = JSON.stringify('[data-cms="' + env.aiField + '"]');
      const vi = await page.eval(`(document.querySelector(${sel}) || {}).textContent || ''`);
      await page.eval(`(() => { const b = [...document.querySelectorAll('button, a')].find(x => x.textContent.trim() === 'EN'); if (b) b.click(); return !!b; })()`);
      await sleep(500);
      const en = await page.eval(`(document.querySelector(${sel}) || {}).textContent || ''`);
      t.ok(/Khi tắt AI/.test(vi) && /^\s*\[EN\] Khi tắt AI\s*$/.test(en), 'tiếng Việt hiện chữ đã sửa; bấm EN hiện bản dịch', { vi, en });
      await page.eval(`localStorage.setItem('dc_lang','vi'); 1`);
      errs('Đổi sang tiếng Anh');
    });
  }

  t.section('Trang quản trị');
  await t.run('quản trị', async () => {
    await page.goto(B + '/admin', { wait: 800 });
    await page.eval(`localStorage.removeItem('dc_admin_token'); location.reload(); 1`);
    await sleep(1200);
    await page.eval(`(() => { const f = document.querySelector('form'); const set = (n, v) => { const el = f.querySelector('[name=' + n + ']') || f.querySelector('input[type=' + (n === 'email' ? 'email' : 'password') + ']'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('email', 'admin@dappercombat.com'); set('password', ${JSON.stringify(env.adminPassword)}); f.querySelector('[type=submit]').click(); return 1; })()`);
    const inApp = await page.until(`location.hash.length > 2 && !!document.querySelector('[data-nav]') && document.querySelector('[data-nav]').offsetParent !== null || document.querySelectorAll('[data-nav]').length > 3`, 8000);
    t.ok(inApp, 'đăng nhập trang quản trị');
    const routes = await page.eval(`[...new Set([...document.querySelectorAll('a[data-nav]')].map(a => a.getAttribute('href')))]`);
    t.ok(routes.length >= 10, 'menu quản trị có ' + routes.length + ' mục', routes);
    const bad = [];
    for (const r of routes) {
      await page.eval(`location.hash = ${JSON.stringify(r)}; 1`);
      await sleep(900);
      const st = await page.eval(`(() => { const m = document.querySelector('main') || document.getElementById('main'); return { len: m ? m.innerText.trim().length : 0, err: !!document.querySelector('.state--error, [data-error]') }; })()`);
      const e = page.takeErrors();
      if (st.len < 20 || e.length) bad.push({ route: r, len: st.len, errors: e });
    }
    t.ok(!bad.length, 'mọi màn hình quản trị mở được, không lỗi JavaScript', bad);
    const o = (await api('/api/orders'))[0];
    await page.eval(`location.hash = '#/orders/${o.id}'; 1`);
    const conf = await page.until(`document.body.textContent.includes('Xác nhận cho khách')`, 5000);   // innerText bị in hoa theo CSS
    t.ok(conf, 'chi tiết đơn hàng có mục "Xác nhận cho khách"');
    const pdfLink = await page.eval(`(() => { const a = [...document.querySelectorAll('[data-conf-box] a')].find(x => /PDF/.test(x.textContent)); return a ? a.getAttribute('href') : ''; })()`);
    t.ok(/\/phieu\/[\w-]+\?k=\w+&staff=1&pdf=1$/.test(pdfLink),'chi tiết đơn có nút "Tải phiếu PDF" (mở phiếu, tự tải file PDF, không tính lượt khách)', pdfLink);
    // đơn tạo tay chuyển khoản: mở chi tiết là thấy ngay mã đơn + mã QR cho khách quét (đầu bảng), bấm phóng to được
    const prod = (await api('/api/products')).find(x => x.stock > 5);
    const line = { id: prod.id, qty: 1, size: (prod.sizes || [])[0] || '', color: ((prod.colors || [])[0] || [])[0] || '' };
    const mo = await api('/api/admin/orders', { method: 'POST', body: { customer: { name: 'Khách quét QR', phone: '0912000555' }, items: [line], shipping: 0, pay: 'bank', ship: 'pickup', source: 'walkin', status: 'confirmed' } });
    await api('/api/cms', { method: 'PUT', body: { payment: { bankBin: '970436', bankAccount: '0123456789', bankHolder: 'DAPPER COMBAT' } } });
    await page.goto(B + '/admin?r=qr#/orders/' + mo.id, { wait: 600 });   // tải lại: đơn vừa tạo qua API chưa có trong danh sách đang mở
    const pq = await page.until(`(() => { const b = document.querySelector('[data-payqr-box]'); if (!b || !b.querySelector('.payqr__code')) return null; const im = b.querySelector('[data-payqr-img]');
      return { first: b === document.querySelector('.drawer__body').firstElementChild, code: b.querySelector('.payqr__code').textContent, amt: b.querySelector('.payqr__amt').textContent.replace(/\\D/g, ''), src: im ? im.getAttribute('src') : '', fail: !!b.querySelector('.payqr__fail') }; })()`, 6000);
    t.ok(pq && pq.first && pq.code === mo.code && pq.amt === String(mo.total) && (/^\/api\/slip\/DC-\d+\/qr\/[a-f0-9]+$/.test(pq.src) || pq.fail),
      'đơn tay chuyển khoản: đầu chi tiết đơn có mã đơn, số tiền, mã QR cho khách quét', { pq, code: mo.code, total: mo.total });
    await page.eval(`document.querySelector('[data-payqr-box] [data-action="payqr-zoom"].btn').click(); 1`);
    const zoom = await page.until(`(() => { const d = document.getElementById('payQrDlg'); return d && d.open ? d.querySelector('.pqz__code').textContent : ''; })()`, 3000);
    t.ok(zoom === mo.code, 'bấm "Phóng to cho khách quét" → mã QR + mã đơn hiện to', zoom);
    await page.eval(`document.querySelector('#payQrDlg [data-payqr-close]').click(); 1`);
    await api('/api/cms', { method: 'PUT', body: { payment: { bankBin: '', bankAccount: '', bankHolder: '' } } });
    const cash = await api('/api/admin/orders', { method: 'POST', body: { customer: { name: 'Khách tiền mặt', phone: '0912000556' }, items: [line], shipping: 0, pay: 'cash', ship: 'pickup', source: 'walkin', status: 'confirmed' } });
    await page.goto(B + '/admin?r=cash#/orders/' + cash.id, { wait: 600 });
    const pqCash = await page.until(`document.querySelector('.drawer__title') && document.querySelector('.drawer__title').textContent === ${JSON.stringify(cash.code)} && ((document.querySelector('[data-payqr-box]') || {}).textContent || '')`, 5000);
    t.ok(/không có mã QR/.test(pqCash || '') && /Chuyển khoản/.test(pqCash || ''), 'đơn tiền mặt: báo không có mã QR + cách đổi sang chuyển khoản', pqCash);
    // Mã CTV trong chi tiết đơn: CTV quên nhập mã → admin nhập mã, Kiểm tra, chọn cách áp, Áp mã → đơn có hoa hồng, tổng đơn giảm theo
    const cv0 = await api('/api/admin/ctv');
    await api('/api/admin/ctv', { method: 'PUT', body: { ...cv0, on: true, rules: (cv0.rules || []).filter(x => x.id !== prod.id).concat({ id: prod.id, off: 20000, comm: 15000 }),
      codes: (cv0.codes || []).filter(c => c.code !== 'QUENMA01').concat({ code: 'QUENMA01', name: 'CTV Quên Mã', phone: '0911000999', deals: [] }) } });
    const fixBox = await page.until(`(() => { const b = document.querySelector('[data-ctvfix] [data-ctv-code]'); if (!b) return ''; b.value = 'quenma01';
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 'ok'; })()`, 4000);
    const fixPv = await page.until(`(() => { const o = document.querySelector('[data-ctv-out] .ctvfix__pv'); return o && { txt: o.innerText.replace(/\s+/g, ' '), modes: [...o.querySelectorAll('input[name=ctvMode]')].map(i => i.value + (i.checked ? '*' : '')).join(),
      dirty: !!document.querySelector('#detailForm [data-ctv-code]') }; })()`, 5000);
    t.ok(fixBox === 'ok' && fixPv && /QUENMA01 · CTV Quên Mã/.test(fixPv.txt) && /20\.000/.test(fixPv.txt) && /15\.000/.test(fixPv.txt) && fixPv.modes === 'discount*,keep' && !fixPv.dirty,
      'chi tiết đơn: gõ mã CTV + Enter → xem trước khách giảm / hoa hồng, 2 cách áp (mặc định giảm cho khách); ô mã nằm ngoài form Xử lý', fixPv);
    await page.eval(`document.querySelector('[data-action="ctv-apply"]').click(); 1`);
    const fixDone = await page.until(`(() => { const b = document.querySelector('[data-ctvfix]'), t = document.querySelector('.totals'); return b && /Hoa hồng CTV/i.test(b.innerText) && t && { box: b.innerText.replace(/\s+/g, ' '), totals: t.innerText.replace(/\s+/g, ' '), rm: !!b.querySelector('[data-action="ctv-remove"]') }; })()`, 6000);
    const cashNow = (await api('/api/orders')).find(x => x.id === cash.id);
    t.ok(fixDone && /QUENMA01/.test(fixDone.box) && /CTV QUENMA01/.test(fixDone.totals) && fixDone.rm && cashNow.ctv && cashNow.ctv.comm === 15000 && cashNow.discount === 20000 && cashNow.total === cash.total - 20000,
      'bấm Áp mã → đơn ghi hoa hồng cho CTV, giảm giá theo mã, tổng đơn giảm; có nút gỡ mã', { fixDone, ctv: cashNow.ctv, total: cashNow.total });
    // chi hoa hồng ngay trên đơn: bật công tắc → chọn "CTV đã giữ lại khi chuyển tiền đơn" → Ghi → cần thu của đơn giảm đúng bằng hoa hồng
    await api('/api/orders/' + cash.id, { method: 'PUT', body: { paid: true, paidAmount: cashNow.total } });
    await page.goto(B + '/admin?r=ctvpay#/orders/' + cash.id, { wait: 600 });
    const payOpen = await page.until(`(() => { const c = document.querySelector('[data-ctvpay-on]'); if (!c || document.querySelector('.drawer__title').textContent !== ${JSON.stringify(cash.code)}) return ''; if (!c.checked) c.click();
      const f = document.querySelector('[data-ctvpay-form]'); return f && !f.hidden && { hint: document.querySelector('[data-ctvpay-in]').textContent, how: document.querySelector('input[name=ctvPayHow]:checked').value, amt: document.querySelector('input[name=ctvPayAmount]').value }; })()`, 6000);
    t.ok(payOpen && payOpen.how === 'in' && payOpen.amt === '15.000' && /Trừ thẳng vào đơn/.test(payOpen.hint) && /sẽ tự sửa thành/.test(payOpen.hint), 'chi tiết đơn: bật “Đã chi hoa hồng cho CTV” → ô số tiền điền sẵn hoa hồng, mặc định trừ thẳng vào đơn, báo trước số đã nhận sẽ sửa', payOpen);
    // bấm nút Lưu ở chân bảng (không bấm nút riêng của mục) → vẫn ghi phần đang nhập dở ở mục Mã CTV
    await page.eval(`document.querySelector('[form="detailForm"]').click(); 1`);
    const payDone = await page.until(`(() => { const d = document.querySelector('.ctvpay__done'), t = document.querySelector('.totals'); return d && t && { done: d.innerText.replace(/\s+/g, ' '), totals: t.innerText.replace(/\s+/g, ' '), paid: document.querySelector('input[name=paidAmount]').value,
      on: document.querySelector('[data-ctvpay-on]').checked, rm: !!document.querySelector('[data-action="ctv-remove"]'), hist: [...document.querySelectorAll('.timeline__status')].map(x => x.textContent).join('|') }; })()`, 6000);
    const cashPaid = (await api('/api/orders')).find(x => x.id === cash.id);
    t.ok(payDone && payDone.on && /đã trừ thẳng vào đơn/.test(payDone.done) && /CẦN THU/i.test(payDone.totals) && !payDone.rm && cashPaid.ctv.paidAt > 0 && cashPaid.ctv.inOrder && cashPaid.paidAmount === cashNow.total - 15000 && cashPaid.total === cashNow.total,
      'bấm Lưu ở chân bảng khi đang nhập mục Mã CTV → hoa hồng thành “đã chi”, bảng tiền có dòng trừ hoa hồng + Cần thu, số đã nhận giảm đúng bằng hoa hồng', { payDone, paidAmount: cashPaid.paidAmount, total: cashPaid.total });
    t.ok(/Hoa hồng CTV/.test(payDone.hist), 'lịch sử đơn hiện dòng “Hoa hồng CTV” (khoản vừa ghi chi)', payDone.hist);
    const listNet = await page.until(`(() => { const r = [...document.querySelectorAll('.tbl tbody tr')].find(x => x.textContent.includes(${JSON.stringify(cash.code)})); const c = r && r.querySelector('.c-money'); return c && c.querySelector('.c-money__sub') && { main: c.querySelector('strong').textContent.replace(/[^0-9]/g, ''), sub: c.querySelector('.c-money__sub').textContent }; })()`, 5000);
    t.ok(listNet && Number(listNet.main) === cashNow.total - 15000 && /HH CTV/.test(listNet.sub), 'danh sách đơn: cột Tổng hiện số shop thực thu (tổng đơn − hoa hồng CTV giữ lại), kèm dòng nhỏ giải thích', listNet);
    await page.eval(`document.querySelector('[form="detailForm"]').click(); 1`);
    const noNew = await page.until(`[...document.querySelectorAll('.toast, [class*=toast]')].map(x => x.textContent).find(x => /đã được lưu đầy đủ/.test(x)) || ''`, 4000);
    t.ok(!!noNew, 'bấm Lưu khi không còn gì dở → báo đơn đã được lưu đầy đủ (không phải báo lỗi)', noNew);
    errs('Mã QR cho khách quét trong chi tiết đơn');
    await page.eval(`location.hash = '#/fighters/vs01'; 1`);
    const fsec = await page.until(`document.querySelectorAll('[data-ff^="moves."]').length === 16 && [...document.querySelectorAll('.panel__title')].map(h => h.textContent.slice(0, 2)).join()`, 5000);
    t.ok(fsec && ['A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3'].every(k => fsec.includes(k)), 'hồ sơ võ sĩ trong admin: đủ mục A1–A5, B1–B3 (khớp phiếu giấy), 8 ô chiêu P Q W E R', fsec);
    await page.eval(`location.hash = '#/rank-events/sk07'; 1`);
    const pred = await page.until(`document.querySelectorAll('.rk-pred').length`, 5000);
    t.ok(pred === 6, 'xếp trận trong admin: trận chưa đấu hiện kèo dự đoán', pred);
    await page.eval(`location.hash = '#/launch'; 1`);
    const lc = await page.until(`document.querySelectorAll('.lc-item').length >= 15 && document.querySelectorAll('[data-lc-done]').length`, 6000);
    t.ok(lc === 2, 'màn "Chuẩn bị chạy thật": đủ mục, 2 mục tự đánh dấu', lc);
    const specs = {};
    // chờ đủ số khung (trang vừa tải lại → nội dung website còn đang tải, đếm sớm sẽ thiếu)
    for (const [rt, sel, min] of [['#/products/p1', '.pimg', 2], ['#/fighters/vs01', '[data-rk-img]', 1], ['#/cms-media', '.mspec', 10]]) {
      await page.eval(`location.hash = ${JSON.stringify(rt)}; 1`);
      specs[rt] = await page.until(`document.querySelector(${JSON.stringify(sel)}) && document.querySelectorAll('.mspec').length >= ${min} && document.querySelectorAll('.mspec').length`, 6000)
        || await page.eval(`document.querySelectorAll('.mspec').length`);
    }
    t.ok(specs['#/products/p1'] >= 2 && specs['#/fighters/vs01'] >= 1 && specs['#/cms-media'] >= 10, 'khung "Yêu cầu file" (kích thước, độ nét, dung lượng) dưới chỗ tải ảnh / video', specs);
    // Sản phẩm → Thông tin bán hàng → "Giá theo size": mỗi size một ô cộng thêm, hiện giá khách trả; đổi danh sách size → ô đổi theo
    await page.eval(`location.hash = '#/products/p1'; 1`);
    const szp = await page.until(`document.querySelectorAll('[data-szp-size]').length >= 2 && (function () {
      const f = document.getElementById('productForm'), i = f.querySelectorAll('[data-szp-size]')[1], price = Number(f.elements.namedItem('price').value);
      i.value = '150000'; i.dispatchEvent(new Event('input', { bubbles: true }));
      const eq = f.querySelectorAll('[data-szp-eq]')[1].textContent.replace(/\\D/g, '');
      const sz = f.elements.namedItem('sizes'); sz.value = 'A, B, C, D'; sz.dispatchEvent(new Event('input', { bubbles: true }));
      return { n: f.querySelectorAll('[data-szp-size]').length, ok: Number(eq) === price + 150000 };
    })()`, 6000);
    t.ok(szp && szp.ok && szp.n === 4, 'admin: ô "Giá theo size" cộng thêm → hiện đúng giá khách trả; đổi danh sách size → ô đổi theo', szp);
    // bật "Tồn kho theo size / màu" → ô "Tồn kho" khóa (tự cộng); bấm vào ô → sang tab "Size, màu & tồn kho", con trỏ ở ô đầu bảng
    const sgo = await page.eval(`(function () {
      const f = document.getElementById('productForm'), on = f.querySelector('[data-vs-on]');
      if (!on.checked) on.click();
      const st = f.elements.namedItem('stock'), go = !!f.querySelector('[data-stock-go]');
      st.click();
      const panel = f.querySelector('[data-ppanel="variants"]'), a = document.activeElement;
      return { ro: st.readOnly, go, shown: !!panel && !panel.hidden, focus: !!(a && a.matches('[data-vs-key]')) };
    })()`);
    t.ok(sgo && sgo.ro && sgo.go && sgo.shown && sgo.focus, 'admin: ô "Tồn kho" đang tự cộng theo size / màu → bấm vào là sang tab "Size, màu & tồn kho", con trỏ ở ô nhập đầu tiên', sgo);
    // rời bảng chi tiết không lưu: hộp "Bỏ thay đổi chưa lưu?" → đồng ý
    await page.eval(`location.hash = '#/dashboard'; 1`);
    await page.until(`(function () { const d = [...document.querySelectorAll('dialog')].find(x => x.open); if (d) { d.close('ok'); return false; } return !document.getElementById('productForm'); })()`, 4000);
    // Mã CTV: nút "Cho CTV dùng mã cho đơn của chính mình" + ô "tối đa … lần" phải LƯU được từ giao diện (đổi → nút Lưu sáng → máy chủ nhận)
    const ctvWas = await api('/api/admin/ctv');
    await page.eval(`location.hash = '#/ctv'; 1`);
    const sm = await page.until(`document.querySelector('[data-ctv-g="selfMax"]') && (function () {
      const i = document.querySelector('[data-ctv-g="selfMax"]'), was = i.value; i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true }));
      const b = document.querySelector('[data-ctv-save]'), en = !b.disabled; b.click(); return { was, en };
    })()`, 6000);
    await page.until(`document.querySelector('[data-ctv-save]') && document.querySelector('[data-ctv-save]').disabled`, 5000);
    const ctv1 = await api('/api/admin/ctv');
    await page.eval(`document.querySelector('[data-ctv-g="selfOk"]').click(); 1`);
    await page.until(`!document.querySelector('[data-ctv-g="selfMax"]') && !document.querySelector('[data-ctv-save]').disabled && (document.querySelector('[data-ctv-save]').click(), true)`, 5000);
    await page.until(`document.querySelector('[data-ctv-save]') && document.querySelector('[data-ctv-save]').disabled`, 5000);
    const ctv2 = await api('/api/admin/ctv');
    t.ok(sm && sm.was === '1' && sm.en && ctv1.selfMax === 3 && ctv1.selfOk === true && ctv2.selfOk === false,
      'admin Mã CTV: mặc định CTV tự mua 1 lần; sửa "tối đa … lần" và tắt nút → bấm Lưu là máy chủ nhận', { sm, selfMax: ctv1.selfMax, selfOk: ctv2.selfOk });
    await api('/api/admin/ctv', { method: 'PUT', body: ctvWas });
    // bảng Đối soát hoa hồng (cuối tháng): 4 ô tổng, mỗi CTV một dòng (cần chuyển ngay · chưa tới hạn · đã chi · phát sinh · STK), đổi kỳ được
    // (máy thử đặt "hôm nay" của máy chủ bằng DC_TODAY, còn đơn thử đặt theo giờ thật → chọn đúng tháng của đơn rồi mới xem dòng)
    const ymNow = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7), ymSrv = (await api('/api/admin/ctv')).today.slice(0, 7);
    await page.goto(B + '/admin?r=recon#/ctv', { wait: 600 });
    const recDef = await page.until(`(() => { const s = document.querySelector('[data-ctv-recon] [data-ctv-month]'); if (!s) return ''; const v = s.value; s.value = ${JSON.stringify(ymNow)}; s.dispatchEvent(new Event('change', { bubbles: true })); return v; })()`, 7000);
    const rec = await page.until(`(() => { const b = document.querySelector('[data-ctv-recon]'); if (!b || !b.querySelector('.ctv-recon__tb tbody tr')) return ''; const sel = b.querySelector('[data-ctv-month]'); if (sel.value !== ${JSON.stringify(ymNow)}) return '';
      return { tiles: [...b.querySelectorAll('.ctv-recon__tiles .ctv-tile small')].map(x => x.textContent), row: [...b.querySelectorAll('.ctv-recon__tb tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ')).find(x => /QUENMA01/.test(x)) || '',
        heads: [...b.querySelectorAll('.ctv-recon__tb thead th')].map(x => x.textContent).join('|'), opts: [...sel.options].map(o => o.value), cur: sel.value, pay: !!b.querySelector('[data-ctv-payrow]'), csv: !b.querySelector('[data-ctv-recon-csv]').disabled, over: document.documentElement.scrollWidth > innerWidth }; })()`, 7000);
    t.ok(rec && rec.tiles.length === 4 && /cần chuyển ngay/.test(rec.tiles[0]) && /chưa tới hạn/.test(rec.tiles[1]) && /Đã chi/.test(rec.tiles[2]) && /phát sinh/.test(rec.tiles[3]) && rec.heads === 'CTV|Cần chuyển ngay|Chưa tới hạn|Đã chi|Phát sinh|Chuyển tới|' &&
      /15\.000/.test(rec.row) && /CTV tự giữ lại/.test(rec.row) && recDef === ymSrv && rec.opts.includes(ymNow) && rec.opts.includes('') && rec.pay && rec.csv && !rec.over,
      'admin Mã CTV: bảng Đối soát hoa hồng có 4 ô tổng + dòng từng CTV (khoản CTV tự giữ lại nằm ở cột Đã chi), mặc định kỳ tháng này', rec);
    await page.eval(`(() => { const s = document.querySelector('[data-ctv-month]'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); })(); 1`);
    const recAll = await page.until(`(() => { const b = document.querySelector('[data-ctv-recon]'), s = b && b.querySelector('[data-ctv-month]'); return s && s.value === '' && [...b.querySelectorAll('.ctv-recon__tiles .ctv-tile small')].map(x => x.textContent).join('|'); })()`, 4000);
    t.ok(/từ trước đến nay/.test(recAll || ''), 'đổi kỳ sang “Từ trước đến nay” → ô Đã chi / Phát sinh tính toàn bộ', recAll);
    // Trang Hợp tác: chọn ảnh tách nền + sửa chữ + thêm dòng trong admin → Lưu → trang và tab đỏ đổi theo, nền trong suốt còn nguyên
    await page.eval(`location.hash = '#/partner'; 1`);
    await page.until(`!!document.querySelector('[data-pt-photo]')`, 6000);
    await page.eval(`(async () => {
      const c = document.createElement('canvas'); c.width = 1400; c.height = 1900; const x = c.getContext('2d'); x.fillStyle = '#3a6'; x.fillRect(400, 300, 600, 1600);
      const dt = new DataTransfer(); dt.items.add(new File([await new Promise(ok => c.toBlob(ok, 'image/png'))], 'duy.png', { type: 'image/png' }));
      const i = document.querySelector('[data-pt-photo]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); return 1;
    })()`);
    const ptImg = await page.until(`(document.querySelector('.pt-a-card img') || {}).src`, 8000);
    const ptSaved = await page.eval(`(() => {
      const set = (p, v) => { const el = document.querySelector('[data-pt="' + p + '"]'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('title2.vi', 'cùng tụi mình'); set('title2.en', 'with the team'); set('nick', 'Duy Thử');
      document.querySelector('[data-pl-add="faq.items|qa"]').click(); set('faq.items.7.q.vi', 'Câu hỏi thử?'); set('faq.items.7.a.vi', 'Trả lời thử.'); set('plans.a.stats.0.n.vi', '0 đồng');
      document.querySelector('[data-pt-add]').click(); set('ways.rows.7.k.vi', 'Hỗ trợ'); set('ways.rows.7.a.vi', 'Ảnh, video có sẵn'); set('ways.rows.7.b.vi', 'Bảng hiệu, tờ rơi');
      const b = document.querySelector('[data-pt-save]'), en = !b.disabled; b.click(); return { en, plate: document.querySelector('[data-pt-plate]').textContent };
    })()`);
    await page.until(`document.querySelector('[data-pt-save]') && document.querySelector('[data-pt-save]').disabled`, 5000);
    const ptNow = await api('/api/admin/partner');
    t.ok(ptImg && /\/assets\/uploads\/\w+\.webp$/.test(ptImg) && ptSaved.en && /Duy Thử/.test(ptSaved.plate) && ptImg.endsWith(ptNow.photo) && ptNow.ways.rows.length === 8 && ptNow.title2.vi === 'cùng tụi mình' && ptNow.faq.items.length === 8 && ptNow.plans.a.stats[0].n.vi === '0 đồng',
      'admin Trang Hợp tác: chọn ảnh, sửa chữ, thêm dòng → bấm Lưu là máy chủ nhận', { ptImg, ptSaved, photo: ptNow.photo, rows: ptNow.ways.rows.length });
    const p2 = await browser.newPage();
    await p2.viewport(1366); await p2.goto(B + '/hop-tac', { wait: 1200 });
    const ptWeb = await p2.eval(`(() => { const i = document.querySelector('.ht-pic img'), c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 4, 4);
      return { w: i.naturalWidth, alpha: x.getImageData(0, 0, 1, 1).data[3], tab: document.querySelector('.npt-tx').textContent, rows: document.querySelectorAll('.ht-tape tbody tr').length, over: document.documentElement.scrollWidth > innerWidth,
        tops: ['.ht-stats', '.ht-plan-body', '.ht-plan-foot'].map(q => [...document.querySelectorAll('.ht-plan ' + q)].map(e => Math.round(e.getBoundingClientRect().top))), stat: document.querySelector('.ht-plan--a .ht-stats b').textContent,
        faq: document.querySelectorAll('.ht-q').length, h3: getComputedStyle(document.querySelector('.ht-plan--b h3')).color }; })()`);
    // nút trên thanh menu kiểu "chữ lật": ở trang khác thì lật sang tên hai hình thức, bề rộng nút không đổi khi lật; ở chính trang Hợp tác thì đứng yên
    const p3 = await browser.newPage();
    await p3.viewport(1366); await p3.goto(B + '/kien-thuc', { wait: 1200 });
    const flip = await p3.eval(`(() => { const n = document.querySelector('.npt'), rows = [...n.querySelectorAll('.npt-tx')], vis = rows.filter(e => e.offsetParent), w0 = n.getBoundingClientRect().width;
      vis.forEach(e => e.getAnimations().forEach(a => { a.pause(); a.currentTime = 4200; }));
      const box = n.getBoundingClientRect(), seen = vis.find(e => { const r = e.getBoundingClientRect(); return Math.abs(r.top - box.top) < 2; });
      return { flip: n.classList.contains('npt-flip'), label: n.getAttribute('aria-label'), rows: rows.map(e => e.textContent), anim: getComputedStyle(vis[0]).animationName, seen: seen && seen.textContent,
        same: n.getBoundingClientRect().width === w0, fits: vis.every(e => e.scrollWidth <= e.clientWidth), over: document.documentElement.scrollWidth > innerWidth, navH: document.querySelector('.pg-nav').offsetHeight }; })()`);
    const still = await p2.eval(`(() => { const n = document.querySelector('.npt'); return { flip: n.classList.contains('npt-flip'), rows: n.querySelectorAll('.npt-tx').length, cur: n.getAttribute('aria-current') }; })()`);
    t.ok(flip.flip && flip.label === 'Hợp tác cùng tụi mình' && flip.rows.length === 4 && flip.rows[1] === 'Cộng tác viên· Đại lý' && flip.rows[2] === 'Đại lý' && flip.rows[3] === flip.rows[0] && flip.anim === 'npt-roll3' && flip.seen === 'Cộng tác viên· Đại lý' && flip.same && flip.fits && !flip.over && flip.navH < 80,
      'nút Hợp tác trên thanh menu: chữ tự lật sang tên hai hình thức, bề rộng nút giữ nguyên, thanh menu không xuống dòng', flip);
    t.ok(!still.flip && still.rows === 1 && still.cur === 'page', 'đang ở trang Hợp tác → nút đứng yên, không lật', still);
    await p3.close();
    t.ok(ptWeb.tops.every(x => x.length === 2 && x[0] === x[1]) && ptWeb.stat === '0 đồng' && ptWeb.faq === 8 && ptWeb.h3 === 'rgb(255, 255, 255)',
      'trang /hop-tac: hai thẻ chương trình thẳng hàng từng khối (con số, quyền lợi, nút), hiện con số và câu hỏi vừa lưu', ptWeb);
    t.ok(ptWeb.w === 1000 && ptWeb.alpha < 20 && ptWeb.tab === 'Hợp táccùng tụi mình' && ptWeb.rows === 8 && !ptWeb.over, 'trang /hop-tac và tab đỏ hiện đúng nội dung vừa lưu; ảnh tách nền giữ nền trong suốt', ptWeb);
    await api('/api/admin/partner', { method: 'PUT', body: { ...ptNow, on: false } });
    await p2.goto(B + '/khoa-hoc', { wait: 1000 });
    t.ok(await p2.eval(`!document.querySelector('.npt, .mn-partner')`), 'tắt trang Hợp tác trong admin → tab đỏ biến mất khỏi thanh menu');
    await p2.close();
    await api('/api/admin/partner/reset', { method: 'POST', body: {} });
    await page.eval(`location.hash = '#/dashboard'; 1`);
    await sleep(300);
    const shrink = await page.eval(`(async () => {
      const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const x = c.getContext('2d');
      const d = x.createImageData(4000, 3000); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.random() * 255; d.data[i + 1] = (i >> 12) & 255; d.data[i + 2] = 120; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0);
      const f = new File([await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95))], 'a.jpg', { type: 'image/jpeg' });
      const r = await DCAdmin.media.prep(f, { kind: 'image', w: 1600, h: 2000, maxKB: 400 });
      let vid = '';
      try { await DCAdmin.media.prep(new File([new Uint8Array(6 * 1024 * 1024)], 'v.mp4', { type: 'video/mp4' }), { kind: 'video', w: 1920, h: 1080, maxKB: 5000 }); } catch (e) { vid = e.message; }
      return { kb: Math.round(r.file.size / 1024), before: Math.round(f.size / 1024), vid };
    })()`);
    t.ok(shrink.before > 2000 && shrink.kb <= 400, 'ảnh điện thoại 4000 × 3000 tự nén còn ' + shrink.kb + ' KB (từ ' + shrink.before + ' KB)', shrink);
    t.ok(/5 MB/.test(shrink.vid), 'video 6 MB bị từ chối, kèm cách xuất lại', shrink.vid);
    await page.eval(`location.hash = '#/dashboard'; 1`);
    await sleep(600);
    for (const w of [375, 820]) {
      await page.viewport(w); await sleep(400);
      const sw = await page.eval('document.documentElement.scrollWidth - innerWidth');
      t.ok(sw <= 1, 'quản trị không tràn ngang ở ' + w + 'px', sw);
    }
    await page.viewport(1366);
    errs('Trang quản trị');
  });

  await page.close();
};
