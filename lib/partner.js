/*
 * Trang "Hợp tác với chúng tôi" (/hop-tac) — sửa ở /admin → Hợp tác với chúng tôi, lưu data/partner.json
 *   Mở từ nút đỏ trên thanh menu (site.js → partner, hop-tac-tab.css). Chữ trên nút lấy từ 2 dòng tiêu đề của trang (window.__CMS.pt).
 *   Giao diện trang trọng (chủ web 17/12/2026: "formal, chỉn chu hơn"): chữ Ysabeau thanh, nhãn mono in hoa, đường kẻ mảnh — không còn dây đài, găng, chữ đỏ cỡ lớn.
 *   Bố cục (17/12/2026, chủ web: "thêm content để cả 2 chương trình đều thơm, UI UX tốt"), mỗi phần bật / tắt và sửa được trong admin:
 *     1. Đầu trang: tiêu đề + lời mời + khối liên hệ, bên phải là ảnh Co-founder
 *     2. plans  – hai thẻ chương trình ngang hàng (CTV nền sáng, Đại lý nền đen): lời giới thiệu, 3 con số, danh sách quyền lợi, nút đăng ký (Zalo)
 *     3. ways   – bảng so sánh theo từng tiêu chí (nhãn | cột 1 | cột 2)
 *     4. steps  – các bước bắt đầu của từng hình thức
 *     5. shared – quyền lợi chung của mọi đối tác
 *     6. faq    – hỏi đáp (thẻ <details>; máy chủ gắn thêm dữ liệu FAQPage cho Google / AI)
 *     7. Khối liên hệ cuối trang
 *   Nội dung mẫu lấy từ Chính sách Dropshipping và Chính sách đại lý 2026–2027, viết cân bằng cho hai bên (không hướng khách về một phía);
 *   KHÔNG ghi giá nhập / mức hoa hồng lên web (khách muốn biết thì liên hệ nhận file chính sách).
 *   Chữ VI / EN đổi bằng data-pg-vi / data-pg-en của khung trang phụ (public/trang.html). Thiếu tiếng Anh → AI tự dịch (lib/translate.js), chưa dịch thì hiện tiếng Việt.
 */
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./paths');
const FILE = path.join(DATA_DIR, 'partner.json');

