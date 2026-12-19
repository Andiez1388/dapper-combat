/*
 * Tối ưu tìm kiếm (SEO) + công cụ trả lời / AI (AEO, GEO)
 *  - dữ liệu có cấu trúc (schema.org JSON-LD): doanh nghiệp, website, sản phẩm (giá, giao hàng, bảo hành, chính sách đổi trả, thông số), khóa học, hỏi đáp
 *  - nội dung trang sản phẩm có sẵn trong HTML (máy đọc của AI như ChatGPT, Perplexity, Claude không chạy JavaScript)
 *  - /llms.txt: bản tóm tắt website cho AI (doanh nghiệp, sản phẩm + giá, khóa học + học phí, chính sách, liên hệ)
 *  - IndexNow: báo Bing (nguồn của ChatGPT Search, Copilot) và Yandex ngay khi sản phẩm / trang phụ thay đổi
 * Mọi số liệu lấy từ dữ liệu đang chạy (sản phẩm, Thiết lập, Liên hệ & MXH, Chữ trên trang) → sửa ở /admin là tự cập nhật.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { parseDocument, DomUtils } = require('htmlparser2');
const { DATA_DIR } = require('./paths');

const cms = () => require('./cms');
const settings = () => require('./settings');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const vnd = n => Math.round(Number(n) || 0).toLocaleString('vi-VN') + '₫';
const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const L = o => (o && typeof o === 'object' ? o.vi || '' : o || '');

/* ─── Doanh nghiệp ─────────────────────────────────────────────────────────── */
const OPEN_DAYS = { '1-6': [1, 2, 3, 4, 5, 6], '0-6': [1, 2, 3, 4, 5, 6, 0], '1-5': [1, 2, 3, 4, 5], '1-6,0': [1, 2, 3, 4, 5, 6, 0] };
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function biz() {
  const c = cms().contactConfig(), s = settings().all();
  return {
    c, name: 'Dapper Combat', legal: c.company || '', tax: c.taxId || '', phone: c.phone && !/x/i.test(c.phone) ? c.phone.replace(/\s+/g, '') : '',
    email: c.email || '', street: c.addr1 || '', city: String(c.addr2 || '').replace(/,?\s*(Việt Nam|Vietnam)\s*$/i, ''), office: c.regAddr || '', rep: c.legalRep || '',
    sameAs: [c.facebook, c.instagram, c.youtube, c.zalo].filter(u => /^https:\/\//.test(u || '')),
    logo: (s.brand && (s.brand.logo || s.brand.favicon)) || '', days: OPEN_DAYS[c.hoursDays] || OPEN_DAYS['1-6'], open: c.hoursOpen, close: c.hoursClose, maps: c.maps || '',
  };
}
// Trang chủ: 1 "đồ thị" gồm Tổ chức (doanh nghiệp) + Website + Phòng tập / cửa hàng (địa điểm thật để hiện trên Google Maps / trả lời "gần tôi")
function homeGraph(base, shareImg) {
  const b = biz(), id = k => base + '/#' + k, abs = u => (/^\//.test(u || '') ? base + u : u);
  const address = { '@type': 'PostalAddress', streetAddress: b.street, addressLocality: b.city, addressRegion: 'TP. Hồ Chí Minh', addressCountry: 'VN' };
  const org = {
    '@type': 'Organization', '@id': id('org'), name: b.name, url: base + '/', ...(b.legal ? { legalName: b.legal } : {}), ...(b.tax ? { taxID: b.tax } : {}),
    logo: orgNode(base).logo, ...(shareImg ? { image: abs(shareImg) } : {}), address, ...(b.sameAs.length ? { sameAs: b.sameAs } : {}),
    ...(b.rep ? { founder: { '@type': 'Person', name: b.rep.split(/\s+[—-]\s+/)[0] } } : {}),
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer service', areaServed: 'VN', availableLanguage: ['Vietnamese', 'English'], ...(b.phone ? { telephone: b.phone } : {}), ...(b.email ? { email: b.email } : {}) }],
    description: 'Dapper Combat — học viện Boxing tại Thủ Đức, TP. Hồ Chí Minh: lớp Boxing cho người mới đến võ sĩ thi đấu, đồ tập Boxing chính hãng, setup phòng tập Boxing.',
    knowsAbout: ['Boxing', 'Quyền Anh', 'Găng tay Boxing', 'Huấn luyện Boxing', 'Setup phòng tập Boxing'],
  };
  const site = { '@type': 'WebSite', '@id': id('website'), url: base + '/', name: 'Dapper Combat', alternateName: ['Dapper Việt Nam', 'Dapper Combat Academy'], inLanguage: ['vi', 'en'], publisher: { '@id': id('org') } };
  const gym = {
    '@type': ['ExerciseGym', 'SportingGoodsStore'], '@id': id('place'), name: 'Dapper Combat', url: base + '/', parentOrganization: { '@id': id('org') }, address,
    ...(b.phone ? { telephone: b.phone } : {}), ...(b.email ? { email: b.email } : {}), ...(shareImg ? { image: abs(shareImg) } : {}), ...(b.maps ? { hasMap: b.maps } : {}),
    priceRange: '₫₫', currenciesAccepted: 'VND', paymentAccepted: 'Tiền mặt, Chuyển khoản, VietQR, MoMo, ZaloPay, Thẻ, Trả góp, COD',
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: b.days.map(i => WEEK[i]), opens: b.open, closes: b.close }],
    areaServed: ['Thủ Đức', 'TP. Hồ Chí Minh', 'Việt Nam'], ...(b.sameAs.length ? { sameAs: b.sameAs } : {}),
  };
  return { '@context': 'https://schema.org', '@graph': [org, site, gym] };
}

