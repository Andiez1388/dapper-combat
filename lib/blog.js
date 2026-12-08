/*
 * Mục "Kiến thức Boxing" — /kien-thuc (danh sách) và /kien-thuc/<bài>
 *   Bài viết = trang phụ loại "article" (/admin → Trang phụ → Viết bài Kiến thức): tiêu đề, mô tả, ảnh đầu bài, chủ đề, ngày đăng.
 *   Dựng trên khuôn trang phụ (public/trang.html): menu + chân trang chung, đổi VI / EN.
 *   Cho Google / AI: BlogPosting, BreadcrumbList, FAQPage (mục "Câu hỏi thường gặp" trong bài: tiêu đề nhỏ = câu hỏi, đoạn sau = trả lời).
 */
const { parseDocument, DomUtils } = require('htmlparser2');
const pages = require('./pages');

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const minutes = p => Math.max(1, Math.round(strip(p.body && p.body.vi).split(' ').length / 220));
const dmy = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
const slugify = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const T = (vi, en) => ({ vi, en });

const CSS = `<style>
  .kt-wide{max-width:1180px!important}
  .kt-lead{font-size:1.12rem;line-height:1.7;color:#3a3a3a;margin:-1.2rem 0 1.6rem}
  .kt-meta{display:flex;flex-wrap:wrap;gap:.4rem 1rem;font-family:var(--f-mono);font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;color:#6b6b6b;margin:0 0 2.2rem;padding-bottom:1.4rem;border-bottom:1px solid #dcdcdc}
  .pg-eyebrow a{text-decoration:none;color:inherit}.pg-eyebrow a:hover{color:var(--red)}
  .kt-chips{display:flex;flex-wrap:wrap;gap:.5rem;margin:0 0 2rem}
  .kt-chips a{font-family:var(--f-mono);font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;text-decoration:none;padding:.55rem .9rem;border:1px solid #cfcfcf;color:#3a3a3a}
  .kt-chips a.on,.kt-chips a:hover{background:var(--ink);border-color:var(--ink);color:#fff}
  .kt-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.6rem}
  .kt-grid--3{margin-top:1rem}
  @media(max-width:960px){.kt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:600px){.kt-grid{grid-template-columns:1fr}}
  .kt-card{display:flex;flex-direction:column;text-decoration:none;color:inherit;background:#fff;border:1px solid #e6e2dc;transition:transform .2s,box-shadow .2s}
  .kt-card:hover{transform:translateY(-4px);box-shadow:0 18px 40px rgba(0,0,0,.1)}
  .kt-card img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#111;margin:0}
  .kt-card-b{display:flex;flex-direction:column;gap:.55rem;padding:1.1rem 1.2rem 1.3rem;flex:1}
  .kt-card-t{font-family:var(--f-mono);font-size:.66rem;letter-spacing:.14em;text-transform:uppercase;color:var(--red)}
  .kt-card h2,.kt-card h3{font-family:var(--f-head);font-weight:500;font-size:1.35rem;line-height:1.25;margin:0;color:var(--ink);text-transform:none;letter-spacing:0}
  .kt-rel .kt-card h3{font-size:1.08rem}.kt-rel .kt-card p{display:none}.kt-rel .kt-card-b{padding:.9rem 1rem 1rem}
  .kt-hero{margin:0 0 2.2rem}.kt-hero img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;margin:0}
  article table{overflow-wrap:normal}article td:first-child{min-width:120px}
  @media(max-width:600px){article table{font-size:.8rem}article th,article td{padding:.55rem .4rem}article th{font-size:.62rem;letter-spacing:.06em}article td:first-child{min-width:92px}}
  .kt-card p{margin:0;font-size:.92rem;line-height:1.6;color:#4a4a4a}
  .kt-card-d{margin-top:auto;padding-top:.5rem;font-family:var(--f-mono);font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;color:#747474}
  .kt-empty{padding:3rem 0;color:#6b6b6b}
  article figure{margin:2rem 0}article figure img{margin:0;width:100%;border:1px solid #e6e2dc;background:#fff}
  article figcaption{font-size:.82rem;color:#6b6b6b;margin-top:.5rem;line-height:1.5}
  .kt-cta{margin:3rem 0 0;padding:1.8rem;background:var(--ink);color:#fff;display:grid;gap:.8rem}
  .kt-cta b{font-family:var(--f-display);font-size:1.6rem;letter-spacing:.04em;text-transform:uppercase}
  .kt-cta p{margin:0;color:rgba(255,255,255,.75);line-height:1.6}
  .kt-cta div{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:.4rem}
  .kt-cta a{font-family:var(--f-mono);font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;padding:.85rem 1.2rem;border:1px solid rgba(255,255,255,.4);color:#fff}
  .kt-cta a.kt-pri{background:var(--red);border-color:var(--red)}
  .kt-rel{margin:3.4rem 0 0}.kt-rel>h2{font-family:var(--f-head);font-weight:500;font-size:1.6rem;margin:0 0 1rem}
</style>`;

