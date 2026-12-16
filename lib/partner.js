/*
 * Trang "Hợp tác với chúng tôi" (/hop-tac) — mở từ tab đỏ trên thanh menu (site.js → partner, hop-tac-tab.css).
 *   Đầu trang: góc đài + ảnh Co-founder + số gọi / Zalo · Bảng so CTV và Đại lý · Hai găng chạm nhau + số liên hệ lớn.
 *   Nội dung so sánh lấy từ Chính sách Dropshipping và Chính sách đại lý 2026–2027 (không ghi giá nhập / mức hoa hồng lên web).
 *   Ảnh: đặt file public/assets/img/hop-tac/andiez.(webp|jpg|jpeg|png) là tự hiện; chưa có file thì khung ảnh hiện logo DC.
 *   Chữ VI / EN đổi bằng data-pg-vi / data-pg-en của khung trang phụ (public/trang.html).
 */
const fs = require('fs');
const path = require('path');

const CONTACT = { name: 'Andiez Tran', nick: 'Duy', phone: '+84 907 766 775', tel: '+84907766775', zalo: 'https://zalo.me/0907766775' };
const IMG_DIR = path.join(__dirname, '..', 'public', 'assets', 'img', 'hop-tac');
const photo = () => ['webp', 'jpg', 'jpeg', 'png'].map(x => 'andiez.' + x).find(f => fs.existsSync(path.join(IMG_DIR, f)));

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

const buttons = () => '<div class="ht-btns">' +
  `<a class="ht-btn ht-btn--red" href="tel:${CONTACT.tel}">${t('span', '', 'Gọi ngay', 'Call now')}</a>` +
  `<a class="ht-btn" href="${CONTACT.zalo}" target="_blank" rel="noopener">${t('span', '', 'Nhắn Zalo', 'Message on Zalo')}</a>` +
  `<button class="ht-copy" type="button" data-ht-copy="${CONTACT.tel}">${t('span', '', 'Chép số', 'Copy number')}</button></div>`;

const ROWS = [
  ['Hợp với', 'Good for', 'Người mới, học viên, HLV, người làm nội dung', 'Newcomers, students, coaches, content creators', 'Shop, phòng tập, CLB, HLV có lượng khách ổn định', 'Shops, gyms, clubs and coaches with steady customers'],
  ['Vốn', 'Capital', 'Không cần vốn', 'None needed', 'Đơn đầu từ 10 Kuki, được trộn loại và màu', 'First order from 10 Kuki, mixed types and colours'],
  ['Hàng hóa', 'Stock', 'Dapper giữ kho và giao cho khách', 'Dapper stores it and ships to your customer', 'Bạn giữ hàng, bán tại chỗ và bán online', 'You hold the stock and sell in store and online'],
  ['Bạn nhận', 'You earn', 'Hoa hồng cố định trên mỗi sản phẩm', 'A fixed commission on every item', 'Giá sỉ, chiết khấu sản lượng và thưởng doanh số', 'Wholesale price, volume discounts and sales bonuses'],
];

function main() {
  const pic = photo(), full = `${CONTACT.name} (${CONTACT.nick})`;
  const portrait = pic
    ? `<img src="/assets/img/hop-tac/${pic}" alt="${esc(full)}, Co-founder" fetchpriority="high">`
    : '<div class="ht-ph"><svg viewBox="0 0 200 168" aria-hidden="true"><path fill-rule="evenodd" d="M10 28 28 10h82l12 16 6 34 2 24-2 24-6 34-12 16H28l-18-18zM42 52h58l8 32-8 32H42z"/><path d="M132 10h40l22 22-20 22h-20v60h20l20 22-22 22h-40z"/></svg></div>';
  return `<main class="ht">
<section class="ht-hero"><div class="ht-in">
  <div class="ht-copy-col">
    <h1>${t('span', 'ht-h1a', 'Hợp tác', 'Partner')} ${t('span', 'ht-h1b', 'với chúng tôi', 'with us')}</h1>
    ${t('p', 'ht-lead', 'Bạn có khách, có phòng tập hay chỉ mới muốn thử bán? Nhắn thẳng cho Duy, hai bên cùng tính cách làm hợp với bạn.', 'Got customers, a gym, or just want to try selling? Message Duy directly and work out a setup that suits you.')}
    <a class="ht-phone" href="tel:${CONTACT.tel}">${CONTACT.phone}</a>
    ${buttons()}
  </div>
  <div class="ht-corner">${ROPES}<i class="ht-post" aria-hidden="true"></i>
    <figure class="ht-pic">${portrait}
      <figcaption><b>${esc(CONTACT.name)} <span>(${esc(CONTACT.nick)})</span></b><small>Co-founder</small></figcaption></figure>
  </div>
</div></section>
<section class="ht-ways"><div class="ht-wrap">
  ${t('h2', '', 'Hai cách bắt đầu', 'Two ways to start')}
  ${t('p', 'ht-sub', 'Cùng một sản phẩm, cùng giá bán cho khách. Khác nhau ở số vốn và phần bạn nhận.', 'Same products, same price for your customers. What differs is the capital and what you earn.')}
  <table class="ht-tape"><thead><tr><th scope="col" class="ht-a">${t('span', '', 'Cộng tác viên', 'Affiliate')}</th><td>${MINI}</td><th scope="col" class="ht-b">${t('span', '', 'Đại lý', 'Dealer')}</th></tr></thead><tbody>
  ${ROWS.map(r => `<tr><td class="ht-a">${t('span', '', r[2], r[3])}</td><th scope="row">${t('span', '', r[0], r[1])}</th><td class="ht-b">${t('span', '', r[4], r[5])}</td></tr>`).join('')}
  </tbody></table>
  ${t('p', 'ht-note', 'Chưa chắc nên chọn bên nào? Cứ làm cộng tác viên trước, bán quen tay rồi lên đại lý.', 'Not sure which one? Start as an affiliate, then move up to dealer once you find your rhythm.')}
</div></section>
<section class="ht-touch" data-ht-touch>
  <div class="ht-gloves">${glove('ht-glove--l', 'htgl')}${glove('ht-glove--r', 'htgr')}<svg class="ht-spark" viewBox="0 0 200 90" aria-hidden="true"><path d="M100 78V8M58 82 28 30M142 82l30-52"/></svg></div>
  <div class="ht-wrap">
    ${t('h2', '', 'Chạm găng nhé?', 'Touch gloves?')}
    ${t('p', 'ht-sub', 'Có ý tưởng khác, như sự kiện, phòng tập hay thương hiệu, bạn cũng cứ gọi.', 'Got something else in mind, like an event, a gym or a brand? Call us too.')}
    <a class="ht-phone ht-phone--xl" href="tel:${CONTACT.tel}">${CONTACT.phone}</a>
    <p class="ht-who">${esc(full)}, Co-founder</p>
    ${buttons()}
  </div>
</section>
</main>`;
}

function page() {
  return {
    slug: 'hop-tac', title: { vi: 'Hợp tác với chúng tôi', en: 'Partner with us' },
    desc: { vi: 'Làm cộng tác viên hoặc đại lý Dapper Dudes, Dapper Combat. Liên hệ trực tiếp Co-founder Andiez Tran (Duy): +84 907 766 775.', en: 'Become a Dapper Dudes or Dapper Combat affiliate or dealer. Talk directly to Co-founder Andiez Tran (Duy): +84 907 766 775.' },
    body: { vi: '', en: '' }, cover: '', main: main(),
  };
}

module.exports = { page, CONTACT };
