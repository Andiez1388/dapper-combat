const express = require('express');
const fs      = require('fs');
const path    = require('path');
const jwt     = require('jsonwebtoken');
const crypto  = require('crypto');

const router = express.Router();
// Express 4 không bắt lỗi của hàm async → lỗi bất ngờ làm request treo mãi; bọc mọi hàm xử lý để lỗi về chỗ báo lỗi chung (server.js, trả 500)
for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
  const orig = router[m].bind(router);
  router[m] = (...args) => orig(...args.map(fn => (typeof fn === 'function' && fn.length < 4
    ? (req, res, next) => { try { const r = fn(req, res, next); if (r && typeof r.catch === 'function') r.catch(next); } catch (e) { next(e); } }
    : fn)));
}
const notify = require('../lib/notify');
const settings = require('../lib/settings');
const translate = require('../lib/translate');

// thư mục dữ liệu / ảnh tải lên: đổi được bằng DC_DATA_DIR, DC_UPLOAD_DIR (lib/paths.js); dữ liệu gốc luôn ở data/seed của repo
const { DATA_DIR, SEED_DIR, UPLOAD_DIR } = require('../lib/paths');
const custom = require('../lib/custom');   // sản phẩm tự thiết kế (Boxing Equipment)
const address = require('../lib/address'); // địa chỉ 2 hệ: mới (34 tỉnh) / cũ (63 tỉnh)
const ctv = require('../lib/ctv');         // mã cộng tác viên (CTV): /admin → Mã CTV
const sizeprice = require('../lib/sizeprice'); // giá theo size: giá bán + phần cộng thêm của size
const SEED_PRODUCTS = path.join(SEED_DIR, 'products.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// khóa ký phiên đăng nhập: JWT_SECRET trong .env (≥ 32 ký tự); chưa đặt → tự tạo ngẫu nhiên, lưu ở data/.jwt-secret (không đưa lên git)
const JWT_SECRET = (() => {
  const env = String(process.env.JWT_SECRET || '');
  if (env.length >= 32 && !/change-this/i.test(env)) return env;
  if (env) console.warn('[bảo mật] JWT_SECRET trong .env quá ngắn hoặc còn là giá trị mẫu → dùng khóa tự tạo trong data/.jwt-secret');
  const f = path.join(DATA_DIR, '.jwt-secret');
  try { const s = fs.readFileSync(f, 'utf8').trim(); if (s.length >= 32) return s; } catch { /* chưa có */ }
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
})();

// ─── File DB ───────────────────────────────────────────────────────────────
function read(file, def) {
  const p = path.join(DATA_DIR, file);
  if (!fs.existsSync(p)) { writeFile(file, def); return JSON.parse(JSON.stringify(def)); }
  const text = fs.readFileSync(p, 'utf8');   // lỗi đọc (máy bận, hết lượt mở file…) → báo lỗi, KHÔNG coi là file hỏng (tránh mất dữ liệu thật)
  try { return JSON.parse(text); } catch (e) {
    // file hỏng (thường do sửa tay): cất bản hỏng sang bên cạnh, ghi file trống tại chỗ (không chép lại dữ liệu mẫu)
    const bad = p + '.hong-' + Date.now();
    try { fs.renameSync(p, bad); } catch { /* bỏ qua */ }
    writeFile(file, def);
    console.error(`[dữ liệu] ${file} bị hỏng (${e.message}) — đã cất bản hỏng ở ${path.basename(bad)}, tạm dùng dữ liệu trống`);
    return JSON.parse(JSON.stringify(def));
  }
}
// ghi qua file tạm rồi đổi tên: không để file JSON bị hỏng nếu tiến trình dừng giữa chừng
function writeFile(file, data) {
  const p = path.join(DATA_DIR, file), tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, p);
}

// ─── Helpers ───────────────────────────────────────────────────────────────
// mật khẩu: scrypt + muối riêng từng tài khoản. Bản cũ (sha256) vẫn đăng nhập được và tự đổi sang scrypt ở lần đăng nhập kế tiếp
function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return 'scrypt$' + salt + '$' + crypto.scryptSync(String(pw), salt, 64).toString('hex');
}
function checkPw(pw, stored) {
  stored = String(stored || '');
  let a, b;
  if (stored.startsWith('scrypt$')) {
    const [, salt, h] = stored.split('$');
    a = Buffer.from(h || '', 'hex'); b = crypto.scryptSync(String(pw), salt || '', 64);
  } else {
    a = Buffer.from(stored); b = Buffer.from(crypto.createHash('sha256').update(String(pw) + 'dc_salt_2024').digest('hex'));
  }
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const DEFAULT_PW = 'admin123';
function genId(pre = 'x') { return pre + crypto.randomBytes(5).toString('hex'); }
// tv = số phiên bản đăng nhập: đổi mật khẩu → tăng tv → mọi phiên cũ (máy khác) hết hiệu lực
function makeToken(user) { return jwt.sign({ id: user.id, email: user.email, role: user.role, tv: user.tv || 0 }, JWT_SECRET, { expiresIn: '7d' }); } // phiên đăng nhập quản trị: 7 ngày
function str(v, max = 200) { return typeof v === 'string' ? v.trim().slice(0, max) : (typeof v === 'number' ? String(v).slice(0, max) : ''); }
function int(v, min, max, def = 0) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; }
const PHONE_RE = /^(0|\+?84)\d{9}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function phoneOk(p) { return PHONE_RE.test(String(p || '').replace(/[\s.\-]/g, '')); }
// mã hiển thị cho khách: #DC-123456, #DC-REG-12345, #DC-SVC-12345 (không trùng trong danh sách hiện có)
function makeCode(prefix, digits, list) {
  const used = new Set(list.map(x => x.code));
  for (let i = 0; i < 50; i++) {
    const n = crypto.randomInt(10 ** (digits - 1), 10 ** digits);
    const code = prefix + n;
    if (!used.has(code)) return code;
  }
  return prefix + Date.now();
}

// chặn spam form công khai: tối đa `max` lượt / `windowMs` cho mỗi IP và mỗi loại form
const hits = new Map();
function limit(key, max = 12, windowMs = 10 * 60 * 1000) {
  return (req, res, next) => {
    const k = key + '|' + (req.ip || '');
    const now = Date.now();
    const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: msg(req, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.', 'Too many requests, please try again in a few minutes.') });
    arr.push(now); hits.set(k, arr); next();
  };
}
// dọn lượt cũ để bộ nhớ không phình mãi
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of hits) if (!arr.length || now - arr[arr.length - 1] > 60 * 60 * 1000) hits.delete(k);
}, 15 * 60 * 1000).unref();
// lời nhắn cho khách theo ngôn ngữ trang đang xem (trình duyệt gửi kèm lang)
function msg(req, vi, en) { return ((req.body || {}).lang || req.query.lang) === 'en' ? en : vi; }

// Seed default admin on first run (bắt đổi mật khẩu ở lần đăng nhập đầu)
// Tài khoản admin đầu tiên (khi chưa có admin nào):
//   - ADMIN_EMAIL + ADMIN_PASSWORD (biến môi trường của hosting, ≥ 10 ký tự) → dùng đúng mật khẩu đó
//   - chạy thật (NODE_ENV=production) mà chưa đặt ADMIN_PASSWORD → tạo mật khẩu ngẫu nhiên, in 1 lần ra log máy chủ, bắt đổi khi đăng nhập
//     (không bao giờ dùng mật khẩu mặc định ghi trong README — mã nguồn công khai)
//   - chạy thử trên máy (không phải production) → mật khẩu mặc định, bắt đổi khi đăng nhập
function ensureAdmin() {
  const users = read('users.json', []);
  if (users.some(u => u.role === 'admin')) return;
  const email = String(process.env.ADMIN_EMAIL || 'admin@dappercombat.com').trim().toLowerCase();
  let pw = String(process.env.ADMIN_PASSWORD || '');
  if (pw && pw.length < 10) { console.warn('[quản trị] ADMIN_PASSWORD quá ngắn (cần ít nhất 10 ký tự) — bỏ qua'); pw = ''; }
  const fromEnv = !!pw;
  if (!pw && process.env.NODE_ENV === 'production') {
    pw = crypto.randomBytes(9).toString('base64url');
    console.log(`[quản trị] Tạo tài khoản ${email} với mật khẩu tạm: ${pw} — đăng nhập /admin và đổi ngay (mật khẩu này chỉ in một lần)`);
  }
  users.push({ id: 'admin', name: 'Admin', email, password: hashPw(pw || DEFAULT_PW), role: 'admin', mustChange: !fromEnv, createdAt: Date.now() });
  writeFile('users.json', users);
}
ensureAdmin();
// thông tin tài khoản gửi ra ngoài: không kèm mật khẩu, khóa xác thực 2 bước; twoFa = đã bật xác thực 2 bước
const safeUser = ({ password, tv, totp, totpPending, ...u }) => ({ ...u, mustChange: !!u.mustChange, twoFa: !!totp });

// ─── Xác thực 2 bước (TOTP: Google Authenticator, Microsoft Authenticator, Authy…) ─────────────
// Tùy chọn cho từng tài khoản: bật ở /admin → Xác thực 2 bước. Đăng nhập = mật khẩu + mã 6 số đổi mỗi 30 giây, hoặc 1 mã dự phòng (dùng 1 lần).
// Mất điện thoại và hết mã dự phòng: admin khác tắt giúp (DELETE /api/users/:id/2fa), hoặc xóa khóa "totp" của tài khoản trong data/users.json.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32enc = buf => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
const b32dec = str => { let bits = ''; for (const ch of String(str).toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += B32.indexOf(ch).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
function totpAt(secret, t = Date.now(), step = 0) {
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(t / 30000) + step));
  const h = crypto.createHmac('sha1', b32dec(secret)).update(ctr).digest(), o = h[h.length - 1] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0');
}
const sameStr = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
// mã 6 số: nhận mã của 30 giây trước / sau (đồng hồ điện thoại lệch nhẹ)
const totpOk = (secret, code) => { const c = String(code || '').replace(/\D/g, ''); return c.length === 6 && [-1, 0, 1].some(st => sameStr(totpAt(secret, Date.now(), st), c)); };
const recHash = c => crypto.createHash('sha256').update(String(c).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
// mã dự phòng: đúng thì gạch khỏi danh sách (dùng 1 lần)
function useRecovery(user, code) {
  const h = recHash(code), list = (user.totp && user.totp.rec) || [], i = list.indexOf(h);
  if (String(code || '').replace(/[^A-Za-z0-9]/g, '').length < 8 || i < 0) return false;
  list.splice(i, 1); return true;
}

// ─── Auth Middleware ────────────────────────────────────────────────────────
// phiên chỉ hợp lệ khi tài khoản còn tồn tại và chưa đổi mật khẩu sau lúc đăng nhập (tv khớp)
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  let t;
  try { t = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ error: 'Invalid or expired token' }); }
  if (t.pv) return res.status(401).json({ error: 'Invalid or expired token' }); // vé xem trước (cookie) không dùng để gọi API
  const user = read('users.json', []).find(u => u.id === t.id);
  if (!user || (user.tv || 0) !== (t.tv || 0)) return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại' });
  req.user = { id: user.id, email: user.email, role: user.role, mustChange: !!user.mustChange };
  next();
}
// vai trò: admin = toàn quyền; staff = nhân viên (đơn hàng, đăng ký, tư vấn, sản phẩm, khách hàng — không vào thiết lập / nội dung / tài khoản / sao lưu, không xóa)
const ROLES = ['admin', 'staff'];
function staffOk(req, res, next) {
  auth(req, res, () => {
    if (!ROLES.includes(req.user.role)) return res.status(403).json({ error: 'Admins only' });
    // còn dùng mật khẩu mặc định / mật khẩu tạm → chỉ được đổi mật khẩu
    if (req.user.mustChange) return res.status(403).json({ error: 'Cần đổi mật khẩu trước khi dùng trang quản trị', mustChange: true });
    next();
  });
}
function adminOnly(req, res, next) {
  staffOk(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Chỉ tài khoản quản trị (admin) mới làm được việc này.', adminOnly: true });
    next();
  });
}

// ─── Chế độ riêng tư (/admin → Thương hiệu & menu) ─────────────────────────
// Trang quản trị đăng nhập bằng token trong trình duyệt nên máy chủ không biết ai đang mở trang thường.
// Mở trang quản trị → nhận cookie "vé xem trước" (HttpOnly, 30 ngày) → trình duyệt đó xem được website khi đang để riêng tư.
// Vé hết hiệu lực khi đổi mật khẩu, xóa tài khoản hoặc đăng xuất.
const PV_COOKIE = 'dc_pv';
const pvCookie = (req, val, age) => `${PV_COOKIE}=${val}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax` + (req.secure ? '; Secure' : '');
function canPreview(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)dc_pv=([^;]+)/);
  if (!m) return false;
  let t;
  try { t = jwt.verify(m[1], JWT_SECRET); } catch { return false; }
  if (!t.pv) return false;
  const user = read('users.json', []).find(u => u.id === t.id);
  return !!user && ROLES.includes(user.role) && !user.mustChange && (user.tv || 0) === (t.tv || 0);
}
router.canPreview = canPreview;
router.post('/auth/preview', staffOk, (req, res) => {
  const user = read('users.json', []).find(u => u.id === req.user.id);
  const tok = jwt.sign({ id: user.id, tv: user.tv || 0, pv: 1 }, JWT_SECRET, { expiresIn: '30d' });
  res.setHeader('Set-Cookie', pvCookie(req, tok, 30 * 86400));
  res.json({ ok: true });
});
router.delete('/auth/preview', (req, res) => { res.setHeader('Set-Cookie', pvCookie(req, '', 0)); res.json({ ok: true }); });

// ─── Auth Routes ────────────────────────────────────────────────────────────
router.post('/auth/login', limit('login', 20), (req, res) => {
  const { email, password } = req.body || {};
  const users = read('users.json', []);
  const em = String(email || '').trim().toLowerCase();
  const user = users.find(u => String(u.email).toLowerCase() === em);
  if (!user || !checkPw(String(password || ''), user.password)) return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' });
  // tài khoản đã bật xác thực 2 bước: cần thêm mã 6 số (hoặc 1 mã dự phòng)
  if (user.totp && user.totp.secret) {
    const code = String((req.body || {}).code || '').trim();
    if (!code) return res.status(401).json({ need2fa: true, error: 'Nhập mã 6 số từ ứng dụng xác thực để đăng nhập.' });
    if (!totpOk(user.totp.secret, code) && !useRecovery(user, code)) return res.status(401).json({ need2fa: true, error: 'Mã xác thực không đúng hoặc đã hết hạn. Thử lại bằng mã mới.' });
  }
  if (!String(user.password).startsWith('scrypt$')) user.password = hashPw(String(password)); // nâng cấp cách lưu mật khẩu cũ
  if (String(password) === DEFAULT_PW) user.mustChange = true;
  user.lastLoginAt = Date.now();
  writeFile('users.json', users);
  res.json({ token: makeToken(user), user: safeUser(user) });
});

// bật xác thực 2 bước — bước 1: tạo khóa bí mật + mã QR để quét bằng ứng dụng xác thực (chưa có hiệu lực cho tới khi nhập đúng mã)
router.post('/auth/2fa/setup', auth, limit('2fa', 20), (req, res) => {
  const users = read('users.json', []), user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.totp) return res.status(400).json({ error: 'Tài khoản này đã bật xác thực 2 bước.' });
  user.totpPending = b32enc(crypto.randomBytes(20));
  writeFile('users.json', users);
  const uri = 'otpauth://totp/' + encodeURIComponent('Dapper Combat:' + user.email) + '?secret=' + user.totpPending + '&issuer=' + encodeURIComponent('Dapper Combat') + '&digits=6&period=30';
  const done = qr => res.json({ secret: user.totpPending.replace(/(.{4})/g, '$1 ').trim(), uri, qr });
  try { require('qrcode').toString(uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }, (e, svg) => done(e ? '' : svg)); } catch (e) { done(''); }   // chưa cài thư viện QR → nhập khóa bằng tay
});
// bước 2: nhập mã 6 số đang hiện trong ứng dụng → bật, trả về 8 mã dự phòng (chỉ hiện một lần)
router.post('/auth/2fa/enable', auth, limit('2fa', 20), (req, res) => {
  const users = read('users.json', []), user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.totp) return res.status(400).json({ error: 'Tài khoản này đã bật xác thực 2 bước.' });
  if (!user.totpPending) return res.status(400).json({ error: 'Chưa tạo mã QR. Bấm “Bật xác thực 2 bước” lại từ đầu.' });
  if (!totpOk(user.totpPending, (req.body || {}).code)) return res.status(400).json({ error: 'Mã chưa đúng. Nhập mã 6 số đang hiện trong ứng dụng xác thực.' });
  const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/, '$1-'));
  user.totp = { secret: user.totpPending, at: Date.now(), rec: codes.map(recHash) };
  delete user.totpPending;
  writeFile('users.json', users);
  res.json({ ok: true, codes });
});
// tắt: cần mật khẩu hiện tại
router.post('/auth/2fa/disable', auth, limit('2fa', 20), (req, res) => {
  const users = read('users.json', []), user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (!checkPw(String((req.body || {}).password || ''), user.password)) return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
  delete user.totp; delete user.totpPending;
  writeFile('users.json', users);
  res.json({ ok: true });
});
// admin tắt xác thực 2 bước giúp tài khoản khác (mất điện thoại)
router.delete('/users/:id/2fa', adminOnly, (req, res) => {
  const users = read('users.json', []), user = users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
  delete user.totp; delete user.totpPending;
  writeFile('users.json', users);
  res.json({ ok: true });
});

router.get('/auth/me', auth, (req, res) => {
  const users = read('users.json', []);
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(safeUser(user));
});

router.post('/auth/change-password', auth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Thiếu thông tin' });
  if (String(newPassword).length < 8) return res.status(400).json({ error: 'Mật khẩu mới tối thiểu 8 ký tự' });
  if (String(newPassword) === DEFAULT_PW || String(newPassword) === String(currentPassword)) return res.status(400).json({ error: 'Hãy chọn mật khẩu mới khác mật khẩu cũ' });
  const users = read('users.json', []);
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (!checkPw(String(currentPassword), user.password)) return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng' });
  user.password = hashPw(String(newPassword));
  user.tv = (user.tv || 0) + 1; // đăng xuất các máy khác
  delete user.mustChange;
  writeFile('users.json', users);
  res.json({ ok: true, token: makeToken(user), user: safeUser(user) });
});

// ─── Tài khoản & phân quyền (chỉ admin) ────────────────────────────────────
// mật khẩu tạm: 10 ký tự dễ đọc (bỏ 0/O, 1/l/I); người nhận phải đổi ở lần đăng nhập đầu
function tempPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += abc[crypto.randomInt(abc.length)];
  return /\d/.test(s) ? s : s.slice(0, 9) + String(crypto.randomInt(2, 10));
}
const adminCount = users => users.filter(u => u.role === 'admin').length;
router.get('/users', adminOnly, (req, res) => res.json(read('users.json', []).map(safeUser)));
router.post('/users', adminOnly, (req, res) => {
  const b = req.body || {}, users = read('users.json', []);
  const email = str(b.email, 120).toLowerCase(), role = ROLES.includes(b.role) ? b.role : 'staff';
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email chưa đúng định dạng' });
  if (users.some(u => String(u.email).toLowerCase() === email)) return res.status(409).json({ error: 'Email này đã có tài khoản' });
  const pw = tempPassword();
  const u = { id: genId('u'), name: str(b.name, 80) || email.split('@')[0], email, password: hashPw(pw), role, mustChange: true, createdAt: Date.now(), createdBy: req.user.email };
  users.push(u);
  writeFile('users.json', users);
  res.status(201).json({ user: safeUser(u), tempPassword: pw });
});
router.put('/users/:id', adminOnly, (req, res) => {
  const b = req.body || {}, users = read('users.json', []), u = users.find(x => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (b.role !== undefined && b.role !== u.role) {
    if (!ROLES.includes(b.role)) return res.status(400).json({ error: 'Vai trò không hợp lệ' });
    if (u.id === req.user.id) return res.status(400).json({ error: 'Không thể tự đổi quyền của chính mình — nhờ một admin khác làm.' });
    if (u.role === 'admin' && adminCount(users) <= 1) return res.status(400).json({ error: 'Phải còn ít nhất một tài khoản admin.' });
    u.role = b.role;
  }
  if (b.name !== undefined) u.name = str(b.name, 80) || u.name;
  u.updatedAt = Date.now(); u.updatedBy = req.user.email;
  writeFile('users.json', users);
  res.json(safeUser(u));
});
// cấp lại mật khẩu tạm: máy đang đăng nhập bằng tài khoản đó bị đăng xuất, lần đăng nhập tới phải đổi mật khẩu
router.post('/users/:id/reset-password', adminOnly, (req, res) => {
  const users = read('users.json', []), u = users.find(x => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'Muốn đổi mật khẩu của chính bạn, dùng “Đổi mật khẩu” ở cuối thanh menu.' });
  const pw = tempPassword();
  u.password = hashPw(pw); u.mustChange = true; u.tv = (u.tv || 0) + 1;
  u.updatedAt = Date.now(); u.updatedBy = req.user.email;
  writeFile('users.json', users);
  res.json({ user: safeUser(u), tempPassword: pw });
});
router.delete('/users/:id', adminOnly, (req, res) => {
  const users = read('users.json', []), u = users.find(x => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'Không thể tự xóa tài khoản đang đăng nhập.' });
  if (u.role === 'admin' && adminCount(users) <= 1) return res.status(400).json({ error: 'Phải còn ít nhất một tài khoản admin.' });
  writeFile('users.json', users.filter(x => x.id !== u.id));
  res.json({ ok: true });
});

// ─── Products ───────────────────────────────────────────────────────────────
function seedProducts() {
  try { return JSON.parse(fs.readFileSync(SEED_PRODUCTS, 'utf8')); } catch { return []; }
}
function products() {
  const list = read('products.json', seedProducts());
  // dữ liệu cũ (v1) không có trường `cat` của Shop v3 → thay bằng bộ sản phẩm v3 (sản phẩm v3 luôn có `cat`, kể cả khi chưa có ảnh)
  if (list.length && !list.some(p => p.cat)) { const seed = seedProducts(); writeFile('products.json', seed); return seed; }
  return list;
}
// bỏ email người sửa (tài khoản đăng nhập admin / nhân viên) khỏi dữ liệu công khai
// "Tự thiết kế" đang tắt (Thiết lập → Bán hàng): trang web không thấy cấu hình thiết kế riêng / nhận custom qua tin nhắn
function publicProducts() {
  const cx = !!settings.all().shop.customOn;
  return products().filter(p => p.visible !== false).map(({ updatedBy, cost, ...p }) => (cx ? p : { ...p, custom: p.custom ? { ...p.custom, on: false } : p.custom, contactCustom: false }));
}
router.publicProducts = publicProducts;
// đường dẫn sản phẩm /shop/<slug>: slug tự đặt trong /admin, hoặc tự tạo từ tên (bỏ dấu)
const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const productSlug = p => p.slug || slugify(p.name) || p.id;
router.slugify = slugify;
router.productSlug = productSlug;

router.get('/products', (req, res) => { res.json(publicProducts()); });
// đổi địa chỉ cũ → mới (bộ chọn địa chỉ ở trang thanh toán): GET /address?type=old&old=<mã phường cũ> | ?type=new&ward=<mã phường mới>
router.get('/address', (req, res) => {
  const r = address.resolve(req.query.type === 'old' ? 'old' : 'new', req.query.ward, req.query.old);
  res.set('Cache-Control', 'public, max-age=86400');
  res.json(r ? { ok: true, ward: r.ward, province: r.province, wardCode: r.wardCode, oldText: r.oldText, newText: r.newText } : { ok: false });
});
router.get('/admin/products', staffOk, (req, res) => { res.json(req.user.role === 'admin' ? products() : products().map(({ cost, ...p }) => p)); });

