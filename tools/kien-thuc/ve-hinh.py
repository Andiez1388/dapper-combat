# Vẽ ảnh bìa + sơ đồ minh họa cho mục Kiến thức Boxing (render HTML/SVG bằng Chrome → WebP)
# Cách chạy: tải phông bằng `npm pack @fontsource/barlow-condensed @fontsource/roboto-mono` rồi giải nén vào /tmp/fonts; `python3 tools/kien-thuc/ve-hinh.py <thư mục ra>`
import asyncio, os, sys
from playwright.async_api import async_playwright
from PIL import Image

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
F = '/tmp/fonts'
BC = F + '/fontsource-barlow-condensed-5.3.0/files/barlow-condensed-'
RM = F + '/fontsource-roboto-mono-5.3.0/files/roboto-mono-'
def face(fam, base, w):
    return ''.join(f"@font-face{{font-family:'{fam}';font-weight:{w};src:url('file://{base}{sub}-{w}-normal.woff2') format('woff2');unicode-range:{rng}}}"
                   for sub, rng in [('vietnamese', 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB'),
                                     ('latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')])
FONTS = face('BC', BC, 700) + face('BC', BC, 800) + face('BC', BC, 900) + face('RM', RM, 400) + face('RM', RM, 500) + face('RM', RM, 700)
BASE = f"""<style>{FONTS}*{{box-sizing:border-box;margin:0;padding:0}}body{{background:#fff}}
.d{{font-family:'BC';}} .m{{font-family:'RM';}}</style>"""
INK, RED, PAPER, LINE = '#0B0B0B', '#D4372E', '#F7F4F0', '#DCD6CE'

# ─── biểu tượng nét (dùng cho ảnh bìa + sơ đồ) ───
def glove(c=RED, s=6):
    return f'<g fill="none" stroke="{c}" stroke-width="{s}" stroke-linejoin="round" stroke-linecap="round"><path d="M70 74 Q70 40 106 40 Q142 40 142 78 L142 122 Q142 138 126 140 L82 140 Q66 140 66 124 L66 106 Q48 102 50 86 Q53 72 70 80 Z"/><rect x="74" y="140" width="60" height="34" rx="3"/><path d="M78 92 Q106 100 136 90"/></g>'
def guard(c=RED, s=6):
    return f'<g fill="none" stroke="{c}" stroke-width="{s}" stroke-linejoin="round" stroke-linecap="round"><path d="M40 70 Q40 150 106 156 Q172 150 172 70 Q172 50 152 52 L150 96 Q146 126 106 130 Q66 126 62 96 L60 52 Q40 50 40 70 Z"/><path d="M76 60 L78 94 Q82 112 106 114 Q130 112 134 94 L136 60"/></g>'
def checklist(c=RED, s=6):
    rows = ''.join(f'<rect x="40" y="{40+i*40}" width="24" height="24" rx="3"/><path d="M45 {52+i*40} l6 6 l12 -14"/><path d="M82 {52+i*40} H{170 if i%2 else 150}"/>' for i in range(3))
    return f'<g fill="none" stroke="{c}" stroke-width="{s}" stroke-linejoin="round" stroke-linecap="round">{rows}</g>'
def road(c=RED, s=6):
    return f'<g fill="none" stroke="{c}" stroke-width="{s}" stroke-linecap="round" stroke-linejoin="round"><path d="M40 160 C80 160 60 110 106 110 S150 60 172 50" stroke-dasharray="2 16"/><circle cx="40" cy="160" r="12"/><circle cx="106" cy="110" r="12"/><path d="M166 26 V70 M166 28 H196 L188 40 L196 52 H166"/></g>'
def feet(c=RED, s=6):
    foot = lambda x, y, r: f'<g transform="translate({x} {y}) rotate({r})"><path d="M-14 -34 Q0 -48 14 -34 L16 22 Q0 40 -16 22 Z"/></g>'
    return f'<g fill="none" stroke="{c}" stroke-width="{s}" stroke-linejoin="round">{foot(78,70,35)}{foot(140,140,35)}<path d="M40 175 H190" stroke-dasharray="4 10"/></g>'
ICONS = {'checklist': checklist, 'glove': glove, 'road': road, 'guard': guard, 'feet': feet}

def cover(title, red, topic, icon):
    t = title.replace(red, f'<span style="color:{RED}">{red}</span>') if red else title
    return BASE + f"""<div id="x" style="width:1600px;height:900px;background:{INK};position:relative;overflow:hidden;color:#fff">
<div style="position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.025) 0 2px,transparent 2px 22px)"></div>
<div style="position:absolute;right:-120px;top:50%;transform:translateY(-50%);width:820px;height:820px;border-radius:50%;background:radial-gradient(circle,rgba(212,55,46,.20),rgba(212,55,46,0) 65%)"></div>
<svg viewBox="0 0 212 212" style="position:absolute;right:110px;top:190px;width:520px;height:520px;opacity:.95">{ICONS[icon](RED, 5)}</svg>
<div style="position:absolute;left:110px;top:120px;width:900px">
 <div class="m" style="display:flex;align-items:center;gap:18px;font-size:26px;letter-spacing:.18em;color:#bdbdbd;font-weight:500"><span style="width:56px;height:3px;background:{RED}"></span>KIẾN THỨC BOXING · {topic.upper()}</div>
 <div class="d" style="margin-top:42px;font-size:112px;line-height:1.14;font-weight:800;text-transform:uppercase;letter-spacing:.01em">{t}</div>
</div>
<div class="d" style="position:absolute;left:110px;bottom:84px;font-size:36px;font-weight:900;letter-spacing:.2em">DAPPER COMBAT</div>
<div class="m" style="position:absolute;right:110px;bottom:92px;font-size:22px;letter-spacing:.16em;color:#8a8a8a">DAPPERVIETNAM.COM</div>
</div>"""

def frame(inner, h, title):
    return BASE + f"""<div id="x" style="width:1600px;height:{h}px;background:{PAPER};padding:80px 90px;color:{INK};position:relative">
<div class="m" style="display:flex;align-items:center;gap:14px;font-size:22px;letter-spacing:.16em;color:#6b6b6b;font-weight:500"><span style="width:44px;height:3px;background:{RED}"></span>DAPPER COMBAT · KIẾN THỨC BOXING</div>
<div class="d" style="font-size:72px;font-weight:800;text-transform:uppercase;margin:22px 0 50px;line-height:1">{title}</div>{inner}</div>"""

def card(n, head, note, icon=''):
    return f"""<div style="background:#fff;border:2px solid {LINE};padding:34px 34px 30px;display:flex;flex-direction:column;gap:14px;min-height:250px">
<div class="m" style="font-size:22px;color:{RED};font-weight:700;letter-spacing:.1em">{n}</div>
<div class="d" style="font-size:44px;font-weight:800;line-height:1.05;text-transform:uppercase">{head}</div>
<div style="font-family:Inter,Arial;font-size:26px;line-height:1.45;color:#3a3a3a">{note}</div></div>"""

D_CHECK = frame('<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:26px">' + ''.join(card(*x) for x in [
    ('01', 'Quần áo thoáng', 'Áo thun, quần short co giãn. Tránh đồ jean, trang sức, đồng hồ.'),
    ('02', 'Băng quấn tay', 'Dài 3–4,5m. Giữ cổ tay & khớp ngón chắc khi đấm.'),
    ('03', 'Găng tay', 'Buổi đầu phòng tập cho mượn. Mua riêng khi tập đều.'),
    ('04', 'Nước & khăn', 'Bình 0,5–1 lít, khăn nhỏ. Uống từng ngụm giữa hiệp.'),
    ('05', 'Bọc răng', 'Bắt buộc khi sparring (đấu tập có va chạm).'),
    ('06', 'Ăn nhẹ trước 1–2h', 'Không tập lúc quá no hoặc quá đói. Ngủ đủ đêm trước.'),
]) + '</div>', 880, 'Checklist buổi tập đầu tiên')

def bars():
    rows = [('Dưới 45 kg', '8–10 oz', '12–14 oz', 30), ('45–55 kg', '10–12 oz', '14 oz', 45), ('55–70 kg', '12–14 oz', '14–16 oz', 62), ('70–85 kg', '14–16 oz', '16 oz', 80), ('Trên 85 kg', '16 oz', '16–18 oz', 96)]
    h = f'<div style="display:grid;grid-template-columns:260px 1fr 260px 260px;gap:0;border-top:3px solid {INK}">'
    for c in ['CÂN NẶNG', '', 'TẬP BAO · PAD', 'SPARRING']:
        h += f'<div class="m" style="font-size:22px;letter-spacing:.12em;color:#6b6b6b;padding:22px 0;border-bottom:2px solid {LINE}">{c}</div>'
    for w, bag, sp, pct in rows:
        h += f'<div class="d" style="font-size:42px;font-weight:800;padding:26px 0;border-bottom:2px solid {LINE}">{w}</div>'
        h += f'<div style="padding:34px 40px 0 0;border-bottom:2px solid {LINE}"><div style="height:22px;background:#e9e4dd"><div style="height:22px;width:{pct}%;background:{RED}"></div></div></div>'
        h += f'<div class="d" style="font-size:44px;font-weight:800;padding:26px 0;border-bottom:2px solid {LINE}">{bag}</div>'
        h += f'<div class="d" style="font-size:44px;font-weight:800;padding:26px 0;border-bottom:2px solid {LINE};color:{RED}">{sp}</div>'
    return h + '</div><div style="font-family:Inter,Arial;font-size:26px;color:#3a3a3a;margin-top:30px">Số oz càng lớn, đệm càng dày → bảo vệ tay và bạn tập tốt hơn. Thi đấu dùng găng theo quy định của giải.</div>'
D_GLOVE = frame(bars(), 1040, 'Chọn găng theo cân nặng')

def roadmap():
    steps = [('BƯỚC 1', 'Học thử', 'Miễn phí · làm quen tư thế, đòn cơ bản'), ('BƯỚC 2', 'Foundation', '12 tuần · 36 buổi · nền tảng bài bản'),
             ('BƯỚC 3', 'Tập đều', 'Group Training · Lớp HSSV · Membership'), ('BƯỚC 4', 'Nâng cao', 'PT 1-1 · Sparring · Thi đấu · Truyền Nghề')]
    h = '<div style="position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:26px">'
    h += f'<div style="position:absolute;left:40px;right:40px;top:42px;height:4px;background:repeating-linear-gradient(90deg,{RED} 0 18px,transparent 18px 30px)"></div>'
    for i, (k, t, d) in enumerate(steps):
        h += f'''<div style="position:relative"><div class="d" style="width:88px;height:88px;border-radius:50%;background:{INK if i < 3 else RED};color:#fff;display:grid;place-items:center;font-size:44px;font-weight:900">{i+1}</div>
<div class="m" style="margin-top:28px;font-size:20px;letter-spacing:.14em;color:{RED};font-weight:700">{k}</div>
<div class="d" style="font-size:56px;font-weight:800;text-transform:uppercase;margin-top:8px">{t}</div>
<div style="font-family:Inter,Arial;font-size:26px;line-height:1.45;color:#3a3a3a;margin-top:10px">{d}</div></div>'''
    return h + '</div>'
D_ROAD = frame(roadmap(), 640, 'Lộ trình học Boxing cho người mới')

def guard_steps():
    st = [('90°C', 'Đun nước', 'Nồi nước sâu ~4cm, không để sôi sùng sục.'), ('30 giây', 'Ngâm bọc răng', 'Thả vào nước nóng, dùng muỗng có rãnh.'),
          ('5 giây', 'Để nguội', 'Vớt ra, chờ đến khi đủ ấm để ngậm.'), ('Cắn chặt', 'Đặt vào hàm trên', 'Nhìn gương, đặt đúng giữa rồi cắn chặt.'),
          ('5 + 45 giây', 'Mút & ấn', 'Mút mạnh, ấn phần giữa rồi ấn hai bên mép.'), ('25 giây', 'Ngâm nước lạnh', 'Cố định form, rồi ngậm thử kiểm tra.')]
    return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:26px">' + ''.join(
        f'''<div style="background:#fff;border:2px solid {LINE};padding:34px;min-height:270px;position:relative">
<div class="d" style="position:absolute;right:30px;top:24px;font-size:96px;font-weight:900;color:#eee5da;line-height:1">{i+1}</div>
<div class="m" style="font-size:24px;font-weight:700;color:{RED};letter-spacing:.06em">{t}</div>
<div class="d" style="font-size:48px;font-weight:800;text-transform:uppercase;margin-top:12px;line-height:1">{h}</div>
<div style="font-family:Inter,Arial;font-size:26px;line-height:1.45;color:#3a3a3a;margin-top:14px">{d}</div></div>''' for i, (t, h, d) in enumerate(st)) + \
        f'</div><div style="margin-top:30px;padding:22px 28px;border-left:6px solid {RED};background:#fff;font-family:Inter,Arial;font-size:26px;color:{INK}"><b>Cảnh báo:</b> không dùng khi đang niềng răng · không nhai bọc răng · trẻ em cần người lớn làm bước nước nóng.</div>'
