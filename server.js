require('dotenv').config();
const express = require('express');
const path    = require('path');
const fs      = require('fs');
const crypto  = require('crypto');

const app = express();
const PUB = path.join(__dirname, 'public');
const api = require('./routes/api');
const cms = require('./lib/cms');
const settings = require('./lib/settings');
const ranking = require('./lib/ranking');
const seo = require('./lib/seo');

app.disable('x-powered-by');
// IP thật của khách (để chặn spam / đoán mật khẩu): chỉ tin header X-Forwarded-For do proxy trên chính máy chủ thêm vào.
// Đặt sau Cloudflare / proxy khác: TRUST_PROXY trong .env (số lớp proxy, vd 2, hoặc dải IP)
const tp = process.env.TRUST_PROXY;
app.set('trust proxy', tp === undefined || tp === '' ? 'loopback' : /^\d+$/.test(tp) ? Number(tp) : tp === 'true' ? true : tp === 'false' ? false : tp);
// ảnh tải lên từ trang quản trị (base64). Khôi phục bản sao lưu tự đọc dữ liệu (giới hạn lớn hơn) sau khi đã kiểm tra đăng nhập — routes/api.js
const jsonBody = express.json({ limit: '12mb' });
app.use((req, res, next) => (req.path === '/api/backup/restore' ? next() : jsonBody(req, res, next)));

