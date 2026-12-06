# kd-trainning
Build character

Bộ bàn giao cho **Antigravity xây KD Character Studio trên Ubuntu**, có dashboard, Gemini API, Magnific, ComfyUI và training LoRA thật.

## Bắt đầu
1. Clone repo và mở thư mục gốc trong Antigravity.
2. Đọc [START_HERE_ANTIGRAVITY.md](START_HERE_ANTIGRAVITY.md), rồi giao prompt ở cuối tệp đó cho agent.
3. Agent đọc AGENTS.md, kiểm tra môi trường, lập kế hoạch ngắn rồi triển khai theo docs/IMPLEMENTATION_PLAN.md.
4. Điền bí mật ở máy chạy app, không gửi giá trị trong chat hoặc commit.

## Đây là gì
Đây là **tài liệu triển khai, hợp đồng dữ liệu/API, prompt, rules và checklist**. Repo chưa chứa một dashboard hoàn chỉnh hoặc bản training đã chạy. Không coi bộ tệp này là app có thể npm start ngay.

## Đích sản phẩm
- Web dashboard tiếng Việt, dùng trên Ubuntu; giao diện cinematic old money.
- Thư viện nhân vật, diện mạo có kính/không kính, ảnh gốc và nguồn gốc rõ ràng.
- Tách Character / Pose / Style / Scene ở cả UI và backend.
- Gemini tạo ảnh/video từ tham chiếu; Magnific tạo ảnh/enhance khi API thực tế cho phép.
- ComfyUI chạy workflow qua API, dùng LoRA tương thích khi đã có.
- Training LoRA qua dịch vụ GPU hoặc trainer đã kiểm chứng; không giả lập training bằng Character Library.
- Google Drive là nguồn/đích lưu ảnh và xuất dataset, kết nối OAuth sau.
- Chi phí, tiến trình và trạng thái job lấy từ dữ liệu thật.

## Tệp quan trọng
- docs/PRODUCT_REQUIREMENTS.md — chức năng và UX.
- docs/ARCHITECTURE.md — cấu trúc app, lưu trữ, jobs.
- docs/INTEGRATIONS.md — Gemini, Magnific, ComfyUI.
- docs/TRAINING_LORA.md — dữ liệu và training thật.
- docs/UBUNTU_DEPLOYMENT.md — môi trường Ubuntu.
- contracts/ — giao diện provider và API đề xuất.
- .agents/ — rules ngắn và skill triển khai theo yêu cầu.
- data/kd.character.example.json — mẫu metadata; không chứa ảnh thật.

## Git
Remote: https://github.com/kid3z2104-dot/kd-trainning.git
Email tác giả commit theo yêu cầu: kid3z2104@gmail.com.
Chỉ cấu hình email trong repo này, không thay cấu hình global. Email không thay thế SSH/OAuth authentication.

## Dữ liệu riêng
Repo public chỉ lưu mã nguồn và ví dụ giả định. Ảnh, dataset, embeddings, trọng số và secrets đặt ngoài Git. Import dữ liệu riêng qua app sau khi có xác thực.

Xem trạng thái bàn giao tại docs/STATE_OF_WORK.md.

## Kiểm tra phần lõi mẫu
npm test chạy các ca kiểm tra lọc ảnh training, dùng Node built-in và không cần API key. Đây không phải lệnh chạy dashboard. python3 scripts/verify_bundle.py kiểm tra tính toàn vẹn bộ bàn giao.