// tổ chức (đơn vị phát hành / tác giả) đầy đủ tên + logo — Google yêu cầu publisher có tên, logo; dùng chung mọi trang
function orgNode(base) {
  const b = biz(), logo = b.logo && !/\.svg(\?|$)/i.test(b.logo) ? b.logo : '/assets/img/icon-512.png';
  return { '@type': 'Organization', '@id': base + '/#org', name: b.name, url: base + '/', logo: { '@type': 'ImageObject', url: /^\//.test(logo) ? base + logo : logo }, ...(b.sameAs.length ? { sameAs: b.sameAs } : {}) };
}

/* ─── Sản phẩm ─────────────────────────────────────────────────────────────── */
// thông số hiển thị (riêng sản phẩm → theo danh mục) — dùng chung cho dữ liệu Google, nội dung HTML và llms.txt
function specOf(p) {
  const cat = (settings().all().shop.categories || []).find(c => c.id === p.cat) || {}, o = p.spec || {};
  const war = L(o.warranty) || (cat.warranty != null && cat.warranty !== '' ? (Number(cat.warranty) ? cat.warranty + ' tháng' : 'Không bảo hành') : '');
  const brand = p.brand || 'Dapper Combat', bn = L(o.brandNote);
  const rows = [['Thương hiệu', brand + (bn ? ' — ' + bn : '')], ['Chất liệu', L(o.material) || L(cat.material)], ['Xuất xứ', L(o.origin) || cms().textVi('shop.spec.vn', 'Việt Nam')], ['Trọng lượng', o.weight || cat.weight || ''], ['Bảo hành', war]];
  (o.rows || []).forEach(r => rows.push([L(r.k), L(r.v)]));
  return { cat, rows: rows.filter(r => r[0] && r[1]) };
}
// mọi ảnh của sản phẩm (ảnh chính, ảnh hộp, ảnh phụ, ảnh từng màu — màu = [mã, HEX, tên VI, tên EN, ảnh đầu, [ảnh thêm]]), không trùng
const imagesOf = p => [...new Set([p.img, p.box].concat(p.images || [], ...(p.colors || []).map(c => [c[4]].concat(Array.isArray(c[5]) ? c[5] : []))).filter(u => typeof u === 'string' && u))];
const skuOf = p => { const r = ((p.spec || {}).rows || []).find(x => /^(sku|mã( sản phẩm| sp)?)$/i.test(L(x.k).trim())); return r ? L(r.v) : p.id; };
function productLd(p, url, base, rawDesc) {
  const s = settings().all().shop, abs = u => (/^\//.test(u || '') ? base + u : u), sp = specOf(p);
  const eta = s.eta || { stdMin: 2, stdMax: 4 }, free = Number(s.freeShip) || 0, fee = Number(s.shipFee) || 0;
  const year = new Date(Date.now() + 7 * 3600e3).getUTCFullYear();
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: skuOf(p), mpn: skuOf(p), description: rawDesc, url,
    image: imagesOf(p).map(abs),
    brand: { '@type': 'Brand', name: p.brand || 'Dapper Combat' },
    ...(sp.cat.name ? { category: require('./catseo').h1Of(sp.cat) } : {}),
    ...((p.colors || []).length ? { color: p.colors.map(c => c[2] || c[0]).join(', ') } : {}),
    ...((p.sizes || []).length && !(p.sizes.length === 1 && /one size/i.test(p.sizes[0])) ? { size: p.sizes.join(', ') } : {}),
    additionalProperty: sp.rows.map(([name, value]) => ({ '@type': 'PropertyValue', name, value: String(value).replace(/\s*\n+\s*/g, '; ') })),
    offers: {
      '@type': 'Offer', url, priceCurrency: 'VND', price: p.price, priceValidUntil: year + 1 + '-12-31', itemCondition: 'https://schema.org/NewCondition',
      availability: 'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'OutOfStock'), seller: { '@id': base + '/#org' },
      shippingDetails: {
        '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'VN' },
        shippingRate: { '@type': 'MonetaryAmount', value: free && p.price >= free ? 0 : fee, currency: 'VND' },
        deliveryTime: { '@type': 'ShippingDeliveryTime', handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: eta.stdMin || 2, maxValue: eta.stdMax || 4, unitCode: 'DAY' } },
      },
      // không nhận đổi trả sau khi đã nhận hàng (kiểm tra khi nhận: giao sai / hư hỏng → từ chối nhận, giao lại hoặc hoàn tiền)
      hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'VN', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
        merchantReturnLink: base + '/trang/chinh-sach-doi-tra' },
    },
  };
  // bảo hành theo sản phẩm (ô Bảo hành riêng, không có thì theo danh mục): "12 tháng", "2 năm", "6 tháng lỗi nhà sản xuất"
  const war = (sp.rows.find(r => r[0] === 'Bảo hành') || [])[1] || '', wm = /(\d+)\s*(tháng|năm|month|year)/i.exec(war);
  if (wm && !/không/i.test(war)) ld.offers.warranty = { '@type': 'WarrantyPromise', durationOfWarranty: { '@type': 'QuantitativeValue', value: +wm[1] * (/năm|year/i.test(wm[2]) ? 12 : 1), unitCode: 'MON' } };
  const mat = sp.rows.find(r => r[0] === 'Chất liệu'); if (mat) ld.material = mat[1];
  if (p.old && p.old > p.price) ld.offers.priceSpecification = { '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/ListPrice', price: p.old, priceCurrency: 'VND' };
  if (p.reviews > 0 && p.rating > 0) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews };
  // đánh giá thật của khách (/admin → Sản phẩm → Đánh giá khách): số sao trung bình (khi chưa nhập tay) + tối đa 10 đánh giá cho Google
  const rv = (p.revTexts || []).filter(r => r && r.text);
  if (rv.length) {
    if (!ld.aggregateRating) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: Math.round(rv.reduce((a, r) => a + (+r.stars || 5), 0) / rv.length * 10) / 10, reviewCount: rv.length, bestRating: 5, worstRating: 1 };
    ld.review = rv.slice(0, 10).map(r => ({
      '@type': 'Review', author: { '@type': 'Person', name: r.name || 'Khách hàng' },
      reviewRating: { '@type': 'Rating', ratingValue: +r.stars || 5, bestRating: 5, worstRating: 1 },
      reviewBody: String(r.text).slice(0, 1000), ...(r.date ? { datePublished: r.date } : {}), ...(r.img ? { image: abs(r.img) } : {}),
    }));
  }
  return ld;
}
// nội dung trang sản phẩm có sẵn trong HTML (JavaScript của trang vẽ lại y hệt khi chạy): tên, giá, mô tả, thông số, ảnh
function productHtml(html, p, catName) {
  const sp = specOf(p), full = L(p.full) || L(p.desc), feats = (p.features || []).map(f => L(f)).filter(Boolean);
  const put = (id, inner) => { html = html.replace(new RegExp(`(<[a-z0-9]+[^>]*\\sid="${id}"[^>]*>)(</[a-z0-9]+>)`), (m, a, b) => a + inner + b); };
  // dòng danh mục: thương hiệu · tên danh mục có từ khóa (link về trang danh mục) — trùng với chữ JavaScript vẽ lại
  { const cs = require('./catseo'), sl = cs.slugs()[p.cat], kw = sp.cat.id ? cs.h1Of(sp.cat) : (catName || L(sp.cat.name));
    put('dCat', (p.brand ? esc(p.brand) + ' · ' : '') + (sl ? `<a href="/shop/danh-muc/${esc(sl)}">${esc(kw)}</a>` : esc(kw)));
    put('v3Crumb', '<a href="/shop" data-v3="shop">CỬA HÀNG</a><span>/</span>' + (sl ? `<a href="/shop/danh-muc/${esc(sl)}" data-v3="cat">${esc(kw)}</a>` : esc(kw)) + '<span>/</span><b>' + esc(p.name) + '</b>'); }
  put('dName', esc(p.name));
  put('dPrice', esc(vnd(p.price)));
  put('dDesc', esc(L(p.desc)));
  if (p.img) put('dStage', `<img src="${esc(p.img)}" alt="${esc(p.name)}" width="800" height="1000">`);
  put('dAcc', `<div class="acc-item open"><div class="acc-body"><div class="acc-inner">${esc(full)}</div></div></div>` +
    `<div class="acc-item"><div class="acc-body"><div class="acc-inner"><table class="spec-table">${sp.rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table></div></div></div>`);
  if (feats.length) put('dArticle', `<ul>${feats.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`);
  return html;
}

