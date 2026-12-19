'use strict';
/**
 * Trang danh mục của Shop: /shop/danh-muc/<đường dẫn> — mỗi danh mục một trang riêng cho Google / AI
 * (tiêu đề, H1 có từ khóa, đoạn giới thiệu, hỏi đáp, danh sách sản phẩm). Nội dung sửa ở /admin → Danh mục sản phẩm;
 * ô nào để trống thì tự soạn từ dữ liệu thật (tên danh mục, số mẫu, giá, bảo hành, phí giao) — không bịa số liệu.
 */
const settings = require('./settings');
const L = v => (v && typeof v === 'object' ? v.vi || '' : String(v || ''));
const vnd = n => Number(n || 0).toLocaleString('vi-VN') + '₫';
const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
// tên danh mục + "Boxing" (chưa có thì thêm): "Áo thun" → "Áo thun Boxing"
const kwOf = name => (/boxing/i.test(name) ? name : name + ' Boxing');
const cut = (t, n = 158) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n - 1); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 30)).replace(/[,;:\s–—-]+$/, '') + '…'; };

// đường dẫn của từng danh mục (không trùng nhau): ô "Đường dẫn" trong admin, để trống → từ tên
function slugs(cats = settings.all().shop.categories || []) {
  const out = {}, used = new Set();
  for (const c of cats) {
    let s = slugify(c.slug) || slugify(kwOf(L(c.name))) || c.id;
    if (used.has(s)) s = (s + '-' + c.id).slice(0, 70);
    used.add(s); out[c.id] = s;
  }
  return out;
}
const h1Of = c => String(c.h1 || '').trim() || kwOf(L(c.name));

function of(c, products, slug) {
  const sh = settings.all().shop, name = L(c.name), kw = h1Of(c), items = products.filter(p => p.cat === c.id);
  const prices = items.map(p => Number(p.price) || 0).filter(Boolean), min = Math.min(...prices), max = Math.max(...prices), n = items.length;
  const range = !prices.length ? '' : min === max ? 'giá ' + vnd(min) : 'giá từ ' + vnd(min) + ' đến ' + vnd(max);
  const desc0 = L(c.desc).replace(/\s+/g, ' ').trim(), mat = L(c.material);
  const intro = String(c.intro || '').trim() ||
    [desc0, n ? `Dapper Combat hiện có ${n} mẫu ${name.toLowerCase()}${range ? ', ' + range : ''}.` : '', mat ? `Chất liệu: ${mat}.` : ''].filter(Boolean).join(' ');
  let faq = (Array.isArray(c.faq) ? c.faq : []).filter(x => x && x.q && x.a).map(x => [x.q, x.a]);
  if (!faq.length) {
    const eta = sh.eta || {}, fee = Number(sh.shipFee) || 0, free = Number(sh.freeShip) || 0;
    if (n && range) faq.push([`${kw} tại Dapper Combat giá bao nhiêu?`, `Dapper Combat hiện có ${n} mẫu ${name.toLowerCase()}, ${range}.`]);
    if (Number(c.warranty) > 0) faq.push([`${name} có được bảo hành không?`, `Có. ${name} được bảo hành ${c.warranty} tháng; sản phẩm nào ghi thời hạn bảo hành riêng thì áp dụng theo thông tin trên trang sản phẩm đó.`]);
    faq.push([`Mua ${kw} giao hàng trong bao lâu?`, `Giao toàn quốc trong ${eta.stdMin || 2}–${eta.stdMax || 4} ngày${fee ? ', phí giao ' + vnd(fee) : ''}${free ? ' (miễn phí cho đơn từ ' + vnd(free) + ')' : ''}.` +
      (sh.expressEnabled ? ' Nội thành TP. Hồ Chí Minh có giao nhanh trong ngày.' : '')]);
  }
  return {
    id: c.id, name, kw, slug, path: '/shop/danh-muc/' + slug, n, items, intro, faq: faq.slice(0, 8),
    title: String(c.seoTitle || '').trim() || cut(`${kw} chính hãng — Dapper Combat`, 65),
    desc: String(c.seoDesc || '').trim() || cut(`${kw} Dapper Combat${desc0 ? ': ' + desc0 : '.'} ${n ? n + ' mẫu' + (range ? ', ' + range : '') + '. ' : ''}Giao nhanh TP.HCM và toàn quốc.`),
  };
}
// danh mục có trang riêng: đang hiện trên thanh lọc và có ít nhất 1 sản phẩm đang bán
function list(products) {
  const cats = (settings.all().shop.categories || []), sl = slugs(cats);
  return cats.filter(c => !c.hidden && products.some(p => p.cat === c.id)).map(c => of(c, products, sl[c.id]));
}
const bySlug = (slug, products) => list(products).find(c => c.slug === slug) || null;
const byId = (id, products) => list(products).find(c => c.id === id) || null;

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// khối chữ dưới lưới sản phẩm: giới thiệu + hỏi đáp (hiện sẵn trong HTML; JavaScript chỉ ẩn khi khách chuyển sang danh mục khác)
function block(c) {
  const paras = c.intro.split(/\n{2,}|\n/).map(x => x.trim()).filter(Boolean).map(x => '<p>' + esc(x) + '</p>').join('');
  const qa = c.faq.map(([q, a]) => `<details class="cat-seo__q"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  return `<section class="cat-seo" data-cat-seo="${esc(c.id)}" aria-label="${esc(c.kw)}"><div class="cat-seo__in"><div class="cat-seo__a"><h2>${esc(c.kw)} tại Dapper Combat</h2>${paras}</div>` +
    (qa ? `<div class="cat-seo__b"><h2>Câu hỏi thường gặp</h2>${qa}</div>` : '') + '</div></section>';
}
const faqLd = c => (c.faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null);

module.exports = { slugs, h1Of, kwOf, list, bySlug, byId, block, faqLd };