function card(p, lang, tag) {
  const en = lang === 'en', title = (en && p.title.en) || p.title.vi, desc = (en && p.desc.en) || p.desc.vi || '';
  const h = tag || 'h2';
  return `<a class="kt-card" href="/kien-thuc/${esc(p.slug)}">${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(title)}" loading="lazy" width="800" height="450">` : ''}` +
    `<span class="kt-card-b">${p.topic ? `<span class="kt-card-t">${esc(p.topic)}</span>` : ''}<${h}>${esc(title)}</${h}>${desc ? `<p>${esc(desc)}</p>` : ''}` +
    `<span class="kt-card-d">${esc(dmy(p.date))} · ${minutes(p)} ${en ? 'min read' : 'phút đọc'}</span></span></a>`;
}
// thẻ bài cho Trang chủ (mục Kiến thức Boxing) — dùng khung thẻ khóa học có sẵn
function homeCards(n = 3) {
  return pages.articles().slice(0, n).map(p => `<div class="course-card kt-hcard"><a class="cc-link" href="/kien-thuc/${esc(p.slug)}" aria-label="${esc(p.title.vi)}"></a>` +
    (p.cover ? `<div class="cc-media"><img loading="lazy" decoding="async" src="${esc(p.cover)}" alt="${esc(p.title.vi)}"></div>` : '') +
    `<div class="cc-body"><div class="cc-level">${p.topic ? esc(p.topic) + ' · ' : ''}${esc(dmy(p.date))} · ${minutes(p)} phút đọc</div><div class="cc-title">${esc(p.title.vi)}</div>` +
    `${p.desc.vi ? `<p class="cc-desc">${esc(p.desc.vi)}</p>` : ''}<div class="cc-footer"><div class="cc-price"></div><div class="cc-cta">ĐỌC BÀI →</div></div></div></div>`).join('');
}

// danh sách bài: ?chu-de=<chủ đề> lọc theo chủ đề
function listPage(topicSlug) {
  const all = pages.articles(), topics = [...new Set(all.map(p => p.topic).filter(Boolean))];
  const cur = topics.find(t => slugify(t) === topicSlug) || '';
  const list = cur ? all.filter(p => p.topic === cur) : all;
  const chips = topics.length > 1 ? `<nav class="kt-chips" aria-label="Chủ đề"><a href="/kien-thuc"${cur ? '' : ' class="on"'}>Tất cả</a>` +
    topics.map(t => `<a href="/kien-thuc?chu-de=${esc(slugify(t))}"${t === cur ? ' class="on"' : ''}>${esc(t)}</a>`).join('') + '</nav>' : '';
  const body = lang => chips + (list.length ? `<div class="kt-grid">${list.map(p => card(p, lang)).join('')}</div>` : `<p class="kt-empty">${lang === 'en' ? 'Articles are coming soon.' : 'Bài viết đang được chuẩn bị.'}</p>`);
  const page = {
    slug: 'kien-thuc', title: T('Kiến thức Boxing' + (cur ? ' — ' + cur : ''), 'Boxing knowledge'),
    desc: T('Kiến thức Boxing từ Dapper Combat: kỹ thuật cơ bản, cách chọn găng tay và đồ bảo hộ, lộ trình tập cho người mới, mẹo luyện tập an toàn.', 'Boxing knowledge from Dapper Combat: fundamentals, choosing gloves and protective gear, beginner training plans and safe training tips.'),
    body: { vi: body('vi'), en: body('en') }, cover: '',
  };
  let html = pages.render(page).replace('<main>', '<main class="kt-wide">').replace('<div class="pg-eyebrow">Dapper Combat</div>', '<div class="pg-eyebrow">Dapper Combat · Học viện Boxing</div>');
  return { html: html.replace('</head>', CSS + '</head>'), list, page };
}

// mục "… bước …" có danh sách đánh số ngay sau → HowTo (Google / AI đọc được từng bước)
function howtoOf(body) {
  const kids = parseDocument(String(body || '')).children.filter(n => n.type === 'tag');
  for (let i = 0; i < kids.length - 1; i++) {
    const h = kids[i], ol = kids[i + 1];
    if (h.name !== 'h2' || ol.name !== 'ol' || !/\bbước\b|\bsteps?\b/i.test(strip(DomUtils.textContent(h)))) continue;
    const steps = ol.children.filter(n => n.type === 'tag' && n.name === 'li').map(li => strip(DomUtils.textContent(li))).filter(Boolean);
    if (steps.length >= 2) return { name: strip(DomUtils.textContent(h)), steps };
  }
  return null;
}
// số chữ của bài (cho dữ liệu có cấu trúc)
const wordsOf = body => strip(String(body || '').replace(/<[^>]+>/g, ' ')).split(/\s+/).filter(Boolean).length;

// mục "Câu hỏi thường gặp" trong bài → FAQPage
function faqOf(body) {
  const doc = parseDocument(String(body || '')), out = [];
  let on = false, q = null, a = [];
  const flush = () => { if (q && a.length) out.push([q, a.join(' ')]); q = null; a = []; };
  for (const n of doc.children) {
    if (n.type !== 'tag') continue;
    const t = strip(DomUtils.textContent(n));
    if (n.name === 'h2') { flush(); on = /câu hỏi thường gặp|hỏi đáp|faq/i.test(t); continue; }
    if (!on) continue;
    if (n.name === 'h3' || n.name === 'h4') { flush(); q = t; } else if (q && t) a.push(t);
  }
  flush();
  return out;
}

function articlePage(p) {
  const all = pages.articles(), rel = all.filter(x => x.id !== p.id).sort((a, b) => (b.topic === p.topic) - (a.topic === p.topic)).slice(0, 3);
  const cta = lang => (lang === 'en'
    ? '<aside class="kt-cta"><b>Train with Dapper Combat</b><p>Boxing classes in Thu Duc, Ho Chi Minh City — from your first session to the ring. Free trial class for beginners.</p><div><a class="kt-pri" href="/khoa-hoc#dang-ky">Book a free trial</a><a href="/shop">Boxing gear</a></div></aside>'
    : '<aside class="kt-cta"><b>Tập Boxing cùng Dapper Combat</b><p>Lớp Boxing tại Thủ Đức, TP.HCM — từ buổi tập đầu tiên đến sàn đấu. Người mới được học thử miễn phí.</p><div><a class="kt-pri" href="/khoa-hoc#dang-ky">Đăng ký học thử</a><a href="/shop">Đồ tập Boxing</a></div></aside>');
  const relHtml = lang => (rel.length ? `<section class="kt-rel"><h2>${lang === 'en' ? 'More to read' : 'Bài viết liên quan'}</h2><div class="kt-grid kt-grid--3">${rel.map(x => card(x, lang, 'h3')).join('')}</div></section>` : '');
  const meta = lang => `<p class="kt-meta"><span>${esc(dmy(p.date))}</span><span>${minutes(p)} ${lang === 'en' ? 'min read' : 'phút đọc'}</span>${p.author ? `<span>${esc(p.author)}</span>` : ''}</p>`;
  const lead = lang => { const d = (lang === 'en' && p.desc.en) || p.desc.vi; return d ? `<p class="kt-lead">${esc(d)}</p>` : ''; };
  // ảnh đầu bài có chữ → hiện nguyên khung 16:9 trong bài (không cắt làm ảnh nền đầu trang)
  const hero = p.cover ? `<figure class="kt-hero"><img src="${esc(p.cover)}" alt="${esc(p.title.vi)}" width="1600" height="900"></figure>` : '';
  let html = pages.render({ ...p, cover: '' })
    .replace('<div class="pg-eyebrow">Dapper Combat</div>', `<div class="pg-eyebrow"><a href="/kien-thuc">Kiến thức Boxing</a>${p.topic ? ' · ' + esc(p.topic) : ''}</div>`)
    .replace('<article data-lang-body="vi">', () => '<article data-lang-body="vi">' + lead('vi') + meta('vi') + hero)
    .replace('<article data-lang-body="en" hidden>', () => '<article data-lang-body="en" hidden>' + lead('en') + meta('en') + hero)
    .replace(/(<article data-lang-body="vi">[\s\S]*?)<\/article>/, (m, a) => a + cta('vi') + relHtml('vi') + '</article>')
    .replace(/(<article data-lang-body="en" hidden>[\s\S]*?)<\/article>/, (m, a) => a + cta('en') + relHtml('en') + '</article>');
  return { html: html.replace('</head>', CSS + '</head>'), faq: faqOf(p.body.vi), minutes: minutes(p) };
}

module.exports = { listPage, articlePage, homeCards, faqOf, howtoOf, wordsOf, minutes, slugify, strip };
