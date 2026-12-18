/*
 * Mã cộng tác viên (CTV) — sửa ở /admin → Mã CTV, lưu data/ctv.json
 *   { on, selfOk, selfMax, maxPerCat, days, holdDays, rules: [{ id, off, comm }], codes: [{ id, code, name, phone, addr, bank, note, on, createdAt, deals: [...] }] }
 *   - Admin tự đặt mã cho từng CTV. CTV nhập mã ở ô "Mã khuyến mãi" khi đặt hàng hộ khách trên web.
 *   - Khách được giảm, CTV nhận hoa hồng theo bảng giá CTV chung (rules) + deal riêng của mã (deals), tính cho từng cái.
 *   - Mã CTV không cộng với mã giảm giá khác hay combo mua kèm; không ghi lên email / phiếu của khách.
 *   - Mỗi khách (theo SĐT hoặc địa chỉ) mua tối đa maxPerCat sản phẩm mỗi LOẠI bằng mã CTV trong days ngày — loại = phần tên trước dấu " · " đầu tiên
 *     (mọi "DD Kuki · …" tính chung, hàm bảo hộ / áo tính riêng; không theo danh mục Shop);
 *     CTV dùng mã cho đơn của chính mình: theo nút selfOk (tắt = đơn trùng SĐT / địa chỉ CTV không nhận mã; bật = được giảm + hoa hồng như mọi đơn,
 *     nhưng mỗi CTV chỉ được selfMax đơn như vậy — mặc định 1 lần duy nhất, 0 = không giới hạn; đơn đã hủy / đã xóa không tính).
 *   - Hoa hồng: chờ giao → đã giao, chờ hết hạn đổi trả (holdDays ngày) → đủ điều kiện chi → đã chi (admin ghi khi chuyển khoản).
 * Phép tính số tiền dùng chung với trang quản trị: public/assets/js/ctv-core.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('./paths');
const core = require('../public/assets/js/ctv-core');
const FILE = path.join(DATA_DIR, 'ctv.json');
const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,19}$/;
const DAY = 864e5;

const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const plain = (v, max) => str(v, max).replace(/[<>]/g, '').replace(/"/g, '”');
const money = v => Math.max(0, Math.min(1e8, Math.round(Number(v) || 0)));
const num = (v, min, max, def) => { const n = Math.round(Number(v)); return v !== '' && v != null && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const ID = /^[\w-]{2,40}$/;
const ids = (a, n) => (Array.isArray(a) ? [...new Set(a.map(v => str(v, 40)).filter(v => ID.test(v)))] : []).slice(0, n);
const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
const newId = p => p + crypto.randomBytes(4).toString('hex');
// mã: chữ in hoa, bỏ dấu tiếng Việt và khoảng trắng (admin gõ "duy trần 01" → "DUYTRAN01")
const upCode = v => str(v, 40).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'D').toUpperCase().replace(/\s+/g, '').slice(0, 20);
// so khách: SĐT chỉ lấy số (+84 → 0); địa chỉ bỏ dấu, bỏ ký tự thừa, kèm tỉnh / thành
const phoneKey = p => { let d = String(p || '').replace(/\D/g, ''); if (/^84\d{9}$/.test(d)) d = '0' + d.slice(2); return d.length >= 9 ? d : ''; };
const flat = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const addrKey = c => { const a = flat(c && c.address); return a.length >= 5 ? a + '|' + flat(c.city) : ''; };

function cleanDeal(d) {
  if (!d || typeof d !== 'object') return null;
  const o = {
    id: /^[\w-]{3,24}$/.test(d.id || '') ? d.id : newId('d'), on: d.on !== false,
    name: plain(d.name, 60) || 'Deal riêng', start: day(d.start), end: day(d.end),
    products: ids(d.products, 60), off: money(d.off), comm: money(d.comm), freeship: !!d.freeship, note: plain(d.note, 200),
  };
  if (o.start && o.end && o.end < o.start) o.end = o.start;
  return o;
}
function cleanCode(c) {
  if (!c || typeof c !== 'object') return null;
  return {
    id: /^[\w-]{3,24}$/.test(c.id || '') ? c.id : newId('c'), code: upCode(c.code), on: c.on !== false,
    name: plain(c.name, 80), phone: str(c.phone, 20).replace(/[^\d+]/g, ''), addr: plain(c.addr, 200), bank: plain(c.bank, 160), note: plain(c.note, 500),
    createdAt: Number(c.createdAt) > 0 ? Math.round(Number(c.createdAt)) : Date.now(),
    deals: (Array.isArray(c.deals) ? c.deals : []).map(cleanDeal).filter(Boolean).slice(0, 20),
  };
}
function clean(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const rules = (Array.isArray(raw.rules) ? raw.rules : [])
    .map(r => (r && typeof r === 'object' ? { id: str(r.id, 40), off: money(r.off), comm: money(r.comm) } : null))
    .filter(r => r && ID.test(r.id) && !seen.has(r.id) && seen.add(r.id)).slice(0, 100);
  return {
    // selfOk: cho CTV dùng mã cho đơn của chính mình (trùng SĐT / địa chỉ của CTV) — bật / tắt ở /admin → Mã CTV, mặc định bật
    // selfMax: số đơn tối đa mỗi CTV được tự mua bằng mã của mình (mặc định 1 = một lần duy nhất; 0 = không giới hạn)
    on: raw.on !== false, selfOk: raw.selfOk !== false, selfMax: num(raw.selfMax, 0, 99, 1), maxPerCat: num(raw.maxPerCat, 0, 99, 2), days: num(raw.days, 1, 365, 30), holdDays: num(raw.holdDays, 0, 90, 7),
    rules, codes: (Array.isArray(raw.codes) ? raw.codes : []).map(cleanCode).filter(Boolean).slice(0, 500),
  };
}
// lỗi đầu tiên (chữ tiếng Việt cho admin) hoặc '' nếu hợp lệ. promoCodes: mã giảm giá ở Thiết lập → Bán hàng (không được trùng)
function validate(cfg, promoCodes = []) {
  const seen = {}, promos = new Set(promoCodes.map(c => String(c || '').toUpperCase()));
  for (const c of cfg.codes) {
    const who = c.name || c.code || 'mới';
    if (!CODE_RE.test(c.code)) return `Mã của CTV "${who}" chưa đúng: 3–20 ký tự, chỉ gồm chữ không dấu, số, dấu - hoặc _.`;
    if (c.name.length < 2) return `Nhập tên CTV cho mã ${c.code}.`;
    if (seen[c.code]) return `Mã ${c.code} bị trùng (CTV "${seen[c.code]}" và "${who}") — mỗi CTV cần một mã riêng.`;
    if (promos.has(c.code)) return `Mã ${c.code} trùng với một mã giảm giá ở Thiết lập → Bán hàng — đặt mã khác.`;
    if (c.phone && !/^(0|\+?84)\d{9}$/.test(c.phone)) return `SĐT của CTV "${who}" chưa đúng (10 số, bắt đầu bằng 0 hoặc +84).`;
    seen[c.code] = who;
  }
  return '';
}
function get() { try { return clean(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { return clean({}); } }
function save(raw, promoCodes) {
  const d = clean(raw), err = validate(d, promoCodes);
  if (err) return { error: err };
  // ghi qua file tạm rồi đổi tên: không để file hỏng nếu máy chủ dừng giữa chừng
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(d, null, 1));
  fs.renameSync(FILE + '.tmp', FILE);
  return d;
}
const today = () => process.env.DC_TODAY || core.today();
// mã CTV theo chữ khách nhập (null = không có mã này)
function find(code) {
  code = upCode(code);
  if (!code) return null;
  const cfg = get(), c = cfg.codes.find(x => x.code === code);
  return c ? { cfg, code: c } : null;
}
const amounts = (cfg, c) => core.amounts(cfg, c, today());
// mức giảm / hoa hồng theo bảng giá + deal đang chạy vào một ngày cụ thể (áp mã bù cho đơn đã đặt: lấy theo ngày đặt đơn)
const amountsAt = (cfg, c, ts) => core.amounts(cfg, c, ts ? core.today(ts) : today());

// đơn của chính CTV: trùng SĐT, hoặc địa chỉ khách (số nhà + đường) trùng phần đầu địa chỉ đã ghi của CTV — chỉ chặn khi admin tắt nút "Cho CTV dùng mã cho đơn của chính mình" (cfg.selfOk)
function selfOrder(c, customer) {
  const pk = phoneKey(customer && customer.phone);
  if (pk && pk === phoneKey(c.phone)) return true;
  const a = flat(customer && customer.address);
  return !!(c.addr && a.length >= 8 && flat(c.addr).startsWith(a));
}
// số đơn CTV đã tự mua bằng mã của mình (đơn chưa hủy, trùng SĐT / địa chỉ CTV) — để giới hạn cfg.selfMax
function selfCount(c, orders) {
  return (orders || []).filter(o => o && o.ctv && o.ctv.id === c.id && o.status !== 'cancelled' && selfOrder(c, o.customer)).length;
}
// giới hạn mỗi khách: số sản phẩm có giá CTV, gộp theo loại (catOf = id → loại, xem core.kind), trong cfg.days ngày (mọi mã CTV, đơn chưa hủy)
// → null hoặc { cat, past, cur } của loại vượt giới hạn
function overLimit(cfg, customer, items, used, catOf, orders, now = Date.now()) {
  if (!cfg.maxPerCat) return null;
  const cur = {};
  for (const it of items) if (!it.custom && used[it.id]) { const k = catOf(it.id); cur[k] = (cur[k] || 0) + (Number(it.qty) || 0); }
  if (!Object.keys(cur).length) return null;
  const pk = phoneKey(customer && customer.phone), ak = addrKey(customer), since = now - cfg.days * DAY, past = {};
  for (const o of orders || []) {
    if (!o || !o.ctv || o.status === 'cancelled' || !(o.createdAt >= since)) continue;
    const oc = o.customer || {};
    if (!((pk && phoneKey(oc.phone) === pk) || (ak && addrKey(oc) === ak))) continue;
    for (const it of o.items || []) if (!it.custom && o.ctv.lines && o.ctv.lines[it.id]) { const k = catOf(it.id); past[k] = (past[k] || 0) + (Number(it.qty) || 0); }
  }
  for (const k of Object.keys(cur)) if ((past[k] || 0) + cur[k] > cfg.maxPerCat) return { cat: k, past: past[k] || 0, cur: cur[k] };
  return null;
}

/* ─── Hoa hồng theo đơn ─── */
// lúc đơn chuyển sang Hoàn tất (lần cuối)
function doneAt(o) {
  const h = (o.history || []).filter(x => x && x.status === 'done').pop();
  return h ? h.at : o.status === 'done' ? o.updatedAt || o.createdAt : 0;
}
// wait = chưa giao xong · hold = đã giao, đang trong hạn đổi trả · ready = đủ điều kiện chi · paid = đã chi · void = đơn hủy (không hoa hồng)
// back = đã chi hoa hồng rồi đơn mới bị hủy → khoản đó tự trừ vào lần chi sau (backAt = lúc đã trừ; đơn mở lại sau khi trừ → tính lại từ đầu)
// Đơn bị xóa: không còn trong danh sách đơn → không có hoa hồng; đơn đã chi hoa hồng thì không cho xóa (phải chuyển "Đã hủy" để trừ lại).
function state(o, cfg, now = Date.now()) {
  if (!o || !o.ctv) return '';
  if (o.status === 'cancelled') return o.ctv.paidAt && !o.ctv.backAt ? 'back' : 'void';
  if (o.ctv.paidAt && !o.ctv.backAt) return 'paid';
  if (o.status !== 'done') return 'wait';
  return now - doneAt(o) >= cfg.holdDays * DAY ? 'ready' : 'hold';
}
// lần chi tới trừ những khoản "back" nào: lần lượt theo danh sách, miễn tổng trừ không vượt số tiền đủ điều kiện chi (phần còn lại để lần sau)
function deductPlan(backs, avail) {
  const take = []; let sum = 0;
  for (const o of backs) { const c = Number(o.ctv.comm) || 0; if (sum + c <= avail) { take.push(o); sum += c; } }
  return { take, sum };
}
// tổng theo từng mã (id): số đơn, doanh thu, hoa hồng theo trạng thái, số liệu tháng này (giờ VN), 40 đơn gần nhất
// kept = phần "đã chi" mà CTV tự giữ lại khi chuyển tiền đơn (trừ thẳng vào đơn, không phải chuyển khoản)
// byMonth['YYYY-MM'] = { comm, orders: hoa hồng / số đơn PHÁT SINH theo tháng đặt đơn (không tính đơn hủy) · paid, kept: hoa hồng ĐÃ CHI theo tháng chi } → bảng Đối soát hoa hồng cuối tháng
// back = hoa hồng đã chi cho đơn sau đó bị hủy (cần trừ lại) · deduct / net = số trừ / số thực chuyển nếu ghi chi ngay bây giờ
function stats(orders, cfg, now = Date.now()) {
  const out = {}, backs = {}, month = core.today(now).slice(0, 7);
  for (const o of orders || []) {
    if (!o || !o.ctv || !o.ctv.id) continue;
    const s = out[o.ctv.id] = out[o.ctv.id] || { orders: 0, cancelled: 0, revenue: 0, wait: 0, hold: 0, ready: 0, paid: 0, kept: 0, back: 0, backCount: 0, readyCount: 0, byMonth: {}, month: { orders: 0, cancelled: 0, revenue: 0, comm: 0 }, list: [] };
    const st = state(o, cfg, now), comm = Number(o.ctv.comm) || 0, total = Number(o.total) || 0, inMonth = core.today(o.createdAt).slice(0, 7) === month;
    if (inMonth) s.month.orders++;
    if (st === 'void' || st === 'back') {
      s.cancelled++; if (inMonth) s.month.cancelled++;
      if (st === 'back') { s.back += comm; s.backCount++; (backs[o.ctv.id] = backs[o.ctv.id] || []).push(o); }
    }
    else {
      s.orders++; s.revenue += total; s[st] += comm;
      if (st === 'ready') s.readyCount++;
      const bm = k => (s.byMonth[k] = s.byMonth[k] || { comm: 0, orders: 0, paid: 0, kept: 0 }), made = bm(core.today(o.createdAt).slice(0, 7));
      made.comm += comm; made.orders++;
      if (st === 'paid') { const pm = bm(core.today(o.ctv.paidAt).slice(0, 7)); pm.paid += comm; if (o.ctv.inOrder) { pm.kept += comm; s.kept += comm; } }
      if (inMonth) { s.month.revenue += total; s.month.comm += comm; }
    }
    if (s.list.length < 40) {
      const d = st === 'hold' ? doneAt(o) + cfg.holdDays * DAY : 0;
      s.list.push({ id: o.id, code: o.code, at: o.createdAt, name: (o.customer || {}).name || '', total, comm, state: st, status: o.status, ...(d ? { readyAt: d } : {}), ...(o.ctv.paidAt ? { paidAt: o.ctv.paidAt } : {}), ...(o.ctv.backAt ? { backAt: o.ctv.backAt } : {}) });
    }
  }
  for (const id of Object.keys(out)) { const s = out[id]; s.deduct = s.readyCount ? deductPlan(backs[id] || [], s.ready).sum : 0; s.net = s.ready - s.deduct; }
  return out;
}
// ghi "đã chi hoa hồng" cho mọi đơn đủ điều kiện của mã (id) — sửa thẳng các đơn trong danh sách, trả về số đơn + số tiền
// amount = số tiền thực chuyển = hoa hồng đủ điều kiện − hoa hồng đã chi cho đơn sau đó bị hủy (trừ được bao nhiêu trừ bấy nhiêu, còn lại để lần sau)
function payout(orders, id, cfg, by, note, now = Date.now()) {
  const vnd = n => Math.round(n || 0).toLocaleString('vi-VN') + '₫';
  const ready = [], backs = [];
  for (const o of orders || []) {
    if (!o || !o.ctv || o.ctv.id !== id) continue;
    const st = state(o, cfg, now);
    if (st === 'ready') ready.push(o); else if (st === 'back') backs.push(o);
  }
  if (!ready.length) return { count: 0, amount: 0, gross: 0, deducted: 0, backCount: 0 };
  let gross = 0;
  for (const o of ready) {
    o.ctv.paidAt = now; o.ctv.paidBy = by; delete o.ctv.backAt; if (note) o.ctv.payNote = note;
    o.history = (o.history || []).concat({ at: now, by, note: ('Đã chuyển hoa hồng CTV ' + o.ctv.code + ': ' + vnd(o.ctv.comm) + (note ? ' — ' + note : '')).slice(0, 1000) });
    gross += Number(o.ctv.comm) || 0;
  }
  const plan = deductPlan(backs, gross);
  for (const o of plan.take) {
    o.ctv.backAt = now;
    o.history = (o.history || []).concat({ at: now, by, note: 'Đã trừ lại hoa hồng CTV ' + o.ctv.code + ' ' + vnd(o.ctv.comm) + ' (đã chi trước đó, đơn bị hủy) vào lần chi hoa hồng ' + core.today(now) });
  }
  return { count: ready.length, amount: gross - plan.sum, gross, deducted: plan.sum, backCount: plan.take.length };
}

module.exports = { get, save, clean, validate, find, amounts, amountsAt, apply: core.apply, kind: core.kind, today, upCode, phoneKey, addrKey, selfOrder, selfCount, overLimit, state, stats, payout, doneAt, CODE_RE };
