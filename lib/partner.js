/*
 * Trang "Hợp tác với chúng tôi" (/hop-tac) — sửa ở /admin → Hợp tác với chúng tôi, lưu data/partner.json
 *   Mở từ tab đỏ trên thanh menu (site.js → partner, hop-tac-tab.css). Chữ trên tab lấy từ 2 dòng tiêu đề của trang (window.__CMS.pt).
 *   Đầu trang: góc đài + ảnh Co-founder + số gọi / Zalo · Bảng so CTV và Đại lý · Hai găng chạm nhau + số liên hệ lớn.
 *   Nội dung mẫu của bảng so sánh lấy từ Chính sách Dropshipping và Chính sách đại lý 2026–2027 (không ghi giá nhập / mức hoa hồng lên web).
 *   Chữ VI / EN đổi bằng data-pg-vi / data-pg-en của khung trang phụ (public/trang.html). Thiếu tiếng Anh → AI tự dịch (lib/translate.js), chưa dịch thì hiện tiếng Việt.
 */
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./paths');
const FILE = path.join(DATA_DIR, 'partner.json');

const two = (vi, en) => ({ vi, en });
const DEFAULT = {
  on: true,
  title1: two('Hợp tác', 'Partner'),
  title2: two('với chúng tôi', 'with us'),
  lead: two('Bạn có khách, có phòng tập hay chỉ mới muốn thử bán? Nhắn thẳng cho Duy, hai bên cùng tính cách làm hợp với bạn.', 'Got customers, a gym, or just want to try selling? Message Duy directly and work out a setup that suits you.'),
  photo: '', name: 'Andiez Tran', nick: 'Duy', role: two('Co-founder', 'Co-founder'),
  phone: '+84 907 766 775', zalo: '',   // zalo trống = dùng số điện thoại ở trên
  ways: {
    on: true,
    title: two('Hai cách bắt đầu', 'Two ways to start'),
    sub: two('Cùng một sản phẩm, cùng giá bán cho khách. Khác nhau ở số vốn và phần bạn nhận.', 'Same products, same price for your customers. What differs is the capital and what you earn.'),
    a: two('Cộng tác viên', 'Affiliate'), b: two('Đại lý', 'Dealer'),
    rows: [
      { k: two('Hợp với', 'Good for'), a: two('Người mới, học viên, HLV, người làm nội dung', 'Newcomers, students, coaches, content creators'), b: two('Shop, phòng tập, CLB, HLV có lượng khách ổn định', 'Shops, gyms, clubs and coaches with steady customers') },
      { k: two('Vốn', 'Capital'), a: two('Không cần vốn', 'None needed'), b: two('Đơn đầu từ 10 Kuki, được trộn loại và màu', 'First order from 10 Kuki, mixed types and colours') },
      { k: two('Hàng hóa', 'Stock'), a: two('Dapper giữ kho và giao cho khách', 'Dapper stores it and ships to your customer'), b: two('Bạn giữ hàng, bán tại chỗ và bán online', 'You hold the stock and sell in store and online') },
      { k: two('Bạn nhận', 'You earn'), a: two('Hoa hồng cố định trên mỗi sản phẩm', 'A fixed commission on every item'), b: two('Giá sỉ, chiết khấu sản lượng và thưởng doanh số', 'Wholesale price, volume discounts and sales bonuses') },
    ],
    note: two('Chưa chắc nên chọn bên nào? Cứ làm cộng tác viên trước, bán quen tay rồi lên đại lý.', 'Not sure which one? Start as an affiliate, then move up to dealer once you find your rhythm.'),
  },
  touch: {
    title: two('Chạm găng nhé?', 'Touch gloves?'),
    sub: two('Có ý tưởng khác, như sự kiện, phòng tập hay thương hiệu, bạn cũng cứ gọi.', 'Got something else in mind, like an event, a gym or a brand? Call us too.'),
  },
};

