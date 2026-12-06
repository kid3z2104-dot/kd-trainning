# Bắt đầu trong Antigravity

## Mục tiêu
Triển khai một web app chạy trên Ubuntu để quản lý nhân vật kd, tạo ảnh/video nhất quán và training LoRA thật. Đọc AGENTS.md trước; chỉ đọc tài liệu chi tiết đúng giai đoạn để tiết kiệm token.

## Cách dùng
- Clone repo và mở thư mục gốc.
- Rules mới ở .agents/rules/; skill ở .agents/skills/build-kd-studio/SKILL.md.
- Nếu Antigravity đang dùng bản IDE cũ, kiểm tra phần Customizations. Không tự giả định các workflow slash cũ còn hoạt động.
- Bắt đầu bằng prompt bên dưới. Không cần copy mọi tài liệu vào chat.

## Prompt giao việc
Hãy triển khai KD Character Studio trong repo này cho Ubuntu, không dừng ở kế hoạch hoặc mockup.
Đọc AGENTS.md, docs/STATE_OF_WORK.md và docs/IMPLEMENTATION_PLAN.md trước.
Mục tiêu có dashboard tiếng Việt, thư viện nhân vật, phân vai Character/Pose/Style/Scene, Gemini API, Magnific, ComfyUI và training LoRA thật.
Kiểm tra repo và môi trường hiện tại; giữ nguyên phần người dùng đã sửa. Nếu repo chỉ có bộ bàn giao, tạo app mới theo kiến trúc đề xuất. Chọn phiên bản stable hiện hành, pin dependency và ghi ADR.
Hoàn thành từng lát cắt chạy được; không làm nút giả hoặc trạng thái training giả. Provider chưa có credentials phải hiển thị chưa cấu hình, vẫn tiếp tục hoàn thiện phần độc lập.
Không đưa ảnh gốc, embeddings, dataset, trọng số hoặc API key vào Git. Không dùng mặt trong ảnh pose/style làm identity.
Ghi rõ endpoint/capability đã kiểm chứng bằng tài liệu chính thức. Magnific Character Library không phải LoRA; ComfyUI core inference không tự chứng minh khả năng training.
Tạo kiểm thử có ý nghĩa cho quyền truy cập, lọc dataset, quote/idempotency, callback job và phân vai tham chiếu. Kiểm tra desktop/mobile, build và chạy trên Ubuntu. Báo URL thực tế đã xác minh; không bịa URL hoặc kết quả.
Chưa gửi job trả phí đến khi có dữ liệu, quote và thao tác chạy cụ thể của người dùng. Không chờ credentials để viết toàn bộ app.
Cấu hình Git local email kid3z2104@gmail.com; remote chính xác kid3z2104-dot/kd-trainning. Commit mã và hướng dẫn chạy, kèm trạng thái kiểm thử thật.