/* ─── Hỏi đáp (FAQPage) — đọc từ HTML đã áp chữ sửa ở /admin (mục ẩn bị bỏ) ── */
function faqLd(html, kind) {
  const doc = parseDocument(html), out = [];
  const off = el => { for (let n = el; n; n = n.parent) if (n.attribs && n.attribs['data-cms-off'] != null) return true; return false; };
  const txt = el => clean(DomUtils.textContent(el));
  const has = (el, cls) => el.attribs && (' ' + (el.attribs.class || '') + ' ').includes(' ' + cls + ' ');
  if (kind === 'course') {
    for (const d of DomUtils.findAll(e => e.name === 'details' && has(e, 'faq-item'), doc.children)) {
      if (off(d)) continue;
      const q = DomUtils.findOne(e => e.name === 'summary', d.children);
      const a = d.children.filter(c => c !== q && c.type === 'tag').map(txt).join(' ');
      if (q && txt(q) && a) out.push([txt(q), a]);
    }
  } else {
    const box = DomUtils.findOne(e => e.attribs && e.attribs.id === 'faqAcc', doc.children);
    for (const it of box ? DomUtils.findAll(e => has(e, 'acc-item'), box.children) : []) {
      if (off(it)) continue;
      const q = DomUtils.findOne(e => has(e, 'acc-head'), it.children), a = DomUtils.findOne(e => has(e, 'acc-inner'), it.children);
      const qt = q ? clean(DomUtils.textContent(q).replace(/[+×]\s*$/, '')) : '';
      if (qt && a && txt(a)) out.push([qt, txt(a)]);
    }
  }
  return out.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: out.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
}