/* ─── làm sạch · đọc · lưu ─── */
const IMG = /^\/assets\/(uploads|media|img)\/(?!.*\.\.)[\w./-]+\.(jpe?g|png|webp|gif)$/i;
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const pair = (o, n, d) => { const vi = txt((o || {}).vi, n); return { vi: vi || (d ? d.vi : ''), en: txt((o || {}).en, n) || (!vi && d ? d.en : '') }; };
const digits = s => String(s || '').replace(/\D/g, '');
const phoneOk = s => /^[\d\s+().-]+$/.test(s) && digits(s).length >= 8 && digits(s).length <= 15;
const telOf = s => (/^\s*\+/.test(s) ? '+' : '') + digits(s);
const local = s => digits(s).replace(/^84(?=\d{9}$)/, '0');                 // +84 907… → 0907…
const ZALO = /^https:\/\/([\w-]+\.)?zalo\.me\/[\w./?=&%-]+$/i;
const zaloOf = (z, phone) => (ZALO.test(z) ? z : 'https://zalo.me/' + local(z || phone));
const zaloIn = v => { const z = txt(v, 160); return /^(https?:\/\/)?([\w-]+\.)?zalo\.me\//i.test(z) ? 'https://' + z.replace(/^https?:\/\//i, '') : z; };
const MAX_ROWS = 10;
const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});