// Header bảo mật cho mọi phản hồi.
// CSP mức cơ bản: chỉ nhận tài nguyên từ chính web và nguồn https (không http, không plugin), không cho trang khác đổi <base>,
// gửi form ra nguồn không mã hóa hay nhúng web vào khung của site lạ. Script / style viết thẳng trong trang vẫn được phép
// vì web đang dùng (JSON-LD, đoạn khởi động, Pixel) — siết thêm thì phải chuyển hết sang file riêng.
const CSP = ["default-src 'self' https: data: blob:", "script-src 'self' 'unsafe-inline' https:", "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' https: data: blob:", "font-src 'self' https: data:", "connect-src 'self' https:", "media-src 'self' https: data: blob:",
  "frame-src 'self' https:", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'"].join('; ');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  // chỉ khi đang chạy https (web thật): ép trình duyệt luôn dùng https trong 1 năm + tự nâng link http cũ lên https
  const https = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  // form chỉ được gửi về chính web hoặc nguồn https (cổng thanh toán); máy chạy thử (http) không áp dụng vì cổng giả lập chạy http
  res.setHeader('Content-Security-Policy', CSP + (https ? "; form-action 'self' https:; upgrade-insecure-requests" : ''));
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// nén gzip cho chữ (HTML, CSS, JS, JSON, SVG, XML): nhẹ hơn ~70%, mở nhanh hơn trên điện thoại (điểm tốc độ Google)
// ảnh / video đã nén sẵn → bỏ qua; bản nén của file tĩnh giữ trong bộ nhớ theo ETag
const zlib = require('zlib');
const ZIP_TYPE = /^(text\/|application\/(javascript|json|xml|ld\+json|manifest\+json)|image\/svg\+xml)/;
const zipCache = new Map();
app.use((req, res, next) => {
  if (req.method === 'HEAD' || !/\bgzip\b/.test(req.headers['accept-encoding'] || '') || /^\/assets\/(media|uploads)\//.test(req.path)) return next();
  const end = res.end.bind(res), chunks = [];
  const buf = (c, enc) => (c == null || typeof c === 'function' ? null : Buffer.isBuffer(c) ? c : Buffer.from(c, typeof enc === 'string' ? enc : 'utf8'));
  res.write = (c, enc) => { const b = buf(c, enc); if (b) chunks.push(b); return true; };
  res.end = (c, enc) => {
    const b = buf(c, enc); if (b) chunks.push(b);
    let body = Buffer.concat(chunks);
    if (res.headersSent) return end(body);
    const vary = String(res.getHeader('Vary') || '');
    if (!/accept-encoding|\*/i.test(vary)) res.setHeader('Vary', vary ? vary + ', Accept-Encoding' : 'Accept-Encoding');
    if (body.length > 1024 && ZIP_TYPE.test(String(res.getHeader('Content-Type') || '')) && !res.getHeader('Content-Encoding') && res.statusCode !== 206) {
      const tag = res.getHeader('ETag'), key = tag && req.path + '|' + tag;
      body = (key && zipCache.get(key)) || zlib.gzipSync(body, { level: 6 });
      if (key) { if (zipCache.size > 300) zipCache.clear(); zipCache.set(key, body); }
      res.setHeader('Content-Encoding', 'gzip');
    }
    if (res.statusCode !== 304) res.setHeader('Content-Length', body.length);
    return end(body);
  };
  next();
});

// ─── Chế độ riêng tư (/admin → Thương hiệu & menu) ───────────────────────────
// Bật: khách (và Google) chỉ thấy trang "Sắp ra mắt". Trình duyệt đã mở trang quản trị có vé xem trước (routes/api.js) → xem như bình thường.
// Luôn mở: trang quản trị, API (đăng nhập, cổng thanh toán báo về), CSS / JS / ảnh (trang quản trị và trang "Sắp ra mắt" cần).
const OPEN_WHEN_PRIVATE = /^\/(admin(\/|$)|api\/|assets\/(css|js|img|media|uploads|fonts)\/|img\/|favicon)/;
const escAttr = v => String(v || '').replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
function comingSoon() {
  const b = settings.all().brand, logo = b.logo ? `<img src="${escAttr(b.logo)}" alt="Dapper Combat">` : '<p class="w">DAPPER COMBAT</p>';
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">${b.verifyGoogle ? `<meta name="google-site-verification" content="${escAttr(b.verifyGoogle)}">` : ''}${b.verifyBing ? `<meta name="msvalidate.01" content="${escAttr(b.verifyBing)}">` : ''}<title>Dapper Combat — Sắp ra mắt</title>${b.favicon ? `<link rel="icon" href="${escAttr(b.favicon)}">` : ''}
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#0b0b0b;color:#f2f2f2;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
img{max-height:64px;max-width:80vw;margin-bottom:28px}.w{font-weight:800;letter-spacing:.18em;font-size:clamp(22px,5vw,34px);margin:0 0 24px}
h1{font-size:clamp(28px,6vw,48px);margin:0 0 12px;letter-spacing:.04em}h1 span{color:#d6312b}p.s{color:#9a9a9a;margin:0;line-height:1.6}</style></head>
<body><main>${logo}<h1>SẮP <span>RA MẮT</span></h1><p class="s">Website đang được hoàn thiện, hẹn gặp bạn sớm.<br>Coming soon — we're getting ready.</p></main></body></html>`;
}
app.use((req, res, next) => {
  if (!settings.isPrivate() || OPEN_WHEN_PRIVATE.test(req.path) || api.canPreview(req)) return next();
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  if (req.path === '/robots.txt') return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  res.status(503).setHeader('Retry-After', '86400');
  res.type('html').send(comingSoon());
});

// đường dẫn cũ / gõ tắt
const moved = { '/index.html': '/', '/shop.html': '/shop', '/khoa-hoc.html': '/khoa-hoc', '/courses': '/khoa-hoc', '/course': '/khoa-hoc',
  '/dich-vu-setup.html': '/dich-vu-setup', '/setup': '/dich-vu-setup', '/dich-vu': '/dich-vu-setup', '/admin.html': '/admin', '/checkout': '/shop/checkout',
  '/xep-hang.html': '/xep-hang', '/ranking': '/xep-hang', '/rankings': '/xep-hang', '/bang-xep-hang': '/xep-hang', '/fighters': '/vo-si', '/events': '/su-kien', '/lich-su-kien': '/su-kien',
  '/truyen-nghe.html': '/truyen-nghe', '/dao-tao': '/truyen-nghe', '/day-nghe': '/truyen-nghe', '/pro': '/truyen-nghe' };
app.get(Object.keys(moved), (req, res) => res.redirect(301, moved[req.path]));
app.get('/trang.html', (req, res) => sendPage(req, res, path.join(PUB, '404.html'), 404)); // khuôn trang phụ: không phục vụ trực tiếp

// Trang + CSS/JS của trang: áp nội dung tùy chỉnh từ /admin (chữ, ảnh/video, màu, liên hệ) trước khi gửi
// head = thẻ thêm vào <head> (link chuẩn cho Google, dữ liệu có cấu trúc) · edit = sửa thêm trên HTML (vd tiêu đề tab)
// Gắn mã phiên bản vào CSS / JS trong trang (/assets/js/site.js?v=…): hosting có thể trả file tĩnh không kèm Cache-Control
// → trình duyệt tự giữ bản cũ nhiều ngày sau khi cập nhật. Mã = dấu thời gian sửa file → file đổi thì đường dẫn đổi, tải bản mới.
const assetVer = new Map();
function versioned(html) {
  // mã xác minh Google Search Console / Bing (/admin → Thương hiệu & menu)
  const br = settings.all().brand, ver = (br.verifyGoogle ? `<meta name="google-site-verification" content="${escAttr(br.verifyGoogle)}">` : '') +
    (br.verifyBing ? `<meta name="msvalidate.01" content="${escAttr(br.verifyBing)}">` : '');
  if (ver) html = html.replace('</head>', () => ver + '</head>');
  // biểu tượng khi lưu trang ra màn hình điện thoại (iPhone)
  if (!/apple-touch-icon/.test(html)) html = html.replace('</head>', '<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png"></head>');
  return html.replace(/((?:src|href)=")(\/assets\/(?:js|css)\/[\w.-]+\.(?:js|css))"/g, (m, a, url) => {
    let st;
    try { st = fs.statSync(path.join(PUB, url)); } catch { return m; }
    // file được điền nội dung sửa trong /admin (cms.transformable) → đổi mã khi nội dung đổi
    const key = url + '|' + st.mtimeMs + '|' + st.size + (cms.transformable(url.slice(1)) ? '|' + cms.version() : '');
    if (!assetVer.has(key)) assetVer.set(key, crypto.createHash('sha1').update(key).digest('hex').slice(0, 10));
    return a + url + '?v=' + assetVer.get(key) + '"';
  });
}
const polish = require('./lib/seopolish'), H1_KW = new Set(['index.html', 'khoa-hoc.html']);   // Shop: tiêu đề đầu trang đang ẩn, H1 nhìn thấy là tên danh mục có từ khóa
function sendPage(req, res, file, status = 200, head = '', edit = null) {
  const rel = path.relative(PUB, file).split(path.sep).join('/');
  const raw = fs.readFileSync(file, 'utf8');
  let body = cms.transformable(rel) ? cms.transform(rel, raw) : raw;
  if (edit) body = edit(body);
  if (head) body = body.replace('</head>', () => head + '</head>');
  // trang công khai: dòng từ khóa trong H1 (Trang chủ, Khóa học) + alt cho ảnh chưa có (lib/seopolish.js)
  if (rel.endsWith('.html') && !rel.startsWith('admin')) {
    if (H1_KW.has(rel) && status === 200) body = polish.h1Kw(body);
    body = polish.autoAlt(body);
  }
  if (rel.endsWith('.html')) body = versioned(absOg(req, body));
  const etag = '"' + crypto.createHash('sha1').update(body).digest('base64').slice(0, 22) + '"';
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('ETag', etag);
  if (status === 200 && req.headers['if-none-match'] === etag) return res.status(304).end();
  res.status(status).type(path.extname(file)).send(body);
}
app.get(/^\/assets\/(css|js)\/[\w.-]+\.(css|js)$/, (req, res, next) => {
  const file = path.join(PUB, req.path);
  if (!cms.transformable(req.path.slice(1)) || !fs.existsSync(file)) return next();
  sendPage(req, res, file);
});

// ─── SEO: địa chỉ chuẩn, dữ liệu cho Google, sitemap ───────────────────────
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// địa chỉ gốc: Thiết lập → Thông báo → địa chỉ website, SITE_URL, hoặc tên miền đang truy cập
const baseUrl = req => ((settings.all().notify || {}).siteUrl || process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
const abs = (req, u) => (/^\//.test(u || '') ? baseUrl(req) + u : u || '');
const ldJson = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
// ld = 1 khối hoặc mảng khối dữ liệu có cấu trúc
function seoHead(req, pathName, ld) {
  const url = attr(baseUrl(req) + pathName);
  return `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}"><meta name="twitter:card" content="summary_large_image">` + [].concat(ld || []).map(ldJson).join('');
}
// đường dẫn trang trên Google (BreadcrumbList): [[tên, đường dẫn], …] sau "Trang chủ"
const crumbs = (req, items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [['Trang chủ', '/']].concat(items).map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: baseUrl(req) + u })) });
const ORG = req => seo.orgNode(baseUrl(req));
// mục menu đang tắt (/admin → Thiết lập → Thương hiệu & menu): trang vẫn mở được nhưng không đưa vào sitemap / llms.txt
const navOn = k => ((settings.all().brand || {}).nav || {})[k] !== false;
// Academy Ranking: dữ liệu mẫu (vsNN / skNN) không cho Google lập chỉ mục; cả mục chỉ vào Google khi menu bật + có võ sĩ thật
const DEMO_F = /^vs\d\d$/, DEMO_E = /^sk\d\d$/;
const rankReal = () => { const d = ranking.publicData(); return { fighters: d.fighters.filter(f => !DEMO_F.test(f.id)), events: d.events.filter(e => !DEMO_E.test(e.id)) }; };
const rankIndexable = () => navOn('ranking') && rankReal().fighters.length > 0;
// đường dẫn đang ẩn khỏi Google / AI (menu tắt)
const hiddenPaths = () => [].concat(navOn('services') ? [] : ['/dich-vu-setup'], navOn('career') ? [] : ['/truyen-nghe'], rankIndexable() ? [] : ['/xep-hang', '/vo-si', '/su-kien'],
  navOn('founders') ? [] : ['/cau-chuyen-founders'], require('./lib/partner').get().on ? [] : ['/hop-tac']);
// ảnh chia sẻ mặc định (Facebook, Zalo): ảnh chia sẻ của Trang chủ (/admin → Hình ảnh → Trang chủ → SEO)
const shareImg = () => cms.mediaUrl('home.seo.og');
const okImg = u => (u && !/\.svg(\?|$)/i.test(u) ? u : '');   // Facebook không đọc ảnh SVG
// og:image dạng /assets/… → đường dẫn đầy đủ (Facebook, Zalo chỉ đọc đường dẫn đầy đủ)
const absOg = (req, html) => html.replace(/(<meta [^>]*property="og:image" content=")(\/[^"]*")/g, (m, a, u) => a + attr(baseUrl(req)) + u);
// cho phép cả máy đọc của công cụ tìm kiếm AI (ChatGPT, Claude, Perplexity, Gemini…) — để website được trích dẫn trong câu trả lời
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot'];
const ROBOTS_OFF = ['Disallow: /admin', 'Disallow: /api/', 'Disallow: /phieu/', 'Disallow: /shop/checkout'];
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(['User-agent: *', 'Allow: /', ...ROBOTS_OFF, '', ...AI_BOTS.flatMap(b => ['User-agent: ' + b, 'Allow: /', ...ROBOTS_OFF, '']),
    '# Tóm tắt website cho AI: ' + baseUrl(req) + '/llms.txt', 'Sitemap: ' + baseUrl(req) + '/sitemap.xml', ''].join('\n'));
});
// bản tóm tắt cho AI (chuẩn llms.txt): doanh nghiệp, sản phẩm + giá, khóa học + học phí, giao hàng, chính sách — tự cập nhật theo /admin
app.get('/llms.txt', (req, res) => {
  res.type('text/plain; charset=utf-8').setHeader('Cache-Control', 'no-cache');
  res.send(seo.llms(baseUrl(req), api.publicProducts(), api.productSlug, require('./lib/pages').all().filter(p => p.published), hiddenPaths()));
});
app.get('/llms-full.txt', (req, res) => {
  res.type('text/plain; charset=utf-8').setHeader('Cache-Control', 'no-cache');
  res.send(seo.llmsFull(baseUrl(req), api.publicProducts(), api.productSlug, require('./lib/pages').all().filter(p => p.published), hiddenPaths()));
});
// IndexNow: file chứng minh chủ website (Bing, Yandex… đọc khi nhận thông báo trang mới)
app.get(/^\/([a-f0-9]{32})\.txt$/, (req, res, next) => (req.params[0] === seo.indexNowKey() ? res.type('text/plain').send(req.params[0]) : next()));
// nguồn dữ liệu sản phẩm cho Google Merchant Center (lib/feed.js) — dán địa chỉ này vào Merchant Center → Nguồn dữ liệu
app.get('/feed/google.xml', (req, res) => {
  res.type('application/xml').setHeader('Cache-Control', 'no-cache');
  res.send(require('./lib/feed').google(baseUrl(req), api.publicProducts(), api.productSlug));
});
app.get('/sitemap.xml', (req, res) => {
  const base = baseUrl(req), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const rk = rankIndexable() ? rankReal() : { fighters: [], events: [] }, hide = new Set(hiddenPaths());
  // [đường dẫn, ngày sửa (lastmod), ảnh] — sản phẩm kèm ảnh (Google Hình ảnh), trang phụ kèm ngày sửa
  const day = t => (t ? new Date(Number(t)).toISOString().slice(0, 10) : '');
  const pg = require('./lib/pages').all().filter(p => p.published);
  const urls = ['/', '/shop', '/khoa-hoc', '/dich-vu-setup', '/truyen-nghe', '/xep-hang', '/vo-si', '/su-kien', '/hop-tac'].concat(require('./lib/founders').get().on ? ['/cau-chuyen-founders'] : []).filter(u => !hide.has(u)).map(u => [u])
    .concat(api.publicProducts().map(p => ['/shop/' + api.productSlug(p), day(p.updatedAt), seo.imagesOf(p).slice(0, 10)]))
    .concat(catseo.list(api.publicProducts()).map(c => [c.path, day(Math.max(0, ...c.items.map(p => Number(p.updatedAt) || 0)))]))
    .concat(pg.some(p => p.kind === 'article') ? [['/kien-thuc']] : [])
    .concat(pg.map(p => [pages.pathOf(p), day(p.updatedAt), p.kind === 'article' && p.cover ? [p.cover] : []]))
    .concat(rk.fighters.map(f => ['/vo-si/' + f.slug]), rk.events.map(e => ['/su-kien/' + e.slug]));
  res.type('application/xml').setHeader('Cache-Control', 'no-cache');
  res.send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    urls.map(([u, mod, imgs]) => `  <url><loc>${esc(base + u)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}${(imgs || []).map(i => `<image:image><image:loc>${esc(abs(req, i))}</image:loc></image:image>`).join('')}</url>`).join('\n') + '\n</urlset>\n');
});