const two = (vi, en) => ({ vi, en });
const DEFAULT = {
  on: true,
  roll: true,
  title1: two('Hợp tác', 'Partner'),
  title2: two('với chúng tôi', 'with us'),
  lead: two('Dapper Combat hợp tác cùng cộng tác viên, đại lý, phòng tập và câu lạc bộ để phân phối sản phẩm Dapper Dudes. Vui lòng liên hệ trực tiếp để được tư vấn hình thức phù hợp.', 'Dapper Combat works with affiliates, dealers, gyms and clubs to distribute Dapper Dudes products. Please contact us directly to discuss the arrangement that suits you.'),
  photo: '', name: 'Andiez Tran', nick: 'Duy', role: two('Co-founder', 'Co-founder'),
  phone: '+84 907 766 775', zalo: '',   // zalo trống = dùng số điện thoại ở trên
  ways: {
    on: true,
    title: two('So sánh hai hình thức', 'The two models side by side'),
    sub: two('Hai hình thức đặt cạnh nhau theo từng tiêu chí để bạn dễ đối chiếu.', 'Both models set side by side, point by point, so they are easy to compare.'),
    a: two('Cộng tác viên', 'Affiliate'), b: two('Đại lý', 'Dealer'),
    rows: [
      { k: two('Phù hợp với', 'Suitable for'), a: two('Cá nhân, học viên, huấn luyện viên, nhà sáng tạo nội dung muốn có thêm thu nhập', 'Individuals, students, coaches and content creators looking for extra income'), b: two('Cửa hàng, phòng tập, câu lạc bộ đã có lượng khách ổn định', 'Shops, gyms and clubs with an established customer base') },
      { k: two('Vốn ban đầu', 'Starting capital'), a: two('Không cần vốn, không tồn kho', 'No capital and no stock to hold'), b: two('Đơn đầu tiên từ 10 Kuki, 50 hàm bảo hộ răng hoặc 20 áo', 'First order from 10 Kuki, 50 mouthguards or 20 shirts') },
      { k: two('Vận hành', 'Operations'), a: two('Dapper lưu kho, giao hàng, thu tiền và xử lý đổi trả. Bạn chỉ cần giới thiệu khách', 'Dapper handles stock, delivery, payment and returns. You simply refer customers'), b: two('Có sẵn hàng để bán và giao ngay tại cửa hàng, phòng tập và mọi kênh trực tuyến', 'Stock on hand to sell and deliver at once, in store, at the gym and on every online channel') },
      { k: two('Thu nhập', 'Earnings'), a: two('Hoa hồng cố định trên mỗi sản phẩm, không giới hạn số khách', 'A fixed commission on every item, with no limit on the number of customers'), b: two('Lợi nhuận trên mỗi sản phẩm cao hơn nhờ giá sỉ giảm dần theo số lượng', 'A higher margin per item, with wholesale prices that fall as volume grows') },
      { k: two('Ưu đãi', 'Benefits'), a: two('Khách đặt bằng mã của bạn được giảm giá riêng trên từng sản phẩm', 'Customers who order with your code get a dedicated discount on each item'), b: two('Thưởng doanh số theo tháng, quý và năm; miễn phí vận chuyển cho đơn từ 20 triệu', 'Monthly, quarterly and yearly sales bonuses; free shipping on orders from VND 20 million') },
      { k: two('Thanh toán', 'Payment'), a: two('Hoa hồng chốt cuối tháng, chuyển khoản trong 5 ngày làm việc', 'Commission is settled at month end and paid within 5 working days'), b: two('Trả trước 70% khi đặt hàng, 30% còn lại trong 5 ngày sau khi nhận hàng', '70% on order, the remaining 30% within 5 days of delivery') },
      { k: two('Lợi thế', 'Key advantage'), a: two('Bắt đầu ngay, không rủi ro tồn kho, làm được ở bất cứ đâu', 'Start right away, with no inventory risk, from anywhere'), b: two('Làm logo riêng cho phòng tập (OEM) từ 30 Kuki mỗi mẫu; tự quyết định giá bán trên mức tối thiểu', 'Custom gym branding (OEM) from 30 Kuki per design; set your own price above the minimum') },
    ],
    note: two('Hai hình thức có thể kết hợp: đại lý vẫn được làm cộng tác viên cho các đơn khách lẻ. Nếu chưa xác định được hình thức phù hợp, vui lòng liên hệ để được tư vấn.', 'The two models can be combined: dealers may still act as affiliates for retail orders. If you are unsure which one fits, please contact us for advice.'),
  },
  plans: {
    on: true,
    title: two('Chọn chương trình phù hợp với bạn', 'Choose the programme that suits you'),
    sub: two('Cùng sản phẩm, cùng mức giá bán lẻ. Cộng tác viên để bắt đầu ngay mà không cần vốn; đại lý để chủ động nguồn hàng và có lợi nhuận cao hơn trên mỗi sản phẩm.', 'The same products at the same retail price. Become an affiliate to start right away with no capital, or a dealer to hold your own stock and earn a higher margin per item.'),
    a: {
      pitch: two('Giới thiệu sản phẩm và nhận hoa hồng trên từng đơn. Không cần vốn, không giữ hàng.', 'Refer our products and earn a commission on every order. No capital and no stock to hold.'),
      stats: [
        { n: two('0đ', 'VND 0'), t: two('Vốn nhập hàng', 'Capital needed for stock') },
        { n: two('∞', '∞'), t: two('Không giới hạn số khách', 'No limit on customers') },
        { n: two('5 ngày', '5 days'), t: two('Nhận hoa hồng sau khi chốt tháng', 'To be paid after month end') },
      ],
      points: [
        two('Hoa hồng cố định trên mỗi sản phẩm của đơn giao thành công', 'A fixed commission on every item in a delivered order'),
        two('Khách đặt qua bạn được giảm giá so với giá trên web; phần giảm do Dapper chịu, không trừ vào hoa hồng', 'Customers who order through you pay less than the website price; Dapper covers the discount, not your commission'),
        two('Dapper lưu kho, đóng gói, giao hàng, thu tiền và xử lý đổi trả', 'Dapper handles storage, packing, delivery, payment and returns'),
        two('Được cấp mã riêng cùng bộ ảnh, video và thông tin sản phẩm để giới thiệu', 'Your own code, plus product photos, videos and information to share'),
        two('Giới thiệu qua Facebook, Zalo, TikTok, tại phòng tập hoặc trò chuyện trực tiếp', 'Promote on Facebook, Zalo, TikTok, at the gym or in person'),
        two('Bảng đối soát hằng tháng, chuyển khoản trong 5 ngày làm việc', 'A monthly statement, paid by bank transfer within 5 working days'),
      ],
      cta: two('Đăng ký cộng tác viên', 'Become an affiliate'),
    },
    b: {
      pitch: two('Nhập hàng theo giá sỉ, chủ động bán tại cửa hàng, phòng tập và trên mọi kênh.', 'Buy at wholesale prices and sell on your own terms: in store, at the gym and on every channel.'),
      stats: [
        { n: two('10 Kuki', '10 Kuki'), t: two('Đơn sỉ đầu tiên, tùy chọn loại và màu', 'First wholesale order, any mix') },
        { n: two('Đến 9%', 'Up to 9%'), t: two('Thưởng doanh số tháng, quý, năm', 'Monthly, quarterly, yearly bonuses') },
        { n: two('20 triệu', 'VND 20M'), t: two('Đơn từ mức này miễn phí vận chuyển', 'Orders from this value ship free') },
      ],
      points: [
        two('Giá sỉ theo mốc số lượng: nhập càng nhiều, giá nhập càng tốt', 'Tiered wholesale pricing: the more you order, the lower your cost'),
        two('Ba loại thưởng doanh số tháng, quý, năm chạy song song, trừ thẳng vào đơn kế tiếp', 'Monthly, quarterly and yearly bonuses run in parallel and are deducted from your next order'),
        two('Có sẵn hàng để giao ngay; được bán ở mọi kênh, trực tiếp và trực tuyến', 'Stock on hand for immediate delivery; sell on any channel, offline and online'),
        two('Giá bán lẻ tối thiểu áp dụng chung cho toàn hệ thống, không lo bị phá giá', 'One minimum retail price across the whole network, so nobody undercuts you'),
        two('Đổi giá được báo trước ít nhất 15 ngày; đơn đã đặt cọc giữ nguyên giá nhập cũ', 'At least 15 days\' notice of any price change; orders already paid for keep the old cost'),
        two('Làm logo riêng cho phòng tập, câu lạc bộ (OEM) từ 30 Kuki mỗi mẫu', 'Custom gym or club branding (OEM) from 30 Kuki per design'),
      ],
      cta: two('Đăng ký đại lý', 'Become a dealer'),
    },
  },
  steps: {
    on: true,
    title: two('Năm bước để bắt đầu', 'Five steps to get started'),
    sub: two('Quy trình của cả hai hình thức đều gọn. Bước đầu tiên luôn là liên hệ với chúng tôi.', 'Both processes are short. The first step is always to get in touch.'),
    a: [
      { t: two('Đăng ký', 'Sign up'), d: two('Nhắn Zalo cho chúng tôi kèm họ tên, số điện thoại và tài khoản nhận hoa hồng đứng tên bạn.', 'Message us on Zalo with your name, phone number and a bank account in your own name for commissions.') },
      { t: two('Nhận mã riêng', 'Get your code'), d: two('Dapper cấp mã cộng tác viên cùng bộ ảnh, video và thông tin sản phẩm.', 'Dapper issues your affiliate code together with product photos, videos and information.') },
      { t: two('Giới thiệu sản phẩm', 'Spread the word'), d: two('Chia sẻ qua Facebook, Zalo, TikTok, tại phòng tập hoặc trò chuyện trực tiếp.', 'Share on Facebook, Zalo, TikTok, at the gym or in conversation.') },
      { t: two('Đặt đơn giúp khách', 'Place the order'), d: two('Khách muốn mua thì nhắn bạn. Bạn đặt đơn trên dappervietnam.com bằng mã của mình; Dapper giao hàng và thu tiền.', 'When a customer wants to buy, you place the order on dappervietnam.com with your code; Dapper delivers and collects payment.') },
      { t: two('Nhận hoa hồng', 'Get paid'), d: two('Đơn giao thành công được ghi nhận. Hoa hồng chốt cuối tháng và chuyển khoản trong 5 ngày làm việc.', 'Delivered orders are recorded. Commission is settled at month end and paid within 5 working days.') },
    ],
    b: [
      { t: two('Liên hệ', 'Get in touch'), d: two('Gọi hoặc nhắn Zalo để trao đổi nhu cầu và nhận tư vấn.', 'Call or message us on Zalo to discuss your needs.') },
      { t: two('Gửi thông tin', 'Send your details'), d: two('Tên cửa hàng hoặc phòng tập, địa chỉ, kênh bán và mã số thuế.', 'Shop or gym name, address, sales channels and tax code.') },
      { t: two('Ký thỏa thuận', 'Sign the agreement'), d: two('Nhận bảng giá sỉ cùng bộ ảnh, video sản phẩm.', 'Receive the wholesale price list and the product media kit.') },
      { t: two('Đặt đơn đầu tiên', 'Place your first order'), d: two('Đạt số lượng tối thiểu của một dòng sản phẩm, thanh toán trước 70%.', 'Meet the minimum quantity for one product line and pay 70% up front.') },
      { t: two('Nhận hàng và bán', 'Receive and sell'), d: two('Bắt đầu tích lũy doanh số để nhận thưởng tháng, quý và năm.', 'Start building sales towards the monthly, quarterly and yearly bonuses.') },
    ],
  },
  shared: {
    on: true,
    title: two('Quyền lợi chung của mọi đối tác', 'What every partner gets'),
    sub: two('Dù chọn hình thức nào, bạn đều làm việc trên cùng một nền tảng.', 'Whichever model you choose, you work on the same foundation.'),
    items: [
      { t: two('Một mức giá cho cả hệ thống', 'One price across the network'), d: two('Giá bán lẻ tối thiểu áp dụng chung cho mọi kênh, để cộng tác viên và đại lý cùng có lãi thay vì cạnh tranh bằng cách hạ giá.', 'A single minimum retail price applies to every channel, so affiliates and dealers all earn instead of undercutting each other.') },
      { t: two('Hình ảnh, video có sẵn', 'Ready-made media'), d: two('Đối tác được cấp bộ ảnh, video và thông tin sản phẩm chính thức để đăng bài và tư vấn cho khách.', 'Partners receive official product photos, videos and information for posts and customer advice.') },
      { t: two('Bảo hành rõ ràng', 'A clear warranty'), d: two('Kuki được bảo hành bung chỉ 3 năm. Hàng lỗi do sản xuất được đổi trong 7 ngày kể từ ngày nhận.', 'Kuki carries a 3-year stitching warranty. Items with manufacturing defects are exchanged within 7 days of receipt.') },
      { t: two('Thay đổi luôn được báo trước', 'Changes announced in advance'), d: two('Mọi điều chỉnh về giá và chính sách đều được thông báo trước khi áp dụng. Hoa hồng và thưởng được đối soát, xác nhận theo từng kỳ.', 'Any change to prices or policy is announced before it takes effect. Commissions and bonuses are reconciled and confirmed each period.') },
    ],
  },
  faq: {
    on: true,
    title: two('Câu hỏi thường gặp', 'Frequently asked questions'),
    items: [
      { q: two('Tôi nên chọn cộng tác viên hay đại lý?', 'Should I become an affiliate or a dealer?'), a: two('Nếu bạn chưa muốn bỏ vốn hoặc mới thử thị trường, cộng tác viên là cách bắt đầu ngay. Nếu bạn đã có cửa hàng, phòng tập hoặc lượng khách đều, đại lý cho lợi nhuận trên mỗi sản phẩm cao hơn. Hai hình thức có thể kết hợp.', 'If you would rather not invest yet or are testing the market, the affiliate programme lets you start right away. If you already run a shop or gym, or have steady customers, dealing gives a higher margin per item. The two can be combined.') },
      { q: two('Làm cộng tác viên có cần vốn hay nhập hàng không?', 'Do affiliates need capital or stock?'), a: two('Không. Dapper lưu kho, đóng gói và giao hàng thẳng cho khách. Bạn chỉ giới thiệu sản phẩm và đặt đơn giúp khách bằng mã của mình.', 'No. Dapper stores, packs and ships straight to the customer. You simply refer the products and place orders for customers with your code.') },
      { q: two('Hoa hồng cộng tác viên được tính và trả khi nào?', 'When is affiliate commission calculated and paid?'), a: two('Hoa hồng được tính khi đơn giao thành công và qua 7 ngày đổi trả. Dapper chốt vào cuối mỗi tháng, gửi bảng đối soát và chuyển khoản trong 5 ngày làm việc. Đơn hủy hoặc trả hàng không tính hoa hồng.', 'Commission counts once an order is delivered and the 7-day return period has passed. Dapper settles at the end of each month, sends a statement and pays within 5 working days. Cancelled or returned orders earn no commission.') },
      { q: two('Đơn sỉ đầu tiên cần tối thiểu bao nhiêu?', 'What is the minimum first wholesale order?'), a: two('Từ 10 Kuki (được chọn loại, màu và size), hoặc 50 hàm bảo hộ răng, hoặc 20 áo. Bạn không cần nhập đủ mọi sản phẩm: chỉ cần một dòng đạt số lượng tối thiểu là được giá sỉ cho dòng đó.', 'From 10 Kuki (any mix of models, colours and sizes), or 50 mouthguards, or 20 shirts. You do not need to order every product: one line reaching its minimum gets the wholesale price for that line.') },
      { q: two('Đại lý có được bán online không?', 'Can dealers sell online?'), a: two('Có. Đại lý được bán ở mọi kênh, trực tiếp và trực tuyến, với chung một mức giá bán lẻ tối thiểu.', 'Yes. Dealers may sell on any channel, offline and online, at the same minimum retail price.') },
      { q: two('Phòng tập muốn làm sản phẩm mang logo riêng thì thế nào?', 'Can a gym order products with its own logo?'), a: two('Dapper nhận làm Kuki mang logo phòng tập (OEM) từ 30 sản phẩm mỗi mẫu, theo bảng giá đại lý cộng phí làm logo được báo theo thiết kế.', 'Dapper makes Kuki with your gym logo (OEM) from 30 pieces per design, at dealer prices plus a branding fee quoted from your artwork.') },
      { q: two('Bảng giá sỉ và mức hoa hồng cụ thể xem ở đâu?', 'Where can I see the wholesale prices and commission rates?'), a: two('Vui lòng gọi hoặc nhắn Zalo. Chúng tôi sẽ gửi file chính sách đầy đủ của hình thức bạn quan tâm, gồm bảng giá, mức hoa hồng và các mức thưởng.', 'Please call or message us on Zalo. We will send the full policy document for the model you are interested in, including prices, commission rates and bonus tiers.') },
    ],
  },
  touch: {
    title: two('Liên hệ hợp tác', 'Contact us'),
    sub: two('Chúng tôi cũng sẵn sàng trao đổi về các đề xuất khác: sự kiện, phòng tập, hợp tác thương hiệu.', 'We are also open to other proposals: events, gyms and brand collaborations.'),
  },
};
/* Lời văn mẫu cũ → lời văn mẫu hiện tại: ô nào còn nguyên chữ mẫu cũ thì tự đổi; ô chủ web đã tự viết thì giữ nguyên.
   Bảng so sánh: còn nguyên cả bảng mẫu cũ (bản thân mật hoặc bản trang trọng 4 dòng) → thay bằng bảng mẫu hiện tại (7 dòng, lấy từ 2 file chính sách, cân bằng hai bên). */
