/*
 * Kế toán nội bộ + kho (quản trị → Kho hàng, Kế toán)
 *
 *  Doanh thu tự ghi nhận (không nhập tay):
 *    - đơn hàng đã nhận tiền (web: SePay / chuyển khoản / MoMo / ZaloPay / thẻ, COD khi giao xong, tiền mặt; đơn tạo tay = bán offline)
 *      → ghi vào ngày nhận tiền (paidAt), số tiền = paidAmount; đơn hủy không tính
 *    - đã hoàn tiền cho khách (refunded) trên đơn / đăng ký chưa hủy: dòng "Hoàn tiền khách" ghi giảm doanh thu + tiền ra vào ngày hoàn (refundAt)
 *      (đơn đã hủy thì cả tiền nhận lẫn tiền hoàn đều không tính)
 *    - học phí đã thu (đăng ký khóa học)
 *  Giá vốn hàng bán (COGS): giá vốn từng dòng hàng chụp lúc đặt đơn (item.cost), đơn cũ chưa có thì lấy giá vốn hiện tại của sản phẩm
 *  Sổ thu chi (data/ledger.json): chi phí có / không hóa đơn, thu khác; phiếu kho tự sinh dòng chi (nhập hàng = tiền ra,
 *    hàng mẫu / tặng / hỏng / hao hụt = chi phí theo giá vốn, không phải tiền ra)
 *  Kho (data/stock-moves.json): phiếu nhập / xuất / kiểm kê; giá vốn sản phẩm = bình quân gia quyền sau mỗi lần nhập mua
 */
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./paths');

const EXPENSE_CATS = {
  rent: 'Mặt bằng', salary: 'Lương & thưởng', utility: 'Điện, nước, internet', ads: 'Quảng cáo & marketing',
  shipping: 'Vận chuyển', payfee: 'Phí thanh toán & ngân hàng', equipment: 'Thiết bị & sửa chữa', supplies: 'Vật tư, văn phòng phẩm',
  tax: 'Thuế & lệ phí', sample: 'Hàng mẫu / gửi đại lý', gift: 'Hàng tặng / KOL', damaged: 'Hàng hỏng, hao hụt',
  internal: 'Hàng dùng nội bộ', purchase: 'Nhập hàng (vào kho)', other: 'Chi khác',
};
const INCOME_CATS = { other_in: 'Thu khác', service: 'Dịch vụ (setup, cho thuê…)', sponsor: 'Tài trợ, hợp tác', wholesale: 'Bán sỉ không qua kho' };
// dòng chi không phải tiền ra (giá trị hàng trong kho đem đi mẫu / tặng / hỏng)
const NON_CASH = new Set(['sample', 'gift', 'damaged', 'internal']);
const METHODS = { cash: 'Tiền mặt', bank: 'Chuyển khoản', card: 'Thẻ', other: 'Khác' };
const MOVE_IN = { purchase: 'Nhập mua', return: 'Khách trả / nhập lại', opening: 'Tồn đầu kỳ' };
const MOVE_OUT = { sample: 'Hàng mẫu / gửi đại lý', gift: 'Tặng / KOL / marketing', damaged: 'Hỏng / hao hụt', internal: 'Dùng nội bộ' };
const PAY_GROUP = { bank: 'Chuyển khoản / QR', momo: 'MoMo', zalopay: 'ZaloPay', vnpay: 'Thẻ (VNPay)', installment: 'Trả góp', cod: 'COD', cash: 'Tiền mặt' };
const SOURCE_VI = { phone: 'Điện thoại', facebook: 'Facebook', zalo: 'Zalo', walkin: 'Tại cửa hàng / phòng tập', agent: 'Đại lý', event: 'Sự kiện / hội chợ', other: 'Offline khác' };

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); } catch { return d; } };
const vnDate = ms => new Date(Number(ms) + 7 * 3600e3).toISOString().slice(0, 10);
const okDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s));
const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const money = v => Math.max(0, Math.min(1e11, Math.round(Number(v) || 0)));