// Ảnh/video đặt tên theo mã băm nội dung → cache lâu dài; HTML/CSS/JS luôn kiểm tra lại (ETag → 304)
// ảnh tải lên nằm ngoài public/ (DC_UPLOAD_DIR) → phục vụ /assets/uploads từ thư mục đó
const paths = require('./lib/paths');
if (paths.CUSTOM_UPLOAD_DIR) {
  app.use('/assets/uploads', express.static(paths.UPLOAD_DIR, {
    index: false, redirect: false, // không có ở đây → thử public/assets/uploads (ảnh cũ) rồi mới báo 404
    setHeaders(res) { res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); },
  }));
}
app.use(express.static(PUB, {
  index: false,
  redirect: false,
  setHeaders(res, file) {
    if (/[\\/]assets[\\/](media|uploads)[\\/]/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    else res.setHeader('Cache-Control', 'no-cache');
  },
}));

// Dữ liệu cho trang: sản phẩm (Home + Shop) và nội dung đã sửa trong /admin
app.get('/assets/data/products.js', (req, res) => {
  res.type('application/javascript').setHeader('Cache-Control', 'no-cache');
  res.send('window.__DC_PRODUCTS=' + JSON.stringify(api.publicProducts()).replace(/</g, '\\u003c') + ';');
});
// Dapper Combat Academy Ranking: đã tính điểm, thứ hạng, thành tích (lib/ranking.js)
app.get('/assets/data/ranking.js', (req, res) => {
  res.type('application/javascript').setHeader('Cache-Control', 'no-cache');
  res.send('window.__DC_RANKING=' + JSON.stringify(ranking.publicData()).replace(/</g, '\\u003c') + ';');
});
app.get('/assets/data/cms.js', (req, res) => {
  res.type('application/javascript').setHeader('Cache-Control', 'no-cache');
  res.send(cms.clientScript());
});

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ─── Trang ──────────────────────────────────────────────────────────────────
// canon = đường dẫn chuẩn của trang (thẻ canonical cho Google); ld = dữ liệu có cấu trúc
const page = (file, canon, ld) => (req, res) => sendPage(req, res, path.join(PUB, file), 200, canon ? seoHead(req, canon, ld && ld(req)) : '');
// Trang chủ: doanh nghiệp + website + phòng tập / cửa hàng; danh sách sản phẩm có sẵn trong HTML (<noscript>) cho máy đọc không chạy JavaScript
const productNoscript = req => { const list = api.publicProducts(); return list.length ? '<noscript><section aria-label="Sản phẩm"><h2>Sản phẩm Dapper Combat</h2><ul>' +
  list.map(p => `<li><a href="/shop/${attr(api.productSlug(p))}">${attr(p.name)}</a> — ${Number(p.price || 0).toLocaleString('vi-VN')}₫</li>`).join('') + '</ul></section></noscript>' : ''; };
// mục "Kiến thức Boxing" trên Trang chủ: 3 bài mới nhất (chưa có bài → ẩn cả mục)
const homeBlog = html => { const cards = require('./lib/blog').homeCards(3);
  return cards ? html.replace(/(<div class="course-grid" data-dc-blog>)(<\/div>)/, (m, a, b) => a + cards + b)
    : html.replace(/(?:<!-- Kiến thức Boxing -->\s*)?<section[^>]*data-cms-sec="home\.blog"[\s\S]*?<\/section>/, ''); };
// đầu trang chủ: đã tải "Ảnh banner (thay video)" → dùng ảnh (hiện đủ, không cắt), bỏ video; chưa tải → giữ video, bỏ ảnh
// có thêm "Ảnh banner điện thoại" → điện thoại (≤ 600px) dùng ảnh đó (thường là ảnh dọc), máy tính / tablet dùng ảnh banner ngang
function heroMedia(html) {
  const md = cms.data().media || {}, img = md['home.hero.p1'], mob = md['home.hero.p2'];
  html = html.replace(/\s*<img class="hero-img-m"[^>]*>/, '');
  if (!img) return html.replace(/\s*<!-- ảnh banner thay video:[^>]*-->\s*<img class="hero-img"[^>]*>/, '');
  html = html.replace(/<video class="hero-video"[\s\S]*?<\/video>\s*/, '').replace('class="hero"', 'class="hero hero--img"');
  if (mob) html = html.replace(/<img class="hero-img"[^>]*>/, m => `<picture class="hero-pic"><source media="(max-width: 600px)" srcset="${attr(mob)}">${m}</picture>`);
  return html;
}
app.get('/', (req, res) => sendPage(req, res, path.join(PUB, 'index.html'), 200, seoHead(req, '/', seo.homeGraph(baseUrl(req), okImg(shareImg()))),
  html => heroMedia(homeBlog(html)).replace(/<footer/, m => productNoscript(req) + m)));
// shop.html chứa cả 3 màn (danh sách / chi tiết sản phẩm / thanh toán), mỗi màn 1 tiêu đề chính → mỗi đường dẫn chỉ giữ 1 thẻ H1, 2 thẻ còn lại thành H2 (giữ nguyên class nên không đổi giao diện)
const SHOP_H1 = { list: 'shop-h', pdp: 'pdp-name', checkout: 'checkout-h' };
const shopH1 = (html, keep) => html.replace(/<h1(\s[^>]*class="(shop-h|pdp-name|checkout-h)"[^>]*)>([\s\S]*?)<\/h1>/g, (m, at, cls, inner) => (cls === SHOP_H1[keep] ? m : `<h2${at}>${inner}</h2>`));
// mô tả Google không trùng giữa các sản phẩm: chưa có tên sản phẩm thì thêm tên ở đầu; ≤ 160 ký tự, cắt ở ranh giới chữ
const cutDesc = (t, n = 158) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n - 1); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 30)).replace(/[,;:\s–—-]+$/, '') + '…'; };
// trang danh mục (lib/catseo.js): /shop/danh-muc/<đường dẫn> — tiêu đề, mô tả, H1 có từ khóa, giới thiệu + hỏi đáp, danh sách sản phẩm của danh mục
const catseo = require('./lib/catseo');
app.get('/shop/danh-muc/:slug', (req, res) => {
  const c = catseo.bySlug(req.params.slug, api.publicProducts());
  if (!c) return res.redirect(302, '/shop');   // đường dẫn cũ / danh mục đã ẩn → về Shop
  const title = attr(c.title), desc = attr(c.desc), base = baseUrl(req);
  const ld = [crumbs(req, [['Cửa hàng', '/shop'], [c.kw, c.path]]), { '@context': 'https://schema.org', '@type': 'ItemList', name: c.kw,
    itemListElement: c.items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: base + '/shop/' + api.productSlug(p) })) }].concat(catseo.faqLd(c) || []);
  const noscript = '<noscript><section aria-label="' + attr(c.kw) + '"><ul>' + c.items.map(p => `<li><a href="/shop/${attr(api.productSlug(p))}">${attr(p.name)}</a> — ${Number(p.price || 0).toLocaleString('vi-VN')}₫</li>`).join('') + '</ul></section></noscript>';
  let html = shopH1(cms.transform('shop.html', fs.readFileSync(path.join(PUB, 'shop.html'), 'utf8')), 'list');
  html = html
    // H1 của trang = tên danh mục có từ khóa (JavaScript vẽ lại đúng chữ này ở đầu lưới); khẩu hiệu đầu trang thành H2, giao diện giữ nguyên
    .replace(/<h1(\s[^>]*class="shop-h"[^>]*)>([\s\S]*?)<\/h1>/, (m, at, inner) => `<h2${at}>${inner}</h2>`)
    .replace(/(<section class="v3-coll" id="v3Coll"[^>]*>)(<\/section>)/, (m, a, z) => a + `<div class="v3-coll-top"><div class="v3-coll-tl"><h1 class="v3-coll-h">${attr(c.kw)}</h1></div></div>` + z)
    .replace(/(<title[^>]*>)[^<]*(<\/title>)/, (m, a, z) => a + title + z)
    .replace(/(property="og:title" content=")[^"]*"/, (m, a) => a + title + '"')
    .replace(/(<meta[^>]*name="description" content=")[^"]*"/, (m, a) => a + desc + '"')
    .replace(/(property="og:description" content=")[^"]*"/, (m, a) => a + desc + '"')
    .replace('</head>', () => seoHead(req, c.path, ld) + `<script>window.__DC_CAT=${JSON.stringify(c.id)}</script></head>`)
    .replace(/<footer/, m => catseo.block(c) + noscript + m);
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(absOg(req, polish.autoAlt(html))));
});
// trang sản phẩm: tiêu đề, mô tả, ảnh chia sẻ theo đúng sản phẩm (Google, Facebook, Zalo đọc được)
app.get('/shop/:slug', (req, res, next) => {
  const list = api.publicProducts(), want = req.params.slug;
  const p = list.find(x => api.productSlug(x) === want || x.id === want);
  if (!p) {
    if (want === 'checkout') return next();
    // đường dẫn cũ (đổi tên / đổi đường dẫn sản phẩm) → chuyển hẳn sang đường dẫn mới
    const old = list.find(x => (x.oldSlugs || []).includes(want) || api.slugify(x.name) === want);
    if (old) return res.redirect(301, '/shop/' + api.productSlug(old));
    // link sản phẩm sai / đã ngừng bán: báo 404 (Google bỏ link), trang Shop hiện thông báo
    const html = shopH1(cms.transform('shop.html', fs.readFileSync(path.join(PUB, 'shop.html'), 'utf8')), 'list')
      .replace('</head>', '<meta name="robots" content="noindex"><script>window.__DC_NOTFOUND=1</script></head>');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(404).type('html').send(versioned(html));
  }
  const file = path.join(PUB, 'shop.html'), canon = '/shop/' + api.productSlug(p);
  let html = shopH1(cms.transform('shop.html', fs.readFileSync(file, 'utf8')), 'pdp');
  // mô tả Google: "Mô tả SEO" của sản phẩm, không có thì mô tả sản phẩm (ngắn quá thì thêm giá — Google hiện ~150 ký tự)
  const pd = ((p.desc && p.desc.vi) || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const autoDesc = (pd.length < 110 ? (pd ? pd.replace(/[.!…]?$/, '.') + ' ' : '') + `Giá ${Number(p.price || 0).toLocaleString('vi-VN')}₫, mua online tại Dapper Combat.` : pd);
  const rawDesc = p.seoDesc || cutDesc(autoDesc.toLowerCase().includes(String(p.name).toLowerCase()) ? autoDesc : p.name + ': ' + autoDesc);
  // tiêu đề: "Tên sản phẩm — loại sản phẩm (tên danh mục có từ khóa) | Dapper Combat"; dài quá 70 ký tự thì bỏ bớt phần sau. Có "Tiêu đề SEO" riêng thì dùng nguyên
  const pcat = (settings.all().shop.categories || []).find(c => c.id === p.cat), pkw = pcat ? catseo.h1Of(pcat) : '';
  const hasKw = pkw && p.name.toLowerCase().includes(pkw.toLowerCase());
  const autoTitle = [p.name + (pkw && !hasKw ? ' — ' + pkw : '') + ' | Dapper Combat', p.name + (pkw && !hasKw ? ' — ' + pkw : ''), p.name + ' — Dapper Combat'].find(x => x.length <= 70) || p.name;
  const title = attr(p.seoTitle || autoTitle), desc = attr(rawDesc);
  // dữ liệu sản phẩm cho Google / AI: giá, còn hàng, ảnh, thông số, giao hàng, đổi trả (lib/seo.js) + hỏi đáp của trang sản phẩm
  const ld = seo.productLd(p, baseUrl(req) + canon, baseUrl(req), rawDesc), faq = seo.faqLd(html, 'shop');
  // hàm thay thế (không dùng chuỗi): tên / mô tả có $' $& không làm hỏng trang
  const img = attr(abs(req, p.img)), head = seoHead(req, canon, [ld, crumbs(req, [['Cửa hàng', '/shop'], [p.name, canon]])].concat(faq || [])) +
    `<meta property="product:price:amount" content="${Number(p.price) || 0}"><meta property="product:price:currency" content="VND">`;
  html = seo.productHtml(html, p);
  html = html.replace(/(<title[^>]*>)[^<]*(<\/title>)/, (m, a, b) => a + title + b)
    .replace(/(property="og:title" content=")[^"]*"/, (m, a) => a + title + '"')
    .replace(/(<meta[^>]*name="description" content=")[^"]*"/, (m, a) => a + desc + '"')
    .replace(/(property="og:description" content=")[^"]*"/, (m, a) => a + desc + '"')
    .replace(/(property="og:image" content=")[^"]*"/, (m, a) => a + img + '"')
    .replace('</head>', () => head + '</head>');
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(polish.autoAlt(html)));
});
// trang thanh toán: không cho Google lập chỉ mục (trùng nội dung /shop)
app.get('/shop/checkout', (req, res) => {
  const html = absOg(req, shopH1(cms.transform('shop.html', fs.readFileSync(path.join(PUB, 'shop.html'), 'utf8')), 'checkout').replace('</head>', '<meta name="robots" content="noindex"></head>'));
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(html));
});
// link lọc cũ /shop?cat=<mã> → trang danh mục (một địa chỉ duy nhất cho mỗi danh mục)
app.get('/shop', (req, res, next) => { const c = req.query.cat ? catseo.byId(String(req.query.cat), api.publicProducts()) : null; return c ? res.redirect(301, c.path) : next(); });
app.get('/shop', (req, res) => sendPage(req, res, path.join(PUB, 'shop.html'), 200, seoHead(req, '/shop', [crumbs(req, [['Cửa hàng', '/shop']]), { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Cửa hàng Dapper Combat',
  itemListElement: api.publicProducts().map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: baseUrl(req) + '/shop/' + api.productSlug(p) })) }]),
  html => shopH1(html, 'list').replace(/<footer/, m => productNoscript(req) + m)));