function clean(raw) {
  raw = obj(raw);
  const w = obj(raw.ways), c = obj(raw.touch), D = DEFAULT, phone = txt(raw.phone, 24);
  const zalo = zaloIn(raw.zalo);
  return {
    on: raw.on !== false,
    title1: pair(raw.title1, 16, D.title1), title2: pair(raw.title2, 22, D.title2), lead: pair(raw.lead, 300),
    photo: IMG.test(String(raw.photo || '')) ? String(raw.photo) : '',
    name: txt(raw.name, 40) || D.name, nick: txt(raw.nick, 24), role: pair(raw.role, 40),
    phone: phoneOk(phone) ? phone : D.phone, zalo: ZALO.test(zalo) || phoneOk(zalo) ? zalo : '',
    ways: {
      on: w.on !== false, title: pair(w.title, 80, D.ways.title), sub: pair(w.sub, 240), a: pair(w.a, 24, D.ways.a), b: pair(w.b, 24, D.ways.b),
      rows: (Array.isArray(w.rows) ? w.rows : []).slice(0, MAX_ROWS).map(r => ({ k: pair(obj(r).k, 30), a: pair(obj(r).a, 160), b: pair(obj(r).b, 160) })).filter(r => r.k.vi || r.a.vi || r.b.vi),
      note: pair(w.note, 240),
    },
    touch: { title: pair(c.title, 60, D.touch.title), sub: pair(c.sub, 240) },
  };
}
function get() {
  try { return clean(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { return clean(DEFAULT); }
}
function write(d) { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, FILE); }
// → { error } khi số điện thoại / Zalo chưa đúng (không lưu số sai lên nút Gọi)
function save(raw) {
  raw = obj(raw);
  if (!txt(raw.name, 40)) return { error: 'Chưa nhập tên người liên hệ.' };
  if (!phoneOk(txt(raw.phone, 60))) return { error: 'Số điện thoại chưa đúng. Ví dụ: +84 907 766 775 hoặc 0907 766 775.' };
  const z = zaloIn(raw.zalo);
  if (z && !phoneOk(z) && !ZALO.test(z)) return { error: 'Ô Zalo chỉ nhận số điện thoại hoặc link zalo.me/… (để trống thì dùng số điện thoại).' };
  const was = new Map(pairs(get())), d = clean(raw), redo = [];
  // đổi tiếng Việt mà tiếng Anh giữ nguyên → bản tiếng Anh cũ không còn đúng: xóa, AI dịch lại
  for (const [ref, p] of pairs(d)) {
    const o = was.get(ref);
    if (o && p.vi && o.vi !== p.vi && o.en === p.en) p.en = '';
    if (p.vi && !p.en) redo.push(ref);
  }
  write(d);
  if (redo.length) require('./translate').queue('partner', redo);
  return d;
}
function reset() { try { fs.unlinkSync(FILE); } catch { /* chưa lưu lần nào */ } return get(); }
function stamp() { try { return String(fs.statSync(FILE).mtimeMs); } catch { return '0'; } }

/* ─── Tiếng Anh tự dịch (lib/translate.js) ─── */
function pairs(d) {
  return [['title1', d.title1], ['title2', d.title2], ['lead', d.lead], ['role', d.role], ['w.title', d.ways.title], ['w.sub', d.ways.sub], ['w.a', d.ways.a], ['w.b', d.ways.b], ['w.note', d.ways.note],
    ...d.ways.rows.flatMap((r, i) => ['k', 'a', 'b'].map(f => ['r' + i + '.' + f, r[f]])), ['t.title', d.touch.title], ['t.sub', d.touch.sub]];
}
require('./translate').register('partner', {
  collect(refs) {
    const want = refs && new Set(refs);
    return pairs(get()).filter(([ref, p]) => p.vi && !p.en && (!want || want.has(ref))).map(([ref, p]) => ({ ref, vi: p.vi }));
  },
  apply(results) {
    const d = get(), by = new Map(pairs(d));
    let n = 0;
    for (const r of results) { const p = by.get(r.ref); if (p && p.vi === r.vi && !p.en) { p.en = txt(r.en, 320); n++; } }
    if (n) write(clean(d));
  },
});

/* ─── dựng HTML ─── */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const t = (tag, cls, vi, en) => `<${tag}${cls ? ` class="${cls}"` : ''} data-pg-vi="${esc(vi)}" data-pg-en="${esc(en)}">${esc(vi)}</${tag}>`;

/* dây đài: dải thuôn dần theo phối cảnh (mảnh ở cột góc, dày ra phía người xem), có vệt sáng và vệt tối */
function rope(x0, y0, w0, x1, y1, w1, base, light, dark) {
  const strip = (a, b, fill) => `<path fill="${fill}" d="M${x0} ${y0 + w0 * a}L${x1} ${y1 + w1 * a}V${y1 + w1 * b}L${x0} ${y0 + w0 * b}z"/>`;
  return strip(0, 1, base) + strip(0.16, 0.34, light) + strip(0.7, 1, dark);
}
const RED = ['#D4372E', '#ee7168', '#8d1d16'], WHITE = ['#dedbd6', '#ffffff', '#8f8b85'];
const ropes = (side, rows) => `<svg class="ht-ropes ht-ropes--${side}" viewBox="0 0 1000 700" preserveAspectRatio="none" aria-hidden="true">${rows.map(r => rope(...r)).join('')}</svg>`;
const ROPES = ropes('l', [[1000, 176, 15, 0, 20, 46, ...RED], [1000, 312, 15, 0, 300, 46, ...WHITE], [1000, 448, 15, 0, 580, 46, ...RED]]) +
  ropes('r', [[0, 176, 15, 1000, 40, 40, ...RED], [0, 312, 15, 1000, 303, 40, ...WHITE], [0, 448, 15, 1000, 566, 40, ...RED]]);

const MITT = 'M150 92C172 44 226 18 282 18c86 0 138 46 138 122v26c0 74-52 116-132 116-56 0-102-10-138-26z';
const glove = (cls, id) => `<svg class="ht-glove ${cls}" viewBox="0 0 424 300" fill="none" aria-hidden="true"><defs><clipPath id="${id}"><path d="${MITT}"/></clipPath></defs>` +
  '<path d="M18 84 126 65c8-1 13 3 13 10v190c0 7-5 11-13 10L18 256c-6-1-10-5-10-12V96c0-7 4-11 10-12z" fill="var(--g-cuff)"/><path d="M58 77v186M100 70v200" stroke="var(--g-line)" stroke-width="5"/>' +
  `<g clip-path="url(#${id})"><path d="${MITT}" fill="var(--g-shade)"/><path d="M150 266c42 8 84 4 124-3 74-12 120-50 120-104v-25C394 66 350 18 282 18 226 18 172 44 150 92z" fill="var(--g)"/>` +
  '<path d="M206 62c26-18 70-26 106-14" stroke="var(--g-light)" stroke-width="14" stroke-linecap="round"/>' +
  '<path d="M140 186 276 134" stroke="var(--g-line)" stroke-width="102" stroke-linecap="round"/><path d="M140 186 276 134" stroke="var(--g)" stroke-width="86" stroke-linecap="round"/><path d="M200 136 268 110" stroke="var(--g-light)" stroke-width="10" stroke-linecap="round"/></g></svg>';

// hai găng nhỏ giữa đầu bảng: góc đỏ chạm góc đen
const mini = c => `<path fill="${c}" d="M1.6 14.6l6-1.4c.6-.1 1 .2 1 .8v16.4c0 .6-.4.9-1 .8l-6-1.4c-.4-.1-.6-.4-.6-.8V15.4c0-.4.2-.7.6-.8zM10.6 13.8C13 8.6 17.6 6 22.2 6c5.2 0 7.6 4 7.6 10.2v5.6c0 6.2-3.4 10-9.4 10-3.8 0-7.2-.8-9.8-2z"/>` +
  `<path d="M14.6 20.4 20.4 18" stroke="#fff" stroke-width="8.8" stroke-linecap="round"/><path d="M14.6 20.4 20.4 18" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`;
const MINI = `<svg class="ht-mini" viewBox="0 0 60.4 36" fill="none" aria-hidden="true">${mini('#D4372E')}<g transform="matrix(-1 0 0 1 60.4 0)">${mini('#0b0b0b')}</g></svg>`;

const buttons = d => '<div class="ht-btns">' +
  `<a class="ht-btn ht-btn--red" href="tel:${telOf(d.phone)}">${t('span', '', 'Gọi ngay', 'Call now')}</a>` +
  `<a class="ht-btn" href="${esc(zaloOf(d.zalo, d.phone))}" target="_blank" rel="noopener">${t('span', '', 'Nhắn Zalo', 'Message on Zalo')}</a>` +
  `<button class="ht-copy" type="button" data-ht-copy="${telOf(d.phone)}">${t('span', '', 'Chép số', 'Copy number')}</button></div>`;
// chữ dài hơn chỗ của nó → thu nhỏ theo số chữ (n = số chữ vừa khung), không tràn ra ngoài
const fit = (n, ...s) => { const len = Math.max(...s.map(x => String(x || '').length)); return len > n ? ` style="--fit:${(n / len * 0.96).toFixed(3)}"` : ''; };
// cặp VI / EN (chưa có tiếng Anh → tiếng Việt); ô trống thì bỏ hẳn thẻ
const tp = (tag, cls, p, st) => (p.vi ? t(tag, cls, p.vi, p.en || p.vi).replace('>', () => (st || '') + '>') : '');
// chưa có ảnh: logo đã tải lên ở Thiết lập → Thương hiệu, chưa tải thì logo DC
const logoBox = () => { const u = require('./settings').all().brand.logo; return u ? `<div class="ht-ph"><img src="${esc(u)}" alt=""></div>` : LOGO; };
const LOGO = '<div class="ht-ph"><svg viewBox="0 0 200 168" aria-hidden="true"><path fill-rule="evenodd" d="M10 28 28 10h82l12 16 6 34 2 24-2 24-6 34-12 16H28l-18-18zM42 52h58l8 32-8 32H42z"/><path d="M132 10h40l22 22-20 22h-20v60h20l20 22-22 22h-40z"/></svg></div>';
const fullName = d => d.name + (d.nick ? ` (${d.nick})` : '');

function main(d) {
  const w = d.ways, full = fullName(d), phone = cls => `<a class="ht-phone${cls}" href="tel:${telOf(d.phone)}"${fit(16, d.phone)}>${esc(d.phone)}</a>`;
  const portrait = d.photo ? `<img src="${esc(d.photo)}" alt="${esc(full + (d.role.vi ? ', ' + d.role.vi : ''))}" fetchpriority="high">` : logoBox();
  const who = l => full + (d.role.vi ? ', ' + ((l === 'en' && d.role.en) || d.role.vi) : '');
  return `<main class="ht">
<section class="ht-hero"><div class="ht-in">
  <div class="ht-copy-col">
    <h1>${tp('span', 'ht-h1a', d.title1, fit(7, d.title1.vi, d.title1.en))} ${tp('span', 'ht-h1b', d.title2, fit(13, d.title2.vi, d.title2.en))}</h1>
    ${tp('p', 'ht-lead', d.lead)}
    ${phone('')}
    ${buttons(d)}
  </div>
  <div class="ht-corner">${ROPES}<i class="ht-post" aria-hidden="true"></i>
    <figure class="ht-pic">${portrait}
      <figcaption><b${fit(17, full)}>${esc(d.name)}${d.nick ? ` <span>(${esc(d.nick)})</span>` : ''}</b>${tp('small', '', d.role)}</figcaption></figure>
  </div>
</div></section>
${w.on && w.rows.length ? `<section class="ht-ways"><div class="ht-wrap">
  ${tp('h2', '', w.title)}
  ${tp('p', 'ht-sub', w.sub)}
  <table class="ht-tape"><thead><tr><th scope="col" class="ht-a"${fit(13, w.a.vi, w.a.en)}>${tp('span', '', w.a)}</th><td>${MINI}</td><th scope="col" class="ht-b"${fit(13, w.b.vi, w.b.en)}>${tp('span', '', w.b)}</th></tr></thead><tbody>
  ${w.rows.map(r => `<tr><td class="ht-a">${tp('span', '', r.a)}</td><th scope="row">${tp('span', '', r.k)}</th><td class="ht-b">${tp('span', '', r.b)}</td></tr>`).join('')}
  </tbody></table>
  ${tp('p', 'ht-note', w.note)}
</div></section>
` : ''}<section class="ht-touch" data-ht-touch>
  <div class="ht-gloves">${glove('ht-glove--l', 'htgl')}${glove('ht-glove--r', 'htgr')}<svg class="ht-spark" viewBox="0 0 200 90" aria-hidden="true"><path d="M100 78V8M58 82 28 30M142 82l30-52"/></svg></div>
  <div class="ht-wrap">
    ${tp('h2', '', d.touch.title)}
    ${tp('p', 'ht-sub', d.touch.sub)}
    ${phone(' ht-phone--xl')}
    ${t('p', 'ht-who', who('vi'), who('en'))}
    ${buttons(d)}
  </div>
</section>
</main>`;
}

// mô tả Google: ≤ 158 ký tự, cắt ở ranh giới chữ
const cut = (s, n = 158) => { s = String(s || '').trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 30)).replace(/[,;:\s–—-]+$/, '') + '…'; };
function page() {
  const d = get(), en = p => p.en || p.vi, call = r => `${r ? r + ' ' : ''}${fullName(d)}: ${d.phone}.`;
  return {
    on: d.on, slug: 'hop-tac', title: { vi: d.title1.vi + ' ' + d.title2.vi, en: en(d.title1) + ' ' + en(d.title2) },
    desc: { vi: cut(call(d.role.vi) + ' ' + d.lead.vi), en: cut(call(en(d.role)) + ' ' + en(d.lead)) },
    body: { vi: '', en: '' }, cover: '', image: d.photo, main: main(d),
  };
}
// cho tab đỏ trên thanh menu (window.__CMS.pt, site.js → partner): chữ [vi, en]
function nav() {
  const d = get(), L = p => [p.vi, p.en || p.vi];
  return { on: d.on, a: L(d.title1), b: L(d.title2), who: fullName(d), role: L(d.role) };
}
// một dòng cho llms.txt
const llms = () => { const d = get(); return { title: d.title1.vi + ' ' + d.title2.vi, who: `${d.role.vi ? d.role.vi + ' ' : ''}${fullName(d)} ${d.phone}` }; };

module.exports = { get, save, reset, clean, stamp, page, nav, llms, DEFAULT };