/* ─── sổ thu chi ─── */
function cleanEntry(b, base = {}) {
  const kind = (b.kind || base.kind) === 'income' ? 'income' : 'expense';
  const cats = kind === 'income' ? INCOME_CATS : EXPENSE_CATS;
  const cat = cats[b.cat] ? b.cat : cats[base.cat] ? base.cat : kind === 'income' ? 'other_in' : 'other';
  const amount = money(b.amount !== undefined ? b.amount : base.amount);
  if (!amount) return { error: 'Nhập số tiền lớn hơn 0.' };
  const date = okDay(b.date) ? b.date : okDay(base.date) ? base.date : vnDate(Date.now());
  const file = /^\/assets\/uploads\/[\w.-]+$/.test(b.file || '') ? b.file : b.file === '' ? '' : base.file || '';
  return {
    entry: {
      kind, cat, amount, date,
      invoice: b.invoice !== undefined ? !!b.invoice : !!base.invoice,
      invoiceNo: str(b.invoiceNo !== undefined ? b.invoiceNo : base.invoiceNo, 60),
      vendor: str(b.vendor !== undefined ? b.vendor : base.vendor, 120),
      method: METHODS[b.method] ? b.method : METHODS[base.method] ? base.method : 'cash',
      note: str(b.note !== undefined ? b.note : base.note, 500),
      file,
    },
  };
}

/* ─── báo cáo ─── */
// chia khoảng thời gian thành cột biểu đồ: ≤ 31 ngày theo ngày, ≤ 120 ngày theo tuần (thứ 2), còn lại theo tháng
function bucketOf(from, to) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  return days <= 31 ? 'day' : days <= 120 ? 'week' : 'month';
}
function bucketKey(d, unit) {
  if (unit === 'day') return d;
  if (unit === 'month') return d.slice(0, 7);
  const dt = new Date(d + 'T00:00:00Z'), wd = (dt.getUTCDay() + 6) % 7;
  return new Date(dt.getTime() - wd * 864e5).toISOString().slice(0, 10);
}
function bucketList(from, to, unit) {
  const out = [], seen = new Set();
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 864e5) {
    const k = bucketKey(new Date(t).toISOString().slice(0, 10), unit);
    if (!seen.has(k)) { seen.add(k); out.push(k); }
  }
  return out;
}
const bucketLabel = (k, unit) => unit === 'month' ? 'T' + Number(k.slice(5, 7)) + '/' + k.slice(2, 4) : k.slice(8, 10) + '/' + k.slice(5, 7);