app.get('/shop/*', page('shop.html'));
// Khóa học: danh sách khóa + học phí (Thiết lập) và mục Hỏi đáp trên trang (chữ sửa ở /admin) → Google / AI trả lời được "học Boxing ở đâu, bao nhiêu tiền"
app.get('/khoa-hoc', (req, res) => sendPage(req, res, path.join(PUB, 'khoa-hoc.html'), 200, '',
  html => html.replace('</head>', () => seoHead(req, '/khoa-hoc', [crumbs(req, [['Khóa học', '/khoa-hoc']]), seo.coursesLd(baseUrl(req))].concat(seo.faqLd(html, 'course') || [])) + '</head>')));
// Dịch vụ Setup vẽ phần lớn bằng JavaScript → bản chữ trong HTML (<noscript>) + hỏi đáp có cấu trúc; chữ lấy ở /admin → Nội dung website → Dịch vụ Setup
function servicesSeo(req) {
  const T = k => cms.textVi('services.' + k), e = x => attr(x), ct = cms.contactConfig();
  const pairs = (ks) => ks.map(([a, b]) => [T(a), T(b)]).filter(([a]) => a);
  const hi = pairs([['hero.j6', 'hero.j7'], ['hero.j8', 'hero.j9'], ['hero.j10', 'hero.j11'], ['hero.j12', 'hero.j13']]);
  const svc = ['services.j1', 'services.j8', 'services.j15'].map(T).filter(Boolean), fit = ['fit.j1', 'fit.j3', 'fit.j5', 'fit.j7', 'fit.j9'].map(T).filter(Boolean);
  const cat = ['catalog.j1', 'catalog.j3', 'catalog.j5', 'catalog.j7', 'catalog.j9', 'catalog.j11', 'catalog.j13', 'catalog.j15'].map(T).filter(Boolean);
  const why = ['why.j1', 'why.j3', 'why.j5', 'why.j7'].map(T).filter(Boolean);
  // hỏi đáp: chỉ khi danh sách chưa bị sửa thứ tự / thêm bớt ở /admin (khi đó khóa gốc j1…j12 không còn khớp)
  const faq = (cms.data().lists || {})['services.faq.items'] ? [] : pairs([['faq.j1', 'faq.j2'], ['faq.j3', 'faq.j4'], ['faq.j5', 'faq.j6'], ['faq.j7', 'faq.j8'], ['faq.j9', 'faq.j10'], ['faq.j11', 'faq.j12']]).filter(([, a]) => a);
  const ul = a => (a.length ? '<ul>' + a.map(x => `<li>${e(x)}</li>`).join('') + '</ul>' : '');
  const html = `<noscript><main class="svc-seo"><h1>${e(T('hero.j2') || 'Dịch vụ setup phòng tập Boxing')}</h1><p>${e(T('hero.j3'))}</p>` +
    (hi.length ? '<ul>' + hi.map(([a, b]) => `<li><strong>${e(a)}</strong>: ${e(b)}</li>`).join('') + '</ul>' : '') +
    (svc.length ? `<h2>${e(T('services.j23') || 'Dịch vụ')}</h2>${ul(svc)}` : '') + (fit.length ? `<h2>${e(T('fit.j12') || 'Phù hợp với')}</h2>${ul(fit)}` : '') +
    (cat.length ? `<h2>${e(T('catalog.j18') || 'Danh mục thiết bị')}</h2>${ul(cat)}` : '') + (why.length ? `<h2>${e(T('why.j10') || 'Vì sao chọn Dapper Combat')}</h2>${ul(why)}` : '') +
    (faq.length ? `<h2>${e(T('faq.j14') || 'Câu hỏi thường gặp')}</h2><dl>${faq.map(([q, a]) => `<dt>${e(q)}</dt><dd>${e(a)}</dd>`).join('')}</dl>` : '') +
    `<p>Liên hệ tư vấn: ${ct.phone ? 'hotline ' + e(ct.phone) + ' · ' : ''}${e([ct.addr1, ct.addr2].filter(Boolean).join(', '))}</p></main></noscript>`;
  return { html, faq };
}
app.get('/dich-vu-setup', (req, res) => {
  const sv = servicesSeo(req), ld = [crumbs(req, [['Dịch vụ Setup', '/dich-vu-setup']]),
    { '@context': 'https://schema.org', '@type': 'Service', name: 'Dịch vụ setup phòng tập Boxing', serviceType: 'Setup phòng tập Boxing', provider: ORG(req), url: baseUrl(req) + '/dich-vu-setup',
      ...(cms.textVi('services.seo.desc') ? { description: cms.textVi('services.seo.desc') } : {}), areaServed: 'VN' }]
    .concat(sv.faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sv.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []);
  sendPage(req, res, path.join(PUB, 'dich-vu-setup.html'), 200, seoHead(req, '/dich-vu-setup', ld), html => html.replace(/(<body[^>]*>)/, m => m + sv.html));
});
// Truyền Nghề: đào tạo coach / võ sĩ từ con số 0 (khóa 1 năm, học phí + ngày khai giảng ở /admin → Thiết lập → Học phí & lịch tập)
// tiêu đề tab + mô tả Google: /admin → Nội dung website → Truyền Nghề → SEO
const seoText = (html, title, desc) => html.replace(/<title>[^<]*<\/title>/, m => (title ? `<title>${attr(title)}</title>` : m))
  .replace(/(<meta property="og:title" content=")[^"]*/, (m, a) => (title ? a + attr(title) : m))
  .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, (m, a) => (desc ? a + attr(desc) : m));