/* ─── Khóa học (Course) — học phí lấy từ Thiết lập → Học phí & lịch tập ──────── */
function courses(base) {
  const c = settings().all().course, url = base + '/khoa-hoc', gt = (c.gtPackages || []).slice().sort((a, b) => a.months - b.months);
  const list = [
    { name: 'BOOK I — Foundation (12 tuần, 36 buổi)', desc: 'Khóa Boxing nền tảng 12 tuần cho người mới: kỹ thuật đứng thủ, di chuyển, đòn cơ bản, thể lực; có đánh giá đầu vào và đầu ra.', price: c.foundPrice, start: c.foundStart },
    gt.length && { name: 'Group Training — Boxing nhóm', desc: 'Tập kỹ thuật và thể lực Boxing theo nhóm cùng huấn luyện viên, linh hoạt ca sáng / tối. Gói ' + gt.map(g => g.months).join(' / ') + ' tháng.', price: gt[0].price, unit: gt[0].months === 1 ? 'tháng' : gt[0].months + ' tháng' },
    { name: 'Lớp Boxing học sinh – sinh viên (HSSV)', desc: 'Lớp Boxing giá ưu đãi cho học sinh, sinh viên, khung giờ cố định.', price: c.hssvMonth, unit: 'tháng' },
    { name: 'Membership — tập tự do', desc: 'Tập tự do trong giờ mở cửa, không cố định lịch.', price: c.memMonth, unit: 'tháng' },
    { name: 'PT 1-1 — Huấn luyện cá nhân Boxing', desc: 'Huấn luyện 1 kèm 1, giáo án cá nhân hóa theo mục tiêu và lịch của học viên.' },
  ].filter(Boolean);
  return list;
}
function coursesLd(base) {
  return { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Khóa học Boxing tại Dapper Combat', itemListElement: courses(base).map((x, i) => ({
    '@type': 'ListItem', position: i + 1, item: {
      '@type': 'Course', name: x.name, description: x.desc, url: base + '/khoa-hoc', inLanguage: 'vi', provider: { '@id': base + '/#org' },
      ...(x.price ? { offers: { '@type': 'Offer', category: 'Paid', price: x.price, priceCurrency: 'VND', url: base + '/khoa-hoc' } } : {}),
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Onsite', location: { '@id': base + '/#place' }, ...(x.start ? { startDate: x.start } : {}) },
    },
  })) };
}

