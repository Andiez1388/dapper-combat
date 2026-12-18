/*
 * Kiểm tra Mã cộng tác viên (CTV): /admin → Mã CTV
 *   lưu mã (admin tự đặt, không trùng, không trùng mã giảm giá), khách được giảm theo từng sản phẩm,
 *   nút cho / không cho CTV tự mua bằng mã của mình, giới hạn mỗi khách / loại sản phẩm (tên trước “·”) / số ngày, deal riêng (giảm thêm, hoa hồng thêm, miễn phí giao, theo ngày),
 *   mã không hiện trên phiếu của khách, hoa hồng tính lại khi sửa đơn, số liệu + ghi "đã chi hoa hồng".
 * Chạy sau api.test.js (dùng phiên quản trị env.adminToken).
 */
module.exports = async function ctvTests(env, t) {
  const B = env.base;
  let ip = 0;
  const req = async (url, o = {}) => {
    const r = await fetch(B + url, {
      method: o.method || 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.9.' + (++ip >> 8 & 255) + '.' + (ip & 255), ...(o.tok !== false ? { Authorization: 'Bearer ' + (o.tok || env.adminToken) } : {}) },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* không phải JSON */ }
    return { s: r.status, j, t: text };
  };
  const pub = (url, body) => req(url, { method: 'POST', body, tok: false });
  const prods = (await req('/api/admin/products')).j.filter(x => x.visible !== false && !x.custom);
  // giới hạn mỗi khách tính theo LOẠI (phần tên trước " · " đầu tiên), không theo danh mục Shop:
  // p, p2 cùng loại "DD Kuki" nhưng khác danh mục (tính chung) · p3 khác loại, cùng danh mục với p (tính riêng)
  const cats = [...new Set(prods.map(x => x.cat))];
  const mk = async (name, cat, price) => (await req('/api/products', { method: 'POST', body: { name, cat, price, stock: 200, sizes: ['M', 'L'], colors: [['black', '#111111']], visible: true } })).j;
  const p = await mk('DD Kuki · Thử CTV · Đen', cats[0], 900000);
  const p2 = await mk('DD Kuki · Thử CTV Da · Trắng', cats[1] || cats[0], 700000);
  const p3 = await mk('DD Mouth Guard - Thử CTV', cats[0], 290000);
  const cheap = prods.slice().sort((a, b) => a.price - b.price)[0];
  // đủ hàng cho các đơn thử
  for (const x of [cheap]) {
    const body = x.stockBy ? { ...x, stockBy: Object.fromEntries(Object.keys(x.stockBy).map(k => [k, 200])) } : { ...x, stock: 200 };
    await req('/api/products/' + x.id, { method: 'PUT', body });
  }
  const line = (qty, prod = p) => ({ id: prod.id, size: prod.sizes[0], color: prod.colors[0][0], qty });
  const cust = (phone, address = '45 Lê Lợi, Bến Nghé') => ({ name: 'Khách Của CTV', phone, address, city: 'TP. Hồ Chí Minh' });
  const order = (customer, items, promo) => pub('/api/orders', { customer, items, pay: 'bank', ship: 'std', ...(promo ? { promo } : {}) });
  const view = async () => (await req('/api/admin/ctv')).j;
  const base = { on: true, maxPerCat: 2, days: 30, holdDays: 7, rules: [{ id: p.id, off: 50000, comm: 40000 }, { id: p2.id, off: 30000, comm: 25000 }, { id: p3.id, off: 20000, comm: 15000 }] };
  const codeA = { code: 'duy trần 01', name: 'Trần Duy', phone: '0911000111', addr: '12 Nguyễn Huệ, Bến Nghé, TP.HCM', bank: 'VCB 0123456789', deals: [] };
  const codeB = { code: 'KHOA01', name: 'CTV bị khóa', phone: '0911000222', on: false, deals: [] };
  let A, cfg;

  t.section('Mã CTV — lưu mã');
  await t.run('lưu mã CTV', async () => {
    let r = await req('/api/admin/ctv', { tok: false });
    t.ok(r.s === 401, 'chưa đăng nhập → không xem được mã CTV (có STK, hoa hồng)', r.s);
    r = await req('/api/admin/ctv');
    t.ok(r.s === 200 && r.j.on === true && r.j.selfOk === true && r.j.selfMax === 1 && r.j.maxPerCat === 2 && r.j.days === 30 && r.j.holdDays === 7 && Array.isArray(r.j.codes), 'mặc định: chương trình bật, cho CTV tự mua, tối đa 2 sản phẩm mỗi loại / 30 ngày, chi hoa hồng sau 7 ngày', r.j);
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...base, codes: [{ code: 'A', name: 'Ngắn' }] } });
    t.ok(r.s === 400 && /3–20 ký tự/.test(r.j.error), 'mã quá ngắn → báo lỗi, không lưu', r.j);
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...base, codes: [{ code: 'TRUNG1', name: 'Một' }, { code: 'trung1', name: 'Hai' }] } });
    t.ok(r.s === 400 && /trùng/.test(r.j.error), 'hai CTV cùng một mã → báo trùng', r.j);
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...base, codes: [{ code: 'DAPPER10', name: 'Trùng mã giảm giá' }] } });
    t.ok(r.s === 400 && /mã giảm giá/.test(r.j.error), 'mã CTV trùng mã giảm giá của shop → báo lỗi', r.j);
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...base, codes: [codeA, codeB] } });
    t.ok(r.s === 200 && r.j.codes.length === 2, 'lưu 2 mã CTV', r.j);
    A = r.j.codes.find(c => c.code === 'DUYTRAN01'); cfg = r.j;
    t.ok(!!A && A.id && A.createdAt > 0, 'mã admin gõ "duy trần 01" được lưu thành DUYTRAN01 (in hoa, bỏ dấu, bỏ khoảng trắng)', r.j.codes);
    r = await req('/api/settings', { method: 'PUT', body: { shop: { promos: (await req('/api/settings')).j.shop.promos.concat({ code: 'DUYTRAN01', type: 'pct', value: 5, active: true }) } } });
    t.ok(r.s === 400 && /cộng tác viên/.test(r.j.error), 'Thiết lập → mã giảm giá trùng mã CTV → báo lỗi', r.j);
  });

  t.section('Mã CTV — khách đặt hàng');
  await t.run('đặt hàng bằng mã CTV', async () => {
    let r = await pub('/api/promo', { code: 'duytran01' });
    t.ok(r.s === 200 && r.j.code === 'DUYTRAN01' && r.j.ctv && r.j.ctv.off[p.id] === 50000 && r.j.ctv.off[p2.id] === 30000, 'kiểm tra mã: trả số tiền giảm cho 1 cái theo từng sản phẩm', r.j);
    t.ok(!/40000|25000|comm|0123456789/.test(r.t), 'kiểm tra mã: không lộ hoa hồng / STK của CTV ra trình duyệt', r.t);
    r = await pub('/api/promo', { code: 'KHOA01' });
    t.ok(r.s === 422 && /tạm ngưng/.test(r.j.error), 'mã đã khóa → báo mã đang tạm ngưng', r.j);

    r = await order(cust('0922000111'), [line(1), line(1, p2)], 'duytran01');
    t.ok(r.s === 201 && r.j.discount === 80000 && r.j.total === p.price + p2.price - 80000 + r.j.shipping, 'đơn 2 sản phẩm: giảm 50.000 + 30.000 theo giá CTV', r.j);
    const o1 = r.j;
    const all = (await req('/api/orders')).j, so = all.find(x => x.id === o1.id);
    t.ok(so && so.ctv && so.ctv.code === 'DUYTRAN01' && so.ctv.id === A.id && so.ctv.comm === 65000 && so.promo === '', 'đơn lưu mã CTV + hoa hồng 40.000 + 25.000; không ghi vào ô mã giảm giá', so && { ctv: so.ctv, promo: so.promo });
    r = await req('/api/slip/' + o1.slip.code + '?k=' + o1.slip.k, { tok: false });
    t.ok(r.s === 200 && !/DUYTRAN01|Trần Duy|65000/.test(r.t), 'phiếu xác nhận của khách không có mã CTV / tên CTV / hoa hồng', r.s);

    r = await order({ ...cust('0911 000 111'), address: '99 Hai Bà Trưng' }, [line(1)], 'DUYTRAN01');
    const self1 = r.s === 201 ? (await req('/api/orders')).j.find(x => x.id === r.j.id) : null;
    t.ok(r.s === 201 && r.j.discount === 50000 && self1 && self1.ctv && self1.ctv.comm === 40000, 'CTV tự đặt cho mình (trùng SĐT của CTV) → vẫn được giảm và có hoa hồng', r.j);
    // chỉ 1 lần duy nhất: đơn tự mua thứ 2 (trùng SĐT hoặc địa chỉ CTV) không nhận mã
    r = await order({ ...cust('0911000111'), address: '77 Lê Lợi' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 422 && r.j.promoError && /1 lần/.test(r.j.error), 'CTV tự đặt lần 2 (trùng SĐT) → mã không áp dụng: chỉ 1 lần duy nhất', r.j);
    r = await order({ ...cust('0933999888'), address: '12 Nguyễn Huệ' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 422 && r.j.promoError && /1 lần/.test(r.j.error), 'lần 2 giao về địa chỉ của CTV → cũng không nhận mã', r.j);
    r = await order(cust('0966777888', '31 Võ Văn Tần'), [line(1)], 'DUYTRAN01');
    t.ok(r.s === 201 && r.j.discount === 50000, 'đơn đặt hộ khách khác vẫn nhận mã bình thường', r.j);
    await req('/api/orders/' + r.j.id, { method: 'PUT', body: { status: 'cancelled' } });
    // hủy đơn tự mua → không tính là một lần; đặt lại được (lần này giao về địa chỉ CTV)
    await req('/api/orders/' + self1.id, { method: 'PUT', body: { status: 'cancelled' } });
    r = await order({ ...cust('0933999888'), address: '12 Nguyễn Huệ' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 201 && r.j.discount === 50000, 'đơn tự mua đã hủy không tính là một lần → giao về địa chỉ của CTV vẫn nhận mã', r.j);
    const self2 = r.j.id;
    // ô "tối đa … lần" = 0 → không giới hạn
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, selfMax: 0, codes: [{ ...A, deals: [] }, codeB] } });
    t.ok(r.s === 200 && r.j.selfMax === 0, 'lưu được "tối đa 0 lần" (không giới hạn)', r.j && r.j.selfMax);
    r = await order({ ...cust('0911000111'), address: '77 Lê Lợi' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 201 && r.j.discount === 50000, 'không giới hạn → CTV tự đặt thêm vẫn nhận mã', r.j);
    // trả lại: hủy các đơn tự đặt (không ảnh hưởng số liệu hoa hồng phía sau)
    for (const id of [self2, r.j && r.j.id]) if (id) await req('/api/orders/' + id, { method: 'PUT', body: { status: 'cancelled' } });
    // tắt nút "Cho CTV dùng mã cho đơn của chính mình" → chặn lại; bật lại như cũ
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, selfOk: false, codes: [{ ...A, deals: [] }, codeB] } });
    t.ok(r.s === 200 && r.j.selfOk === false, 'lưu được nút tắt "Cho CTV dùng mã cho đơn của chính mình"', r.j && r.j.selfOk);
    r = await order({ ...cust('0911 000 111'), address: '99 Hai Bà Trưng' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 422 && r.j.promoError && /chính cộng tác viên/.test(r.j.error), 'nút tắt → đơn trùng SĐT của CTV không nhận mã', r.j);
    r = await order({ ...cust('0933999888'), address: '12 Nguyễn Huệ' }, [line(1)], 'DUYTRAN01');
    t.ok(r.s === 422 && r.j.promoError, 'nút tắt → giao về địa chỉ của CTV cũng không nhận mã', r.j);
    r = await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, selfOk: true, codes: [{ ...A, deals: [] }, codeB] } });
    t.ok(r.s === 200 && r.j.selfOk === true, 'bật lại nút', r.j && r.j.selfOk);
    r = await order(cust('0922000333'), [line(1, cheap.id === p.id || cheap.id === p2.id ? prods.find(x => x.id !== p.id && x.id !== p2.id) : cheap)], 'DUYTRAN01');
    t.ok(r.s === 422 && /chưa có sản phẩm áp dụng/.test(r.j.error), 'giỏ không có sản phẩm nào có giá CTV → báo rõ, không tạo đơn', r.j);
  });

  t.section('Mã CTV — giới hạn mỗi khách');
  await t.run('giới hạn mỗi khách', async () => {
    let r = await order(cust('0944000111', '7 Pasteur'), [line(3)], 'DUYTRAN01');
    t.ok(r.s === 422 && r.j.promoError && /tối đa 2/.test(r.j.error) && /DD Kuki/.test(r.j.error), 'một đơn 3 cái cùng loại → vượt giới hạn 2 (báo tên loại)', r.j);
    r = await order(cust('0944000111', '7 Pasteur'), [line(1), line(1, p2), line(2, p3)], 'DUYTRAN01');
    const fo = r.s === 201 ? (await req('/api/orders')).j.find(x => x.id === r.j.id) : null;
    t.ok(r.s === 201 && r.j.discount === 50000 + 30000 + 2 * 20000 && fo && Object.keys(fo.ctv.lines).length === 3,
      'đơn 2 Kuki (khác danh mục, cùng loại) + 2 hàm (cùng danh mục với Kuki, khác loại) → nhận, món nào cũng được giảm', r.j);
    const first = r.j;
    r = await order(cust('0944000111', '1 Đường Khác'), [line(1, p2)], 'DUYTRAN01');
    t.ok(r.s === 422 && /đã mua 2/.test(r.j.error), 'cùng SĐT đặt thêm 1 cái cùng loại trong 30 ngày → chặn', r.j);
    r = await order(cust('0944000999', '7 Pasteur'), [line(1)], 'DUYTRAN01');
    t.ok(r.s === 422, 'SĐT khác nhưng cùng địa chỉ → vẫn tính chung, chặn', r.j);
    r = await order(cust('0944000111', '7 Pasteur'), [line(1)]);
    t.ok(r.s === 201, 'không dùng mã CTV thì khách vẫn mua bình thường', r.j);
    await req('/api/orders/' + first.id, { method: 'PUT', body: { status: 'cancelled' } });
    r = await order(cust('0944000111', '7 Pasteur'), [line(2)], 'DUYTRAN01');
    t.ok(r.s === 201, 'đơn cũ bị hủy → không tính vào giới hạn nữa', r.j);
  });

  t.section('Mã CTV — deal riêng');
  await t.run('deal riêng', async () => {
    const deals = [
      { name: 'Thưởng tháng 12', on: true, off: 20000, comm: 10000, products: [] },
      { name: 'Deal tương lai', on: true, start: '2099-01-01', off: 999000, comm: 999000, products: [] },
      { name: 'Riêng 1 món', on: true, off: 0, comm: 5000, products: [p2.id] },
    ];
    let r = await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, codes: [{ ...A, deals }, codeB] } });
    t.ok(r.s === 200 && r.j.codes[0].deals.length === 3, 'lưu 3 deal riêng cho mã', r.j);
    r = await pub('/api/promo', { code: 'DUYTRAN01' });
    t.ok(r.s === 200 && r.j.ctv.off[p.id] === 70000 && r.j.ctv.off[p2.id] === 50000 && !r.j.ctv.freeship, 'deal đang chạy cộng thêm giảm; deal chưa tới ngày không tính', r.j);
    r = await order(cust('0955000111', '3 Lý Tự Trọng'), [line(1), line(1, p2)], 'DUYTRAN01');
    const so = (await req('/api/orders')).j.find(x => x.id === r.j.id);
    t.ok(r.s === 201 && r.j.discount === 120000 && so.ctv.comm === 40000 + 10000 + 25000 + 10000 + 5000 && so.ctv.deals.length === 2, 'đơn: giảm 70.000 + 50.000; hoa hồng gồm cả deal (90.000); ghi tên deal đang chạy', so && so.ctv);
    // sửa đơn (bớt 1 món) → hoa hồng tính lại
    r = await req('/api/orders/' + so.id + '/edit', { method: 'PUT', body: { items: [line(1)], reason: 'khách bỏ 1 món' } });
    t.ok(r.s === 200 && r.j.ctv.comm === 50000, 'sửa đơn bớt món → hoa hồng CTV tính lại (50.000)', r.j && r.j.ctv);
    // miễn phí giao
    r = await order(cust('0955000222', '8 Hàm Nghi'), [line(1, p2)], 'DUYTRAN01');
    const shipBefore = r.j.shipping;
    await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, codes: [{ ...A, deals: [{ name: 'Freeship', on: true, freeship: true, products: [] }] }, codeB] } });
    r = await pub('/api/promo', { code: 'DUYTRAN01' });
    t.ok(r.j.ctv && r.j.ctv.freeship === true, 'deal miễn phí giao → trang thanh toán biết để hiện "Miễn phí"', r.j);
    r = await order(cust('0955000333', '9 Hàm Nghi'), [line(1, p2)], 'DUYTRAN01');
    t.ok(r.s === 201 && r.j.shipping === 0 && (shipBefore > 0 || p2.price >= 1000000), 'đơn dùng mã có deal miễn phí giao → phí giao 0₫', { before: shipBefore, after: r.j.shipping });
    // tắt cả chương trình
    await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, on: false, codes: [{ ...A, deals: [] }, codeB] } });
    r = await pub('/api/promo', { code: 'DUYTRAN01' });
    t.ok(r.s === 422, 'tắt chương trình CTV → mọi mã ngừng nhận', r.j);
    await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, codes: [{ ...A, deals: [] }, codeB] } });
  });

  t.section('Mã CTV — hoa hồng');
  await t.run('hoa hồng', async () => {
    let v = await view(), s = v.stats[A.id];
    t.ok(s && s.orders >= 4 && s.cancelled >= 1 && s.wait > 0 && s.ready === 0 && s.list.length === s.orders + s.cancelled, 'số liệu mã: số đơn, đơn hủy, hoa hồng chờ giao', s);
    const mine = (await req('/api/orders')).j.filter(o => o.ctv && o.ctv.id === A.id && o.status !== 'cancelled');
    const one = mine[0];
    let r = await req('/api/orders/' + one.id, { method: 'PUT', body: { status: 'done' } });
    v = await view(); s = v.stats[A.id];
    const row = s.list.find(x => x.id === one.id);
    t.ok(row && row.state === 'hold' && row.readyAt > Date.now() && s.ready === 0, 'đơn Hoàn tất → hoa hồng "trong hạn đổi trả" (chưa chi được)', row);
    r = await req('/api/admin/ctv/' + A.id + '/payout', { method: 'POST', body: {} });
    t.ok(r.s === 400, 'chưa có đơn đủ điều kiện → không ghi chi', r.j);
    await req('/api/admin/ctv', { method: 'PUT', body: { ...cfg, holdDays: 0, codes: [{ ...A, deals: [] }, codeB] } });
    v = await view(); s = v.stats[A.id];
    t.ok(s.readyCount === 1 && s.ready === one.ctv.comm, 'qua hạn đổi trả → đủ điều kiện chi', s);
    r = await req('/api/admin/ctv/' + A.id + '/payout', { method: 'POST', body: { note: 'CK tháng 12' } });
    t.ok(r.s === 200 && r.j.count === 1 && r.j.amount === one.ctv.comm && r.j.stats[A.id].paid === one.ctv.comm && r.j.stats[A.id].ready === 0, 'ghi đã chuyển hoa hồng → chuyển sang "Đã chi"', r.j && { count: r.j.count, amount: r.j.amount });
    const after = (await req('/api/orders')).j.find(x => x.id === one.id);
    t.ok(after.ctv.paidAt > 0 && after.history.some(h => /Đã chuyển hoa hồng CTV DUYTRAN01/.test(h.note || '')), 'đơn có dòng "Đã chuyển hoa hồng" trong lịch sử', after.history);
    r = await req('/api/admin/ctv/' + A.id + '/payout', { method: 'POST', body: {} });
    t.ok(r.s === 400, 'bấm ghi chi lần nữa → không chi trùng', r.j);

    // đơn hủy / bị xóa không có hoa hồng; đơn đã chi rồi mới hủy → trừ lại ở lần chi sau
    r = await req('/api/orders/' + one.id, { method: 'DELETE' });
    t.ok(r.s === 409 && /Đã hủy/.test(r.j.error), 'đơn đã chi hoa hồng → không cho xóa (phải chuyển "Đã hủy" để trừ lại)', r.j);
    const unpaid = (await req('/api/orders')).j.find(o => o.ctv && o.ctv.id === A.id && o.status !== 'cancelled' && !o.ctv.paidAt);
    const before = (await view()).stats[A.id];
    r = await req('/api/orders/' + unpaid.id, { method: 'DELETE' });
    v = await view(); s = v.stats[A.id];
    t.ok(r.s === 200 && s.orders === before.orders - 1 && !s.list.some(x => x.id === unpaid.id) && s.wait + s.hold + s.ready === before.wait + before.hold + before.ready - unpaid.ctv.comm,
      'xóa đơn chưa chi → đơn và hoa hồng của đơn đó biến mất khỏi số liệu CTV', { before, after: s });
    await req('/api/orders/' + one.id, { method: 'PUT', body: { status: 'cancelled' } });
    v = await view(); s = v.stats[A.id];
    const bk = s.list.find(x => x.id === one.id);
    t.ok(bk && bk.state === 'back' && s.back === one.ctv.comm && s.backCount === 1 && s.paid === 0, 'đơn đã chi rồi mới hủy → "cần trừ lại", không còn tính vào "Đã chi"', { bk, back: s.back, paid: s.paid });
    r = await order(cust('0977123456', '5 Lý Thường Kiệt'), [line(2), line(2, p3)], 'DUYTRAN01');
    const nx = (await req('/api/orders')).j.find(x => x.id === r.j.id);
    await req('/api/orders/' + nx.id, { method: 'PUT', body: { status: 'done' } });
    v = await view(); s = v.stats[A.id];
    const want = nx.ctv.comm >= one.ctv.comm ? one.ctv.comm : 0;
    t.ok(s.ready === nx.ctv.comm && s.deduct === want && s.net === nx.ctv.comm - want, 'lần chi tới: số thực chuyển = đủ điều kiện − hoa hồng đã chi cho đơn hủy', { ready: s.ready, deduct: s.deduct, net: s.net });
    r = await req('/api/admin/ctv/' + A.id + '/payout', { method: 'POST', body: {} });
    const gone = (await req('/api/orders')).j.find(x => x.id === one.id);
    t.ok(r.s === 200 && r.j.amount === nx.ctv.comm - want && r.j.deducted === want && (!want || (gone.ctv.backAt > 0 && r.j.stats[A.id].back === 0 && gone.history.some(h => /Đã trừ lại hoa hồng CTV/.test(h.note || '')))),
      'ghi chi: trừ khoản đã chi cho đơn hủy, đơn hủy ghi "Đã trừ lại" trong lịch sử', r.j && { amount: r.j.amount, deducted: r.j.deducted, back: r.j.stats[A.id].back });
    if (want) {
      r = await req('/api/orders/' + one.id, { method: 'DELETE' });
      t.ok(r.s === 200, 'đã trừ lại xong → xóa được đơn hủy', r.j);
    }
    r = await req('/api/backup');
    t.ok(r.s === 200 && r.j.files['ctv.json'] && r.j.files['ctv.json'].codes.length === 2, 'bản sao lưu có dữ liệu mã CTV', r.s);
  });
  t.section('Mã CTV — áp mã cho đơn đã tạo (CTV quên nhập mã)');
  await t.run('admin áp / gỡ mã CTV trên đơn đã có', async () => {
    const now = await view();
    let r = await req('/api/admin/ctv', { method: 'PUT', body: { ...now, ...base, selfOk: true, selfMax: 1, codes: now.codes.map(c => ({ ...c, on: c.code === 'DUYTRAN01' ? true : c.on, deals: [] })) } });
    t.ok(r.s === 200, 'đặt lại chương trình CTV cho phần thử này', r.j && r.j.error);
    const get = async id => (await req('/api/orders')).j.find(x => x.id === id);
    const fix = (id, body) => req('/api/orders/' + id + '/ctv', { method: 'POST', body });
    // đơn 10 hàm bảo hộ đặt KHÔNG có mã, khách đã chuyển khoản đủ
    r = await order(cust('0933555001', '9 Trần Hưng Đạo, Quận 1'), [line(10, p3)]);
    const o1 = r.j && (await req('/api/orders')).j.find(x => x.code === r.j.code);
    t.ok(r.s === 201 && o1 && !o1.ctv && o1.discount === 0 && o1.subtotal === 2900000, 'đơn đặt không nhập mã: không có hoa hồng, không giảm giá', r.j);
    await req('/api/orders/' + o1.id, { method: 'PUT', body: { status: 'done', paid: true, paidAmount: o1.total } });
    r = await fix(o1.id, { code: 'duytran01', preview: true });
    const pv = r.j && r.j.preview;
    t.ok(r.s === 200 && pv && pv.code === 'DUYTRAN01' && pv.custDiscount === 200000 && pv.comm === 150000 && pv.total === o1.total && pv.totalNew === o1.total - 200000 && pv.paid === o1.total && pv.over === 200000 && pv.lines[0].on && pv.lines[0].off === 20000,
      'Kiểm tra mã: khách được giảm 10 × 20.000, hoa hồng 10 × 15.000, tổng đơn mới, khách đã trả dư 200.000', pv);
    t.ok(pv.warn.some(w => /tối đa 2/.test(w)) && !pv.blocked, 'đơn vượt giới hạn 2 sản phẩm / khách → chỉ cảnh báo, admin vẫn áp được', pv.warn);
    t.ok(!(await get(o1.id)).ctv, 'Kiểm tra mã không ghi gì vào đơn');
    r = await fix(o1.id, { code: 'KHONGCO', preview: true });
    t.ok(r.s === 404 && /Không có mã CTV/.test(r.j.error), 'mã không tồn tại → báo lỗi', r.j);
    r = await fix(o1.id, { code: 'DUYTRAN01' });
    t.ok(r.s === 400 && /Chọn cách áp mã/.test(r.j.error), 'chưa chọn cách áp → không ghi', r.j);
    r = await req('/api/orders/' + o1.id + '/ctv', { method: 'POST', body: { code: 'DUYTRAN01', mode: 'discount' }, tok: false });
    t.ok(r.s === 401, 'chưa đăng nhập → không áp được mã', r.s);
    // cách 1: giảm giá cho khách theo mã
    r = await fix(o1.id, { code: 'DUYTRAN01', mode: 'discount' });
    t.ok(r.s === 200 && r.j.ctv.code === 'DUYTRAN01' && r.j.ctv.comm === 150000 && r.j.discount === 200000 && r.j.total === o1.total - 200000 && r.j.paidAmount === o1.total && r.j.ctv.added.mode === 'discount' && r.j.ctv.lines[p3.id].comm === 15000,
      'áp mã + giảm cho khách: đơn có hoa hồng 150.000, giảm 200.000, tổng đơn giảm theo, số đã nhận giữ nguyên', r.j && { ctv: r.j.ctv, discount: r.j.discount, total: r.j.total });
    t.ok(r.j.history.some(h => /Áp mã CTV DUYTRAN01/.test(h.note || '') && /khách đã trả dư 200\.000/.test(h.note)), 'lịch sử đơn ghi việc áp mã và số khách trả dư', r.j.history.slice(-1));
    let v = await view();
    t.ok(v.stats[A.id].list.some(x => x.code === o1.code || x.id === o1.id), 'đơn hiện trong số liệu của CTV ở mục Mã CTV', v.stats[A.id].list.slice(0, 2));
    r = await fix(o1.id, { code: 'DUYTRAN01', mode: 'keep' });
    t.ok(r.s === 400 && /đã có mã CTV/.test(r.j.error), 'đơn đã có mã → không áp chồng', r.j);
    // gỡ mã: bỏ hoa hồng, tổng đơn về như cũ
    r = await req('/api/orders/' + o1.id + '/ctv', { method: 'DELETE' });
    t.ok(r.s === 200 && !r.j.ctv && r.j.discount === 0 && r.j.total === o1.total && r.j.history.some(h => /Gỡ mã CTV/.test(h.note || '')), 'gỡ mã: bỏ hoa hồng, giảm giá và tổng đơn về như trước khi áp', r.j && { discount: r.j.discount, total: r.j.total });
    // cách 2: giữ nguyên tiền đơn, chỉ ghi hoa hồng
    r = await fix(o1.id, { code: 'DUYTRAN01', mode: 'keep' });
    t.ok(r.s === 200 && r.j.ctv.comm === 150000 && r.j.discount === 0 && r.j.total === o1.total && r.j.ctv.added.mode === 'keep', 'áp mã + giữ nguyên tiền đơn: chỉ ghi hoa hồng', r.j && { discount: r.j.discount, total: r.j.total, comm: r.j.ctv.comm });
    // sửa số lượng sau khi áp → hoa hồng tính lại theo mức đã ghi
    r = await req('/api/orders/' + o1.id + '/edit', { method: 'PUT', body: { items: [line(4, p3)] } });
    t.ok(r.s === 200 && r.j.ctv.comm === 60000, 'sửa số lượng sau khi áp mã → hoa hồng tính lại', r.j && r.j.ctv);
    // đơn đang có giảm giá khác: chỉ ghi được hoa hồng
    r = await order(cust('0933555002', '11 Hai Bà Trưng, Quận 3'), [line(1, p)]);
    const o2 = (await req('/api/orders')).j.find(x => x.code === r.j.code);
    await req('/api/orders/' + o2.id + '/edit', { method: 'PUT', body: { discount: 100000 } });
    r = await fix(o2.id, { code: 'DUYTRAN01', preview: true });
    t.ok(r.s === 200 && /không cộng dồn/.test(r.j.preview.blocked), 'đơn đang có giảm giá → xem trước báo chỉ ghi được hoa hồng', r.j && r.j.preview.blocked);
    r = await fix(o2.id, { code: 'DUYTRAN01', mode: 'discount' });
    t.ok(r.s === 409, 'đơn đang có giảm giá → không áp cách giảm cho khách', r.s);
    r = await fix(o2.id, { code: 'DUYTRAN01', mode: 'keep' });
    t.ok(r.s === 200 && r.j.discount === 100000 && r.j.ctv.comm === 40000, 'vẫn ghi được hoa hồng, giảm giá cũ giữ nguyên', r.j && { d: r.j.discount, c: r.j.ctv.comm });
    // đơn không có sản phẩm trong bảng giá CTV, đơn đã hủy
    r = await order(cust('0933555003', '3 Lý Tự Trọng, Quận 1'), [line(1, cheap)]);
    const o3 = (await req('/api/orders')).j.find(x => x.code === r.j.code);
    r = await fix(o3.id, { code: 'DUYTRAN01', preview: true });
    t.ok(r.s === 400 && /không có sản phẩm nào/.test(r.j.error), 'đơn không có sản phẩm thuộc bảng giá CTV → báo lỗi', r.j);
    await req('/api/orders/' + o3.id, { method: 'PUT', body: { status: 'cancelled' } });
    r = await fix(o3.id, { code: 'DUYTRAN01', mode: 'keep' });
    t.ok(r.s === 400 && /Đơn đã hủy/.test(r.j.error), 'đơn đã hủy → không áp mã', r.j);
    // mã nhập lúc đặt hàng: không gỡ ở đây
    r = await order(cust('0933555004', '8 Pasteur, Quận 3'), [line(1, p)], 'DUYTRAN01');
    const o4 = (await req('/api/orders')).j.find(x => x.code === r.j.code);
    r = await req('/api/orders/' + o4.id + '/ctv', { method: 'DELETE' });
    t.ok(o4.ctv && !o4.ctv.added && r.s === 409 && /lúc đặt hàng/.test(r.j.error), 'mã khách nhập lúc đặt → không gỡ bằng nút này', r.j);
    // đã chi hoa hồng → không gỡ được
    await req('/api/orders/' + o2.id, { method: 'PUT', body: { status: 'done' } });
    const hold = (await view()).holdDays;
    await req('/api/admin/ctv', { method: 'PUT', body: { ...(await view()), holdDays: 0 } });
    r = await req('/api/admin/ctv/' + A.id + '/payout', { method: 'POST', body: {} });
    const paidOne = (await req('/api/orders')).j.filter(x => x.ctv && x.ctv.added && x.ctv.paidAt)[0];
    if (paidOne) { r = await req('/api/orders/' + paidOne.id + '/ctv', { method: 'DELETE' }); t.ok(r.s === 409 && /Đã chi hoa hồng/.test(r.j.error), 'đã chi hoa hồng → không gỡ mã', r.j); }
    else t.ok(false, 'có đơn áp tay đã được chi hoa hồng để thử', r.j);
    await req('/api/admin/ctv', { method: 'PUT', body: { ...(await view()), holdDays: hold } });
  });
  t.section('Mã CTV — chi hoa hồng ngay trên đơn (CTV đã trừ hoa hồng khi chuyển tiền)');
  await t.run('ghi / bỏ ghi đã chi hoa hồng trên từng đơn', async () => {
    const get = async id => (await req('/api/orders')).j.find(x => x.id === id);
    const pay = (id, body) => req('/api/orders/' + id + '/ctv/pay', { method: 'POST', body });
    const unpay = id => req('/api/orders/' + id + '/ctv/pay', { method: 'DELETE' });
    // đơn 2 Kuki có mã CTV: tổng 1.700.000 (đã giảm 100.000), hoa hồng 80.000; admin đang ghi đã nhận đủ tổng đơn
    let r = await order(cust('0933666001', '21 Võ Văn Tần, Quận 3'), [line(2, p)], 'DUYTRAN01');
    let o = (await req('/api/orders')).j.find(x => x.code === r.j.code);
    t.ok(o && o.ctv.comm === 80000 && o.total === 1700000, 'đơn thử có mã CTV: hoa hồng 80.000, tổng đơn 1.700.000', o && { comm: o.ctv.comm, total: o.total });
    await req('/api/orders/' + o.id, { method: 'PUT', body: { paid: true, paidAmount: o.total } });
    const before = (await view()).stats[A.id];
    r = await pay(o.id, { amount: 0, inOrder: true });
    t.ok(r.s === 400 && /lớn hơn 0/.test(r.j.error), 'số tiền 0 → không ghi', r.j);
    r = await req('/api/orders/' + o.id + '/ctv/pay', { method: 'POST', body: { inOrder: true }, tok: false });
    t.ok(r.s === 401, 'chưa đăng nhập → không ghi chi được', r.s);
    // CTV giữ lại khi chuyển tiền đơn → trừ thẳng vào đơn
    r = await pay(o.id, { inOrder: true, note: 'CTV chuyển 1.620.000' });
    t.ok(r.s === 200 && r.j.ctv.paidAt > 0 && r.j.ctv.inOrder === true && r.j.ctv.payOne === true && r.j.ctv.payNote === 'CTV chuyển 1.620.000' && r.j.paidAmount === 1620000 && r.j.total === 1700000,
      'ghi đã chi + trừ thẳng vào đơn: tổng đơn giữ nguyên, số đã nhận tự sửa thành tổng đơn − hoa hồng', r.j && { ctv: r.j.ctv, paidAmount: r.j.paidAmount });
    t.ok(r.j.history.some(h => /Đã chi hoa hồng CTV DUYTRAN01: 80\.000/.test(h.note || '') && /trừ thẳng vào đơn/.test(h.note)), 'lịch sử đơn ghi khoản chi hoa hồng', r.j.history.slice(-1));
    let v = await view(), s = v.stats[A.id];
    t.ok(s.paid === before.paid + 80000 && s.ready === before.ready, 'mục Mã CTV: khoản này tính vào “đã chi”, không còn chờ chi theo đợt', { paid: s.paid, was: before.paid, ready: s.ready });
    // số liệu cho bảng Đối soát hoa hồng cuối tháng: phát sinh theo tháng đặt đơn, đã chi theo tháng chi, phần CTV tự giữ lại
    const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7), bm = s.byMonth[ym] || {}, bm0 = (before.byMonth || {})[ym] || { comm: 0, orders: 0, paid: 0, kept: 0 };
    t.ok(s.kept === (before.kept || 0) + 80000 && bm.paid === bm0.paid + 80000 && bm.kept === bm0.kept + 80000 && bm.comm === bm0.comm && bm.orders === bm0.orders && bm.comm >= 80000,
      'đối soát theo tháng: khoản vừa chi vào “đã chi” của tháng này + phần CTV tự giữ lại; “phát sinh” của tháng không đổi', { bm, bm0, kept: s.kept });
    t.ok(s.wait + s.hold + s.ready + s.paid === Object.values(s.byMonth).reduce((n, x) => n + x.comm, 0) && s.paid === Object.values(s.byMonth).reduce((n, x) => n + x.paid, 0),
      'đối soát: cộng các tháng = tổng hoa hồng (chưa chi + đã chi) và tổng đã chi', { sum: s.wait + s.hold + s.ready + s.paid, paid: s.paid });
    r = await pay(o.id, { inOrder: true });
    t.ok(r.s === 409, 'đã ghi chi rồi → không ghi lần hai', r.s);
    r = await req('/api/orders/' + o.id + '/ctv', { method: 'DELETE' });
    t.ok(r.s === 409, 'đã chi hoa hồng → không gỡ mã CTV', r.s);
    // bỏ ghi: mọi thứ về như cũ
    r = await unpay(o.id);
    t.ok(r.s === 200 && !r.j.ctv.paidAt && !r.j.ctv.inOrder && r.j.ctv.comm === 80000 && r.j.paidAmount === 1700000, 'bỏ ghi: hoa hồng về chưa chi, số đã nhận về bằng tổng đơn', r.j && { ctv: r.j.ctv, paidAmount: r.j.paidAmount });
    // số thực chi khác bảng giá + admin đã tự ghi số đã nhận khác tổng đơn → không tự sửa số đã nhận
    await req('/api/orders/' + o.id, { method: 'PUT', body: { paid: true, paidAmount: 1600000 } });
    r = await pay(o.id, { amount: 100000, inOrder: true });
    t.ok(r.s === 200 && r.j.ctv.comm === 100000 && r.j.ctv.commCalc === 80000 && r.j.paidAmount === 1600000, 'chi 100.000 (bảng giá 80.000): ghi theo số thực chi, số đã nhận admin tự ghi thì giữ nguyên', r.j && { ctv: r.j.ctv, paidAmount: r.j.paidAmount });
    r = await unpay(o.id);
    t.ok(r.s === 200 && r.j.ctv.comm === 80000 && r.j.ctv.commCalc === undefined && r.j.paidAmount === 1600000, 'bỏ ghi: hoa hồng về mức theo bảng giá', r.j && r.j.ctv);
    // chưa ghi đã nhận tiền: bật "Đã nhận tiền" sau khi trừ hoa hồng → mặc định nhận tổng đơn − hoa hồng
    await req('/api/orders/' + o.id, { method: 'PUT', body: { paid: false } });
    await pay(o.id, { inOrder: true });
    r = await req('/api/orders/' + o.id, { method: 'PUT', body: { paid: true } });
    t.ok(r.s === 200 && r.j.paidAmount === 1620000, 'hoa hồng đã trừ vào đơn → bật Đã nhận tiền mặc định = tổng đơn − hoa hồng', r.j && r.j.paidAmount);
    await unpay(o.id);
    // chuyển khoản riêng: tiền đơn không đổi
    await req('/api/orders/' + o.id, { method: 'PUT', body: { paid: true, paidAmount: 1700000 } });
    r = await pay(o.id, { inOrder: false });
    t.ok(r.s === 200 && r.j.ctv.paidAt > 0 && r.j.ctv.inOrder === false && r.j.paidAmount === 1700000, 'đã chuyển khoản riêng cho CTV: chỉ đánh dấu đã chi, tiền đơn giữ nguyên', r.j && { ctv: r.j.ctv, paidAmount: r.j.paidAmount });
    // đơn đã ghi chi rồi bị hủy → trừ lại vào lần chi sau (luật cũ)
    await req('/api/orders/' + o.id, { method: 'PUT', body: { status: 'cancelled' } });
    v = await view(); s = v.stats[A.id];
    t.ok(s.back >= 80000, 'đơn đã ghi chi rồi bị hủy → hoa hồng chờ trừ lại vào lần chi sau', { back: s.back });
    // khoản chi theo đợt ở mục Mã CTV không bỏ được ở đây; đơn chưa có mã thì không ghi được
    const bulk = (await req('/api/orders')).j.find(x => x.ctv && x.ctv.paidAt && !x.ctv.payOne && x.status !== 'cancelled');
    if (bulk) { r = await unpay(bulk.id); t.ok(r.s === 409 && /theo đợt/.test(r.j.error), 'khoản chi theo đợt → không bỏ ghi ở chi tiết đơn', r.j); }
    r = await order(cust('0933666002', '5 Điện Biên Phủ, Bình Thạnh'), [line(1, cheap)]);
    const plain = (await req('/api/orders')).j.find(x => x.code === r.j.code);
    r = await pay(plain.id, { inOrder: true });
    t.ok(r.s === 400 && /chưa có mã CTV/.test(r.j.error), 'đơn chưa có mã CTV → báo áp mã trước', r.j);
  });
  // dọn 3 sản phẩm thử (đơn cũ vẫn giữ nguyên tên / giá đã lưu)
  for (const x of [p, p2, p3]) if (x && x.id) await req('/api/products/' + x.id, { method: 'DELETE' });
};