// 2 khóa cho Google (Course): tên, nội dung, đầu ra (chữ sửa ở /admin), học phí + ngày khai giảng (Thiết lập)
function careerLd(req) {
  const c = settings.all().course;
  const course = (k, price) => ({ '@context': 'https://schema.org', '@type': 'Course', name: 'Truyền Nghề — Khóa ' + cms.textVi('career.data.path.' + k + '.name'),
    description: cms.textVi('career.data.path.' + k + '.content') + '. ' + cms.textVi('career.data.path.' + k + '.out') + '.', provider: ORG(req), url: baseUrl(req) + '/truyen-nghe',
    offers: { '@type': 'Offer', category: 'Paid', price, priceCurrency: 'VND' }, hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Onsite', ...(c.careerStart ? { startDate: c.careerStart } : {}) } });
  return [crumbs(req, [['Truyền Nghề', '/truyen-nghe']]), course('coach', c.careerPriceCoach), course('fighter', c.careerPriceFighter)];
}
// Truyền Nghề vẽ bằng JavaScript → bản chữ trong HTML (<noscript>) cho máy đọc không chạy JS (ChatGPT, Claude, Perplexity…) + hỏi đáp có cấu trúc (FAQPage)
// cùng nội dung với trang (chữ ở /admin → Nội dung website → Truyền Nghề, học phí / khai giảng / độ tuổi ở Thiết lập)
function careerSeo(req) {
  const c = settings.all().course, ct = cms.contactConfig(), T = k => cms.textVi('career.' + k);
  const vnd = n => Number(n || 0).toLocaleString('vi-VN') + '₫', dmy = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : '');
  const dep = Number(c.careerDeposit) || 0, year = String(c.careerStart || '').slice(0, 4);
  const fill = t => String(t || '').replace(/\{(\w+)\}/g, (m, k) => ({ f: vnd(c.careerPriceFighter), c: vnd(c.careerPriceCoach), d: dmy(c.careerStart), y: year, how: dep ? 'Có thể đặt cọc ' + vnd(dep) + ' để giữ chỗ.' : '',
    ca: c.careerAgeCoachMin, cb: c.careerAgeCoachMax, fa: c.careerAgeFighterMin, fb: c.careerAgeFighterMax, k: c.careerCohort || '' }[k] ?? m)).replace(/\s+/g, ' ').trim();
  const qa = [1, 10, 9, 2, 3, 4, 6, 5, 7, 11, 8].map(i => [T('q' + i), fill(i === 6 ? T(dep ? 'a6.dep' : 'a6.free').replace('{d}', vnd(dep)) : T('a' + i))]).filter(([q, a]) => q && a && !/\{\w+\}/.test(a));
  const e = s2 => attr(s2);
  const path = k => `<li><strong>Khóa ${e(T('data.path.' + k + '.name'))}</strong> (${e(T('data.path.' + k + '.corner'))}): ${e(T('data.path.' + k + '.content'))}. Đầu ra: ${e(T('data.path.' + k + '.out'))}. ` +
    `Học phí trọn khóa ${vnd(k === 'coach' ? c.careerPriceCoach : c.careerPriceFighter)} (đã gồm VAT). Độ tuổi tuyển: ${k === 'coach' ? c.careerAgeCoachMin + '–' + c.careerAgeCoachMax : c.careerAgeFighterMin + '–' + c.careerAgeFighterMax} tuổi.</li>`;
  const sec = (h, p2) => (T(h) ? `<h2>${e(fill(T(h)))}</h2>` + (T(p2) ? `<p>${e(fill(T(p2)))}</p>` : '') : '');
  const addr = [ct.addr1, ct.addr2].filter(Boolean).join(', ');
  const html = `<noscript><main class="tn-seo"><h1>${e(T('h1') || 'Truyền Nghề')} — ${e(fill(T('claim')))}</h1><p>${e(T('seo.desc'))}</p>` +
    `<h2>Hai khóa học nghề Boxing trong 12 tháng</h2><ul>${path('coach')}${path('fighter')}</ul>` +
    (c.careerStart ? `<p>Khai giảng khóa ${e(c.careerCohort || '')}: ${dmy(c.careerStart)}.${dep ? ' Đặt cọc ' + vnd(dep) + ' để giữ chỗ.' : ''}</p>` : '') +
    sec('promise.h', 'promise.sub') + sec('road.h', 'road.sub') + sec('week.h', 'week.sub') + sec('trial.h', 'trial.p') +
    (qa.length ? `<h2>${e(T('faq.h') || 'Câu hỏi thường gặp')}</h2><dl>${qa.map(([q, a]) => `<dt>${e(q)}</dt><dd>${e(a)}</dd>`).join('')}</dl>` : '') +
    `<p>Liên hệ: ${ct.phone ? 'hotline ' + e(ct.phone) + ', ' : ''}${addr ? e(addr) : ''}. Website: ${e(baseUrl(req))}/truyen-nghe</p></main></noscript>`;
  const ld = qa.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
  return { html, ld };
}
app.get('/truyen-nghe', (req, res) => { const cs = careerSeo(req); sendPage(req, res, path.join(PUB, 'truyen-nghe.html'), 200, seoHead(req, '/truyen-nghe', careerLd(req).concat(cs.ld || [])),
  html => seoText(html, cms.textVi('career.title'), cms.textVi('career.seo.desc')).replace(/(<body[^>]*>)/, m => m + cs.html)
    .replace(/(<meta property="og:image" content=")[^"]*/, (m, a) => a + attr(cms.mediaUrl('career.hero.coach')))); });
// logo tải ở /admin → Thương hiệu & menu: thay biểu tượng DC + chữ "Dapper Combat" ở màn đăng nhập, thanh trên, menu trái
const ADMIN_BRAND = /<svg class="brand__mark" aria-hidden="true"><use href="#dcMark"\/><\/svg>\s*<span class="brand__word">Dapper Combat<\/span>/g;
app.get('/admin', (req, res) => {
  const logo = settings.all().brand.logo;
  sendPage(req, res, path.join(PUB, 'admin/index.html'), 200, '',
    logo ? html => html.replace(ADMIN_BRAND, () => `<img class="brand__logo" src="${escAttr(logo)}" alt="Dapper Combat">`) : null);
});
// Dapper Combat Academy Ranking (kiểu BoxRec): /xep-hang · /vo-si · /vo-si/<võ sĩ> · /su-kien · /su-kien/<sự kiện> · /so-sanh — chung khuôn public/xep-hang.html
// ld = dữ liệu có cấu trúc cho Google (võ sĩ: Person, sự kiện: SportsEvent)
// img = ảnh chia sẻ (ảnh võ sĩ / poster sự kiện), không có thì ảnh chia sẻ mặc định
function rankPage(req, res, canon, title, desc, status = 200, ld = null, img = '', index = true) {
  let html = cms.transform('xep-hang.html', fs.readFileSync(path.join(PUB, 'xep-hang.html'), 'utf8'));
  html = html.replace('<meta property="og:type"', () => `<meta property="og:image" content="${attr(abs(req, okImg(img) || shareImg()))}"><meta property="og:type"`);
  if (title) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${attr(title)} — Dapper Combat Academy Ranking</title>`).replace('<meta property="og:type"', () => `<meta property="og:title" content="${attr(title)}"><meta property="og:type"`);
  if (desc) html = html.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${attr(desc)}"><meta property="og:description" content="${attr(desc)}">`);
  const sh = status === 200 ? seoHead(req, canon, ld) + (index ? '' : '<meta name="robots" content="noindex, follow">') : '<meta name="robots" content="noindex">';
  html = html.replace('</head>', () => sh + '</head>');
  res.setHeader('Cache-Control', 'no-cache');
  res.status(status).type('html').send(versioned(html));   // gắn mã phiên bản CSS/JS → cập nhật xong khách thấy ngay, không dùng bản cũ trong bộ nhớ trình duyệt
}
const ACADEMY = { '@type': 'SportsOrganization', name: 'Dapper Combat Academy', sport: 'Boxing' };
// tiêu đề tab + mô tả Google sửa ở /admin → Nội dung website → Academy Ranking (mặc định trong lib/rank-seo.js)
const RANK_HOME = ['Academy Ranking', '/xep-hang'];
for (const p of require('./lib/rank-seo').PAGES) app.get(p.path, (req, res) => {
  const title = cms.textVi('ranking.' + p.id + '.title', p.title);
  rankPage(req, res, p.path, title, cms.textVi('ranking.seo.' + p.id + '.desc', p.desc), 200, crumbs(req, p.id === 'rank' ? [RANK_HOME] : [RANK_HOME, [title, p.path]]), '', rankIndexable());
});
// phiếu thông tin võ sĩ in ra giấy (A4, 2 trang): mục A1–A6 / B1–B3 khớp form /admin → Academy Ranking → Võ sĩ
app.get('/phieu-vo-si', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.sendFile(path.join(PUB, 'phieu-vo-si.html'));
});
// /vo-si/_ · /su-kien/_ = võ sĩ / sự kiện đầu tiên đang có ("Xem trên trang" trong /admin → Nội dung website)
const firstOf = (req, res, base, x) => res.redirect(302, x ? base + x.slug + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '') : base.slice(0, -1));
app.get('/vo-si/_', (req, res) => firstOf(req, res, '/vo-si/', ranking.publicData().fighters[0]));
app.get('/su-kien/_', (req, res) => { const ev = ranking.publicData().events; firstOf(req, res, '/su-kien/', ev.find(e => (e.bouts || []).length) || ev[0]); });
app.get('/vo-si/:slug', (req, res) => {
  const f = ranking.publicData().fighters.find(x => x.slug === String(req.params.slug).toLowerCase());
  if (!f) return rankPage(req, res, '', 'Không tìm thấy võ sĩ', '', 404);
  const r = f.record;
  rankPage(req, res, '/vo-si/' + f.slug, f.name + (f.nickname ? ` “${f.nickname}”` : ''),
    `${f.name}: thành tích ${r.w}-${r.l}-${r.d} (${r.ko} KO), ${f.points} điểm xếp hạng` + (f.rank && f.rank.div ? `, hạng ${f.rank.div}/${f.rank.divOf} ${(ranking.divisions().find(d => d.id === f.division) || {}).vi || ''}` : '') + ' — Dapper Combat Academy Ranking.',
    200, [crumbs(req, [RANK_HOME, ['Thông tin võ sĩ', '/vo-si'], [f.name, '/vo-si/' + f.slug]]), { '@context': 'https://schema.org', '@type': 'Person', name: f.name, ...(f.nickname ? { alternateName: f.nickname } : {}), gender: f.gender === 'f' ? 'Female' : 'Male',
      ...(f.height ? { height: f.height + ' cm' } : {}), ...(f.weight ? { weight: f.weight + ' kg' } : {}), ...(f.photo && !/.svg$/.test(f.photo) ? { image: abs(req, f.photo) } : {}), url: baseUrl(req) + '/vo-si/' + f.slug, memberOf: ACADEMY }], f.photo,
    rankIndexable() && !DEMO_F.test(f.id));
});
app.get('/su-kien/:slug', (req, res) => {
  const e = ranking.publicData().events.find(x => x.slug === String(req.params.slug).toLowerCase());
  if (!e) return rankPage(req, res, '', 'Không tìm thấy sự kiện', '', 404);
  rankPage(req, res, '/su-kien/' + e.slug, e.name.vi, (e.desc.vi || e.name.vi) + ' — ' + e.date.split('-').reverse().join('/') + ', ' + [e.venue, e.city].filter(Boolean).join(', '), 200, [crumbs(req, [RANK_HOME, ['Lịch sự kiện', '/su-kien'], [e.name.vi, '/su-kien/' + e.slug]]), {
    '@context': 'https://schema.org', '@type': 'SportsEvent', name: e.name.vi, startDate: e.date + (e.time ? 'T' + e.time + ':00+07:00' : ''), sport: 'Boxing', url: baseUrl(req) + '/su-kien/' + e.slug,
    eventStatus: 'https://schema.org/EventScheduled', organizer: ACADEMY, ...(e.desc.vi ? { description: e.desc.vi } : {}),
    ...(e.venue || e.city ? { location: { '@type': 'Place', name: e.venue || e.city, address: e.city || '' } } : {}) }], e.poster, rankIndexable() && !DEMO_E.test(e.id));
});
// phiếu xác nhận cho khách: /phieu/<mã đơn>?k=<khóa> (dữ liệu lấy qua /api/slip, cần đúng khóa)
app.get('/phieu/:code', page('phieu.html'));
// trang phụ tạo trong /admin → Trang phụ
const pages = require('./lib/pages');
// ảnh chia sẻ (Facebook, Zalo) của trang
const ogImage = (html, req, img) => (/property="og:image"/.test(html) ? html.replace(/(<meta property="og:image" content=")[^"]*/, (m, a) => a + attr(abs(req, img)))
  : html.replace('</head>', () => `<meta property="og:image" content="${attr(abs(req, img))}"></head>`));