const OLD = new Map([
  ['Bạn có khách, có phòng tập hay chỉ mới muốn thử bán? Nhắn thẳng cho Duy, hai bên cùng tính cách làm hợp với bạn.', DEFAULT.lead],
  ['Hai cách bắt đầu', DEFAULT.ways.title],
  ['Cùng một sản phẩm, cùng giá bán cho khách. Khác nhau ở số vốn và phần bạn nhận.', DEFAULT.ways.sub],
  ['Cùng sản phẩm và cùng giá bán lẻ cho khách hàng. Điểm khác biệt nằm ở vốn đầu tư và quyền lợi của đối tác.', DEFAULT.ways.sub],
  ['Hai hình thức hợp tác', DEFAULT.ways.title],
  ['Cùng sản phẩm, cùng mức giá bán lẻ. Mỗi hình thức có thế mạnh riêng, tùy theo nguồn lực và mục tiêu của bạn.', DEFAULT.ways.sub],
  ['Chưa chắc nên chọn bên nào? Cứ làm cộng tác viên trước, bán quen tay rồi lên đại lý.', DEFAULT.ways.note],
  ['Chưa xác định hình thức phù hợp? Bạn có thể bắt đầu với vai trò cộng tác viên và chuyển sang đại lý khi doanh số ổn định.', DEFAULT.ways.note],
  ['Chạm găng nhé?', DEFAULT.touch.title],
  ['Có ý tưởng khác, như sự kiện, phòng tập hay thương hiệu, bạn cũng cứ gọi.', DEFAULT.touch.sub],
]);
const sig = rows => rows.map(r => [r.k.vi, r.a.vi, r.b.vi].join('|')).join('¦');
const OLD_TABLES = new Set([
  'Hợp với|Người mới, học viên, HLV, người làm nội dung|Shop, phòng tập, CLB, HLV có lượng khách ổn định¦Vốn|Không cần vốn|Đơn đầu từ 10 Kuki, được trộn loại và màu¦Hàng hóa|Dapper giữ kho và giao cho khách|Bạn giữ hàng, bán tại chỗ và bán online¦Bạn nhận|Hoa hồng cố định trên mỗi sản phẩm|Giá sỉ, chiết khấu sản lượng và thưởng doanh số',
  'Phù hợp với|Cá nhân, học viên, huấn luyện viên, nhà sáng tạo nội dung|Cửa hàng, phòng tập, câu lạc bộ có lượng khách ổn định¦Vốn đầu tư|Không yêu cầu vốn|Đơn đầu tiên từ 10 Kuki, được chọn nhiều loại và màu¦Hàng hóa|Dapper lưu kho và giao hàng đến khách|Đại lý nhập hàng, bán tại cửa hàng và trực tuyến¦Quyền lợi|Hoa hồng cố định trên mỗi sản phẩm|Giá sỉ, chiết khấu theo sản lượng và thưởng doanh số',
]);
function formal(d) {
  if (OLD_TABLES.has(sig(d.ways.rows))) d.ways.rows = JSON.parse(JSON.stringify(DEFAULT.ways.rows));
  for (const [, p] of pairs(d)) { const n = OLD.get(p.vi); if (n) { p.vi = n.vi; p.en = n.en; } }
  return d;
}

