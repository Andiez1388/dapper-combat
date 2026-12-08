/*
 * Đợt 2 — 5 bài "Kiến thức Boxing" (07.12.2026). Đăng bằng: node tools/kien-thuc/dang-bai.js <địa chỉ web> tools/kien-thuc/articles-2.js
 * Ảnh bìa + sơ đồ: public/assets/img/kien-thuc (vẽ bằng tools/kien-thuc/ve-hinh-2.js).
 * Cấu trúc thân bài giống đợt 1: "Trả lời nhanh" → hình → các mục → liên kết nội bộ → "Câu hỏi thường gặp" (h3 + p → FAQPage)
 * → "Nguồn tham khảo". Mục có chữ "bước" ngay trước <ol> → máy chủ tự sinh HowTo.
 * Chỉ ghi số liệu có nguồn; thông tin về Dapper Combat lấy từ trang /khoa-hoc. Không nêu tên mã giảm giá.
 */
const SRC = (href, text, note) => `<li><a href="${href}" rel="noopener" target="_blank">${text}</a>${note ? ' — ' + note : ''}</li>`;
const WHO = SRC('https://www.who.int/news-room/fact-sheets/detail/physical-activity', 'Physical activity (fact sheet)', 'Tổ chức Y tế Thế giới (WHO).');

