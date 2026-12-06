# Linux App Dashboard

Dashboard nội bộ dùng thư viện chuẩn Python 3.10+. Giao diện chạy tại `http://127.0.0.1:8765`. Linux cần systemd ở chế độ user để chạy, dừng và khởi động lại dịch vụ. Chạy bằng tài khoản thường. Nếu điều khiển máy từ xa, dùng SSH port forwarding tới cổng 8765.

## Ubuntu

Xem giao diện và danh sách dự án:

```sh
python3 server.py
```

Chuẩn bị app bên ngoài thư mục dashboard. Với Wallprint Studio, từ thư mục nguồn (chứa `backend` và `frontend`):

```sh
(cd frontend && pnpm install --frozen-lockfile && pnpm run build)
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install --no-cache-dir -r backend/requirements.txt
```

Với native print worker, từ thư mục chứa `server.py`:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --no-cache-dir -r requirements.txt
```

Tạo `.env` quyền 600 trong thư mục worker và đặt `PRINT_ENGINE_TOKEN` trước khi đăng ký. ComfyUI là tùy chọn. Khi chạy trên cùng máy, cần môi trường Linux tại `.venv` của ComfyUI với PyTorch phù hợp phần cứng và model riêng.

Từ thư mục dashboard, đăng ký các app đã chuẩn bị. Bỏ qua tùy chọn của app chưa cài:

```sh
python3 install_units.py --studio "/duong-dan/wallprint-studio-3d-pro" --worker "/duong-dan/wallprint-print-worker"
```

Dịch vụ dashboard tự khởi chạy. Dùng giao diện để khởi chạy từng app khi cần. Đọc nhật ký bằng `journalctl --user -u wallprint-studio.service -n 50`. Kiểm tra Wallprint tại `http://127.0.0.1:8787/api/health` và worker tại `http://127.0.0.1:8080/health`. Dashboard hiển thị trạng thái tiến trình systemd. Endpoint của app dùng để kiểm tra HTTP riêng.

## Kiểm thử

```sh
python3 -B -m unittest -v test_dashboard
node --check dashboard.js
```

Kiểm thử chạy HTTP localhost thật và giả lập systemd. Sau khi cài Ubuntu, chạy, dừng và khởi động lại một app từ giao diện, kiểm tra endpoint và xem nhật ký của dịch vụ.

## Danh mục

- Wallprint Studio 3D Pro là bản chính được chọn vì có frontend, backend và lockfile. Native print worker phục vụ quy trình CMYK/ICC khi cần.
- Chạy ComfyUI trên máy GPU riêng nếu muốn giảm dung lượng máy dashboard.
- KD Character Studio hiện có 15 test cho lớp kiểm tra điều kiện nhận ảnh. Hồ sơ nằm trong danh mục dashboard để có thể đăng ký dịch vụ sau khi có app thực thi.
- Dena cần đối chiếu chức năng có thể chỉ có ở bản này. Checkout PREVIZ 3D trong Documents thiếu mã app. Thư mục NEXUS AI PC OS trong Documents chưa có mã build.
- Chỉ dọn thư mục dependency Windows sau khi xác nhận Linux đã thay thế được bản đang dùng. Giữ tệp thiết kế gốc, dữ liệu người dùng, lockfile và bí mật triển khai bên ngoài repo dashboard.
