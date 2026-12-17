/*
 * Trang "Hợp tác với chúng tôi" (/hop-tac) — sửa ở /admin → Hợp tác với chúng tôi, lưu data/partner.json
 *   Mở từ nút đỏ trên thanh menu (site.js → partner, hop-tac-tab.css). Chữ trên nút lấy từ 2 dòng tiêu đề của trang (window.__CMS.pt).
 *   Giao diện trang trọng (chủ web 17/12/2026: "formal, chỉn chu hơn"): chữ Ysabeau thanh, nhãn mono in hoa, đường kẻ mảnh — không còn dây đài, găng, chữ đỏ cỡ lớn.
 *   Đầu trang: tiêu đề + lời mời + khối liên hệ, bên phải là ảnh Co-founder · Bảng so CTV và Đại lý (nhãn | cột 1 | cột 2) · Khối liên hệ cuối trang.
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
  lead: two('Dapper Combat hợp tác cùng cộng tác viên, đại lý, phòng tập và câu lạc bộ để phân phối sản phẩm Dapper Dudes. Vui lòng liên hệ trực tiếp để được tư vấn hình thức phù hợp.', 'Dapper Combat works with affiliates, dealers, gyms and clubs to distribute Dapper Dudes products. Please contact us directly to discuss the arrangement that suits you.'),
  photo: '', name: 'Andiez Tran', nick: 'Duy', role: two('Co-founder', 'Co-founder'),
  phone: '+84 907 766 775', zalo: '',   // zalo trống = dùng số điện thoại ở trên
  ways: {
    on: true,
    title: two('Hai hình thức hợp tác', 'Two partnership models'),
    sub: two('Cùng sản phẩm, cùng mức giá bán lẻ. Mỗi hình thức có thế mạnh riêng, tùy theo nguồn lực và mục tiêu của bạn.', 'The same products at the same retail price. Each model has its own strengths, depending on your resources and goals.'),
    a: two('Cộng tác viên', 'Affiliate'), b: two('Đại lý', 'Dealer'),
    rows: [
      { k: two('Phù hợp với', 'Suitable for'), a: two('Cá nhân, học viên, huấn luyện viên, nhà sáng tạo nội dung muốn có thêm thu nhập', 'Individuals, students, coaches and content creators looking for extra income'), b: two('Cửa hàng, phòng tập, câu lạc bộ đã có lượng khách ổn định', 'Shops, gyms and clubs with an established customer base') },
      { k: two('Vốn ban đầu', 'Starting capital'), a: two('Không cần vốn, không tồn kho', 'No capital and no stock to hold'), b: two('Đơn đầu tiên từ 10 Kuki, 50 hàm bảo hộ răng hoặc 20 áo', 'First order from 10 Kuki, 50 mouthguards or 20 shirts') },
      { k: two('Vận hành', 'Operations'), a: two('Dapper lưu kho, giao hàng, thu tiền và xử lý đổi trả. Bạn chỉ cần giới thiệu khách', 'Dapper handles stock, delivery, payment and returns. You simply refer customers'), b: two('Có sẵn hàng để bán và giao ngay tại cửa hàng, phòng tập và mọi kênh trực tuyến', 'Stock on hand to sell and deliver at once, in store, at the gym and on every online channel') },
      { k: two('Thu nhập', 'Earnings'), a: two('Hoa hồng cố định trên mỗi sản phẩm, không giới hạn số khách', 'A fixed commission on every item, with no limit on the number of customers'), b: two('Lợi nhuận trên mỗi sản phẩm cao hơn nhờ giá sỉ giảm dần theo số lượng', 'A higher margin per item, with wholesale prices that fall as volume grows') },
      { k: two('Ưu đãi', 'Benefits'), a: two('Khách đặt bằng mã của bạn được giảm giá riêng trên từng sản phẩm', 'Customers who order with your code get a dedicated discount on each item'), b: two('Thưởng doanh số theo tháng, quý và năm; miễn phí vận chuyển cho đơn từ 20 triệu', 'Monthly, quarterly and yearly sales bonuses; free shipping on orders from VND 20 million') },
      { k: two('Thanh toán', 'Payment'), a: two('Hoa hồng chốt cuối tháng, chuyển khoản trong 5 ngày làm việc', 'Commission is settled at month end and paid within 5 working days'), b: two('Trả trước 70% khi đặt hàng, 30% còn lại trong 5 ngày sau khi nhận hàng', '70% on order, the remaining 30% within 5 days of delivery') },
      { k: two('Lợi thế', 'Key advantage'), a: two('Bắt đầu ngay, không rủi ro tồn kho, làm được ở bất cứ đâu', 'Start right away, with no inventory risk, from anywhere'), b: two('Làm logo riêng cho phòng tập (OEM) từ 30 Kuki mỗi mẫu; tự quyết định giá bán trên mức tối thiểu', 'Custom gym branding (OEM) from 30 Kuki per design; set your own price above the minimum') },
    ],
    note: two('Hai hình thức có thể kết hợp: đại lý vẫn được làm cộng tác viên cho các đơn khách lẻ. Nếu chưa xác định được hình thức phù hợp, vui lòng liên hệ để được tư vấn.', 'The two models can be combined: dealers may still act as affiliates for retail orders. If you are unsure which one fits, please contact us for advice.'),
  },
  touch: {
    title: two('Liên hệ hợp tác', 'Contact us'),
    sub: two('Chúng tôi cũng sẵn sàng trao đổi về các đề xuất khác: sự kiện, phòng tập, hợp tác thương hiệu.', 'We are also open to other proposals: events, gyms and brand collaborations.'),
  },
};
/* Lời văn mẫu cũ → lời văn mẫu hiện tại: ô nào còn nguyên chữ mẫu cũ thì tự đổi; ô chủ web đã tự viết thì giữ nguyên.
   Bảng so sánh: còn nguyên cả bảng mẫu cũ (bản thân mật hoặc bản trang trọng 4 dòng) → thay bằng bảng mẫu hiện tại (7 dòng, lấy từ 2 file chính sách, cân bằng hai bên). */
