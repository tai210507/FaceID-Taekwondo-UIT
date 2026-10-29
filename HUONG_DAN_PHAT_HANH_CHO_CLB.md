# Face ID Taekwondo UIT V4.4 — Bộ tạo bản cho laptop khác

**Đã sửa lỗi đóng gói:** `WindowsPath object has no attribute strip` (trong `load_existing_public`).

**Mục tiêu:** Người quản lý tạo **một file ZIP chứa EXE Windows** từ mã nguồn đầy đủ V4.4. Các laptop nhận ZIP chỉ cần giải nén, mở app và đăng nhập bằng tài khoản được cấp. Máy thành viên không phải cài Python, không phải nhập URL/khóa Supabase và không cần `credentials.json`.

## Cách thực hiện trên laptop quản lý (Windows)

1. Giải nén toàn bộ ZIP này ra `C:\FaceID_UIT_PhatHanh` hoặc một thư mục khác có quyền ghi, **không chép đè** lên bản Face ID V4.4 đang sử dụng.
2. Mở `APP_WINDOWS`, nhấp đúp **`TAO_GOI_CHO_MAY_KHAC.bat`**. Cần Python 3.12 trở lên, Node.js/npm và Internet trên laptop quản lý.
3. Nếu chương trình yêu cầu cấu hình Supabase, dán **đường dẫn thư mục `APP_WINDOWS` đang chạy tốt trên laptop chính** (nơi có `cloud_public_config.json` đã điền). Công cụ chỉ đọc hai thông tin công khai: Project URL và Publishable Key. Hoặc nhấn Enter và nhập trực tiếp hai giá trị công khai đó.
4. Kiểm tra Project URL rồi nhập `Y` hoặc Enter để xác nhận. Công cụ cài PyInstaller/dependencies, build giao diện React + Tailwind, tải 2 model ONNX nếu thiếu, tạo EXE Windows và nén ZIP.
5. Lấy file sau khi chạy xong:
   `APP_WINDOWS\PHAT_HANH\FaceID_Taekwondo_UIT_V44_CHI_DANG_NHAP.zip`
6. Gửi **duy nhất file ZIP đó** cho những người có tài khoản CLB; không gửi cả thư mục `APP_WINDOWS` trên máy quản lý.

## Cách dùng trên laptop thành viên

1. Tải ZIP do quản lý tạo, nhấn **Extract All** vào một thư mục bình thường như `D:\Apps\FaceID_Taekwondo_UIT` hoặc Documents (**không đặt trong `C:\Program Files`** vì ứng dụng cần ghi dữ liệu cục bộ).
2. Mở `FaceID_Taekwondo_UIT.exe` hoặc `MO_FACE_ID.bat`. Nếu muốn có biểu tượng trên Desktop, chạy `TAO_LOI_TAT_DESKTOP.vbs` một lần.
3. Nhập email và mật khẩu do quản lý cấp. Máy cần kết nối Internet ở lần đăng nhập.
4. Chờ tải dữ liệu Face ID mã hóa từ Supabase, cho phép Windows sử dụng webcam, và sử dụng. Không cần cài Python hay model AI ở laptop này: **hai model được gói sẵn trong bản phát hành**.

## Quan trọng

- Đây là **công cụ tạo EXE**, chưa phải EXE Windows được biên dịch sẵn: chỉ có thể hoàn tất bước tạo EXE **trên máy Windows**. Mình chưa có môi trường Windows để chạy/kiểm chứng file EXE thực tế.
- Cả mã nguồn và tài liệu trong bộ này đều không chứa `credentials.json`, Face ID thật, mật khẩu hoặc khóa mã hóa riêng.
- Builder chỉ đưa vào ZIP khách: **EXE + thư viện chạy, assets, models, `config.json`, `cloud_public_config.json` (chứa thông tin công khai), hướng dẫn** và thư mục data trống. Không sao chép dữ liệu từ `APP_WINDOWS` mà bạn chỉ định.
- **Mỗi người phải có tài khoản Supabase Auth và được cấp `manager` hoặc `attendance` trong `tk_app_users`**. Tài khoản không được cấp quyền không được dùng app.
- Khi cấp quyền `attendance`, thành viên không có quyền đăng ký/xóa Face ID hoặc đổi Google Sheet.
- Dữ liệu Face ID local mới được mã hóa; dữ liệu điểm danh ghi lên Sheet qua Supabase; máy phải có Internet. Dữ liệu đã tải xuống vẫn còn trên ổ đĩa của máy sau khi đăng xuất, ở dạng mã hóa; thu hồi quyền không xóa được bản cache đã có.
- Không gửi file ZIP chứa EXE qua nguồn không đáng tin cậy. Ứng dụng chưa ký số; một số Windows có thể cảnh báo phần mềm không xác định. Không tắt Windows Defender.
- Nếu bạn sửa source trên máy quản lý và cần cập nhật cho các laptop khác, **chạy lại `TAO_GOI_CHO_MAY_KHAC.bat`** rồi gửi ZIP mới. Việc đó không tự xóa Face ID local trên các laptop đã dùng.
- Trước khi phát cho nhiều người, hãy thử một laptop dự phòng và xác minh tên/MSSV, quyền, Face ID, Google Sheet `HKI`, và `Edge Function faceid-gateway` đúng bản V4.4.

## Không cần thực hiện lại trên Supabase

Nếu laptop chính của bạn đã đăng nhập, nhận diện và ghi Sheets bình thường ở V4.4 thì không chạy lại SQL, không nhập lại 7 Secrets, và không tạo lại bảng. Người dùng mới **chỉ cần cấp tài khoản và quyền**.

## Sau khi tạo xong ZIP: đưa lên Google Drive

1. Mở [drive.google.com](https://drive.google.com), tải lên **file ZIP trong thư mục `PHAT_HANH`** (không tải lên toàn bộ folder mã nguồn).
2. Để quyền liên kết ở chế độ **Restricted** hoặc chỉ chia sẻ với email của người phụ trách CLB. Tài khoản Supabase vẫn được yêu cầu khi mở app.
3. Trên laptop thứ hai, tải ZIP, nhấn **Extract All**, chạy `FaceID_Taekwondo_UIT.exe`, đăng nhập, kiểm tra camera và điểm danh.
4. Thử trước trên **một laptop dự phòng**. Bản EXE không thể được biên dịch/kiểm thử trong môi trường Linux này.