// trang chính sách đã gộp (hồ sơ Bộ Công Thương): đường dẫn cũ → trang mới, khi trang cũ không còn hiện
const PAGE_MOVED = { 'chinh-sach-giao-hang-thanh-toan': 'chinh-sach-doi-tra' };
app.get('/trang/:slug', (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  const p = pages.bySlug(slug);
  if (!p && PAGE_MOVED[slug]) return res.redirect(301, '/trang/' + PAGE_MOVED[slug]);
  if (!p) return sendPage(req, res, path.join(PUB, '404.html'), 404);
  if (p.kind === 'article') return res.redirect(301, '/kien-thuc/' + p.slug);   // bài Kiến thức: đường dẫn chính ở /kien-thuc
  const base = baseUrl(req), url = base + '/trang/' + p.slug;
  // trang chính sách: WebPage (tên, mô tả, ngày sửa, đơn vị phát hành) — Google / AI biết trang của ai, cập nhật khi nào
  const web = { '@context': 'https://schema.org', '@type': 'WebPage', name: p.title.vi, ...(p.desc.vi ? { description: p.desc.vi } : {}), url, inLanguage: 'vi',
    ...(p.updatedAt ? { dateModified: new Date(p.updatedAt).toISOString() } : {}), isPartOf: { '@type': 'WebSite', '@id': base + '/#website', name: 'Dapper Combat', url: base + '/' }, publisher: ORG(req) };
  let body = cms.transform(`trang/${p.slug}.html`, pages.render(p)).replace('</head>', () => seoHead(req, '/trang/' + p.slug, [web, crumbs(req, [[p.title.vi, '/trang/' + p.slug]])]) + '</head>');
  const img = okImg(p.cover) || okImg(shareImg());
  if (img && !/property="og:image"/.test(body)) body = ogImage(body, req, img);
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(absOg(req, body)));
});

