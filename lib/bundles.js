/*
 * Combo mua kèm (bundle) — sửa ở /admin → Combo mua kèm, lưu data/bundles.json
 *   Mỗi combo: món chính (1 hoặc nhiều sản phẩm, khách mua 1 trong số đó) + các món mua kèm,
 *   giảm theo bậc (chọn từ N món → giảm X% / X₫), áp cho cả combo hoặc chỉ món mua kèm, bật/tắt + ngày chạy chiến dịch.
 *   Trang sản phẩm của món chính hiện khối "Mua kèm tiết kiệm hơn"; giỏ hàng / máy chủ tự tính giảm (bundle-core.js).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('./paths');
const core = require('../public/assets/js/bundle-core');
const FILE = path.join(DATA_DIR, 'bundles.json');
const MAX = 30;

const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const plain = (v, max) => str(v, max).replace(/[<>]/g, '').replace(/"/g, '”');
const ids = (a, n) => (Array.isArray(a) ? [...new Set(a.map(v => str(v, 40)).filter(v => /^[\w-]{2,40}$/.test(v)))] : []).slice(0, n);
const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');

function cleanOne(x) {
  if (!x || typeof x !== 'object') return null;
  const type = x.type === 'amount' ? 'amount' : 'pct';
  const tiers = (Array.isArray(x.tiers) ? x.tiers : []).map(t => ({
    min: Math.max(1, Math.min(10, Math.round(Number(t && t.min) || 1))),
    value: type === 'pct' ? Math.max(0, Math.min(90, Math.round((Number(t && t.value) || 0) * 10) / 10)) : Math.max(0, Math.min(1e8, Math.round(Number(t && t.value) || 0))),
  })).filter(t => t.value > 0).sort((a, b) => a.min - b.min)
    .filter((t, i, a) => !a.slice(i + 1).some(u => u.min === t.min)).slice(0, 5);
  const main = ids(x.main, 40);
  const items = ids(x.items, 8).filter(id => !(main.length === 1 && main[0] === id));
  const o = {
    id: /^[\w-]{3,24}$/.test(x.id || '') ? x.id : 'b' + crypto.randomBytes(4).toString('hex'),
    on: x.on !== false,
    name: { vi: plain(x.name && x.name.vi, 60) || 'Combo mua kèm', en: plain(x.name && x.name.en, 60) },
    note: { vi: plain(x.note && x.note.vi, 160), en: plain(x.note && x.note.en, 160) },
    main, items, type, scope: x.scope === 'items' ? 'items' : 'all', tiers,
    start: day(x.start), end: day(x.end),
  };
  if (o.start && o.end && o.end < o.start) o.end = o.start;
  return o;
}
function clean(raw) { return { items: (Array.isArray(raw && raw.items) ? raw.items : []).map(cleanOne).filter(Boolean).slice(0, MAX) }; }
function get() { try { return clean(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { return { items: [] }; } }
function save(raw) { const d = clean(raw); fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); return d; }
const today = () => process.env.DC_TODAY || core.today();
// cho trang web: chỉ combo đang chạy (bật + trong ngày chiến dịch)
function live() { const t = today(); return get().items.filter(b => core.active(b, t)); }
// tính giảm combo cho các dòng đơn hàng đã được máy chủ định giá
function priceLines(items) {
  return core.apply(live(), items.filter(x => !x.custom).map(x => ({ id: x.id, qty: x.qty, price: x.price })), today());
}
module.exports = { get, save, clean, live, priceLines, today };