D_GUARD = frame(guard_steps(), 1010, 'Định hình bọc răng trong 6 bước')

def stance():
    foot = lambda x, y, r, fill: f'<g transform="translate({x} {y}) rotate({r})"><path d="M0 -95 C30 -95 42 -62 38 -22 C34 18 26 58 18 82 C10 98 -10 98 -18 82 C-26 58 -32 18 -36 -22 C-40 -62 -30 -95 0 -95 Z" fill="{fill}" stroke="{INK}" stroke-width="4"/></g>'
    svg = f'''<svg viewBox="0 0 640 560" style="width:640px;height:560px;background:#fff;border:2px solid {LINE}">
<text x="440" y="70" font-family="RM" font-size="22" text-anchor="middle" fill="{RED}" font-weight="700">CHÂN TRƯỚC</text>
<text x="440" y="96" font-family="RM" font-size="18" text-anchor="middle" fill="#6b6b6b">mũi chân chếch ~45°</text>
{foot(440, 230, 50, RED)}{foot(230, 360, 70, '#fff')}
<path d="M372 262 L272 342" stroke="{INK}" stroke-width="3" stroke-dasharray="8 8"/>
<text x="250" y="485" font-family="RM" font-size="22" text-anchor="middle" fill="{INK}" font-weight="700">CHÂN SAU</text>
<text x="250" y="511" font-family="RM" font-size="18" text-anchor="middle" fill="#6b6b6b">kiễng nhẹ gót</text>
<text x="330" y="330" font-family="RM" font-size="18" fill="#6b6b6b">≈ rộng vai</text>
<path d="M540 470 L610 470" stroke="{RED}" stroke-width="4"/><path d="M598 458 l12 12 -12 12" fill="none" stroke="{RED}" stroke-width="4"/>
<text x="610" y="510" font-family="RM" font-size="18" text-anchor="end" fill="{RED}">đối thủ</text></svg>'''
    punches = [('1', 'Jab', 'Tay trước, đấm thẳng'), ('2', 'Cross', 'Tay sau, đấm thẳng'), ('3', 'Hook', 'Tay trước, móc ngang'), ('4', 'Hook', 'Tay sau, móc ngang'), ('5', 'Uppercut', 'Tay trước, móc lên'), ('6', 'Uppercut', 'Tay sau, móc lên')]
    lst = ''.join(f'''<div style="display:flex;align-items:center;gap:22px;padding:18px 0;border-bottom:2px solid {LINE}"><div class="d" style="width:70px;height:70px;background:{INK if int(n)%2 else RED};color:#fff;display:grid;place-items:center;font-size:42px;font-weight:900">{n}</div>
<div><div class="d" style="font-size:44px;font-weight:800;text-transform:uppercase;line-height:1">{t}</div><div style="font-family:Inter,Arial;font-size:24px;color:#3a3a3a;margin-top:4px">{d}</div></div></div>''' for n, t, d in punches)
    return f'<div style="display:grid;grid-template-columns:640px 1fr;gap:60px;align-items:start">{svg}<div style="border-top:3px solid {INK}">{lst}</div></div><div style="font-family:Inter,Arial;font-size:24px;color:#6b6b6b;margin-top:26px">Hình cho người thuận tay phải (orthodox): chân trái trước. Người thuận tay trái (southpaw) đảo ngược.</div>'