/* ─── /llms.txt — bản tóm tắt cho AI ─────────────────────────────────────────── */
function llms(base, products, slug, pages, hidden = []) {
  const off = new Set(hidden);
  const b = biz(), s = settings().all(), sh = s.shop, eta = sh.eta || {}, now = { ...{ from: '08:00', to: '18:00', hMin: 1, hMax: 3 }, ...(sh.now || {}) };
  const cats = sh.categories || [], catName = id => L((cats.find(c => c.id === id) || {}).name);
  const lines = [
    '# Dapper Combat', '',
    '> Học viện Boxing và thương hiệu đồ tập Boxing tại Thủ Đức, TP. Hồ Chí Minh, Việt Nam. Dạy Boxing cho người mới đến võ sĩ thi đấu, bán găng tay, bảo hộ, áo quần tập Boxing (thương hiệu Dapper Combat, Dapper Dudes), nhận setup phòng tập Boxing trọn gói. Website: ' + base, '',
    '## Thông tin doanh nghiệp',
    b.legal ? `- Doanh nghiệp: ${b.legal}${b.tax ? ' (MST ' + b.tax + ')' : ''}` : null,
    b.office ? `- Trụ sở: ${b.office}` : null,
    b.rep ? `- Người đại diện: ${b.rep}` : null,
    (b.street || b.city) ? `- Phòng tập / cửa hàng: ${[b.street, b.city].filter(Boolean).join(', ')}` : null,
    b.phone ? `- Hotline / Zalo: ${b.phone}` : null, b.email ? `- Email: ${b.email}` : null,
    b.open ? `- Giờ mở cửa: ${b.open}–${b.close}, ${b.days.length === 7 ? 'tất cả các ngày trong tuần' : 'thứ 2 – thứ 7'}` : null,
    b.sameAs.length ? `- Mạng xã hội: ${b.sameAs.join(' · ')}` : null, '',
    '## Trang chính',
    `- [Trang chủ](${base}/): giới thiệu học viện, huấn luyện viên, khóa học, sản phẩm nổi bật`,
    `- [Cửa hàng](${base}/shop): đồ tập Boxing, giao toàn quốc`,
    `- [Khóa học Boxing](${base}/khoa-hoc): lịch học, học phí, đăng ký học thử`,
    off.has('/dich-vu-setup') ? null : `- [Dịch vụ setup phòng tập](${base}/dich-vu-setup): tư vấn, thiết bị, thi công phòng tập Boxing`,
    off.has('/truyen-nghe') ? null : `- [Truyền Nghề](${base}/truyen-nghe): đào tạo huấn luyện viên và võ sĩ chuyên nghiệp`,
    off.has('/xep-hang') ? null : `- [Academy Ranking](${base}/xep-hang): bảng xếp hạng, thành tích võ sĩ của học viện`,
    pages.some(p => p.kind === 'article') ? `- [Kiến thức Boxing](${base}/kien-thuc): bài hướng dẫn Boxing cho người mới — kỹ thuật, trang bị, lộ trình, học phí` : null,
    off.has('/cau-chuyen-founders') ? null : `- [Câu chuyện Founders](${base}/cau-chuyen-founders): người sáng lập và câu chuyện thành lập Dapper Combat`,
    off.has('/hop-tac') ? null : `- [${require('./partner').llms().title}](${base}/hop-tac): làm cộng tác viên hoặc đại lý, liên hệ ${require('./partner').llms().who}`,
    `- [Bản đầy đủ cho AI](${base}/llms-full.txt): toàn văn các bài Kiến thức Boxing và trang chính sách`, '',
  ];
  if (products.length) {
    const cl = require('./catseo').list(products);
    if (cl.length) { lines.push('## Danh mục sản phẩm'); for (const c of cl) lines.push(`- [${c.kw}](${base}${c.path}): ${c.n} mẫu. ${c.intro.replace(/\s+/g, ' ').slice(0, 220)}`); lines.push(''); }
    lines.push('## Sản phẩm đang bán');
    for (const p of products) {
      const sp = specOf(p).rows.map(r => r[0] + ': ' + String(r[1]).replace(/\s*\n+\s*/g, ', ')).join('; ');
      lines.push(`- [${p.name}](${base}/shop/${slug(p)}) — ${vnd(p.price)}${p.old > p.price ? ' (giá gốc ' + vnd(p.old) + ')' : ''}${p.stock > 0 ? '' : ' — tạm hết hàng'}. ${catName(p.cat) ? catName(p.cat) + '. ' : ''}${clean(L(p.desc)).slice(0, 220)}${sp ? ' ' + sp + '.' : ''}`);
    }
    lines.push('');
  }
  lines.push('## Khóa học & học phí');
  for (const x of courses(base)) lines.push(`- ${x.name}: ${x.price ? vnd(x.price) + (x.unit ? '/' + x.unit : '') : 'báo giá theo yêu cầu'}. ${x.desc}`);
  lines.push('- Buổi tập thử: miễn phí cho người mới, đăng ký tại ' + base + '/khoa-hoc', '');
  lines.push('## Giao hàng & thanh toán',
    `- Giao tiêu chuẩn toàn quốc (Viettel Post): ${eta.stdMin || 2}–${eta.stdMax || 4} ngày làm việc, phí ${vnd(sh.shipFee)}, miễn phí cho đơn từ ${vnd(sh.freeShip)}.`,
    `- Giao ngay nội thành TP.HCM (Lalamove): ${now.hMin}–${now.hMax} giờ, đơn xác nhận ${now.from}–${now.to}, đồng giá ${vnd(sh.expressFee)}.`,
    '- Thanh toán: chuyển khoản / VietQR, MoMo, ZaloPay, thẻ qua VNPay, trả góp, COD (đặt cọc trước một phần), tiền mặt tại cửa hàng. Chi tiết: ' + base + '/trang/chinh-sach-thanh-toan',
    '- Bảo hành chính hãng 6 tháng – 3 năm tùy sản phẩm cho dụng cụ tập (thời hạn ghi ở từng sản phẩm); đồ thời trang không bảo hành.',
    '- Không đổi trả sau khi đã nhận hàng: khách kiểm tra hàng khi nhận, giao sai hoặc hư hỏng thì từ chối nhận để được giao lại hoặc hoàn tiền. Chi tiết: ' + base + '/trang/chinh-sach-doi-tra', '');
  const arts = pages.filter(p => p.kind === 'article'), pols = pages.filter(p => p.kind !== 'article');
  if (arts.length) {
    lines.push('## Kiến thức Boxing (bài viết)');
    for (const p of arts) lines.push(`- [${L(p.title)}](${base}/kien-thuc/${p.slug})${L(p.desc) ? ': ' + clean(L(p.desc)) : ''}`);
    lines.push('');
  }
  if (pols.length) {
    lines.push('## Chính sách');
    for (const p of pols) lines.push(`- [${L(p.title)}](${base}/trang/${p.slug})`);
    lines.push('');
  }
  return lines.filter(x => x != null).join('\n') + '\n';
}

