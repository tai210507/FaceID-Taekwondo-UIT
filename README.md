# Face ID Taekwondo UIT V4.5 — mã nguồn dành cho GitHub Private

Mã nguồn ứng dụng điểm danh nội bộ Windows: giao diện React + Tailwind CSS chạy trong pywebview, với Python/OpenCV cho xử lý camera, Supabase Auth + Edge Function và Google Sheets.

## Quan trọng: Đây là mã nguồn, KHÔNG phải EXE đã biên dịch

Người được mời vào repository có thể clone, sửa file, chạy thử và gửi Pull Request. Để người dùng thông thường chỉ cần mở EXE và đăng nhập, người quản lý phải đóng gói riêng trên Windows bằng công cụ tạo EXE của dự án.

## Kết nối Supabase trên máy mới (không cần credentials.json)

Ứng dụng đọc `APP_WINDOWS/cloud_public_config.json` khi đăng nhập. **File này cần có trong bản source clone về hoặc bộ EXE phát hành**; `cloud_public_config.example.json` chỉ là mẫu và không được chương trình tự đọc.

Trên laptop quản lý đang chạy tốt:

1. Mở `APP_WINDOWS/cloud_public_config.json` (hoặc tạo từ `cloud_public_config.example.json`).
2. Kiểm tra file chỉ có đúng hai trường `url` và `publishable_key`, với URL `https://<project-ref>.supabase.co` và khóa bắt đầu `sb_publishable_`.
3. Sao chép **chỉ file cấu hình công khai** này vào `APP_WINDOWS/` của repository đã clone.
4. Kiểm tra `GitHub Desktop → Changes`: chỉ thêm `APP_WINDOWS/cloud_public_config.json`, không thêm `credentials.json`, `faces.json`, `.env`, token, mật khẩu hay `sb_secret_`.
5. `Commit` và `Push origin`. Khi clone trên máy khác, file cấu hình sẽ có sẵn và người được cấp tài khoản có thể đăng nhập.

Ví dụ (thay bằng Publishable Key thật của dự án):

```json
{
  "url": "https://YOUR-PROJECT-REF.supabase.co",
  "publishable_key": "sb_publishable_PASTE_YOUR_PUBLIC_KEY_HERE"
}
```

**Lưu ý:** Publishable Key là khóa công khai của ứng dụng khách; bảo mật thực sự phải do Supabase Auth, RLS và Edge Function kiểm tra quyền. **Không bao giờ đưa Google Service Account JSON vào GitHub.** Kết nối Google Sheets được thực hiện trong Supabase Edge Function bằng Secrets phía máy chủ.

## Cấu hình máy phát triển

1. Cài Python 3.12 trở lên trên Windows.
2. Tại `APP_WINDOWS`, tạo bản sao `config.example.json` thành `config.json` và `cloud_public_config.example.json` thành `cloud_public_config.json`.
3. Trong `cloud_public_config.json`, điền **chỉ** Supabase Project URL và khóa `sb_publishable_...` của môi trường phát triển. Tuyệt đối không điền `sb_secret_...` hay `service_role`.
4. Trong `config.json`, thay `REPLACE_WITH_YOUR_SHEET_ID` bằng Google Sheet ID khi cần; tên tab mặc định `HKI`.
5. Chạy `1_CAI_DAT_MOT_LAN.bat`, rồi `2_MO_APP.vbs`. Mô hình AI có thể cần tải riêng qua `prepare_models.py`.
6. Giao diện React đã được build trong `APP_WINDOWS/ui/dist`. Khi sửa giao diện, cài Node.js LTS, chạy `npm ci` rồi `npm run build` trong `APP_WINDOWS/ui`.

**Không triển khai SQL trực tiếp lên dự án Supabase đang dùng thật nếu chưa kiểm tra.** Trong `supabase/migrations/003_sheet_switch_manager.sql` có placeholder `REPLACE_WITH_YOUR_SHEET_ID` cho cài đặt mới. Với dự án đã triển khai, giữ nguyên bảng cấu hình Sheet trên Supabase; không chạy lại để thay Sheet.

## Cách cùng sửa trên GitHub

- Chủ dự án tạo repo **Private** và mời cộng tác viên qua `Settings → Collaborators → Add people`.
- Cộng tác viên chấp nhận lời mời, dùng GitHub Desktop **File → Clone repository**, chọn repo riêng tư.
- Tạo nhánh riêng (ví dụ `fix/login-speed`), sửa và chạy thử; Commit + Push, rồi tạo Pull Request để chủ repo kiểm tra trước khi merge vào `main`.
- Chỉ chia sẻ mã nguồn với người được tin cậy; quyền cộng tác trên repo cá nhân Private thường cho phép cả đọc và ghi.

## Tuyệt đối không đưa lên GitHub

- `credentials.json`, khóa Google Service Account, Supabase Secret / service_role, khóa mã hóa Face ID.
- `APP_WINDOWS/data/faces.json`, `faces.json.enc`, file đồng bộ, bản sao lưu, token phiên đăng nhập.
- Model `.onnx` có thể được tải riêng, không cần đưa vào Git.
- Tài khoản thật, mật khẩu và nội dung từ Google Sheet. Không viết bí mật trong code, README, Issues hoặc PR.

`.gitignore` chỉ áp dụng cho file **chưa được Git theo dõi**. Nếu từng commit khóa bí mật, phải thu hồi/đổi khóa, không chỉ xóa file. Repo Private **không đồng nghĩa với mã nguồn không thể bị sao chép**; mọi cộng tác viên được mời đều có thể có bản clone cục bộ.

## Cấu trúc

- `APP_WINDOWS/` — ứng dụng Windows và công cụ đóng gói
- `supabase/functions/faceid-gateway/` — Edge Function
- `supabase/migrations/` — SQL triển khai
- `tests/` — kiểm thử mã nguồn

**Phiên bản nguồn:** V4.5 beta. Hãy kiểm thử đầy đủ trước khi đưa vào vận hành. Không có dữ liệu khuôn mặt hoặc khóa Google thật trong gói này.
