/*
 * Kiểm tra tính năng vận hành (Đợt 3): nhận tiền, sửa đơn, tạo đơn tay, sửa đăng ký, hội viên,
 * tài khoản nhân viên + phân quyền, mã giảm giá có điều kiện, tồn kho theo size × màu, sao lưu / khôi phục.
 * Chạy sau api.test.js (dùng phiên quản trị env.adminToken).
 */
const fs = require('fs');

module.exports = async function opsTests(env, t) {
  const B = env.base;
  let ip = 0;
  const req = async (url, o = {}) => {
    const r = await fetch(B + url, {
      method: o.method || 'GET',
      // mỗi lượt gọi một IP giả (máy chủ tin X-Forwarded-For từ chính máy) → không vướng giới hạn chống spam
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.1.' + (++ip >> 8 & 255) + '.' + (ip & 255), ...(o.tok !== false ? { Authorization: 'Bearer ' + (o.tok || env.adminToken) } : {}) },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* không phải JSON */ }
    return { s: r.status, j, t: text };
  };
  const pub = (url, body) => req(url, { method: 'POST', body, tok: false });
  const prods = (await req('/api/admin/products')).j;
  const p = prods.find(x => x.stock >= 10 && x.visible !== false) || prods[0];
  const line = (qty, prod = p, si = 0, ci = 0) => ({ id: prod.id, size: prod.sizes[si], color: prod.colors[ci][0], qty });
  const cust = { name: 'Khách Vận Hành', phone: '0933222111', address: '9 Nguyễn Huệ, Bến Nghé', city: 'TP. Hồ Chí Minh' };
  const stockOf = async id => (await req('/api/admin/products')).j.find(x => x.id === id).stock;

  t.section('Đã nhận tiền & doanh thu');
  await t.run('nhận tiền', async () => {
    let r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std' });
    const oid = r.j.id;
    r = await req('/api/orders/' + oid, { method: 'PUT', body: { paid: true, paidNote: 'Đã thấy tiền trong sao kê' } });
    t.ok(r.s === 200 && r.j.paid === true && r.j.paidAmount === r.j.total && r.j.paidBy, 'bật "Đã nhận tiền" → ghi số tiền = tổng đơn + người ghi', r.j);
    const st = (await req('/api/stats')).j;
    t.ok(st.money && st.money.collected >= r.j.total, 'Tổng quan: "Đã thu" có tiền của đơn vừa nhận', st.money);
    // "Đã hoàn tiền cho khách": bằng chứng khách chuyển thật + hoàn thật; trừ khỏi "Đã thu" và sổ kế toán
    const paidO = r.j, half = Math.round(paidO.total / 2);
    const dToday = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const rep0 = (await req('/api/admin/books/report?from=' + dToday + '&to=' + dToday)).j;
    let x = await req('/api/orders/' + oid, { method: 'PUT', body: { refunded: true, refundAmount: paidO.total + 1000 } });
    t.ok(x.s === 400 && /lớn hơn số đã nhận/.test(x.j.error), 'hoàn tiền nhiều hơn số đã nhận → báo lỗi', x.j);
    x = await req('/api/orders/' + oid, { method: 'PUT', body: { refunded: true, refundAmount: half, refundNote: 'VCB hoàn · mã GD 654321' } });
    t.ok(x.s === 200 && x.j.refunded === true && x.j.refundAmount === half && x.j.refundAt > 0 && x.j.refundBy && x.j.refundNote === 'VCB hoàn · mã GD 654321' && x.j.paid === true && x.j.paidAmount === paidO.total
      && x.j.history.some(h => h.refund === true && h.amount === half), 'bật "Đã hoàn tiền cho khách" → lưu số tiền hoàn, lúc hoàn, người ghi, mã GD; vẫn giữ "Đã nhận tiền"', x.j);
    const st2 = (await req('/api/stats')).j;
    t.ok(st2.money.collected === st.money.collected - half && st2.money.orders.collected30 === st.money.orders.collected30 - half, 'Tổng quan: "Đã thu" trừ số đã hoàn', [st.money.collected, st2.money.collected]);
    const rep1 = (await req('/api/admin/books/report?from=' + dToday + '&to=' + dToday)).j;
    t.ok(rep1.totals.revenue === rep0.totals.revenue - half && rep1.journal.some(j => j.type === 'refund' && j.outAmt === half && j.ref === oid), 'sổ kế toán: dòng "Hoàn tiền khách" giảm doanh thu đúng số đã hoàn', { before: rep0.totals.revenue, after: rep1.totals.revenue });
    x = await req('/api/orders/' + oid, { method: 'PUT', body: { paid: false } });
    t.ok(x.s === 400 && /hoàn tiền/.test(x.j.error), 'đang ghi đã hoàn tiền → không cho bỏ "Đã nhận tiền"', x.j);
    x = await req('/api/orders/' + oid, { method: 'PUT', body: { refunded: false } });
    t.ok(x.s === 200 && !x.j.refunded && x.j.refundAmount === undefined && x.j.history.some(h => h.refund === false), 'tắt "Đã hoàn tiền" → bỏ ghi nhận, có dòng trong lịch sử', x.j);
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std' });
    x = await req('/api/orders/' + r.j.id, { method: 'PUT', body: { refunded: true, refundAmount: 1000 } });
    t.ok(x.s === 400 && /Đã nhận tiền/.test(x.j.error), 'chưa ghi "Đã nhận tiền" → không ghi được hoàn tiền', x.j);
    x = await req('/api/orders/' + r.j.id, { method: 'PUT', body: { paid: true, paidAmount: 500000, refunded: true, refundAmount: 500000, status: 'cancelled' } });
    t.ok(x.s === 200 && x.j.paid && x.j.refunded && x.j.refundAmount === 500000 && x.j.status === 'cancelled', 'một lần lưu: đã nhận tiền + đã hoàn + hủy đơn', x.j);
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'cod', ship: 'std' });
    t.ok(r.s === 201, 'đặt hàng trên web chọn COD (thanh toán khi nhận hàng) → nhận đơn', r.j);
    const codId = r.j.id;
    r = await req('/api/orders/' + codId, { method: 'PUT', body: { status: 'done' } });
    t.ok(r.s === 200 && r.j.paid === true && r.j.paidAmount === r.j.total, 'đơn COD chuyển Hoàn tất → tự ghi đã nhận tiền', r.j);
    // địa chỉ 2 hệ: chọn địa chỉ cũ → máy chủ đổi sang phường / tỉnh mới, giữ chữ cũ
    r = await pub('/api/orders', { customer: { ...cust, city: 'gõ bậy', ward: 'gõ bậy', addrType: 'old', oldWard: '26740' }, items: [line(1)], pay: 'bank', ship: 'std' });
    const ao = r.j.id && (await req('/api/orders')).j.find(o => o.id === r.j.id);
    t.ok(r.s === 201 && ao && ao.customer.city === 'TP. Hồ Chí Minh' && ao.customer.ward === 'Phường Sài Gòn' && /Bến Nghé, Quận 1/.test(ao.customer.addrOld), 'địa chỉ cũ (Bến Nghé, Q.1) → đơn ghi Phường Sài Gòn, TP. Hồ Chí Minh + địa chỉ cũ', ao && ao.customer);
    t.ok(ao && ao.vatRate > 0 && ao.vat === Math.round(ao.total * ao.vatRate / (100 + ao.vatRate)), 'đơn ghi thuế suất + tiền VAT tách từ tổng (giá đã gồm VAT)', ao && [ao.total, ao.vatRate, ao.vat]);
    r = await pub('/api/orders', { customer: { ...cust, addrType: 'old', oldWard: '99999999' }, items: [line(1)], pay: 'bank', ship: 'std' });
    t.ok(r.s === 400, 'mã phường lạ → báo chọn lại địa chỉ', r.j);
    r = await fetch(B + '/api/address?type=old&old=26740').then(x => x.json());
    t.ok(r.ok && r.newText === 'Phường Sài Gòn, TP. Hồ Chí Minh', '/api/address đổi địa chỉ cũ → mới', r);
    // xuất hóa đơn VAT: công ty bắt buộc MST 10 / 13 số
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std', invoice: { want: true, type: 'company', name: 'Công ty ABC', tax: '123', addr: '1 Lê Lợi, TP.HCM', email: 'kt@abc.vn' } });
    t.ok(r.s === 400 && /mã số thuế/i.test(r.j.error), 'hóa đơn công ty: MST sai → báo lỗi', r.j);
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std', invoice: { want: true, type: 'company', name: 'Công ty ABC', tax: '0312345678', addr: '1 Lê Lợi, TP.HCM', email: 'kt@abc.vn' } });
    const inv = r.j.id;
    t.ok(r.s === 201, 'hóa đơn công ty đủ thông tin → nhận đơn', r.j);
    r = await req('/api/orders/' + inv, { method: 'PUT', body: { invoice: { status: 'issued', number: '00001234' } } });
    t.ok(r.s === 200 && r.j.invoice.status === 'issued' && r.j.invoice.number === '00001234' && r.j.invoice.issuedAt, 'kế toán ghi đã xuất hóa đơn + số hóa đơn', r.j.invoice);
    r = await req('/api/admin/orders', { method: 'POST', body: { customer: cust, items: [line(1)], pay: 'cash', ship: 'pickup', source: 'walkin', status: 'confirmed' } });
    const cash = r.j.id;
    t.ok(r.s === 201 && r.j.pay === 'cash' && !r.j.paid, 'đơn tay trả tiền mặt: chưa ghi đã nhận tiền khi mới xác nhận', r.j);
    r = await req('/api/orders/' + cash, { method: 'PUT', body: { status: 'done' } });
    t.ok(r.j.paid === true, 'đơn tiền mặt chuyển "Hoàn tất" → tự ghi đã nhận tiền', r.j);
    r = await req(`/api/slip/${r.j.code.replace('#', '')}?k=${r.j.confirm.token}`, { tok: false });
    t.ok(r.j.paid === true && r.j.pay === null, 'phiếu xác nhận báo đã thanh toán, ẩn mã QR', r.j);
  });

  t.section('Tạo đơn tay & sửa đơn');
  await t.run('đơn tay', async () => {
    const s0 = await stockOf(p.id);
    let r = await req('/api/admin/orders', { method: 'POST', body: { customer: cust, items: [line(2)], shipping: 0, discount: 50000, pay: 'cash', ship: 'pickup', source: 'walkin', status: 'confirmed' } });
    t.ok(r.s === 201 && /^#DC-\d{6}$/.test(r.j.code) && r.j.source === 'walkin' && r.j.ship === 'pickup' && r.j.confirm && r.j.confirm.token, 'tạo đơn tay (mua tại phòng tập) có mã đơn + phiếu xác nhận', r.j);
    t.ok(r.j.total === p.price * 2 - 50000, 'đơn tay tự tính tiền (giảm 50.000đ)', r.j.total);
    t.ok(await stockOf(p.id) === s0 - 2, 'đơn tay trừ tồn kho');
    const id = r.j.id;
    r = await req('/api/orders/' + id + '/edit', { method: 'PUT', body: { items: [line(3)], shipping: 15000, carrier: 'GHN', trackingCode: 'GHN123456', reason: 'khách lấy thêm 1' } });
    t.ok(r.s === 200 && r.j.items[0].qty === 3 && r.j.shipping === 15000 && r.j.total === p.price * 3 - 50000 + 15000, 'sửa đơn: tăng số lượng, thêm phí giao → tự tính lại tổng', r.j);
    t.ok(await stockOf(p.id) === s0 - 3, 'sửa đơn: trừ thêm đúng 1 cái trong kho');
    t.ok(r.j.history.some(h => h.edit && /Sửa đơn/.test(h.note) && h.by), 'sửa đơn ghi lịch sử (ai sửa, sửa gì)');
    r = await req(`/api/slip/${r.j.code.replace('#', '')}?k=${r.j.confirm.token}`, { tok: false });
    t.ok(r.j.carrier === 'GHN' && r.j.trackingCode === 'GHN123456', 'phiếu xác nhận có đơn vị vận chuyển + mã vận đơn', r.j);
    r = await req('/api/orders/' + id + '/edit', { method: 'PUT', body: { items: [line(9999)] } });
    t.ok(r.s === 409 || r.s === 400, 'sửa đơn vượt tồn kho → báo lỗi', r.j);
    r = await req('/api/orders/' + id + '/edit', { method: 'PUT', body: { items: [line(1)] } });
    t.ok(r.s === 200 && await stockOf(p.id) === s0 - 1, 'sửa đơn giảm số lượng → trả lại kho');
    await req('/api/orders/' + id, { method: 'PUT', body: { status: 'cancelled' } });
    t.ok(await stockOf(p.id) === s0, 'hủy đơn tay → trả hết về kho');
  });

  t.section('Sửa đăng ký & hội viên');
  await t.run('đăng ký', async () => {
    let r = await pub('/api/registrations', { name: 'Học Viên PT', phone: '0944555666', program: 'pt', lang: 'vi' });
    const rid = r.j.id;
    r = await req('/api/registrations/' + rid + '/edit', { method: 'PUT', body: { total: 6000000, due: 2000000, reason: 'giá PT thỏa thuận' } });
    t.ok(r.s === 200 && r.j.total === 6000000 && r.j.due === 2000000, 'nhập học phí PT 1-1 thỏa thuận', r.j);
    r = await req('/api/registrations/' + rid + '/edit', { method: 'PUT', body: { due: 9000000 } });
    t.ok(r.s === 400, 'số cần trả trước lớn hơn học phí → báo lỗi');
    r = await pub('/api/registrations', { name: 'Hội Viên Mới', phone: '0955666777', program: 'gt', pkg: '3', opt: 'am', pay: 'full', lang: 'vi' });
    r = await req('/api/registrations/' + r.j.id, { method: 'PUT', body: { status: 'enrolled' } });
    t.ok(r.j.startDate && r.j.endDate && r.j.endDate > r.j.startDate, 'chuyển "Đã nhập học" → tự đặt ngày bắt đầu / hết hạn (gói 3 tháng)', r.j);
    const st = (await req('/api/stats')).j;
    t.ok(st.members && st.members.total >= 1 && st.members.active >= 1, 'Tổng quan đếm hội viên đang tập', st.members);
  });

  t.section('Tài khoản nhân viên & phân quyền');
  await t.run('nhân viên', async () => {
    let r = await req('/api/users', { method: 'POST', body: { name: 'Nhân Viên A', email: 'nhanvien@example.com', role: 'staff' } });
    t.ok(r.s === 201 && r.j.tempPassword && r.j.tempPassword.length >= 10 && r.j.user.mustChange, 'admin tạo tài khoản nhân viên (mật khẩu tạm, bắt đổi lần đầu)', r.j);
    const staffId = r.j.user.id, tmp = r.j.tempPassword;
    r = await pub('/api/auth/login', { email: 'nhanvien@example.com', password: tmp });
    t.ok(r.s === 200 && r.j.user.role === 'staff' && r.j.user.mustChange, 'nhân viên đăng nhập bằng mật khẩu tạm');
    t.ok((await req('/api/orders', { tok: r.j.token })).s === 403, 'chưa đổi mật khẩu tạm → chưa dùng được');
    r = await req('/api/auth/change-password', { method: 'POST', tok: r.j.token, body: { currentPassword: tmp, newPassword: 'NhanVien-' + Date.now() } });
    const S = r.j.token;
    t.ok(r.s === 200 && S, 'nhân viên đổi mật khẩu tạm');
    t.ok((await req('/api/orders', { tok: S })).s === 200, 'nhân viên xem được đơn hàng');
    t.ok((await req('/api/stats', { tok: S })).s === 200, 'nhân viên xem được Tổng quan');
    t.ok((await req('/api/settings', { method: 'PUT', tok: S, body: { shop: { shipFee: 1 } } })).s === 403, 'nhân viên KHÔNG sửa được Thiết lập');
    t.ok((await req('/api/cms', { method: 'PUT', tok: S, body: {} })).s === 403, 'nhân viên KHÔNG sửa được nội dung website');
    t.ok((await req('/api/users', { tok: S })).s === 403, 'nhân viên KHÔNG xem được danh sách tài khoản');
    t.ok((await req('/api/backup', { tok: S })).s === 403, 'nhân viên KHÔNG tải được bản sao lưu');
    const anyOrder = (await req('/api/orders')).j[0];
    t.ok((await req('/api/orders/' + anyOrder.id, { method: 'DELETE', tok: S })).s === 403, 'nhân viên KHÔNG xóa được đơn hàng');
    r = await req('/api/users/' + staffId + '/reset-password', { method: 'POST' });
    t.ok(r.s === 200 && (await req('/api/orders', { tok: S })).s === 401, 'admin cấp lại mật khẩu → máy nhân viên bị đăng xuất');
    const me = (await req('/api/auth/me')).j;
    t.ok((await req('/api/users/' + me.id, { method: 'DELETE' })).s === 400, 'không tự xóa tài khoản đang đăng nhập');
    t.ok((await req('/api/users/' + me.id, { method: 'PUT', body: { role: 'staff' } })).s === 400, 'không tự hạ quyền admin của chính mình');
    t.ok((await req('/api/users/' + staffId, { method: 'DELETE' })).s === 200, 'admin xóa tài khoản nhân viên');
  });

  t.section('Mã giảm giá có điều kiện');
  await t.run('mã giảm giá', async () => {
    const st = (await req('/api/settings')).j;
    const base = st.shop.promos.map(x => ({ code: x.code, type: x.type, value: x.value, active: x.active, expires: x.expires || '', maxUses: x.maxUses || 0, minOrder: x.minOrder || 0 }));
    const setPromo = (code, patch) => req('/api/settings', { method: 'PUT', body: { shop: { promos: base.map(x => (x.code === code ? { ...x, ...patch } : x)) } } });
    await setPromo('GIAM100', { minOrder: 99000000 });
    let r = await pub('/api/promo', { code: 'GIAM100', subtotal: 500000 });
    t.ok(r.s === 422 && /tối thiểu/.test(r.j.error), 'chưa đủ đơn tối thiểu → báo "Đơn tối thiểu…"', r.j);
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std', promo: 'GIAM100' });
    t.ok(r.s === 422 && r.j.promoError, 'đặt hàng với mã chưa đủ điều kiện → báo lỗi mã (không tạo đơn)', r.j);
    await setPromo('GIAM100', { expires: '2020-01-01' });
    r = await pub('/api/promo', { code: 'GIAM100', subtotal: 500000, lang: 'en' });
    t.ok(r.s === 422 && /expired/.test(r.j.error), 'mã hết hạn → báo hết hạn', r.j);
    await setPromo('GIAM100', { maxUses: 1 });
    r = await pub('/api/orders', { customer: cust, items: [line(1)], pay: 'bank', ship: 'std', promo: 'GIAM100' });
    t.ok(r.s === 201 && r.j.discount === 100000, 'dùng mã lần 1 (tối đa 1 lượt)', r.j);
    const used1 = r.j.id;
    r = await pub('/api/promo', { code: 'GIAM100', subtotal: 500000 });
    t.ok(r.s === 422 && /hết lượt/.test(r.j.error), 'hết lượt dùng → báo hết lượt', r.j);
    await req('/api/orders/' + used1, { method: 'PUT', body: { status: 'cancelled' } });
    r = await pub('/api/promo', { code: 'GIAM100', subtotal: 500000 });
    t.ok(r.s === 200, 'hủy đơn đã dùng mã → mã được dùng lại', r.j);
    const after = (await req('/api/settings')).j.shop.promos.find(x => x.code === 'GIAM100');
    t.ok(after.used === 0, 'admin thấy số lượt đã dùng', after);
    await req('/api/settings', { method: 'PUT', body: { shop: { promos: base } } });
  });

  t.section('Tồn kho theo size × màu');
  await t.run('tồn kho biến thể', async () => {
    const q = (await req('/api/admin/products')).j.find(x => x.sizes.length >= 2) || p;
    const k0 = q.sizes[0] + '::' + q.colors[0][0], k1 = q.sizes[1] + '::' + q.colors[0][0];
    let r = await req('/api/products/' + q.id, { method: 'PUT', body: { ...q, stockBy: { [k0]: 1, [k1]: 0 } } });
    t.ok(r.s === 200 && r.j.stockBy && r.j.stockBy[k0] === 1 && r.j.stock === 1, 'lưu tồn kho riêng từng size / màu (tổng tự cộng)', r.j && { stock: r.j.stock, stockBy: r.j.stockBy });
    const pubP = (await req('/api/products', { tok: false })).j.find(x => x.id === q.id);
    t.ok(pubP.stockBy && pubP.stockBy[k0] === 1, 'trang web nhận được tồn kho theo size / màu');
    r = await pub('/api/orders', { customer: cust, items: [{ id: q.id, size: q.sizes[1], color: q.colors[0][0], qty: 1 }], pay: 'bank', ship: 'std', lang: 'en' });
    t.ok(r.s === 409 && new RegExp(q.sizes[1]).test(r.j.error), 'size đã hết → không đặt được, báo đúng size', r.j);
    r = await pub('/api/orders', { customer: cust, items: [{ id: q.id, size: q.sizes[0], color: q.colors[0][0], qty: 1 }], pay: 'bank', ship: 'std' });
    t.ok(r.s === 201, 'size còn hàng → đặt được', r.j);
    const oid = r.j.id;
    let cur = (await req('/api/admin/products')).j.find(x => x.id === q.id);
    t.ok(cur.stockBy[k0] === 0 && cur.stock === 0, 'đặt hàng trừ đúng ô size / màu');
    await req('/api/orders/' + oid, { method: 'PUT', body: { status: 'cancelled' } });
    cur = (await req('/api/admin/products')).j.find(x => x.id === q.id);
    t.ok(cur.stockBy[k0] === 1, 'hủy đơn trả đúng ô size / màu');
    await req('/api/products/' + q.id, { method: 'PUT', body: { ...q, stockBy: null } });
  });

  t.section('Giá theo size');
  await t.run('giá theo size', async () => {
    const all = (await req('/api/admin/products')).j;
    const q = all.find(x => x.sizes.length >= 3 && x.visible !== false && !x.stockBy && x.stock >= 6 && !x.custom);
    const [s0, s1, s2] = q.sizes, c0 = q.colors[0][0], st0 = q.stock;
    let r = await req('/api/products/' + q.id, { method: 'PUT', body: { ...q, sizeAdd: { [s0]: 0, [s1]: 100000, [s2]: -5000, 'Size-khong-co': 70000 } } });
    t.ok(r.s === 200 && JSON.stringify(r.j.sizeAdd) === JSON.stringify({ [s1]: 100000 }), 'lưu giá cộng thêm theo size (bỏ ô 0 / số âm / size không có)', r.j && r.j.sizeAdd);
    const pubP = (await req('/api/products', { tok: false })).j.find(x => x.id === q.id);
    t.ok(pubP.sizeAdd && pubP.sizeAdd[s1] === 100000, 'trang web nhận được giá theo size');
    // khách gửi giá giả → máy chủ tự tính theo size
    r = await pub('/api/orders', { customer: cust, items: [{ id: q.id, size: s1, color: c0, qty: 2, price: 1 }, { id: q.id, size: s0, color: c0, qty: 1 }], pay: 'bank', ship: 'std' });
    const o = r.s === 201 ? (await req('/api/orders')).j.find(x => x.id === r.j.id) || {} : {}, its = o.items || [];
    const l1 = its.find(x => x.size === s1) || {}, l0 = its.find(x => x.size === s0) || {};
    t.ok(r.s === 201 && l1.price === q.price + 100000 && l1.line === (q.price + 100000) * 2 && l0.price === q.price && o.subtotal === (q.price + 100000) * 2 + q.price,
      'đặt hàng: size có cộng thêm tính đúng giá, size thường giữ giá bán (không tin giá trình duyệt gửi)', { s: r.s, items: its, subtotal: o.subtotal });
    await req('/api/orders/' + r.j.id, { method: 'PUT', body: { status: 'cancelled' } });
    // nhân viên sửa đơn: đổi size → giá đổi theo chênh lệch size
    r = await req('/api/admin/orders', { method: 'POST', body: { customer: cust, items: [{ id: q.id, size: s0, color: c0, qty: 1 }], shipping: 0, discount: 0, pay: 'cash', ship: 'pickup', source: 'walkin', status: 'confirmed' } });
    t.ok(r.s === 201 && r.j.items[0].price === q.price, 'đơn tay size thường: giá bán', r.j && r.j.items);
    const mid = r.j.id;
    r = await req('/api/orders/' + mid + '/edit', { method: 'PUT', body: { items: [{ id: q.id, size: s1, color: c0, qty: 1 }] } });
    t.ok(r.s === 200 && r.j.items[0].price === q.price + 100000 && r.j.total === q.price + 100000, 'sửa đơn đổi sang size có cộng thêm → giá tăng đúng phần cộng thêm', r.j && { items: r.j.items, total: r.j.total });
    await req('/api/orders/' + mid, { method: 'PUT', body: { status: 'cancelled' } });
    // đổi danh sách size: ô của size đã bỏ tự xóa; còn 1 size → bỏ hẳn giá theo size
    const cur = (await req('/api/admin/products')).j.find(x => x.id === q.id);
    r = await req('/api/products/' + q.id, { method: 'PUT', body: { ...cur, sizes: [s0, s2] } });
    t.ok(r.s === 200 && !r.j.sizeAdd, 'bỏ size có cộng thêm → giá theo size của size đó tự xóa', r.j && r.j.sizeAdd);
    r = await req('/api/products/' + q.id, { method: 'PUT', body: { ...cur, sizeAdd: null } });
    t.ok(r.s === 200 && !r.j.sizeAdd && r.j.sizes.length === q.sizes.length && (await stockOf(q.id)) === st0, 'trả lại như cũ (không còn giá theo size, đủ size, đủ tồn kho)', r.j && { sizes: r.j.sizes, sizeAdd: r.j.sizeAdd });
  });

  t.section('Sao lưu & khôi phục');
  await t.run('sao lưu', async () => {
    let r = await req('/api/backup');
    t.ok(r.s === 200 && r.j.app === 'dapper-combat' && r.j.files['orders.json'] && r.j.files['users.json'] && !JSON.stringify(r.j).includes('.jwt-secret'), 'tải bản sao lưu (đủ dữ liệu, không kèm khóa đăng nhập)');
    const bk = r.j, before = (await req('/api/consults')).j.length;
    await pub('/api/consults', { name: 'Sau Sao Lưu', phone: '0901112223', city: 'Huế' });
    t.ok((await req('/api/consults')).j.length === before + 1, 'thêm dữ liệu mới sau khi sao lưu');
    r = await req('/api/backup/restore', { method: 'POST', body: bk });
    t.ok(r.s === 200 && r.j.ok && /truoc-khoi-phuc-/.test(r.j.savedTo), 'khôi phục bản sao lưu (cất bản hiện tại trước)', r.j);
    t.ok((await req('/api/consults')).j.length === before, 'dữ liệu trở về đúng lúc sao lưu');
    t.ok(fs.readdirSync(env.data).some(f => f.startsWith('truoc-khoi-phuc-')), 'có thư mục cất dữ liệu trước khi khôi phục');
    r = await req('/api/backup/restore', { method: 'POST', body: { app: 'khac', files: {} } });
    t.ok(r.s === 400, 'file không phải bản sao lưu → từ chối');
    r = await req('/api/backup/restore', { method: 'POST', body: { ...bk, files: { 'users.json': bk.files['users.json'].map(u => ({ ...u, role: 'staff' })) } } });
    t.ok(r.s === 400 && /admin/.test(r.j.error), 'bản sao lưu không có admin → từ chối (tránh bị khóa ngoài)', r.j);
  });

  t.section('Nén dữ liệu (gzip)');
  await t.run('gzip', async () => {
    const zlib = require('zlib'), http = require('http'), path = require('path');
    const get = (url, h = {}) => new Promise((ok, no) => http.get(B + url, { headers: h }, r => {
      const c = []; r.on('data', d => c.push(d)); r.on('end', () => ok({ s: r.statusCode, h: r.headers, b: Buffer.concat(c) }));
    }).on('error', no));
    const GZ = { 'Accept-Encoding': 'gzip, deflate, br' };
    let r = await get('/', GZ);
    const html = r.h['content-encoding'] === 'gzip' ? zlib.gunzipSync(r.b).toString() : '';
    t.ok(r.s === 200 && /<\/html>/i.test(html) && +r.h['content-length'] === r.b.length && /Accept-Encoding/.test(r.h.vary || ''), 'Trang chủ gửi nén gzip, giải nén ra đủ HTML', r.h);
    t.ok(r.b.length * 2 < html.length, `nén còn ${r.b.length} / ${html.length} byte`);
    r = await get('/');
    t.ok(r.s === 200 && !r.h['content-encoding'] && /<\/html>/i.test(r.b.toString()), 'trình duyệt không nhận gzip → gửi bản thường');
    r = await get('/api/products', GZ);
    t.ok(r.h['content-encoding'] === 'gzip' && Array.isArray(JSON.parse(zlib.gunzipSync(r.b))), 'API (JSON) cũng nén');
    r = await get('/assets/js/site.js', GZ);
    t.ok(r.h['content-encoding'] === 'gzip' && r.h.etag, 'JS nén, giữ ETag', r.h);
    r = await get('/assets/js/site.js', { ...GZ, 'If-None-Match': r.h.etag });
    t.ok(r.s === 304 && !r.b.length, 'tải lại khi file chưa đổi → 304, không gửi lại', r.s);
    const jpg = fs.readdirSync(path.join(__dirname, '..', 'public', 'assets', 'media')).find(f => /\.jpe?g$/.test(f));
    r = await get('/assets/media/' + jpg, GZ);
    t.ok(r.s === 200 && !r.h['content-encoding'] && /image\//.test(r.h['content-type']), 'ảnh không nén lại (đã nén sẵn)', r.h);
  });

  t.section('Chuẩn bị chạy thật (danh sách trong /admin)');
  await t.run('chạy thật', async () => {
    let r = await req('/api/admin/launch');
    const it = id => r.j.items.find(x => x.id === id);
    t.ok(r.s === 200 && r.j.items.length >= 15 && r.j.items.every(x => x.group && x.title && /^(done|todo|optional)$/.test(x.status)), 'máy chủ tự kiểm tra ' + (r.j.items || []).length + ' mục', r.j);
    t.ok(it('hotline') && it('hotline').status === 'todo' && it('demoRanking').status === 'todo', 'còn số hotline tạm + võ sĩ mẫu → "Cần làm"', [it('hotline'), it('demoRanking')]);
    t.ok(it('media') && it('media').status === 'done', 'ảnh / video có sẵn đều dưới dung lượng tối đa', it('media'));
    t.ok(r.j.items.filter(x => x.status === 'todo' && !['https', 'dataDir'].includes(x.id)).every(x => x.href), 'mục "Cần làm" sửa được trong admin đều có nút tới chỗ sửa (HTTPS, thư mục dữ liệu làm ở hosting)');
    r = await req('/api/admin/launch', { method: 'PUT', body: { id: 'hotline', done: true } });
    t.ok(r.s === 400, 'mục máy tự kiểm tra → không cho đánh dấu tay', r.j);
    r = await req('/api/admin/launch', { method: 'PUT', body: { id: 'gsc', done: true } });
    t.ok(r.s === 200 && it('gsc').status === 'done' && it('gsc').doneAt && it('gsc').doneBy, 'Google Search Console: tự đánh dấu "Đã làm xong" (ghi lúc nào, ai)', it('gsc'));
    r = await req('/api/admin/launch', { method: 'PUT', body: { id: 'gsc', done: false } });
    t.ok(it('gsc').status === 'todo', 'bỏ đánh dấu được');
    await req('/api/backup');
    r = await req('/api/admin/launch');
    t.ok(it('backup').status === 'done', 'vừa tải bản sao lưu → mục "Sao lưu" thành Xong', it('backup'));
    r = await req('/api/admin/launch', { tok: false });
    t.ok(r.s === 401, 'chưa đăng nhập → không xem được', r.s);
  });
};
