/*
 * Kho hàng + Kế toán nội bộ (quản trị)
 *   Kho (nhân viên + admin): tồn kho, phiếu nhập / xuất / kiểm kê, lịch sử kho, bán offline
 *   Kế toán (chỉ admin): sổ thu chi có / không hóa đơn, báo cáo lãi lỗ theo ngày / tuần / tháng / quý / năm
 *
 *  data/stock-moves.json: [{ id, code, type: in|out|count, reason, date, lines: [{ id, name, key, label, qty, cost, before, after }],
 *                            value, vendor, invoice, invoiceNo, method, note, by, createdAt, entryId?, voided?, voidedAt?, voidedBy? }]
 *  data/ledger.json:      [{ id, kind: expense|income, cat, amount, date, invoice, invoiceNo, vendor, method, note, file, by, createdAt,
 *                            updatedAt?, auto?, moveId? }]
 */
const books = require('../lib/books');

module.exports = function mountBooks(router, h) {
  const { adminOnly, staffOk, read, writeFile, products, genId, makeCode, int, str, VKEY, variantText, sumBy, needOf, shortages, shortText,
    applyNeed, costOf, newConfirm, markPaid, SOURCES, settings } = h;
  const isAdmin = req => req.user && req.user.role === 'admin';
  const today = () => books.vnDate(Date.now());
  // ngày chọn (YYYY-MM-DD, giờ VN) → mốc thời gian: hôm nay = lúc này; ngày khác = 12:00 ngày đó
  const dayMs = d => d === today() ? Date.now() : Date.parse(d + 'T12:00:00+07:00');
  const pickDay = d => books.okDay(d) && d <= today() ? d : today();
  const range = q => {
    let from = books.okDay(q.from) ? q.from : today().slice(0, 8) + '01', to = books.okDay(q.to) ? q.to : today();
    if (from > to) [from, to] = [to, from];
    if (Date.parse(to) - Date.parse(from) > 3700 * 864e5) from = new Date(Date.parse(to) - 3700 * 864e5).toISOString().slice(0, 10);
    return { from, to };
  };
  const label = (p, key) => (key ? variantText(p, key).replace(/^\s*[·(-]\s*|\)\s*$/g, '').trim() : '');
  const ledger = () => read('ledger.json', []);
  const moves = () => read('stock-moves.json', []);

  /* ─── Kho: danh sách tồn kho ─── */
  router.get('/admin/stock', staffOk, (req, res) => {
    const adm = isAdmin(req), low = settings.all().shop.lowStock;
    const list = products().map(p => ({
      id: p.id, name: p.name, img: p.img || '', cat: p.cat, price: p.price, ...(p.sizeAdd ? { sizeAdd: p.sizeAdd } : {}), visible: p.visible !== false, stock: Number(p.stock) || 0,
      sizes: p.sizes, colors: p.colors, ...(p.stockBy ? { stockBy: p.stockBy } : {}), low: (Number(p.stock) || 0) <= low,
      ...(adm ? { cost: Number(p.cost) || 0, value: (Number(p.stock) || 0) * (Number(p.cost) || 0) } : {}),
    }));
    res.json({ products: list, lowStock: low, admin: adm, today: today(), moves: moves().slice(0, 12).map(m => adm ? m : strip(m)) });
  });
  const strip = m => ({ ...m, value: undefined, lines: (m.lines || []).map(l => ({ ...l, cost: undefined })) });

  // sửa giá vốn bằng tay (admin) — ví dụ khi bắt đầu dùng, chưa có phiếu nhập
  router.put('/admin/stock/cost', adminOnly, (req, res) => {
    const b = req.body || {}, list = products(), p = list.find(x => x.id === b.id);
    if (!p) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
    p.cost = int(b.cost, 0, 1e9); p.updatedAt = Date.now(); p.updatedBy = req.user.email;
    writeFile('products.json', list);
    res.json({ id: p.id, cost: p.cost });
  });

  /* ─── Phiếu kho ─── */
  // dòng phiếu: { id, key ("size::màu" khi sản phẩm chia tồn theo biến thể), qty | actual (kiểm kê), cost (nhập mua) }
  function cleanLines(raw, type, catalog) {
    const out = [];
    for (const l of (Array.isArray(raw) ? raw.slice(0, 80) : [])) {
      if (!l || !l.id) continue;
      const p = catalog.find(x => x.id === l.id);
      if (!p) return { error: 'Không tìm thấy sản phẩm trong danh sách — tải lại trang.' };
      let key = '';
      if (p.stockBy) {
        key = String(l.key || '');
        if (p.stockBy[key] === undefined) return { error: `Chọn size / màu cho "${p.name}".` };
      }
      const qty = type === 'count' ? int(l.actual, 0, 1e6, -1) : int(l.qty, 0, 1e6, 0);
      if (type === 'count' ? qty < 0 : qty < 1) return { error: type === 'count' ? `Nhập số đếm thực tế cho "${p.name}".` : `Số lượng của "${p.name}" phải từ 1 trở lên.` };
      const same = out.find(x => x.id === p.id && x.key === key);
      if (same) { if (type === 'count') same.qty = qty; else same.qty += qty; continue; }
      out.push({ id: p.id, name: p.name, key, label: label(p, key), qty, cost: l.cost !== undefined && l.cost !== '' ? int(l.cost, 0, 1e9) : null });
    }
    if (!out.length) return { error: 'Phiếu cần ít nhất 1 sản phẩm.' };
    return { lines: out };
  }
  const have = (p, key) => (key ? Number(p.stockBy[key]) || 0 : Number(p.stock) || 0);
  function setHave(p, key, n) {
    n = Math.max(0, Math.round(n));
    if (key) { p.stockBy[key] = n; p.stock = sumBy(p.stockBy); } else p.stock = n;
  }
  const PREFIX = { in: 'PN-', out: 'PX-', count: 'KK-' };

  router.post('/admin/stock/moves', staffOk, (req, res) => {
    const b = req.body || {}, type = ['in', 'out', 'count'].includes(b.type) ? b.type : '';
    if (!type) return res.status(400).json({ error: 'Chọn loại phiếu: nhập, xuất hoặc kiểm kê.' });
    const reasons = type === 'in' ? books.MOVE_IN : type === 'out' ? books.MOVE_OUT : { count: 'Kiểm kê' };
    const reason = reasons[b.reason] ? b.reason : Object.keys(reasons)[0];
    const catalog = products(), cl = cleanLines(b.lines, type, catalog);
    if (cl.error) return res.status(400).json({ error: cl.error });
    const lines = cl.lines, adm = isAdmin(req);
    if (type === 'in' && reason === 'purchase' && lines.some(l => l.cost == null)) return res.status(400).json({ error: 'Nhập giá nhập (giá vốn 1 cái) cho từng sản phẩm.' });
    if (type === 'out') {
      const short = lines.filter(l => { const p = catalog.find(x => x.id === l.id); return l.qty > have(p, l.key); });
      if (short.length) return res.status(409).json({ error: 'Không đủ hàng: ' + short.map(l => `"${l.name}"${l.label ? ' (' + l.label + ')' : ''} cần ${l.qty}, kho còn ${have(catalog.find(x => x.id === l.id), l.key)}`).join('; ') + '.' });
    }
    const date = pickDay(b.date), list = moves(), now = Date.now();
    let value = 0, loss = 0;
    for (const l of lines) {
      const p = catalog.find(x => x.id === l.id), before = have(p, l.key), cost0 = Number(p.cost) || 0;
      if (type === 'in') {
        // giá vốn bình quân gia quyền: (tồn × giá vốn cũ + số nhập × giá nhập) / tồn mới
        if (l.cost != null && (reason === 'purchase' || reason === 'opening')) {
          const stock = Number(p.stock) || 0;
          l.costBefore = cost0;
          p.cost = cost0 > 0 && stock > 0 ? Math.round((stock * cost0 + l.qty * l.cost) / (stock + l.qty)) : l.cost;
        } else l.cost = cost0;
        setHave(p, l.key, before + l.qty);
        value += l.qty * l.cost;
      } else if (type === 'out') {
        l.cost = cost0; setHave(p, l.key, before - l.qty); value += l.qty * cost0;
      } else {
        l.cost = cost0; l.diff = l.qty - before; setHave(p, l.key, l.qty);
        if (l.diff < 0) loss += -l.diff * cost0;
        value += l.diff * cost0;
      }
      l.before = before; l.after = have(p, l.key);
    }
    if (type === 'count' && lines.every(l => !l.diff)) return res.status(400).json({ error: 'Số đếm khớp với tồn kho — không có gì thay đổi.' });
    writeFile('products.json', catalog);
    const m = {
      id: genId('mv'), code: makeCode(PREFIX[type], 5, list), type, reason, date, lines, value,
      vendor: str(b.vendor, 120), invoice: !!b.invoice, invoiceNo: str(b.invoiceNo, 60), method: books.METHODS[b.method] ? b.method : 'cash',
      note: str(b.note, 500), by: req.user.email, createdAt: now,
    };
    // tự ghi vào sổ thu chi: nhập mua = tiền chi ra (có thể tắt nếu đã trả trước / ghi riêng); xuất mẫu / tặng / hỏng, hao hụt kiểm kê = chi phí theo giá vốn
    const amt = type === 'in' ? (reason === 'purchase' && b.record !== false ? value : 0) : type === 'out' ? value : loss;
    if (amt > 0) {
      const led = ledger(), cat = type === 'in' ? 'purchase' : type === 'out' ? reason : 'damaged';
      const e = { id: genId('le'), kind: 'expense', cat, amount: amt, date, invoice: type === 'in' ? m.invoice : false, invoiceNo: type === 'in' ? m.invoiceNo : '',
        vendor: m.vendor, method: type === 'in' ? m.method : 'other', note: (m.code + ' · ' + lines.map(l => l.qty + '× ' + l.name).join(', ') + (m.note ? ' — ' + m.note : '')).slice(0, 500),
        file: '', by: req.user.email, createdAt: now, auto: true, moveId: m.id };
      led.unshift(e); writeFile('ledger.json', led); m.entryId = e.id;
    }
    list.unshift(m);
    writeFile('stock-moves.json', list);
    res.status(201).json(adm ? m : strip(m));
  });

  // hủy phiếu (admin): trả tồn kho về như trước phiếu + bỏ dòng chi tự ghi. Phiếu vẫn giữ trong lịch sử (gạch ngang)
  router.post('/admin/stock/moves/:id/void', adminOnly, (req, res) => {
    const list = moves(), m = list.find(x => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });
    if (m.voided) return res.status(400).json({ error: 'Phiếu này đã hủy rồi.' });
    const catalog = products();
    if (m.type === 'in') {
      const short = m.lines.filter(l => { const p = catalog.find(x => x.id === l.id); return p && (!l.key || p.stockBy && p.stockBy[l.key] !== undefined) && have(p, l.key) < l.qty; });
      if (short.length) return res.status(409).json({ error: 'Không hủy được: hàng của phiếu đã bán / xuất bớt (' + short.map(l => `"${l.name}" còn ${have(catalog.find(x => x.id === l.id), l.key)}/${l.qty}`).join('; ') + '). Dùng phiếu xuất hoặc kiểm kê để điều chỉnh.' });
    }
    for (const l of m.lines) {
      const p = catalog.find(x => x.id === l.id); if (!p || (l.key && (!p.stockBy || p.stockBy[l.key] === undefined))) continue;
      const cur = have(p, l.key);
      if (m.type === 'in') {
        // giá vốn: chưa có giao dịch nào sau phiếu → về đúng giá vốn cũ; đã bán / xuất bớt → giữ giá vốn hiện tại (hàng đã bán tính theo giá lúc bán)
        if (l.costBefore != null && Number(p.stock) === l.after && !l.key) p.cost = l.costBefore;
        else if (l.costBefore != null && l.key && have(p, l.key) === l.after) p.cost = l.costBefore;
        setHave(p, l.key, cur - l.qty);
      } else if (m.type === 'out') setHave(p, l.key, cur + l.qty);
      else setHave(p, l.key, cur - (l.diff || 0));
    }
    writeFile('products.json', catalog);
    if (m.entryId) { const led = ledger().filter(e => e.id !== m.entryId); writeFile('ledger.json', led); }
    Object.assign(m, { voided: true, voidedAt: Date.now(), voidedBy: req.user.email, voidNote: str((req.body || {}).reason, 200) });
    writeFile('stock-moves.json', list);
    res.json(m);
  });

  // lịch sử kho: phiếu kho + hàng bán theo đơn (web / offline) trong khoảng ngày; id = lọc 1 sản phẩm
  router.get('/admin/stock/history', staffOk, (req, res) => {
    const { from, to } = range(req.query), pid = str(req.query.id, 40), adm = isAdmin(req), rows = [];
    const inR = d => d >= from && d <= to;
    for (const m of moves()) {
      if (!inR(m.date)) continue;
      for (const l of m.lines) {
        if (pid && l.id !== pid) continue;
        const q = m.type === 'in' ? l.qty : m.type === 'out' ? -l.qty : l.diff || 0;
        rows.push({ at: m.createdAt, date: m.date, kind: m.type, reason: m.reason, code: m.code, ref: m.id, id: l.id, name: l.name, label: l.label, qty: q,
          before: l.before, after: l.after, ...(adm ? { cost: l.cost } : {}), note: [m.vendor, m.note].filter(Boolean).join(' · '), by: m.by, voided: !!m.voided });
      }
    }
    for (const o of read('orders.json', [])) {
      const d = books.vnDate(o.createdAt); if (!inR(d)) continue;
      for (const it of o.items || []) {
        if (it.custom || (pid && it.id !== pid)) continue;
        rows.push({ at: o.createdAt, date: d, kind: 'sale', reason: o.source ? 'offline' : 'web', code: o.code, ref: o.id, id: it.id, name: it.name,
          label: [it.size !== 'One size' ? it.size : '', it.colorName || ''].filter(Boolean).join(' · '), qty: -(Number(it.qty) || 0),
          ...(adm ? { cost: o.costs ? o.costs[it.id] : undefined } : {}), note: (o.customer || {}).name || '', by: o.createdBy || '', voided: o.status === 'cancelled' });
      }
    }
    rows.sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1));
    res.json({ from, to, rows: rows.slice(0, 3000), total: rows.length });
  });
  router.get('/admin/stock/moves', staffOk, (req, res) => {
    const { from, to } = range(req.query), adm = isAdmin(req);
    res.json(moves().filter(m => m.date >= from && m.date <= to).map(m => adm ? m : strip(m)));
  });

  /* ─── Bán offline: nhập tay giá bán thực tế → tạo đơn đã hoàn tất + đã thu tiền, trừ kho, ghi giá vốn ─── */
  // { date, customer: { name, phone }, channel, items: [{ id, size, color, qty, price }], discount, pay: cash|bank|card|momo, note }
  router.post('/admin/books/sale', staffOk, (req, res) => {
    const b = req.body || {}, catalog = products(), items = [];
    for (const it of (Array.isArray(b.items) ? b.items.slice(0, 60) : [])) {
      if (!it || !it.id) continue;
      const p = catalog.find(x => x.id === it.id);
      if (!p) return res.status(400).json({ error: 'Không tìm thấy sản phẩm — tải lại trang.' });
      const size = p.sizes.includes(it.size) ? it.size : p.sizes[0];
      const pc = p.colors.find(c => c[0] === it.color) || p.colors[0];
      const list = require('../lib/sizeprice').sizePrice(p, size);   // giá niêm yết của size (giá bán + phần cộng thêm theo size)
      const qty = int(it.qty, 1, 999, 1), price = it.price !== undefined && it.price !== '' ? int(it.price, 0, 1e9) : list;
      const same = items.find(x => x.id === p.id && x.size === size && x.color === pc[0]);
      if (same) { same.qty += qty; same.line = same.qty * same.price; continue; }
      items.push({ id: p.id, name: p.name, img: p.img || '', size, color: pc[0], ...(pc[2] ? { colorName: pc[2] } : {}), price, qty, line: price * qty, ...(price !== list ? { listPrice: list } : {}) });
    }
    if (!items.length) return res.status(400).json({ error: 'Chọn ít nhất 1 sản phẩm.' });
    const need = needOf(items), short = shortages(catalog, need);
    if (short.length) return res.status(409).json({ error: 'Không đủ hàng: ' + shortText(short) + '. Nhập kho trước (Kho hàng → Nhập hàng).' });
    const subtotal = items.reduce((s, x) => s + x.line, 0), discount = Math.min(subtotal, int(b.discount, 0, 1e10)), total = subtotal - discount;
    const c = b.customer && typeof b.customer === 'object' ? b.customer : {};
    const channel = SOURCES[b.channel] ? b.channel : 'walkin', date = pickDay(b.date), at = dayMs(date), by = req.user.email;
    const pay = ['cash', 'bank', 'momo', 'zalopay', 'vnpay'].includes(b.pay) ? b.pay : 'cash';
    const orders = read('orders.json', []);
    const order = {
      id: genId('ord'), code: makeCode('#DC-', 6, orders), createdAt: at, status: 'done', offline: true,
      customer: { name: str(c.name, 80) || 'Khách lẻ', phone: str(c.phone, 20), email: '', address: '', ward: '', city: '', note: '' },
      pay, ship: 'pickup', lang: 'vi', items, subtotal, discount, shipping: 0, total, promo: '', source: channel, createdBy: by,
      vatRate: settings.vatRate(at), carrier: '', trackingCode: '', adminNote: str(b.note, 1000),
      history: [{ at: Date.now(), status: 'done', by, note: 'Bán offline · ' + SOURCES[channel] + (date !== today() ? ' · ngày bán ' + date.split('-').reverse().join('/') : '') }],
      confirm: newConfirm(), stockReturned: false, ...costOf(items, catalog),
    };
    order.confirm.email = { status: 'none' };
    markPaid('orders', order, by, total, 'Bán offline');
    order.paidAt = at;
    applyNeed(need, -1, catalog);
    orders.unshift(order);
    writeFile('orders.json', orders);
    res.status(201).json({ id: order.id, code: order.code, total, cogs: isAdmin(req) ? order.cogs : undefined, date });
  });
  router.get('/admin/books/sales', staffOk, (req, res) => {
    const { from, to } = range(req.query), adm = isAdmin(req);
    res.json(read('orders.json', []).filter(o => o.source && o.offline && o.status !== 'cancelled').filter(o => { const d = books.vnDate(o.createdAt); return d >= from && d <= to; })
      .map(o => ({ id: o.id, code: o.code, date: books.vnDate(o.createdAt), customer: o.customer.name, phone: o.customer.phone, channel: o.source, pay: o.pay,
        items: o.items.map(i => ({ name: i.name, qty: i.qty, price: i.price, size: i.size, colorName: i.colorName || '' })), total: o.total, ...(adm ? { cogs: o.cogs || 0 } : {}), by: o.createdBy })));
  });

  /* ─── Sổ thu chi (admin) ─── */
  router.get('/admin/books/meta', staffOk, (req, res) => res.json({ expense: books.EXPENSE_CATS, income: books.INCOME_CATS, nonCash: [...books.NON_CASH], methods: books.METHODS,
    moveIn: books.MOVE_IN, moveOut: books.MOVE_OUT, channels: SOURCES, today: today(), admin: isAdmin(req) }));
  router.get('/admin/books/entries', adminOnly, (req, res) => {
    const { from, to } = range(req.query);
    res.json(ledger().filter(e => e.date >= from && e.date <= to));
  });
  router.post('/admin/books/entries', adminOnly, (req, res) => {
    const b = req.body || {};
    if (b.cat === 'purchase' || books.NON_CASH.has(b.cat)) return res.status(400).json({ error: 'Nhập hàng / hàng mẫu / tặng / hỏng ghi qua Kho hàng (phiếu nhập / xuất) để tồn kho và giá vốn khớp.' });
    const c = books.cleanEntry(b); if (c.error) return res.status(400).json({ error: c.error });
    const led = ledger(), e = { id: genId('le'), ...c.entry, date: pickDay(c.entry.date), by: req.user.email, createdAt: Date.now() };
    led.unshift(e); writeFile('ledger.json', led);
    res.status(201).json(e);
  });
  router.put('/admin/books/entries/:id', adminOnly, (req, res) => {
    const led = ledger(), i = led.findIndex(e => e.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Không tìm thấy dòng này.' });
    const b = req.body || {}, old = led[i];
    if (old.auto) {
      // dòng tự ghi từ phiếu kho: chỉ sửa thông tin hóa đơn / ghi chú; số tiền theo phiếu
      led[i] = { ...old, invoice: b.invoice !== undefined ? !!b.invoice : old.invoice, invoiceNo: b.invoiceNo !== undefined ? str(b.invoiceNo, 60) : old.invoiceNo,
        file: /^\/assets\/uploads\/[\w.-]+$/.test(b.file || '') ? b.file : b.file === '' ? '' : old.file, note: b.note !== undefined ? str(b.note, 500) : old.note, updatedAt: Date.now(), updatedBy: req.user.email };
    } else {
      if (b.cat === 'purchase' || books.NON_CASH.has(b.cat)) return res.status(400).json({ error: 'Loại chi này ghi qua Kho hàng.' });
      const c = books.cleanEntry(b, old); if (c.error) return res.status(400).json({ error: c.error });
      led[i] = { ...old, ...c.entry, date: pickDay(c.entry.date), updatedAt: Date.now(), updatedBy: req.user.email };
    }
    writeFile('ledger.json', led);
    res.json(led[i]);
  });
  router.delete('/admin/books/entries/:id', adminOnly, (req, res) => {
    const led = ledger(), e = led.find(x => x.id === req.params.id);
    if (!e) return res.status(404).json({ error: 'Không tìm thấy dòng này.' });
    if (e.auto) return res.status(400).json({ error: 'Dòng này ghi tự động từ phiếu kho ' + ((moves().find(m => m.id === e.moveId) || {}).code || '') + ' — hủy phiếu ở Kho hàng → Lịch sử.' });
    writeFile('ledger.json', led.filter(x => x.id !== e.id));
    res.json({ ok: true });
  });

  /* ─── Báo cáo (admin) ─── */
  router.get('/admin/books/report', adminOnly, (req, res) => res.json(books.report(range(req.query))));
};