/* ─── IndexNow: báo công cụ tìm kiếm (Bing → ChatGPT Search, Copilot; Yandex…) có trang mới / vừa sửa ── */
const KEY_FILE = path.join(DATA_DIR, 'indexnow-key.txt');
function indexNowKey() {
  try { const k = fs.readFileSync(KEY_FILE, 'utf8').trim(); if (/^[a-f0-9]{32}$/.test(k)) return k; } catch { /* chưa có → tạo */ }
  const k = crypto.randomBytes(16).toString('hex');
  try { fs.writeFileSync(KEY_FILE, k); } catch { /* bỏ qua */ }
  return k;
}
let queue = new Set(), timer = null;
const log = { last: null };
// urls: đường dẫn trong web (/shop/…); gửi gộp sau 30 giây; chỉ khi đã có địa chỉ website thật (Thiết lập → Thông báo) và không ở chế độ riêng tư
function ping(urls) {
  const s = settings().all(), base = String((s.notify || {}).siteUrl || process.env.SITE_URL || '').replace(/\/+$/, '');
  if (!/^https:\/\/[^/]+\.[a-z]{2,}$/i.test(base) || settings().isPrivate() || process.env.NODE_ENV === 'test') return false;
  [].concat(urls || []).forEach(u => u && queue.add(base + u));
  if (timer) return true;
  timer = setTimeout(() => {
    timer = null;
    const list = [...queue].slice(0, 1000); queue = new Set();
    if (!list.length) return;
    const key = indexNowKey(), body = JSON.stringify({ host: new URL(base).host, key, keyLocation: base + '/' + key + '.txt', urlList: list });
    const req = https.request('https://api.indexnow.org/indexnow', { method: 'POST', timeout: 15000, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) } }, res => {
      log.last = { at: Date.now(), status: res.statusCode, count: list.length }; res.resume();
    });
    req.on('error', e => { log.last = { at: Date.now(), error: e.message, count: list.length }; });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.end(body);
  }, 30000);
  if (timer.unref) timer.unref();
  return true;
}