/* ─── làm sạch · đọc · lưu ─── */
const IMG = /^\/assets\/(uploads|media|img)\/(?!.*\.\.)[\w./-]+\.(jpe?g|png|webp|gif)$/i;
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const pair = (o, n, d) => { const vi = txt((o || {}).vi, n); return { vi: vi || (d ? d.vi : ''), en: txt((o || {}).en, n) || (!vi && d ? d.en : '') }; };
const digits = s => String(s || '').replace(/\D/g, '');
const phoneOk = s => /^[\d\s+().-]+$/.test(s) && digits(s).length >= 8 && digits(s).length <= 15;
const telOf = s => (/^\s*\+/.test(s) ? '+' : '') + digits(s);
const local = s => digits(s).replace(/^84(?=\d{9}$)/, '0');                 // +84 907… → 0907…
const ZALO = /^https:\/\/([\w-]+\.)?zalo\.me\/[\w./?=&%-]+$/i;
const zaloOf = (z, phone) => (ZALO.test(z) ? z : 'https://zalo.me/' + local(z || phone));
const zaloIn = v => { const z = txt(v, 160); return /^(https?:\/\/)?([\w-]+\.)?zalo\.me\//i.test(z) ? 'https://' + z.replace(/^https?:\/\//i, '') : z; };
const MAX_ROWS = 10, MAX_STEPS = 6, MAX_SHARED = 6, MAX_FAQ = 12;
const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const copy = o => JSON.parse(JSON.stringify(o));
// danh sách: chưa từng lưu (không phải mảng) → nội dung mẫu; đã lưu thì giữ đúng những gì chủ web để lại (kể cả để trống = ẩn)
const list = (v, max, fn, dflt) => (Array.isArray(v) ? v.map(fn).filter(Boolean).slice(0, max) : copy(dflt));
const one = n => o => { const p = pair(o, n); return p.vi ? p : null; };
const duo = (a, na, b, nb) => r => { r = obj(r); const x = { [a]: pair(r[a], na), [b]: pair(r[b], nb) }; return x[a].vi || x[b].vi ? x : null; };
const plan = (r, D) => { r = obj(r); return { pitch: pair(r.pitch, 160), stats: list(r.stats, 3, duo('n', 14, 't', 70), D.stats), points: list(r.points, 8, one(170), D.points), cta: pair(r.cta, 32, D.cta) }; };

function clean(raw) {
  raw = obj(raw);
  const w = obj(raw.ways), c = obj(raw.touch), D = DEFAULT, phone = txt(raw.phone, 24);
  const pl = obj(raw.plans), st = obj(raw.steps), sh = obj(raw.shared), fq = obj(raw.faq);
  const zalo = zaloIn(raw.zalo);
  return {
    on: raw.on !== false,
    roll: raw.roll !== false,   // chữ trên nút ở thanh menu tự lật sang tên hai hình thức
    title1: pair(raw.title1, 16, D.title1), title2: pair(raw.title2, 22, D.title2), lead: pair(raw.lead, 300),
    photo: IMG.test(String(raw.photo || '')) ? String(raw.photo) : '',
    name: txt(raw.name, 40) || D.name, nick: txt(raw.nick, 24), role: pair(raw.role, 40),
    phone: phoneOk(phone) ? phone : D.phone, zalo: ZALO.test(zalo) || phoneOk(zalo) ? zalo : '',
    ways: {
      on: w.on !== false, title: pair(w.title, 80, D.ways.title), sub: pair(w.sub, 240), a: pair(w.a, 24, D.ways.a), b: pair(w.b, 24, D.ways.b),
      rows: (Array.isArray(w.rows) ? w.rows : []).slice(0, MAX_ROWS).map(r => ({ k: pair(obj(r).k, 30), a: pair(obj(r).a, 160), b: pair(obj(r).b, 160) })).filter(r => r.k.vi || r.a.vi || r.b.vi),
      note: pair(w.note, 240),
    },
    // 4 phần thêm 17/12/2026: file đã lưu từ trước chưa có → dùng nội dung mẫu
    plans: raw.plans == null ? copy(D.plans) : { on: pl.on !== false, title: pair(pl.title, 80, D.plans.title), sub: pair(pl.sub, 300), a: plan(pl.a, D.plans.a), b: plan(pl.b, D.plans.b) },
    steps: raw.steps == null ? copy(D.steps) : { on: st.on !== false, title: pair(st.title, 80, D.steps.title), sub: pair(st.sub, 240),
      a: list(st.a, MAX_STEPS, duo('t', 40, 'd', 200), D.steps.a), b: list(st.b, MAX_STEPS, duo('t', 40, 'd', 200), D.steps.b) },
    shared: raw.shared == null ? copy(D.shared) : { on: sh.on !== false, title: pair(sh.title, 80, D.shared.title), sub: pair(sh.sub, 240), items: list(sh.items, MAX_SHARED, duo('t', 50, 'd', 220), D.shared.items) },
    faq: raw.faq == null ? copy(D.faq) : { on: fq.on !== false, title: pair(fq.title, 60, D.faq.title), items: list(fq.items, MAX_FAQ, duo('q', 140, 'a', 420), D.faq.items) },
    touch: { title: pair(c.title, 60, D.touch.title), sub: pair(c.sub, 240) },
  };
}
function get() {
  try { return formal(clean(JSON.parse(fs.readFileSync(FILE, 'utf8')))); } catch { return clean(DEFAULT); }
}
function write(d) { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, FILE); }
// → { error } khi số điện thoại / Zalo chưa đúng (không lưu số sai lên nút Gọi)
function save(raw) {
  raw = obj(raw);
  if (!txt(raw.name, 40)) return { error: 'Chưa nhập tên người liên hệ.' };
  if (!phoneOk(txt(raw.phone, 60))) return { error: 'Số điện thoại chưa đúng. Ví dụ: +84 907 766 775 hoặc 0907 766 775.' };
  const z = zaloIn(raw.zalo);
  if (z && !phoneOk(z) && !ZALO.test(z)) return { error: 'Ô Zalo chỉ nhận số điện thoại hoặc link zalo.me/… (để trống thì dùng số điện thoại).' };
  const was = new Map(pairs(get())), d = clean(raw), redo = [];
  // đổi tiếng Việt mà tiếng Anh giữ nguyên → bản tiếng Anh cũ không còn đúng: xóa, AI dịch lại
  for (const [ref, p] of pairs(d)) {
    const o = was.get(ref);
    if (o && p.vi && o.vi !== p.vi && o.en === p.en) p.en = '';
    if (p.vi && !p.en) redo.push(ref);
  }
  write(d);
  if (redo.length) require('./translate').queue('partner', redo);
  return d;
}
function reset() { try { fs.unlinkSync(FILE); } catch { /* chưa lưu lần nào */ } return get(); }
function stamp() { try { return String(fs.statSync(FILE).mtimeMs); } catch { return '0'; } }

