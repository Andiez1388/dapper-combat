# Dapper Combat — website

Website Boxing & Fight Lifestyle gồm 4 trang (song ngữ VI/EN, chạy tốt trên PC, tablet, điện thoại) và trang quản trị.

| Đường dẫn | Trang |
|---|---|
| `/` | Trang chủ |
| `/shop` | Cửa hàng · `/shop/<tên-sản-phẩm>` trang chi tiết · `/shop/checkout` thanh toán |
| `/khoa-hoc` | Khóa học (đăng ký học, học thử, đặt cọc) |
| `/dich-vu-setup` | Dịch vụ setup phòng tập (form nhận tư vấn) |
| `/admin` | Quản trị: đơn hàng, đăng ký khóa học, yêu cầu tư vấn, sản phẩm, người nhận tin |

## Chạy

```bash
npm install
npm start          # http://localhost:3000
```

Cần Node 20 trở lên. Sao chép `.env.example` thành `.env` (chạy thử trên máy: đổi `NODE_ENV=development`).

**Tài khoản quản trị đầu tiên** (tạo khi chưa có admin nào):
- **Chạy thật** (`NODE_ENV=production`): đặt `ADMIN_EMAIL` + `ADMIN_PASSWORD` (≥ 10 ký tự) trong `.env` / biến môi trường của hosting → đăng nhập bằng đúng email + mật khẩu đó. Không đặt thì máy chủ tạo mật khẩu tạm ngẫu nhiên, in **một lần** ra log, đăng nhập xong bắt đổi. Mật khẩu mặc định bên dưới **không bao giờ** được dùng khi chạy thật (mã nguồn công khai).
- **Chạy thử trên máy:** `admin@dappercombat.com` / `admin123`, lần đầu đăng nhập bắt đổi mật khẩu.

Đổi mật khẩu xong, các máy khác đang đăng nhập phải đăng nhập lại. Quên mật khẩu: một admin khác cấp lại ở Tài khoản & phân quyền.

### Kiểm tra tự động

```bash
npm test           # API + chạy thử trên Chrome / Edge ẩn (cần Node 22+ cho phần trình duyệt)
npm run test:api   # chỉ phần API
```

Bộ kiểm tra (`tests/`) tự dựng máy chủ thử với dữ liệu tạm (biến `DC_DATA_DIR`, `DC_UPLOAD_DIR`) — không đụng dữ liệu thật, không gửi Telegram / email. Gồm:
- **API:** đăng nhập và bảo mật, tính tiền đơn hàng, mã giảm giá, tồn kho khi hủy / mở lại / xóa đơn, SEO, phiếu xác nhận, biểu mẫu; thanh toán online (SePay, VNPay thẻ, VNPay trả góp với máy chủ VNPay giả `tests/lib/fake-isp.js` tự kiểm chữ ký theo đặc tả).
- **Trình duyệt:** mọi trang × tiếng Việt / tiếng Anh × 3 cỡ màn hình (không lỗi JavaScript, không tràn ngang, không còn `{biến}` chưa điền); đặt hàng có mã giảm giá; chọn trả góp (ngân hàng → thẻ → kỳ hạn → sang VNPay); đăng ký khóa học; yêu cầu tư vấn; mọi màn hình quản trị.

Không có Chrome / Edge ở chỗ mặc định thì đặt `CHROME_PATH`. Kết quả cuối ghi số kiểm tra đạt và liệt kê mục chưa đạt.

### Đưa lên mạng

Website là một server Node.js chạy liên tục và lưu dữ liệu trong file (thư mục `DC_DATA_DIR`) nên cần hosting **chạy được Node.js + có ổ đĩa giữ dữ liệu** — không dùng được Vercel / Netlify / Supabase (Supabase là cơ sở dữ liệu + hàm chạy ngắn, không có server Node và ổ đĩa riêng). Tên miền mua ở đâu cũng được (Mắt Bão, PA Vietnam, Namecheap, Hostinger…), sau đó trỏ DNS về hosting. Các cách có sẵn cấu hình:

**Hostinger** (gói **Business Web Hosting** hoặc **Cloud** — có mục Node.js web app; gói Single / Premium không chạy được):
1. hPanel → **Websites → Add Website → Node.js web app** → **Connect with GitHub** → chọn repo này, nhánh `main` → Deploy.
2. Build settings: Framework **Express** (hoặc Other), Node.js **22**, Build command **để trống**, Entry file **`server.js`**.
3. **Environment variables** (dán vào ô nhập / import .env):
   ```
   NODE_ENV=production
   DC_DATA_DIR=~/dapper-data/data
   DC_UPLOAD_DIR=~/dapper-data/uploads
   TRUST_PROXY=1
   SITE_URL=https://ten-mien-cua-ban
   ADMIN_EMAIL=email-cua-ban
   ADMIN_PASSWORD=mat-khau-it-nhat-10-ky-tu
   ANTHROPIC_API_KEY=
   ```
   **Bắt buộc** đặt `DC_DATA_DIR` / `DC_UPLOAD_DIR` ra ngoài thư mục code như trên: Hostinger dựng thư mục code mới mỗi lần cập nhật (`hbuilds/current` là liên kết tới bản mới nhất), dữ liệu để trong code sẽ mất.
4. Mỗi lần đẩy code lên nhánh `main`, Hostinger tự cập nhật. Đổi biến môi trường xong phải bấm **Redeploy**.
5. Sao lưu: tải bản sao lưu trong `/admin` → Sao lưu dữ liệu, và chép thư mục `~/dapper-data/uploads` (File Manager).
   Máy chủ còn tự lưu mỗi ngày một bản vào `data/backups` (giữ 14 bản, tải ở cùng màn hình; tắt bằng `DC_NO_AUTOBACKUP=1`) — bản này nằm cùng máy chủ nên không thay cho bản tải về.
6. Bảo mật: mọi phản hồi có HSTS (khi chạy https), CSP mức cơ bản, Permissions-Policy, nosniff, chống nhúng khung; phiên đăng nhập quản trị 7 ngày.
   Xác thực 2 bước (tùy chọn từng tài khoản): `/admin` → menu trái → “Xác thực 2 bước” → quét QR bằng Google / Microsoft Authenticator, lưu 8 mã dự phòng.
   Mất điện thoại và hết mã dự phòng: admin khác gọi `DELETE /api/users/<id>/2fa`, hoặc xóa khóa `"totp"` của tài khoản trong `data/users.json` (File Manager) rồi khởi động lại web.

**Cách 1 — Render.com** (dễ nhất, tự cập nhật mỗi khi đẩy code lên GitHub nhánh `main`):
1. render.com → New → **Blueprint** → chọn repo này (đọc `render.yaml`: gói Starter + ổ đĩa 1GB).
2. Nhập `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SITE_URL` (vd `https://dappervietnam.com`), tùy chọn `ANTHROPIC_API_KEY`.
3. Settings → Custom Domains → thêm tên miền → làm theo hướng dẫn trỏ DNS (CNAME / A) ở nơi mua tên miền. HTTPS tự cấp.

