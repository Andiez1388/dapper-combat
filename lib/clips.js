/*
 * Clip đánh giá dạng dọc (kiểu TikTok) — sửa ở /admin → Clip đánh giá, lưu data/clips.json
 *   Mỗi clip: video MP4/WEBM tải lên  HOẶC  link TikTok của khách thật (nhúng trình phát chính chủ TikTok).
 *   Hiện ở: hàng dưới mục Đánh giá trang chủ (home), mọi trang sản phẩm (shop) hoặc vài sản phẩm cụ thể (products = [id…]).
 *   Link TikTok: lúc lưu, máy chủ tự đổi link rút gọn (vm./vt.tiktok.com) thành link đầy đủ, lấy tên tài khoản,
 *   chú thích và ảnh bìa qua oEmbed của TikTok (ảnh bìa được tải về /assets/uploads vì link ảnh TikTok hết hạn).
 *   Chưa lưu lần nào → dùng 8 clip mẫu (demo: true) để xem giao diện.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, UPLOAD_DIR } = require('./paths');
const FILE = path.join(DATA_DIR, 'clips.json');
const MAX = 80;

const DEMO_NAMES = [['Minh Khoa', 'minhkhoa.boxing', 'Buổi pad đầu tiên với găng mới, êm tay mà chắc cổ tay.'],
  ['Thu Hà', 'thuha.muaythai', 'Tập Muay Thai buổi sáng, đồ mặc thoáng, ra mồ hôi không bết.'],
  ['Gia Bảo', 'giabao.fit', 'Lace N Loop thắt nhanh hơn hẳn dây buộc, tự đeo găng một mình được.'],
  ['Tuấn Anh', 'tuananh.dc', 'Sparring tối thứ 6 cùng anh em Dapper.'],
  ['Hoàng Nam', 'hoangnam.conditioning', 'Bài conditioning 20 phút, mặc áo DC tập cho có động lực.'],
  ['Lê Minh', 'leminh.bjj', 'Unbox groin guard microfiber, form ôm gọn.'],
  ['Ngọc Trâm', 'ngoctram.fit', 'Lần đầu đấm bao, HLV sửa tư thế rất kỹ.'],
  ['Văn Hùng', 'vanhung.boxing', 'Combo jab-cross-hook sau 3 tháng tập.']];
const DEFAULT = {
  items: DEMO_NAMES.map((n, i) => ({
    id: 'demo' + (i + 1), demo: true, src: `/assets/media/clip-mau-${i + 1}.mp4`, poster: `/assets/media/clip-mau-${i + 1}.jpg`,
    name: n[0], handle: n[1], caption: { vi: n[2], en: '' }, home: true, shop: true, products: [], visible: true,
  })),
};

const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const plain = (v, max) => str(v, max).replace(/[<>]/g, '').replace(/"/g, '”');
const MEDIA = /^\/assets\/(uploads|media)\/[\w.-]+$/;
const VIDEO = /^\/assets\/(uploads|media)\/[\w.-]+\.(mp4|webm)$/i;
const IMAGE = /^(\/assets\/(uploads|media)\/[\w.-]+\.(jpe?g|png|webp|gif))$/i;
// link TikTok: https://www.tiktok.com/@user/video/123… · https://vm.tiktok.com/ZS…/ · https://vt.tiktok.com/…/ · https://www.tiktok.com/t/…/
const TT_FULL = /^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.-]{1,40})\/(?:video|photo)\/(\d{8,25})/i;
const TT_SHORT = /^https:\/\/(?:(?:vm|vt)\.tiktok\.com\/[\w-]{4,20}|(?:www\.)?tiktok\.com\/t\/[\w-]{4,20})\/?$/i;
const ttParse = u => { const m = TT_FULL.exec(u || ''); return m ? { user: m[1], vid: m[2] } : null; };

function cleanItem(x) {
  if (!x || typeof x !== 'object') return null;
  let src = str(x.src, 400).replace(/^http:\/\//i, 'https://');
  if (/tiktok\.com/i.test(src)) src = src.replace(/[?#].*$/, '');
  const tt = ttParse(src);
  if (!(VIDEO.test(src) || tt || TT_SHORT.test(src))) return null;
  const o = {
    id: /^[\w-]{3,24}$/.test(x.id || '') ? x.id : 'c' + crypto.randomBytes(5).toString('hex'),
    src,
    poster: IMAGE.test(x.poster || '') ? x.poster : '',
    name: plain(x.name, 60),
    handle: plain(x.handle, 40).replace(/^@+/, '').replace(/\s+/g, ''),
    caption: { vi: plain(x.caption && x.caption.vi, 220), en: plain(x.caption && x.caption.en, 220) },
    home: x.home !== false,
    shop: !!x.shop, // hiện ở mọi trang sản phẩm
    products: Array.isArray(x.products) ? [...new Set(x.products.map(v => str(v, 40)).filter(v => /^[\w-]{2,40}$/.test(v)))].slice(0, 40) : [],
    visible: x.visible !== false,
  };
  if (tt) { o.tt = tt.vid; if (!o.handle) o.handle = tt.user; }
  if (x.demo === true && o.id.startsWith('demo')) o.demo = true;
  return o;
}
function clean(raw) {
  const items = (Array.isArray(raw && raw.items) ? raw.items : []).map(cleanItem).filter(Boolean).slice(0, MAX);
  return { items };
}
function get() {
  try { return clean(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { return clean(DEFAULT); }
}

/* --- TikTok: đổi link rút gọn + lấy thông tin qua oEmbed (máy chủ có mạng; lỗi thì bỏ qua, clip vẫn lưu) --- */
async function fetchT(url, opt = {}, ms = 7000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; DapperCombatBot/1.0)', ...(opt.headers || {}) } }); } finally { clearTimeout(t); }
}
async function expand(u) {
  if (!TT_SHORT.test(u)) return u;
  try { const r = await fetchT(u, { redirect: 'follow' }); const f = String(r.url || '').replace(/[?#].*$/, ''); return ttParse(f) ? f : u; } catch { return u; }
}
async function saveThumb(url) {
  try {
    if (!/^https:\/\//.test(url || '')) return '';
    const r = await fetchT(url, {}, 9000); if (!r.ok) return '';
    const type = String(r.headers.get('content-type') || ''); if (!/^image\//.test(type)) return '';
    const ext = /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : 'jpg';
    const buf = Buffer.from(await r.arrayBuffer()); if (!buf.length || buf.length > 3 * 1024 * 1024) return '';
    const name = 'tt-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    return '/assets/uploads/' + name;
  } catch { return ''; }
}
// ảnh bìa từ chính trang video TikTok (oEmbed của TikTok hiện không còn trả ảnh bìa): đọc dữ liệu trang, lấy "cover" của đúng video
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
function coverFromHtml(html, vid) {
  const t = String(html || ''); let i = t.indexOf('"itemStruct"'); if (i < 0) i = vid ? t.indexOf('"id":"' + vid + '"') : -1;
  const m = /"(?:cover|originCover)":"(https:[^"]+)"/.exec(i >= 0 ? t.slice(i, i + 200000) : t);
  let u = '';
  if (m) { try { u = JSON.parse('"' + m[1] + '"'); } catch { u = ''; } }
  if (!u) { const og = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/.exec(t); if (og) u = og[1].replace(/&amp;/g, '&'); }
  return /^https:\/\/[\w.-]+\.(tiktokcdn|tiktokcdn-us|ttwstatic|tiktok)\.com\//.test(u) ? u : '';
}
async function pageCover(src, vid) {
  try {
    const r = await fetchT(src, { redirect: 'follow', headers: { 'user-agent': BROWSER_UA, 'accept-language': 'vi-VN,vi;q=0.9,en;q=0.8', accept: 'text/html' } }, 9000);
    return r.ok ? coverFromHtml(await r.text(), vid) : '';
  } catch { return ''; }
}
async function enrich(o, prev) {
  if (!/tiktok\.com/i.test(o.src)) return o;
  const same = prev && prev.src === o.src;
  o.src = await expand(o.src);
  const tt = ttParse(o.src);
  if (tt) { o.tt = tt.vid; if (!o.handle) o.handle = tt.user; }
  if ((same && prev.poster && o.poster) || process.env.NODE_ENV === 'test') return o; // bản thử chạy không mạng
  try {
    const r = await fetchT('https://www.tiktok.com/oembed?url=' + encodeURIComponent(o.src));
    if (r.ok) {
      const j = await r.json();
      if (!o.name && j.author_name) o.name = plain(j.author_name, 60);
      if (!o.handle && j.author_unique_id) o.handle = plain(j.author_unique_id, 40);
      if (!o.caption.vi && j.title) o.caption.vi = plain(j.title, 220);
      if (!o.poster && j.thumbnail_url) o.poster = await saveThumb(j.thumbnail_url);
    }
  } catch { /* TikTok chặn / mất mạng: vẫn lưu link, trang web nhúng theo mã video */ }
  if (!o.poster && o.tt) o.poster = await saveThumb(await pageCover(o.src, o.tt));
  return o;
}
async function save(raw) {
  const prev = new Map(get().items.map(x => [x.id, x]));
  const d = clean(raw);
  d.items = await Promise.all(d.items.map(x => enrich(x, prev.get(x.id))));
  d.items = d.items.map(cleanItem).filter(Boolean);
  fs.writeFileSync(FILE, JSON.stringify(d, null, 1));
  return d;
}
// lấy thông tin 1 link TikTok cho form quản trị (chưa lưu)
async function preview(src) { const o = cleanItem({ src }); return o ? enrich(o, null) : null; }

// cho trang web: chỉ clip đang hiện, lọc theo nơi hiện
function list({ home, product } = {}) {
  const all = get().items.filter(x => x.visible && (home ? x.home : product ? x.shop || x.products.includes(product) : true));
  // trang sản phẩm: clip gắn đúng sản phẩm này lên trước, clip chung của shop sau
  if (product) all.sort((a, b) => (b.products.includes(product) ? 1 : 0) - (a.products.includes(product) ? 1 : 0));
  return all
    .filter(x => VIDEO.test(x.src) || x.tt)
    .map(x => ({ id: x.id, src: VIDEO.test(x.src) ? x.src : '', tt: x.tt || '', url: x.tt ? x.src : '', poster: x.poster, name: x.name, handle: x.handle, caption: x.caption, demo: !!x.demo }));
}
function reset() { try { fs.unlinkSync(FILE); } catch { /* chưa lưu lần nào */ } return get(); }

/* --- video TikTok gắn riêng 1 sản phẩm (/admin → Sản phẩm → Đánh giá từ khách hàng) --- */
const slim = o => ({ src: o.src, tt: o.tt || '', poster: o.poster || '', name: o.name || '', handle: o.handle || '', caption: { vi: (o.caption && o.caption.vi) || '', en: (o.caption && o.caption.en) || '' } });
// link khách dán (chuỗi hoặc đối tượng đã lưu) → danh sách gọn, giữ thông tin đã lấy trước đó của cùng link; chỉ nhận link TikTok
function cleanLinks(arr, prev = [], max = 8) {
  const old = new Map((Array.isArray(prev) ? prev : []).filter(x => x && x.src).map(x => [x.src, x]));
  const seen = new Set(), out = [];
  for (const v of Array.isArray(arr) ? arr : []) {
    const raw = typeof v === 'string' ? v : v && v.src;
    const o = cleanItem({ src: raw, poster: v && v.poster, name: v && v.name, handle: v && v.handle, caption: v && v.caption });
    if (!o || !(/tiktok\.com/i.test(o.src) || VIDEO.test(o.src))) continue; // link TikTok hoặc video đã tải lên web
    const k = o.tt || o.src; if (seen.has(k)) continue; seen.add(k);
    const p = old.get(o.src) || [...old.values()].find(x => x.tt && x.tt === o.tt);
    out.push(p ? { ...slim(o), ...slim(p), src: p.src } : slim(o));
    if (out.length >= max) break;
  }
  return out;
}
// lấy mã video, tên tài khoản, ảnh bìa (oEmbed) cho link chưa có — chạy sau khi lưu, lỗi mạng thì giữ nguyên link
async function enrichLinks(list) {
  return Promise.all((list || []).map(async x => {
    if ((x.tt && x.poster) || VIDEO.test(x.src || '')) return x;
    const o = cleanItem({ src: x.src, poster: x.poster, name: x.name, handle: x.handle, caption: x.caption });
    return o ? slim(await enrich(o, null)) : x;
  }));
}

module.exports = { get, save, clean, list, preview, reset, cleanLinks, enrichLinks, coverFromHtml, DEFAULT, MEDIA };