/* ─── Tiếng Anh tự dịch (lib/translate.js) ─── */
function pairs(d) {
  return [['title1', d.title1], ['title2', d.title2], ['lead', d.lead], ['role', d.role], ['w.title', d.ways.title], ['w.sub', d.ways.sub], ['w.a', d.ways.a], ['w.b', d.ways.b], ['w.note', d.ways.note],
    ...d.ways.rows.flatMap((r, i) => ['k', 'a', 'b'].map(f => ['r' + i + '.' + f, r[f]])), ['t.title', d.touch.title], ['t.sub', d.touch.sub],
    ['p.title', d.plans.title], ['p.sub', d.plans.sub],
    ...['a', 'b'].flatMap(s => { const p = d.plans[s], k = 'p.' + s + '.'; return [[k + 'pitch', p.pitch], [k + 'cta', p.cta], ...p.stats.flatMap((x, i) => [[k + 's' + i + '.n', x.n], [k + 's' + i + '.t', x.t]]), ...p.points.map((x, i) => [k + 'p' + i, x])]; }),
    ['s.title', d.steps.title], ['s.sub', d.steps.sub], ...['a', 'b'].flatMap(s => d.steps[s].flatMap((x, i) => [['s.' + s + i + '.t', x.t], ['s.' + s + i + '.d', x.d]])),
    ['c.title', d.shared.title], ['c.sub', d.shared.sub], ...d.shared.items.flatMap((x, i) => [['c' + i + '.t', x.t], ['c' + i + '.d', x.d]]),
    ['f.title', d.faq.title], ...d.faq.items.flatMap((x, i) => [['f' + i + '.q', x.q], ['f' + i + '.a', x.a]])];
}
require('./translate').register('partner', {
  collect(refs) {
    const want = refs && new Set(refs);
    return pairs(get()).filter(([ref, p]) => p.vi && !p.en && (!want || want.has(ref))).map(([ref, p]) => ({ ref, vi: p.vi }));
  },
  apply(results) {
    const d = get(), by = new Map(pairs(d));
    let n = 0;
    for (const r of results) { const p = by.get(r.ref); if (p && p.vi === r.vi && !p.en) { p.en = txt(r.en, 520); n++; } }
    if (n) write(clean(d));
  },
});

