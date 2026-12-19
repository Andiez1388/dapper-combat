'use strict';
/**
 * Chỉnh HTML trước khi gửi cho khách / Google (không đổi nội dung đã soạn trong /admin):
 *  - h1Kw: thêm dòng từ khóa nhỏ vào thẻ H1 của trang (lấy từ tiêu đề SEO của chính trang đó, phần trước dấu "—" hoặc "|"),
 *          khẩu hiệu vẫn là chữ lớn. Đổi tiêu đề SEO trong /admin → dòng này đổi theo.
 *  - autoAlt: ảnh chưa có alt → lấy tiêu đề của khu vực chứa ảnh (H1–H3 đầu tiên trong cùng <section>), không có thì tiêu đề trang.
 *             Ảnh đã đặt alt trong /admin giữ nguyên; ảnh trang trí (aria-hidden, role=presentation) bỏ qua.
 */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
const text = h => unesc(String(h).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const BRAND = /^(shop\s+)?dapper\s+(combat|dudes)$/i;

function titleKw(html) {
  const m = /<title[^>]*>([^<]*)<\/title>/.exec(html); if (!m) return '';
  const parts = unesc(m[1]).split(/\s+[—–|]\s+/).map(x => x.trim()).filter(x => x && !BRAND.test(x));
  return parts[0] || '';
}
function h1Kw(html) {
  const kw = titleKw(html); if (!kw || kw.length < 8) return html;
  let done = false;
  return html.replace(/(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/, (m, a, inner, z) => {
    if (done || /class="h1-kw"/.test(inner) || text(inner).toLowerCase().includes(kw.toLowerCase())) return m;
    done = true;
    return a + inner + ` <span class="h1-kw">${esc(kw)}</span>` + z;   // có dấu cách: máy đọc không dính chữ khẩu hiệu với từ khóa
  });
}
function autoAlt(html) {
  const heads = []; let m;
  const reH = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/g;
  while ((m = reH.exec(html))) { const t = text(m[2].replace(/<span class="h1-kw">[\s\S]*?<\/span>/, '')); if (t) heads.push([m.index, t]); }
  const page = titleKw(html) || 'Dapper Combat', seen = new Map();
  // vùng <noscript> giữ nguyên
  const skip = []; const reN = /<noscript>[\s\S]*?<\/noscript>/g; while ((m = reN.exec(html))) skip.push([m.index, m.index + m[0].length]);
  return html.replace(/<img\b[^>]*>/g, (tag, pos) => {
    const alt = /\salt="([^"]*)"/.exec(tag);
    if ((alt && alt[1].trim()) || /aria-hidden="true"|role="presentation"|role="none"/.test(tag) || skip.some(([a, b]) => pos >= a && pos < b)) return tag;
    let base;
    if (/class="[^"]*logo/i.test(tag)) base = 'Dapper Combat';
    else {
      const s = html.lastIndexOf('<section', pos), e = html.indexOf('</section>', pos);
      const inSec = s >= 0 && e >= 0 ? heads.find(h => h[0] > s && h[0] < e) : null, before = [...heads].reverse().find(h => h[0] < pos);
      // "tiêu đề khu vực — từ khóa của trang": khẩu hiệu một mình không nói ảnh thuộc trang gì
      const h = ((inSec || before || [0, ''])[1] || '').replace(/[.!…:\s]+$/, ''), pk = page.split(/[,:]/)[0].trim();
      base = h && h.toLowerCase() !== pk.toLowerCase() ? h + ' — ' + pk : pk;
      if (base.length > 110) base = base.slice(0, 108).replace(/\s+\S*$/, '') + '…';
      if (!/dapper/i.test(base)) base += ' | Dapper Combat';
    }
    const n = (seen.get(base) || 0) + 1; seen.set(base, n);
    const val = esc(base + (n > 1 ? ` (ảnh ${n})` : ''));
    return alt ? tag.replace(/\salt="[^"]*"/, ` alt="${val}"`) : tag.replace(/^<img\b/, `<img alt="${val}"`);
  });
}
module.exports = { h1Kw, autoAlt, titleKw };