const PRODUCT_FIELDS = ['name', 'nameEn', 'cat', 'guide', 'revImgs', 'revTexts', 'revVids', 'tiktok', 'price', 'old', 'img', 'box', 'images', 'video', 'howto', 'badge', 'rating', 'reviews', 'stock', 'sizes', 'colors', 'features', 'desc', 'full', 'seoTitle', 'seoDesc', 'slug', 'visible', 'custom', 'brand', 'contactCustom', 'contactNote', 'pos', 'cost', 'spec'];
const MEDIA_URL = /^(\/assets\/(uploads|media)\/[\w.-]+|https:\/\/[^\s"'<>]+)$/;
const COLOR_IMGS = 6;   // số ảnh tối đa cho mỗi màu
// chữ sản phẩm hiện thẳng trên trang (tên, size, màu, mô tả): bỏ < > và đổi " thành ” để không chèn được mã HTML
const plain = (v, max) => str(v, max).replace(/[<>]/g, '').replace(/"/g, '”');
function cleanProduct(body, base = {}) {
  const p = { ...base };
  for (const k of PRODUCT_FIELDS) if (body[k] !== undefined) p[k] = body[k];
  p.name = plain(p.name, 120) || 'Sản phẩm mới';
  p.nameEn = plain(p.nameEn, 120);
  p.brand = plain(p.brand, 40) || 'Dapper Combat';            // thương hiệu: Dapper Combat (tự sản xuất) · Dapper Dudes …
  const cats = settings.categoryIds();                      // danh mục sửa ở /admin → Danh mục sản phẩm
  p.cat = cats.includes(str(p.cat, 30)) ? str(p.cat, 30) : (cats.includes(base.cat) ? base.cat : cats[0]);
  p.price = int(p.price, 0, 1e9);
  p.old = p.old ? int(p.old, 0, 1e9) : null; if (!p.old || p.old <= p.price) delete p.old;
  p.stock = int(p.stock, 0, 1e6);
  // giá vốn bình quân (Kho hàng): không công khai ra trang web
  if (p.cost === '' || p.cost == null) delete p.cost; else p.cost = int(p.cost, 0, 1e9);
  p.reviews = int(p.reviews, 0, 1e6);
  p.rating = p.reviews ? Math.min(5, Math.max(0, Number(p.rating) || 0)) : 0; // chưa có đánh giá → không hiện sao
  p.sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes.map(s => plain(s, 20)).filter(Boolean) : ['One size'];
  // giá theo size: { "<size>": số tiền cộng thêm } — chỉ giữ size đang có (đổi tên size = ô mới); null = bỏ
  { const sa = sizeprice.clean(body.sizeAdd !== undefined ? body.sizeAdd : base.sizeAdd, p.sizes); if (sa) p.sizeAdd = sa; else delete p.sizeAdd; }
  // màu: [mã, mã màu HEX, tên tiếng Việt, tên tiếng Anh, ảnh đầu của màu?, [ảnh thêm của màu]?] — tên trống = dùng tên có sẵn theo mã (Đỏ, Đen…)
  p.colors = Array.isArray(p.colors) && p.colors.length ? p.colors.filter(c => Array.isArray(c) && c[0]).slice(0, 12).map(c => {
    const key = slugify(str(c[0], 30)).slice(0, 20) || 'mau', hex = /^#[0-9a-f]{6}$/i.test(str(c[1], 7)) ? str(c[1], 7) : '#141414';
    const vi = plain(c[2], 30), en = plain(c[3], 30);
    // ảnh riêng của màu (tùy chọn, tối đa 6): khách chọn màu ở trang chi tiết → chỉ hiện ảnh của màu đó
    const imgs = [...new Set([c[4]].concat(Array.isArray(c[5]) ? c[5] : []).map(u => str(u, 300)).filter(u => MEDIA_URL.test(u)))].slice(0, COLOR_IMGS);
    if (imgs.length > 1) return [key, hex, vi, en, imgs[0], imgs.slice(1)];
    if (imgs.length) return [key, hex, vi, en, imgs[0]];
    return vi || en ? [key, hex, vi, en] : [key, hex];
  }) : [['black', '#141414']];
  // mô tả: giữ xuống dòng (đoạn văn) — trang sản phẩm hiện đúng các đoạn
  const para = (v, max) => String(v == null ? '' : v).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max).replace(/[<>]/g, '').replace(/"/g, '”');
  for (const k of ['desc', 'full']) p[k] = { vi: para(p[k] && p[k].vi, 2000), en: para(p[k] && p[k].en, 2000) };
  // điểm nổi bật riêng của sản phẩm (trống = dùng 4 điểm chung ở mục Chữ trên trang)
  p.features = Array.isArray(p.features) ? p.features.slice(0, 8).map(f => ({ vi: plain(f && f.vi, 160), en: plain(f && f.en, 160) })).filter(f => f.vi) : [];
  // thông số kỹ thuật riêng của sản phẩm (ô trống = dùng thông số của danh mục); rows = dòng thêm tự đặt tên (SKU, chứng nhận…)
  {
    const sp = p.spec && typeof p.spec === 'object' ? p.spec : {}, pair = (o, m) => ({ vi: plain(o && o.vi, m), en: plain(o && o.en, m) });
    // chất liệu, bảo hành: cho xuống dòng (tối đa 1 dòng trống liền nhau)
    const ml = (s, m) => plain(s, m).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
    const pairML = (o, m) => ({ vi: ml(o && o.vi, m), en: ml(o && o.en, m) });
    const out = { material: pairML(sp.material, 400), origin: pair(sp.origin, 60), weight: plain(sp.weight, 40), warranty: pairML(sp.warranty, 300), brandNote: pair(sp.brandNote, 120),
      rows: (Array.isArray(sp.rows) ? sp.rows : []).slice(0, 12).map(r => ({ k: pair(r && r.k, 40), v: pair(r && r.v, 160) })).filter(r => r.k.vi && r.v.vi) };
    // tiếng Việt không đổi mà form không gửi tiếng Anh → giữ bản dịch cũ
    const old = base.spec || {}, keep = (n, o) => { if (n && !n.en && o && o.vi === n.vi) n.en = o.en || ''; };
    for (const k of ['material', 'origin', 'warranty', 'brandNote']) keep(out[k], old[k]);
    out.rows.forEach((r, i) => { const o = (old.rows || [])[i]; if (o) { keep(r.k, o.k); keep(r.v, o.v); } });
    if (!out.brandNote.vi) delete out.brandNote;
    if (out.material.vi || out.origin.vi || out.weight || out.warranty.vi || out.brandNote || out.rows.length) p.spec = out; else delete p.spec;
  }
  p.img = str(p.img, 300);
  if (p.img && !MEDIA_URL.test(p.img)) p.img = base.img && MEDIA_URL.test(base.img) ? base.img : '';
  // ảnh hộp: ô đầu tiên ở trang chi tiết, giữ nguyên dù khách chọn màu nào (ô thứ hai là ảnh chính)
  p.box = str(p.box, 300);
  if (p.box && !MEDIA_URL.test(p.box)) p.box = '';
  // ảnh phụ cho trang chi tiết (tối đa 12); nhãn trên ảnh: new = Mới, best = Bán chạy, none = không nhãn ("" = tự động; có giá gốc thì hiện % giảm)
  p.images = Array.isArray(p.images) ? p.images.map(u => str(u, 300)).filter(u => MEDIA_URL.test(u)).slice(0, 12) : [];
  // đánh giá từ khách hàng: tối đa 8 ảnh rời (bản cũ) + 30 link video TikTok (ảnh bìa, tên tài khoản tự lấy sau khi lưu)
  p.revImgs = Array.isArray(p.revImgs) ? [...new Set(p.revImgs.map(u => str(u, 300)).filter(u => /^\/assets\/(uploads|media)\/[\w.-]+\.(jpe?g|png|webp|gif|avif)$/i.test(u)))].slice(0, 8) : [];
  p.tiktok = require('../lib/clips').cleanLinks(p.tiktok, base.tiktok, 30);
  // video tải lên (file gốc — dùng cho video TikTok gắn affiliate, TikTok không cho phát ngoài TikTok): tối đa 30, kèm ảnh bìa tự chụp
  const VID = /^\/assets\/(uploads|media)\/[\w.-]+\.(mp4|webm)$/i, VID_IMG = /^\/assets\/(uploads|media)\/[\w.-]+\.(jpe?g|png|webp)$/i;
  const vids = [], seenV = new Set();
  const addV = v => {
    const src = str(typeof v === 'string' ? v : v && v.src, 300), poster = str(v && typeof v === 'object' ? v.poster : '', 300);
    if (!VID.test(src) || seenV.has(src) || vids.length >= 30) return;
    seenV.add(src); vids.push({ src, ...(VID_IMG.test(poster) ? { poster } : {}) });
  };
  (Array.isArray(p.revVids) ? p.revVids : []).forEach(addV);
  p.tiktok.filter(x => VID.test(x.src)).forEach(x => addV({ src: x.src, poster: x.poster })); // bản trước: video tải lên nằm chung ô link → chuyển sang mục riêng
  p.tiktok = p.tiktok.filter(x => !VID.test(x.src));
  p.revVids = vids;
  if (!p.revVids.length) delete p.revVids;
  // đánh giá của khách (tối đa 60): tên, sao 1–5, ngày, nội dung (giữ xuống dòng, bỏ thẻ HTML) + 1 ảnh của khách (ảnh đã tải lên web)
  const REV_IMG = /^\/assets\/(uploads|media)\/[\w.-]+\.(jpe?g|png|webp|gif|avif)$/i;
  p.revTexts = (Array.isArray(p.revTexts) ? p.revTexts : []).map(r => r && typeof r === 'object' ? {
    name: plain(r.name, 60),
    stars: Math.min(5, Math.max(1, Math.round(+r.stars) || 5)),
    text: (typeof r.text === 'string' ? r.text : '').replace(/\r\n?/g, '\n').replace(/[<>]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? { date: String(r.date) } : {}),
    ...(REV_IMG.test(String(r.img || '')) ? { img: String(r.img) } : {}),
  } : null).filter(r => r && r.text).slice(0, 60);
  if (!p.revTexts.length) delete p.revTexts;
  if (!p.revImgs.length) delete p.revImgs;
  if (!p.tiktok.length) delete p.tiktok;
  // video riêng (MP4 / WEBM) thay cho 2 video chung ở trang chi tiết
  p.video = str(p.video, 300);
  if (p.video && !(MEDIA_URL.test(p.video) && (/^https:/.test(p.video) || /\.(mp4|webm)$/i.test(p.video)))) p.video = '';
  // thứ tự hiển thị trên Shop / Trang chủ: số nhỏ đứng trước, trống = xếp sau cùng (theo thứ tự tạo)
  { const n = Number(p.pos); if (p.pos === '' || p.pos == null || !Number.isFinite(n) || n < 1) delete p.pos; else p.pos = Math.min(9999, Math.round(n)); }
  // custom qua tin nhắn (không mở trình tự thiết kế): trang chi tiết hiện khung liên hệ Zalo / Messenger / hotline
  if (p.contactCustom === true || p.contactCustom === 'true' || p.contactCustom === 1) p.contactCustom = true; else delete p.contactCustom;
  p.contactNote = { vi: plain(p.contactNote && p.contactNote.vi, 400), en: plain(p.contactNote && p.contactNote.en, 400) };
  if (!p.contactNote.vi && !p.contactNote.en) delete p.contactNote;
  // video hướng dẫn sử dụng: file MP4 / WEBM tải lên, hoặc link YouTube
  p.howto = str(p.howto, 300);
  if (p.howto && !(MEDIA_URL.test(p.howto) && (/\.(mp4|webm)$/i.test(p.howto) || /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/i.test(p.howto)))) p.howto = '';
  // SEO riêng (trống = tự lấy tên + mô tả) và đường dẫn tự đặt (trống = tự tạo từ tên)
  p.seoTitle = plain(p.seoTitle, 70);
  p.seoDesc = plain(p.seoDesc, 200);
  p.slug = slugify(str(p.slug, 80));
  if (p.slug === 'checkout') p.slug = '';
  p.badge = ['new', 'best', 'limited', 'none'].includes(p.badge) ? p.badge : '';
  // bảng size riêng của sản phẩm (trống = theo danh mục; tên có "groin" / "hạ bộ" thì trang sản phẩm tự dùng bảng Groin guard)
  if (settings.GUIDES.includes(p.guide)) p.guide = String(p.guide); else delete p.guide;
  p.visible = p.visible !== false;
  // khách tự thiết kế (lib/custom.js): null = bỏ
  if (p.custom === null) delete p.custom;
  else if (p.custom !== undefined) { const cx = custom.cleanConfig(p.custom); if (cx) p.custom = cx; else delete p.custom; }
  // tồn kho theo size × màu (không bắt buộc): { "<size>::<mã màu>": số } — có thì stock = tổng
  if (body.stockBy === null) delete p.stockBy;
  else {
    const by = cleanStockBy(body.stockBy !== undefined ? body.stockBy : base.stockBy, p);
    if (by) { p.stockBy = by; p.stock = sumBy(by); } else delete p.stockBy;
  }
  return p;
}
const VKEY = (size, color) => String(size) + '::' + String(color);
const sumBy = by => Object.values(by || {}).reduce((s, n) => s + (Number(n) || 0), 0);
// chỉ giữ các ô khớp size / màu hiện có của sản phẩm (đổi size / màu → ô mới = 0)
function cleanStockBy(raw, p) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const s of p.sizes) for (const c of p.colors) { const k = VKEY(s, c[0]); out[k] = int(raw[k], 0, 1e6, 0); }
  return out;
}
// tên biến thể để báo lỗi: "14oz, Đỏ" (bỏ phần size khi chỉ có One size, bỏ màu khi chỉ có 1 màu)
const COLOR_NAMES = { red: ['Đỏ', 'Red'], black: ['Đen', 'Black'], white: ['Trắng', 'White'], grey: ['Xám', 'Grey'], navy: ['Xanh navy', 'Navy'], orange: ['Cam', 'Orange'] };
function variantText(p, key, en) {
  const i = String(key).lastIndexOf('::'), size = String(key).slice(0, i), color = String(key).slice(i + 2);
  const c = (p.colors || []).find(x => x[0] === color) || [];
  const cn = (en ? c[3] || c[2] : c[2]) || (COLOR_NAMES[color] || [])[en ? 1 : 0] || color;
  const parts = [];
  if (size && !((p.sizes || []).length <= 1 && /^one size$/i.test(size))) parts.push(size);
  if (color && (p.colors || []).length > 1) parts.push(cn);
  return parts.length ? ' (' + parts.join(', ') + ')' : '';
}

// đường dẫn trùng với sản phẩm khác (kể cả đường dẫn cũ đang chuyển hướng) → báo lỗi
function slugTaken(list, p) {
  const s = productSlug(p);
  const other = list.find(x => x.id !== p.id && (productSlug(x) === s || x.id === s || (x.oldSlugs || []).includes(s)));
  return other ? `Đường dẫn "/shop/${s}" đang dùng cho sản phẩm "${other.name}" — đặt đường dẫn khác ở mục SEO.` : '';
}

// báo công cụ tìm kiếm (IndexNow → Bing / ChatGPT Search…) trang sản phẩm mới / vừa sửa; sản phẩm ẩn thì báo trang cũ để gỡ khỏi kết quả
function seoPing(p, before) {
  const urls = new Set(['/shop', '/llms.txt']);
  if (p) urls.add('/shop/' + productSlug(p));
  if (before && productSlug(before) !== (p && productSlug(p))) urls.add('/shop/' + productSlug(before));
  require('../lib/seo').ping([...urls]);
}
// video TikTok của sản phẩm: sau khi lưu, lấy mã video / ảnh bìa / tên tài khoản (oEmbed) rồi ghi lại — không bắt quản trị chờ mạng
function ttEnrichLater(id) {
  const p0 = products().find(x => x.id === id);
  if (!p0 || !Array.isArray(p0.tiktok) || p0.tiktok.every(x => (x.tt && x.poster) || !/tiktok\.com/i.test(x.src || ''))) return;
  const key = JSON.stringify(p0.tiktok.map(x => x.src));
  require('../lib/clips').enrichLinks(p0.tiktok).then(list => {
    const all = products(), i = all.findIndex(x => x.id === id);
    if (i < 0 || JSON.stringify((all[i].tiktok || []).map(x => x.src)) !== key) return; // đã sửa tiếp trong lúc chờ → bỏ
    all[i] = { ...all[i], tiktok: list };
    writeFile('products.json', all);
  }).catch(() => {});
}
// sau khi khởi động: lấy ảnh bìa còn thiếu cho video TikTok của các sản phẩm
router.ttEnrichAll = () => products().forEach(p => ttEnrichLater(p.id));
router.post('/products', staffOk, (req, res) => {
  const list = products();
  const b = { ...(req.body || {}) };
  delete b.stockWas; delete b.stockByWas;
  const p = cleanProduct(b);
  p.id = genId('p');
  p.createdAt = p.updatedAt = Date.now(); p.updatedBy = req.user.email;
  const taken = slugTaken(list, p);
  if (taken) return res.status(400).json({ error: taken });
  list.push(p);
  writeFile('products.json', list);
  ttEnrichLater(p.id);
  translate.queue('product', productEnRefs(p));
  seoPing(p);
  res.status(201).json(p);
});

// nhân bản sản phẩm (/admin → sửa sản phẩm → Nhân bản): giữ giá, danh mục, size, màu, mô tả, thông số, điểm nổi bật, câu hỏi…
// bản sao ĐANG ẨN, tồn kho 0, không chép đánh giá / video của khách, không chép tiêu đề & mô tả Google (tránh trùng); ảnh chỉ chép khi chọn
router.post('/products/:id/copy', staffOk, (req, res) => {
  const list = products(), src = list.find(x => x.id === req.params.id);
  if (!src) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
  const b = req.body || {}, n = Math.min(10, Math.max(1, Math.round(Number(b.count)) || 1)), withImg = b.images === true;
  const base = JSON.parse(JSON.stringify(src));
  for (const k of ['id', 'slug', 'oldSlugs', 'createdAt', 'updatedAt', 'updatedBy', 'seoTitle', 'seoDesc', 'nameEn', 'revTexts', 'revImgs', 'revVids', 'tiktok', 'cost', 'stockBy']) delete base[k];
  Object.assign(base, { rating: 0, reviews: 0, stock: 0, visible: false });
  if (!withImg) {
    for (const k of ['img', 'box', 'images', 'video']) delete base[k];
    if (Array.isArray(base.colors)) base.colors = base.colors.map(c => (Array.isArray(c) ? c.slice(0, 4) : c));
  }
  if (src.stockBy && typeof src.stockBy === 'object') base.stockBy = Object.fromEntries(Object.keys(src.stockBy).map(k => [k, 0]));
  const made = [];
  for (let i = 1, k = 1; i <= n; i++) {
    let name; do { name = (src.name + ' (bản sao ' + k + ')').slice(0, 120); k++; } while (list.some(x => x.name === name));
    const p = cleanProduct({ ...base, name });
    p.id = genId('p'); p.createdAt = p.updatedAt = Date.now(); p.updatedBy = req.user.email;
    for (let j = 2; slugTaken(list, p) && j < 50; j++) p.slug = slugify(name) + '-' + j;
    list.push(p); made.push(p);
  }
  writeFile('products.json', list);
  for (const p of made) translate.queue('product', productEnRefs(p));
  res.status(201).json(made);
});

/* ─── Tiếng Anh của sản phẩm: AI tự dịch (lib/translate.js) ─────────────────── */
// các cặp chữ của 1 sản phẩm: [ref, lấy tiếng Việt, đọc / ghi tiếng Anh]
function productPairs(p) {
  const out = [[p.id + '|name', p.name, () => p.nameEn, v => { p.nameEn = v; }]];
  for (const k of ['desc', 'full']) if (p[k]) out.push([p.id + '|' + k, p[k].vi, () => p[k].en, v => { p[k].en = v; }]);
  (p.features || []).forEach((f, i) => out.push([p.id + '|feat|' + i, f.vi, () => f.en, v => { f.en = v; }]));
  const sp = p.spec;
  if (sp) {
    for (const k of ['material', 'origin', 'warranty', 'brandNote']) if (sp[k]) out.push([p.id + '|spec|' + k, sp[k].vi, () => sp[k].en, v => { sp[k].en = v; }]);
    (sp.rows || []).forEach((r, i) => { out.push([p.id + '|spec|k' + i, r.k.vi, () => r.k.en, v => { r.k.en = v; }]); out.push([p.id + '|spec|v' + i, r.v.vi, () => r.v.en, v => { r.v.en = v; }]); });
  }
  return out;
}
const productEnRefs = p => productPairs(p).filter(([, vi, en]) => vi && !en()).map(([ref]) => ref);
// đổi tiếng Việt mà tiếng Anh giữ nguyên → xóa bản tiếng Anh cũ (dịch lại nền)
function staleProductEn(old, p) {
  const prev = new Map(productPairs(old).map(([ref, vi, en]) => [ref, { vi, en: en() }]));
  for (const [ref, vi, en, set] of productPairs(p)) { const o = prev.get(ref); if (o && o.vi !== vi && o.en === en()) set(''); }
}
translate.register('product', {
  collect(refs) {
    const want = refs && new Set(refs), out = [];
    for (const p of products()) for (const [ref, vi, en] of productPairs(p)) if (vi && !en() && (!want || want.has(ref))) out.push({ ref, vi });
    return out;
  },
  apply(results) {
    const list = products(), by = new Map(results.map(r => [r.ref, r]));
    let n = 0;
    for (const p of list) for (const [ref, vi, en, set] of productPairs(p)) { const r = by.get(ref); if (r && r.vi === vi && !en()) { set(str(r.en, ref.endsWith('|name') ? 120 : 2000)); n++; } }
    if (n) writeFile('products.json', list);
  },
});

router.put('/products/:id', staffOk, (req, res) => {
  const list = products();
  const i = list.findIndex(p => p.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Product not found' });
  const wasP = { ...list[i] };
  const b = { ...(req.body || {}) };
  // tồn kho không đổi trong form (stockWas = số lúc mở form) → giữ số hiện tại, tránh "trả lại" hàng của đơn vừa đặt trong lúc đang sửa
  if (b.stockWas !== undefined && Number(b.stockWas) === Number(b.stock)) delete b.stock;
  // tồn kho theo size / màu: ô nào không đổi so với lúc mở form → giữ số hiện tại của ô đó
  const curBy = list[i].stockBy;
  if (b.stockBy && typeof b.stockBy === 'object' && b.stockByWas && typeof b.stockByWas === 'object' && curBy) {
    b.stockBy = { ...b.stockBy };
    for (const k of Object.keys(b.stockBy)) if (b.stockByWas[k] !== undefined && Number(b.stockByWas[k]) === Number(b.stockBy[k]) && curBy[k] !== undefined) b.stockBy[k] = curBy[k];
  }
  delete b.stockWas; delete b.stockByWas; delete b.oldSlugs; delete b.createdAt; delete b.updatedAt; delete b.updatedBy;
  const before = productSlug(list[i]);
  const p = { ...cleanProduct(b, list[i]), id: req.params.id, updatedAt: Date.now(), updatedBy: req.user.email };
  const taken = slugTaken(list, p);
  if (taken) return res.status(400).json({ error: taken });
  // đổi tên / đổi đường dẫn → giữ đường dẫn cũ để link đã chia sẻ vẫn mở được (chuyển hướng 301)
  const now = productSlug(p);
  p.oldSlugs = (list[i].oldSlugs || []).concat(before !== now ? [before] : []).filter((s, k, a) => s !== now && a.indexOf(s) === k).slice(-10);
  if (!p.oldSlugs.length) delete p.oldSlugs;
  staleProductEn(list[i], p);
  list[i] = p;
  writeFile('products.json', list);
  ttEnrichLater(req.params.id);
  translate.queue('product', productEnRefs(p));
  seoPing(list[i], wasP);
  res.json(list[i]);
});

router.delete('/products/:id', adminOnly, (req, res) => {
  const gone = products().find(p => p.id === req.params.id);
  writeFile('products.json', products().filter(p => p.id !== req.params.id));
  if (gone) seoPing(null, gone);
  res.json({ ok: true });
});

// ảnh sản phẩm tải lên từ trang quản trị (data URL → file trong /assets/uploads)
router.post('/uploads', staffOk, (req, res) => {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body || {}).dataUrl || ''));
  if (!m) return res.status(400).json({ error: 'Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) return res.status(413).json({ error: 'Ảnh tối đa 8MB' });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  res.status(201).json({ url: '/assets/uploads/' + name });
});

// logo khách tải lên khi tự thiết kế sản phẩm (trang Shop, không cần đăng nhập): PNG / JPG / WEBP ≤ 4MB, kiểm tra chữ ký đầu file
router.post('/custom/logo', limit('cxlogo', 20), (req, res) => {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body || {}).dataUrl || ''));
  if (!m) return res.status(400).json({ error: msg(req, 'Logo cần là ảnh PNG, JPG hoặc WEBP.', 'The logo must be a PNG, JPG or WEBP image.') });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) return res.status(413).json({ error: msg(req, 'Logo tối đa 4MB.', 'The logo must be 4MB or smaller.') });
  const sig = buf.slice(0, 12), ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const ok = ext === 'png' ? sig.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) : ext === 'jpg' ? sig[0] === 0xff && sig[1] === 0xd8 : sig.slice(0, 4).toString('latin1') === 'RIFF' && sig.slice(8, 12).toString('latin1') === 'WEBP';
  if (!ok) return res.status(400).json({ error: msg(req, 'File logo bị lỗi hoặc không đúng định dạng.', 'The logo file is damaged or not a supported image.') });
  const dir = path.join(UPLOAD_DIR, 'custom');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.' + ext;
  fs.writeFileSync(path.join(dir, name), buf);
  res.status(201).json({ url: '/assets/uploads/custom/' + name });
});
// cấu hình mặc định khi chủ shop bật "Cho khách tự thiết kế" cho một sản phẩm
router.get('/custom/defaults', staffOk, (req, res) => res.json({ config: custom.defaults(String(req.query.template || 'groin')), defs: custom.publicDefs() }));