/* ─── dựng HTML ─── */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const t = (tag, cls, vi, en) => `<${tag}${cls ? ` class="${cls}"` : ''} data-pg-vi="${esc(vi)}" data-pg-en="${esc(en)}">${esc(vi)}</${tag}>`;

const buttons = d => '<div class="ht-btns">' +
  `<a class="ht-btn ht-btn--red" href="tel:${telOf(d.phone)}">${t('span', '', 'Gọi ngay', 'Call now')}</a>` +
  `<a class="ht-btn" href="${esc(zaloOf(d.zalo, d.phone))}" target="_blank" rel="noopener">${t('span', '', 'Nhắn Zalo', 'Message on Zalo')}</a>` +
  `<button class="ht-copy" type="button" data-ht-copy="${telOf(d.phone)}">${t('span', '', 'Sao chép số', 'Copy number')}</button></div>`;
// cặp VI / EN (chưa có tiếng Anh → tiếng Việt); ô trống thì bỏ hẳn thẻ
const tp = (tag, cls, p) => (p.vi ? t(tag, cls, p.vi, p.en || p.vi) : '');
// chưa có ảnh: logo đã tải lên ở Thiết lập → Thương hiệu, chưa tải thì logo DC
const logoBox = () => { const u = require('./settings').all().brand.logo; return u ? `<div class="ht-ph"><img src="${esc(u)}" alt=""></div>` : LOGO; };
const LOGO = '<div class="ht-ph"><svg viewBox="0 0 200 168" aria-hidden="true"><path fill-rule="evenodd" d="M10 28 28 10h82l12 16 6 34 2 24-2 24-6 34-12 16H28l-18-18zM42 52h58l8 32-8 32H42z"/><path d="M132 10h40l22 22-20 22h-20v60h20l20 22-22 22h-40z"/></svg></div>';
const fullName = d => d.name + (d.nick ? ` (${d.nick})` : '');

