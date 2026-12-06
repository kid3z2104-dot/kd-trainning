# Hướng Dẫn Cài Đặt & Chạy KD Character Studio

Gói cài đặt này chứa đầy đủ **2 phiên bản** của **KD Character Studio**:
1. **Bản Full Dashboard (Python + FastAPI)** — cài chạy trực tiếp trên Windows / macOS / Linux / Docker (hỗ trợ chuyển đổi `.HEIC`, tách khung hình `.MOV`, lọc trùng, chấm điểm Gemini 4 Hydrogen, tạo ảnh Nano Banana 2.1, xuất LoRA + Colab).
2. **Bản Google AI Studio Build (`aistudio-app/`)** — chạy bằng Node.js + Vite + React, tối ưu cho Google AI Studio Build Mode (`https://aistudio.google.com/apps`).

---

## Cách 1: Cài đặt 1-click trên Windows

1. Cài **Python 3.11+** từ https://www.python.org/downloads/ (nhớ tích **"Add Python to PATH"**).
2. Giải nén `KD-Character-Studio-Install-Pack.zip`.
3. Tạo hoặc sửa file `.env` (sao chép từ `.env.example`) và điền key Gemini của bạn:
   ```env
   GOOGLE_API_KEY=your_gemini_api_key_here
   ```
4. Nhấp đúp chạy file **`install-and-run.bat`**.
5. Trình duyệt sẽ tự mở dashboard tại `http://127.0.0.1:8000`.

*(Tùy chọn để tách khung hình video `.MOV`: cài thêm `ffmpeg` qua `winget install Gyan.FFmpeg`.)*

---

## Cách 2: Cài đặt 1-click trên macOS / Linux

1. Giải nén `KD-Character-Studio-Install-Pack.zip`.
2. (Khuyên dùng) Cài `ffmpeg` để hỗ trợ tách frame video `.MOV`:
   - macOS: `brew install ffmpeg`
   - Ubuntu/Debian: `sudo apt-get install -y ffmpeg libheif1`
3. Điền `GOOGLE_API_KEY=...` vào file `.env`.
4. Chạy lệnh:
   ```bash
   chmod +x install-and-run.sh
   ./install-and-run.sh
   ```
5. Mở `http://127.0.0.1:8000`.

---

## Cách 3: Chạy bằng Docker (đầy đủ ffmpeg + libheif sẵn)

```bash
cp .env.example .env
# Điền GOOGLE_API_KEY vào .env
docker compose up --build
```
Mở `http://127.0.0.1:8000`.

---

## Cách 4: Chạy trên Google AI Studio Build (`aistudio-app/`)

- **Import từ GitHub**: Vào https://aistudio.google.com/apps -> bấm `+` -> **Import from GitHub** -> chọn `kid3z2104-dot/kd-trainning`, nhánh **`aistudio-build`**.
- **Hoặc chạy cục bộ bằng Node.js 20+**:
  ```bash
  cd aistudio-app
  npm install
  GEMINI_API_KEY=your_key npm run dev
  ```
  Mở `http://127.0.0.1:3000`.

---

## Thông tin Google Drive đã cấu hình sẵn

- **Thư mục gốc (`Kd porrtrait training`)**: `1inPbVnMJR-ixEKDTfbJ3xm9F16CyWfkH`
- **Thư mục ảnh nguồn (`face/`)**: `1llLk2nY7DiklyGfVgTTlUZEbxTr7pV1G`
- **Thư mục đầu ra (`output/`)**: `1jQy9I6nw6fvetknR_L2OmwrUUF4tXBnG`
