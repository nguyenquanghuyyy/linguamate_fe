# LinguaMate Frontend (`linguamate_fe`)

Giao diện web cho **LinguaMate – AI Language Learning Companion**, xây dựng bằng **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS**.

---

## 1. Công nghệ sử dụng

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Giao diện:** Tailwind CSS, bộ component theo chuẩn shadcn/ui, icon `lucide-react`
- **Giao tiếp API:** Gọi cùng domain qua **Next.js Rewrites** (`/api/:path*` → `${API_BASE_URL}/api/:path*`), hỗ trợ HttpOnly Cookie + tự động làm mới phiên (single-flight token refresh)
- **Âm thanh:** Ghi âm microphone trên trình duyệt (`MediaRecorder`) và phát audio mẫu `en-US` (`1.0x` / `0.8x`)

---

## 2. Yêu cầu môi trường

- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **Backend `linguamate_be`** đã cài đặt và đang chạy (mặc định tại `http://localhost:4000`)

---

## 3. Hướng dẫn cài đặt từng bước (Local)

### Bước 1: Clone mã nguồn và cài đặt thư viện
```powershell
git clone https://github.com/nguyenquanghuyyy/linguamate_fe.git
cd linguamate_fe
npm install
```

### Bước 2: Cấu hình biến môi trường (`.env.local`)
Sao chép file `.env.example` thành `.env.local`:
```powershell
Copy-Item .env.example .env.local
```
Nội dung mặc định cho môi trường phát triển local:
```env
API_BASE_URL=http://localhost:4000
```

> **Lưu ý:** Không đưa các API Key bí mật (Azure, Gemini, JWT secret) vào Frontend. Mọi lời gọi AI đều đi qua Backend `linguamate_be`.

---

## 4. Cách chạy ứng dụng

### Chế độ phát triển (Development)
Đảm bảo Backend `linguamate_be` đang chạy ở cổng `4000`, sau đó chạy:
```powershell
npm run dev
```
Mở trình duyệt và truy cập: `http://localhost:3000`

### Chế độ Production (Local)
```powershell
npm run build
npm run start
```

---

## 5. Các trang và tính năng chính

| Đường dẫn | Chức năng |
|---|---|
| `/` | Trang giới thiệu tổng quan LinguaMate |
| `/register`, `/login` | Đăng ký và đăng nhập tài khoản an toàn |
| `/dashboard` | Bảng tổng quan học tập, KPI phát âm, từ vựng, ngữ pháp & biểu đồ tiến bộ (7 ngày / 8 tuần / 6 tháng) |
| `/pronunciation` | 60 câu mẫu `en-US`, nghe mẫu `1.0x`/`0.8x`, ghi âm micro chấm điểm Azure & giải thích tiếng Việt từ Gemini |
| `/vocabulary` | 64 từ vựng theo 4 chủ điểm / 8 chủ đề, phát âm `en-US`, yêu thích, Flashcards, Quiz & Popup **Ôn SRS 8 bậc** ở góc trên bên phải |
| `/vocabulary/review` | Phiên ôn luyện ngắt quãng SRS (`0 ~ 50` từ/lần) kèm thử thách nghe phát âm đoán từ & quiz ngay sau mỗi từ |
| `/grammar` | 4 nhóm / 12 bài học ngữ pháp tiếng Việt + 48 bài tập (Trắc nghiệm, Điền từ, Sửa lỗi) kèm giải thích chi tiết |
| `/history` | Lịch sử luyện phát âm, lọc thời gian/chủ đề, xem chi tiết, so sánh cùng câu mẫu & thử lại giải thích AI |
| `/profile` | Cập nhật hồ sơ, trình độ, mục tiêu học & đổi mật khẩu |
| `/admin` | Cổng Quản trị nội dung (chỉ hiển thị và cho phép truy cập với tài khoản `ADMIN`) |

---

## 6. Kiểm thử & Chất lượng mã nguồn

```powershell
# Kiểm tra kiểu TypeScript
npm run typecheck

# Kiểm tra ESLint
npm run lint

# Kiểm tra build production
npm run build
```

---

## 7. Triển khai Production (Vercel)

1. Import repo `linguamate_fe` vào **Vercel** (Framework Preset: **Next.js**).
2. Thêm biến môi trường trong **Project Settings → Environment Variables**:
   - `API_BASE_URL` = `https://<ten-service-backend-tren-render>.onrender.com`
3. Nhấn **Deploy**. Sau khi có domain Vercel, cập nhật biến `CORS_ORIGIN` bên Render trỏ về đúng domain Vercel đó.
