/*
 * Kiểm tra trang Hợp tác với chúng tôi (/hop-tac): /admin → Trang Hợp tác
 *   sửa ảnh, liên hệ, chữ, bảng so sánh; chữ trên tab đỏ đổi theo (window.__CMS.pt); tắt → tab + trang + sitemap đều ẩn; khôi phục mẫu; sao lưu.
 * Chạy sau api.test.js (dùng phiên quản trị env.adminToken).
 */
module.exports = async function partnerTests(env, t) {
  const B = env.base;
  const req = async (url, o = {}) => {
    const r = await fetch(B + url, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', ...(o.tok !== false ? { Authorization: 'Bearer ' + env.adminToken } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* không phải JSON */ }
    return { s: r.status, j, t: text };
  };
  const put = body => req('/api/admin/partner', { method: 'PUT', body });
  const html = async u => (await req(u, { tok: false })).t;
  const pt = async () => JSON.parse(/"pt":(\{.*?\}),"cx"/.exec(await html('/assets/data/cms.js'))[1]);

  t.section('Trang Hợp tác với chúng tôi (/admin → Trang Hợp tác)');
  await t.run('trang Hợp tác', async () => {
    let r = await req('/api/admin/partner', { tok: false });
    t.ok(r.s === 401 && (await req('/api/admin/partner', { method: 'PUT', body: {}, tok: false })).s === 401, 'chưa đăng nhập → không xem / sửa được', r.s);
    r = await req('/api/admin/partner');
    const d = r.j;
    t.ok(r.s === 200 && d.on === true && d.name === 'Andiez Tran' && d.nick === 'Duy' && d.ways.rows.length === 7 && !/\d{3}\.000|\d+k\b/.test(JSON.stringify(d.ways)), 'mặc định: Andiez Tran (Duy), bảng so sánh 7 dòng, không ghi giá nhập hay mức hoa hồng', d.ways.rows.length);
    let h = await html('/hop-tac');
    t.ok(/tel:\+84907766775/.test(h) && h.includes('https://zalo.me/0907766775') && /class="ht-ph"/.test(h), 'trang có nút gọi, nút Zalo (theo số điện thoại); chưa có ảnh → hiện logo');
    t.ok((h.match(/property="og:image"/g) || []).length === 1 && /og:image" content="https?:/.test(h), 'có ảnh khi chia sẻ link (Facebook, Zalo)');

    const brand = (await req('/api/settings')).j.brand.logo;
    await req('/api/settings', { method: 'PUT', body: { brand: { logo: '/assets/uploads/logo-thu.webp' } } });
    t.ok(/class="ht-ph"><img src="\/assets\/uploads\/logo-thu\.webp"/.test(await html('/hop-tac')), 'đã tải logo riêng ở Thiết lập → khung chờ ảnh hiện đúng logo đó');
    await req('/api/settings', { method: 'PUT', body: { brand: { logo: brand || '' } } });

    const n = JSON.parse(JSON.stringify(d));
    Object.assign(n, { photo: '/assets/uploads/anh-thu.webp', name: 'Trần <b>Thử</b>', nick: '', phone: '0911 222 333', zalo: 'zalo.me/dapperthu' });
    n.title2 = { vi: 'cùng Dapper', en: 'with Dapper' };
    n.ways.a = { vi: 'Người bán hàng', en: d.ways.a.en };                       // đổi tiếng Việt, quên sửa tiếng Anh
    n.ways.rows = [{ k: { vi: 'Dòng mới' }, a: { vi: 'A "một"' }, b: { vi: 'B & hai' } }, { k: {}, a: {}, b: {} }, d.ways.rows[0]];
    r = await put(n);
    t.ok(r.s === 200 && r.j.name === 'Trần b Thử /b' && r.j.zalo === 'https://zalo.me/dapperthu' && r.j.ways.rows.length === 2 && r.j.ways.a.en === '', 'lưu: bỏ dấu < >, link Zalo tự thêm https, bỏ dòng trống, tiếng Anh cũ của chữ vừa đổi được xóa', r.j);
    h = await html('/hop-tac');
    t.ok(h.includes('src="/assets/uploads/anh-thu.webp"') && /tel:0911222333/.test(h) && !/907766775/.test(h) && h.includes('https://zalo.me/dapperthu') && h.includes('Dòng mới') && h.includes('A &quot;một&quot;') && h.includes('B &amp; hai') && !h.includes('Đơn đầu từ 10 Kuki'),
      'trang hiện ảnh, số, Zalo, dòng so sánh mới ngay sau khi lưu');
    t.ok(/<title>[^<]*Hợp tác cùng Dapper/.test(h), 'tiêu đề trang (Google) đổi theo', (/<title>[^<]*/.exec(h) || [])[0]);
    let nav = await pt();
    t.ok(nav.on === true && nav.b[0] === 'cùng Dapper' && nav.b[1] === 'with Dapper' && nav.who === 'Trần b Thử /b', 'chữ trên tab đỏ lấy theo tiêu đề trang', nav);

    r = await put({ ...n, phone: 'gọi Duy nhé' });
    t.ok(r.s === 400 && /Số điện thoại/.test(r.j.error), 'số điện thoại sai → báo lỗi, không lưu', r.j);
    r = await put({ ...n, zalo: 'https://trang-la.com/zalo.me/1' });
    t.ok(r.s === 400 && /Zalo/.test(r.j.error), 'link không phải zalo.me → báo lỗi', r.j);
    r = await put({ ...n, photo: 'javascript:alert(1)' });
    t.ok(r.s === 200 && r.j.photo === '', 'ảnh không phải file trên web → bỏ', r.j.photo);
    r = await put({ ...n, ways: { ...n.ways, on: false } });
    t.ok(r.s === 200 && !(await html('/hop-tac')).includes('ht-tape'), 'tắt bảng so sánh → trang bỏ phần bảng');

    r = await put({ ...n, on: false });
    const off = await req('/hop-tac', { tok: false });
    nav = await pt();
    t.ok(r.s === 200 && off.s === 404 && nav.on === false && !(await html('/sitemap.xml')).includes('/hop-tac<') && !(await html('/llms.txt')).includes('/hop-tac'), 'tắt trang → /hop-tac báo 404, tab ẩn, bỏ khỏi sitemap và llms.txt', { s: off.s, nav });
    r = await req('/api/backup');
    t.ok(r.s === 200 && r.j.files['partner.json'] && r.j.files['partner.json'].on === false, 'bản sao lưu có nội dung trang Hợp tác');

    r = await req('/api/admin/partner/reset', { method: 'POST', body: {} });
    t.ok(r.s === 200 && r.j.on === true && r.j.phone === '+84 907 766 775' && (await req('/hop-tac', { tok: false })).s === 200 && (await html('/sitemap.xml')).includes('/hop-tac<') && (await html('/llms.txt')).includes('/hop-tac'), 'khôi phục mẫu → trang hiện lại như ban đầu', r.j);
    // giao diện trang trọng: không còn dây đài / găng; lời văn mẫu cũ (thân mật) đã lưu tự đổi sang lời văn mới, chữ tự viết giữ nguyên
    const d0 = r.j, oldLead = 'Bạn có khách, có phòng tập hay chỉ mới muốn thử bán? Nhắn thẳng cho Duy, hai bên cùng tính cách làm hợp với bạn.';
    r = await put({ ...d0, lead: { vi: oldLead, en: 'old' }, touch: { title: { vi: 'Chạm găng nhé?' }, sub: { vi: 'Câu tự viết của chủ web' } } });
    const h2 = await html('/hop-tac'), g = (await req('/api/admin/partner')).j;
    t.ok(g.lead.vi === d0.lead.vi && g.lead.vi !== oldLead && g.touch.title.vi === 'Liên hệ hợp tác' && g.touch.sub.vi === 'Câu tự viết của chủ web' && !h2.includes('Nhắn thẳng cho Duy') && !h2.includes('Chạm găng') && h2.includes('Câu tự viết của chủ web'),
      'lời văn mẫu cũ (thân mật) tự đổi sang lời văn trang trọng; câu chủ web tự viết giữ nguyên', { lead: g.lead.vi, title: g.touch.title.vi });
    t.ok(!/ht-ropes|ht-glove|ht-post|ht-spark/.test(h2) && h2.includes('class="ht-eyebrow"') && h2.includes('class="ht-card"') && /<th scope="row">/.test(h2), 'trang dựng theo bố cục trang trọng (nhãn, bảng, khối liên hệ; không còn dây đài, găng)');
    // bảng so sánh mẫu cũ (4 dòng) đã lưu → tự thay bằng bảng mẫu hiện tại (7 dòng, cân bằng hai bên); bảng đã sửa 1 ô thì giữ nguyên
    const two = (vi) => ({ vi }), oldRows = [
      { k: two('Phù hợp với'), a: two('Cá nhân, học viên, huấn luyện viên, nhà sáng tạo nội dung'), b: two('Cửa hàng, phòng tập, câu lạc bộ có lượng khách ổn định') },
      { k: two('Vốn đầu tư'), a: two('Không yêu cầu vốn'), b: two('Đơn đầu tiên từ 10 Kuki, được chọn nhiều loại và màu') },
      { k: two('Hàng hóa'), a: two('Dapper lưu kho và giao hàng đến khách'), b: two('Đại lý nhập hàng, bán tại cửa hàng và trực tuyến') },
      { k: two('Quyền lợi'), a: two('Hoa hồng cố định trên mỗi sản phẩm'), b: two('Giá sỉ, chiết khấu theo sản lượng và thưởng doanh số') }];
    await put({ ...d0, ways: { ...d0.ways, rows: oldRows } });
    let g2 = (await req('/api/admin/partner')).j;
    t.ok(g2.ways.rows.length === 7 && g2.ways.rows[5].k.vi === 'Thanh toán' && /70%/.test(g2.ways.rows[5].b.vi) && /5 ngày làm việc/.test(g2.ways.rows[5].a.vi), 'bảng so sánh mẫu cũ → tự đổi sang bảng 7 dòng lấy từ 2 chính sách', g2.ways.rows.map(x => x.k.vi));
    oldRows[1].a = two('Không cần bỏ vốn (tự sửa)');
    await put({ ...d0, ways: { ...d0.ways, rows: oldRows } });
    g2 = (await req('/api/admin/partner')).j;
    t.ok(g2.ways.rows.length === 4 && g2.ways.rows[1].a.vi === 'Không cần bỏ vốn (tự sửa)', 'bảng chủ web đã tự sửa → giữ nguyên', g2.ways.rows.length);
    await req('/api/admin/partner/reset', { method: 'POST', body: {} });
  });
};
