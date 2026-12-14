/*
 * Đăng / cập nhật bài "Kiến thức Boxing" lên website qua API quản trị. Mặc định đăng đợt 1 (tools/kien-thuc/articles.json);
 * tham số thứ hai chọn file khác (.json hoặc .js), vd. tools/kien-thuc/articles-2.js — chỉ đăng bài trong file đó.
 * Bài đã có (trùng đường dẫn) thì cập nhật, chưa có thì tạo mới; bản tiếng Anh để trống → máy chủ tự dịch.
 * Ảnh bìa + sơ đồ minh họa đã nằm sẵn ở public/assets/img/kien-thuc (đợt 1: ve-hinh.py, đợt 2: ve-hinh-2.js).
 *
 *   DC_TOKEN=<mã đăng nhập admin> node tools/kien-thuc/dang-bai.js https://dappervietnam.com
 *   hoặc DC_EMAIL=… DC_PASSWORD=… node tools/kien-thuc/dang-bai.js http://localhost:4571
 *   DC_TOKEN=… node tools/kien-thuc/dang-bai.js https://dappervietnam.com tools/kien-thuc/articles-2.js
 * Không ghi mật khẩu vào file này.
 */
const path = require('path');
const B = (process.argv[2] || 'http://localhost:4571').replace(/\/+$/, '');
const A = require(process.argv[3] ? path.resolve(process.argv[3]) : path.join(__dirname, 'articles.json'));
(async () => {
  const j = async (u, o = {}) => {
    const r = await fetch(B + '/api' + u, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', ...(o.t ? { Authorization: 'Bearer ' + o.t } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
    const x = await r.json().catch(() => null);
    if (!r.ok) throw new Error(u + ' → ' + r.status + ' ' + ((x && x.error) || ''));
    return x;
  };
  let t = process.env.DC_TOKEN;
  if (!t) {
    if (!process.env.DC_EMAIL || !process.env.DC_PASSWORD) throw new Error('Cần DC_TOKEN, hoặc DC_EMAIL + DC_PASSWORD');
    t = (await j('/auth/login', { method: 'POST', body: { email: process.env.DC_EMAIL, password: process.env.DC_PASSWORD } })).token;
  }
  const have = await j('/pages', { t });
  for (const a of A) {
    const ex = have.find(p => p.slug === a.slug);
    const body = { slug: a.slug, title: { vi: a.title, en: '' }, desc: { vi: a.desc, en: '' }, body: { vi: a.body, en: '' }, cover: a.cover, published: true, kind: 'article', topic: a.topic, date: a.date, seoTitle: a.seoTitle || '' };
    const r = ex ? await j('/pages/' + ex.id, { method: 'PUT', t, body }) : await j('/pages', { method: 'POST', t, body });
    console.log((ex ? 'cập nhật ' : 'đăng mới ') + r.slug);
  }
})().catch(e => { console.error(e.message); process.exit(1); });
