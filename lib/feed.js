'use strict';
/**
 * Nguồn dữ liệu sản phẩm cho Google Merchant Center (tab Mua sắm miễn phí, quảng cáo Shopping): GET /feed/google.xml
 * Mỗi size của một sản phẩm là một dòng (cùng item_group_id) để giá theo size và tồn kho theo size hiện đúng.
 * Chỉ dùng dữ liệu thật của sản phẩm; sản phẩm chưa có mã vạch → identifier_exists = no.
 */
const settings = require('./settings'), seo = require('./seo'), catseo = require('./catseo'), sizeprice = require('./sizeprice');
const L = v => (v && typeof v === 'object' ? v.vi || '' : String(v || ''));
const x = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function google(base, products, productSlug) {
  const sh = settings.all().shop, fee = Number(sh.shipFee) || 0, free = Number(sh.freeShip) || 0;
  const cats = sh.categories || [], abs = u => (/^\//.test(u || '') ? base + u : u), items = [];
  for (const p of products) {
    if (!(Number(p.price) > 0) || !p.img) continue;
    const cat = cats.find(c => c.id === p.cat), kw = cat ? catseo.h1Of(cat) : '', url = base + '/shop/' + productSlug(p);
    const imgs = seo.imagesOf(p).map(abs), desc = plain(L(p.full) || L(p.desc)) || p.name;
    const title = p.name + (kw && !p.name.toLowerCase().includes(kw.toLowerCase()) ? ' — ' + kw : '');
    const colors = (p.colors || []).map(c => c[2] || c[0]).filter(Boolean), sizes = (p.sizes || []).filter(Boolean);
    const one = sizes.length <= 1 || (sizes.length === 1 && /one size/i.test(sizes[0]));
    // tồn kho theo size (cộng mọi màu) nếu sản phẩm quản lý tồn theo biến thể, không thì theo tồn chung
    const stockOf = s => (p.stockBy ? Object.entries(p.stockBy).filter(([k]) => k.split('::')[0] === s).reduce((a, [, q]) => a + (Number(q) || 0), 0) : Number(p.stock) || 0);
    for (const s of (one ? [''] : sizes)) {
      const price = s ? sizeprice.sizePrice(p, s) : Number(p.price), stock = s ? stockOf(s) : Number(p.stock) || 0;
      items.push('<item>' + [
        ['g:id', (p.id + (s ? '-' + slug(s) : '')).slice(0, 50)], ['g:title', (title + (s ? ' — size ' + s : '')).slice(0, 150)], ['g:description', desc.slice(0, 4900)],
        ['g:link', url], ['g:image_link', imgs[0]], ...imgs.slice(1, 11).map(u => ['g:additional_image_link', u]),
        ['g:availability', stock > 0 ? 'in_stock' : 'out_of_stock'], ['g:price', price + ' VND'], ['g:condition', 'new'],
        ['g:brand', p.brand || 'Dapper Combat'], ['g:mpn', p.id], ['g:identifier_exists', 'no'],
        kw ? ['g:product_type', kw] : null, one ? null : ['g:item_group_id', p.id], s ? ['g:size', s] : null,
        colors.length ? ['g:color', colors.slice(0, 3).join('/')] : null,
      ].filter(Boolean).map(([k, v]) => `<${k}>${x(v)}</${k}>`).join('') +
        `<g:shipping><g:country>VN</g:country><g:price>${free && price >= free ? 0 : fee} VND</g:price></g:shipping></item>`);
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>' +
    `<title>Dapper Combat</title><link>${x(base)}/shop</link><description>Sản phẩm đang bán tại Dapper Combat</description>\n` + items.join('\n') + '\n</channel></rss>\n';
}
module.exports = { google };