const zalo = d => esc(zaloOf(d.zalo, d.phone));
const head = (eyVi, eyEn, title, sub) => `${t('p', 'ht-eyebrow', eyVi, eyEn)}
  ${tp('h2', '', title)}
  ${tp('p', 'ht-sub', sub)}`;
// thẻ chương trình: số thứ tự, tên, lời giới thiệu, 3 con số, quyền lợi, nút đăng ký (mở Zalo) + lối xuống phần Các bước
function planCard(d, side, no, hasSteps) {
  const p = d.plans[side];
  return `<div class="ht-plan ht-plan--${side}">
    <div class="ht-plan-head"><p class="ht-plan-no">${no}</p>${tp('h3', '', d.ways[side])}${tp('p', 'ht-pitch', p.pitch)}</div>
    <div class="ht-stats">${p.stats.map(x => `<div>${tp('b', '', x.n)}${tp('span', '', x.t)}</div>`).join('')}</div>
    <div class="ht-plan-body">${p.points.length ? `${t('p', 'ht-plan-label', 'Quyền lợi', 'Benefits')}<ul class="ht-points">${p.points.map(x => tp('li', '', x)).join('')}</ul>` : ''}</div>
    <div class="ht-plan-foot"><a class="ht-btn ht-btn--red" href="${zalo(d)}" target="_blank" rel="noopener">${tp('span', '', p.cta)}</a>${hasSteps ? `<a class="ht-more" href="#ht-steps">${t('span', '', 'Xem các bước', 'See the steps')}</a>` : ''}</div>
  </div>`;
}
const stepCol = (d, side, no) => (d.steps[side].length ? `<div class="ht-step-col"><h3><small>${no}</small>${tp('span', '', d.ways[side])}</h3>
    <ol>${d.steps[side].map(x => `<li><div>${tp('b', '', x.t)}${tp('span', '', x.d)}</div></li>`).join('')}</ol></div>` : '');

