/*
 * Vẽ ảnh bìa + sơ đồ cho đợt bài "Kiến thức Boxing" thứ 2 (tools/kien-thuc/articles-2.js)
 * cùng kiểu với ve-hinh.py (đợt 1): dựng HTML rồi chụp bằng Chrome / Edge ẩn (tests/lib/cdp.js), không cần Python.
 *   node tools/kien-thuc/ve-hinh-2.js            → ghi vào public/assets/img/kien-thuc
 *   node tools/kien-thuc/ve-hinh-2.js <thư mục>  → ghi vào thư mục khác (xem thử)
 * Phông chữ tải từ Google Fonts (cần mạng): Barlow Condensed, Roboto Mono, Inter.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { Browser } = require('../../tests/lib/cdp');

const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../public/assets/img/kien-thuc'));
const INK = '#0B0B0B', RED = '#D4372E', PAPER = '#F7F4F0', LINE = '#DCD6CE';
const HEAD = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800;900&family=Roboto+Mono:wght@400;500;700&family=Inter:wght@400;600&display=block&subset=vietnamese">
<style>*{box-sizing:border-box;margin:0;padding:0}body{background:#fff}.d{font-family:'Barlow Condensed'}.m{font-family:'Roboto Mono'}.t{font-family:Inter,Arial}</style>`;

// ─── biểu tượng nét (viewBox 0 0 212 212) ───
const G = (s, inner) => `<g fill="none" stroke="${RED}" stroke-width="${s}" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;
const ICONS = {
  // bàn tay quấn băng: nắm đấm + các vòng băng chéo
  wrap: s => G(s, '<path d="M58 70 Q58 46 82 46 L138 46 Q160 46 160 70 L160 118 Q160 150 128 150 L90 150 Q58 150 58 118 Z"/><path d="M58 92 Q40 92 40 110 Q40 128 60 128"/><path d="M82 46 V78 M108 46 V78 M134 46 V78"/><rect x="76" y="150" width="68" height="40" rx="4"/><path d="M76 164 L144 176 M76 178 L120 190"/>'),
  // ngọn lửa (calo)
  flame: s => G(s, '<path d="M106 26 C120 60 160 78 160 128 C160 162 136 186 106 186 C76 186 52 162 52 128 C52 98 72 84 80 62 C88 82 96 88 104 92 C104 70 100 48 106 26 Z"/><path d="M106 186 C90 186 80 172 80 156 C80 136 98 128 104 112 C112 130 132 138 132 158 C132 174 122 186 106 186 Z"/>'),
  // hai găng đối nhau (so sánh các môn)
  versus: s => G(s, '<g transform="translate(-14 10) scale(.82)"><path d="M70 74 Q70 40 106 40 Q142 40 142 78 L142 122 Q142 138 126 140 L82 140 Q66 140 66 124 L66 106 Q48 102 50 86 Q53 72 70 80 Z"/><rect x="74" y="140" width="60" height="34" rx="3"/></g><g transform="translate(226 10) scale(-.82 .82)"><path d="M70 74 Q70 40 106 40 Q142 40 142 78 L142 122 Q142 138 126 140 L82 140 Q66 140 66 124 L66 106 Q48 102 50 86 Q53 72 70 80 Z"/><rect x="74" y="140" width="60" height="34" rx="3"/></g><path d="M106 30 V60 M106 150 V182"/>'),
  // lộ trình: đường chấm + 3 mốc + cờ
  road: s => G(s, '<path d="M40 160 C80 160 60 110 106 110 S150 60 172 50" stroke-dasharray="2 16"/><circle cx="40" cy="160" r="12"/><circle cx="106" cy="110" r="12"/><path d="M166 26 V70 M166 28 H196 L188 40 L196 52 H166"/>'),
  // nhịp tim (sức khỏe, tự tin)
  pulse: s => G(s, '<path d="M106 178 C60 146 28 116 28 80 C28 56 46 38 70 38 C86 38 98 46 106 60 C114 46 126 38 142 38 C166 38 184 56 184 80 C184 116 152 146 106 178 Z"/><path d="M44 104 H82 L94 80 L110 130 L124 96 L132 104 H168"/>'),
};

function cover(title, red, topic, icon) {
  const t = red ? title.replace(red, `<span style="color:${RED}">${red}</span>`) : title;
  return HEAD + `<div id="x" style="width:1600px;height:900px;background:${INK};position:relative;overflow:hidden;color:#fff">
<div style="position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.025) 0 2px,transparent 2px 22px)"></div>
<div style="position:absolute;right:-120px;top:50%;transform:translateY(-50%);width:820px;height:820px;border-radius:50%;background:radial-gradient(circle,rgba(212,55,46,.20),rgba(212,55,46,0) 65%)"></div>
<svg viewBox="0 0 212 212" style="position:absolute;right:110px;top:190px;width:520px;height:520px;opacity:.95">${ICONS[icon](5)}</svg>
<div style="position:absolute;left:110px;top:120px;width:900px">
 <div class="m" style="display:flex;align-items:center;gap:18px;font-size:26px;letter-spacing:.18em;color:#bdbdbd;font-weight:500"><span style="width:56px;height:3px;background:${RED}"></span>KIẾN THỨC BOXING · ${topic.toUpperCase()}</div>
 <div class="d" style="margin-top:42px;font-size:112px;line-height:1.14;font-weight:800;text-transform:uppercase;letter-spacing:.01em">${t}</div>
</div>
<div class="d" style="position:absolute;left:110px;bottom:84px;font-size:36px;font-weight:900;letter-spacing:.2em">DAPPER COMBAT</div>
<div class="m" style="position:absolute;right:110px;bottom:92px;font-size:22px;letter-spacing:.16em;color:#8a8a8a">DAPPERVIETNAM.COM</div>
</div>`;
}

const frame = (title, inner, note) => HEAD + `<div id="x" style="width:1600px;background:${PAPER};padding:80px 90px 76px;color:${INK}">
<div class="m" style="display:flex;align-items:center;gap:14px;font-size:22px;letter-spacing:.16em;color:#6b6b6b;font-weight:500"><span style="width:44px;height:3px;background:${RED}"></span>DAPPER COMBAT · KIẾN THỨC BOXING</div>
<div class="d" style="font-size:72px;font-weight:800;text-transform:uppercase;margin:22px 0 46px;line-height:1">${title}</div>${inner}
${note ? `<div class="t" style="margin-top:34px;font-size:27px;line-height:1.5;color:#3a3a3a">${note}</div>` : ''}</div>`;

// 8 bước quấn băng tay
const STEPS = [['Móc ngón cái', 'Xòe tay, móc vòng đầu băng vào ngón cái'], ['Cổ tay 3 vòng', 'Quấn ngay trên xương cổ tay, băng phẳng'],
  ['Vòng ngón cái', 'Chéo qua mu bàn tay, vòng gốc ngón cái'], ['Khớp ngón 3 vòng', 'Qua lòng bàn tay, phủ kín khớp ngón'],
  ['Chữ X', 'Chéo mu bàn tay → ngón cái → cổ tay'], ['Đan 3 kẽ ngón', 'Út–áp út, áp út–giữa, giữa–trỏ'],
  ['Thêm 1 vòng', 'Quấn lại khớp ngón, giữ các đường đan'], ['Khóa cổ tay', 'Quấn hết băng quanh cổ tay, dán khóa']];
const steps = frame('Quấn băng tay 8 bước', `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:22px">${STEPS.map(([h, n], i) =>
  `<div style="background:#fff;border:2px solid ${i === 0 || i === 7 ? RED : LINE};padding:28px 26px 26px;display:flex;flex-direction:column;gap:12px;min-height:250px">
<div class="d" style="font-size:64px;font-weight:900;line-height:.9;color:${RED}">${String(i + 1).padStart(2, '0')}</div>
<div class="d" style="font-size:40px;font-weight:800;line-height:1.05;text-transform:uppercase">${h}</div>
<div class="t" style="font-size:24px;line-height:1.4;color:#3a3a3a">${n}</div></div>`).join('')}</div>`,
'Luôn <b>xòe các ngón</b> khi quấn · giữ băng <b>phẳng, không xoắn</b> · quấn xong đầu ngón <b>không tê, không tím</b>.');

// calo mỗi giờ theo Compendium 2024 (MET × kg)
const KC = [['Đánh bao', 5.8], ['Sparring', 7.8], ['Bài tập mô phỏng hiệp đấu', 9.3], ['Đấu trên võ đài', 12.3]], MAX = 12.3 * 70;
const bar = (v, c) => `<div style="display:flex;align-items:center;gap:18px"><div style="height:26px;width:${Math.round(v / MAX * 700)}px;background:${c}"></div><div class="d" style="font-size:38px;font-weight:800;color:${c === RED ? RED : INK}">${v.toLocaleString('vi-VN')}</div></div>`;
const calo = frame('Calo mỗi giờ tập Boxing', `<div style="display:flex;gap:34px;margin:-14px 0 26px" class="m"><span style="display:flex;align-items:center;gap:10px;font-size:22px;letter-spacing:.1em;color:#6b6b6b"><i style="width:30px;height:16px;background:#8a8580"></i>NGƯỜI 60 KG</span><span style="display:flex;align-items:center;gap:10px;font-size:22px;letter-spacing:.1em;color:#6b6b6b"><i style="width:30px;height:16px;background:${RED}"></i>NGƯỜI 70 KG</span></div>` +
  KC.map(([n, met]) => `<div style="display:grid;grid-template-columns:500px 1fr;align-items:center;padding:24px 0;border-top:2px solid ${LINE}">
<div><div class="d" style="font-size:42px;font-weight:800;line-height:1.05">${n}</div><div class="m" style="font-size:22px;color:#6b6b6b;margin-top:6px">${String(met).replace('.', ',')} MET</div></div>
<div style="display:grid;gap:10px">${bar(Math.round(met * 60), '#8a8580')}${bar(Math.round(met * 70), RED)}</div></div>`).join('') + `<div style="border-top:2px solid ${LINE}"></div>`,
'Ước tính kcal/giờ = MET × cân nặng (kg). Buổi tập thật có khởi động, nghỉ giữa hiệp nên tổng calo thấp hơn. Nguồn: Compendium of Physical Activities 2024.');

// so sánh 3 môn
const Y = `<span style="color:${RED}">✓</span>`, N = '<span style="color:#b9b2a9">—</span>';
const ROWS = [['Đấm', Y, Y, Y], ['Đá', N, Y, Y], ['Gối', N, '<span style="font-size:30px">Tùy luật</span>', Y], ['Chỏ', N, '<span style="font-size:30px">Thường cấm</span>', Y], ['Ôm ghì (clinch)', '<span style="font-size:30px">Bị tách</span>', '<span style="font-size:30px">Hạn chế</span>', Y]];
const cell = (h, head) => `<div class="d" style="padding:22px 10px;text-align:center;font-size:${head ? 44 : 52}px;font-weight:800;${head ? 'text-transform:uppercase;' : ''}">${h}</div>`;
const mon = frame('Boxing · Kickboxing · Muay Thai', `<div style="display:grid;grid-template-columns:420px repeat(3,1fr);align-items:center;border-bottom:3px solid ${INK}">
<div></div>${cell('Boxing', 1)}${cell('Kickboxing', 1)}${cell('Muay Thai', 1)}</div>` +
  ROWS.map(r => `<div style="display:grid;grid-template-columns:420px repeat(3,1fr);align-items:center;border-bottom:2px solid ${LINE}"><div class="d" style="font-size:42px;font-weight:800">${r[0]}</div>${r.slice(1).map(c => cell(c)).join('')}</div>`).join(''),
'Boxing chỉ dùng tay nên học nhanh nền tảng đấm, di chuyển, phòng thủ — kỹ năng này dùng được cả khi chuyển sang Kickboxing hay Muay Thai.');

// lộ trình 12 tuần (tham khảo)
const PH = [['Tuần 1–4', 'Nền tảng', ['Tư thế thủ, di chuyển', 'Jab, cross, hook, uppercut', 'Shadow, bao, thể lực nền']],
  ['Tuần 5–8', 'Kết hợp', ['Tổ hợp 2–3 đòn', 'Đánh pad cùng HLV', 'Chặn, né, lắc người cơ bản']],
  ['Tuần 9–12', 'Vận dụng', ['Phòng thủ rồi phản đòn', 'Tập đối kháng có kiểm soát*', 'Đánh giá cuối giai đoạn']]];
const lo = frame('Lộ trình 12 tuần tham khảo', `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:26px">${PH.map(([w, h, li], i) =>
  `<div style="background:#fff;border:2px solid ${i === 2 ? RED : LINE};padding:34px 32px 30px;display:flex;flex-direction:column;gap:14px">
<div class="m" style="font-size:24px;color:${RED};font-weight:700;letter-spacing:.1em">${w.toUpperCase()}</div>
<div class="d" style="font-size:58px;font-weight:900;line-height:1;text-transform:uppercase">${h}</div>
<ul class="t" style="list-style:none;display:grid;gap:10px;margin-top:8px;font-size:27px;line-height:1.35;color:#3a3a3a">${li.map(x => `<li style="padding-left:26px;position:relative"><span style="position:absolute;left:0;top:.62em;width:12px;height:3px;background:${RED}"></span>${x}</li>`).join('')}</ul></div>`).join('')}</div>`,
'Tập đều <b>2–3 buổi/tuần</b>. *Chỉ khi HLV đồng ý, đủ găng, bọc răng và bảo hộ.');

const JOBS = [
  ['cover-quan-bang.jpg', cover('Quấn băng tay Boxing đúng cách', 'đúng cách', 'Trang bị', 'wrap')],
  ['cover-giam-can.jpg', cover('Tập Boxing có giảm cân không?', 'giảm cân', 'Sức khỏe', 'flame')],
  ['cover-chon-mon.jpg', cover('Boxing, Kickboxing hay Muay Thai?', 'Muay Thai?', 'Người mới', 'versus')],
  ['cover-12-tuan.jpg', cover('Học Boxing bao lâu thì biết đánh?', 'bao lâu', 'Lộ trình & học phí', 'road')],
  ['cover-con-gai.jpg', cover('Con gái có nên học Boxing?', 'Con gái', 'Người mới', 'pulse')],
  ['so-do-quan-bang.webp', steps], ['so-do-calo.webp', calo], ['so-do-3-mon.webp', mon], ['so-do-12-tuan.webp', lo],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-ve-'));
  const browser = await Browser.launch();
  if (!browser) throw new Error('Không tìm thấy Chrome / Edge (đặt CHROME_PATH)');
  const page = await browser.newPage();
  try {
    await page.viewport(1600, 900, false);
    for (const [name, html] of JOBS) {
      const f = path.join(tmp, name + '.html');
      fs.writeFileSync(f, html);
      await page.goto(pathToFileURL(f).href, { wait: 200 });
      const ok = await page.until(`Promise.all(['800 40px "Barlow Condensed"', '900 40px "Barlow Condensed"', '500 26px "Roboto Mono"', '400 26px Inter']
        .map(f => document.fonts.load(f, 'Ạđ'))).then(r => r.every(a => a.length) ? document.fonts.ready.then(() => 1) : 0)`, 15000);
      if (!ok) throw new Error('Chưa tải được phông chữ (cần mạng) — ' + name);
      const box = await page.eval(`(() => { const r = document.getElementById('x').getBoundingClientRect(); return { width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()`);
      await page.viewport(1600, box.height, false);
      const fmt = name.endsWith('.jpg') ? { format: 'jpeg', quality: 86 } : { format: 'webp', quality: 90 };
      const { data } = await page.send('Page.captureScreenshot', { ...fmt, clip: { x: 0, y: 0, width: box.width, height: box.height, scale: 1 } });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
      console.log(name, box.width + '×' + box.height, Math.round(Buffer.from(data, 'base64').length / 1024) + ' KB');
    }
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error(e.message); process.exit(1); });
