/*
 * Cập nhật dữ liệu một lần khi máy chủ khởi động (đã chạy thì ghi nhớ ở data/migrations.json, không chạy lại).
 * Dùng khi cần sửa dữ liệu trên web đang chạy mà không phải vào /admin.
 */
const fs = require('fs');
const path = require('path');
const { DATA_DIR, SEED_DIR } = require('./paths');
const FILE = path.join(DATA_DIR, 'migrations.json');

// sau mỗi bước ghi nhớ ngay → lỗi ở bước sau không làm chạy lại bước trước
const STEPS = {
  // Hồ sơ Bộ Công Thương (Nghị định 248/2026): 1 địa chỉ cho trụ sở + cửa hàng; trang Thanh toán tách riêng;
  // giao hàng + đổi trả + hoàn tiền (+ bảo hành) gộp 1 trang (/trang/chinh-sach-doi-tra); trang giao hàng cũ tắt → chuyển hướng
  '2026-12-04-chinh-sach-248'() {
    const cms = require('./cms'), pages = require('./pages');
    const d = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'migrate-2026-12-04.json'), 'utf8'));
    // địa chỉ (Liên hệ): chỉ đổi khi đang là địa chỉ cũ đã biết
    const ct = (cms.data().contact) || {}, next = {};
    if (/Tam Bình/i.test(ct.regAddr || '')) next.regAddr = d.newAddr;
    if (/^30 Đường 128, Phước Long$/i.test(ct.addr1 || '')) next.addr1 = '30 Đường 128, Phường Phước Long';
    if (/^(Thành Phố Hồ Chí Minh|TP\. Hồ Chí Minh|TP\.HCM|TP\. Thủ Đức, TP\. Hồ Chí Minh)$/i.test(ct.addr2 || '')) next.addr2 = 'Thành phố Hồ Chí Minh, Việt Nam';
    if (Object.keys(next).length) cms.update({ contact: next });
    // chân trang: chữ / link cũ đã lưu trong /admin (nếu có) → bỏ, để dùng tên + đường dẫn mới
    const cd = cms.data(), text = {}, links = {};
    for (const k of ['home.footer', 'shop.footer', 'course.footer', 'services.footer', 'global.pgfoot']) {
      const t1 = (cd.text || {})[k + '.p1'], t2 = (cd.text || {})[k + '.p2'];
      if (t1 && /^(Bảo hành|Đổi trả)/i.test(t1.vi || '')) text[k + '.p1'] = null;
      if (t2 && /^Giao hàng & thanh toán$/i.test(t2.vi || '')) text[k + '.p2'] = null;
      if (/chinh-sach-giao-hang-thanh-toan/.test((cd.links || {})[k + '.p2'] || '')) links[k + '.p2'] = null;
    }
    if (Object.keys(text).length || Object.keys(links).length) cms.update({ text, links });
    // trang chính sách
    const list = pages.all(), by = slug => list.find(p => p.slug === slug);
    for (const [slug, v] of Object.entries(d.pages)) {
      const p = by(slug); if (!p) continue;
      const b = {};
      if (v.title) b.title = { vi: v.title, en: '' };
      if (v.desc) b.desc = { vi: v.desc, en: '' };
      if (v.body) b.body = { vi: v.body, en: '' };
      pages.update(p.id, b);
    }
    const old = by('chinh-sach-giao-hang-thanh-toan');
    if (old && old.published) pages.update(old.id, { published: false });
    // link trong các trang khác (vd Chính sách giá) → tên / đường dẫn mới
    for (const p of pages.all()) {
      const vi = p.body.vi
        .split('<a href="/trang/chinh-sach-giao-hang-thanh-toan">Chính sách giao hàng &amp; thanh toán</a>').join('<a href="/trang/chinh-sach-doi-tra">Chính sách giao hàng, đổi trả và hoàn tiền</a>')
        .split('<a href="/trang/chinh-sach-doi-tra">Chính sách bảo hành, đổi trả &amp; hoàn tiền</a>').join('<a href="/trang/chinh-sach-doi-tra">Chính sách giao hàng, đổi trả và hoàn tiền</a>');
      if (vi !== p.body.vi) pages.update(p.id, { body: { vi, en: '' } });
    }
  },
  // trang chủ: đổi chỗ 2 khối video "Fight lifestyle" (home.vbanner) ↔ "Rèn luyện để chiến đấu" (home.vbanner.b2).
  // HTML đã đổi; nếu /admin → Bố cục đã lưu thứ tự riêng thì đổi chỗ 2 khối đó trong thứ tự đã lưu
  '2026-12-07-doi-cho-vbanner'() {
    const cms = require('./cms');
    const lay = (cms.data().layout || {}).home;
    if (!lay || !Array.isArray(lay.order)) return;
    const order = lay.order.slice(), i = order.indexOf('home.vbanner'), j = order.indexOf('home.vbanner.b2');
    if (i < 0 || j < 0) return;
    [order[i], order[j]] = [order[j], order[i]];
    cms.update({ layout: { home: { order, hide: lay.hide || {} } } });
  },
  // khu "Bốn ô ảnh" trên phần Đánh giá: tạm ẩn cho tới khi chủ shop tải ảnh (bật lại ở /admin → Nội dung website → Trang chủ → Bốn ô ảnh)
  '2026-12-07-an-bon-o-anh'() {
    const cms = require('./cms');
    const lay = (cms.data().layout || {}).home || {};
    cms.update({ layout: { home: { order: Array.isArray(lay.order) ? lay.order : [], hide: { ...(lay.hide || {}), 'home.gallery': true } } } });
  },
  // SEO: tiêu đề Google ngắn cho trang / bài có tiêu đề dài (chỉ khi chưa đặt), mô tả trang Thanh toán ≤ 160 ký tự (chỉ khi còn là bản cũ)
  '2026-12-07-seo-tieu-de'() {
    const pages = require('./pages');
    const T = { 'tiep-nhan-giai-quyet-khieu-nai': 'Tiếp nhận, giải quyết phản ánh và khiếu nại — Dapper Combat', 'hoc-boxing-bao-lau-thi-biet-danh': 'Học Boxing bao lâu thì biết đánh? Lộ trình 12 tuần' };
    for (const p of pages.all()) {
      if (T[p.slug] && !p.seoTitle) pages.update(p.id, { seoTitle: T[p.slug] });
      if (p.slug === 'chinh-sach-thanh-toan' && p.desc.vi === "Các phương thức thanh toán tại Dapper Combat: chuyển khoản / VietQR, MoMo, ZaloPay, thẻ qua VNPay, COD đặt cọc, tiền mặt; quy trình xác nhận, an toàn thanh toán và hóa đơn VAT.") pages.update(p.id, { desc: { vi: "Cách thanh toán tại Dapper Combat: chuyển khoản / VietQR, MoMo, ZaloPay, thẻ qua VNPay, COD đặt cọc, tiền mặt; quy trình xác nhận và hóa đơn VAT.", en: '' } });
    }
  },
};

function run() {
  let done = [];
  try { done = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { done = []; }
  for (const [id, fn] of Object.entries(STEPS)) {
    if (done.includes(id)) continue;
    try { fn(); console.log('[cập nhật dữ liệu] xong: ' + id); } catch (e) { console.error('[cập nhật dữ liệu] lỗi ' + id + ': ' + e.message); continue; }
    done.push(id);
    try { fs.writeFileSync(FILE, JSON.stringify(done)); } catch { /* bỏ qua */ }
  }
}
module.exports = { run };