function main(d) {
  const w = d.ways, full = fullName(d), phone = cls => `<a class="ht-phone${cls}" href="tel:${telOf(d.phone)}">${esc(d.phone)}</a>`;
  const portrait = d.photo ? `<img src="${esc(d.photo)}" alt="${esc(full + (d.role.vi ? ', ' + d.role.vi : ''))}" fetchpriority="high">` : logoBox();
  const pl = d.plans, st = d.steps, sh = d.shared, fq = d.faq, hasSteps = st.on && (st.a.length || st.b.length);
  return `<main class="ht">
<section class="ht-hero"><div class="ht-in">
  <div class="ht-copy-col">
    ${t('p', 'ht-eyebrow', 'Hợp tác kinh doanh', 'Business partnership')}
    <h1>${tp('span', 'ht-h1a', d.title1)} ${tp('span', 'ht-h1b', d.title2)}</h1>
    ${tp('p', 'ht-lead', d.lead)}
    <div class="ht-contact">
      ${t('span', 'ht-label', 'Liên hệ trực tiếp', 'Direct contact')}
      ${phone('')}
      ${buttons(d)}
    </div>
  </div>
  <figure class="ht-pic"><div class="ht-frame">${portrait}</div>
    <figcaption><b>${esc(d.name)}${d.nick ? ` <span>(${esc(d.nick)})</span>` : ''}</b>${tp('small', '', d.role)}</figcaption></figure>
</div></section>
${pl.on ? `<section class="ht-sec ht-sec--white ht-plans" id="ht-plans"><div class="ht-wrap">
  ${head('Chương trình hợp tác', 'Partnership programmes', pl.title, pl.sub)}
  <div class="ht-plan-grid">${planCard(d, 'a', '01', hasSteps)}${planCard(d, 'b', '02', hasSteps)}</div>
</div></section>
` : ''}${w.on && w.rows.length ? `<section class="ht-sec ht-ways" id="ht-compare"><div class="ht-wrap">
  ${head('So sánh', 'Comparison', w.title, w.sub)}
  <table class="ht-tape"><thead><tr><td></td><th scope="col" class="ht-a">${tp('span', '', w.a)}</th><th scope="col" class="ht-b">${tp('span', '', w.b)}</th></tr></thead><tbody>
  ${w.rows.map(r => `<tr><th scope="row">${tp('span', '', r.k)}</th><td class="ht-a">${tp('span', '', r.a)}</td><td class="ht-b">${tp('span', '', r.b)}</td></tr>`).join('')}
  </tbody></table>
  ${tp('p', 'ht-note', w.note)}
</div></section>
` : ''}${hasSteps ? `<section class="ht-sec ht-sec--ink ht-steps" id="ht-steps"><div class="ht-wrap">
  ${head('Cách bắt đầu', 'How to start', st.title, st.sub)}
  <div class="ht-step-grid">${stepCol(d, 'a', '01')}${stepCol(d, 'b', '02')}</div>
</div></section>
` : ''}${sh.on && sh.items.length ? `<section class="ht-sec ht-shared" id="ht-shared"><div class="ht-wrap">
  ${head('Quyền lợi chung', 'For every partner', sh.title, sh.sub)}
  <ul class="ht-shared-grid">${sh.items.map(x => `<li>${tp('h3', '', x.t)}${tp('p', '', x.d)}</li>`).join('')}</ul>
</div></section>
` : ''}${fq.on && fq.items.length ? `<section class="ht-sec ht-sec--white ht-faq" id="ht-faq"><div class="ht-wrap ht-faq-in">
  <div class="ht-faq-head">
    ${head('Hỏi đáp', 'Q&A', fq.title, { vi: '' })}
    <p class="ht-faq-ask">${t('span', '', 'Chưa thấy câu trả lời bạn cần?', 'Can\'t find the answer you need?')} <a href="#ht-contact">${t('span', '', 'Liên hệ trực tiếp', 'Contact us directly')}</a></p>
  </div>
  <div class="ht-faq-list">${fq.items.map(x => `<details class="ht-q"><summary>${tp('span', '', x.q)}</summary>${tp('p', '', x.a)}</details>`).join('')}</div>
</div></section>
` : ''}<section class="ht-sec ht-sec--ink ht-touch" id="ht-contact"><div class="ht-wrap ht-touch-in">
  <div>
    ${t('p', 'ht-eyebrow', 'Liên hệ', 'Contact')}
    ${tp('h2', '', d.touch.title)}
    ${tp('p', 'ht-sub', d.touch.sub)}
  </div>
  <div class="ht-card">
    <dl>
      <div>${t('dt', '', 'Người liên hệ', 'Contact person')}<dd>${esc(full)}${tp('small', '', d.role)}</dd></div>
      <div>${t('dt', '', 'Điện thoại', 'Phone')}<dd>${phone(' ht-phone--card')}</dd></div>
    </dl>
    ${buttons(d)}
  </div>
</div></section>
</main>`;
}

// mô tả Google: ≤ 158 ký tự, cắt ở ranh giới chữ
const cut = (s, n = 158) => { s = String(s || '').trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 30)).replace(/[,;:\s–—-]+$/, '') + '…'; };
function page() {
  const d = get(), en = p => p.en || p.vi, call = r => `${r ? r + ' ' : ''}${fullName(d)}: ${d.phone}.`;
  return {
    on: d.on, slug: 'hop-tac', title: { vi: d.title1.vi + ' ' + d.title2.vi, en: en(d.title1) + ' ' + en(d.title2) },
    desc: { vi: cut(call(d.role.vi) + ' ' + d.lead.vi), en: cut(call(en(d.role)) + ' ' + en(d.lead)) },
    body: { vi: '', en: '' }, cover: '', image: d.photo, main: main(d),
    faq: d.faq.on ? d.faq.items.filter(x => x.q.vi && x.a.vi).map(x => [x.q.vi, x.a.vi]) : [],   // → FAQPage (server.js)
  };
}
// cho tab đỏ trên thanh menu (window.__CMS.pt, site.js → partner): chữ [vi, en]
function nav() {
  const d = get(), L = p => [p.vi, p.en || p.vi];
  // w: tên hai hình thức để chữ trên nút tự lật ("Hợp tác với chúng tôi" ↔ "Cộng tác viên · Đại lý"); tắt lật hoặc trang không còn phần nào nói về hai hình thức → null
  const w = d.roll && (d.plans.on || d.ways.on) && d.ways.a.vi && d.ways.b.vi ? [L(d.ways.a), L(d.ways.b)] : null;
  return { on: d.on, a: L(d.title1), b: L(d.title2), w, who: fullName(d), role: L(d.role) };
}
// một dòng cho llms.txt
const llms = () => { const d = get(); return { title: d.title1.vi + ' ' + d.title2.vi, who: `${d.role.vi ? d.role.vi + ' ' : ''}${fullName(d)} ${d.phone}` }; };

module.exports = { get, save, reset, clean, stamp, page, nav, llms, DEFAULT };