const OLD = new Map([
  ['Bạn có khách, có phòng tập hay chỉ mới muốn thử bán? Nhắn thẳng cho Duy, hai bên cùng tính cách làm hợp với bạn.', DEFAULT.lead],
  ['Hai cách bắt đầu', DEFAULT.ways.title],
  ['Cùng một sản phẩm, cùng giá bán cho khách. Khác nhau ở số vốn và phần bạn nhận.', DEFAULT.ways.sub],
  ['Cùng sản phẩm và cùng giá bán lẻ cho khách hàng. Điểm khác biệt nằm ở vốn đầu tư và quyền lợi của đối tác.', DEFAULT.ways.sub],
  ['Chưa chắc nên chọn bên nào? Cứ làm cộng tác viên trước, bán quen tay rồi lên đại lý.', DEFAULT.ways.note],
  ['Chưa xác định hình thức phù hợp? Bạn có thể bắt đầu với vai trò cộng tác viên và chuyển sang đại lý khi doanh số ổn định.', DEFAULT.ways.note],
  ['Chạm găng nhé?', DEFAULT.touch.title],
  ['Có ý tưởng khác, như sự kiện, phòng tập hay thương hiệu, bạn cũng cứ gọi.', DEFAULT.touch.sub],
]);
const sig = rows => rows.map(r => [r.k.vi, r.a.vi, r.b.vi].join('|')).join('¦');
const OLD_TABLES = new Set([
  'Hợp với|Người mới, học viên, HLV, người làm nội dung|Shop, phòng tập, CLB, HLV có lượng khách ổn định¦Vốn|Không cần vốn|Đơn đầu từ 10 Kuki, được trộn loại và màu¦Hàng hóa|Dapper giữ kho và giao cho khách|Bạn giữ hàng, bán tại chỗ và bán online¦Bạn nhận|Hoa hồng cố định trên mỗi sản phẩm|Giá sỉ, chiết khấu sản lượng và thưởng doanh số',
  'Phù hợp với|Cá nhân, học viên, huấn luyện viên, nhà sáng tạo nội dung|Cửa hàng, phòng tập, câu lạc bộ có lượng khách ổn định¦Vốn đầu tư|Không yêu cầu vốn|Đơn đầu tiên từ 10 Kuki, được chọn nhiều loại và màu¦Hàng hóa|Dapper lưu kho và giao hàng đến khách|Đại lý nhập hàng, bán tại cửa hàng và trực tuyến¦Quyền lợi|Hoa hồng cố định trên mỗi sản phẩm|Giá sỉ, chiết khấu theo sản lượng và thưởng doanh số',
]);
function formal(d) {
  if (OLD_TABLES.has(sig(d.ways.rows))) d.ways.rows = JSON.parse(JSON.stringify(DEFAULT.ways.rows));
  for (const [, p] of pairs(d)) { const n = OLD.get(p.vi); if (n) { p.vi = n.vi; p.en = n.en; } }
  return d;
}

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
  try { return formal(clean(JSON.parse(fs.readFileSync(FILE, 'utf8')))); } catch { return clean(DEFAULT); }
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

