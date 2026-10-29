# Face ID – Taekwondo UIT V4.1: Đổi Google Sheet trong ứng dụng

**Đây là bộ cài mới đầy đủ**. Bạn không cần cài V3 hoặc V4 trước. Phiên bản này tiếp tục sử dụng Google Sheet hiện tại của CLB (`HKI`), **không chuyển Face ID cũ**. Face ID mới đăng ký được đồng bộ lên Cloud qua Supabase.

## Chức năng mới

- Nút **Đổi Google Sheet (quản lý)** trong tab **Google Sheets**. Chỉ tài khoản `manager` sử dụng được, và Edge Function cũng kiểm tra quyền phía máy chủ.
- Dán link/ID Google Sheet và tên tab mới (ví dụ `HKII`). Nút **Kiểm tra Sheet mới** kiểm tra quyền đọc Service Account, cấu trúc ngày ở hàng 5, MSSV trùng/thiếu; *không sửa Sheet*.
- Nút **Xác nhận đổi** lưu vào cơ sở dữ liệu Supabase bằng kiểm tra phiên bản, giữ lịch sử các lần chuyển trong `tk_sheet_settings_history`. Chuyển hoặc chuyển lại Sheet **không xóa và không sao chép dữ liệu điểm danh**.
- Tất cả laptop đọc địa chỉ Sheet từ Cloud khi ghi điểm danh. Bản V4.1 nhận tên tab mới qua trạng thái Cloud khoảng 15 giây/lần; nút **Mở Google Sheet** lấy địa chỉ trực tiếp từ Cloud, không còn phụ thuộc file `config.json` cũ.
- Giữ Supabase Auth, quản lý/điểm danh, Supabase Face ID auto-sync và mã hóa AES-256-GCM của V4.

## Hướng dẫn cài đặt

**Mở file [`CAI_DAT_TUNG_BUOC.txt`](CAI_DAT_TUNG_BUOC.txt) để làm theo từng bước trên Windows và Supabase.**

Nếu dự án Supabase của bạn hiện **chỉ có bản Cloud Sync V2** (bucket Storage `faceid-backups`), chạy ba file SQL trong `supabase/migrations` theo thứ tự **001 → 002 → 003**, thêm Secrets, triển khai function `faceid-gateway` mới nhất từ `supabase/functions/faceid-gateway/index.ts`, tạo tài khoản quản lý, điền hai khóa **công khai** vào `APP_WINDOWS/cloud_public_config.json`, sau đó chạy `APP_WINDOWS/1_CAI_DAT_MOT_LAN.bat` và `APP_WINDOWS/2_MO_APP.vbs` trên Windows với Python 3.12 trở lên.

Nếu **đã chạy SQL 001 và 002** rồi, chỉ cần chạy **SQL 003**, cập nhật Edge Function và app Windows. Đừng chạy lại migration khi chưa biết trạng thái dự án; nhất là khi Cloud đã có Face ID thực trong `tk_face_state`.

Sau khi tạo tài khoản `manager`, có thể xác minh SQL 003 đã điền đúng Sheet cũ bằng truy vấn chỉ đọc:

```sql
select spreadsheet_id, tab_name, version, updated_at
from public.tk_sheet_settings;
```

Giá trị mặc định là ID cũ `REPLACE_WITH_YOUR_SHEET_ID`, tab `HKI`. Sau này Sheet mới được thay **trong app**. Các Secrets `SHEET_ID` và `SHEET_TAB` của V4 cũ không còn quyết định Sheet đích; không cần sửa chúng mỗi lần chuyển nữa.

## Giới hạn và an toàn

- **Phải tạm dừng điểm danh trước khi đổi Sheet trên toàn bộ laptop.** Những lượt ghi bắt đầu *sau* khi chuyển sẽ dùng Sheet mới; một lượt đã ghi trước đó vẫn nằm ở Sheet cũ. Khóa máy chủ bảo vệ thao tác cấu hình và ghi trong cùng phiên xử lý, nhưng không đóng băng mọi camera laptop từ xa.
- Tab mới phải tồn tại, Service Account phải có quyền **Editor**; người tập phải có đúng MSSV trong Sheet mới. Dữ liệu Face ID được giữ trên Supabase, *không tự chuyển danh sách/tất cả ô điểm danh* sang bảng mới.
- Để tự tạo ngày, cần ít nhất một ô tiêu đề ngày đúng dạng ngày ở hàng 5, từ cột C (ví dụ `27/10/2026`).
- Nếu chưa cài V3/V4, **không cần sao lưu Face ID cũ vào bản mới**. Không xóa bất kỳ bản Cloud/storage cũ nào bằng SQL nếu bạn chưa xác nhận không còn dữ liệu quan trọng.
- Mã nguồn đã qua kiểm tra cú pháp Python/TypeScript, 13 bài kiểm thử offline và mở thử Tkinter. **Chưa triển khai hoặc thử với Supabase, Google Sheets thật của bạn hay đóng gói EXE trên Windows.** Đây là bản beta.
- Không chia sẻ `credentials.json`, `GOOGLE_SERVICE_ACCOUNT_JSON_B64`, `FACEID_DATA_KEY_B64`, service role key hay mật khẩu. Chỉ Project URL và Publishable Key được đặt trong ứng dụng.