// ảnh/video tải lên dạng nhị phân (dùng cho mục Hình ảnh & video trong quản trị)
const UPLOAD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'model/gltf-binary': 'glb' };
// phông chữ tự tải (mục Phông chữ): kiểm tra chữ ký đầu file
const FONT_TYPES = { 'font/woff2': ['woff2', 'wOF2'], 'font/woff': ['woff', 'wOFF'], 'font/ttf': ['ttf', '\0\x01\0\0'], 'font/otf': ['otf', 'OTTO'] };
router.post('/uploads/file', staffOk, express.raw({ type: () => true, limit: '80mb' }), (req, res) => {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const font = FONT_TYPES[type];
  const ext = UPLOAD_TYPES[type] || (font && font[0]);
  if (!ext) return res.status(400).json({ error: 'Chỉ nhận ảnh JPG, PNG, WEBP, GIF, video MP4, WEBM hoặc phông WOFF2, WOFF, TTF, OTF' });
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'File trống' });
  if (font && (buf.length > 5 * 1024 * 1024 || !(buf.slice(0, 4).toString('latin1') === font[1] || (ext === 'ttf' && buf.slice(0, 4).toString('latin1') === 'true')))) return res.status(400).json({ error: 'File phông chữ không hợp lệ (tối đa 5MB)' });
  if (ext === 'glb' && buf.slice(0, 4).toString('latin1') !== 'glTF') return res.status(400).json({ error: 'File 3D cần đúng định dạng .glb (glTF binary)' });
  if (ext === 'glb' && buf.length > 40 * 1024 * 1024) return res.status(413).json({ error: 'File 3D tối đa 40MB — giảm số đa giác / nén texture rồi xuất lại' });
  if (ext !== 'mp4' && ext !== 'webm' && ext !== 'glb' && buf.length > 10 * 1024 * 1024) return res.status(413).json({ error: 'Ảnh tối đa 10MB' });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  res.status(201).json({ url: '/assets/uploads/' + name, size: buf.length, type });
});

// ─── Thiết lập kinh doanh (phí giao, mã giảm giá, học phí, lịch tập, thương hiệu, thông báo) ───
// nhân viên chỉ nhận phần cần cho việc hằng ngày (danh mục, phí giao, học phí…) — không có mẫu tin, tài khoản gửi tin, mã giảm giá
router.get('/settings', staffOk, (req, res) => res.json(req.user.role === 'admin' ? settings.forAdmin() : settings.forStaff()));
router.put('/settings', adminOnly, (req, res) => {
  const b = req.body || {};
  // không xóa danh mục còn sản phẩm
  if (b.shop && Array.isArray(b.shop.categories)) {
    const keep = new Set(b.shop.categories.map(c => String((c && c.id) || '').toLowerCase()));
    const used = {};
    for (const p of products()) if (!keep.has(p.cat)) used[p.cat] = (used[p.cat] || 0) + 1;
    const ids = Object.keys(used).filter(id => settings.categoryIds().includes(id));
    if (ids.length) {
      const name = id => ((settings.all().shop.categories.find(c => c.id === id) || {}).name || {}).vi || id;
      return res.status(400).json({ error: ids.map(id => `Danh mục "${name(id)}" đang có ${used[id]} sản phẩm`).join('; ') + ' — chuyển các sản phẩm đó sang danh mục khác (mục Sản phẩm) rồi mới xóa được.' });
    }
  }
  // mã giảm giá không được trùng mã CTV (khách nhập chung một ô)
  if (b.shop && Array.isArray(b.shop.promos)) {
    const taken = new Set(ctv.get().codes.map(c => c.code));
    const dup = b.shop.promos.map(p => String((p && p.code) || '').trim().toUpperCase()).find(c => taken.has(c));
    if (dup) return res.status(400).json({ error: `Mã giảm giá ${dup} trùng với mã của một cộng tác viên (mục Mã CTV) — đặt mã khác.` });
  }
  res.json(settings.update(b));
});