const buttons = d => '<div class="ht-btns">' +
  `<a class="ht-btn ht-btn--red" href="tel:${telOf(d.phone)}">${t('span', '', 'Gọi ngay', 'Call now')}</a>` +
  `<a class="ht-btn" href="${esc(zaloOf(d.zalo, d.phone))}" target="_blank" rel="noopener">${t('span', '', 'Nhắn Zalo', 'Message on Zalo')}</a>` +
  `<button class="ht-copy" type="button" data-ht-copy="${telOf(d.phone)}">${t('span', '', 'Sao chép số', 'Copy number')}</button></div>`;
// cặp VI / EN (chưa có tiếng Anh → tiếng Việt); ô trống thì bỏ hẳn thẻ
const tp = (tag, cls, p) => (p.vi ? t(tag, cls, p.vi, p.en || p.vi) : '');
// chưa có ảnh: logo đã tải lên ở Thiết lập → Thương hiệu, chưa tải thì logo DC
const logoBox = () => { const u = require('./settings').all().brand.logo; return u ? `<div class="ht-ph"><img src="${esc(u)}" alt=""></div>` : LOGO; };
const LOGO = '<div class="ht-ph"><svg viewBox="0 0 200 168" aria-hidden="true"><path fill-rule="evenodd" d="M10 28 28 10h82l12 16 6 34 2 24-2 24-6 34-12 16H28l-18-18zM42 52h58l8 32-8 32H42z"/><path d="M132 10h40l22 22-20 22h-20v60h20l20 22-22 22h-40z"/></svg></div>';
const fullName = d => d.name + (d.nick ? ` (${d.nick})` : '');

function main(d) {
  const w = d.ways, full = fullName(d), phone = cls => `<a class="ht-phone${cls}" href="tel:${telOf(d.phone)}">${esc(d.phone)}</a>`;
  const portrait = d.photo ? `<img src="${esc(d.photo)}" alt="${esc(full + (d.role.vi ? ', ' + d.role.vi : ''))}" fetchpriority="high">` : logoBox();
  return `<main class="ht">
<section class="ht-hero"><div class="ht-in">
  <div class="ht-copy-col">
    ${t('p', 'ht-eyebrow', 'Hợp tác kinh doanh', 'Business partnership')}
    <h1>${tp('span', 'ht-h1a', d.title1)} ${tp('span', 'ht-h1b', d.title2)}</h1>
    ${tp('p', 'ht-lead', d.lead)}
    <div class="ht-contact">
      ${t('span', 'ht-label', 'Liên hệ trực tiếp', 'Direct contact')}
      ${phone('')}
      ${buttons(d)}
    </div>
  </div>
  <figure class="ht-pic"><div class="ht-frame">${portrait}</div>
    <figcaption><b>${esc(d.name)}${d.nick ? ` <span>(${esc(d.nick)})</span>` : ''}</b>${tp('small', '', d.role)}</figcaption></figure>
</div></section>
${w.on && w.rows.length ? `<section class="ht-ways"><div class="ht-wrap">
  ${t('p', 'ht-eyebrow', 'Hình thức hợp tác', 'Partnership models')}
  ${tp('h2', '', w.title)}
  ${tp('p', 'ht-sub', w.sub)}
  <table class="ht-tape"><thead><tr><td></td><th scope="col" class="ht-a">${tp('span', '', w.a)}</th><th scope="col" class="ht-b">${tp('span', '', w.b)}</th></tr></thead><tbody>
  ${w.rows.map(r => `<tr><th scope="row">${tp('span', '', r.k)}</th><td class="ht-a">${tp('span', '', r.a)}</td><td class="ht-b">${tp('span', '', r.b)}</td></tr>`).join('')}
  </tbody></table>
  ${tp('p', 'ht-note', w.note)}
</div></section>
` : ''}<section class="ht-touch"><div class="ht-wrap ht-touch-in">
  <div>
    ${t('p', 'ht-eyebrow', 'Liên hệ', 'Contact')}
    ${tp('h2', '', d.touch.title)}
    ${tp('p', 'ht-sub', d.touch.sub)}
  </div>
  <div class="ht-card">
    <dl>
      <div>${t('dt', '', 'Người liên hệ', 'Contact person')}<dd>${esc(full)}${tp('small', '', d.role)}</dd></div>
      <div>${t('dt', '', 'Điện thoại', 'Phone')}<dd>${phone(' ht-phone--card')}</dd></div>
    </dl>
    ${buttons(d)}
  </div>
</div></section>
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
