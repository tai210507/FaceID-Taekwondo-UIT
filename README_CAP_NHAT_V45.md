# Face ID Taekwondo UIT V4.5 – Giao diện tự co giãn

## Thay đổi

- Khắc phục cửa sổ chính cứng 1550×910 và không thể thu nhỏ dưới 1120×745.
- Khi cửa sổ rộng từ khoảng 1180 px (theo DPI của Tk), dùng bố cục hai cột.
- Khi cửa sổ hẹp, chuyển một cột và có thanh cuộn dọc; các nút camera luôn truy cập được.
- Nút đăng ký, tìm Face ID và tác vụ Cloud tự xuống hàng ở màn hình nhỏ.
- Tiêu đề/logo/đồng hồ của banner tự điều chỉnh, không đè chữ.
- Ảnh xem trước camera co theo cả chiều rộng **và chiều cao**, giữ tỉ lệ ảnh.
- Cửa sổ đăng nhập, đồng bộ và đổi Google Sheet tự khớp màn hình, có thể cuộn.
- Cân nhắc tỉ lệ Windows DPI 125%/150%.

Không thay đổi nhận diện, ngưỡng Face ID, dữ liệu, tài khoản, SQL, Edge Function, hoặc cấu hình Sheet.

## Cách 1 – Máy quản lý đã có thư mục APP_WINDOWS mã nguồn V4.4

1. Đóng ứng dụng hoàn toàn, nếu đang dùng camera thì dừng trước.
2. Tải **FaceID_UIT_V45_CapNhat_GiaoDien.zip** và giải nén.
3. Nhấp đúp `CAP_NHAT_GIAO_DIEN.bat`, dán **đường dẫn thật** tới thư mục `APP_WINDOWS` của V4.4 đang chạy.
4. Công cụ tự sao lưu 6 file Python cũ vào thư mục `SAO_LUU_UI_V44_*` ngay cạnh `APP_WINDOWS`.
5. Mở lại qua `2_MO_APP.vbs`. Thu nhỏ cửa sổ và thử cuộn, chuyển tab Google Sheets.
6. Nếu bản thành viên là EXE, cần **đóng gói lại EXE** bằng gói V4.5 đầy đủ: sửa file .py không thay đổi EXE đã biên dịch.

Không chép file `data/faces.json`, không đụng `credentials.json` hay `cloud_public_config.json`.

## Cách 2 – Tạo EXE mới cho Google Drive

1. Tải **FaceID_UIT_V45_Full_TaoEXE.zip** và giải nén trên laptop quản lý Windows.
2. Vào `FaceID_UIT_V45_GiaoDien_TuCoGian/APP_WINDOWS` và chạy `TAO_GOI_CHO_MAY_KHAC.bat`.
3. Nếu công cụ hỏi, nhập đường dẫn thư mục `APP_WINDOWS` cũ đang chạy tốt để lấy **URL + Publishable Key công khai** và model AI.
4. Công cụ cài thư viện, tải model (nếu cần), dùng PyInstaller tạo EXE, kiểm tra tệp nhạy cảm, nén ZIP cuối cùng.
5. Tìm `APP_WINDOWS/PHAT_HANH/FaceID_Taekwondo_UIT_V45_CHI_DANG_NHAP.zip`.
6. **Thử ZIP trên một laptop Windows khác**: giải nén toàn bộ, mở `FaceID_Taekwondo_UIT.exe`, đăng nhập, mở camera, chuyển tab và thử một lượt điểm danh.
7. Nếu thử nghiệm ổn, mới tải ZIP cuối cùng lên Google Drive cho người dùng.

Trên laptop thành viên không cần Python, khóa Google hay cấu hình Supabase. Cần Windows, webcam, Internet và tài khoản được cấp.

### Chưa xác minh
Chưa biên dịch EXE thật trên Windows của bạn hoặc đo trên từng cấu hình màn hình. Các bài kiểm thử UI đã chạy với màn hình mô phỏng 640×480, 800×600, 1024×768, 1366×768, 1920×1080 và DPI cao. Các kích thước cực nhỏ có thanh cuộn, không cam kết luôn hiển thị toàn bộ cùng lúc.