D_STANCE = frame(stance(), 1060, 'Tư thế thủ & 6 đòn cơ bản')

JOBS = {
  'cover-chuan-bi.jpg': cover('Người mới học Boxing cần chuẩn bị gì?', 'chuẩn bị gì?', 'Người mới', 'checklist'),
  'cover-chon-gang.jpg': cover('Chọn găng Boxing 10, 12, 14 hay 16oz?', '16oz?', 'Trang bị', 'glove'),
  'cover-hoc-phi.jpg': cover('Học Boxing ở Thủ Đức: học phí & lộ trình', 'Thủ Đức', 'Lộ trình & học phí', 'road'),
  'cover-boc-rang.jpg': cover('Định hình bọc răng đúng cách tại nhà', 'bọc răng', 'Trang bị', 'guard'),
  'cover-tu-the.jpg': cover('Tư thế thủ & 6 đòn cơ bản trong Boxing', '6 đòn', 'Kỹ thuật', 'feet'),
  'so-do-checklist.webp': D_CHECK, 'so-do-chon-gang.webp': D_GLOVE, 'so-do-lo-trinh.webp': D_ROAD, 'so-do-boc-rang.webp': D_GUARD, 'so-do-tu-the.webp': D_STANCE,
}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        for name, html in JOBS.items():
            path = f'/tmp/kt/{name}.html'
            open(path, 'w').write('<!doctype html><meta charset="utf-8">' + html)
            await pg.goto('file://' + path); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(250)
            tmp = f'/tmp/kt/{name}.png'
            await pg.locator('#x').screenshot(path=tmp)
            im = Image.open(tmp).convert('RGB')
            if name.endswith('.jpg'):
                im.save(os.path.join(OUT, name), quality=84, optimize=True, progressive=True)
            else:
                im.save(os.path.join(OUT, name), 'WEBP', quality=88, method=6)
            print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')
        await b.close()
asyncio.run(main())