// ─── Mã cộng tác viên (CTV): chỉ admin (có STK, hoa hồng) ───────────────────
// GET → cấu hình + số liệu từng mã (đơn, hoa hồng chờ / đủ điều kiện / đã chi); PUT lưu cả cấu hình; POST …/payout ghi đã chi hoa hồng
const ctvView = () => { const cfg = ctv.get(); return { ...cfg, stats: ctv.stats(read('orders.json', []), cfg), today: ctv.today() }; };
router.get('/admin/ctv', adminOnly, (req, res) => res.json(ctvView()));
router.put('/admin/ctv', adminOnly, (req, res) => {
  const r = ctv.save(req.body || {}, settings.all().shop.promos.map(p => p.code));
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(ctvView());
});
router.post('/admin/ctv/:id/payout', adminOnly, (req, res) => {
  const cfg = ctv.get(), c = cfg.codes.find(x => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Không tìm thấy mã CTV — tải lại trang.' });
  const orders = read('orders.json', []);
  const r = ctv.payout(orders, c.id, cfg, req.user.email, str((req.body || {}).note, 200));
  if (!r.count) return res.status(400).json({ error: 'Mã ' + c.code + ' chưa có đơn nào đủ điều kiện chi hoa hồng.' });
  writeFile('orders.json', orders);
  res.json({ ...r, ...ctvView() });
});

// ─── Nội dung trang (chữ, ảnh/video, màu, liên hệ) ─────────────────────────
const cms = require('../lib/cms');
router.get('/cms/catalog', adminOnly, (req, res) => res.json(cms.catalog()));
router.get('/cms', adminOnly, (req, res) => res.json(cms.data()));
router.put('/cms', adminOnly, (req, res) => res.json(cms.update(req.body || {})));
router.post('/cms/capture', adminOnly, (req, res) => res.json(cms.mergeCapture(req.body || {})));

// ─── Trang phụ (chính sách, giới thiệu…): /trang/<slug> ─────────────────────
const pages = require('../lib/pages');
const pageErr = (res, fn) => { try { return fn(); } catch (e) { return res.status(400).json({ error: e.message }); } };
router.get('/pages', adminOnly, (req, res) => res.json(pages.all()));
// Câu chuyện Founders
// combo mua kèm: trang web đọc combo đang chạy; quản trị sửa cả danh sách
router.get('/bundles', (req, res) => { res.set('Cache-Control', 'public, max-age=60'); res.json(require('../lib/bundles').live()); });
router.get('/admin/bundles', staffOk, (req, res) => res.json({ ...require('../lib/bundles').get(), today: require('../lib/bundles').today() }));
router.put('/admin/bundles', staffOk, (req, res) => res.json(require('../lib/bundles').save(req.body || {})));
// clip đánh giá dọc (kiểu TikTok): trang web đọc /clips?home=1 hoặc /clips?product=ID; quản trị sửa cả danh sách
router.get('/clips', (req, res) => { res.set('Cache-Control', 'public, max-age=60'); res.json(require('../lib/clips').list({ home: req.query.home === '1', product: String(req.query.product || '').slice(0, 40) })); });
router.get('/admin/clips', staffOk, (req, res) => res.json(require('../lib/clips').get()));
router.put('/admin/clips', staffOk, async (req, res) => { try { res.json(await require('../lib/clips').save(req.body || {})); } catch (e) { res.status(500).json({ error: 'Không lưu được: ' + e.message }); } });
router.post('/admin/clips/preview', staffOk, async (req, res) => { const o = await require('../lib/clips').preview(String((req.body || {}).src || '')); if (!o) return res.status(400).json({ error: 'Link chưa đúng — dán link video TikTok (tiktok.com/@ten/video/… hoặc vm.tiktok.com/…) hoặc tải file MP4.' }); res.json(o); });
router.post('/admin/clips/reset', staffOk, (req, res) => res.json(require('../lib/clips').reset()));
router.get('/founders', adminOnly, (req, res) => res.json(require('../lib/founders').get()));
router.put('/founders', adminOnly, (req, res) => res.json(require('../lib/founders').save(req.body || {})));
router.post('/founders/reset', adminOnly, (req, res) => res.json(require('../lib/founders').reset()));
// trang Hợp tác với chúng tôi (/hop-tac): ảnh, liên hệ, bảng so sánh
router.get('/admin/partner', adminOnly, (req, res) => res.json(require('../lib/partner').get()));
router.put('/admin/partner', adminOnly, (req, res) => { const d = require('../lib/partner').save(req.body); return d.error ? res.status(400).json(d) : res.json(d); });
router.post('/admin/partner/reset', adminOnly, (req, res) => res.json(require('../lib/partner').reset()));
const pagePing = (...slugs) => require('../lib/seo').ping(slugs.filter(Boolean).flatMap(s => ['/trang/' + s, '/kien-thuc/' + s]).concat('/llms.txt', '/kien-thuc'));
router.post('/pages', adminOnly, (req, res) => pageErr(res, () => { const p = pages.create(req.body || {}); if (p.published) pagePing(p.slug); return res.status(201).json(p); }));
router.put('/pages/:id', adminOnly, (req, res) => pageErr(res, () => { const old = pages.all().find(x => x.id === req.params.id); const p = pages.update(req.params.id, req.body || {}); if (p) pagePing(p.slug, old && old.slug !== p.slug && old.slug); return p ? res.json(p) : res.status(404).json({ error: 'Not found' }); }));
router.delete('/pages/:id', adminOnly, (req, res) => (pages.remove(req.params.id) ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' })));
// xem trước bản nháp: trả về HTML đã dựng (trang quản trị mở trong cửa sổ mới)
router.post('/pages/preview', adminOnly, (req, res) => pageErr(res, () => {
  const b = req.body || {}, p = { slug: 'xem-truoc', title: { vi: String((b.title || {}).vi || 'Xem trước'), en: String((b.title || {}).en || '') }, desc: { vi: '', en: '' },
    body: { vi: pages.cleanHtml((b.body || {}).vi), en: pages.cleanHtml((b.body || {}).en) }, cover: /^(\/assets\/|https:\/\/)/.test(String(b.cover || '')) ? String(b.cover) : '' };
  res.json({ html: cms.transform('trang/xem-truoc.html', pages.render(p)) });
}));

// ─── Orders ─────────────────────────────────────────────────────────────────
// Giá, phí giao và mã giảm giá tính lại ở server (trùng logic trang Shop) — không tin số tiền gửi từ trình duyệt.
function shopRules() {
  const sh = settings.all().shop;
  return { freeShip: sh.freeShip, fee: sh.shipFee, express: sh.expressFee, expressOn: sh.expressEnabled, expressHcmOnly: sh.expressHcmOnly !== false,
    byRegion: !!sh.shipByRegion, regionFees: sh.regionFees || [], now: { ...settings.DEFAULTS.shop.now, ...(sh.now || {}) } };
}
// phí giao tiêu chuẩn: theo khu vực của tỉnh nhận hàng (nếu bật), tỉnh lạ → mức cao nhất; tắt → một mức cho cả nước
function stdFee(R, city) {
  if (!R.byRegion) return R.fee;
  const r = address.region(city), fees = R.regionFees.length === 4 ? R.regionFees : [R.fee, R.fee, R.fee, R.fee];
  return r === null ? Math.max(...fees) : fees[r];
}
// cách thanh toán trên web: bank / momo / zalopay = quét cùng mã VietQR (SePay tự xác nhận); vnpay = thẻ; installment = trả góp (VNPay)
// đơn nhân viên tạo thêm: cash = tiền mặt (mua tại phòng tập / nhận hàng trả tiền mặt)
const PAY = ['bank', 'momo', 'zalopay', 'cod', 'vnpay', 'installment'];
const QR_PAY = ['bank', 'momo', 'zalopay'];
const STAFF_PAY = PAY.concat('cash');
const ORDER_STATUS = ['new', 'confirmed', 'shipping', 'done', 'cancelled'];
// giao hỏa tốc chỉ trong TP.HCM (Thiết lập → Bán hàng); trang Shop dùng đúng phép thử này (DC.isHcm)
const isHcm = c => /ho\s*chi\s*minh|hcm|sai\s*gon/i.test(String(c || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd'));

/* ─── Mã giảm giá: hạn dùng, số lượt, đơn tối thiểu ──────────────────────────
   Mỗi mã (Thiết lập → Bán hàng): expires "YYYY-MM-DD" (dùng được hết ngày đó, giờ Việt Nam), maxUses (0 = không giới hạn),
   minOrder (tạm tính tối thiểu, 0 = không). Số lượt đã dùng lưu ở data/promo-usage.json: +1 khi có đơn dùng mã, −1 khi đơn bị hủy. */
const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const moneyVi = n => Math.round(n || 0).toLocaleString('vi-VN'), moneyEn = n => Math.round(n || 0).toLocaleString('en-US');
// subtotal = null khi chưa biết tạm tính (trang Shop chưa gửi) → bỏ qua kiểm tra đơn tối thiểu
function promoCheck(code, subtotal, req) {
  const L = (vi, en) => msg(req, vi, en);
  const p = code && settings.all().shop.promos.find(x => x.code === code && x.active);
  if (!p) {
    // mã cộng tác viên (/admin → Mã CTV): khách giảm theo từng sản phẩm, CTV nhận hoa hồng — tính ở priceOrder
    const c = code && ctv.find(code);
    if (!c) return { none: true };
    if (!c.cfg.on || !c.code.on) return { error: L('Mã CTV này đang tạm ngưng — vui lòng liên hệ Dapper', 'This partner code is paused — please contact Dapper') };
    return { ctv: c };
  }
  if (p.expires && vnToday() > p.expires) return { error: L('Mã giảm giá đã hết hạn', 'This code has expired') };
  if (p.maxUses && settings.promoUsed(code) >= p.maxUses) return { error: L('Mã giảm giá đã hết lượt sử dụng', 'This code has been fully redeemed') };
  if (subtotal != null && p.minOrder && subtotal < p.minOrder) return { error: L(`Đơn tối thiểu ${moneyVi(p.minOrder)}đ để dùng mã này`, `Minimum order ${moneyEn(p.minOrder)}đ for this code`) };
  return { rule: p, promo: p.type === 'pct' ? { pct: p.value / 100 } : p.type === 'fixed' ? { fix: p.value } : { freeship: true } };
}
// đếm lượt dùng mã theo đơn (promoCounted = đơn đang được tính 1 lượt)
function promoCount(o, d) {
  if (!o.promo) return;
  if (d > 0 && !o.promoCounted) { settings.bumpPromo(o.promo, 1); o.promoCounted = true; }
  else if (d < 0 && o.promoCounted) { settings.bumpPromo(o.promo, -1); o.promoCounted = false; }
}

// mã giảm giá không gửi sẵn cho trình duyệt: trang Shop hỏi server khi khách bấm Áp dụng
// body: { code, lang, subtotal? } — gửi kèm subtotal (tạm tính) để kiểm tra đơn tối thiểu ngay khi áp mã
router.post('/promo', limit('promo', 30), (req, res) => {
  const b = req.body || {}, code = str(b.code, 30).toUpperCase();
  const sub = b.subtotal !== undefined && b.subtotal !== null && b.subtotal !== '' ? int(b.subtotal, 0, 1e10) : null;
  const r = promoCheck(code, sub, req);
  if (r.none) return res.status(404).json({ error: msg(req, 'Mã không hợp lệ hoặc đã hết hạn', 'Invalid or expired code') });
  if (r.error) return res.status(422).json({ error: r.error, code });
  // mã CTV: số tiền khách được giảm cho 1 cái theo từng sản phẩm (không gửi hoa hồng ra trình duyệt)
  if (r.ctv) {
    const am = ctv.amounts(r.ctv.cfg, r.ctv.code), off = {};
    for (const [id, a] of Object.entries(am.map)) if (a.off) off[id] = a.off;
    return res.json({ code: r.ctv.code.code, ctv: { off, ...(am.freeship ? { freeship: true } : {}) } });
  }
  res.json({ code, ...r.promo, ...(r.rule.minOrder ? { minOrder: r.rule.minOrder } : {}), ...(r.rule.expires ? { expires: r.rule.expires } : {}) });
});

/* ─── Tồn kho theo dòng hàng (có / không chia theo size × màu) ──────────────── */
// số lượng theo sản phẩm: { id: { total, by: { "<size>::<màu>": n } } }
function needOf(items) {
  const m = {};
  for (const it of items || []) {
    if (!it || !it.id || it.custom) continue;   // thiết kế riêng: làm theo đơn, không lấy từ kho
    const e = m[it.id] = m[it.id] || { total: 0, by: {} };
    const q = Number(it.qty) || 0, k = VKEY(it.size, it.color);
    e.total += q; e.by[k] = (e.by[k] || 0) + q;
  }
  return m;
}
// chênh lệch a − b (số cần trừ thêm khỏi kho; âm = trả về kho)
function needDiff(a, b) {
  const out = {};
  for (const id of new Set(Object.keys(a).concat(Object.keys(b)))) {
    const x = a[id] || { total: 0, by: {} }, y = b[id] || { total: 0, by: {} }, by = {};
    for (const k of new Set(Object.keys(x.by).concat(Object.keys(y.by)))) { const d = (x.by[k] || 0) - (y.by[k] || 0); if (d) by[k] = d; }
    if (x.total - y.total || Object.keys(by).length) out[id] = { total: x.total - y.total, by };
  }
  return out;
}
// thiếu hàng cho phần cần trừ thêm (số dương) → [{ p, key, have, need }]
function shortages(catalog, need) {
  const out = [];
  for (const p of catalog) {
    const n = need[p.id]; if (!n) continue;
    if (p.stockBy) { for (const [k, q] of Object.entries(n.by)) if (q > 0 && q > (p.stockBy[k] || 0)) out.push({ p, key: k, have: p.stockBy[k] || 0, need: q }); }
    else if (n.total > 0 && n.total > p.stock) out.push({ p, key: '', have: p.stock, need: n.total });
  }
  return out;
}
const shortText = (list, word = 'cần') => list.map(s => `"${s.p.name}"${s.key ? variantText(s.p, s.key) : ''} ${word} ${s.need}, kho còn ${s.have}`).join('; ');
// trừ (sign = −1) / trả (sign = +1) kho theo need; ô biến thể không còn (đã đổi size / màu) thì bỏ qua
function applyNeed(need, sign, catalog = products()) {
  for (const p of catalog) {
    const n = need[p.id]; if (!n) continue;
    if (p.stockBy) {
      for (const [k, q] of Object.entries(n.by)) if (p.stockBy[k] !== undefined) p.stockBy[k] = Math.max(0, p.stockBy[k] + sign * q);
      p.stock = sumBy(p.stockBy);
    } else p.stock = Math.max(0, p.stock + sign * n.total);
  }
  writeFile('products.json', catalog);
}

// giá vốn chụp lúc bán: { costs: { id: giá vốn 1 cái }, cogs: tổng giá vốn } — báo cáo lãi lỗ dùng số này (giá vốn đổi về sau không ảnh hưởng đơn cũ)
function costOf(items, catalog = products(), old = {}) {
  const costs = {}; let cogs = 0;
  for (const it of items || []) {
    if (!it || !it.id || it.custom) continue;
    const p = catalog.find(x => x.id === it.id);
    const c = old[it.id] != null ? Number(old[it.id]) : Number(p && p.cost) || 0;
    costs[it.id] = c; cogs += c * (Number(it.qty) || 0);
  }
  return { costs, cogs };
}

function priceOrder(body, req) {
  const L = (vi, en) => msg(req, vi, en), en = msg(req, '', 'en') === 'en';
  const catalog = products();
  const items = [];
  for (const it of (Array.isArray(body.items) ? body.items.slice(0, 40) : [])) {
    if (!it || typeof it !== 'object') continue;
    const p = catalog.find(x => x.id === it.id && x.visible !== false);
    if (!p) return { error: L('Một sản phẩm trong giỏ không còn bán. Vui lòng tải lại trang.', 'An item in your cart is no longer available. Please reload the page.') };
    const qty = int(it.qty, 1, 50, 1);
    const size = p.sizes.includes(it.size) ? it.size : p.sizes[0];
    // thiết kế riêng: máy chủ kiểm tra từng lựa chọn + tự tính phụ phí theo cấu hình sản phẩm (không tin giá trình duyệt gửi)
    if (it.custom) {
      if (!settings.all().shop.customOn) return { error: L('Tính năng tự thiết kế đang tạm ngưng — vui lòng chọn mẫu có sẵn', 'Custom design is paused — please choose a standard item') };
      const cx = custom.priceSpec(p.custom, it.custom);
      if (cx.error) return { error: L(cx.error[0], cx.error[1]) };
      const ref = 'cx-' + crypto.createHash('sha1').update(JSON.stringify(cx.spec)).digest('hex').slice(0, 10);
      const base = sizeprice.sizePrice(p, size), price = base + cx.fee;
      items.push({ id: p.id, name: p.name, img: p.img, size, color: ref, colorName: 'Thiết kế riêng', qty: Math.min(qty, 20), price, line: price * Math.min(qty, 20),
        custom: { spec: cx.spec, lines: cx.lines, fee: cx.fee, base, lead: (p.custom.lead || {}).vi || '' } });
      continue;
    }
    const pc = p.colors.find(c => c[0] === it.color) || p.colors[0], color = pc[0];
    const same = items.find(x => x.id === p.id && x.size === size && x.color === color && !x.custom);
    // dòng trùng gộp lại — vẫn tối đa 50 cái mỗi loại (không để một đơn ảo giữ hết tồn kho)
    if (same) { same.qty = Math.min(50, same.qty + qty); same.line = same.qty * same.price; continue; }
    // tên màu tự đặt (nếu có) lưu kèm đơn — đơn cũ vẫn đọc đúng khi sau này đổi màu sản phẩm
    // giá theo size (Quản trị → Giá theo size): máy chủ tự tính, không tin giá trình duyệt gửi
    const price = sizeprice.sizePrice(p, size);
    items.push({ id: p.id, name: p.name, img: p.img, size, color, ...(pc[2] ? { colorName: pc[2] } : {}), qty, price, line: price * qty });
  }
  if (!items.length) return { error: L('Giỏ hàng trống', 'Your cart is empty') };
  // hết hàng: theo từng size / màu nếu sản phẩm chia tồn kho theo biến thể
  const short = shortages(catalog, needOf(items))[0];
  if (short) {
    const p = short.p, nm = en ? p.nameEn || p.name : p.name, v = short.key ? variantText(p, short.key, en) : '';
    return { error: short.have > 0 ? L(`"${p.name}"${v} chỉ còn ${short.have} sản phẩm`, `Only ${short.have} left of "${nm}"${v}`) : L(`"${p.name}"${v} đã hết hàng`, `"${nm}"${v} is sold out`), code: 409 };
  }
  const subtotal = items.reduce((s, x) => s + x.line, 0);
  const R = shopRules();
  const promoCode = str(body.promo, 30).toUpperCase();
  const pc = promoCheck(promoCode, subtotal, req);
  if (pc.error) return { error: pc.error, code: 422, promoError: true };
  const promo = pc.promo || null;
  // mã CTV: giảm theo từng sản phẩm + ghi hoa hồng; không cộng với combo mua kèm
  const cv = pc.ctv ? ctvPrice(pc.ctv, items, body.customer, catalog, req) : null;
  if (cv && cv.error) return { error: cv.error, code: 422, promoError: true };
  // combo mua kèm (Quản trị → Combo mua kèm): tự nhận từ giỏ, máy chủ tính lại; mã giảm giá áp trên phần còn lại
  const bd = cv ? { amount: 0, list: [] } : require('../lib/bundles').priceLines(items), after = Math.max(0, subtotal - bd.amount);
  const promoDisc = cv ? cv.discount : !promo ? 0 : promo.pct ? Math.round(after * promo.pct) : promo.fix ? Math.min(promo.fix, after) : 0;
  const discount = bd.amount + promoDisc;
  // giao ngay (Lalamove): chỉ TP.HCM (nếu bật) và chỉ trong khung giờ nhận đơn; phí đồng giá — không cộng phí tiêu chuẩn
  const city = body.customer && body.customer.city;
  if (body.ship === 'exp' && R.expressOn && R.expressHcmOnly && !isHcm(city))
    return { error: L('Giao ngay chỉ áp dụng trong TP.HCM — bạn vui lòng chọn giao tiêu chuẩn', 'Same-day delivery is only available in Ho Chi Minh City — please choose standard delivery') };
  if (body.ship === 'exp' && R.expressOn && !settings.nowOpen(R.now, Date.now(), 15))
    return { error: L(`Giao ngay nhận đơn từ ${R.now.from} đến ${R.now.to} — bạn vui lòng chọn giao tiêu chuẩn`, `Same-day delivery takes orders from ${R.now.from} to ${R.now.to} — please choose standard delivery`) };
  const ship = body.ship === 'exp' && R.expressOn ? 'exp' : 'std';
  const free = !!(promo && promo.freeship) || !!(cv && cv.freeship) || subtotal >= R.freeShip;
  const shipping = ship === 'exp' ? (R.now.freeOk && free ? 0 : R.express) : (free ? 0 : stdFee(R, city));
  return { items, subtotal, discount, shipping, ship, promo: promo ? promoCode : '', total: Math.max(0, subtotal - discount) + shipping,
    ...(cv ? { ctv: cv.ctv } : {}),
    ...(bd.amount ? { bundleDiscount: bd.amount, bundles: bd.list.map(x => ({ id: x.id, name: x.name.vi, sets: x.sets, amount: x.amount })) } : {}) };
}
// mã CTV trên đơn web: c = { cfg, code } (ctv.find). Chặn giỏ không có sản phẩm áp dụng, vượt giới hạn mỗi khách.
// CTV dùng mã cho đơn của chính mình: theo nút bật / tắt cfg.selfOk (/admin → Mã CTV). Bật: giảm + hoa hồng như mọi đơn, vẫn tính vào giới hạn mỗi khách,
// nhưng mỗi CTV chỉ được cfg.selfMax đơn như vậy (mặc định 1 lần duy nhất; 0 = không giới hạn; đơn hủy / xóa không tính).
// → { error } hoặc { discount, freeship, ctv: bản ghi lưu kèm đơn (mã, tên CTV, hoa hồng, số tiền từng sản phẩm, deal đang chạy) }
// Mã CTV không ghi vào o.promo → không hiện trên email / phiếu xác nhận của khách.
function ctvPrice(c, items, customer, catalog, req) {
  const L = (vi, en) => msg(req, vi, en), cfg = c.cfg, code = c.code;
  customer = customer && typeof customer === 'object' ? customer : {};
  if (ctv.selfOrder(code, customer)) {
    if (!cfg.selfOk) return { error: L('Mã CTV không áp dụng cho đơn của chính cộng tác viên (trùng SĐT / địa chỉ của CTV).', 'Partner codes cannot be used on the partner’s own orders.') };
    if (cfg.selfMax && ctv.selfCount(code, read('orders.json', [])) >= cfg.selfMax) {
      return { error: L(`Mã CTV chỉ dùng cho đơn của chính cộng tác viên được ${cfg.selfMax} lần (trùng SĐT / địa chỉ của CTV) — mã ${code.code} đã dùng đủ. Đơn này đặt theo giá trên web.`,
        `Partner code ${code.code} can be used on the partner’s own orders only ${cfg.selfMax} time(s), and that has been used.`) };
    }
  }
  const am = ctv.amounts(cfg, code);
  const r = ctv.apply(am, items.filter(x => !x.custom).map(x => ({ id: x.id, qty: x.qty, price: x.price })));
  if (!Object.keys(r.lines).length) return { error: L(`Giỏ hàng chưa có sản phẩm áp dụng mã CTV ${code.code}.`, `No item in your cart qualifies for partner code ${code.code}.`) };
  // giới hạn tính theo LOẠI sản phẩm (phần tên trước " · " đầu tiên: mọi "DD Kuki · …" tính chung), không theo danh mục Shop
  // — đúng chính sách "tối đa 2 Kuki, 2 hàm bảo hộ răng, 2 áo"; sản phẩm đã xóa (đơn cũ) tính riêng theo mã
  const catOf = id => { const p = catalog.find(x => x.id === id); return p ? ctv.kind(p.name).toLowerCase() || 'sp-' + id : 'sp-' + id; };
  const over = ctv.overLimit(cfg, customer, items, r.lines, catOf, read('orders.json', []));
  if (over) {
    const nm = ctv.kind((catalog.find(p => catOf(p.id) === over.cat) || {}).name || '');
    return { error: L(`Mã CTV: mỗi khách mua tối đa ${cfg.maxPerCat} sản phẩm “${nm}” trong ${cfg.days} ngày (khách này đã mua ${over.past}, đơn này thêm ${over.cur}).`,
      `Partner code: max ${cfg.maxPerCat} “${nm}” items per customer within ${cfg.days} days.`) };
  }
  return { discount: r.discount, freeship: am.freeship,
    ctv: { id: code.id, code: code.code, name: code.name, comm: r.comm, lines: r.lines, ...(am.deals.length ? { deals: am.deals } : {}) } };
}

router.post('/orders', limit('order', 10), async (req, res) => {
  const b = req.body || {};
  const c = b.customer || {};
  const customer = {
    name: str(c.name, 80), phone: str(c.phone, 20), email: str(c.email, 120),
    address: str(c.address, 200), ward: str(c.ward, 80), city: str(c.city, 80), note: str(c.note, 500),
  };
  const bad = (vi, en) => res.status(400).json({ error: msg(req, vi, en) });
  // bộ chọn địa chỉ (mới / cũ) gửi mã phường → máy chủ tự điền phường + tỉnh mới, giữ chữ địa chỉ cũ khách chọn
  const ad = address.applyToCustomer(customer, c);
  if (!ad.ok) return bad('Địa chỉ chưa đúng, vui lòng chọn lại tỉnh / phường', 'Address not recognised, please pick your province / ward again');
  if (ad.used && b.customer && typeof b.customer === 'object') b.customer.city = customer.city;   // hỏa tốc TP.HCM xét theo tỉnh mới
  if (customer.name.length < 2) return bad('Vui lòng nhập họ tên', 'Please enter your name');
  if (!phoneOk(customer.phone)) return bad('Số điện thoại chưa đúng', 'Please enter a valid phone number');
  if (customer.email && !EMAIL_RE.test(customer.email)) return bad('Email chưa đúng định dạng', 'Please enter a valid email');
  if (customer.address.length < 5 || customer.city.length < 2) return bad('Vui lòng nhập đủ địa chỉ nhận hàng', 'Please enter your full delivery address');
  // trang thanh toán theo /admin → Thiết lập → Bán hàng
  const ck = settings.all().shop.checkout;
  if (ck.email === 'required' && !customer.email) return bad('Vui lòng nhập email', 'Please enter your email');
  if (ck.ward === 'required' && customer.ward.length < 2) return bad('Vui lòng nhập phường / xã', 'Please enter your ward');
  if (ck.note === 'required' && customer.note.length < 2) return bad('Vui lòng nhập ghi chú cho đơn hàng', 'Please add an order note');
  // thẻ (VNPay) / trả góp: chỉ khi cổng đã cài ở /admin → Thanh toán online
  const online = payments.online();
  if (!PAY.includes(b.pay)) return bad('Vui lòng chọn cách thanh toán', 'Please choose a payment method');
  if (b.pay === 'vnpay' && !online.vnpay) return bad('Thanh toán bằng thẻ đang tạm ngưng, vui lòng chọn cách khác', 'Card payment is unavailable, please choose another method');
  if (b.pay === 'installment' && !online.installment) return bad('Trả góp đang tạm ngưng, vui lòng chọn cách khác', 'Installments are unavailable, please choose another method');
  if (ck.pay[b.pay] === false) return bad('Phương thức thanh toán này đang tạm ngưng, vui lòng chọn cách khác', 'This payment method is unavailable, please choose another');
  const priced = priceOrder(b, req);
  if (priced.error) return res.status(priced.code || 400).json({ error: priced.error, ...(priced.promoError ? { promoError: true } : {}) });
  if (b.pay === 'installment' && priced.total < online.installmentMin)
    return bad(`Trả góp áp dụng cho đơn từ ${moneyVi(online.installmentMin)}đ — vui lòng chọn cách khác`, `Installments are available for orders from ${moneyEn(online.installmentMin)}đ — please choose another method`);

  const orders = read('orders.json', []);
  // yêu cầu xuất hóa đơn VAT (tùy chọn): cá nhân / công ty (công ty bắt buộc MST 10 hoặc 13 số)
  let invoice = null;
  if (b.invoice && typeof b.invoice === 'object' && b.invoice.want) {
    const iv = b.invoice, type = iv.type === 'company' ? 'company' : 'personal';
    invoice = { type, name: str(iv.name, 160) || customer.name, tax: str(iv.tax, 20).replace(/[^\d-]/g, ''), addr: str(iv.addr, 250), email: str(iv.email, 120) || customer.email, status: 'pending', number: '' };
    if (type === 'company') {
      if (invoice.name.length < 3) return bad('Nhập tên công ty để xuất hóa đơn', 'Please enter the company name for the invoice');
      if (!/^\d{10}(-?\d{3})?$/.test(invoice.tax)) return bad('Mã số thuế gồm 10 hoặc 13 chữ số', 'Tax code must have 10 or 13 digits');
      if (invoice.addr.length < 5) return bad('Nhập địa chỉ công ty (theo đăng ký thuế)', 'Please enter the company address');
    }
    if (invoice.email && !EMAIL_RE.test(invoice.email)) return bad('Email nhận hóa đơn chưa đúng', 'Invoice email is not valid');
    if (!invoice.email) return bad('Nhập email để nhận hóa đơn điện tử', 'Please enter an email to receive the e-invoice');
  }
  // giá đã gồm VAT → tách tiền VAT trong tổng (tiền hàng sau giảm + phí giao)
  const vatRate = settings.vatRate(), vat = Math.round(priced.total * vatRate / (100 + vatRate));
  const order = {
    id: genId('ord'), code: makeCode('#DC-', 6, orders), createdAt: Date.now(), status: 'new',
    customer, pay: b.pay, lang: b.lang === 'en' ? 'en' : 'vi', vatRate, vat, ...(invoice ? { invoice } : {}),
    // khách tick ô đồng ý Chính sách bảo mật (Luật Bảo vệ dữ liệu cá nhân) → lưu thời điểm làm bằng chứng
    ...(b.consent === true ? { consentAt: Date.now() } : {}),
    ...priced, adminNote: '', history: [{ at: Date.now(), status: 'new' }], confirm: newConfirm(), stockReturned: false,
  };
  Object.assign(order, costOf(order.items));
  // COD có đặt cọc (Thiết lập → Bán hàng → Trang thanh toán): khách chuyển trước deposit, còn lại trả khi nhận hàng
  if (order.pay === 'cod') {
    const dep = settings.codDepositOf(order.total);
    if (dep > 0) { order.deposit = dep; order.depositPct = settings.all().shop.checkout.codDeposit.pct; }
  }
  // trừ tồn kho (theo size / màu nếu sản phẩm chia tồn kho theo biến thể) + đếm lượt dùng mã giảm giá
  applyNeed(needOf(order.items), -1);
  promoCount(order, +1);
  orders.unshift(order);
  writeFile('orders.json', orders);
  // đơn có mã CTV: tin báo chủ shop thêm dòng mã + hoa hồng (email khách không có)
  notify.order(order, r => setConfirm('orders.json', order.id, { email: r }),
    order.ctv ? ['Mã CTV: ' + order.ctv.code + ' · ' + order.ctv.name + ' · hoa hồng ' + moneyVi(order.ctv.comm) + '₫'] : null);
  const out = { id: order.id, code: order.code, total: order.total, subtotal: order.subtotal, discount: order.discount, bundleDiscount: order.bundleDiscount || 0, shipping: order.shipping, slip: slipRef(order),
    createdAt: order.createdAt, payNote: settings.payNoteFor(order.code, !!order.deposit), ...(order.deposit ? { deposit: order.deposit, depositPct: order.depositPct } : {}) };
  // thẻ: trả link để trang chuyển khách sang VNPay (lỗi thì khách thanh toán lại từ phiếu xác nhận)
  // trả góp: trang mở bảng chọn ngân hàng / kỳ hạn (GET /pay/installment/options) rồi mới sang VNPay
  if (order.pay === 'vnpay') {
    try { out.payUrl = await startPay(req, { x: order, file: 'orders.json', type: 'order' }, 'vnpay', order.lang); }
    catch (e) { out.payError = e.message; console.warn('[thanh toán vnpay]', e.message); }
  }
  if (order.pay === 'installment') out.installment = true;
  res.status(201).json(out);
});

/* ─── Xác nhận cho khách: email + phiếu xác nhận tải về ───────────────────── */
// confirm = { token (khóa mở phiếu), email: { status: pending | off | none | nosmtp | sent | failed, at, to, error }, slip: { views, downloads, firstAt, lastAt } }
function newConfirm() { return { token: crypto.randomBytes(12).toString('hex'), email: { status: 'pending' }, slip: { views: 0, downloads: 0 } }; }
const slipRef = e => ({ code: String(e.code).replace(/^#/, ''), k: e.confirm.token });
function setConfirm(file, id, patch) {
  const list = read(file, []), x = list.find(e => e.id === id);
  if (!x) return null;
  x.confirm = x.confirm || newConfirm();
  if (patch.email) x.confirm.email = patch.email;
  if (patch.slip) x.confirm.slip = { ...x.confirm.slip, ...patch.slip };
  writeFile(file, list);
  return x;
}

// ─── Course registrations (trang Khóa học) ──────────────────────────────────
const REG_STATUS = ['new', 'contacted', 'paid', 'enrolled', 'cancelled'];
router.post('/registrations', limit('reg', 10), (req, res) => {
  const b = req.body || {};
  const reg = {
    name: str(b.name, 80), phone: str(b.phone, 20), email: str(b.email, 120),
    program: str(b.program, 20), programName: str(b.programName, 120), detail: str(b.detail, 200),
    pkg: str(b.pkg, 10), opt: str(b.opt, 10), pay: str(b.pay, 20), payName: str(b.payName, 80),
    total: int(b.total, 0, 1e9), due: int(b.due, 0, 1e9), date: str(b.date, 20), note: str(b.note, 500),
    lang: b.lang === 'en' ? 'en' : 'vi',
    ...(b.consent === true ? { consentAt: Date.now() } : {}),
  };
  const bad = (vi, en) => res.status(400).json({ error: msg(req, vi, en) });
  if (reg.name.length < 2) return bad('Vui lòng nhập họ tên', 'Please enter your name');
  if (!phoneOk(reg.phone)) return bad('Số điện thoại chưa đúng', 'Please enter a valid phone number');
  if (reg.email && !EMAIL_RE.test(reg.email)) return bad('Email chưa đúng định dạng', 'Please enter a valid email');
  if (!reg.program) return bad('Chưa chọn chương trình', 'Please choose a program');
  const fee = settings.all().course;
  const gt = (fee.gtPackages || []).find(k => String(k.months) === reg.pkg);   // gói Group Training theo số tháng
  const totals = { found: fee.foundPrice, gt: gt ? gt.price : 0, hssv: fee.hssvMonth * fee.hssvMonths, mem: fee.memMonth, pt: 0, trial: 0, coach: fee.careerPriceCoach, fighter: fee.careerPriceFighter };
  // số tiền luôn tính ở máy chủ: chương trình lạ (vd "Coach" viết hoa, "__proto__") → từ chối, không lấy số tiền trình duyệt gửi lên
  if (!Object.prototype.hasOwnProperty.call(totals, reg.program)) return bad('Chương trình không hợp lệ', 'Unknown program');
  {
    reg.total = totals[reg.program];
    const career = reg.program === 'coach' || reg.program === 'fighter';
    reg.due = !reg.total ? 0 : reg.pay === 'full' ? reg.total : reg.pay !== 'deposit' ? 0
      : career ? Math.min(fee.careerDeposit || 0, reg.total) : reg.program === 'found' ? fee.foundDeposit : 0;
  }
  const list = read('registrations.json', []);
  const entry = { id: genId('reg'), code: makeCode('#DC-REG-', 5, list), createdAt: Date.now(), status: 'new', ...reg, adminNote: '', confirm: newConfirm() };
  list.unshift(entry);
  writeFile('registrations.json', list);
  notify.registration(entry, r => setConfirm('registrations.json', entry.id, { email: r }));
  res.status(201).json({ id: entry.id, code: entry.code, slip: slipRef(entry) });
});

/* phiếu xác nhận (công khai, cần đúng khóa k): dữ liệu để vẽ phiếu, ảnh QR chuyển khoản, đếm lượt tải */
const BANKS = require('../lib/cms').banks;
function bySlip(code, k) {
  const c = '#' + String(code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  for (const [file, type] of [['orders.json', 'order'], ['registrations.json', 'registration']]) {
    const x = read(file, []).find(e => e.code === c);
    // so khóa theo byte: khóa có ký tự lạ (é…) dài hơn 24 byte → không khớp, thay vì làm timingSafeEqual ném lỗi
    const a = Buffer.from(String(k || '').padEnd(24).slice(0, 24)), t = x && x.confirm ? Buffer.from(String(x.confirm.token)) : null;
    if (t && k && a.length === t.length && crypto.timingSafeEqual(a, t)) return { x, file, type };
  }
  return null;
}
// tài khoản nhận tiền (/admin → Thanh toán) + số tiền cần chuyển của đơn / đăng ký
function payInfo(type, x) {
  const p = cms.data().payment || {};
  if (x.paid) return null; // đã nhận tiền → không cần mã QR chuyển khoản
  const amount = type === 'order' && !QR_PAY.includes(x.pay) && !depositDue(x) ? 0 : owed(type, x);
  if (!amount || !p.bankBin || !p.bankAccount) return null;
  // wallet: khách chọn MoMo / ZaloPay → phiếu hướng dẫn quét mã bằng app ví (vẫn chuyển vào tài khoản ngân hàng)
  return { bank: (BANKS.find(b => b[0] === p.bankBin) || [])[1] || '', bin: p.bankBin, acc: p.bankAccount, holder: p.bankHolder || '', amount,
    note: type === 'order' ? settings.payNoteFor(x.code, depositDue(x)) : String(x.code).replace(/[^A-Za-z0-9]/g, ''), ...(depositDue(x) ? { deposit: true } : {}),
    ...(type === 'order' && (x.pay === 'momo' || x.pay === 'zalopay') ? { wallet: x.pay } : {}) };
}
router.get('/slip/:code', limit('slip', 60), (req, res) => {
  const f = bySlip(req.params.code, req.query.k);
  if (!f) return res.status(404).json({ error: msg(req, 'Không tìm thấy phiếu', 'Confirmation not found') });
  const { x, type } = f;
  if (req.query.view) setConfirm(f.file, x.id, { slip: { views: (x.confirm.slip.views || 0) + 1, viewedAt: Date.now() } });
  const pay = payInfo(type, x);
  const base = { type, code: x.code, createdAt: x.createdAt, lang: x.lang, status: x.status, pay: pay ? { ...pay, qr: true } : null, paid: !!x.paid,
    online: onlineFor(type, x), payments: (x.payments || []).map(p => ({ provider: p.provider, amount: p.amount, at: p.at })),
    paidAt: x.paidAt || null, paidAmount: x.paid ? x.paidAmount || null : null,
    ...(x.deposit ? { deposit: x.deposit, depositPct: x.depositPct || null, depositPaid: !!x.depositPaid, depositPaidAt: x.depositPaidAt || null } : {}) };
  if (type === 'order') return res.json({ ...base, customer: x.customer, items: x.items, subtotal: x.subtotal, discount: x.discount, shipping: x.shipping, total: x.total, payMethod: x.pay, ship: x.ship, promo: x.promo || '',
    carrier: x.carrier || '', trackingCode: x.trackingCode || '', vatRate: x.vatRate != null ? x.vatRate : 8,
    invoice: x.invoice ? { type: x.invoice.type, name: x.invoice.name, tax: x.invoice.tax, email: x.invoice.email, status: x.invoice.status } : null });
  res.json({ ...base, customer: { name: x.name, phone: x.phone, email: x.email, note: x.note }, program: x.programName || x.program, detail: x.detail, total: x.total, due: x.due, payName: x.payName, date: x.date });
});
// ảnh VietQR qua server (img.vietqr.io không cho trình duyệt vẽ lại vào ảnh phiếu)
// Đường chính: /api/slip/<mã>/qr/<khóa> — khóa nằm trong đường dẫn, không có đuôi .png: CDN của Hostinger coi đường dẫn
// đuôi .png là file tĩnh và bỏ phần ?k=… trước khi chuyển vào máy chủ → phiếu báo 404, mất mã QR.
// Giữ /qr.png?k=… cho link cũ (chạy được khi không qua CDN).
const qrCache = new Map();
const slipQr = async (req, res, k) => {
  const f = bySlip(req.params.code, k), p = f && payInfo(f.type, f.x);
  if (!p) return res.status(404).end();
  const url = `https://img.vietqr.io/image/${encodeURIComponent(p.bin)}-${encodeURIComponent(p.acc)}-compact2.png?amount=${p.amount}&addInfo=${encodeURIComponent(p.note)}&accountName=${encodeURIComponent(p.holder)}`;
  try {
    let hit = qrCache.get(url);
    if (!hit) {
      const r = await fetch(url);
      if (!r.ok) throw new Error('VietQR ' + r.status);
      // VietQR có thể trả SVG dù đường dẫn / header ghi png → xem nội dung để gửi đúng loại ảnh
      const buf = Buffer.from(await r.arrayBuffer());
      const type = /^\s*(<\?xml|<svg)/.test(buf.slice(0, 100).toString('utf8')) ? 'image/svg+xml' : 'image/png';
      hit = { type, buf };
      if (qrCache.size > 200) qrCache.clear();
      qrCache.set(url, hit);
    }
    res.type(hit.type).setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:"); // ảnh từ bên ngoài: không cho chạy mã
    res.send(hit.buf);
  } catch (e) { res.status(502).end(); }
};
router.get('/slip/:code/qr/:k', limit('slipqr', 30), (req, res) => slipQr(req, res, req.params.k));
router.get('/slip/:code/qr.png', limit('slipqr', 30), (req, res) => slipQr(req, res, req.query.k));
router.post('/slip/:code/download', limit('slipdl', 30), (req, res) => {
  const f = bySlip(req.params.code, (req.body || {}).k);
  if (!f) return res.status(404).json({ error: 'Không tìm thấy phiếu' });
  const s = f.x.confirm.slip || {}, now = Date.now();
  setConfirm(f.file, f.x.id, { slip: { downloads: (s.downloads || 0) + 1, firstAt: s.firstAt || now, lastAt: now } });
  res.json({ ok: true });
});
/* ─── Thanh toán online: SePay (tự xác nhận chuyển khoản — cả khi khách quét mã bằng MoMo / ZaloPay), VNPay thẻ, VNPay trả góp — lib/payments.js ─── */
const payments = require('../lib/payments');
const KIND_OF = { order: 'orders', registration: 'registrations' };
const alnum = code => String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();   // #DC-871627 → DC871627 (nội dung chuyển khoản / mã giao dịch)
const siteBase = req => ((settings.all().notify || {}).siteUrl || process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
// tìm đơn / đăng ký theo mã viết liền (DC871627, DCREG12345)
function byAlnum(code) {
  const c = alnum(code);
  if (!c) return null;
  for (const [file, type] of [['orders.json', 'order'], ['registrations.json', 'registration']]) {
    const x = read(file, []).find(e => alnum(e.code) === c);
    if (x) return { x, file, type };
  }
  return null;
}
// mã giao dịch gửi sang cổng: <mã đơn>T<thời gian> (mỗi lần bấm thanh toán là một mã mới — cổng không nhận trùng)
// mã đơn (DC123456 / DCREG12345) không có chữ T; phần thời gian sau T chỉ gồm chữ số
const refCode = ref => { const s = String(ref || ''), i = s.indexOf('T'); return i > 0 ? s.slice(0, i) : ''; };
const newRef = code => code + 'T' + Date.now();
// còn phải trả bao nhiêu (0 = đã trả / đã hủy / không cần trả trước): trừ các khoản cổng / SePay đã báo về (khách chuyển thiếu → chỉ đòi phần còn lại)
// đăng ký chỉ tính số cần trả trước (due) — chọn "tư vấn trước" / "trả tại phòng tập" thì không đòi trả online
// COD có cọc: đang chờ tiền cọc (chưa nhận đủ, đơn chưa thanh toán xong)
const depositDue = x => !!(x && x.pay === 'cod' && x.deposit > 0 && !x.depositPaid && !x.paid && x.status !== 'cancelled');
const owed = (type, x) => {
  if (x.paid || x.status === 'cancelled') return 0;
  // COD: trả online chỉ phần cọc; nhận cọc rồi thì phần còn lại thu khi giao
  if (type === 'order' && x.pay === 'cod') return depositDue(x) ? Math.max(0, x.deposit - (x.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0)) : 0;
  const due = type === 'order' ? Number(x.total) || 0 : Number(x.due) || 0;
  return Math.max(0, due - (x.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0));
};
// cổng khách còn dùng được cho đơn / đăng ký này (thẻ VNPay; trả góp khi số tiền đủ mức tối thiểu) — theo cả bật / tắt ở Thiết lập → Bán hàng
function onlineFor(type, x) {
  const o = payments.online(), ck = settings.all().shop.checkout.pay, due = owed(type, x);
  if (!due) return [];
  return [o.vnpay && 'vnpay', o.installment && due >= o.installmentMin && 'installment'].filter(p => p && ck[p] !== false);
}
// tạo link thanh toán thẻ ở cổng VNPay → url (lỗi thì ném, lời nhắn theo ngôn ngữ khách)
async function startPay(req, f, provider, lang) {
  const L = (vi, en) => (lang === 'en' ? en : vi);
  if (provider !== 'vnpay' || !payments.online().vnpay) throw new Error(L('Cổng thanh toán này đang tắt', 'This payment method is unavailable'));
  const amount = owed(f.type, f.x);
  if (!amount) throw new Error(f.x.paid ? L('Đơn này đã thanh toán', 'This order is already paid') : L('Không có khoản nào cần thanh toán', 'Nothing to pay'));
  const code = alnum(f.x.code), ref = newRef(code), base = siteBase(req);
  const list = read(f.file, []), x = list.find(e => e.id === f.x.id);
  x.payAttempts = (x.payAttempts || []).concat({ provider, ref, amount, at: Date.now() }).slice(-10);
  writeFile(f.file, list);
  return payments.vnpayUrl({ ref, amount, info: 'Thanh toan ' + code, ip: req.ip, returnUrl: base + '/api/pay/vnpay/return', lang });
}
// giao dịch đã xử lý (cổng / SePay gửi lại nhiều lần) — data/pay-events.json
function seenEvent(key) {
  const list = read('pay-events.json', []);
  if (list.includes(key)) return true;
  writeFile('pay-events.json', [key].concat(list).slice(0, 5000));
  return false;
}
// ghi nhận tiền về: { provider, ref?, code?, amount, txn } → 'paid' | 'already' | 'partial' | 'notfound' | 'amount' | 'dup'
function confirmPay({ provider, ref, code, amount, txn }) {
  const f = byAlnum(ref ? refCode(ref) : code);
  if (!f) return 'notfound';
  const list = read(f.file, []), x = list.find(e => e.id === f.x.id), kind = KIND_OF[f.type];
  if (ref) {
    const att = (x.payAttempts || []).find(a => a.ref === ref);
    if (!att) return 'notfound';
    if (Math.round(att.amount) !== Math.round(amount)) return 'amount';
  }
  if (txn && seenEvent(provider + ':' + txn)) return 'dup';
  const NAME = { sepay: 'Chuyển khoản (tự xác nhận)', vnpay: 'VNPay', installment: 'VNPay trả góp' };
  x.payments = (x.payments || []).concat({ provider, amount, at: Date.now(), txn: String(txn || '').slice(0, 60) });
  let result;
  if (x.paid) {
    result = 'already';
    x.history = (x.history || []).concat({ at: Date.now(), by: 'Tự động · ' + NAME[provider], note: 'Nhận thêm ' + vnd(amount) + ' sau khi đơn đã thanh toán — kiểm tra hoàn tiền nếu khách trả 2 lần' });
  } else {
    const got = x.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0), due = dueOf(kind, x);
    if (kind === 'orders' && depositDue(x) && got >= x.deposit && got < due) {
      // COD: đã nhận đủ tiền cọc → giữ đơn ở trạng thái chưa thanh toán xong (còn thu khi giao)
      x.depositPaid = true; x.depositPaidAt = Date.now();
      x.history = (x.history || []).concat({ at: Date.now(), by: 'Tự động · ' + NAME[provider], note: 'Đã nhận cọc ' + vnd(got) + ' — còn thu khi giao ' + vnd(due - got) + (txn ? ' · mã GD ' + txn : '') });
      result = 'deposit';
    } else if (got >= due) { markPaid(kind, x, 'Tự động · ' + NAME[provider], got, NAME[provider] + (txn ? ' · mã GD ' + txn : '')); result = 'paid'; }
    else { x.history = (x.history || []).concat({ at: Date.now(), by: 'Tự động · ' + NAME[provider], note: 'Nhận ' + vnd(amount) + ' — còn thiếu ' + vnd(due - got) }); result = 'partial'; }
  }
  writeFile(f.file, list);
  notify.paid(f.type, x, { provider: NAME[provider], amount, txn, result });
  return result;
}
const slipBack = (f, state) => `/phieu/${String(f.x.code).replace(/^#/, '')}?k=${f.x.confirm ? f.x.confirm.token : ''}&pay=${state}`;

// khách bấm "Thanh toán bằng thẻ (VNPay)" ở phiếu xác nhận
router.post('/pay/vnpay/create', limit('paycreate', 20), async (req, res) => {
  const b = req.body || {}, lang = b.lang === 'en' ? 'en' : 'vi';
  const f = bySlip(b.code, b.k);
  if (!f) return res.status(404).json({ error: msg(req, 'Không tìm thấy phiếu', 'Confirmation not found') });
  try { res.json({ url: await startPay(req, f, 'vnpay', lang) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

/* trả góp (VNPay): khách chọn ngân hàng → loại thẻ → kỳ hạn ở trang web, server khởi tạo giao dịch, trình duyệt POST sang VNPay.
   VNPay cần email, địa chỉ, tỉnh / thành của khách — thiếu (khách không nhập email, đăng ký khóa học không có địa chỉ) thì hỏi thêm ở bảng chọn */
const ispCustomer = f => (f.type === 'order'
  ? { name: f.x.customer.name, phone: f.x.customer.phone, email: f.x.customer.email || '', address: [f.x.customer.address, f.x.customer.ward].filter(Boolean).join(', '), city: f.x.customer.city || '' }
  : { name: f.x.name, phone: f.x.phone, email: f.x.email || '', address: f.x.ispAddress || '', city: f.x.ispCity || '' });
const ispNeed = cu => ['email', 'address', 'city'].filter(k => !cu[k]);
// kiểm tra trước khi hỏi VNPay → lời báo (theo ngôn ngữ khách) hoặc null
function ispBlock(f, L) {
  const o = payments.online(), due = owed(f.type, f.x);
  if (!o.installment || settings.all().shop.checkout.pay.installment === false) return L('Trả góp đang tạm ngưng, vui lòng chọn cách thanh toán khác', 'Installments are unavailable, please choose another payment method');
  if (!due) return f.x.paid ? L('Đơn này đã thanh toán', 'This order is already paid') : L('Không có khoản nào cần thanh toán', 'Nothing to pay');
  if (due < o.installmentMin) return L(`Trả góp áp dụng cho khoản từ ${moneyVi(o.installmentMin)}đ`, `Installments are available from ${moneyEn(o.installmentMin)}đ`);
  return null;
}
// GET /pay/installment/options?code=&k= → { amount, banks: [{ code, name, logo, schemes: [{ scheme, logo, terms: [{ n, monthly, total, fee }] }] }], need: ['email'…] }
router.get('/pay/installment/options', limit('ispopt', 30), async (req, res) => {
  const f = bySlip(req.query.code, req.query.k), L = (vi, en) => msg(req, vi, en);
  if (!f) return res.status(404).json({ error: L('Không tìm thấy phiếu', 'Confirmation not found') });
  const block = ispBlock(f, L);
  if (block) return res.status(400).json({ error: block });
  const amount = owed(f.type, f.x);
  try { res.json({ amount, banks: await payments.installmentOptions(amount), need: ispNeed(ispCustomer(f)) }); }
  catch (e) {
    console.warn('[trả góp VNPay] bảng trả góp:', e.message);
    res.status(502).json({ error: L('Chưa lấy được danh sách ngân hàng trả góp, vui lòng thử lại sau ít phút.', "Couldn't load installment options, please try again in a few minutes.") });
  }
});
// POST /pay/installment/create { code, k, issuer, scheme, term, email?, address?, city?, lang } → { action, fields } (trình duyệt POST form sang VNPay)
router.post('/pay/installment/create', limit('paycreate', 20), async (req, res) => {
  const b = req.body || {}, lang = b.lang === 'en' ? 'en' : 'vi', L = (vi, en) => (lang === 'en' ? en : vi);
  const f = bySlip(b.code, b.k);
  if (!f) return res.status(404).json({ error: L('Không tìm thấy phiếu', 'Confirmation not found') });
  const block = ispBlock(f, L);
  if (block) return res.status(400).json({ error: block });
  const issuer = str(b.issuer, 20).toUpperCase(), scheme = str(b.scheme, 20).toUpperCase(), term = int(b.term, 0, 99, 0);
  if (!/^[A-Z0-9_]{2,20}$/.test(issuer) || !/^[A-Z0-9_]{2,20}$/.test(scheme) || !payments.TERMS.includes(term))
    return res.status(400).json({ error: L('Vui lòng chọn ngân hàng, loại thẻ và kỳ hạn trả góp', 'Please choose a bank, card type and term') });
  // thông tin VNPay cần mà đơn / đăng ký chưa có
  const cu = ispCustomer(f), add = {};
  for (const k of ispNeed(cu)) add[k] = str(b[k], k === 'email' ? 120 : k === 'address' ? 200 : 80);
  if (add.email !== undefined && !EMAIL_RE.test(add.email)) return res.status(400).json({ error: L('Vui lòng nhập email đúng định dạng', 'Please enter a valid email') });
  if (add.address !== undefined && add.address.length < 5) return res.status(400).json({ error: L('Vui lòng nhập địa chỉ', 'Please enter your address') });
  if (add.city !== undefined && add.city.length < 2) return res.status(400).json({ error: L('Vui lòng nhập tỉnh / thành phố', 'Please enter your city / province') });
  Object.assign(cu, add);
  const amount = owed(f.type, f.x), code = alnum(f.x.code), ref = newRef(code), base = siteBase(req);
  let r;
  try {
    r = await payments.installmentInit({ ref, amount, info: 'Thanh toan tra gop ' + code, issuer, scheme, term, customer: cu, ip: req.ip, ua: req.get('user-agent'),
      returnUrl: base + '/api/pay/installment/return', cancelUrl: base + slipBack(f, 'cancel'), lang });
  } catch (e) {
    console.warn('[trả góp VNPay] khởi tạo', ref, e.message);
    return res.status(502).json({ error: L('Chưa tạo được giao dịch trả góp, vui lòng thử lại hoặc chọn ngân hàng / kỳ hạn khác.', "Couldn't start the installment payment, please try again or choose another bank / term.") });
  }
  // lưu lần thanh toán (IPN đối chiếu số tiền theo mã giao dịch) + thông tin khách vừa bổ sung
  const list = read(f.file, []), x = list.find(e => e.id === f.x.id);
  x.payAttempts = (x.payAttempts || []).concat({ provider: 'installment', ref, amount, at: Date.now(), isp: r.txnId, issuer, scheme, term }).slice(-10);
  if (add.email) { if (f.type === 'order') x.customer.email = add.email; else x.email = add.email; }
  if (f.type === 'registration') { if (add.address) x.ispAddress = add.address; if (add.city) x.ispCity = add.city; }
  writeFile(f.file, list);
  res.json({ action: r.action, fields: r.fields });
});

// VNPay thẻ / trả góp: khách quay về (kiểm tra chữ ký, ghi nhận nếu chưa có IPN — cùng kết quả, không ghi trùng) và IPN (máy chủ VNPay báo, nguồn chính xác nhất)
for (const kind of ['vnpay', 'installment']) {
  router.get(`/pay/${kind}/return`, (req, res) => {
    const v = payments.vnpayVerify(req.query, kind), f = v.ok ? byAlnum(refCode(v.ref)) : null;
    if (!f) return res.redirect('/');
    if (v.success) confirmPay({ provider: kind, ref: v.ref, amount: v.amount, txn: v.txn });
    res.redirect(slipBack(f, v.success ? 'ok' : v.cancel ? 'cancel' : 'fail'));
  });
  router.get(`/pay/${kind}/ipn`, (req, res) => {
    const v = payments.vnpayVerify(req.query, kind);
    if (!v.ok || !v.tmn) return res.json({ RspCode: '97', Message: 'Invalid signature' });
    const f = byAlnum(refCode(v.ref)), att = f && (f.x.payAttempts || []).find(a => a.ref === v.ref && (a.provider || 'vnpay') === kind);
    if (!att) return res.json({ RspCode: '01', Message: 'Order not found' });
    if (Math.round(att.amount) !== v.amount) return res.json({ RspCode: '04', Message: 'invalid amount' });
    if (!v.success) return res.json({ RspCode: '00', Message: 'Confirm Success' });   // giao dịch lỗi / bị hủy: đã nhận thông báo, không đổi đơn
    if (f.x.paid && (f.x.payments || []).some(p => p.provider === kind && p.txn === v.txn)) return res.json({ RspCode: '02', Message: 'Order already confirmed' });
    const r = confirmPay({ provider: kind, ref: v.ref, amount: v.amount, txn: v.txn });
    res.json(r === 'dup' ? { RspCode: '02', Message: 'Order already confirmed' } : { RspCode: '00', Message: 'Confirm Success' });
  });
}
// SePay: tài khoản ngân hàng có tiền vào → tìm mã đơn trong nội dung chuyển khoản
router.post('/pay/sepay/webhook', (req, res) => {
  if (!payments.sepayAuth(req.headers.authorization)) return res.status(401).json({ success: false });
  const b = req.body || {};
  if (b.transferType === 'in' && Number(b.transferAmount) > 0) {
    const code = payments.codeInContent(b.content, b.description, b.code);
    if (code) confirmPay({ provider: 'sepay', code, amount: Math.round(Number(b.transferAmount)), txn: b.id != null ? String(b.id) : b.referenceCode });
  }
  res.json({ success: true });   // luôn trả thành công (giao dịch không phải của web cũng vậy) để SePay không gửi lại
});
// /admin: thử cấu hình cổng (VNPay thẻ: link thử 10.000đ không gắn đơn; trả góp: đăng nhập + lấy bảng trả góp cho một số tiền mẫu)
router.post('/pay/test/:provider', adminOnly, async (req, res) => {
  const p = req.params.provider, ready = payments.ready(), base = siteBase(req);
  try {
    if (p === 'vnpay') {
      if (!ready.vnpay) return res.status(400).json({ error: 'Chưa bật / chưa nhập đủ mã website (TMN) và chuỗi bí mật VNPay.' });
      return res.json({ url: payments.vnpayUrl({ ref: newRef('TEST'), amount: 10000, info: 'Thu cau hinh Dapper Combat', ip: req.ip, returnUrl: base + '/api/pay/vnpay/return', lang: 'vi' }) });
    }
    if (p === 'installment') {
      if (!ready.installment) return res.status(400).json({ error: 'Chưa bật / chưa nhập đủ địa chỉ API, mã website (TMN), Client ID, tên đăng nhập, mật khẩu và Secret key trả góp.' });
      const amount = Math.max(5000000, payments.online().installmentMin), banks = await payments.installmentOptions(amount, true);
      return res.json({ amount, banks: banks.map(b => ({ code: b.code, name: b.name, schemes: b.schemes.map(s => s.scheme), terms: [...new Set([].concat(...b.schemes.map(s => s.terms.map(t => t.n))))].sort((a, c) => a - c) })) });
    }
    res.status(404).json({ error: 'Not found' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// /admin: gửi lại email xác nhận cho khách
for (const [name, file, kind] of [['orders', 'orders.json', 'order'], ['registrations', 'registrations.json', 'registration']]) {
  router.post(`/${name}/:id/confirm-email`, staffOk, async (req, res) => {
    let x = read(file, []).find(e => e.id === req.params.id);
    if (!x) return res.status(404).json({ error: 'Not found' });
    if (!x.confirm) x = setConfirm(file, x.id, {});
    let r;
    try { r = await notify.resend(kind, x); } catch (e) { r = { status: 'failed', at: Date.now(), error: e.message }; }
    const saved = setConfirm(file, x.id, { email: r });
    const err = { none: 'Khách không nhập email', nosmtp: 'Chưa cài SMTP ở Thiết lập → Thông báo', failed: 'Gửi lỗi: ' + (r.error || '') }[r.status];
    if (err) return res.status(400).json({ error: err, confirm: saved.confirm });
    res.json({ ok: true, confirm: saved.confirm });
  });
}
// nhật ký gửi tin
const maillog = require('../lib/maillog');
router.get('/maillog', staffOk, (req, res) => res.json(maillog.list()));
router.delete('/maillog', adminOnly, (req, res) => { maillog.clear(); res.json({ ok: true }); });

// ─── Gym setup consultations (trang Dịch vụ Setup) ─────────────────────────
const CONSULT_STATUS = ['new', 'contacted', 'surveyed', 'quoted', 'won', 'lost'];
router.post('/consults', limit('consult', 10), (req, res) => {
  const b = req.body || {};
  const c = {
    name: str(b.name, 80), phone: str(b.phone, 20), email: str(b.email, 120), city: str(b.city, 80), note: str(b.note, 800),
    type: str(b.type, 40), area: str(b.area, 40), budget: str(b.budget, 40),
    svc: Array.isArray(b.svc) ? b.svc.slice(0, 6).map(s => str(s, 40)) : [],
    // tên lựa chọn đúng như trên trang (lựa chọn có thể sửa / thêm trong /admin)
    typeName: str(b.typeName, 80), areaName: str(b.areaName, 80), budgetName: str(b.budgetName, 80),
    svcNames: Array.isArray(b.svcNames) ? b.svcNames.slice(0, 6).map(s => str(s, 80)) : [],
    lang: b.lang === 'en' ? 'en' : 'vi',
    ...(b.consent === true ? { consentAt: Date.now() } : {}),
  };
  if (c.name.length < 2) return res.status(400).json({ error: msg(req, 'Vui lòng nhập họ tên', 'Please enter your name') });
  if (!phoneOk(c.phone)) return res.status(400).json({ error: msg(req, 'Số điện thoại chưa đúng', 'Please enter a valid phone number') });
  if (c.email && !EMAIL_RE.test(c.email)) return res.status(400).json({ error: msg(req, 'Email chưa đúng định dạng', 'Please enter a valid email') });
  const list = read('consults.json', []);
  const entry = { id: genId('svc'), code: makeCode('#DC-SVC-', 5, list), createdAt: Date.now(), status: 'new', ...c, adminNote: '' };
  list.unshift(entry);
  writeFile('consults.json', list);
  notify.consult(entry, r => setConfirm('consults.json', entry.id, { email: r }));
  res.status(201).json({ id: entry.id, code: entry.code });
});

// ─── Newsletter ─────────────────────────────────────────────────────────────
router.post('/subscribe', limit('sub', 10), (req, res) => {
  const email = str((req.body || {}).email, 120).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: msg(req, 'Email chưa đúng định dạng', 'Please enter a valid email') });
  const list = read('subscribers.json', []);
  if (!list.find(s => s.email === email)) {
    list.unshift({ id: genId('sub'), email, source: str((req.body || {}).source, 30), createdAt: Date.now() });
    writeFile('subscribers.json', list);
  }
  res.status(201).json({ ok: true });
});

// ─── Admin: danh sách + cập nhật trạng thái ────────────────────────────────
/// tồn kho theo đơn: stockReturned = hàng của đơn đã cộng lại vào kho (đơn cũ chưa có cờ: đã hủy = đã trả)
const stockBack = o => (o.stockReturned !== undefined ? !!o.stockReturned : o.status === 'cancelled');

/* ─── Đã nhận tiền (đơn hàng, đăng ký khóa học) ──────────────────────────────
   paid, paidAt, paidAmount (mặc định = tổng đơn / số cần trả trước, không có thì học phí), paidNote, paidBy (email người ghi) */
// hoa hồng CTV đã được CTV giữ lại khi chuyển tiền của chính đơn này ("trừ thẳng vào đơn", xem POST /orders/:id/ctv/pay) → số cần thu của đơn = tổng đơn − hoa hồng
const ctvKept = x => (x && x.ctv && x.ctv.inOrder && x.ctv.paidAt && !x.ctv.backAt ? Number(x.ctv.comm) || 0 : 0);
const dueOf = (kind, x) => (kind === 'orders' ? Math.max(0, (Number(x.total) || 0) - ctvKept(x)) : Number(x.due) || Number(x.total) || 0);
function markPaid(kind, x, by, amount, note) {
  const now = Date.now();
  x.paid = true; x.paidAt = now; x.paidBy = by;
  x.paidAmount = amount != null ? amount : dueOf(kind, x);
  if (note !== undefined) x.paidNote = note;
  x.history = (x.history || []).concat({ at: now, paid: true, amount: x.paidAmount, by, ...(note ? { note } : {}) });
}
function setPaid(kind, x, b, by) {
  const amt = b.paidAmount !== undefined && b.paidAmount !== null && b.paidAmount !== '' ? int(b.paidAmount, 0, 1e10, dueOf(kind, x)) : null;
  const note = b.paidNote !== undefined ? str(b.paidNote, 300) : undefined;
  if (b.paid) {
    if (!x.paid) return markPaid(kind, x, by, amt, note);
    if (amt != null && amt !== x.paidAmount) { x.history = (x.history || []).concat({ at: Date.now(), paid: true, amount: amt, by, note: 'Sửa số tiền đã nhận' }); x.paidAmount = amt; }
    if (note !== undefined) x.paidNote = note;
  } else if (x.paid) {
    x.paid = false; delete x.paidAt; delete x.paidAmount; delete x.paidBy;
    x.paidNote = note !== undefined ? note : '';
    x.history = (x.history || []).concat({ at: Date.now(), paid: false, by });
  } else if (note !== undefined) x.paidNote = note;
}

/* ─── Đã hoàn tiền cho khách (đơn hàng / đăng ký khóa học): bằng chứng khách đã chuyển thật (Đã nhận tiền) và đã được hoàn thật.
   refunded, refundAmount (≤ số đã nhận), refundAt, refundBy, refundNote (mã GD hoàn, lý do); lịch sử ghi { refund: true/false, amount }.
   Chỉ ghi được khi đã ghi "Đã nhận tiền"; "Đã thu" (tổng quan) và sổ kế toán trừ số đã hoàn. ─── */
function setRefund(x, b, by) {
  const note = b.refundNote !== undefined ? str(b.refundNote, 300) : undefined;
  if (b.refunded) {
    if (!x.paid) return 'Chưa ghi “Đã nhận tiền” — bật “Đã nhận tiền” (khách đã chuyển bao nhiêu) trước rồi mới ghi hoàn tiền.';
    const paid = Number(x.paidAmount) || 0;
    const amt = b.refundAmount !== undefined && b.refundAmount !== null && b.refundAmount !== '' ? int(b.refundAmount, 0, 1e10, 0) : (x.refunded ? Number(x.refundAmount) || 0 : paid);
    if (!(amt > 0)) return 'Nhập số tiền đã hoàn cho khách (lớn hơn 0).';
    if (amt > paid) return 'Số tiền hoàn (' + amt.toLocaleString('vi-VN') + '₫) lớn hơn số đã nhận của khách (' + paid.toLocaleString('vi-VN') + '₫).';
    const now = Date.now();
    if (!x.refunded) {
      x.refunded = true; x.refundAt = now; x.refundBy = by; x.refundAmount = amt;
      x.history = (x.history || []).concat({ at: now, refund: true, amount: amt, by, ...(note ? { note } : {}) });
    } else if (amt !== Number(x.refundAmount)) {
      x.history = (x.history || []).concat({ at: now, refund: true, amount: amt, by, note: 'Sửa số tiền đã hoàn' });
      x.refundAmount = amt;
    }
    if (note !== undefined) x.refundNote = note;
  } else if (x.refunded) {
    x.refunded = false; delete x.refundAt; delete x.refundBy; delete x.refundAmount;
    x.refundNote = note !== undefined ? note : '';
    x.history = (x.history || []).concat({ at: Date.now(), refund: false, by });
  } else if (note !== undefined) x.refundNote = note;
  return '';
}

/* ─── Hội viên: đăng ký "Đã xếp lớp" có ngày bắt đầu tập / ngày hết hạn (YYYY-MM-DD) ─── */
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s));
function addMonths(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, d));
  if (dt.getUTCDate() !== d) dt.setUTCDate(0); // 31/01 + 1 tháng → ngày cuối tháng 2
  return dt.toISOString().slice(0, 10);
}
function addDays(ymd, n) { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
// số tháng của gói: Group Training theo gói đã chọn, lớp HSSV theo số tháng mỗi khóa, Membership 1 tháng; còn lại (Foundation, PT, học thử) để trống — tự nhập
function memberMonths(r) {
  if (r.program === 'gt') return int(r.pkg, 0, 60, 0);
  if (r.program === 'hssv') return settings.all().course.hssvMonths || 0;
  if (r.program === 'mem') return 1;
  return 0;
}
function memberDates(r) {
  if (!okDate(r.startDate)) r.startDate = okDate(r.date) && r.date > vnToday() ? r.date : vnToday();
  if (!okDate(r.endDate)) { const n = memberMonths(r); if (n) r.endDate = addMonths(r.startDate, n); }
}
const ymdVi = s => (okDate(s) ? s.split('-').reverse().join('/') : '—');

function adminCollection(name, file, statuses) {
  router.get('/' + name, staffOk, (req, res) => res.json(read(file, [])));
  router.put('/' + name + '/:id', staffOk, (req, res) => {
    const list = read(file, []);
    const i = list.findIndex(x => x.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Not found' });
    const b = req.body || {}, o = list[i], by = req.user.email;
    let moved = false;
    if (statuses && b.status !== undefined) {
      if (!statuses.includes(b.status)) return res.status(400).json({ error: 'Trạng thái không hợp lệ' });
      if (b.status !== o.status) {
        if (name === 'orders') {
          if (b.status === 'cancelled' && !stockBack(o)) { applyNeed(needOf(o.items), +1); o.stockReturned = true; } // hủy → trả hàng về kho (1 lần)
          else if (b.status !== 'cancelled' && stockBack(o)) {
            // mở lại đơn đã hủy → trừ kho lại; không đủ hàng thì báo để cập nhật tồn kho trước
            const short = shortages(products(), needOf(o.items));
            if (short.length) return res.status(409).json({ error: 'Không đủ hàng để mở lại đơn: ' + shortText(short) + '. Cập nhật tồn kho ở mục Sản phẩm trước.' });
            applyNeed(needOf(o.items), -1); o.stockReturned = false;
          }
          // lượt dùng mã giảm giá: hủy → trả lại 1 lượt; mở lại đơn đã trả lượt → tính lại
          if (b.status === 'cancelled') promoCount(o, -1);
          else if (o.status === 'cancelled' && o.promoCounted === false) promoCount(o, +1);
        }
        o.status = b.status; moved = true;
        o.history = (o.history || []).concat({ at: Date.now(), status: b.status, by });
        if (name === 'registrations' && b.status === 'enrolled') memberDates(o);
      }
    }
    if ((name === 'orders' || name === 'registrations') && b.paid === false && o.refunded && b.refunded !== false) {
      return res.status(400).json({ error: 'Đơn đang ghi “Đã hoàn tiền cho khách” — tắt mục hoàn tiền trước nếu muốn bỏ ghi nhận “Đã nhận tiền”.' });
    }
    if ((name === 'orders' || name === 'registrations') && (b.paid !== undefined || b.paidNote !== undefined || b.paidAmount !== undefined)) {
      setPaid(name, o, { paid: b.paid !== undefined ? !!b.paid : !!o.paid, paidAmount: b.paidAmount, paidNote: b.paidNote }, by);
    }
    // đã hoàn tiền cho khách (sau "Đã nhận tiền" để bật cả hai trong một lần lưu)
    if ((name === 'orders' || name === 'registrations') && (b.refunded !== undefined || b.refundNote !== undefined || b.refundAmount !== undefined)) {
      const err = setRefund(o, { refunded: b.refunded !== undefined ? !!b.refunded : !!o.refunded, refundAmount: b.refundAmount, refundNote: b.refundNote }, by);
      if (err) return res.status(400).json({ error: err });
    }
    // tự ghi đã nhận tiền: đơn tiền mặt chuyển sang Hoàn tất; đăng ký chuyển sang "Đã thanh toán"
    if (moved && b.paid === undefined && !o.paid) {
      if (name === 'orders' && o.status === 'done' && (o.pay === 'cash' || o.pay === 'cod')) markPaid('orders', o, by, null, o.pay === 'cod' ? 'Tự ghi: đơn COD hoàn tất (đã thu khi giao)' : 'Tự ghi: đơn tiền mặt hoàn tất');
      if (name === 'registrations' && o.status === 'paid' && dueOf('registrations', o) > 0) markPaid('registrations', o, by, null, 'Tự ghi: chuyển sang “Đã thanh toán”');
    }
    if (name === 'orders') {
      if (b.carrier !== undefined) o.carrier = str(b.carrier, 60);
      if (b.trackingCode !== undefined) o.trackingCode = str(b.trackingCode, 60);
      // hóa đơn VAT: kế toán ghi đã xuất + số hóa đơn
      if (b.invoice && typeof b.invoice === 'object' && o.invoice) {
        if (['pending', 'issued', 'void'].includes(b.invoice.status)) o.invoice.status = b.invoice.status;
        if (b.invoice.number !== undefined) o.invoice.number = str(b.invoice.number, 40);
        if (o.invoice.status === 'issued' && !o.invoice.issuedAt) { o.invoice.issuedAt = Date.now(); o.invoice.issuedBy = by; }
      }
    }
    if (b.adminNote !== undefined) o.adminNote = str(b.adminNote, 1000);
    if (name !== 'subscribers') { o.updatedAt = Date.now(); o.updatedBy = by; }
    writeFile(file, list);
    res.json(o);
  });
  // xóa: chỉ admin
  router.delete('/' + name + '/:id', adminOnly, (req, res) => {
    const list = read(file, []), o = list.find(x => x.id === req.params.id);
    if (!o) return res.status(404).json({ error: 'Not found' });
    // đơn đã chi hoa hồng CTV (chưa trừ lại): không cho xóa — xóa sẽ mất dấu khoản đã chuyển; chuyển "Đã hủy" thì hệ thống tự trừ vào lần chi sau.
    // Đơn có mã CTV chưa chi hoa hồng thì xóa bình thường (không còn hoa hồng).
    if (name === 'orders' && o.ctv && o.ctv.paidAt && !o.ctv.backAt) {
      return res.status(409).json({ error: o.status === 'cancelled'
        ? 'Đơn ' + o.code + ' đã chi hoa hồng CTV và đang chờ trừ lại vào lần chi sau — giữ đơn này đến khi đã trừ xong rồi mới xóa.'
        : 'Đơn ' + o.code + ' đã chi hoa hồng CTV (' + o.ctv.code + '). Muốn bỏ đơn, hãy chuyển sang “Đã hủy” thay vì xóa: hoa hồng đã chi sẽ tự trừ vào lần chi sau.' });
    }
    // xóa đơn chưa giao (mới / đã xác nhận) → trả hàng về kho + trả lượt mã giảm giá; đơn đang giao / hoàn tất thì hàng đã rời kho
    const open = name === 'orders' && !['shipping', 'done'].includes(o.status);
    const restock = open && !stockBack(o);
    if (restock) applyNeed(needOf(o.items), +1);
    if (open) promoCount(o, -1);
    writeFile(file, list.filter(x => x.id !== o.id));
    res.json({ ok: true, restocked: restock });
  });
}
adminCollection('orders', 'orders.json', ORDER_STATUS);
adminCollection('registrations', 'registrations.json', REG_STATUS);
adminCollection('consults', 'consults.json', CONSULT_STATUS);
adminCollection('subscribers', 'subscribers.json', null);

/* ─── Sửa đơn / tạo đơn thủ công (nhân viên) ─────────────────────────────────── */
const SOURCES = { phone: 'Điện thoại', facebook: 'Facebook', zalo: 'Zalo', walkin: 'Tại phòng tập', agent: 'Đại lý', event: 'Sự kiện / hội chợ', other: 'Khác' };
const SHIPS = ['std', 'exp', 'pickup'];
const SHIP_VI = { std: 'Tiêu chuẩn', exp: 'Giao ngay', pickup: 'Nhận tại phòng tập' };
const PAY_VI = { bank: 'Chuyển khoản', momo: 'MoMo', zalopay: 'ZaloPay', cod: 'Thanh toán khi nhận hàng (COD)', vnpay: 'Thẻ (VNPay)', installment: 'Trả góp (VNPay)', cash: 'Tiền mặt' };
const vnd = n => moneyVi(n) + '₫';
// khách do nhân viên nhập: bắt buộc tên + SĐT (khách mua tại phòng tập không cần địa chỉ)
function staffCustomer(c, base = {}) {
  c = c && typeof c === 'object' ? c : {};
  const pick = (k, max) => (c[k] !== undefined ? str(c[k], max) : str(base[k], max));
  const out = { name: pick('name', 80), phone: pick('phone', 20), email: pick('email', 120), address: pick('address', 200), ward: pick('ward', 80), city: pick('city', 80), note: pick('note', 500) };
  // địa chỉ cũ khách chọn: giữ nếu nhân viên không đổi phường / tỉnh
  for (const k of ['addrOld', 'wardCode', 'addrType']) if (base[k] && out.ward === base.ward && out.city === base.city) out[k] = base[k];
  if (out.name.length < 2) return { error: 'Nhập họ tên khách (ít nhất 2 ký tự).' };
  if (!phoneOk(out.phone)) return { error: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0 hoặc +84).' };
  if (out.email && !EMAIL_RE.test(out.email)) return { error: 'Email chưa đúng định dạng.' };
  return { customer: out };
}
// dòng hàng do nhân viên nhập: sản phẩm đã có trong đơn giữ giá lúc đặt; sản phẩm mới lấy giá hiện tại (kể cả sản phẩm đang ẩn);
// sản phẩm đã xóa khỏi mục Sản phẩm chỉ giữ / đổi số lượng / bỏ được
function staffItems(raw, old) {
  const catalog = products(), items = [];
  old = Array.isArray(old) ? old : [];
  for (const it of (Array.isArray(raw) ? raw.slice(0, 60) : [])) {
    if (!it || !it.id) continue;
    const p = catalog.find(x => x.id === it.id), was = old.filter(x => x.id === it.id);
    const exact = was.find(x => x.size === it.size && x.color === it.color) || (/^cx-/.test(String(it.color)) ? was.find(x => x.color === it.color && x.custom) : null);
    if (!p && !exact) return { error: 'Không tìm thấy sản phẩm "' + str(it.name || it.id, 80) + '" — có thể đã bị xóa khỏi mục Sản phẩm.' };
    const qty = int(it.qty, 1, 999, 1);
    let line;
    if (exact && exact.custom) {
      // thiết kế riêng: giữ nguyên bản thiết kế + giá lúc đặt, chỉ đổi số lượng / size
      const size = p && p.sizes.includes(it.size) ? it.size : exact.size;
      line = { id: exact.id, name: exact.name, img: exact.img, size, color: exact.color, colorName: exact.colorName, price: exact.price, custom: exact.custom };
    } else if (p) {
      // size / màu đã bỏ khỏi sản phẩm nhưng dòng cũ đang dùng → giữ nguyên như lúc đặt
      const size = p.sizes.includes(it.size) ? it.size : exact ? exact.size : p.sizes[0];
      const pc = p.colors.find(c => c[0] === it.color), keep = !pc && exact && exact.color === it.color;
      const color = pc ? pc[0] : keep ? exact.color : p.colors[0][0];
      const colorName = pc ? pc[2] || '' : keep ? exact.colorName || '' : p.colors[0][2] || '';
      // giá: dòng cùng size trong đơn → giữ giá lúc đặt; đổi sang size khác → giá lúc đặt ± chênh lệch giá theo size hiện tại; sản phẩm mới → giá hiện tại của size
      const sameSize = was.find(x => x.size === size && !x.custom), ref = sameSize || was.find(x => !x.custom);
      const price = sameSize ? sameSize.price : ref ? Math.max(0, ref.price - sizeprice.sizeAdd(p, ref.size) + sizeprice.sizeAdd(p, size)) : sizeprice.sizePrice(p, size);
      line = { id: p.id, name: was.length ? was[0].name : p.name, img: was.length ? was[0].img : p.img, size, color, ...(colorName ? { colorName } : {}), price };
    } else line = { id: exact.id, name: exact.name, img: exact.img, size: exact.size, color: exact.color, ...(exact.colorName ? { colorName: exact.colorName } : {}), price: exact.price };
    const same = items.find(x => x.id === line.id && x.size === line.size && x.color === line.color);
    if (same) { same.qty += qty; same.line = same.qty * same.price; continue; }
    items.push({ ...line, qty, line: line.price * qty });
  }
  if (!items.length) return { error: 'Đơn cần ít nhất 1 sản phẩm.' };
  return { items };
}
// phí giao và giảm giá do nhân viên nhập (số tiền cụ thể); tổng = tạm tính − giảm giá + phí giao
function staffTotals(items, b, base = {}) {
  const subtotal = items.reduce((s, x) => s + x.line, 0);
  const discount = Math.min(subtotal, b.discount !== undefined ? int(b.discount, 0, 1e10, 0) : Number(base.discount) || 0);
  const shipping = b.shipping !== undefined ? int(b.shipping, 0, 1e9, 0) : Number(base.shipping) || 0;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}
const lineName = it => {
  const opts = [it.size, it.colorName || (COLOR_NAMES[it.color] || [])[0] || it.color].filter(Boolean);
  return '“' + it.name + '”' + (opts.length ? ' (' + opts.join(', ') + ')' : '');
};
function itemChanges(oldItems, newItems) {
  const key = it => it.id + '|' + it.size + '|' + it.color, out = [];
  const o = new Map(oldItems.map(it => [key(it), it])), n = new Map(newItems.map(it => [key(it), it]));
  for (const [k, it] of o) { const m = n.get(k); if (!m) out.push('bỏ ' + lineName(it) + ' ×' + it.qty); else if (m.qty !== it.qty) out.push(lineName(it) + ' SL ' + it.qty + ' → ' + m.qty); }
  for (const [k, it] of n) if (!o.has(k)) out.push('thêm ' + lineName(it) + ' ×' + it.qty);
  return out;
}
// PUT /orders/:id/edit { customer, items:[{id,size,color,qty}], shipping, discount, pay, ship, carrier, trackingCode, reason }
router.put('/orders/:id/edit', staffOk, (req, res) => {
  const orders = read('orders.json', []), o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {}, by = req.user.email;
  const cu = staffCustomer(b.customer, o.customer);
  if (cu.error) return res.status(400).json({ error: cu.error });
  const it = b.items !== undefined ? staffItems(b.items, o.items) : { items: o.items || [] };
  if (it.error) return res.status(400).json({ error: it.error });
  const t = staffTotals(it.items, b, o);
  const pay = STAFF_PAY.includes(b.pay) ? b.pay : o.pay, ship = SHIPS.includes(b.ship) ? b.ship : o.ship;
  const carrier = b.carrier !== undefined ? str(b.carrier, 60) : o.carrier || '', tracking = b.trackingCode !== undefined ? str(b.trackingCode, 60) : o.trackingCode || '';
  const changes = [], oc = o.customer || {};
  const CF = { name: 'tên', phone: 'SĐT', email: 'email', address: 'địa chỉ', ward: 'phường/xã', city: 'tỉnh/TP', note: 'ghi chú của khách' };
  const cc = Object.keys(CF).filter(k => (oc[k] || '') !== cu.customer[k]);
  if (cc.length) changes.push('sửa ' + cc.map(k => CF[k]).join(', ') + ' của khách');
  changes.push(...itemChanges(o.items || [], it.items));
  if (t.shipping !== (Number(o.shipping) || 0)) changes.push('phí giao ' + vnd(o.shipping) + ' → ' + vnd(t.shipping));
  if (t.discount !== (Number(o.discount) || 0)) changes.push('giảm giá ' + vnd(o.discount) + ' → ' + vnd(t.discount));
  if (pay !== o.pay) changes.push('thanh toán ' + (PAY_VI[o.pay] || o.pay || '—') + ' → ' + PAY_VI[pay]);
  if (ship !== o.ship) changes.push('giao hàng ' + (SHIP_VI[o.ship] || o.ship || '—') + ' → ' + SHIP_VI[ship]);
  if (carrier !== (o.carrier || '')) changes.push('đơn vị vận chuyển: ' + (carrier || '—'));
  if (tracking !== (o.trackingCode || '')) changes.push('mã vận đơn: ' + (tracking || '—'));
  if (!changes.length) return res.status(400).json({ error: 'Không có thay đổi nào để lưu.' });
  // tồn kho: chỉ điều chỉnh khi hàng của đơn đang được trừ khỏi kho (đơn chưa hủy)
  if (!stockBack(o)) {
    const delta = needDiff(needOf(it.items), needOf(o.items)), catalog = products();
    const short = shortages(catalog, delta);
    if (short.length) return res.status(409).json({ error: 'Không đủ hàng: ' + shortText(short, 'cần thêm') + '. Bớt số lượng hoặc cập nhật tồn kho ở mục Sản phẩm trước.' });
    if (Object.keys(delta).length) applyNeed(delta, -1, catalog);
  }
  const reason = str(b.reason, 200);
  // đơn có mã CTV chưa chi hoa hồng: tính lại hoa hồng theo số lượng mới (giữ mức hoa hồng lúc đặt; món mới thêm không có hoa hồng)
  if (o.ctv && !o.ctv.paidAt) {
    const lines = o.ctv.lines || {}, comm = it.items.reduce((s, x) => s + (!x.custom && lines[x.id] ? lines[x.id].comm * x.qty : 0), 0);
    if (comm !== o.ctv.comm) { changes.push('hoa hồng CTV ' + vnd(o.ctv.comm) + ' → ' + vnd(comm)); o.ctv.comm = comm; }
  }
  Object.assign(o, { customer: cu.customer, items: it.items, ...t, pay, ship, carrier, trackingCode: tracking }, costOf(it.items, products(), o.costs || {}));
  o.history = (o.history || []).concat({ at: Date.now(), edit: true, by, note: ('Sửa đơn: ' + changes.join('; ') + (reason ? ' — ' + reason : '')).slice(0, 1000) });
  o.updatedAt = Date.now(); o.updatedBy = by;
  writeFile('orders.json', orders);
  res.json(o);
});
/* ─── Áp / gỡ mã CTV cho đơn ĐÃ TẠO (CTV quên nhập mã lúc đặt) — chỉ admin, làm ở bảng chi tiết đơn ───
   POST /orders/:id/ctv { code, mode, preview }
     preview: true → chỉ tính thử, trả số liệu của cả hai cách để admin chọn (không ghi gì)
     mode 'discount': như khi mã được nhập lúc đặt — khách được giảm theo từng sản phẩm (tổng đơn giảm theo; khách đã trả dư thì admin hoàn lại rồi bật "Đã hoàn tiền"), CTV có hoa hồng
     mode 'keep'    : giữ nguyên tiền của đơn, chỉ ghi hoa hồng cho CTV
   Mức giảm / hoa hồng: bảng giá CTV + deal của mã đang chạy vào NGÀY ĐẶT ĐƠN (không phải hôm nay).
   Giới hạn mỗi khách, đơn của chính CTV, mã / chương trình đang tắt: chỉ CẢNH BÁO — admin là người quyết (đây là thao tác sửa tay có chủ đích).
   Mã CTV không cộng dồn với giảm giá khác: đơn đang có giảm giá thì chỉ dùng được cách 'keep'.
   Ghi o.ctv.added = { at, by, mode, discount, shipping (số cũ) } để gỡ lại được.
   DELETE /orders/:id/ctv — gỡ mã đã áp tay (khi chưa chi hoa hồng); cách 'discount' thì trả giảm giá / phí giao về như trước khi áp. */
function ctvFix(o, codeText, orders) {
  const want = str(codeText, 30).toUpperCase();
  if (!want) return { error: 'Nhập mã CTV cần áp.' };
  const c = ctv.find(want);
  if (!c) return { error: 'Không có mã CTV “' + want + '”. Xem lại mã ở mục Mã CTV.', code: 404 };
  if (o.status === 'cancelled') return { error: 'Đơn đã hủy nên không tính hoa hồng — không áp mã CTV.' };
  if (o.ctv) return { error: 'Đơn này đã có mã CTV ' + o.ctv.code + '. Muốn đổi sang mã khác, hãy gỡ mã cũ trước.' };
  const catalog = products(), items = o.items || [], cfg = c.cfg, code = c.code;
  const am = ctv.amountsAt(cfg, code, o.createdAt);
  const r = ctv.apply(am, items.filter(x => !x.custom).map(x => ({ id: x.id, qty: x.qty, price: x.price })));
  if (!Object.keys(r.lines).length) return { error: 'Đơn này không có sản phẩm nào nằm trong bảng giá CTV của mã ' + code.code + ' (xem mục Mã CTV → Giá CTV chung).' };
  const warn = [];
  if (!cfg.on) warn.push('Chương trình CTV đang tắt.');
  if (!code.on) warn.push('Mã ' + code.code + ' đang tắt.');
  if (ctv.selfOrder(code, o.customer)) {
    const n = ctv.selfCount(code, orders.filter(x => x.id !== o.id));
    warn.push('Đơn này trùng SĐT / địa chỉ của chính CTV' + (!cfg.selfOk ? ' — chương trình đang KHÔNG cho CTV dùng mã cho đơn của mình.' : cfg.selfMax && n >= cfg.selfMax ? ` — CTV đã tự mua ${n} đơn bằng mã này (giới hạn ${cfg.selfMax}).` : '.'));
  }
  const catOf = id => { const p = catalog.find(x => x.id === id); return p ? ctv.kind(p.name).toLowerCase() || 'sp-' + id : 'sp-' + id; };
  const over = ctv.overLimit(cfg, o.customer, items, r.lines, catOf, orders.filter(x => x.id !== o.id));
  if (over) {
    const nm = ctv.kind((catalog.find(p => catOf(p.id) === over.cat) || {}).name || '') || 'sản phẩm';
    warn.push(`Vượt giới hạn của chương trình: mỗi khách tối đa ${cfg.maxPerCat} “${nm}” trong ${cfg.days} ngày (đơn này ${over.cur}${over.past ? ', khách đã mua ' + over.past : ''}).`);
  }
  const subtotal = items.reduce((s, x) => s + (Number(x.line) || 0), 0), oldDisc = Number(o.discount) || 0, oldShip = Number(o.shipping) || 0;
  const paid = o.paid ? Number(o.paidAmount) || 0 : 0, got = Math.max(0, paid - (o.refunded ? Number(o.refundAmount) || 0 : 0));
  const disc = Math.min(subtotal, r.discount), ship = am.freeship ? 0 : oldShip, totalNew = Math.max(0, subtotal - disc) + ship;
  const blocked = oldDisc > 0 ? `Đơn đang có giảm giá ${vnd(oldDisc)}${o.promo ? ' (mã ' + o.promo + ')' : ''}. Mã CTV không cộng dồn với giảm giá khác, nên chỉ ghi được hoa hồng. Muốn khách được giảm theo mã CTV: bấm Sửa đơn, đưa giảm giá về 0 rồi áp lại.` : '';
  return {
    rec: { id: code.id, code: code.code, name: code.name, comm: r.comm, lines: r.lines, ...(am.deals.length ? { deals: am.deals } : {}) },
    set: { discount: disc, shipping: ship, total: totalNew }, old: { discount: oldDisc, shipping: oldShip, total: Number(o.total) || 0 }, blocked,
    view: {
      code: code.code, name: code.name, deals: am.deals, comm: r.comm, custDiscount: disc, freeship: !!am.freeship && oldShip > 0, warn, blocked,
      lines: items.map(x => { const l = !x.custom && r.lines[x.id]; return { name: x.name, opt: [x.size, x.colorName].filter(Boolean).join(', '), qty: x.qty, off: l ? l.off : 0, comm: l ? l.comm : 0, on: !!l }; }),
      total: Number(o.total) || 0, totalNew, shipping: oldShip, shippingNew: ship, paid: got, over: Math.max(0, got - totalNew), status: o.status, holdDays: cfg.holdDays,
    },
  };
}
router.post('/orders/:id/ctv', adminOnly, (req, res) => {
  const orders = read('orders.json', []), o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {}, f = ctvFix(o, b.code, orders);
  if (f.error) return res.status(f.code || 400).json({ error: f.error });
  if (b.preview) return res.json({ preview: f.view });
  const mode = b.mode === 'keep' ? 'keep' : b.mode === 'discount' ? 'discount' : '';
  if (!mode) return res.status(400).json({ error: 'Chọn cách áp mã: giảm giá cho khách, hoặc giữ nguyên tiền đơn.' });
  if (mode === 'discount' && f.blocked) return res.status(409).json({ error: f.blocked });
  const by = req.user.email, now = Date.now();
  o.ctv = { ...f.rec, added: { at: now, by, mode, discount: f.old.discount, shipping: f.old.shipping } };
  let note = 'Áp mã CTV ' + f.rec.code + ' (' + f.rec.name + ') cho đơn đã tạo · hoa hồng ' + vnd(f.rec.comm);
  if (mode === 'discount') {
    Object.assign(o, { subtotal: (o.items || []).reduce((s, x) => s + (Number(x.line) || 0), 0), ...f.set });
    note += ' · khách được giảm ' + vnd(f.set.discount) + (f.set.shipping !== f.old.shipping ? ', miễn phí giao' : '') + ': tổng đơn ' + vnd(f.old.total) + ' → ' + vnd(f.set.total);
    if (f.view.over) note += ' · khách đã trả dư ' + vnd(f.view.over) + ' (cần hoàn lại)';
  } else note += ' · giữ nguyên tiền đơn';
  if (f.view.warn.length) note += ' · lưu ý: ' + f.view.warn.join(' ');
  o.history = (o.history || []).concat({ at: now, edit: true, by, note: note.slice(0, 1000) });
  o.updatedAt = now; o.updatedBy = by;
  writeFile('orders.json', orders);
  res.json(o);
});
router.delete('/orders/:id/ctv', adminOnly, (req, res) => {
  const orders = read('orders.json', []), o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  const c = o.ctv;
  if (!c) return res.status(400).json({ error: 'Đơn này không có mã CTV.' });
  if (!c.added) return res.status(409).json({ error: 'Mã ' + c.code + ' do khách / CTV nhập lúc đặt hàng, giá của đơn đã tính theo mã — không gỡ ở đây. Cần bỏ hoa hồng thì chuyển đơn sang “Đã hủy”.' });
  if (c.paidAt && !c.backAt) return res.status(409).json({ error: 'Đã chi hoa hồng cho đơn này (' + c.code + ') nên không gỡ mã được.' });
  const by = req.user.email, now = Date.now();
  let note = 'Gỡ mã CTV ' + c.code + ' (' + (c.name || '') + ') · bỏ hoa hồng ' + vnd(c.comm);
  if (c.added.mode === 'discount') {
    // chỉ trả giảm giá về số cũ khi từ lúc áp chưa ai sửa giảm giá của đơn
    const sub = Number(o.subtotal) || 0, cur = Number(o.discount) || 0, mine = Object.keys(c.lines || {}).length ? (o.items || []).reduce((s, x) => s + (!x.custom && c.lines[x.id] ? c.lines[x.id].off * x.qty : 0), 0) : 0;
    if (cur === Math.min(sub, mine)) {
      const was = Number(o.total) || 0;
      o.discount = Math.min(sub, Number(c.added.discount) || 0); o.shipping = Number(c.added.shipping) || 0; o.total = sub - o.discount + o.shipping;
      note += ' · bỏ giảm giá theo mã: tổng đơn ' + vnd(was) + ' → ' + vnd(o.total);
    } else note += ' · giảm giá của đơn đã được sửa sau khi áp mã nên giữ nguyên ' + vnd(cur);
  }
  delete o.ctv;
  o.history = (o.history || []).concat({ at: now, edit: true, by, note });
  o.updatedAt = now; o.updatedBy = by;
  writeFile('orders.json', orders);
  res.json(o);
});
/* ─── Chi hoa hồng CTV ngay trên đơn (chỉ admin, bảng chi tiết đơn → Mã CTV) ───
   Dùng khi hoa hồng của đơn đã được chi riêng, không qua "Ghi đã chi" theo đợt ở mục Mã CTV. Hai trường hợp:
     inOrder: true  — CTV đã GIỮ LẠI hoa hồng khi chuyển tiền của chính đơn này → "trừ thẳng vào đơn": số cần thu = tổng đơn − hoa hồng (dueOf);
                      đơn đang ghi "Đã nhận tiền" đúng bằng tổng đơn thì số đã nhận tự giảm theo (ctv.paidAdj để hoàn lại được)
     inOrder: false — đã chuyển khoản riêng cho CTV, tiền của đơn giữ nguyên
   POST /orders/:id/ctv/pay { amount, note, inOrder } — amount khác hoa hồng tính theo bảng → ghi theo số thực chi (giữ số cũ ở ctv.commCalc)
   DELETE /orders/:id/ctv/pay — bỏ ghi (chỉ với khoản ghi ở đây: ctv.payOne; khoản chi theo đợt thì không bỏ ở đây)
   Đơn đã ghi chi rồi bị hủy → vẫn theo luật cũ: hoa hồng đã chi tự trừ vào lần chi sau của CTV. */
router.post('/orders/:id/ctv/pay', adminOnly, (req, res) => {
  const orders = read('orders.json', []), o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  const c = o.ctv, b = req.body || {};
  if (!c) return res.status(400).json({ error: 'Đơn này chưa có mã CTV — áp mã trước rồi mới ghi chi hoa hồng.' });
  if (o.status === 'cancelled') return res.status(400).json({ error: 'Đơn đã hủy nên không tính hoa hồng.' });
  if (c.paidAt && !c.backAt) return res.status(409).json({ error: 'Hoa hồng của đơn này đã được ghi “đã chi” rồi.' });
  const calc = Number(c.comm) || 0, amount = b.amount !== undefined && b.amount !== null && b.amount !== '' ? int(b.amount, 0, 1e9, calc) : calc;
  if (!(amount > 0)) return res.status(400).json({ error: 'Nhập số tiền hoa hồng đã chi (lớn hơn 0).' });
  const total = Number(o.total) || 0, inOrder = !!b.inOrder, note = str(b.note, 300), by = req.user.email, now = Date.now();
  if (inOrder && amount > total) return res.status(400).json({ error: 'Hoa hồng trừ vào đơn (' + vnd(amount) + ') lớn hơn tổng đơn (' + vnd(total) + ').' });
  if (amount !== calc) { if (c.commCalc === undefined) c.commCalc = calc; c.comm = amount; }
  Object.assign(c, { paidAt: now, paidBy: by, payOne: true, inOrder });
  delete c.backAt; delete c.paidAdj;
  if (note) c.payNote = note; else delete c.payNote;
  let text = 'Đã chi hoa hồng CTV ' + c.code + ': ' + vnd(amount) + (amount !== calc ? ' (theo bảng giá CTV là ' + vnd(calc) + ')' : '');
  if (inOrder) {
    text += ' · CTV giữ lại khi chuyển tiền đơn này → trừ thẳng vào đơn: cần thu ' + vnd(total) + ' → ' + vnd(total - amount);
    // đơn đang ghi đã nhận đúng bằng tổng đơn → thực tế chỉ nhận phần còn lại
    if (o.paid && Number(o.paidAmount) === total) {
      o.paidAmount = total - amount; c.paidAdj = true;
      text += ' · số đã nhận sửa thành ' + vnd(o.paidAmount);
    }
  } else text += ' · chuyển khoản riêng cho CTV';
  o.history = (o.history || []).concat({ at: now, by, note: (text + (note ? ' — ' + note : '')).slice(0, 1000) });
  o.updatedAt = now; o.updatedBy = by;
  writeFile('orders.json', orders);
  res.json(o);
});
router.delete('/orders/:id/ctv/pay', adminOnly, (req, res) => {
  const orders = read('orders.json', []), o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  const c = o.ctv;
  if (!c || !c.paidAt) return res.status(400).json({ error: 'Đơn này chưa ghi chi hoa hồng.' });
  if (!c.payOne) return res.status(409).json({ error: 'Hoa hồng đơn này được ghi chi theo đợt ở mục Mã CTV — không bỏ ở đây.' });
  const by = req.user.email, now = Date.now(), total = Number(o.total) || 0, amount = Number(c.comm) || 0;
  let text = 'Bỏ ghi “đã chi hoa hồng CTV” ' + c.code + ' ' + vnd(amount);
  if (c.inOrder && c.paidAdj && o.paid && Number(o.paidAmount) === total - amount) { o.paidAmount = total; text += ' · số đã nhận trở về ' + vnd(total); }
  if (c.commCalc !== undefined) { c.comm = c.commCalc; text += ' · hoa hồng về mức theo bảng giá ' + vnd(c.comm); }
  for (const k of ['paidAt', 'paidBy', 'payOne', 'inOrder', 'paidAdj', 'payNote', 'commCalc', 'backAt']) delete c[k];
  o.history = (o.history || []).concat({ at: now, by, note: text });
  o.updatedAt = now; o.updatedBy = by;
  writeFile('orders.json', orders);
  res.json(o);
});
// POST /admin/orders — đơn bán qua điện thoại / Facebook / Zalo / tại phòng tập. Trừ kho, có phiếu xác nhận, báo chủ shop qua Telegram / email như đơn website (thêm dòng nguồn đơn)
// { customer, items, shipping, discount, pay, ship, source, status, paid, paidAmount, paidNote, carrier, trackingCode, adminNote, sendEmail }
router.post('/admin/orders', staffOk, async (req, res) => {
  const b = req.body || {}, by = req.user.email;
  const cu = staffCustomer(b.customer);
  if (cu.error) return res.status(400).json({ error: cu.error });
  const it = staffItems(b.items, []);
  if (it.error) return res.status(400).json({ error: it.error });
  const catalog = products(), need = needOf(it.items), short = shortages(catalog, need);
  if (short.length) return res.status(409).json({ error: 'Không đủ hàng: ' + shortText(short) + '. Bớt số lượng hoặc cập nhật tồn kho ở mục Sản phẩm trước.' });
  const status = ['new', 'confirmed', 'shipping', 'done'].includes(b.status) ? b.status : 'confirmed';
  const source = SOURCES[b.source] ? b.source : 'other';
  const orders = read('orders.json', []), now = Date.now();
  const order = {
    id: genId('ord'), code: makeCode('#DC-', 6, orders), createdAt: now, status, customer: cu.customer,
    pay: STAFF_PAY.includes(b.pay) ? b.pay : 'cash', ship: SHIPS.includes(b.ship) ? b.ship : 'std', lang: 'vi',
    items: it.items, ...staffTotals(it.items, b), promo: '', source, createdBy: by, vatRate: settings.vatRate(now),
    carrier: str(b.carrier, 60), trackingCode: str(b.trackingCode, 60), adminNote: str(b.adminNote, 1000),
    history: [{ at: now, status, by, note: 'Tạo đơn thủ công · ' + SOURCES[source] }], confirm: newConfirm(), stockReturned: false,
    ...costOf(it.items, catalog),
  };
  if (b.paid) markPaid('orders', order, by, b.paidAmount !== undefined && b.paidAmount !== null && b.paidAmount !== '' ? int(b.paidAmount, 0, 1e10, order.total) : null, str(b.paidNote, 300) || undefined);
  else if (status === 'done' && order.pay === 'cash') markPaid('orders', order, by, null, 'Tự ghi: đơn tiền mặt hoàn tất');
  applyNeed(need, -1, catalog);
  const send = !!b.sendEmail && !!order.customer.email;
  // không gửi email: 'skip' = đơn tạo tay, nhân viên chọn không gửi; 'none' = khách không có email
  order.confirm.email = { status: send ? 'pending' : order.customer.email ? 'skip' : 'none' };
  orders.unshift(order);
  writeFile('orders.json', orders);
  // báo chủ shop (chạy nền — lỗi Telegram / SMTP không làm hỏng việc tạo đơn)
  notify.orderOwner(order, ['Nguồn đơn: Tạo tay · ' + SOURCES[source] + ' · bởi ' + by,
    order.paid ? 'Đã nhận tiền: ' + Number(order.paidAmount || 0).toLocaleString('vi-VN') + '₫' : 'Đã nhận tiền: Chưa'])
    .then(r => { for (const [k, v] of Object.entries(r || {})) if (v !== 'ok') console.warn(`[thông báo ${k}] ${v}`); })
    .catch(e => console.warn('[báo đơn tạo tay]', e.message));
  if (send) {
    let r;
    try { r = await notify.resend('order', order); } catch (e) { r = { status: 'failed', at: Date.now(), error: e.message }; }
    const saved = setConfirm('orders.json', order.id, { email: r });
    if (saved) order.confirm = saved.confirm;
  }
  res.status(201).json(order);
});

// PUT /registrations/:id/edit { name, phone, email, detail, pkg, opt, date, note, total, due, startDate, endDate, reason }
router.put('/registrations/:id/edit', staffOk, (req, res) => {
  const list = read('registrations.json', []), r = list.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {}, by = req.user.email, next = {};
  const S = (k, max) => { if (b[k] !== undefined) next[k] = str(b[k], max); };
  S('name', 80); S('phone', 20); S('email', 120); S('detail', 200); S('pkg', 10); S('opt', 10); S('date', 20); S('note', 500);
  for (const k of ['total', 'due']) if (b[k] !== undefined) next[k] = int(b[k], 0, 1e10, 0);
  for (const k of ['startDate', 'endDate']) if (b[k] !== undefined) {
    const v = str(b[k], 10);
    if (v && !okDate(v)) return res.status(400).json({ error: 'Ngày không hợp lệ (cần dạng năm-tháng-ngày).' });
    next[k] = v;
  }
  const m = { ...r, ...next };
  if (String(m.name || '').length < 2) return res.status(400).json({ error: 'Nhập họ tên học viên (ít nhất 2 ký tự).' });
  if (!phoneOk(m.phone)) return res.status(400).json({ error: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0 hoặc +84).' });
  if (m.email && !EMAIL_RE.test(m.email)) return res.status(400).json({ error: 'Email chưa đúng định dạng.' });
  if ((m.due || 0) > (m.total || 0)) return res.status(400).json({ error: 'Số tiền cần trả trước không được lớn hơn tổng học phí.' });
  if (m.startDate && m.endDate && m.endDate < m.startDate) return res.status(400).json({ error: 'Ngày hết hạn phải sau ngày bắt đầu tập.' });
  const L = { name: 'tên', phone: 'SĐT', email: 'email', detail: 'chi tiết', pkg: 'gói', opt: 'lớp / ca', date: 'ngày muốn bắt đầu', note: 'ghi chú',
    total: 'học phí', due: 'cần trả trước', startDate: 'ngày bắt đầu tập', endDate: 'ngày hết hạn' };
  const changes = Object.keys(next).filter(k => (k === 'total' || k === 'due' ? (Number(r[k]) || 0) !== next[k] : String(r[k] == null ? '' : r[k]) !== next[k])).map(k =>
    k === 'total' || k === 'due' ? L[k] + ' ' + vnd(r[k]) + ' → ' + vnd(next[k]) : k === 'startDate' || k === 'endDate' ? L[k] + ' ' + ymdVi(r[k]) + ' → ' + ymdVi(next[k]) : L[k]);
  if (!changes.length) return res.status(400).json({ error: 'Không có thay đổi nào để lưu.' });
  Object.assign(r, next);
  const reason = str(b.reason, 200);
  r.history = (r.history || []).concat({ at: Date.now(), edit: true, by, note: ('Sửa ' + changes.join('; ') + (reason ? ' — ' + reason : '')).slice(0, 1000) });
  r.updatedAt = Date.now(); r.updatedBy = by;
  writeFile('registrations.json', list);
  res.json(r);
});

// ─── Tiếng Anh tự dịch bằng AI (lib/translate.js) ───────────────────────────
router.get('/translate/status', staffOk, (req, res) => res.json(translate.status()));
// dịch mọi chỗ còn thiếu tiếng Anh; wait=1: chờ dịch xong mới trả lời (tối đa 2 phút)
router.post('/translate/run', adminOnly, async (req, res) => {
  if (!translate.enabled()) return res.status(400).json({ error: 'Chưa bật dịch tự động hoặc chưa có khóa API.' });
  for (const k of ['cms', 'product', 'settings', 'page', 'ranking']) translate.queue(k, null);
  if ((req.body || {}).wait) await translate.idle(120000);
  res.json(translate.status());
});
router.post('/translate/test', adminOnly, limit('aitest', 10), async (req, res) => res.json(await translate.test()));

// kênh báo đơn mới (Telegram / email cấu hình trong .env)
router.get('/notify/status', adminOnly, (req, res) => res.json({ ...notify.channels(), vars: notify.vars }));
// gửi thử: { kind: 'order' | 'registration' | 'consult', customer: true = mẫu email gửi khách (tới email nhận thông báo của shop) }
router.post('/notify/test', adminOnly, limit('notifytest', 10), async (req, res) => {
  const ch = notify.channels(), b = req.body || {};
  if (b.customer) {
    if (!ch.email) return res.status(400).json({ error: 'Cần cài SMTP và "Email nhận thông báo" trước — email thử sẽ gửi tới địa chỉ đó.' });
  } else if (!ch.telegram && !ch.email) return res.status(400).json({ error: 'Chưa cài kênh nào. Điền Telegram hoặc SMTP ở mục Thiết lập → Thông báo.' });
  try { res.json(await notify.test(String(b.kind || ''), !!b.customer)); }
  catch (e) { res.status(500).json({ error: 'Gửi thử lỗi: ' + e.message }); }
});
// xem trước mẫu tin với dữ liệu mẫu (không gửi)
// xem trước giao diện email gửi khách (HTML đầy đủ với dữ liệu mẫu, chữ ký đang sửa) — hiện trong khung ở /admin → Thông báo
router.post('/notify/mail-preview', adminOnly, (req, res) => {
  const b = req.body || {};
  res.json({ html: notify.mailPreview(String(b.kind || ''), String(b.subject || '').slice(0, 200), String(b.body || '').slice(0, 4000), b.sign) });
});
router.post('/notify/preview', adminOnly, (req, res) => {
  const b = req.body || {};
  res.json(notify.preview(String(b.kind || ''), String(b.title || b.subject || '').slice(0, 200), String(b.body || '').slice(0, 4000)));
});

router.get('/stats', staffOk, (req, res) => {
  const orders = read('orders.json', []), regs = read('registrations.json', []), cons = read('consults.json', []);
  const live = orders.filter(o => o.status !== 'cancelled');
  const since = Date.now() - 30 * 864e5;
  // tiền đã thu (theo ngày ghi nhận tiền) / chờ thu: đơn chưa nhận tiền, đăng ký còn phải trả (đều chưa hủy)
  // đã thu = tiền đã nhận − tiền đã hoàn cho khách (mỗi khoản tính theo ngày của nó)
  const paidSum = (l, from) => l.filter(x => x.paid && (!from || (Number(x.paidAt) || 0) >= from)).reduce((s, x) => s + (Number(x.paidAmount) || 0), 0)
    - l.filter(x => x.paid && x.refunded && (!from || (Number(x.refundAt) || 0) >= from)).reduce((s, x) => s + (Number(x.refundAmount) || 0), 0);
  const waitO = orders.filter(o => !o.paid && o.status !== 'cancelled');
  const waitR = regs.filter(r => !r.paid && r.status !== 'cancelled' && dueOf('registrations', r) > 0);
  const today = vnToday(), soon = addDays(today, 7), mem = regs.filter(r => r.status === 'enrolled');
  res.json({
    orders: { total: orders.length, new: orders.filter(o => o.status === 'new').length, revenue: live.reduce((s, o) => s + (o.total || 0), 0), revenue30: live.filter(o => o.createdAt >= since).reduce((s, o) => s + (o.total || 0), 0) },
    registrations: { total: regs.length, new: regs.filter(r => r.status === 'new').length },
    consults: { total: cons.length, new: cons.filter(c => c.status === 'new').length },
    subscribers: read('subscribers.json', []).length,
    lowStock: products().filter(p => p.visible !== false && p.stock <= settings.all().shop.lowStock).map(p => ({ id: p.id, name: p.name, stock: p.stock })),
    money: {
      collected: paidSum(orders) + paidSum(regs), collected30: paidSum(orders, since) + paidSum(regs, since),
      orders: { collected: paidSum(orders), collected30: paidSum(orders, since) },
      registrations: { collected: paidSum(regs), collected30: paidSum(regs, since) },
      pending: waitO.reduce((s, o) => s + (Number(o.total) || 0), 0) + waitR.reduce((s, r) => s + dueOf('registrations', r), 0),
      pendingCount: waitO.length + waitR.length, pendingOrders: waitO.length, pendingRegs: waitR.length,
    },
    members: {
      total: mem.length, active: mem.filter(r => !r.endDate || r.endDate >= today).length,
      expiring: mem.filter(r => r.endDate && r.endDate >= today && r.endDate <= soon).length, expired: mem.filter(r => r.endDate && r.endDate < today).length,
    },
  });
});

/* ─── Sao lưu & khôi phục (chỉ admin) ──────────────────────────────────────────
   Một file JSON gồm mọi data/*.json (kể cả tài khoản — chỉ có mã băm mật khẩu). Ảnh / video tải lên (public/assets/uploads) KHÔNG nằm trong file. */
const dataFiles = () => fs.readdirSync(DATA_DIR).filter(f => /^[\w-][\w.-]*\.json$/.test(f) && fs.statSync(path.join(DATA_DIR, f)).isFile());
const stampOf = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
router.get('/backup', adminOnly, (req, res) => {
  const files = {};
  for (const f of dataFiles()) { try { files[f] = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); } catch (e) { console.warn('[sao lưu] bỏ qua ' + f + ': ' + e.message); } }
  res.setHeader('Content-Disposition', `attachment; filename="dapper-combat-sao-luu-${stampOf()}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ app: 'dapper-combat', version: 1, createdAt: Date.now(), createdBy: req.user.email, files });
  writeFile('launch.json', { ...launchData(), lastBackupAt: Date.now() }); // cho mục "Sao lưu" ở Chuẩn bị chạy thật
});
/* Sao lưu tự động: mỗi ngày máy chủ tự lưu một bản (cùng định dạng với bản tải tay) vào data/backups, giữ 14 bản gần nhất.
   Bản này nằm trên cùng máy chủ với web → cứu được khi lỡ tay xóa / sửa sai, KHÔNG thay cho việc tải bản sao lưu về máy mỗi tuần. */
const BK_DIR = path.join(DATA_DIR, 'backups'), BK_KEEP = 14, BK_NAME = /^tu-dong-\d{8}-\d{4}\.json$/;
const autoBackups = () => (fs.existsSync(BK_DIR) ? fs.readdirSync(BK_DIR).filter(f => BK_NAME.test(f)).sort().reverse()
  .map(f => { const st = fs.statSync(path.join(BK_DIR, f)); return { name: f, size: st.size, at: st.mtimeMs }; }) : []);
function autoBackup(force) {
  try {
    const list = autoBackups();
    if (!force && list.length && Date.now() - list[0].at < 23 * 3600e3) return null;
    const files = {};
    for (const f of dataFiles()) { try { files[f] = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); } catch (e) { /* file đang ghi dở → bỏ qua lần này */ } }
    if (!fs.existsSync(BK_DIR)) fs.mkdirSync(BK_DIR, { recursive: true });
    const name = 'tu-dong-' + stampOf() + '.json', tmp = path.join(BK_DIR, name + '.tmp');
    fs.writeFileSync(tmp, JSON.stringify({ app: 'dapper-combat', version: 1, createdAt: Date.now(), createdBy: 'tự động', files }));
    fs.renameSync(tmp, path.join(BK_DIR, name));
    for (const old of autoBackups().slice(BK_KEEP)) fs.unlinkSync(path.join(BK_DIR, old.name));
    return name;
  } catch (e) { console.warn('[sao lưu tự động] ' + e.message); return null; }
}
router.autoBackup = autoBackup;
router.get('/backup/auto', adminOnly, (req, res) => res.json({ keep: BK_KEEP, list: autoBackups() }));
router.post('/backup/auto', adminOnly, limit('bk-auto', 10), (req, res) => { const name = autoBackup(true); return name ? res.status(201).json({ name, list: autoBackups() }) : res.status(500).json({ error: 'Chưa tạo được bản sao lưu. Thử lại sau ít phút.' }); });
router.get('/backup/auto/:name', adminOnly, (req, res) => {
  const name = String(req.params.name);
  if (!BK_NAME.test(name) || !fs.existsSync(path.join(BK_DIR, name))) return res.status(404).json({ error: 'Không tìm thấy bản sao lưu này.' });
  res.setHeader('Content-Disposition', `attachment; filename="dapper-combat-${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.type('application/json').send(fs.readFileSync(path.join(BK_DIR, name)));
});
const LIST_FILES = ['orders.json', 'registrations.json', 'consults.json', 'subscribers.json', 'products.json', 'users.json', 'pages.json', 'maillog.json', 'fighters.json', 'events.json', 'divisions.json', 'ledger.json', 'stock-moves.json'];
const OBJ_FILES = ['settings.json', 'cms.json', 'promo-usage.json', 'launch.json', 'ctv.json', 'partner.json'];
const FILE_VI = { 'orders.json': 'đơn hàng', 'registrations.json': 'đăng ký khóa học', 'consults.json': 'yêu cầu tư vấn', 'subscribers.json': 'người nhận tin', 'products.json': 'sản phẩm',
  'users.json': 'tài khoản', 'pages.json': 'trang phụ', 'maillog.json': 'nhật ký gửi tin', 'settings.json': 'thiết lập', 'cms.json': 'nội dung website', 'promo-usage.json': 'lượt dùng mã giảm giá', 'ctv.json': 'mã cộng tác viên (CTV)', 'partner.json': 'trang Hợp tác với chúng tôi',
  'fighters.json': 'võ sĩ (Academy Ranking)', 'events.json': 'sự kiện (Academy Ranking)', 'divisions.json': 'hạng cân (Academy Ranking)', 'ledger.json': 'sổ thu chi (kế toán nội bộ)', 'stock-moves.json': 'phiếu kho (nhập / xuất / kiểm kê)', 'launch.json': 'danh sách chuẩn bị chạy thật' };
router.post('/backup/restore', adminOnly, express.json({ limit: '200mb' }), (req, res) => {
  const b = req.body || {}, bad = m => res.status(400).json({ error: m });
  if (b.app !== 'dapper-combat' || b.version !== 1 || !b.files || typeof b.files !== 'object' || Array.isArray(b.files)) return bad('File này không phải bản sao lưu của Dapper Combat (hoặc đã bị hỏng).');
  const names = Object.keys(b.files);
  if (!names.length) return bad('Bản sao lưu không có dữ liệu.');
  for (const n of names) {
    const v = b.files[n];
    if (!/^[\w-][\w.-]*\.json$/.test(n) || n.includes('..')) return bad('Tên file không hợp lệ trong bản sao lưu: ' + n);
    if (v === null || typeof v !== 'object') return bad('Dữ liệu ' + (FILE_VI[n] || n) + ' bị hỏng.');
    if (LIST_FILES.includes(n) && !Array.isArray(v)) return bad('Dữ liệu ' + FILE_VI[n] + ' bị hỏng (cần là danh sách).');
    if (OBJ_FILES.includes(n) && Array.isArray(v)) return bad('Dữ liệu ' + FILE_VI[n] + ' bị hỏng.');
  }
  for (const n of ['orders.json', 'registrations.json', 'consults.json', 'products.json']) {
    if (b.files[n] && b.files[n].some(x => !x || typeof x !== 'object' || !x.id)) return bad('Dữ liệu ' + FILE_VI[n] + ' bị hỏng (thiếu mã).');
  }
  const us = b.files['users.json'];
  if (us) {
    if (us.some(u => !u || typeof u.id !== 'string' || typeof u.email !== 'string' || typeof u.password !== 'string')) return bad('Dữ liệu tài khoản bị hỏng.');
    if (!us.some(u => u.role === 'admin')) return bad('Bản sao lưu không có tài khoản admin nào — không khôi phục để tránh bị khóa khỏi trang quản trị.');
  }
  // cất bản hiện tại trước khi ghi đè
  const dir = 'truoc-khoi-phuc-' + stampOf() + '-' + crypto.randomBytes(2).toString('hex');
  fs.mkdirSync(path.join(DATA_DIR, dir), { recursive: true });
  for (const f of dataFiles()) fs.copyFileSync(path.join(DATA_DIR, f), path.join(DATA_DIR, dir, f));
  for (const n of names) writeFile(n, b.files[n]); // khóa đăng nhập (data/.jwt-secret) giữ nguyên, không nằm trong bản sao lưu
  res.json({
    ok: true, savedTo: 'data/' + dir, createdAt: Number(b.createdAt) || null,
    restored: names.map(n => ({ file: n, label: FILE_VI[n] || n, count: Array.isArray(b.files[n]) ? b.files[n].length : null })),
  });
});

/* ─── Chuẩn bị chạy thật (/admin → Chuẩn bị chạy thật) ─────────────────────────
   Tự kiểm tra những việc cần xong trước khi mở website cho khách, kèm chỗ sửa trong /admin.
   Việc không tự kiểm tra được (Google Search Console, định nghĩa "tiêu chuẩn") thì chủ shop tự đánh dấu — lưu ở data/launch.json. */
const ranking = require('../lib/ranking');
const LAUNCH_MANUAL = ['gsc', 'standard'];
const POLICY_SLUGS = ['chinh-sach-doi-tra', 'chinh-sach-thanh-toan', 'chinh-sach-bao-mat', 'dieu-khoan-su-dung', 'chinh-sach-gia', 'tiep-nhan-giai-quyet-khieu-nai', 'dieu-kien-han-che-cung-cap'];
const DEMO_FIGHTER = /^vs\d\d$/, DEMO_EVENT = /^sk\d\d$/;
function launchData() { const d = read('launch.json', { manual: {}, lastBackupAt: 0 }); d.manual = d.manual && typeof d.manual === 'object' ? d.manual : {}; return d; }
// dung lượng file ảnh / video trên máy chủ (KB) — link ngoài (https://) không đo
function mediaKB(url) {
  const m = /^\/assets\/(media|uploads)\/([\w.-]+)$/.exec(String(url || ''));
  if (!m) return 0;
  const p = m[1] === 'uploads' ? path.join(UPLOAD_DIR, m[2]) : path.join(__dirname, '..', 'public', 'assets', 'media', m[2]);
  try { return fs.statSync(p).size / 1024; } catch { return 0; }
}
const kbText = n => (n >= 1000 ? (n / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' MB' : Math.round(n).toLocaleString('vi-VN') + ' KB');
function launchItems(req) {
  const ld = launchData(), st = settings.all(), d = cms.data(), ct = cms.contactConfig(), pay = d.payment || {};
  const site = String(st.notify.siteUrl || process.env.SITE_URL || '').replace(/\/+$/, '');
  const items = [];
  // ok: true = xong · false = cần làm · null = không bắt buộc (chưa làm)
  const add = (group, id, title, ok, detail, href, extra) => items.push({ group, id, title, status: ok ? 'done' : ok === null ? 'optional' : 'todo', detail, href: href || '', ...(extra || {}) });
  const manual = id => { const m = ld.manual[id]; return m ? { manual: true, doneAt: m.at, doneBy: m.by } : { manual: true }; };

  // ── Thông tin trên website
  const G1 = 'Thông tin trên website';
  const phoneOk = !!ct.phone && !/x{3}/i.test(ct.phone);
  add(G1, 'hotline', 'Số hotline thật', phoneOk, phoneOk ? 'Đang dùng ' + ct.phone + '.' : 'Đang là số tạm “0909 xxx xxx” — khách bấm gọi sẽ không liên lạc được.', '#/cms-contact');
  const biz = [['company', 'tên doanh nghiệp / hộ kinh doanh'], ['taxId', 'mã số thuế'], ['email', 'email liên hệ']].filter(([k]) => !String(ct[k] || '').trim()).map(([, l]) => l);
  add(G1, 'business', 'Thông tin doanh nghiệp ở chân trang', !biz.length,
    biz.length ? 'Còn thiếu: ' + biz.join(', ') + '. Website bán hàng cần ghi rõ chủ website ở chân trang.' : 'Đã có tên doanh nghiệp, mã số thuế và email.', '#/cms-contact');
  const pol = pages.all().filter(p => POLICY_SLUGS.includes(p.slug));
  const draft = pol.filter(p => !p.published || /Bản nháp/.test(String((p.body || {}).vi || '')));
  add(G1, 'policies', 'Trang chính sách (giao hàng – đổi trả – hoàn tiền, thanh toán, bảo mật, điều khoản, giá, khiếu nại, điều kiện cung cấp)', pol.length > 0 && !draft.length,
    draft.length ? 'Còn ' + draft.length + ' trang là bản nháp hoặc chưa bật: ' + draft.map(p => (p.title || {}).vi || p.slug).join(', ') + '. Đọc lại, sửa đúng thông tin rồi bật “Hiện trên web”.'
      : pol.length ? 'Đã bật ' + pol.length + ' trang chính sách.' : 'Chưa có trang chính sách nào.', '#/pages');
  add(G1, 'standard', 'Định nghĩa “tiêu chuẩn” trong cam kết Truyền Nghề', !!ld.manual.standard,
    'Ghi rõ thế nào là đạt “tiêu chuẩn” ở trang Truyền Nghề (Nội dung website → Chữ trên trang → Truyền Nghề), xong thì đánh dấu.', '#/cms-text/career', manual('standard'));
  const fs0 = ranking.fighters(), es0 = ranking.events();
  const nf = fs0.filter(f => DEMO_FIGHTER.test(f.id)).length, ne = es0.filter(e => DEMO_EVENT.test(e.id)).length;
  add(G1, 'demoRanking', 'Thay dữ liệu mẫu ở Academy Ranking', !nf && !ne,
    nf || ne ? 'Còn ' + nf + ' võ sĩ mẫu (ảnh minh họa) và ' + ne + ' sự kiện mẫu. Nhập võ sĩ thật rồi bấm “Xóa dữ liệu mẫu” ở màn Võ sĩ.' : 'Không còn dữ liệu mẫu.', '#/fighters');
  const seed = seedProducts();
  const demoP = products().filter(p => p.visible !== false && seed.some(s => s.id === p.id && s.name === p.name && s.price === p.price && s.img === p.img));
  add(G1, 'demoProducts', 'Thay sản phẩm mẫu ở Shop', !demoP.length,
    demoP.length ? demoP.length + ' sản phẩm vẫn y nguyên dữ liệu mẫu (tên, giá, ảnh): ' + demoP.slice(0, 3).map(p => p.name).join(', ') + (demoP.length > 3 ? '…' : '') + '. Sửa đúng giá, ảnh, tồn kho thật hoặc ẩn đi.'
      : 'Sản phẩm đang bán đều đã sửa thông tin.', '#/products');
  const heavy = [];
  for (const m of cms.catalog().media || []) {
    if (m.hidden || !m.rec || !m.rec.maxKB) continue;
    const size = mediaKB(cms.mediaUrl(m.key));
    if (size > m.rec.maxKB * 1.05) heavy.push((m.label || m.key) + ' (' + kbText(size) + ', tối đa ' + kbText(m.rec.maxKB) + ')');
  }
  add(G1, 'media', 'Ảnh / video không vượt dung lượng tối đa', !heavy.length,
    heavy.length ? heavy.length + ' file nặng hơn mức cho phép, làm trang tải chậm: ' + heavy.slice(0, 4).join('; ') + (heavy.length > 4 ? '…' : '') + '. Tải lại file nhẹ hơn — xem “Yêu cầu file” dưới từng ảnh / video.'
      : 'Mọi ảnh / video trên trang đều trong mức dung lượng cho phép.', '#/cms-media');

  // ── Bán hàng & thanh toán
  const G2 = 'Bán hàng & thanh toán';
  const bankOk = !!(pay.bankBin && pay.bankAccount && pay.bankHolder);
  add(G2, 'bank', 'Tài khoản nhận chuyển khoản (mã VietQR)', bankOk,
    bankOk ? ((cms.banks.find(b => b[0] === pay.bankBin) || [])[1] || 'Ngân hàng') + ' · ' + pay.bankHolder + '.' : 'Chưa có — khách đặt hàng sẽ không có mã QR để chuyển khoản.', '#/cms-payment');
  const ch = notify.channels(), via = [ch.telegram && 'Telegram', ch.email && 'Email'].filter(Boolean);
  add(G2, 'notify', 'Báo đơn mới qua Telegram hoặc email', via.length > 0,
    via.length ? 'Đang báo qua ' + via.join(' và ') + '.' : 'Chưa cài — đơn hàng, đăng ký mới chỉ thấy khi mở trang quản trị.', '#/set-notify');
  const pr = payments.ready(), online = [pr.sepay && 'SePay', pr.vnpay && 'VNPay', pr.installment && 'Trả góp'].filter(Boolean);
  add(G2, 'payOnline', 'Thanh toán online (SePay / VNPay)', online.length ? true : null,
    online.length ? 'Đang bật ' + online.join(', ') + '.' : 'Không bắt buộc. Chưa cài thì khách vẫn quét mã VietQR, bạn đối chiếu sao kê rồi bật “Đã nhận tiền”.', '#/set-payments');

  // ── Hosting & tên miền
  const G3 = 'Hosting & tên miền';
  const admins = read('users.json', []).filter(u => u.role === 'admin');
  const weak = admins.filter(u => checkPw(DEFAULT_PW, u.password)), defMail = admins.filter(u => u.email === 'admin@dappercombat.com');
  add(G3, 'account', 'Tài khoản quản trị an toàn', !weak.length && !defMail.length,
    weak.length ? 'Còn tài khoản admin dùng mật khẩu mặc định — đổi ngay (nút “Đổi mật khẩu” cuối menu trái).'
      : defMail.length ? 'Tài khoản admin đang dùng email mặc định admin@dappercombat.com. Tạo tài khoản admin bằng email của bạn rồi xóa tài khoản này (hoặc đặt ADMIN_EMAIL trên hosting trước lần chạy đầu).'
        : 'Tài khoản admin dùng email riêng và mật khẩu đã đổi.', '#/users');
  const siteOk = /^https:\/\//.test(site) && !/localhost|127\.0\.0\.1/.test(site);
  add(G3, 'siteUrl', 'Địa chỉ website (tên miền)', siteOk,
    siteOk ? 'Đang dùng ' + site + '.' : 'Điền địa chỉ website có https (vd https://dappercombat.vn) — dùng cho link chuẩn trên Google, ảnh chia sẻ Facebook, link trong email.', '#/set-notify');
  add(G3, 'https', 'Bảo mật HTTPS (ổ khóa trên trình duyệt)', !!req.secure,
    req.secure ? 'Trang quản trị đang mở bằng https://.' : 'Đang mở bằng http:// — bật SSL miễn phí cho tên miền ở hosting. Website chạy sau proxy của hosting thì đặt biến TRUST_PROXY=1.', '');
  const dirsOk = !!(process.env.DC_DATA_DIR && process.env.DC_UPLOAD_DIR);
  add(G3, 'dataDir', 'Dữ liệu lưu ngoài thư mục code', dirsOk,
    dirsOk ? 'Đã đặt DC_DATA_DIR và DC_UPLOAD_DIR — cập nhật code không làm mất đơn hàng, ảnh.'
      : 'Trên hosting, thêm biến môi trường DC_DATA_DIR=~/dapper-data/data và DC_UPLOAD_DIR=~/dapper-data/uploads rồi Redeploy. Thiếu bước này, mỗi lần cập nhật code sẽ mất đơn hàng và ảnh đã tải.', '');
  add(G3, 'gsc', 'Khai báo website với Google Search Console', !!ld.manual.gsc,
    'Vào search.google.com/search-console → thêm tên miền → Sơ đồ trang web → gửi ' + (siteOk ? site : 'https://<tên-miền>') + '/sitemap.xml. Xong thì đánh dấu.', 'https://search.google.com/search-console', manual('gsc'));
  add(G3, 'pixel', 'Facebook Pixel (nếu chạy quảng cáo)', st.brand.fbPixel ? true : null,
    st.brand.fbPixel ? 'Đã gắn Pixel ' + st.brand.fbPixel + '.' : 'Không bắt buộc. Dán ID Pixel khi bắt đầu chạy quảng cáo Facebook.', '#/set-brand');
  add(G3, 'private', 'Mở website cho khách', !st.brand.private,
    st.brand.private ? 'Đang bật chế độ riêng tư — khách chỉ thấy trang “Sắp ra mắt”, Google chưa thấy website. Làm xong các mục trên thì tắt ở Thương hiệu & menu.'
      : 'Website đang mở cho mọi người.', '#/set-brand');
  const lastBk = Number(ld.lastBackupAt) || 0;
  add(G3, 'backup', 'Sao lưu dữ liệu trong 7 ngày qua', !!lastBk && Date.now() - lastBk < 7 * 864e5,
    (lastBk ? 'Lần tải gần nhất: ' + new Date(lastBk + 7 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('/') + '. ' : 'Chưa tải bản sao lưu lần nào. ') +
      'Nên tải mỗi tuần, kèm chép thư mục ảnh đã tải lên.', '#/backup');
  return items;
}
router.get('/admin/launch', adminOnly, (req, res) => res.json({ items: launchItems(req), production: process.env.NODE_ENV === 'production' }));
router.put('/admin/launch', adminOnly, (req, res) => {
  const id = String((req.body || {}).id || '');
  if (!LAUNCH_MANUAL.includes(id)) return res.status(400).json({ error: 'Mục này tự kiểm tra, không đánh dấu tay được.' });
  const d = launchData();
  if (req.body.done) d.manual[id] = { at: Date.now(), by: req.user.email }; else delete d.manual[id];
  writeFile('launch.json', d);
  res.json({ items: launchItems(req), production: process.env.NODE_ENV === 'production' });
});

// ─── Kho hàng + Kế toán nội bộ — routes/books.js ─────────────────────────
require('./books')(router, { adminOnly, staffOk, read, writeFile, products, genId, makeCode, int, str, VKEY, variantText, sumBy, needOf, shortages, shortText,
  applyNeed, costOf, newConfirm, markPaid, SOURCES, settings });

// ─── Academy Ranking (võ sĩ, sự kiện, kết quả) — routes/ranking.js ─────────
require('./ranking')(router, { adminOnly, staffOk });

module.exports = router;