// ─── Kiến thức Boxing (/kien-thuc): bài viết = trang phụ loại "Bài Kiến thức" (/admin → Trang phụ) — lib/blog.js ───
const blog = require('./lib/blog');
const sendBlog = (req, res, html, status = 200) => { res.setHeader('Cache-Control', 'no-cache'); res.status(status).type('html').send(versioned(absOg(req, html))); };
app.get('/kien-thuc', (req, res) => {
  const { html, list, page } = blog.listPage(String(req.query['chu-de'] || ''));
  const base = baseUrl(req);
  const ld = [crumbs(req, [['Kiến thức Boxing', '/kien-thuc']]), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Kiến thức Boxing', url: base + '/kien-thuc', description: page.desc.vi,
    isPartOf: { '@id': base + '/#website' }, mainEntity: { '@type': 'ItemList', itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: base + '/kien-thuc/' + p.slug, name: p.title.vi })) } }];
  let out = cms.transform('trang/kien-thuc.html', html).replace('</head>', () => seoHead(req, '/kien-thuc', ld) + '</head>');
  if (list[0] && list[0].cover) out = ogImage(out, req, list[0].cover);
  sendBlog(req, res, out);
});
app.get('/kien-thuc/:slug', (req, res) => {
  const p = pages.bySlug(String(req.params.slug).toLowerCase());
  if (!p || p.kind !== 'article') return sendPage(req, res, path.join(PUB, '404.html'), 404);
  const base = baseUrl(req), url = base + '/kien-thuc/' + p.slug, { html, faq, minutes } = blog.articlePage(p);
  const ld = [{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title.vi, description: p.desc.vi || '', url, mainEntityOfPage: url, inLanguage: 'vi',
    ...(p.cover ? { image: [abs(req, p.cover)] } : {}), datePublished: p.date, dateModified: new Date(p.updatedAt || Date.now()).toISOString(), timeRequired: 'PT' + minutes + 'M',
    ...(p.topic ? { articleSection: p.topic, keywords: p.topic } : {}), wordCount: blog.wordsOf(p.body.vi),
    isPartOf: { '@type': 'Blog', name: 'Kiến thức Boxing', url: base + '/kien-thuc', publisher: ORG(req) },
    author: p.author ? { '@type': 'Person', name: p.author, worksFor: ORG(req) } : ORG(req), publisher: ORG(req) },
  crumbs(req, [['Kiến thức Boxing', '/kien-thuc'], [p.title.vi, '/kien-thuc/' + p.slug]])];
  if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const how = blog.howtoOf(p.body.vi);
  if (how) ld.push({ '@context': 'https://schema.org', '@type': 'HowTo', name: p.title.vi, description: p.desc.vi || '', inLanguage: 'vi', ...(p.cover ? { image: abs(req, p.cover) } : {}),
    step: how.steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, name: text.split(/[.:]/)[0].slice(0, 110), text })) });
  let out = cms.transform(`trang/${p.slug}.html`, html).replace('</head>', () => seoHead(req, '/kien-thuc/' + p.slug, ld) +
    `<meta property="article:published_time" content="${attr(p.date)}">${p.topic ? `<meta property="article:section" content="${attr(p.topic)}">` : ''}</head>`);
  if (p.cover) out = ogImage(out, req, p.cover);
  sendBlog(req, res, out);
});