/* ─── /llms-full.txt — toàn văn bài viết + chính sách (chữ thường, không HTML) cho AI trích dẫn ─── */
function htmlText(h) {
  return String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<h([1-6])[^>]*>/gi, (m, n) => '\n\n' + '#'.repeat(Math.min(6, Number(n) + 1)) + ' ').replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<(br|\/p|\/div|\/tr|\/ul|\/ol|\/table|\/dd|\/dt)[^>]*>/gi, '\n').replace(/<t[dh][^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function llmsFull(base, products, slug, pages, hidden = []) {
  const fill = t => settings().fillTokens(t, 'vi');
  const cmsT = h => { try { return cms().transform('trang/x.html', h); } catch { return h; } };
  const head = llms(base, products, slug, pages, hidden);
  const arts = pages.filter(p => p.kind === 'article').sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const pols = pages.filter(p => p.kind !== 'article');
  const one = (p, url) => [`## ${L(p.title)}`, `URL: ${url}`, p.date ? `Ngày đăng: ${p.date}` : null, p.updatedAt ? `Cập nhật: ${new Date(p.updatedAt).toISOString().slice(0, 10)}` : null,
    L(p.desc) ? `Tóm tắt: ${clean(L(p.desc))}` : null, '', htmlText(fill(cmsT(L(p.body)))), ''].filter(x => x != null).join('\n');
  return [head, '# Toàn văn — Kiến thức Boxing', '', ...arts.map(p => one(p, base + '/kien-thuc/' + p.slug)), '# Toàn văn — Chính sách', '', ...pols.map(p => one(p, base + '/trang/' + p.slug))].join('\n') + '\n';
}

module.exports = { orgNode, llmsFull, homeGraph, productLd, imagesOf, productHtml, faqLd, coursesLd, llms, indexNowKey, ping, log, specOf, biz };