// giá vốn 1 dòng: số chụp lúc bán (order.costs), đơn cũ chưa có thì lấy giá vốn hiện tại
function itemCost(it, prodMap, costs) {
  if (!it || it.custom) return 0;
  const c = costs && costs[it.id] != null ? Number(costs[it.id]) : Number((prodMap[it.id] || {}).cost);
  return (Number.isFinite(c) ? c : 0) * (Number(it.qty) || 0);
}
function report({ from, to }) {
  const orders = readJ('orders.json', []), regs = readJ('registrations.json', []);
  const ledger = readJ('ledger.json', []), moves = readJ('stock-moves.json', []), prods = readJ('products.json', []);
  const prodMap = Object.fromEntries(prods.map(p => [p.id, p]));
  const unit = bucketOf(from, to), keys = bucketList(from, to, unit);
  const series = Object.fromEntries(keys.map(k => [k, { key: k, label: bucketLabel(k, unit), revenue: 0, cogs: 0, opex: 0, net: 0, cashIn: 0, cashOut: 0 }]));
  const inRange = d => d >= from && d <= to;
  const T = { revenue: 0, revWeb: 0, revOffline: 0, revCourse: 0, revOther: 0, cogs: 0, opex: 0, opexInv: 0, opexNoInv: 0, nonCash: 0, purchase: 0, cashIn: 0, cashOut: 0, orders: 0, units: 0 };
  const byChannel = {}, byPay = {}, byCat = {}, top = {}, journal = [];
  const add = (m, k, label, amt, n = 1) => { const x = m[k] = m[k] || { k, label, amount: 0, count: 0 }; x.amount += amt; x.count += n; };

  for (const o of orders) {
    if (!o.paid || o.status === 'cancelled') continue;
    const d = vnDate(o.paidAt || o.createdAt); if (!inRange(d)) continue;
    const amt = Number(o.paidAmount != null ? o.paidAmount : o.total) || 0;
    const cogs = (o.items || []).reduce((s, it) => s + itemCost(it, prodMap, o.costs), 0);
    const off = !!o.source;
    T.revenue += amt; T.cogs += cogs; T.cashIn += amt; T.orders++;
    if (off) T.revOffline += amt; else T.revWeb += amt;
    add(byChannel, off ? 'off_' + o.source : 'web', off ? 'Offline · ' + (SOURCE_VI[o.source] || 'Khác') : 'Website', amt);
    add(byPay, o.pay || 'other', PAY_GROUP[o.pay] || 'Khác', amt);
    const s = series[bucketKey(d, unit)]; if (s) { s.revenue += amt; s.cogs += cogs; s.cashIn += amt; }
    for (const it of o.items || []) {
      const q = Number(it.qty) || 0; T.units += q;
      const tp = top[it.id] = top[it.id] || { id: it.id, name: (prodMap[it.id] || {}).name || it.name, qty: 0, revenue: 0, cogs: 0 };
      tp.qty += q; tp.revenue += Number(it.line != null ? it.line : (it.price || 0) * q) || 0; tp.cogs += itemCost(it, prodMap, o.costs);
    }
    journal.push({ at: o.paidAt || o.createdAt, date: d, type: off ? 'sale_off' : 'sale_web', label: off ? 'Bán offline' : 'Bán qua web',
      desc: (o.code || '') + ' · ' + ((o.customer || {}).name || '') + ' · ' + (o.items || []).map(i => i.qty + '× ' + i.name).join(', '),
      inAmt: amt, outAmt: 0, cogs, method: PAY_GROUP[o.pay] || '', invoice: null, by: o.paidBy || '', ref: o.id });
  }
  // hoàn tiền khách (đơn / đăng ký chưa hủy): giảm doanh thu + tiền ra, ghi vào ngày hoàn
  for (const [x, kind] of orders.map(o => [o, 'order']).concat(regs.map(r => [r, 'course']))) {
    if (!x.paid || !x.refunded || x.status === 'cancelled') continue;
    const amt = Number(x.refundAmount) || 0; if (!amt) continue;
    const d = vnDate(x.refundAt || x.updatedAt || x.createdAt); if (!inRange(d)) continue;
    T.revenue -= amt; T.cashOut += amt;
    if (kind === 'course') T.revCourse -= amt; else if (x.source) T.revOffline -= amt; else T.revWeb -= amt;
    add(byChannel, 'refund', 'Hoàn tiền khách', -amt);
    const s = series[bucketKey(d, unit)]; if (s) { s.revenue -= amt; s.cashOut += amt; }
    journal.push({ at: x.refundAt || x.updatedAt, date: d, type: 'refund', label: 'Hoàn tiền khách',
      desc: (x.code || '') + ' · ' + (x.name || (x.customer || {}).name || '') + (x.refundNote ? ' · ' + x.refundNote : ''),
      inAmt: 0, outAmt: amt, cogs: 0, method: '', invoice: null, by: x.refundBy || '', ref: x.id, refKind: kind === 'course' ? 'registrations' : 'orders' });
  }
  for (const r of regs) {
    if (!r.paid || r.status === 'cancelled') continue;
    const d = vnDate(r.paidAt || r.createdAt); if (!inRange(d)) continue;
    const amt = Number(r.paidAmount) || 0; if (!amt) continue;
    T.revenue += amt; T.revCourse += amt; T.cashIn += amt;
    add(byChannel, 'course', 'Học phí khóa học', amt);
    const s = series[bucketKey(d, unit)]; if (s) { s.revenue += amt; s.cashIn += amt; }
    journal.push({ at: r.paidAt || r.createdAt, date: d, type: 'course', label: 'Học phí', desc: (r.code || '') + ' · ' + (r.name || (r.customer || {}).name || '') + (r.course ? ' · ' + r.course : ''),
      inAmt: amt, outAmt: 0, cogs: 0, method: '', invoice: null, by: r.paidBy || '', ref: r.id });
  }
  for (const e of ledger) {
    if (!inRange(e.date)) continue;
    const s = series[bucketKey(e.date, unit)];
    if (e.kind === 'income') {
      T.revenue += e.amount; T.revOther += e.amount; T.cashIn += e.amount;
      add(byChannel, 'other_in', 'Thu khác', e.amount);
      if (s) { s.revenue += e.amount; s.cashIn += e.amount; }
      journal.push({ at: e.createdAt, date: e.date, type: 'income', label: INCOME_CATS[e.cat] || 'Thu khác', desc: [e.vendor, e.note].filter(Boolean).join(' · '),
        inAmt: e.amount, outAmt: 0, method: METHODS[e.method] || '', invoice: !!e.invoice, invoiceNo: e.invoiceNo || '', file: e.file || '', by: e.by || '', ref: e.id, entry: true });
      continue;
    }
    const nonCash = NON_CASH.has(e.cat);
    if (e.cat === 'purchase') { T.purchase += e.amount; T.cashOut += e.amount; if (s) s.cashOut += e.amount; }
    else {
      T.opex += e.amount; if (e.invoice) T.opexInv += e.amount; else T.opexNoInv += e.amount;
      if (nonCash) T.nonCash += e.amount; else { T.cashOut += e.amount; if (s) s.cashOut += e.amount; }
      const c = byCat[e.cat] = byCat[e.cat] || { k: e.cat, label: EXPENSE_CATS[e.cat] || 'Chi khác', amount: 0, inv: 0, noInv: 0, count: 0 };
      c.amount += e.amount; c.count++; if (e.invoice) c.inv += e.amount; else c.noInv += e.amount;
      if (s) s.opex += e.amount;
    }
    journal.push({ at: e.createdAt, date: e.date, type: e.cat === 'purchase' ? 'purchase' : nonCash ? 'stockcost' : 'expense', label: EXPENSE_CATS[e.cat] || 'Chi khác',
      desc: [e.vendor, e.note].filter(Boolean).join(' · '), inAmt: 0, outAmt: e.amount, nonCash, method: nonCash ? 'Giá vốn hàng' : METHODS[e.method] || '',
      invoice: !!e.invoice, invoiceNo: e.invoiceNo || '', file: e.file || '', by: e.by || '', ref: e.id, entry: true, auto: !!e.auto });
  }
  T.gross = T.revenue - T.cogs;
  T.grossPct = T.revenue ? Math.round(T.gross / T.revenue * 1000) / 10 : 0;
  T.net = T.gross - T.opex;
  T.netPct = T.revenue ? Math.round(T.net / T.revenue * 1000) / 10 : 0;
  T.cashNet = T.cashIn - T.cashOut;
  for (const s of Object.values(series)) s.net = s.revenue - s.cogs - s.opex;
  // tiền chờ thu / cọc đang giữ (tại thời điểm xem, không theo khoảng)
  const pending = orders.filter(o => !o.paid && o.status !== 'cancelled');
  T.pendingAmount = pending.reduce((s, o) => s + (Number(o.total) || 0), 0); T.pendingCount = pending.length;
  T.depositHeld = pending.filter(o => o.depositPaid).reduce((s, o) => s + (Number(o.deposit) || 0), 0);
  // giá trị tồn kho hiện tại theo giá vốn
  T.stockValue = prods.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.cost) || 0), 0);
  T.stockUnits = prods.reduce((s, p) => s + (Number(p.stock) || 0), 0);
  T.noCost = prods.filter(p => (Number(p.stock) || 0) > 0 && !(Number(p.cost) > 0)).length;
  const sort = m => Object.values(m).sort((a, b) => b.amount - a.amount);
  return {
    from, to, unit, totals: T, series: keys.map(k => series[k]),
    byChannel: sort(byChannel), byPay: sort(byPay), byCat: sort(byCat),
    top: Object.values(top).map(x => ({ ...x, profit: x.revenue - x.cogs })).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    journal: journal.sort((a, b) => (b.date + String(b.at).padStart(14, '0')).localeCompare(a.date + String(a.at).padStart(14, '0'))),
    moves: moves.filter(m => inRange(m.date)).length,
  };
}

module.exports = { EXPENSE_CATS, INCOME_CATS, NON_CASH, METHODS, MOVE_IN, MOVE_OUT, cleanEntry, report, vnDate, okDay, money };