// Câu chuyện Founders (/admin → Câu chuyện Founders) — dùng khung trang phụ, rộng hơn + ảnh
const founders = require('./lib/founders');
app.get('/cau-chuyen-founders', (req, res) => {
  const p = founders.page();
  if (!p.on) return sendPage(req, res, path.join(PUB, '404.html'), 404);
  const og = p.image ? `<meta property="og:image" content="${baseUrl(req)}${p.image}">` : '';
  const body = cms.transform('trang/cau-chuyen-founders.html', pages.render(p))
    .replace(/<main>\s*<div class="pg-eyebrow">[\s\S]*?<\/h1>/, () => p.hero + '<main class="fd-main" id="fd-story">')
    .replace('</body>', '<script src="/assets/js/founders.js" defer></script></body>')
    .replace('</head>', () => '<link rel="stylesheet" href="/assets/css/founders.css">' + og + seoHead(req, '/cau-chuyen-founders', [crumbs(req, [[p.title.vi, '/cau-chuyen-founders']]),
      { '@context': 'https://schema.org', '@type': 'AboutPage', name: p.title.vi, ...(p.desc && p.desc.vi ? { description: p.desc.vi } : {}), url: baseUrl(req) + '/cau-chuyen-founders', inLanguage: 'vi',
        ...(p.image ? { primaryImageOfPage: baseUrl(req) + p.image } : {}), about: ORG(req), publisher: ORG(req) }]) + '</head>');
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(body));
});

// Hợp tác với chúng tôi (tab đỏ trên thanh menu; /admin → Hợp tác với chúng tôi) — dựng ở lib/partner.js, dùng khung trang phụ
app.get('/hop-tac', (req, res) => {
  const p = require('./lib/partner').page();
  if (!p.on) return sendPage(req, res, path.join(PUB, '404.html'), 404);
  let body = cms.transform('trang/hop-tac.html', pages.render(p))
    .replace(/<main>[\s\S]*?<\/main>/, () => p.main)
    .replace('</body>', '<script src="/assets/js/hop-tac.js" defer></script></body>')
    .replace('</head>', () => '<link rel="stylesheet" href="/assets/css/hop-tac.css">' + seoHead(req, '/hop-tac', [crumbs(req, [[p.title.vi, '/hop-tac']])]
      .concat(p.faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : [])) + '</head>');
  const img = okImg(p.image) || okImg(shareImg());
  if (img) body = ogImage(body, req, img);
  res.setHeader('Cache-Control', 'no-cache');
  res.type('html').send(versioned(body));
});

app.use((req, res) => sendPage(req, res, path.join(PUB, '404.html'), 404));

// lỗi: không lộ chi tiết máy chủ cho khách (chi tiết ghi vào log)
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[lỗi]', req.method, req.originalUrl, err.stack || err);
  if (res.headersSent) return next(err);
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: status === 413 ? 'Dữ liệu gửi lên quá lớn' : status < 500 ? 'Yêu cầu không hợp lệ' : 'Lỗi máy chủ, vui lòng thử lại' });
  if (status < 500) return sendPage(req, res, path.join(PUB, '404.html'), 404);
  res.status(500).type('html').send('<!doctype html><meta charset="utf-8"><title>Lỗi máy chủ</title><p style="font-family:sans-serif;padding:24px">Có lỗi xảy ra, vui lòng thử lại sau. <a href="/">Về trang chủ</a></p>');
});
process.on('unhandledRejection', e => console.error('[lỗi chưa xử lý]', e));

// cập nhật dữ liệu một lần (lib/migrations.js) — chạy trước khi nhận khách
try { require('./lib/migrations').run(); } catch (e) { console.error('[cập nhật dữ liệu]', e.message); }

const PORT = process.env.PORT || 3000;
// video TikTok của sản phẩm còn thiếu ảnh bìa → lấy lại sau khi web chạy (không chặn khởi động; bản thử bỏ qua)
// sao lưu tự động: 1 phút sau khi máy chủ chạy, rồi 6 giờ kiểm tra một lần (mỗi ngày tối đa 1 bản, giữ 14 bản) — tắt bằng DC_NO_AUTOBACKUP=1
if (process.env.NODE_ENV !== 'test' && !process.env.DC_NO_AUTOBACKUP) {
  setTimeout(() => api.autoBackup(), 60e3).unref();
  setInterval(() => api.autoBackup(), 6 * 3600e3).unref();
}
if (process.env.NODE_ENV !== 'test') setTimeout(() => { try { api.ttEnrichAll(); } catch (e) { console.error('[ảnh bìa TikTok]', e.message); } }, 8000).unref();
app.listen(PORT, () => {
  console.log(`\n🥊  DAPPER COMBAT  →  http://localhost:${PORT}`);
  console.log(`⚙️   Quản trị      →  http://localhost:${PORT}/admin`);
  console.log('     Lần đầu: đăng nhập bằng tài khoản mặc định (xem README) — hệ thống sẽ bắt đổi mật khẩu\n');
});