**Cách 2 — VPS Ubuntu** (máy chủ riêng, tốc độ tốt ở Việt Nam): trỏ tên miền (bản ghi A cho `@` và `www`) về IP VPS, rồi chạy `deploy/setup-vps.sh` (cài Node, PM2, Nginx, HTTPS Let's Encrypt; chạy lại để cập nhật code):

```bash
sudo DOMAIN=dappervietnam.com EMAIL=ban@gmail.com ADMIN_EMAIL=ban@gmail.com ADMIN_PASSWORD='mat-khau-cua-ban' bash deploy/setup-vps.sh
```

Dữ liệu nằm ở `/var/lib/dapper-combat` (VPS) hoặc ổ đĩa `/var/data` (Render) — tách khỏi code nên cập nhật code không mất đơn hàng.

- **Khóa đăng nhập:** đặt `JWT_SECRET` trong `.env` (chuỗi ngẫu nhiên ≥ 32 ký tự), hoặc để trống — server tự tạo và lưu ở `data/.jwt-secret`. Đổi khóa này thì mọi người phải đăng nhập lại.
- **HTTPS:** chạy sau Nginx / Caddy (có HTTPS) trên cùng máy, chuyển tiếp về cổng `PORT`. Nếu có thêm Cloudflare phía trước, đặt `TRUST_PROXY=2` để server biết IP thật của khách (dùng cho chặn spam, chặn đoán mật khẩu).
- **Giữ server chạy:** dùng PM2 (`pm2 start server.js --name dapper`) hoặc systemd. Chỉ chạy **một** tiến trình (dữ liệu lưu trong file JSON).
- **Địa chỉ website:** điền ở `/admin` → Thiết lập → Thông báo (hoặc `SITE_URL`) để link phiếu xác nhận và ảnh xem trước khi chia sẻ link hoạt động.
- **Sao lưu:** chép định kỳ thư mục `data/` (gồm cả `data/.jwt-secret`) và `public/assets/uploads/` (ảnh, video, phông đã tải lên).
- File dữ liệu bị hỏng (thường do sửa tay) không bị ghi đè: server cất bản hỏng thành `data/<tên>.hong-<thời gian>` và ghi lỗi ra log.

## Chức năng

- **Giỏ hàng dùng chung** giữa Trang chủ và Shop, giữ lại khi tải lại trang hoặc mở tab khác. Ở Trang chủ, bấm "Thêm vào giỏ" sẽ hiện ô chọn size.
- **Đặt hàng:** đơn được lưu trên server. Server tự tính lại giá, phí giao hàng và mã giảm giá rồi trừ tồn kho. Sản phẩm hết hàng không đặt được.
  - Tồn kho theo đơn: hủy đơn → trả hàng về kho (một lần); mở lại đơn đã hủy → trừ lại (kho không đủ thì báo); xóa đơn chưa giao (Mới / Đã xác nhận) → trả hàng về kho.
  - Mã giảm giá mẫu (đang bật, xem lại trước khi mở web): `DAPPER10` (giảm 10%), `GIAM100` (giảm 100.000₫), `FREESHIP`. Danh sách mã **không gửi ra trình duyệt** — khách nhập mã, trang hỏi server (`POST /api/promo`).
  - **Mã cộng tác viên (CTV)** — `/admin` → Mã CTV (chỉ admin): admin tự đặt mã cho từng CTV; CTV đặt hàng hộ khách và nhập mã ở cùng ô "Mã khuyến mãi". Khách được giảm, CTV nhận hoa hồng theo bảng **Chương trình CTV** (admin chọn sản phẩm cho CTV bán ở ô "+ Thêm sản phẩm cho CTV bán", bấm Xóa để thôi; mỗi dòng gộp mọi màu / mẫu cùng tên, nhập một lần, đặt riêng hoặc xóa từng màu được; tính cho 1 cái) cộng **deal riêng** của mã (giảm thêm / hoa hồng thêm / miễn phí giao, theo ngày). Không cộng với mã giảm giá hay combo; mã không hiện trên email / phiếu của khách. nút bật / tắt "Cho CTV dùng mã cho đơn của chính mình" (mặc định bật: đơn trùng SĐT / địa chỉ CTV vẫn được giảm + hoa hồng, nhưng mỗi CTV chỉ 1 lần duy nhất — ô “tối đa … lần”, 0 = không giới hạn, đơn hủy / xóa không tính; tắt: không nhận mã); mỗi khách (SĐT hoặc địa chỉ) tối đa 2 sản phẩm mỗi loại trong 30 ngày (đổi được; loại = phần tên trước dấu “·” đầu tiên, VD mọi “DD Kuki · …” tính chung, hàm / áo tính riêng). Hoa hồng: chờ giao → trong hạn đổi trả (7 ngày sau Hoàn tất) → đủ điều kiện chi → admin bấm ghi "đã chuyển". Dữ liệu ở `data/ctv.json`, phép tính chung `public/assets/js/ctv-core.js`. Đơn hủy hoặc bị xóa không có hoa hồng; đơn đã chi hoa hồng rồi mới hủy → khoản đó tự trừ vào lần ghi chi sau (đơn đã chi không xóa được, phải chuyển "Đã hủy").
  - **CTV quên nhập mã** (18/12/2026) — mở đơn ở `/admin` → Đơn hàng, mục **Mã CTV** trong bảng chi tiết (chỉ admin): gõ mã, bấm *Kiểm tra mã* để xem thử (từng sản phẩm: khách được giảm, hoa hồng CTV; tổng đơn mới; khách đã trả dư bao nhiêu), chọn **Giảm giá cho khách theo mã** (tổng đơn giảm như khi mã được nhập lúc đặt; khách trả dư thì hoàn lại rồi bật "Đã hoàn tiền cho khách") hoặc **Giữ nguyên tiền đơn** (chỉ ghi hoa hồng), rồi bấm *Áp mã*. Mức giảm / hoa hồng lấy theo bảng giá CTV + deal đang chạy vào **ngày đặt đơn**. Giới hạn mỗi khách, đơn của chính CTV, mã đang tắt chỉ hiện cảnh báo (admin quyết). Đơn đang có giảm giá khác thì chỉ ghi được hoa hồng (mã CTV không cộng dồn). Mã áp tay gỡ lại được khi chưa chi hoa hồng (tổng đơn về như cũ); mã khách nhập lúc đặt thì không gỡ ở đây. Máy chủ: `POST` / `DELETE /api/orders/:id/ctv`, ghi `order.ctv.added`.
  - **Đối soát hoa hồng cuối tháng** (19/12/2026) — đầu trang `/admin` → Mã CTV: 4 ô tổng + bảng mỗi CTV một dòng. **Cần chuyển ngay** (đơn đã hoàn tất + qua hạn đổi trả, đã trừ khoản đã chi cho đơn hủy) và **Chưa tới hạn** (đơn chưa giao xong / còn trong hạn đổi trả) là số hiện tại; **Đã chi** (theo tháng chi, gồm cả khoản CTV tự giữ lại khi chuyển tiền đơn) và **Phát sinh** (theo tháng đặt đơn, không tính đơn hủy) theo kỳ chọn ở ô *Kỳ* (từng tháng hoặc từ trước đến nay). Mỗi dòng có STK của CTV, nút *Ghi đã chuyển* (ghi chi mọi đơn tới hạn của CTV đó, như nút trong thẻ mã) và *Xem đơn*. *Xuất CSV* để lưu / gửi đối soát. Số liệu: `ctv.stats()` → `byMonth`, `kept`.
  - **Chi hoa hồng ngay trên đơn** (18/12/2026) — cũng ở mục **Mã CTV** của bảng chi tiết đơn (chỉ admin): công tắc *Đã chi hoa hồng cho CTV* + số tiền (điền sẵn theo bảng giá, sửa được) + ghi chú + cách chi. **CTV đã giữ lại khi chuyển tiền đơn này** = trừ thẳng vào đơn: số cần thu của đơn = tổng đơn − hoa hồng (bảng tiền có thêm dòng *Hoa hồng CTV* và *Cần thu*; đơn đang ghi "Đã nhận tiền" đúng bằng tổng đơn thì số đã nhận tự giảm theo, số admin tự ghi khác thì giữ nguyên). **Đã chuyển khoản riêng** = chỉ đánh dấu đã chi. Khoản đã ghi ở đây tính vào "đã chi" ở mục Mã CTV và không còn nằm trong lần chi theo đợt; tắt công tắc là bỏ ghi (mọi số trở về như cũ). Đơn đã ghi chi rồi bị hủy → hoa hồng tự trừ vào lần chi sau như cũ. Danh sách Đơn hàng: cột *Tổng* của đơn loại này hiện **số shop thực thu** (tổng đơn − hoa hồng), kèm dòng nhỏ "đơn … − HH CTV …"; file CSV có thêm cột *Hoa hồng CTV trừ vào đơn* và *Shop thực thu*. Sổ kế toán ghi doanh thu đơn theo số thực nhận. Máy chủ: `POST` / `DELETE /api/orders/:id/ctv/pay`, ghi `order.ctv.payOne`, `inOrder`.
  - Mục Mã CTV nằm ngoài form *Xử lý* và có nút riêng (Áp mã / Ghi đã chi hoa hồng). Nút **Lưu** ở chân bảng cũng ghi luôn phần đang nhập dở ở mục này (đang mở ô chi hoa hồng → ghi đã chi; đang xem thử mã → áp mã theo cách đang chọn; mới gõ mã → bấm Kiểm tra giúp). Không còn gì dở thì Lưu báo "đơn đã được lưu đầy đủ". Lịch sử đơn hiện cả các dòng *Hoa hồng CTV* (ghi chi, bỏ ghi, trừ lại).
  - Phí giao: 30.000₫, miễn phí cho đơn từ 1.000.000₫. Giao hỏa tốc cộng thêm 35.000₫, mặc định chỉ nhận địa chỉ TP.HCM (tắt được ở Thiết lập → Bán hàng).
  - Lỗi khi đặt hàng / đăng ký / nhận tin trả về theo ngôn ngữ khách đang xem (VI / EN).
- **Đăng ký khóa học** (trang Khóa học) và **yêu cầu tư vấn setup** (trang Dịch vụ) được lưu và có mã tra cứu: `#DC-REG-xxxxx`, `#DC-SVC-xxxxx`.
- **Đăng ký nhận tin** ở trang sản phẩm.
- **Shop:** mỗi sản phẩm có URL riêng (chia sẻ được). Nút Back của trình duyệt quay lại đúng vị trí đang xem.
- **Ngôn ngữ** VI/EN chọn ở một trang thì các trang khác cũng theo.
- **Trang quản trị** `/admin` — vận hành hằng ngày:
  - **Đơn hàng, đăng ký, tư vấn:** đổi trạng thái, ghi chú nội bộ, gọi / nhắn Zalo; lọc theo trạng thái + ngày (hôm nay / 7 ngày / 30 ngày / tháng này) + tìm kiếm; “Xem thêm” từng 50 dòng; **Xuất CSV** (mở được bằng Excel) đúng danh sách đang lọc.
  - **Đã nhận tiền:** bật trong từng đơn / đăng ký (số tiền, ghi chú, ai ghi). Đơn tiền mặt (tạo tay) chuyển “Hoàn tất” tự ghi đã thu. Chip “Chờ thanh toán”; Tổng quan tách “Đã thu” và “Chờ thu”. Phiếu xác nhận của khách hiện “Đã thanh toán”.
  - **Đã hoàn tiền cho khách:** ngay dưới “Đã nhận tiền” (chỉ hiện khi đã ghi nhận tiền): số tiền hoàn (≤ số đã nhận, hoàn 1 phần được), ghi chú (mã GD hoàn, lý do), ai ghi, lúc nào — còn bằng chứng khách chuyển thật và đã hoàn thật. Số đã hoàn trừ khỏi “Đã thu”; sổ kế toán có dòng “Hoàn tiền khách” (đơn chưa hủy). Đang ghi hoàn tiền thì không bỏ được “Đã nhận tiền”; xuất CSV có thêm 4 cột hoàn tiền.
  - **Sửa đơn:** thông tin khách, số lượng / size / màu, thêm sản phẩm, phí giao, giảm giá, cách thanh toán, đơn vị vận chuyển + mã vận đơn (hiện trên phiếu khách). Tồn kho tự cộng / trừ; trước khi lưu có bảng tóm tắt thay đổi; lịch sử ghi ai sửa gì.
  - **Tạo đơn** cho khách mua qua điện thoại / Facebook / Zalo / tại phòng tập: trừ kho, có phiếu xác nhận để gửi link, có thể chọn nhận tại phòng tập.
  - **Sửa đăng ký:** học phí (vd PT 1-1 theo thỏa thuận), số cần trả trước, gói, lớp / ca, ngày học. Chuyển “Đã nhập học” tự đặt ngày bắt đầu và ngày hết hạn theo gói.
  - **Hội viên:** đang tập / sắp hết hạn (≤ 7 ngày) / đã hết hạn; chép tin nhắc gia hạn, nhắn Zalo.
  - **Khách hàng:** gom đơn hàng + đăng ký theo số điện thoại (số đơn, tiền đã thu, lần gần nhất), mở nhanh từng đơn.
  - **Sản phẩm:** giá, giá gốc, tồn kho (chung hoặc **theo từng size × màu**), mô tả, ảnh, video, ẩn/hiện; người nhận tin xuất CSV.
  - **Tài khoản & phân quyền** (chỉ admin): tạo tài khoản nhân viên với mật khẩu tạm (bắt đổi lần đầu), cấp lại mật khẩu, đổi quyền, xóa. **Nhân viên** xử lý đơn, đăng ký, tư vấn, sản phẩm, khách hàng, hội viên; **không** vào được Thiết lập, Nội dung website, Tài khoản, Sao lưu và không xóa được dữ liệu.
  - **Sao lưu dữ liệu** (chỉ admin): tải một file `.json` chứa toàn bộ dữ liệu (đơn hàng, khách, sản phẩm, thiết lập, nội dung, tài khoản). Khôi phục từ file đó — dữ liệu hiện tại được cất vào `data/truoc-khoi-phuc-<thời gian>/` trước. Ảnh / video đã tải lên (`public/assets/uploads/`) **không** nằm trong file, cần chép riêng.
- **Nội dung website** (`/admin` → Nội dung website). Sửa xong là trang đổi ngay, không cần sửa mã:
  - **Chữ trên trang:** khoảng 1.320 tiêu đề, đoạn văn, nút, câu hỏi, nhãn trong giỏ hàng / form / thanh toán… của cả 4 trang, có cả tiếng Việt lẫn tiếng Anh.
    - Chia theo trang → khu vực (vd "Học phí", "Hỏi đáp") → từng chữ.
    - Nút "Xem trên trang" mở đúng vị trí (tự mở giỏ hàng, form đăng ký, bảng size, trang thanh toán… nếu chữ nằm ở đó).
    - Từng chữ / nút ẩn được khỏi trang mà không cần xóa.
    - Gồm cả SEO: tiêu đề tab và mô tả trên Google.
  - **Danh sách** (76 danh sách: thẻ khóa học, đánh giá, câu hỏi thường gặp, gói thiết bị, lựa chọn trong form, cột chân trang, menu điện thoại…): thêm mục, nhân bản, ẩn, xóa, đổi thứ tự; mục mới có chữ, ảnh, link riêng. Danh sách lồng nhau (vd các dòng trong từng thẻ học phí) cũng chỉnh được. Số thứ tự 01, 02… tự đánh lại.
  - **Bố cục trang** (Trang chủ, Shop, Khóa học, Dịch vụ): ẩn hoặc đổi thứ tự từng khu vực. Thanh menu, dải chữ chạy và chân trang đứng cố định (dải thông báo / thanh dính dưới đáy ẩn được). Link mục lục trỏ tới khu vực đã ẩn tự ẩn theo.
  - **Chân trang** của mọi trang (kể cả Shop, Dịch vụ, trang phụ) sửa chữ / link, thêm bớt mục được. Cột **Chính sách** dẫn tới 4 trang phụ chính sách; trang nào chưa bật hiển thị thì link tự ẩn (cả cột ẩn nếu chưa trang nào bật). Dòng thông tin doanh nghiệp (tên, MST, địa chỉ, hotline, email) lấy từ mục Liên hệ, chỉ hiện khi đã điền tên doanh nghiệp hoặc MST.
  - **Hình ảnh & video:** 94 vị trí, mỗi vị trí thay riêng, kèm chữ mô tả ảnh (alt). Mỗi vị trí ghi kích thước gợi ý, tỉ lệ, định dạng và dung lượng tối đa, đo từ khung hiển thị thật trên máy tính và điện thoại.
  - **Icon** (40 icon): chọn từ thư viện, tải SVG / PNG, dán mã SVG, hoặc ẩn. Icon SVG nét đơn sắc tự đổi màu theo chữ.
  - **Liên kết & nút** (67 link + link trong menu điện thoại): đổi trang mà nút / link dẫn tới, có sẵn danh sách trang và vị trí (vd `/khoa-hoc#lich-tap`). Link ra ngoài tự mở tab mới.
  - **Màu sắc:** 4 màu thương hiệu (màu nhấn, màu nhấn khi rê chuột, màu đen chủ đạo, màu nền xám) và bảng màu chi tiết (78 màu còn lại đang dùng trên trang, đổi từng màu) — áp cho cả 4 trang.
  - **Phông chữ:** 4 kiểu chữ (tiêu đề lớn, tiêu đề thanh mảnh, đoạn văn, nhãn nhỏ), chọn trong 34 phông Google Fonts có đủ dấu tiếng Việt hoặc tải phông riêng (WOFF2 / WOFF / TTF / OTF).
  - **Mã tùy chỉnh:** CSS thêm cho mọi trang, mã gắn vào `<head>` (Google Analytics, Facebook Pixel…) và cuối trang (khung chat…).
  - **Trang phụ:** tự tạo trang nội dung (chính sách đổi trả, giới thiệu, điều khoản…) ở địa chỉ `/trang/<tên-trang>`, có tiếng Việt / tiếng Anh, ảnh đầu trang, mô tả SEO, bản nháp và xem trước. Có sẵn 4 bản nháp: Chính sách đổi trả & bảo hành, Chính sách bảo mật thông tin, Điều khoản sử dụng, Chính sách giao hàng & thanh toán — cần đọc lại, điền đúng thông tin doanh nghiệp và bật hiển thị trước khi dùng.
  - **Trang danh mục cho Google** (`lib/catseo.js`): mỗi danh mục đang có sản phẩm có trang riêng `/shop/danh-muc/<đường dẫn>` với H1 có từ khóa, tiêu đề + mô tả SEO, đoạn giới thiệu, hỏi đáp (FAQPage), danh sách sản phẩm (ItemList); có trong sitemap và llms.txt. Sửa ở `/admin` → Danh mục sản phẩm → nhóm “Trang danh mục trên Google”; ô để trống thì tự soạn từ tên danh mục, số mẫu, giá, bảo hành, phí giao. Link cũ `/shop?cat=<mã>` chuyển 301 sang trang danh mục. Trang sản phẩm dùng “tên có từ khóa” của danh mục trong tiêu đề (`Tên — loại | Dapper Combat`), đường dẫn và dữ liệu Google.
  - **Từ khóa trong H1 + alt ảnh** (`lib/seopolish.js`): Trang chủ, Khóa học có dòng từ khóa nhỏ trong thẻ H1 (lấy từ tiêu đề SEO của trang, phần trước dấu “—”); ảnh chưa đặt alt tự lấy “tiêu đề khu vực — từ khóa của trang”.
  - **Google Merchant Center** (`lib/feed.js`): nguồn dữ liệu sản phẩm ở `/feed/google.xml` (mỗi size một dòng, giá + tồn kho thật). Dán địa chỉ này vào Merchant Center → Nguồn dữ liệu.
  - **Liên hệ & mạng xã hội:** hotline (đặt được tên, vd “Khóa học”), số điện thoại thứ 2 có tên riêng (vd “Hợp tác”; có tên hoặc có số thứ 2 thì khối Liên hệ ở trang chủ hiện mỗi số một dòng “tên · số”, bấm số để gọi; tên ghi “Việt | English” nếu muốn bản tiếng Anh riêng; hai ô số nhận chữ tự do, vd “0909 123 456 (Phong)” — phần chữ chỉ hiện ở khối Liên hệ trang chủ, còn nút gọi, chân trang, email, chính sách, dữ liệu Google chỉ lấy phần số), Zalo, Facebook, Instagram, YouTube, địa chỉ, link Google Maps, giờ mở cửa, tên doanh nghiệp, mã số thuế, email. Giờ mở cửa dùng để tính trạng thái "Đang mở cửa" theo giờ Việt Nam và cho biến `{hours.days}`, `{hours.open}`, `{hours.close}` trên trang.
  - **Thanh toán:** tài khoản ngân hàng nhận chuyển khoản (xem bên dưới).

## Cấu trúc

```
server.js               Express: trang, file tĩnh (ảnh/video cache 1 năm; HTML/JS/CSS/JSON nén gzip), /assets/data/products.js
routes/api.js           API: orders, registrations, consults, subscribe, products, uploads, auth, stats
data/seed/products.json Danh mục sản phẩm ban đầu (lần chạy đầu sẽ chép sang data/products.json)
data/*.json             Dữ liệu chạy thật (đơn hàng, khách, tài khoản) — không đưa lên git, cần sao lưu
public/
  index.html, shop.html, khoa-hoc.html, dich-vu-setup.html, 404.html
  admin/index.html
  assets/css/<trang>.css      giao diện từng trang
  assets/js/<trang>-<n>.js    mã giao diện từng trang (giữ nguyên từ bản thiết kế)
  assets/js/site.js           dùng chung: gọi API, giỏ hàng, ngôn ngữ
  assets/js/<trang>-site.js   phần nối từng trang với server
  assets/css/site.css         chỉnh sửa giao diện bổ sung khi chạy thành website
  assets/media/               ảnh & video (tên theo mã băm nội dung)
lib/cms.js              Nội dung sửa trong /admin: lưu, áp vào HTML/CSS/JS khi phục vụ trang, /assets/data/cms.js
lib/cms-html.js         Phần cấu trúc: bố cục, danh sách (thêm / bớt / sắp xếp mục), số thứ tự, ẩn, icon, link, alt
lib/pages.js            Trang phụ (/trang/<slug>): lưu ở data/pages.json, làm sạch nội dung, dựng từ khuôn public/trang.html
lib/settings.js         Thiết lập kinh doanh (phí giao, mã giảm giá, học phí, lịch tập, thương hiệu, thông báo) + biến giá
lib/notify.js           Báo đơn mới qua Telegram / email + email xác nhận cho khách (theo mẫu trong Thiết lập)
lib/maillog.js          Nhật ký gửi tin (data/maillog.json)
lib/payments.js         Thanh toán online: SePay (webhook chuyển khoản / MoMo / ZaloPay), VNPay thẻ + VNPay trả góp (HMAC-SHA512)
lib/translate.js        Tiếng Anh tự dịch bằng Claude (hàng đợi nền, bộ nhớ dịch data/translations.json)
lib/paths.js            Thư mục dữ liệu (DC_DATA_DIR, mặc định data/) và ảnh tải lên (DC_UPLOAD_DIR)
lib/ranking.js          Dapper Combat Academy Ranking: võ sĩ, sự kiện, kết quả (data/fighters.json, data/events.json), tính điểm / thứ hạng / sao / hạng
routes/ranking.js       API xếp hạng: /api/ranking (công khai), /api/admin/ranking, /api/fighters, /api/events
public/xep-hang.html    Khuôn trang xếp hạng (/xep-hang, /vo-si, /su-kien); assets/js/xephang.js vẽ trang, assets/css/xephang.css
tools/ranking-demo.js   Tạo dữ liệu mẫu 20 võ sĩ + 8 sự kiện + ảnh minh họa (public/assets/img/fighters/)
public/assets/js/admin-pay.js  Màn hình Thanh toán online: khóa SePay / VNPay / VNPay trả góp, đường dẫn webhook / IPN, nút thử
public/assets/js/admin-ai.js   Màn hình Tiếng Anh (AI): khóa, trạng thái, dịch phần còn thiếu
public/assets/js/admin-ops.js  Màn hình vận hành: Khách hàng, Hội viên, Tài khoản & phân quyền, Sao lưu
tests/                  Kiểm tra tự động (npm test)
public/phieu.html       Trang phiếu xác nhận cho khách (/phieu/<mã>?k=…); assets/js/slip.js vẽ phiếu + ảnh PNG
data/seed/cms-catalog.json  Danh mục nội dung: mọi chữ / ảnh / video (khu vực, loại, nội dung mặc định, kích thước gợi ý)
data/cms.json           Phần đã sửa trong /admin (dữ liệu chạy thật — sao lưu cùng data/)
tools/cms-build.js      Gắn khóa nội dung vào trang (data-cms, DC.x, DC.m) và dựng lại danh mục
tools/cms-structure.js  Đánh dấu cấu trúc: khối trang, danh sách, icon, link, số thứ tự; bảng màu; nhãn dễ hiểu (chạy sau cms-build)
tools/cms-js-pages.js   Danh mục chữ / ảnh / SEO của Truyền Nghề và Academy Ranking (2 trang dựng hoàn toàn bằng JS) — đọc ?cmsdump trên máy chủ thử
tools/cms-capture.browser.js  Đo trên trang thật: chữ đang hiển thị, chữ bị ẩn, khung ảnh/video → kích thước gợi ý
tools/export-pages.js   Công cụ đã dùng để chuyển 4 trang thiết kế (file HTML nhúng base64) thành website này
```

### Nội dung trang hoạt động thế nào

- Chữ trong HTML có thuộc tính `data-cms="khóa"`. Ảnh/video có `data-cms-media` (hoặc `data-cms-poster` cho ảnh chờ của video).
- Chữ do JavaScript dựng được bọc bằng `DC.x("khóa", 0|1, "mặc định")` (0 = tiếng Việt, 1 = tiếng Anh). Ảnh do JavaScript dựng được bọc bằng `DC.m("khóa", "/assets/media/…")`.
- Cấu trúc trang: `data-cms-block` (khối trang), `data-cms-list` + `data-cms-item` (danh sách và từng mục), `data-cms-num` (số thứ tự tự đánh lại), `data-cms-icon` (icon SVG), `data-cms-link` (link). Danh sách do JavaScript dựng được bọc bằng `DC.list("khóa", function ($k) { return [ … DC.x($k("khóa chữ"), …) … ]; })`, icon trong JavaScript bằng `DC.i("khóa", '<svg…>')`.
- Mục thêm mới trong danh sách được dựng lại từ một mục gốc; mọi khóa bên trong có thêm đuôi `@<mã mục>` (vd `course.faq.q1@n3k8a`).
- Khi phục vụ trang, server áp phần đã sửa: bố cục, danh sách, ẩn, icon, link, chữ tiếng Việt trong HTML, ảnh/video, màu, phông và thông tin liên hệ. Chữ tiếng Anh và phần do JavaScript dựng lấy từ `window.__CMS` (`/assets/data/cms.js`).

**Khi thêm hoặc đổi chữ, ảnh trực tiếp trong mã** (`public/*.html`, `assets/js/<trang>-1.js`):

1. Chạy `node tools/cms-build.js` rồi `node tools/cms-structure.js` (hoặc `npm run cms:structure`). Khóa cũ và phần đã sửa trong admin được giữ nguyên; chỗ mới được gắn khóa mới. Muốn thêm danh sách mới cho admin: khai báo trong `HTML_LISTS` / `JS_LISTS` ở đầu `tools/cms-structure.js`.
2. Mở `/admin`, đăng nhập, dán `tools/cms-capture.browser.js` vào Console của trình duyệt để đo lại chữ hiển thị và kích thước ảnh. Lúc chạy bước này, `data/cms.json` cần đang trống.

**Truyền Nghề và Academy Ranking** (dựng hoàn toàn bằng JS: `truyen-nghe.js`, `xephang.js`) cũng sửa được ở Nội dung website → tab **Truyền Nghề** / **Academy Ranking**: mọi chữ (khóa `career.<khóa>` / `ranking.<khóa>`; chữ trong dữ liệu lộ trình, tuần học, kỹ năng, nỗi lo, trắc nghiệm là `career.data.<khối>.<vị trí>`), 5 ảnh của Truyền Nghề (2 thẻ góc đầu trang, 2 thẻ học phí, khung "Còn băn khoăn?"), tiêu đề tab + mô tả Google (server ghi vào `<title>` / mô tả; mặc định của Ranking ở `lib/rank-seo.js`). Chỗ `{k}`, `{n}`, `{d}`… trong chữ là số liệu tự điền (tên khóa, ngày, tiền…), giữ nguyên khi sửa. "Xem trên trang" của hồ sơ võ sĩ mở `/vo-si/_` (= võ sĩ đầu tiên), chữ riêng của khóa Võ sĩ mở sẵn góc Võ sĩ. Thêm / đổi chữ trong 2 file JS này → chạy `node tools/cms-js-pages.js` (cms-build giữ nguyên phần của 2 trang này). Ảnh võ sĩ, poster sự kiện sửa ở Academy Ranking → Võ sĩ / Sự kiện.

Ảnh và thông tin sản phẩm sửa ở mục **Sản phẩm**, không nằm trong mục Nội dung.

## Thiết lập kinh doanh (`/admin` → Thiết lập)

Lưu ở `data/settings.json`.

- **Bán hàng:**
  - Phí giao tiêu chuẩn, ngưỡng miễn phí giao, phí và bật/tắt giao hỏa tốc; hỏa tốc chỉ nhận địa chỉ TP.HCM (tắt được).
  - Mã giảm giá: giảm %, giảm số tiền hoặc miễn phí giao; bật/tắt từng mã; hạn dùng, số lượt tối đa, đơn tối thiểu; xem đã dùng bao nhiêu lượt (hủy đơn thì lượt được trả lại).
  - Sản phẩm hiện ở Trang chủ (tối đa 6, theo thứ tự chọn).
- **Danh mục sản phẩm:** thêm, đổi tên (VI/EN), sắp xếp, ẩn khỏi thanh lọc, xóa (chỉ khi không còn sản phẩm). Mỗi danh mục có mô tả trên đầu danh sách, chất liệu, trọng lượng, số tháng bảo hành và loại bảng size (áo / đồ tập / găng / freesize) hiện ở trang chi tiết. Link dạng `/shop?cat=<mã danh mục>` mở sẵn danh mục. Kèm tối đa 4 ô ảnh dẫn tới danh mục dưới lưới sản phẩm.
  - **Trang thanh toán:** bật / tắt từng cách thanh toán (chuyển khoản, MoMo, ZaloPay, thẻ, trả góp — luôn còn ít nhất một cách quét mã); ô email, phường / xã, ghi chú: không bắt buộc / bắt buộc / ẩn. Server kiểm tra lại khi nhận đơn.
  - **Trang chi tiết sản phẩm:** ẩn / hiện từng phần (video, cam kết, logo thanh toán, gợi ý size, tồn kho, ngày giao, điểm nổi bật, "hoàn thiện bộ trang phục", hỏi đáp, bài viết, đánh giá, "khách hàng cũng mua", "đã xem gần đây", đăng ký nhận tin). Phần **đánh giá** đang tắt sẵn vì 12 đánh giá trong mục Chữ trên trang chỉ là mẫu — bật lại khi đã thay bằng đánh giá thật. Sao và số đánh giá dưới tên sản phẩm chỉ hiện khi sản phẩm có số đánh giá (mục Sản phẩm).
- **Học phí & lịch tập:**
  - **Truyền Nghề:** học phí mỗi khóa 1 năm (mặc định Coach 85.000.000₫, Võ sĩ 65.000.000₫), ngày khai giảng (mặc định 20/02/2027) và tên khóa (mặc định K01 — hiện ở nhãn đầu trang, nút "Giữ chỗ khóa K01", tiêu đề ghi danh, giấy nhập môn) — hiện ở trang /truyen-nghe kèm đếm ngược.
  - Học phí Foundation, tiền cọc và **ngày khai giảng** (biến `{found.start}` trên Trang chủ / Khóa học; ngày đã qua thì Tổng quan nhắc cập nhật), lớp HSSV, Membership.
  - **Gói Group Training:** thêm / bớt / sắp xếp gói (số tháng, giá, ghi chú, tên riêng, nhãn "Hời nhất"). Giá mỗi tháng và tiền tiết kiệm tự tính; thẻ giá trên trang, nút chọn gói trong form đăng ký và số tiền server lưu đều theo đây.
  - Giá hiển thị trên trang, form đăng ký, mã QR và số tiền server lưu đều lấy theo mục này.
  - **Lịch tập:** thêm / bớt / sắp xếp hàng (giờ, tên lớp, mô tả, màu, ngày có lớp T2–CN, bấm vào hàng mở form đăng ký chương trình nào / lớp nào).
- **Facebook Pixel** (Thương hiệu & menu): dán ID hoặc cả đoạn mã Pixel (server lấy dãy số). Gắn mã gốc + PageView vào mọi trang công khai (cả Truyền Nghề, Academy Ranking, trang phụ), trừ /admin và phiếu xác nhận. `DC.track` (site.js) gửi ViewContent (xem sản phẩm), AddToCart, InitiateCheckout, Purchase (đặt hàng, kèm giá trị đơn), Lead (đăng ký khóa học / Truyền Nghề, tư vấn setup, nhận tin); không gửi khi trang mở bằng "Xem trên trang" của /admin. Mã tùy chỉnh (`<head>`, cuối trang, CSS) cũng áp lên Truyền Nghề và Academy Ranking.
- **Thương hiệu & menu:** bật / tắt từng mục trên menu (Trang chủ, Cửa hàng, Khóa học, Dịch vụ Setup, Academy Ranking, Truyền Nghề — mặc định ẩn Dịch vụ Setup; tắt chỉ ẩn khỏi menu trên cùng + menu điện thoại, trang vẫn còn); logo trên thanh menu, favicon, địa chỉ để hiện Google Maps ở Trang chủ.
- **Thông báo:** Telegram / email báo đơn mới (ưu tiên hơn `.env`).
  - **Mẫu tin** cho đơn hàng, đăng ký khóa học, yêu cầu tư vấn: tiêu đề và nội dung với biến `{code}`, `{name}`, `{total}`, `{items}`…; dòng có biến trống tự bỏ; xem trước và gửi thử.
  - **Email xác nhận cho khách** (đơn hàng, đăng ký khóa học): tắt sẵn; khi bật, gửi tới email khách nhập (cần cài SMTP). Biến `{slip}` = link phiếu xác nhận (cần điền địa chỉ website).

## Trang thanh toán (giống ErgoChair)

- **Địa chỉ 2 hệ**: khách chọn *Địa chỉ mới* (34 tỉnh → phường / xã, từ 1/7/2025) hoặc *Địa chỉ cũ* (63 tỉnh → quận / huyện → phường / xã). Địa chỉ cũ được máy chủ đổi sang phường + tỉnh mới (`lib/address.js`, `GET /api/address`); đơn ghi tỉnh / phường mới và giữ chữ khách chọn ở `customer.addrOld` (hiện trong đơn, phiếu, email, file Excel; tìm đơn theo cả hai). Dữ liệu: `lib/vn/` + `public/assets/vn/` — thư viện vietnamadminunits (MIT).
- **Thanh toán khi nhận hàng (COD)**: bật / tắt ở Thiết lập → Bán hàng → Trang thanh toán. Đơn COD chuyển “Hoàn tất” → tự ghi đã nhận tiền.
- **Ảnh mã QR công ty**: tải ở Thiết lập → Bán hàng → Trang thanh toán; hiện trong ô “Chuyển khoản” (kèm ngân hàng, số tài khoản, chủ tài khoản). Chọn sau khi đặt hàng khách quét *mã VietQR tự tạo* (có sẵn số tiền + nội dung, khuyên dùng) hay *ảnh QR tải lên*.
- **Phí giao theo khu vực** (tùy chọn): TP.HCM / miền Nam / miền Trung / miền Bắc theo tỉnh nhận hàng; ngưỡng miễn phí và mã FREESHIP vẫn áp dụng.
- **VAT**: giá niêm yết đã gồm VAT; đơn ghi thuế suất + tiền VAT tách ra (8% → 10% từ ngày đổi, sửa ở Thiết lập → Bán hàng → Thuế VAT). Khách tick “Xuất hóa đơn VAT” (cá nhân / công ty + MST) → đơn có mục hóa đơn; kế toán ghi “Đã xuất” + số hóa đơn trong đơn, file Excel có đủ cột (tiền chưa VAT, VAT, MST…). Danh sách đơn gắn nhãn **HĐ VAT** cho đơn chưa xuất.

## Xác nhận cho khách (phiếu + email)

- Mỗi đơn hàng / đăng ký khóa học có **phiếu xác nhận** riêng: `/phieu/<mã>?k=<khóa>` (khóa ngẫu nhiên, không đoán được). Khách mở được trên web, in / lưu PDF, hoặc **tải ảnh PNG** (có mã VietQR nếu thanh toán chuyển khoản).
- Nút "Tải phiếu xác nhận (ảnh)" và "Xem / in phiếu" hiện ở màn hình đặt hàng thành công (Shop) và bước cuối form đăng ký (Khóa học). Trình duyệt trong Zalo / Facebook không cho tải file → ảnh hiện ra để nhấn giữ lưu.
- Server ghi lại cho từng đơn: email xác nhận đã gửi / lỗi / khách không có email / chưa bật; số lần khách xem, tải phiếu. Xem và gửi lại ở `/admin` (chi tiết đơn / đăng ký, màn hình **Xác nhận & nhật ký gửi tin**).
- **Nhật ký gửi tin** (`data/maillog.json`, 500 dòng gần nhất): mọi tin Telegram / email đã gửi cho chủ shop và cho khách, kèm lỗi nếu có.
- Chữ trên phiếu sửa ở Chữ trên trang → Chung → Phiếu xác nhận.

Trong mục Chữ trên trang, các chữ có **biến** tự điền theo Thiết lập / Liên hệ (giá: 1.000.000 cho tiếng Việt, 1,000,000 cho tiếng Anh). Khi sửa chữ, giữ nguyên phần `{…}`:
- Giá: `{found.price}`, `{found.deposit}`, `{gt.12}`, `{gt.12.mo}`, `{gt.from}`, `{hssv.price}`, `{mem.price}`, `{ship.free}`, `{ship.fee}`, `{ship.express}`.
- Ngày khai giảng: `{found.start}`. Thời gian giao: `{ship.eta}` (vd 2–4), `{ship.eta.exp}`.
- Giờ mở cửa: `{hours.days}`, `{hours.open}`, `{hours.close}`.
- Lịch tập (theo từng hàng trong Lịch tập): `{sched.<chương trình>.<lớp/ca>}` = giờ học, thêm `.days` = ngày có lớp — vd `{sched.found.A}` "20:00 – 21:30", `{sched.found.A.days}` "T2 · T4 · T6", `{sched.gt.am}`, `{sched.hssv}`. Sửa Lịch tập là chữ trên trang đổi theo; lựa chọn lớp / ca trong form đăng ký cũng lấy từ Lịch tập.
- Biến không còn (vd gói / lớp đã xóa) để trống trên trang; mục Chữ trên trang cảnh báo.

Mỗi sản phẩm (mục Sản phẩm) có:
- **Ảnh phụ** cho trang chi tiết (tối đa 12), **video riêng** (thay 2 video chung) và **nhãn trên ảnh**: Tự động / Mới / Bán chạy / Không nhãn.
- **Tên tiếng Anh**, **điểm nổi bật riêng** (trống = 4 điểm chung), **màu tự đặt tên** (ngoài 6 màu có sẵn; tên màu lưu kèm đơn hàng).
- **SEO & đường dẫn:** tiêu đề / mô tả trên Google, đường dẫn `/shop/<đường-dẫn>` tự đặt. Đổi tên hoặc đường dẫn → link cũ tự chuyển (301) sang link mới.

## Thanh toán online (`/admin` → Thiết lập → Thanh toán online)

Tiền về là đơn hàng / đăng ký **tự chuyển “Đã nhận tiền”**, báo Telegram / email cho chủ shop, khách thấy “Đã thanh toán” trên màn hình đặt hàng và phiếu xác nhận. Không còn thanh toán khi nhận hàng (COD); đơn nhân viên tạo tay có thêm “Tiền mặt”.

- **Chuyển khoản · MoMo · ZaloPay — SePay tự xác nhận:** cả ba cách đều là quét cùng một mã VietQR (app ngân hàng, app MoMo hay app ZaloPay đều quét được; nội dung chuyển khoản = mã đơn, vd `DC123456`), tiền vào tài khoản ngân hàng của shop. Không có cổng MoMo / ZaloPay riêng. SePay theo dõi tài khoản ngân hàng và gọi `POST /api/pay/sepay/webhook` (chứng thực `Authorization: Apikey <khóa>`). Chuyển thiếu → đơn ghi “còn thiếu”; giao dịch gửi lại không ghi 2 lần. Trong lúc khách mở màn hình có mã QR, trang tự kiểm tra và báo “Đã nhận tiền”.
- **VNPay — thẻ** (ATM, Visa / Mastercard, QR ngân hàng): chuẩn 2.1.0, chữ ký HMAC-SHA512. Khách chọn “Thẻ” ở trang thanh toán → sang VNPay → quay về phiếu xác nhận. Kết quả chính thức qua IPN `GET /api/pay/vnpay/ipn` (khai báo với VNPay). Có chế độ sandbox + nút “Tạo link thử”.
- **VNPay — trả góp bằng thẻ tín dụng** (hệ thống trả góp riêng của VNPay, đặc tả 2.1.1): khách chọn “Trả góp” → bảng chọn **ngân hàng → loại thẻ → kỳ hạn 3 / 6 / 9 / 12 tháng** (xem trước tiền mỗi tháng, tổng trả, phí chuyển đổi do VNPay trả về) → sang trang VNPay nhập thẻ. Server: lấy token (`/oauth/authenticate`, dùng lại tới gần hết hạn), bảng trả góp (`/category/installment-info`), khởi tạo (`/payment/init`, chữ ký nối `|` đúng thứ tự đặc tả), trình duyệt POST `ispTxnId + tmnCode + dataKey` sang `/payment/pay`. Kết quả qua IPN `GET /api/pay/installment/ipn` và Return `/api/pay/installment/return`. VNPay cần email, địa chỉ, tỉnh / thành — khách chưa có thì bảng chọn hỏi thêm. Chỉ hiện khi tổng đơn / học phí từ **mức tối thiểu** đặt ở admin. Địa chỉ API mặc định là môi trường thử; khi ký hợp đồng đổi sang địa chỉ thật VNPay gửi.
- Khách chưa trả (hoặc hủy giữa chừng) có thể **thanh toán lại từ phiếu xác nhận** (thẻ / trả góp); đăng ký khóa học có nút thanh toán online ở bước cuối.
- Mỗi lần thanh toán là một mã giao dịch mới `<mã đơn>T<thời gian>`; server kiểm tra chữ ký, số tiền, mã website, không xử lý trùng (`data/pay-events.json`). Khóa bí mật chỉ lưu trên máy chủ.
- Cần **Địa chỉ website** (Thiết lập → Thông báo) để các cổng gọi về đúng tên miền; IPN cần web đã chạy trên mạng (HTTPS).

## Dapper Combat Academy Ranking (kiểu BoxRec)

Mục **Academy Ranking** trên menu (menu thả xuống): **Lịch sự kiện** (`/su-kien`, chi tiết `/su-kien/<sự kiện>`), **Ranking võ sĩ** (`/xep-hang`), **Thông tin võ sĩ** (`/vo-si`, hồ sơ `/vo-si/<võ sĩ>`); thêm trang **So sánh** (`/so-sanh?a=<võ sĩ>&b=<võ sĩ>`). Chỉ tính nội bộ học viện. Bật / tắt mục này ở Thiết lập → Thương hiệu & menu.

- **Ranking:** bảng tổng hoặc **theo hạng cân**; cột **±** = thứ hạng lên / xuống so với trước sự kiện có kết quả gần nhất (như BoxRec); cột phải có thống kê Academy và kỷ lục (chuỗi thắng, nhiều thắng / KO nhất, tiến bộ kỹ năng nhất).
- **Hồ sơ võ sĩ** (kiểu trang tướng game MOBA): bộ kỹ năng P Q W E R (P = thế đứng, Q W E = 3 kỹ năng HLV chấm cao nhất, R = tuyệt chiêu; tên + mô tả HLV tự đặt được, để trống thì tự tạo), radar 6 kỹ năng, nhận xét của HLV, dễ thắng / khó thắng, **biểu đồ diễn biến điểm**, lịch sử chấm điểm, lịch sử thi đấu, trận sắp tới kèm kèo dự đoán.
- **So sánh:** 2 võ sĩ đối mặt góc đỏ / góc xanh, **kèo dự đoán** (chọn 3 / 5 hiệp, sparring / fight night), thông số, radar chồng, đối đầu trực tiếp.
- **Kèo dự đoán (cho vui, không dùng để cá cược)** — `public/assets/js/rank-predict.js`, dùng chung trang công khai + /admin (xếp trận hiện kèo ngay): chênh điểm xếp hạng + lợi thế lối đánh (tấn công của mình xuyên phòng thủ đối thủ, thể lực theo số hiệp, sải tay, cân nặng, thế đứng, kinh nghiệm, phong độ 6 trận, tuổi; tối đa ±160 điểm) → khả năng thắng theo công thức Elo; tách khả năng hòa, thắng KO / TKO hay tính điểm, đấm hết hiệp, kết quả dễ xảy ra nhất, kèo thập phân (1 / khả năng), các yếu tố quyết định, độ tin cậy theo số trận.
- **Phiếu thông tin võ sĩ in ra giấy:** `/phieu-vo-si` (nút "In phiếu thông tin võ sĩ" ở /admin → Võ sĩ), A4 2 trang: A1–A6 võ sĩ tự ghi (cá nhân, thể hình, kinh nghiệm, phong cách, liên hệ + sức khỏe, đồng ý đăng), B1–B3 HLV ghi (chấm kỹ năng, chiêu, nhận xét). Form võ sĩ trong /admin đánh số khớp từng mục để chép lên. **Liên hệ + sức khỏe (A5) chỉ admin / HLV xem, không bao giờ ra trang công khai.**
- Trang võ sĩ / sự kiện có dữ liệu cho Google (Person, SportsEvent).

- **Điểm kỹ năng:** HLV chấm 6 kỹ năng (kỹ thuật, tốc độ, sức mạnh, phòng thủ, thể lực, di chuyển) thang 100 → trung bình × 10. Mỗi lần đổi điểm được lưu thành một lần chấm (ngày, ghi chú) — hồ sơ hiện lịch sử.
- **Điểm thắng thua:** mỗi trận / sparring có chấm điểm tính kiểu Elo như BoxRec: `E = 1 / (1 + 10^((điểm đối thủ − điểm mình) / 400))`, cộng `40 × (kết quả − E)`; thắng KO / TKO / RTD / DQ × 1.25; hòa = 0.5; không kết quả (NC) không tính.
- **Điểm xếp hạng** = điểm kỹ năng + điểm thắng thua. **Hạng:** Tinh anh ≥ 850, A ≥ 750, B ≥ 650, C ≥ 550, còn lại Tân binh. **Sao** 1–5 theo thứ hạng trong cùng giới tính. **Thứ hạng** theo giới tính (toàn Academy) và theo hạng cân; võ sĩ “Nghỉ thi đấu” không xếp hạng.
- **Hạng cân:** trên web tên hạng luôn kèm số kg, vd “Hạng Ruồi (≤ 52 kg)”, “Hạng Gà (52–56 kg)”, “Hạng Nặng (> 81 kg)”. Sửa tên (tiếng Việt, AI dịch tiếng Anh) và cân tối đa từng hạng ở `/admin` → Academy Ranking → **Hạng cân** (chỉ admin, lưu `data/divisions.json`, `PUT /api/admin/ranking/divisions`); bật “Tự xếp lại” để chuyển võ sĩ vào đúng hạng theo mốc mới.
- Quản trị: `/admin` → Academy Ranking → **Võ sĩ** (thông tin, ảnh, chấm điểm kỹ năng) và **Sự kiện & kết quả** (danh sách trận, người thắng, cách thắng, hiệp). Nhân viên (HLV) nhập được; xóa cần admin; võ sĩ đã có trận không xóa được (chuyển “Nghỉ thi đấu” hoặc tắt “Hiện trên web”).
- Trang công khai chỉ hiện tuổi (không ngày sinh). Giới thiệu võ sĩ, tên / mô tả sự kiện được AI dịch sang tiếng Anh.
- Dữ liệu mẫu: 20 võ sĩ (14 nam, 6 nữ), 8 sự kiện, ảnh minh họa vẽ (không phải ảnh người thật) — `node tools/ranking-demo.js` tạo lại. Trước khi chạy thật: thay bằng võ sĩ thật hoặc xóa / ẩn võ sĩ mẫu.

## Hợp tác với chúng tôi (`/hop-tac`)

Mở từ nút đỏ trên thanh menu (`site.js` → `partner`, kiểu dáng `hop-tac-tab.css`) và khối đỏ đầu menu điện thoại. Trang dựng ở `lib/partner.js`.

Nút trên thanh menu kiểu **chữ lật** (18/12/2026, chủ web chọn trong 6 hướng): nút đỏ, góc trên phải cắt vát như nét cắt của logo DC; chữ tự lật giữa “Hợp tác với chúng tôi” và “Cộng tác viên · Đại lý” (tên hai cột của bảng so sánh). Rê chuột: dừng lật, nền trắng trượt từ trái sang. Màn hình dưới 1600px và điện thoại dùng bản gọn: “Hợp tác” → “Cộng tác viên” → “Đại lý”. Bề rộng nút bằng dòng dài nhất nên thanh menu không giật khi lật. Đang ở trang Hợp tác thì nút xám, đứng yên. Tắt lật: Admin → Trang Hợp tác → “Chữ trên nút tự lật sang tên hai hình thức”. Người bật “giảm chuyển động” trên máy thì nút không lật.

Giao diện trang trọng (17/12/2026): chữ thanh, nhãn in hoa nhỏ, đường kẻ mảnh, nút chữ nhật — không dùng dây đài, hình găng, chữ đỏ cỡ lớn. Lời văn mẫu lịch sự; ô nào còn lời văn mẫu cũ thì tự đổi (`OLD` trong `lib/partner.js`), ô đã tự viết giữ nguyên.

Bố cục trang (17/12/2026, thêm nội dung để cả hai chương trình đều hấp dẫn, không hướng khách về một phía), mỗi phần bật / tắt được:

1. Đầu trang: tiêu đề, lời mời, số điện thoại + nút Gọi / Zalo, ảnh người liên hệ.
2. **Hai thẻ chương trình** ngang hàng (CTV nền sáng, Đại lý nền đen, cùng viền đỏ): lời giới thiệu, 3 con số nổi bật, danh sách quyền lợi, nút đăng ký (mở Zalo). Bốn khối của hai thẻ luôn thẳng hàng nhau (CSS subgrid).
3. **Bảng so sánh** theo từng tiêu chí.
4. **Các bước bắt đầu** của từng hình thức (hai cột).
5. **Quyền lợi chung** của mọi đối tác.
6. **Hỏi đáp** (bấm câu hỏi mới mở câu trả lời; máy chủ gắn dữ liệu FAQPage cho Google / AI).
7. Khối liên hệ cuối trang.

Nội dung mẫu lấy từ hai file Chính sách Dropshipping và Chính sách đại lý 2026–2027. **Không ghi giá nhập / mức hoa hồng lên web** (khách muốn xem thì liên hệ nhận file chính sách); con số trên web chỉ gồm: 0đ vốn, 5 ngày làm việc, từ 10 Kuki, thưởng đến 9%, miễn phí vận chuyển đơn từ 20 triệu, OEM từ 30 Kuki. Đổi chính sách thì nhớ sửa lại các ô này trong admin. File `data/partner.json` đã lưu từ trước (chưa có phần 2, 4, 5, 6) thì các phần đó tự dùng nội dung mẫu.

Sửa ở `/admin` → **Trang Hợp tác** (chỉ admin, lưu `data/partner.json`):

- Ảnh (giữ nền trong suốt của PNG / WebP, tự thu nhỏ; chưa có ảnh thì hiện logo), tên, chức danh, số điện thoại, Zalo (để trống = dùng số điện thoại).
- 2 dòng tiêu đề (cũng là chữ trên nút ở thanh menu), lời mời, bảng so sánh CTV / Đại lý (thêm, xóa, xếp lại dòng; tắt được cả bảng), chữ cuối trang. Chữ dài tự xuống dòng.
- Hai thẻ chương trình (lời giới thiệu, 3 con số, quyền lợi, chữ trên nút), các bước bắt đầu, quyền lợi chung, hỏi đáp: thêm, xóa, xếp lại từng mục. Tên hai thẻ lấy theo tên hai cột của bảng so sánh.
- Tiếng Anh: sửa trong mục “English”; đổi tiếng Việt mà không sửa tiếng Anh thì bản cũ bị bỏ và AI dịch lại.
- Tắt “Hiện nút và trang trên web” → nút, mục trong menu điện thoại, trang (404), sitemap và llms.txt đều ẩn.

## Truyền Nghề (`/truyen-nghe`)

Chương trình đặc biệt: học boxing từ con số 0 để thành nghề trong 1 năm. Mục **Truyền Nghề** trên menu (sau Academy Ranking; tiếng Anh: Pro Pathways). Bật / tắt ở Thiết lập → Thương hiệu & menu.

- **2 khóa, 2 con đường** như 2 góc đài, mỗi khóa một cam kết 100% (lời chủ chương trình, 30/10/2026):
  - **Coach** (góc xanh): 100% cơ hội làm việc tại HVP Academy, hoặc tự do tìm việc ở các phòng tập khác. Đạt tiêu chuẩn nhưng HVP Academy không sắp xếp được công việc và không tìm được việc ở nơi khác → **hoàn 100% học phí**.
  - **Võ sĩ** (góc đỏ): 100% thi đấu dưới màu cờ The Corner. Đạt tiêu chuẩn mà không được thi đấu → **hoàn 100% học phí**.
  - "Tiêu chuẩn" chưa được mô tả trên trang — nên ghi rõ trong hợp đồng / giấy tờ khi nhận học viên.
- Cùng khối lượng: 12 tháng, 5 buổi mỗi tuần (Thứ 2–Thứ 6), 2 ca mỗi ngày; khác nội dung giảng dạy và mục tiêu.
- Trang viết theo đường đi của người mua:
  1. Đầu trang: 2 ảnh tập luyện ghép chéo (rê chuột vào góc nào góc đó nở ra), đồng hồ đếm ngược tới 0 giờ ngày khai giảng (giờ Việt Nam), học phí + giá mỗi ca.
  2. "Muốn đi đường dài, muốn sống cùng với boxing, vướng ở đâu?": 2 tab lớn chọn khóa; 5 nỗi lo thường gặp khi tự đi một mình, mỗi nỗi lo là 1 hàng tách đôi: trái là nỗi lo + "Cái giá phải trả" (hậu quả), phải là cách Truyền Nghề giải quyết (tiêu đề + 3 ý cụ thể lấy từ lộ trình, lịch tuần, kỹ năng).
  3. "Bạn đạt chuẩn, chúng tôi cam kết bằng hợp đồng": 2 tờ giấy cam kết (số 100% lớn, dấu đỏ hoàn học phí, nút giữ chỗ đúng khóa). Cam kết còn nhắc lại ở đầu trang, lộ trình, học phí, form ghi danh, giấy nhập môn và hỏi đáp.
  4. Trắc nghiệm tự đánh giá "Bạn hợp góc nào?": 12 câu chia 4 phần (tính cách, năng lượng, sở thích, mục tiêu), mỗi lựa chọn có điểm Coach / Võ sĩ; kết quả cho % hai góc, nhận xét từng phần, độ tuổi khóa hợp + nút giữ chỗ đúng khóa (chênh dưới 7% = hợp cả hai).
  5. "12 tháng, 4 hiệp, 12 kỹ năng nghề": mỗi hiệp 3 tháng (tháng tự tính từ ngày khai giảng) có ô "Kỹ năng mở khóa" (3 kỹ năng) và danh hiệu Lv.1 → Lv.4 khi qua mốc sát hạch; các ô kỹ năng, mốc, danh hiệu thẳng hàng giữa 4 cột; tuần học mẫu 10 ca (mỗi ca 2–3 tiếng), 2 bộ kỹ năng cạnh nhau (Coach / Võ sĩ), so sánh 2 khóa (có hàng độ tuổi tuyển) (điểm giống nhau gom 1 dòng mờ, điểm khác nhau thành 2 cột xanh / đỏ).
  6. "Bạn nhận về một nghề" (dưới 2 thẻ khóa có khối "Học tới khi thuần thục": có bài test / cuộc thi, chưa qua thì học lại tới khi thuần thục, không mất thêm học phí, không đuổi học; tháng học đầu tiên không phù hợp với Dapper Combat → hoàn 100% học phí đã đóng và kết thúc việc học; tự dừng vì bất kỳ lý do gì → không hoàn — nhắc lại trong form, lộ trình và hỏi đáp): dải "Giữ chỗ hôm nay chỉ 2.000.000đ" chung, rồi 2 thẻ khóa cạnh nhau (Coach 85 triệu / Võ sĩ 65 triệu, đã gồm VAT): ảnh nhuộm màu góc, độ tuổi, đầu ra; những gì nhận về số to, cùng khung hàng nhưng chữ riêng từng khóa (520 ca học nghề dạy / ca luyện thi đấu, 4 danh hiệu trên đường lên, 6 kỹ năng, 1 nghề / 1 đội, 100% đầu ra, 100% hoàn học phí) — trên máy tính các hàng của 2 thẻ thẳng nhau; học phí + giá mỗi ca, mỗi tháng; nút đặt cọc giữ chỗ đúng khóa (chọn sẵn khóa + đặt cọc trong form). Dải đầu trang và thanh dính đáy điện thoại cũng mời "giữ chỗ chỉ 2 triệu" khi đang nhận cọc.
  7. Ghi danh: form + **giấy nhập môn** kiểu tờ đăng ký boxing Mỹ thập niên 70–80 (giấy ngà, chữ slab Alfa Slab One in lệch màu, ruy băng cam kết, cuống vé đục lỗ) hiện tên người đăng ký khi gõ, đóng dấu đỏ "Đã ghi danh" + mã đăng ký khi gửi xong.
  8. Hỏi đáp chia 3 nhóm (Trước khi vào học / Lịch học và học phí / Đầu ra và cam kết), mỗi câu một thẻ; khung "Còn băn khoăn?" có ảnh, số hotline chữ lớn + nút Nhắn Zalo / Gọi hotline, địa chỉ + giờ mở cửa + chỉ đường (lấy ở Liên hệ; hotline còn số mẫu "0909 xxx xxx" thì vẫn hiện số mẫu nhưng chưa bấm gọi được). Chân trang: "Khóa truyền nghề boxing K01, độc quyền tại Dapper Combat. Không dạy cho biết, truyền nghề để hiểu, làm, sống, cống hiến và để lại di sản." + tóm tắt chương trình và cam kết đầu ra. Điện thoại có thanh "Giữ chỗ" dính đáy màn hình.
- Bấm góc đài / thanh "Con đường" để đổi khóa; mở thẳng một khóa: `/truyen-nghe#coach`, `/truyen-nghe#vo-si`. Đường dẫn tắt `/dao-tao`, `/day-nghe`, `/pro`.
- **Ghi danh** lưu vào /admin → Đăng ký khóa học (chương trình `coach` / `fighter`, tên "Truyền Nghề · Coach" / "Truyền Nghề · Võ sĩ", kèm năm sinh + kinh nghiệm). Học phí server tự ghi theo Thiết lập. Khách chọn:
  - **Tư vấn trước** (luôn có): chưa thu tiền (số cần trả = 0).
  - **Đặt cọc giữ chỗ**: chỉ hiện khi đã nhập tiền cọc **và** có cách nhận tiền (tài khoản ngân hàng ở /admin → Thanh toán, hoặc VNPay). Số cần trả = tiền cọc.
  - **Đóng đủ**: hiện khi có cách nhận tiền. Số cần trả = cả học phí (có nút trả góp nếu đang bật trả góp VNPay).
  - Chọn cọc / đóng đủ → màn hình xong hiện mã VietQR đúng số tiền + nội dung chuyển khoản, nút thẻ / trả góp, tự báo "Đã nhận tiền" khi SePay xác nhận; có phiếu xác nhận để tải.
- Thiết lập → Học phí & lịch tập → Truyền Nghề: học phí khóa Coach và khóa Võ sĩ (2 mức riêng), ngày khai giảng, **tiền cọc giữ chỗ** (mặc định 2.000.000₫; 0 = không nhận cọc), **độ tuổi tuyển** (mặc định Coach 18–35, Võ sĩ 18–26, tính theo năm khai giảng; form ghi danh bắt buộc năm sinh và báo khi ngoài độ tuổi, gợi ý khóa còn lại nếu vừa tuổi), **số chỗ mỗi khóa** (0 = không hiện; có số → "Mỗi khóa nhận tối đa … học viên").
- Ảnh mặc định dùng ảnh có sẵn của web (HLV cầm đích: `bc3dad0ad714.jpg`, võ sĩ ra sàn: `bd656e3427a9.jpg`). Mọi chữ (lộ trình, lịch tuần, kỹ năng, trắc nghiệm, hỏi đáp…) và 5 ảnh thay ở /admin → Nội dung website → Truyền Nghề; mặc định nằm trong `public/assets/js/truyen-nghe.js`.

## Email xác nhận tiếng Anh

Khách đặt hàng / đăng ký bằng tiếng Anh nhận email tiếng Anh (giá, cách thanh toán, cách giao ghi bằng tiếng Anh). Có sẵn mẫu tiếng Anh; sửa mẫu tiếng Việt ở Thiết lập → Thông báo thì AI dịch lại (xem trong mục “Bản tiếng Anh” của từng mẫu). Chưa có bản tiếng Anh thì tạm gửi bản tiếng Việt.

## Tiếng Anh tự dịch (AI)

Chủ shop chỉ cần sửa **tiếng Việt**. Khi bấm Lưu ở Chữ trên trang, Sản phẩm (tên, mô tả, điểm nổi bật), Danh mục, Học phí & lịch tập (ghi chú gói, tên lớp) hay Trang phụ, máy chủ nhờ AI (Claude, model `claude-opus-5-5`) dịch phần vừa đổi sang tiếng Anh trong vài giây. Khách bấm **EN** trên website là thấy bản dịch — không phải chờ dịch lúc bấm.

- **Cài đặt:** `/admin` → Nội dung website → **Tiếng Anh (AI)** → dán khóa Claude API (lấy ở console.anthropic.com → API Keys) → Lưu → “Thử khóa”. Hoặc đặt `ANTHROPIC_API_KEY` trong `.env`. Khóa chỉ lưu trên máy chủ, không gửi ra trình duyệt.
- **Trong lúc chờ dịch hoặc khi chưa có khóa:** trang tiếng Anh tạm hiện chữ tiếng Việt mới (không hiện chữ tiếng Anh cũ đã sai nội dung). Màn Tiếng Anh (AI) cho biết còn bao nhiêu chỗ chưa dịch và có nút **Dịch phần còn thiếu**.
- **Muốn tự viết bản tiếng Anh** cho một chỗ: sửa ô English của chỗ đó — AI chỉ dịch lại khi chữ tiếng Việt đổi.
- AI giữ nguyên `{biến}`, thẻ HTML, tên chương trình (Foundation, Group Training…), giá, số điện thoại, đường dẫn. Câu đã dịch được nhớ trong `data/translations.json` nên không tốn tiền dịch lại.
- **Chi phí** (Anthropic tính theo lượng chữ): mỗi lần lưu thường vài trăm đồng; dịch toàn bộ website dưới 50.000đ. Nếu AI từ chối một đoạn vì chính sách an toàn, máy chủ Anthropic tự chạy lại bằng model dự phòng (`fallbacks: "default"`).
- Mã: `lib/translate.js` (hàng đợi dịch nền, gom nhiều câu một lần). Bộ kiểm tra dùng dịch giả (`DC_AI_MOCK=1`), không gọi AI thật.

## Yêu cầu file ảnh / video (dưới mỗi chỗ tải lên trong /admin)

Mọi chỗ tải ảnh / video trong `/admin` (Hình ảnh & video, sản phẩm, danh mục, võ sĩ, poster sự kiện, trang phụ, logo, favicon, icon) có khung **Yêu cầu file**: kích thước (px, tỉ lệ), độ nét, định dạng, thời lượng (video), dung lượng tối đa, lưu ý cắt khung — `public/assets/js/admin-media.js` (`DCAdmin.media`). Ảnh / video ở Nội dung website lấy yêu cầu từ `rec` trong `data/seed/cms-catalog.json`.

- **Ảnh:** không cần ảnh 4K — ảnh lớn hơn kích thước gợi ý hoặc nặng hơn mức tối đa được **tự thu nhỏ + nén** trên trình duyệt trước khi tải lên (JPG, ảnh nền trong suốt → WebP; xóa thông tin EXIF/GPS). Ảnh nhỏ hơn gợi ý / khác tỉ lệ thì báo trước.
- **Video:** **1080p** (Full HD), MP4 H.264, 25–30 khung hình/giây, không cần âm thanh, 6–15 giây. Video đầu Trang chủ tối đa **3 MB**, video khác **5 MB**. Nặng hơn hoặc 2K / 4K → **không nhận**, báo cách xuất lại (CapCut / HandBrake).

## SEO

- `/sitemap.xml` (trang chính, sản phẩm đang bán, trang phụ đã bật) và `/robots.txt` tự tạo; chặn `/admin`, `/api`, `/phieu`, trang thanh toán.
- Mỗi trang có link chuẩn (canonical), `og:image` đường dẫn đầy đủ (Truyền Nghề: ảnh thẻ Coach; võ sĩ / sự kiện: ảnh võ sĩ / poster, ảnh SVG hoặc chưa có thì ảnh chia sẻ của Trang chủ) và `twitter:card`.
- Dữ liệu cho Google: Trang chủ = phòng tập (địa chỉ, giờ mở cửa, mạng xã hội, tên doanh nghiệp, MST); sản phẩm = Product (giá, còn hàng, ảnh); Truyền Nghề = 2 Course (tên, nội dung, đầu ra, học phí, ngày khai giảng); Dịch vụ Setup = Service; Shop = danh sách sản phẩm; võ sĩ = Person; sự kiện = SportsEvent; mọi trang con có BreadcrumbList (Trang chủ › … › trang).
- Mô tả Google của sản phẩm: "Mô tả SEO" của sản phẩm, không có thì mô tả sản phẩm (dưới 110 ký tự thì thêm giá).
- Link Google đi theo được: chip danh mục Shop và breadcrumb sản phẩm là link `/shop?cat=<mã>` (mở sẵn danh mục đó), không còn `<a>` không có `href`.
- Chọn tiếng Anh thì tiêu đề tab và mô tả cũng đổi sang tiếng Anh.
- Tốc độ: server tự nén gzip HTML / JS / CSS / JSON (trang chủ 65 KB → 13 KB, không cần cài thêm gói); ảnh / video không nén lại (đã nén sẵn, cache 1 năm). Video nằm dưới màn hình đầu (`<video data-autoplay preload="none">`, vd 2 băng video Trang chủ, video Khóa học) chỉ tải và chạy khi khách sắp cuộn tới. Video đầu Trang chủ tối đa 3 MB (nhẹ hơn càng tốt), video khác tối đa 5 MB — xem mục Yêu cầu file ảnh / video.
- Cần điền **địa chỉ website** (Thiết lập → Thông báo) khi đưa lên mạng để link chuẩn và ảnh chia sẻ dùng đúng tên miền.

## Thanh toán chuyển khoản (VietQR)

Vào `/admin` → Nội dung website → **Thanh toán**, chọn ngân hàng, nhập số tài khoản và tên chủ tài khoản.
- Màn hình đặt hàng thành công và form đăng ký khóa học sẽ hiện **mã VietQR thật**, có sẵn số tiền và nội dung chuyển khoản là mã đơn (vd `DC871627`), kèm thông tin ngân hàng để khách chuyển tay.
- App ngân hàng, MoMo và ZaloPay đều quét được (tiền vào tài khoản ngân hàng → SePay tự xác nhận nếu đã bật). Ảnh mã do img.vietqr.io tạo.
- Chưa cài tài khoản thì trang hiện mã minh họa.

## Báo đơn mới cho chủ shop

Có đơn hàng, đăng ký khóa học hoặc yêu cầu tư vấn mới thì server gửi tin qua **Telegram** và/hoặc **email**, kèm link mở thẳng trong `/admin`. Cài trong file `.env` (xem `.env.example`):
- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Tạo bot bằng @BotFather.
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `NOTIFY_EMAIL`. Gmail cần "mật khẩu ứng dụng".
- `SITE_URL`: địa chỉ website, để link trong tin nhắn bấm được.

Gửi thử: `POST /api/notify/test` (đăng nhập quản trị). Không cài kênh nào thì bỏ qua, khách vẫn đặt hàng bình thường.

## API công khai

| Phương thức | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/products` | sản phẩm đang hiển thị |
| POST | `/api/orders` | `{items:[{id,size,color,qty}], customer:{name,phone,email,address,ward,city,note}, pay, ship, promo}` |
| POST | `/api/registrations` | đăng ký khóa học |
| POST | `/api/consults` | yêu cầu tư vấn setup |
| POST | `/api/subscribe` | `{email, source}` |

Các form công khai giới hạn số lượt gửi cho mỗi IP để chống spam. API quản trị cần token đăng nhập (`Authorization: Bearer …`).

## Cần thay trước khi chạy thật

Danh sách này nằm trong `/admin` → Thiết lập → **Chuẩn bị chạy thật** (`public/assets/js/admin-launch.js`, `GET /api/admin/launch`): máy chủ tự kiểm tra từng mục mỗi lần mở (hotline, thông tin doanh nghiệp, trang chính sách, dữ liệu mẫu, dung lượng ảnh / video, tài khoản ngân hàng, báo đơn, tài khoản admin, tên miền, HTTPS, thư mục dữ liệu, sao lưu 7 ngày), mỗi mục có nút tới đúng chỗ sửa. Google Search Console và định nghĩa “tiêu chuẩn” (Truyền Nghề) không tự kiểm tra được → bật “Đã làm xong” (`PUT /api/admin/launch`, lưu `data/launch.json`). Còn việc chưa xong thì Tổng quan có thẻ nhắc.

- **Hotline:** đang là số tạm `0909 xxx xxx`. Thay ở `/admin` → Nội dung website → Liên hệ & mạng xã hội (đổi ở mọi trang cùng lúc).
- **Tài khoản nhận chuyển khoản:** cài ở `/admin` → Thanh toán để có mã VietQR thật.
- **Kênh báo đơn mới:** cài Telegram hoặc email trong `.env`.
- **Thanh toán online:** đăng ký SePay (tự xác nhận chuyển khoản / MoMo / ZaloPay), VNPay (thẻ) và dịch vụ trả góp VNPay, rồi nhập khóa ở `/admin` → Thiết lập → Thanh toán online. Chưa cài thì khách vẫn quét mã VietQR, chủ shop đối chiếu sao kê và bật “Đã nhận tiền” trong `/admin`.
- **Trang chính sách** (đổi trả & bảo hành, bảo mật thông tin, giao hàng & thanh toán, điều khoản sử dụng): đang là bản nháp, chưa bật. Đọc lại, sửa đúng thông tin doanh nghiệp rồi bật ở `/admin` → Trang phụ.
- **Dữ liệu mẫu:** 20 võ sĩ (ảnh minh họa) + 8 sự kiện ở Academy Ranking và 8 sản phẩm ở Shop là dữ liệu mẫu — thay bằng thật, ẩn hoặc xóa trong `/admin`. Đánh giá mẫu của sản phẩm đang tắt; chỉ bật khi có đánh giá thật.
- **Biến môi trường trên hosting:** `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SITE_URL`, `DC_DATA_DIR`, `DC_UPLOAD_DIR`, `TRUST_PROXY` (xem mục Đưa lên mạng).
- **Sau khi có tên miền:** điền địa chỉ website ở `/admin` → Thiết lập → Thông báo; khai báo `https://<tên-miền>/sitemap.xml` trong Google Search Console; dán ID Facebook Pixel ở `/admin` → Thiết lập → Thương hiệu & menu (nếu chạy quảng cáo).
- **Sao lưu định kỳ:** `/admin` → Sao lưu dữ liệu + thư mục ảnh đã tải lên.