module.exports = [
  // ───────────────────────────────── 1. Quấn băng tay
  {
    slug: 'cach-quan-bang-tay-boxing',
    topic: 'Trang bị',
    date: '2026-12-07',
    cover: '/assets/img/kien-thuc/cover-quan-bang.jpg',
    title: 'Cách quấn băng tay Boxing đúng cách: 8 bước cho người mới',
    desc: 'Hướng dẫn quấn băng tay Boxing 8 bước: cổ tay, ngón cái, khớp ngón, đan kẽ ngón. Băng dài bao nhiêu là đủ, cách kiểm tra độ chặt, lỗi thường gặp và cách giặt băng.',
    body: `<h2>Trả lời nhanh</h2>
<p>Quấn băng theo thứ tự <strong>cổ tay → ngón cái → khớp ngón → đan kẽ ngón → khóa lại ở cổ tay</strong>. Băng phải phẳng và chặt vừa đủ: nắm tay lại thấy chắc, cổ tay thẳng, ngón tay không tê hay đổi màu. Người lớn thường dùng băng dài khoảng <strong>4,5 m (180 inch)</strong> để đủ vòng bảo vệ cổ tay, khớp ngón và đan qua kẽ ngón.</p>
<figure><img src="/assets/img/kien-thuc/so-do-quan-bang.webp" alt="8 bước quấn băng tay Boxing: móc ngón cái, quấn cổ tay, vòng ngón cái, quấn khớp ngón, bắt chữ X, đan kẽ ngón, thêm một vòng, khóa cổ tay"><figcaption>8 bước quấn băng tay. Vài lần đầu hãy làm chậm, quen tay rồi sẽ nhanh.</figcaption></figure>
<h2>Vì sao phải quấn băng tay khi tập Boxing?</h2>
<p>Bàn tay có nhiều xương nhỏ và khớp nối. Khi đấm bao hoặc pad, lực dội ngược vào cổ tay và khớp ngón. Băng quấn tay <strong>giữ cổ tay thẳng</strong>, ép các xương bàn tay thành một khối và <strong>đệm thêm cho khớp ngón</strong>; găng chỉ là lớp đệm bên ngoài. Băng còn thấm mồ hôi, giúp găng sạch và đỡ mùi hơn: băng giặt được, găng thì khó giặt.</p>
<h2>Chọn băng quấn tay dài bao nhiêu?</h2>
<table><thead><tr><th>Độ dài</th><th>Phù hợp với</th></tr></thead><tbody>
<tr><td>Khoảng 3 m (120 inch)</td><td>Bàn tay nhỏ, trẻ em, tập nhẹ hoặc shadow (đánh gió).</td></tr>
<tr><td>Khoảng 4,5 m (180 inch)</td><td>Phổ biến nhất với người lớn: đủ dài để quấn nhiều vòng cổ tay, khớp ngón và đan kẽ ngón; dùng cho tập bao, pad và sparring.</td></tr></tbody></table>
<p>Nên chọn <strong>băng vải pha sợi co giãn</strong>: ôm tay, ít bị lỏng khi tập. Băng gel (xỏ vào như găng mỏng) đeo nhanh nhưng giữ cổ tay kém hơn băng quấn, chỉ nên dùng khi thật cần sự tiện lợi.</p>
<h2>8 bước quấn băng tay</h2>
<ol><li><strong>Móc ngón cái:</strong> xòe bàn tay, giữ cổ tay thẳng. Móc vòng ở đầu băng vào ngón cái. Băng thường có chữ chỉ mặt úp xuống da; nếu không có, để ý mặt khóa dán sao cho khi quấn xong khóa dán áp được vào băng.</li><li><strong>Quấn cổ tay 3 vòng:</strong> kéo băng qua mu bàn tay, quấn 2–3 vòng ngay trên xương cổ tay. Băng phẳng, không xoắn, chặt vừa phải.</li><li><strong>Vòng qua ngón cái:</strong> từ cổ tay kéo chéo qua mu bàn tay, vòng quanh gốc ngón cái một lần rồi đưa về cổ tay.</li><li><strong>Quấn khớp ngón 3 vòng:</strong> đưa băng qua lòng bàn tay lên khớp ngón (phần chạm bao khi đấm), quấn 2–3 vòng phủ kín cả 4 khớp. Hơi xòe ngón khi quấn để băng không quá chật lúc nắm tay.</li><li><strong>Bắt chữ X trên mu bàn tay:</strong> từ khớp ngón kéo chéo xuống gốc ngón cái, vòng qua ngón cái rồi chéo lên cổ tay, tạo hình chữ X — giúp cổ tay và bàn tay liền một khối.</li><li><strong>Đan 3 kẽ ngón:</strong> từ cổ tay đưa băng qua kẽ ngón út – áp út rồi vòng về cổ tay; lặp lại với kẽ áp út – giữa và giữa – trỏ. Mỗi lần đan đều quay về cổ tay.</li><li><strong>Quấn thêm một vòng khớp ngón:</strong> quấn lại một vòng quanh khớp ngón để giữ các đường đan nằm yên.</li><li><strong>Khóa ở cổ tay:</strong> quấn hết phần băng còn lại quanh cổ tay rồi dán khóa. Nắm – mở tay và đấm nhẹ vài cái để kiểm tra.</li></ol>
<h2>Cách kiểm tra băng đã quấn đúng</h2>
<ul><li><strong>Nắm tay chặt được</strong>, khớp ngón phẳng và có lớp đệm.</li><li><strong>Cổ tay thẳng, không gập</strong> khi đấm thử.</li><li><strong>Không tê, không nhói, đầu ngón không tím tái.</strong> Nếu có, tháo ra quấn lỏng hơn.</li><li>Băng không có nếp gấp hay chỗ xoắn — nếp gấp cọ vào da dễ gây phồng rộp.</li></ul>
<h2>Lỗi thường gặp khi mới tập quấn băng</h2>
<ul><li><strong>Quấn quá chặt:</strong> máu lưu thông kém, tay tê sau vài hiệp.</li><li><strong>Quấn quá lỏng:</strong> băng xô lệch trong găng, cổ tay không được giữ.</li><li><strong>Gập cổ tay khi quấn:</strong> băng giữ cổ tay ở tư thế sai. Luôn để cổ tay thẳng.</li><li><strong>Băng quá ngắn:</strong> không đủ để đan kẽ ngón. Khi đó có thể bỏ bước đan: quấn cổ tay, ngón cái, khớp ngón rồi khóa lại.</li></ul>
<h2>Giặt và cuộn băng đúng cách</h2>
<ul><li>Giặt sau mỗi 1–2 buổi tập, giặt tay hoặc cho vào túi giặt để băng không rối; phơi nơi thoáng gió, hạn chế sấy nóng vì băng dễ mất độ co giãn.</li><li>Phơi khô hẳn rồi mới cuộn. Cuộn bắt đầu từ đầu có khóa dán để vòng ngón cái nằm ngoài cùng — lần sau chỉ cần móc ngón cái là quấn được ngay.</li><li>Nên có 2 bộ băng để thay phiên khi một bộ đang phơi.</li></ul>
<p>Băng quấn tay là món nên mua đầu tiên khi mới tập — xem <a href="/kien-thuc/nguoi-moi-hoc-boxing-can-chuan-bi-gi">checklist cho buổi tập đầu tiên</a>. Quấn băng xong mới thử găng: xem <a href="/kien-thuc/cach-chon-gang-tay-boxing-10-12-14-16oz">cách chọn găng 10–16oz</a>. Chưa chắc mình quấn đúng? Nhờ huấn luyện viên kiểm tra ở buổi tập — <a href="/khoa-hoc#dang-ky">đăng ký học thử tại Dapper Combat</a>.</p>
<h2>Câu hỏi thường gặp</h2>
<h3>Băng quấn tay Boxing dài bao nhiêu là đủ?</h3>
<p>Người lớn thường dùng băng khoảng 4,5 m (180 inch). Bàn tay nhỏ, trẻ em hoặc người chỉ tập nhẹ có thể dùng loại khoảng 3 m (120 inch).</p>
<h3>Quấn băng tay chặt cỡ nào là vừa?</h3>
<p>Đủ chặt để cổ tay thẳng và khớp ngón được giữ khi đấm, nhưng nắm – mở tay vẫn thoải mái, ngón tay không tê hay đổi màu.</p>
<h3>Có thể dùng băng gel thay băng quấn không?</h3>
<p>Được nếu cần nhanh gọn, nhưng băng gel giữ cổ tay kém hơn băng quấn. Khi đánh bao nặng hoặc sparring nên dùng băng quấn.</p>
<h3>Bao lâu nên giặt băng quấn tay?</h3>
<p>Sau mỗi 1–2 buổi tập. Phơi khô hoàn toàn trước khi cuộn lại để tránh mùi.</p>
<h2>Nguồn tham khảo</h2>
<ul>${SRC('https://www.healthline.com/health/how-to-wrap-hands-for-boxing', 'How to Wrap Hands for Boxing', 'Healthline (loại băng, các bước quấn, băng ngắn thì bỏ bước đan).')}${SRC('https://www.everlast.com/blogs/how-to-guides/how-to-wrap-your-hands-for-boxing-step-by-step-guide', 'How to Wrap Your Hands for Boxing: Step-by-Step Guide', 'Everlast.')}</ul>`,
  },

  // ───────────────────────────────── 2. Giảm cân
  {
    slug: 'tap-boxing-co-giam-can-khong',
    topic: 'Sức khỏe',
    date: '2026-12-07',
    cover: '/assets/img/kien-thuc/cover-giam-can.jpg',
    title: 'Tập Boxing có giảm cân không? Một buổi đốt bao nhiêu calo',
    desc: 'Tập Boxing 1 giờ đốt bao nhiêu calo? Bảng ước tính theo cân nặng 50–80 kg (đánh bao, sparring), tập mấy buổi một tuần để giảm cân, ăn uống thế nào và lưu ý an toàn.',
    body: `<h2>Trả lời nhanh</h2>
<p><strong>Có</strong>, nếu bạn tập đều và ăn uống hợp lý. Boxing là bài tập toàn thân cường độ vừa đến cao: người nặng 60–70 kg đánh bao 1 giờ đốt khoảng <strong>350–400 kcal</strong>, sparring khoảng <strong>470–550 kcal</strong>. Cân nặng chỉ giảm khi năng lượng ăn vào ít hơn năng lượng tiêu hao, nên tập Boxing <strong>2–3 buổi/tuần</strong> kết hợp ăn uống điều độ là cách bền vững.</p>
<figure><img src="/assets/img/kien-thuc/so-do-calo.webp" alt="Biểu đồ calo tiêu hao mỗi giờ tập Boxing của người 60 kg và 70 kg: đánh bao, sparring, bài tập mô phỏng hiệp đấu, đấu trên võ đài"><figcaption>Ước tính theo chỉ số MET của Compendium of Physical Activities 2024. Buổi tập thật có khởi động và nghỉ giữa hiệp nên tổng calo thấp hơn.</figcaption></figure>
<h2>Tập Boxing một giờ đốt bao nhiêu calo?</h2>
<p>Mức tiêu hao năng lượng của từng hoạt động được đo bằng chỉ số <strong>MET</strong> (Metabolic Equivalent). 1 MET xấp xỉ năng lượng cơ thể dùng khi ngồi yên, khoảng 1 kcal cho mỗi kg cân nặng mỗi giờ. Vì vậy có thể ước tính nhanh: <strong>kcal/giờ ≈ MET × cân nặng (kg)</strong>.</p>
<table><thead><tr><th>Hình thức tập</th><th>MET</th><th>50 kg</th><th>60 kg</th><th>70 kg</th><th>80 kg</th></tr></thead><tbody>
<tr><td>Đánh bao (nhịp thường)</td><td>5,8</td><td>290</td><td>348</td><td>406</td><td>464</td></tr>
<tr><td>Sparring (đấu tập)</td><td>7,8</td><td>390</td><td>468</td><td>546</td><td>624</td></tr>
<tr><td>Đánh bao nhanh (khoảng 120 cú/phút)</td><td>8,5</td><td>425</td><td>510</td><td>595</td><td>680</td></tr>
<tr><td>Bài tập mô phỏng hiệp đấu</td><td>9,3</td><td>465</td><td>558</td><td>651</td><td>744</td></tr>
<tr><td>Đấu trên võ đài</td><td>12,3</td><td>615</td><td>738</td><td>861</td><td>984</td></tr></tbody></table>
<p>Đơn vị: kcal/giờ. Đây là mức ước tính cho người trưởng thành; con số thật phụ thuộc thể trạng, kỹ thuật và thời gian nghỉ giữa hiệp. Một buổi tập 90 phút thường gồm khởi động, học kỹ thuật, đánh bao hoặc pad và giãn cơ, nên thời gian vận động mạnh ít hơn tổng thời gian buổi tập.</p>
<h2>Vì sao Boxing giúp giảm cân?</h2>
<ul><li><strong>Vận động toàn thân:</strong> mỗi cú đấm dùng chân, hông, thân và vai; cộng thêm di chuyển liên tục nên nhịp tim tăng nhanh.</li><li><strong>Tập theo hiệp:</strong> các hiệp 2–3 phút xen kẽ nghỉ ngắn giống kiểu tập ngắt quãng (interval), vừa tiêu hao năng lượng vừa tăng sức bền tim phổi.</li><li><strong>Có bài sức mạnh:</strong> buổi tập thường có hít đất, gập bụng, squat… giúp giữ khối cơ trong khi giảm mỡ.</li><li><strong>Dễ duy trì:</strong> mỗi buổi học thêm đòn và tổ hợp mới nên ít nhàm chán — mà tập đều đặn mới là yếu tố quyết định.</li></ul>
<h2>Tập mấy buổi một tuần để giảm cân?</h2>
<p>WHO và NHS (Anh) khuyến nghị người trưởng thành vận động <strong>ít nhất 150 phút cường độ vừa hoặc 75 phút cường độ cao mỗi tuần</strong>, cộng bài tập sức mạnh ít nhất 2 ngày/tuần. Hai đến ba buổi Boxing 60–90 phút mỗi tuần đã đạt mức này.</p>
<p>Theo CDC (Mỹ), người giảm cân từ từ, khoảng <strong>0,5–1 kg mỗi tuần</strong> (1–2 pound), thường giữ được cân nặng tốt hơn người giảm quá nhanh. Đừng cố tập mỗi ngày ngay từ đầu: cơ thể cần thời gian hồi phục, và chấn thương sẽ khiến bạn phải nghỉ lâu hơn.</p>
<h2>Gợi ý 4 tuần đầu cho người mới</h2>
<ul><li><strong>Tuần 1–2:</strong> 2 buổi/tuần, tập trung tư thế thủ, Jab – Cross và nhảy dây; chưa cần ép cường độ.</li><li><strong>Tuần 3–4:</strong> 2–3 buổi/tuần, thêm đánh bao theo hiệp; ngày nghỉ đi bộ nhanh hoặc đạp xe nhẹ.</li><li><strong>Từ tuần 5:</strong> giữ 3 buổi/tuần, tăng dần số hiệp đánh bao; đo vòng eo và cân nặng mỗi tuần một lần, cùng một giờ trong ngày.</li></ul>
<h2>Ăn uống thế nào khi tập Boxing để giảm cân?</h2>
<ul><li>Không nhịn đói đi tập: ăn bữa chính trước khoảng 2 tiếng hoặc ăn nhẹ trước 30–60 phút.</li><li>Mỗi bữa có đạm (thịt nạc, cá, trứng, đậu phụ), rau xanh và tinh bột vừa phải.</li><li>Hạn chế đồ uống có đường như trà sữa, nước ngọt: chúng chứa khá nhiều calo, dễ bù lại phần năng lượng vừa đốt.</li><li>Ngủ đủ, ít nhất 7 tiếng mỗi đêm; thiếu ngủ khiến dễ thèm ăn và khó hồi phục.</li></ul>
<h2>Lưu ý an toàn cho người mới</h2>
<ul><li>Nếu có bệnh tim mạch, huyết áp, tiểu đường, hen suyễn hoặc chấn thương xương khớp, hãy hỏi ý kiến bác sĩ trước khi tập và báo cho huấn luyện viên.</li><li>Bắt đầu nhẹ, tăng cường độ dần; dừng lại ngay nếu chóng mặt, đau ngực hoặc khó thở bất thường.</li><li>Luôn quấn băng tay khi đánh bao — xem <a href="/kien-thuc/cach-quan-bang-tay-boxing">cách quấn băng tay 8 bước</a>.</li><li>Uống nước từng ngụm nhỏ giữa các hiệp.</li></ul>
<p>Muốn tập đều có người kèm? Xem lớp Group Training và khóa nền tảng tại trang <a href="/khoa-hoc">Khóa học</a>, hoặc <a href="/khoa-hoc#dang-ky">đăng ký học thử</a>. Lần đầu đi tập? Đọc trước <a href="/kien-thuc/nguoi-moi-hoc-boxing-can-chuan-bi-gi">checklist cho buổi tập đầu tiên</a>.</p>
<h2>Câu hỏi thường gặp</h2>
<h3>Tập Boxing 1 tiếng đốt bao nhiêu calo?</h3>
<p>Theo chỉ số MET của Compendium of Physical Activities 2024, người 60–70 kg đánh bao 1 giờ đốt khoảng 350–400 kcal, sparring khoảng 470–550 kcal. Người nặng hơn đốt nhiều hơn.</p>
<h3>Tập Boxing bao lâu thì giảm cân?</h3>
<p>Mức giảm an toàn và dễ duy trì là khoảng 0,5–1 kg mỗi tuần (theo CDC). Tốc độ thật phụ thuộc chế độ ăn, giấc ngủ và số buổi tập mỗi tuần.</p>
<h3>Tập Boxing có giảm mỡ bụng không?</h3>
<p>Không bài tập nào giảm mỡ riêng một vùng. Boxing giúp giảm mỡ toàn cơ thể, trong đó có mỡ bụng, khi bạn duy trì thâm hụt năng lượng; động tác xoay hông khi đấm giúp cơ bụng săn chắc hơn.</p>
<h3>Người thừa cân có tập Boxing được không?</h3>
<p>Được. Nên bắt đầu ở cường độ nhẹ, nghỉ giữa hiệp đủ lâu và hỏi ý kiến bác sĩ nếu có bệnh nền. Huấn luyện viên có thể điều chỉnh bài tập để giảm tải cho đầu gối và cổ chân.</p>
<h2>Nguồn tham khảo</h2>
<ul>${SRC('https://pacompendium.com/sports/', 'Compendium of Physical Activities — Sports', 'chỉ số MET cho Boxing (mã 15100–15125).')}${SRC('https://pubmed.ncbi.nlm.nih.gov/38242596/', '2024 Adult Compendium of Physical Activities', 'Journal of Sport and Health Science, 2024.')}${WHO}${SRC('https://www.nhs.uk/live-well/exercise/exercise-guidelines/physical-activity-guidelines-for-adults-aged-19-to-64/', 'Physical activity guidelines for adults aged 19 to 64', 'NHS.')}${SRC('https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html', 'Losing Weight', 'CDC (tốc độ giảm cân bền vững).')}</ul>`,
  },

  // ───────────────────────────────── 3. So sánh 3 môn
  {
    slug: 'boxing-kickboxing-hay-muay-thai',
    topic: 'Người mới',
    date: '2026-12-07',
    cover: '/assets/img/kien-thuc/cover-chon-mon.jpg',
    title: 'Boxing, Kickboxing hay Muay Thai: người mới nên học môn nào?',
    desc: 'So sánh Boxing, Kickboxing và Muay Thai: đòn được dùng, ôm ghì, trang bị, môn hợp với từng mục tiêu (giảm cân, rèn phản xạ, thi đấu) — giúp người mới chọn đúng môn.',
    body: `<h2>Trả lời nhanh</h2>
<p>Khác biệt lớn nhất là <strong>bộ đòn được phép dùng</strong>. <strong>Boxing</strong> chỉ dùng hai tay để đấm. <strong>Kickboxing</strong> dùng cả tay và chân; gối, chỏ và ôm ghì bị giới hạn hoặc cấm tùy luật của từng tổ chức. <strong>Muay Thai</strong> dùng nắm đấm, chân, gối, chỏ và ôm ghì (clinch), nên còn được gọi là "nghệ thuật tám chi". Nếu muốn tập trung vào đòn tay, di chuyển và phản xạ với ít nhóm kỹ thuật phải học hơn, Boxing là lựa chọn gọn nhất để bắt đầu.</p>
<figure><img src="/assets/img/kien-thuc/so-do-3-mon.webp" alt="Bảng so sánh Boxing, Kickboxing và Muay Thai theo đòn đấm, đá, gối, chỏ và ôm ghì"><figcaption>So sánh tóm tắt. Luật Kickboxing khác nhau giữa các tổ chức, nên phần gối, chỏ và ôm ghì chỉ mang tính tham khảo.</figcaption></figure>
<h2>Bảng so sánh nhanh</h2>
<table><thead><tr><th>Tiêu chí</th><th>Boxing</th><th>Kickboxing</th><th>Muay Thai</th></tr></thead><tbody>
<tr><td>Đòn được dùng</td><td>Chỉ đấm, từ thắt lưng trở lên</td><td>Đấm, đá; gối tùy luật</td><td>Đấm, đá, gối, chỏ</td></tr>
<tr><td>Ôm ghì (clinch)</td><td>Trọng tài tách ra</td><td>Hạn chế, thường bị tách nhanh</td><td>Là một phần quan trọng của trận đấu</td></tr>
<tr><td>Trọng tâm khi học</td><td>Đòn tay, bộ chân, né – chặn, phản đòn</td><td>Phối hợp tay – chân, giữ khoảng cách</td><td>Đá, gối, chỏ, giữ thăng bằng khi ôm ghì</td></tr>
<tr><td>Trang bị cơ bản</td><td>Găng, băng quấn tay, bọc răng</td><td>Như Boxing, thêm bảo vệ ống chân khi đấu tập</td><td>Như Boxing, thêm bảo vệ ống chân khi đấu tập</td></tr>
<tr><td>Nguồn gốc</td><td>Môn thể thao Olympic; luật hiện đại hình thành ở Anh thế kỷ 19</td><td>Phát triển ở Nhật Bản và Mỹ khoảng thập niên 1960–1970</td><td>Võ thuật truyền thống của Thái Lan</td></tr></tbody></table>
<h2>Boxing phù hợp với ai?</h2>
<ul><li>Người mới muốn học bài bản với ít nhóm kỹ thuật: tư thế thủ, các đòn tay cơ bản, di chuyển và phòng thủ — xem <a href="/kien-thuc/tu-the-thu-va-6-don-co-ban-trong-boxing">tư thế thủ và 6 đòn cơ bản</a>.</li><li>Người muốn rèn phản xạ, sức bền tim phổi và giảm cân — xem <a href="/kien-thuc/tap-boxing-co-giam-can-khong">tập Boxing đốt bao nhiêu calo</a>.</li><li>Người chưa muốn va chạm ống chân: Boxing không có đòn đá nên không phải tập đá hay đỡ đá bằng ống chân.</li></ul>
<h2>Kickboxing phù hợp với ai?</h2>
<ul><li>Người thích kết hợp tay và chân, muốn bài tập đa dạng hơn.</li><li>Người có hông và chân dẻo, hoặc sẵn sàng tập giãn cơ để đá cao.</li></ul>
<h2>Muay Thai phù hợp với ai?</h2>
<ul><li>Người muốn học đủ các đòn ở cự ly gần: gối, chỏ, ôm ghì.</li><li>Người chịu được va chạm nhiều hơn: đá và đỡ đòn bằng ống chân cần thời gian để quen.</li></ul>
<h2>Học Boxing trước có lợi gì nếu sau này học môn khác?</h2>
<p>Đòn tay, tư thế thủ, bộ chân và né đòn của Boxing là nền tảng dùng được ở Kickboxing, Muay Thai và MMA. Vì vậy nhiều người chọn học Boxing trước để có nền tay vững rồi mới học thêm đòn chân. Ngược lại, nếu mục tiêu của bạn là thi đấu Muay Thai, nên học Muay Thai từ đầu để quen luật và cách ra đòn của môn đó.</p>
<h2>Chọn môn theo mục tiêu</h2>
<table><thead><tr><th>Mục tiêu</th><th>Gợi ý</th></tr></thead><tbody>
<tr><td>Giảm cân, giữ dáng</td><td>Môn nào cũng hiệu quả nếu tập đều 2–3 buổi/tuần. Chọn nơi gần nhà, giờ học hợp lịch để duy trì lâu dài.</td></tr>
<tr><td>Rèn phản xạ, đòn tay</td><td>Boxing.</td></tr>
<tr><td>Thích đá, muốn đòn đa dạng</td><td>Kickboxing hoặc Muay Thai.</td></tr>
<tr><td>Muốn thi đấu</td><td>Học đúng môn bạn định thi; hỏi huấn luyện viên về lộ trình và giải đấu phù hợp.</td></tr></tbody></table>
<p>Dapper Combat dạy <strong>Boxing</strong> tại Thủ Đức, có khóa nền tảng 12 tuần cho người mới. Xem <a href="/khoa-hoc">lịch học và học phí</a> hoặc <a href="/khoa-hoc#dang-ky">đăng ký học thử</a> để trải nghiệm trước khi quyết định.</p>
<h2>Câu hỏi thường gặp</h2>
<h3>Boxing và Kickboxing khác nhau thế nào?</h3>
<p>Boxing chỉ dùng tay để đấm, từ thắt lưng trở lên. Kickboxing dùng cả đấm và đá; gối, chỏ và ôm ghì bị giới hạn hoặc cấm tùy luật của từng tổ chức.</p>
<h3>Muay Thai và Kickboxing khác nhau thế nào?</h3>
<p>Muay Thai cho phép dùng chỏ, gối và ôm ghì ở cự ly gần nên được gọi là "nghệ thuật tám chi". Kickboxing thường cấm chỏ và tách hai võ sĩ ra khi ôm ghì.</p>
<h3>Người mới nên học Boxing hay Muay Thai?</h3>
<p>Muốn tập trung vào đòn tay, di chuyển, phản xạ và thể lực thì bắt đầu với Boxing. Thích đòn chân và đánh ở cự ly gần thì chọn Muay Thai. Nên học thử một buổi trước khi đăng ký dài hạn.</p>
<h3>Học Boxing có giúp học MMA sau này không?</h3>
<p>Có. Đòn tay, bộ chân và phòng thủ của Boxing là một phần nền tảng của MMA; khi chuyển sang bạn sẽ học thêm đòn chân, vật và địa chiến.</p>
<h2>Nguồn tham khảo</h2>
<ul>${SRC('https://en.wikipedia.org/wiki/Boxing', 'Boxing', 'Wikipedia.')}${SRC('https://en.wikipedia.org/wiki/Kickboxing', 'Kickboxing', 'Wikipedia.')}${SRC('https://en.wikipedia.org/wiki/Muay_Thai', 'Muay Thai', 'Wikipedia.')}</ul>`,
  },

  // ───────────────────────────────── 4. Học bao lâu
  {
    slug: 'hoc-boxing-bao-lau-thi-biet-danh',
    topic: 'Lộ trình & học phí',
    date: '2026-12-07',
    cover: '/assets/img/kien-thuc/cover-12-tuan.jpg',
    title: 'Học Boxing bao lâu thì biết đánh? Lộ trình 12 tuần cho người mới',
    seoTitle: 'Học Boxing bao lâu thì biết đánh? Lộ trình 12 tuần',
    desc: 'Người mới học Boxing bao lâu thì đánh được? Lộ trình tham khảo 12 tuần: nền tảng, kết hợp đòn, vận dụng; khi nào nên sparring và 5 cách giúp tiến bộ nhanh hơn.',
    body: `<h2>Trả lời nhanh</h2>
<p>Với lộ trình tham khảo 12 tuần, tập đều <strong>2–3 buổi/tuần</strong>: <strong>tuần 1–4</strong> học nền tảng (tư thế thủ, di chuyển, các đòn tay cơ bản), <strong>tuần 5–8</strong> kết hợp 2–3 đòn trên bao và pad, <strong>tuần 9–12</strong> vận dụng phòng thủ – phản đòn và có thể thử đấu tập có kiểm soát nếu huấn luyện viên đồng ý. Mỗi người tiến bộ một tốc độ: số buổi tập, thể lực ban đầu và việc tập đúng kỹ thuật quyết định nhiều hơn số tuần.</p>
<figure><img src="/assets/img/kien-thuc/so-do-12-tuan.webp" alt="Lộ trình học Boxing 12 tuần cho người mới: tuần 1–4 nền tảng, tuần 5–8 kết hợp, tuần 9–12 vận dụng"><figcaption>Lộ trình tham khảo cho người tập 2–3 buổi/tuần, không phải giáo án của một khóa học cụ thể.</figcaption></figure>
<h2>Lộ trình tham khảo 12 tuần</h2>
<table><thead><tr><th>Giai đoạn</th><th>Tập gì</th><th>Làm được gì</th></tr></thead><tbody>
<tr><td><strong>Tuần 1–4</strong><br>Nền tảng</td><td>Tư thế thủ, di chuyển chân, Jab, Cross, Hook, Uppercut; shadow, đánh bao, thể lực nền.</td><td>Đứng thủ vững, ra đòn thẳng không mất thăng bằng, giữ tay che mặt khi đánh.</td></tr>
<tr><td><strong>Tuần 5–8</strong><br>Kết hợp</td><td>Tổ hợp 2–3 đòn, đánh pad cùng huấn luyện viên, chặn – né – lắc người cơ bản.</td><td>Đánh tổ hợp liền mạch, vừa đánh vừa di chuyển, phản ứng theo pad.</td></tr>
<tr><td><strong>Tuần 9–12</strong><br>Vận dụng</td><td>Phòng thủ rồi phản đòn, đấu tập có kiểm soát (nếu huấn luyện viên đồng ý), đánh giá cuối giai đoạn.</td><td>Giữ nhịp qua nhiều hiệp, tự nhận ra lỗi cơ bản, biết lúc nào ra đòn và lúc nào phòng thủ.</td></tr></tbody></table>
<p>Các đòn cơ bản được giải thích kỹ trong bài <a href="/kien-thuc/tu-the-thu-va-6-don-co-ban-trong-boxing">tư thế thủ và 6 đòn cơ bản</a>.</p>
<h2>Bao lâu thì được sparring (đấu tập)?</h2>
<p>Không có mốc thời gian cố định. Chỉ nên sparring khi:</p>
<ul><li>Giữ được tư thế thủ và tay che mặt ngay cả khi mệt.</li><li>Ra đòn có kiểm soát lực, không vung tay.</li><li>Biết chặn, né cơ bản và giữ bình tĩnh khi bị đánh trúng.</li><li>Có đủ đồ bảo hộ: găng 14–16oz, băng quấn tay, <a href="/kien-thuc/cach-dinh-hinh-boc-rang-boxing">bọc răng</a>; mũ bảo hộ nếu lớp yêu cầu.</li><li><strong>Huấn luyện viên đồng ý</strong> và trực tiếp giám sát.</li></ul>
<p>Buổi sparring đầu tiên nên nhẹ nhàng, với bạn tập cùng trình độ; mục tiêu là luyện kỹ thuật, không phải thắng thua.</p>
<h2>5 cách giúp tiến bộ nhanh hơn</h2>
<ul><li><strong>Tập đều:</strong> 2–3 buổi mỗi tuần đều đặn tốt hơn tập dồn 5 buổi rồi nghỉ hai tuần.</li><li><strong>Shadow boxing ở nhà:</strong> 10–15 phút trước gương, đánh chậm để tự sửa tư thế.</li><li><strong>Nhảy dây:</strong> tăng sức bền và nhịp chân.</li><li><strong>Ghi chú sau buổi tập:</strong> huấn luyện viên sửa lỗi gì thì buổi sau tập trung sửa lỗi đó.</li><li><strong>Ngủ đủ, ăn đủ:</strong> cơ thể cần hồi phục để tiếp thu kỹ thuật mới. Quấn băng tay đúng cách để tránh chấn thương làm gián đoạn việc tập — xem <a href="/kien-thuc/cach-quan-bang-tay-boxing">hướng dẫn quấn băng 8 bước</a>.</li></ul>
<h2>Học theo khóa nền tảng tại Dapper Combat</h2>
<p>Nếu muốn có huấn luyện viên kèm theo một lộ trình rõ ràng, khóa <strong>BOOK I — Foundation</strong> tại Dapper Combat kéo dài <strong>12 tuần, 36 buổi</strong>, mỗi buổi 90 phút, lớp 6 học viên, có đánh giá đầu khóa và cuối khóa. Lịch học và học phí xem tại trang <a href="/khoa-hoc">Khóa học</a>; nếu chưa chắc, hãy <a href="/khoa-hoc#dang-ky">đăng ký học thử</a> trước. So sánh các lớp khác tại bài <a href="/kien-thuc/hoc-boxing-o-thu-duc-hoc-phi-lich-tap">học phí và lịch tập ở Thủ Đức</a>.</p>
<h2>Câu hỏi thường gặp</h2>
<h3>Người mới học Boxing bao lâu thì đánh được?</h3>
<p>Tập đều 2–3 buổi/tuần, sau khoảng 4 tuần bạn có thể đứng thủ và ra các đòn tay cơ bản đúng kỹ thuật; sau khoảng 12 tuần có nền tảng phòng thủ – phản đòn. Tốc độ thật tùy thể lực và số buổi tập.</p>
<h3>Học Boxing một tuần mấy buổi là đủ?</h3>
<p>2–3 buổi/tuần là mức phù hợp với người mới: đủ để nhớ kỹ thuật và có thời gian hồi phục giữa các buổi.</p>
<h3>Bao lâu thì được sparring?</h3>
<p>Không có mốc cố định. Chỉ sparring khi đã vững tư thế thủ, ra đòn có kiểm soát, có đủ đồ bảo hộ và được huấn luyện viên đồng ý, giám sát.</p>
<h3>Lớn tuổi mới bắt đầu học Boxing có được không?</h3>
<p>Được, nếu sức khỏe cho phép. Hãy hỏi ý kiến bác sĩ nếu có bệnh nền, bắt đầu nhẹ và báo cho huấn luyện viên về thể trạng của mình.</p>`,
  },

  // ───────────────────────────────── 5. Con gái học Boxing
  {
    slug: 'con-gai-co-nen-hoc-boxing',
    topic: 'Người mới',
    date: '2026-12-07',
    cover: '/assets/img/kien-thuc/cover-con-gai.jpg',
    title: 'Con gái có nên học Boxing? 6 điều nên biết trước buổi đầu',
    desc: 'Con gái học Boxing có tốt không, có bị to tay, có phải đấu tập? 6 điều nữ giới nên biết: lợi ích sức khỏe, trang phục, chọn găng, chọn lớp và lưu ý sức khỏe.',
    body: `<h2>Trả lời nhanh</h2>
<p><strong>Có.</strong> Boxing giúp tăng sức bền tim phổi, săn chắc cơ, giảm căng thẳng và tự tin hơn — những lợi ích không phân biệt nam nữ. Tập Boxing phổ thông <strong>hiếm khi làm tay to</strong> như nhiều người lo, và bạn có thể tập để rèn sức khỏe mà <strong>không cần đấu tập</strong>. Chỉ cần đồ tập thoáng, áo bra thể thao, băng quấn tay và một đôi găng hợp cân nặng là có thể bắt đầu.</p>
<h2>1. Boxing mang lại lợi ích gì cho nữ giới?</h2>
<ul><li><strong>Tim phổi khỏe hơn:</strong> đánh bao, nhảy dây theo hiệp là bài tập cường độ vừa đến cao. WHO khuyến nghị người trưởng thành vận động 150–300 phút cường độ vừa mỗi tuần; 2–3 buổi Boxing mỗi tuần đã đạt mức này.</li><li><strong>Săn chắc toàn thân:</strong> mỗi cú đấm dùng chân, hông, bụng và vai; buổi tập còn có bài sức mạnh với trọng lượng cơ thể.</li><li><strong>Tinh thần và giấc ngủ tốt hơn:</strong> theo WHO, vận động thể chất đều đặn giúp cải thiện sức khỏe tinh thần và giấc ngủ.</li><li><strong>Tự tin hơn:</strong> học cách đứng vững, giữ khoảng cách và phản ứng nhanh.</li><li><strong>Hỗ trợ giảm cân:</strong> xem <a href="/kien-thuc/tap-boxing-co-giam-can-khong">tập Boxing đốt bao nhiêu calo</a>.</li></ul>
<h2>2. Tập Boxing có làm tay to, người thô không?</h2>
<p>Hiếm khi. Muốn cơ to lên rõ rệt cần tập tạ nặng có chủ đích và ăn dư năng lượng trong thời gian dài. Buổi Boxing phổ thông chủ yếu là bài sức bền, kỹ thuật và bài với trọng lượng cơ thể, nên kết quả thường là cơ săn, gọn hơn chứ không to ra. Nếu bạn muốn tăng cơ, đó là mục tiêu riêng cần giáo án riêng.</p>
<h2>3. Có bắt buộc phải đấu tập không?</h2>
<p>Không bắt buộc để tập Boxing rèn sức khỏe: bạn có thể chỉ tập shadow, đánh bao và đánh pad cùng huấn luyện viên. Nếu muốn thử sparring, hãy đợi đến khi vững kỹ thuật cơ bản, có đủ đồ bảo hộ (găng, băng quấn tay, bọc răng, mũ nếu lớp yêu cầu) và có huấn luyện viên giám sát. Nếu lớp bạn chọn có phần đấu tập, hãy hỏi trước về mức độ và đồ bảo hộ cần có. Xem thêm <a href="/kien-thuc/hoc-boxing-bao-lau-thi-biet-danh">bao lâu thì được sparring</a>.</p>
<h2>4. Mặc gì khi đi tập?</h2>
<ul><li><strong>Áo bra thể thao</strong> nâng đỡ tốt, loại dành cho vận động cường độ cao — Boxing có nhiều động tác nhún, xoay người.</li><li>Áo thun hoặc áo ba lỗ thoáng; quần short hoặc legging co giãn.</li><li>Giày thể thao đế mỏng, bám sàn.</li><li>Buộc tóc gọn, tháo trang sức (nhẫn, vòng, khuyên tai dài), cắt móng tay ngắn để không cấn trong găng.</li></ul>
<p>Danh sách đầy đủ cho buổi đầu: <a href="/kien-thuc/nguoi-moi-hoc-boxing-can-chuan-bi-gi">checklist cho người mới học Boxing</a>.</p>
<h2>5. Nên chọn găng bao nhiêu oz?</h2>
<p>Chọn theo cân nặng, không phân biệt nam nữ. Người 45–55 kg thường dùng găng <strong>10–12oz</strong> để tập bao, pad và <strong>14oz</strong> khi sparring; 55–70 kg dùng <strong>12–14oz</strong> để tập bao, pad. Xem bảng đầy đủ trong bài <a href="/kien-thuc/cach-chon-gang-tay-boxing-10-12-14-16oz">cách chọn găng tay Boxing</a>. Nhớ quấn băng tay trước khi đeo găng — <a href="/kien-thuc/cach-quan-bang-tay-boxing">hướng dẫn quấn băng 8 bước</a>.</p>
<h2>6. Chọn lớp và lưu ý sức khỏe</h2>
<ul><li><strong>Học thử trước:</strong> xem không khí lớp, cách huấn luyện viên hướng dẫn người mới và lớp có quá đông không.</li><li><strong>Lớp ít người</strong> giúp huấn luyện viên sửa kỹ thuật cho từng người.</li><li><strong>Ngày kinh nguyệt:</strong> vẫn có thể tập nếu thấy khỏe; giảm cường độ khi mệt hoặc đau bụng.</li><li><strong>Đang mang thai:</strong> hỏi ý kiến bác sĩ trước khi tập và báo cho huấn luyện viên. NHS khuyên tránh các môn có nguy cơ ngã hoặc va chạm vào bụng, vì vậy không tập đối kháng.</li><li>Có bệnh tim mạch, huyết áp hoặc chấn thương xương khớp: hỏi bác sĩ trước khi bắt đầu.</li></ul>
<p>Khóa nền tảng cho người mới tại Dapper Combat học theo lớp 6 học viên. Xem <a href="/khoa-hoc">các lớp và lịch học</a> hoặc <a href="/khoa-hoc#dang-ky">đăng ký học thử</a>.</p>
<h2>Câu hỏi thường gặp</h2>
<h3>Con gái học Boxing có tốt không?</h3>
<p>Có. Boxing giúp tăng sức bền tim phổi, săn chắc cơ, giảm căng thẳng và tự tin hơn. Người mới nên bắt đầu ở cường độ nhẹ và tăng dần.</p>
<h3>Tập Boxing có làm to tay không?</h3>
<p>Hiếm khi. Boxing phổ thông chủ yếu là bài sức bền và kỹ thuật; muốn cơ to lên rõ rệt cần tập tạ nặng và ăn dư năng lượng trong thời gian dài.</p>
<h3>Con gái học Boxing có phải đấu tập không?</h3>
<p>Không bắt buộc. Bạn có thể chỉ tập kỹ thuật, đánh bao và pad. Nếu muốn sparring, cần vững kỹ thuật, đủ đồ bảo hộ và có huấn luyện viên giám sát.</p>
<h3>Nữ nên dùng găng Boxing bao nhiêu oz?</h3>
<p>Chọn theo cân nặng: người 45–55 kg thường dùng găng 10–12oz để tập bao, pad và 14oz khi sparring.</p>
<h3>Đến ngày kinh nguyệt có tập Boxing được không?</h3>
<p>Được nếu bạn thấy khỏe. Hãy giảm cường độ, uống đủ nước và nghỉ khi mệt hoặc đau bụng.</p>
<h2>Nguồn tham khảo</h2>
<ul>${WHO}${SRC('https://www.nhs.uk/pregnancy/keeping-well/exercise/', 'Exercise in pregnancy', 'NHS.')}</ul>`,
  },
];
