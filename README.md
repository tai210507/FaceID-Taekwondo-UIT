# Face ID Taekwondo UIT — V4.5

Mã nguồn ứng dụng điểm danh nội bộ Windows: giao diện React + Tailwind CSS chạy trong pywebview, với Python/OpenCV cho xử lý camera, Supabase Auth + Edge Function và Google Sheets.

> **Lưu ý:** Repository này là **mã nguồn để phát triển**, không phải bộ EXE đã đóng gói. Người tải source cần cài Python và thư viện. Người chỉ muốn mở EXE và đăng nhập cần tải **ZIP phát hành Windows** do quản lý tạo riêng.

## Mục lục

1. [Trước khi cài](#1-trước-khi-cài)
2. [Tải mã nguồn từ GitHub Private](#2-tải-mã-nguồn-từ-github-private)
3. [Cấu hình Supabase và ứng dụng](#3-cấu-hình-supabase-và-ứng-dụng)
4. [Cài thư viện và mô hình AI](#4-cài-thư-viện-và-mô-hình-ai)
5. [Mở ứng dụng và đăng nhập](#5-mở-ứng-dụng-và-đăng-nhập)
6. [Kiểm tra Face ID và Google Sheets](#6-kiểm-tra-face-id-và-google-sheets)
7. [Tạo EXE cho người chỉ sử dụng](#7-tạo-exe-cho-người-chỉ-sử-dụng)
8. [Sửa lỗi thường gặp](#8-sửa-lỗi-thường-gặp)
9. [Cộng tác phát triển và bảo mật](#9-cộng-tác-phát-triển-và-bảo-mật)

## 1. Trước khi cài

**Yêu cầu trên máy phát triển:**

- Windows 10/11, laptop có webcam, kết nối Internet.
- **Python 3.12 (64-bit) được khuyến nghị**. Các file khởi chạy hiện chấp nhận Python 3.12 trở lên, nhưng chưa phải mọi phiên bản Python mới hơn đều đã được kiểm thử đầy đủ. Khi cài Python trên Windows, hãy cài Python Launcher (`py`).
- Tài khoản Supabase Auth do quản lý CLB cấp **và** đã được kích hoạt quyền `manager` hoặc `attendance` trong bảng `public.tk_app_users`.
- Quyền truy cập repository **Private** (được chủ repository mời).
- Dự án Supabase của CLB đã triển khai `faceid-gateway`, SQL và Secrets. **Người cài trên laptop mới không cần chạy lại SQL, tạo Secrets hay triển khai lại Edge Function.**

**Kiểm tra Python:** mở Command Prompt hoặc PowerShell:

```powershell
py -3 --version
```

Nếu chưa có Python, cài từ [python.org](https://www.python.org/downloads/). Nên dùng Python 3.12 đã kiểm thử trong CLB. Nếu có nhiều Python 3.x, lưu ý các file `.bat` của repo dùng `py -3` (thường chọn bản 3.x mặc định), nên kiểm tra đúng phiên bản trước khi chạy.

## 2. Tải mã nguồn từ GitHub Private

### Cách A — GitHub Desktop (khuyên dùng để cùng chỉnh sửa)

1. Cài [GitHub Desktop](https://desktop.github.com/) và đăng nhập tài khoản GitHub đã được chủ repo mời.
2. Trong GitHub Desktop chọn **File → Clone repository**.
3. Chọn `tai210507/FaceID-Taekwondo-UIT` và chọn thư mục lưu, ví dụ `D:\TKU\FaceID-Taekwondo-UIT`.
4. Nhấn **Clone**. Sau khi tải xong, chọn **Repository → Show in Explorer**.
5. Mở thư mục **APP_WINDOWS**.

### Cách B — Tải ZIP trên web

1. Mở [repository](https://github.com/tai210507/FaceID-Taekwondo-UIT) khi đã đăng nhập và được cấp quyền.
2. Nhấn **Code → Download ZIP**.
3. Nhấp chuột phải vào ZIP → **Extract All** → mở thư mục `APP_WINDOWS`.

**Không chạy trực tiếp ứng dụng bên trong ZIP khi chưa giải nén.**

## 3. Cấu hình Supabase và ứng dụng

Trong `APP_WINDOWS`, chương trình sử dụng **hai file JSON khác nhau**:

| File | Mục đích | Trạng thái |
| --- | --- | --- |
| `cloud_public_config.json` | Kết nối ứng dụng với Supabase bằng URL và Publishable Key | **Bắt buộc khi đăng nhập** |
| `config.json` | Cấu hình local: camera, tốc độ AI, giao diện, múi giờ… | Tạo từ file mẫu trên từng máy |
| `credentials.json` | Khóa Google Service Account | **Không cần và không được đưa vào laptop thành viên** |

### 3.1. Chuẩn bị `cloud_public_config.json`

- Nếu `APP_WINDOWS/cloud_public_config.json` **đã có sẵn và chứa đúng dự án của CLB**, hãy giữ nguyên.
- Nếu **chưa có**, sao chép `cloud_public_config.example.json` thành **`cloud_public_config.json`** (Windows phải hiển thị đúng phần mở rộng `.json`).
- Mở file bằng Notepad/VS Code và nhập **Project URL** cùng **Publishable Key** do quản lý CLB cung cấp:

```json
{
  "url": "https://YOUR-PROJECT-REF.supabase.co",
  "publishable_key": "sb_publishable_PASTE_YOUR_PUBLIC_KEY_HERE"
}
```

Thay **hai giá trị mẫu** bằng giá trị thật. URL chỉ được có dạng `https://<project-ref>.supabase.co`, **không** thêm `/functions/v1/faceid-gateway`. Giữ nguyên dấu ngoặc kép/dấu phẩy rồi lưu bằng **Ctrl + S**.

Có thể tìm URL và Publishable Key ở **Supabase Dashboard → Connect / Project Settings → API Keys**. Chỉ sử dụng khóa bắt đầu bằng `sb_publishable_`; **tuyệt đối không dùng `sb_secret_` hoặc `service_role`**.

> **Quan trọng:** Vào thời điểm cập nhật README này, repository có file `cloud_public_config.example.json` nhưng **chưa có `cloud_public_config.json`**. Vì thế người tải mã nguồn mới **phải làm bước 3.1** cho đến khi chủ repo bổ sung file cấu hình công khai. Không cần chia sẻ `credentials.json` để sửa lỗi đăng nhập.

### 3.2. Chuẩn bị `config.json`

1. Trong `APP_WINDOWS`, **Copy** file `config.example.json`.
2. Đổi tên bản sao thành **`config.json`**.
3. Giữ các giá trị mặc định, hoặc điều chỉnh camera và hiệu năng theo laptop. Thí dụ:

```json
"camera_index": 0,
"recognition_threshold": 0.5,
"frames_required": 4,
"ai_fps": 8,
"preview_fps": 10,
"preview_width": 560
```

Đoạn trên là **các thuộc tính trong file JSON**, không phải file JSON hoàn chỉnh. Nếu sửa tay, giữ đúng dấu phẩy và ngoặc nhọn; có thể kiểm tra bằng:

```powershell
py -3 -m json.tool config.json
```

Trường `spreadsheet_id` trong file mẫu có thể là `REPLACE_WITH_YOUR_SHEET_ID`. **Điểm danh V4.5 lấy Google Sheet đang hoạt động từ `public.tk_sheet_settings` trên Supabase**, không lấy cấu hình này làm đích ghi chính. Quản lý có thể đổi Sheet trong app; không cần yêu cầu từng thành viên sửa `config.json` khi đổi Sheet.

## 4. Cài thư viện và mô hình AI

Mở thư mục `APP_WINDOWS` bằng File Explorer và thực hiện:

**Bước 4.1 — Cài thư viện:** nhấp đúp file **`1_CAI_DAT_MOT_LAN.bat`**. Cửa sổ terminal sẽ cài các gói từ `requirements.txt`, gồm OpenCV, NumPy, Pillow, Requests, Cryptography và tzdata. Cần Internet để tải thư viện.

Khi hiện thông báo thành công, nhấn phím bất kỳ để đóng terminal. Nếu có lỗi, chụp màn hình thông báo.

**Bước 4.2 — Tải hai model AI:** mã nguồn GitHub không kèm file `.onnx`. Mở thư mục `APP_WINDOWS`, gõ `powershell` vào thanh địa chỉ File Explorer, Enter, rồi chạy:

```powershell
py -3 prepare_models.py
```

Kết quả mong đợi là `AI MODELS READY`. Sau bước này, thư mục `models` cần có:

- `face_detection_yunet_2023mar.onnx`
- `face_recognition_sface_2021dec.onnx`

**Bước 4.3 — Kiểm tra file cấu hình và model:** đảm bảo cả `cloud_public_config.json`, `config.json` và hai file model đều có trước khi sử dụng camera.

## 5. Mở ứng dụng và đăng nhập

1. Trong `APP_WINDOWS`, nhấp đúp **`2_MO_APP.vbs`** để mở ứng dụng không hiện cửa sổ terminal.
2. Nhập **email và mật khẩu Supabase Auth** được quản lý CLB cấp.
3. Nhấn **ĐĂNG NHẬP VÀ ĐỒNG BỘ**.
4. Khi thành công, app mở giao diện điểm danh và đồng bộ Face ID từ Cloud.

1. Cài Python 3.12 trở lên trên Windows.
2. Tại `APP_WINDOWS`, tạo bản sao `config.example.json` thành `config.json` và `cloud_public_config.example.json` thành `cloud_public_config.json`.
3. Trong `cloud_public_config.json`, điền **chỉ** Supabase Project URL và khóa `sb_publishable_...` của môi trường phát triển. Tuyệt đối không điền `sb_secret_...` hay `service_role`.
4. Trong `config.json`, thay `REPLACE_WITH_YOUR_SHEET_ID` bằng Google Sheet ID khi cần; tên tab mặc định `HKI`.
5. Chạy `1_CAI_DAT_MOT_LAN.bat`, rồi `2_MO_APP.vbs`. Mô hình AI có thể cần tải riêng qua `prepare_models.py`.
6. Giao diện React đã được build trong `APP_WINDOWS/ui/dist`. Khi sửa giao diện, cài Node.js LTS, chạy `npm ci` rồi `npm run build` trong `APP_WINDOWS/ui`.

## 6. Kiểm tra Face ID và Google Sheets

1. Đăng nhập thành công, mở tab **Google Sheets** → **Kiểm tra kết nối Cloud & Sheet**.
2. Kiểm tra tab đang sử dụng (ví dụ `HKI`); lựa chọn Sheet được lưu **trên Supabase**.
3. Bật camera và kiểm tra hình ảnh; nếu không mở được, kiểm tra quyền camera của Windows hoặc `camera_index`.
4. Chỉ khi được người tập đồng ý, tài khoản `manager` mới đăng ký Face ID mới. Dùng đúng MSSV tương ứng dòng trên Sheet.
5. Thử một lượt điểm danh có giám sát và xác nhận số `1` được ghi **đúng MSSV, đúng cột ngày**. Đây là thao tác ghi thật vào Sheet.
6. Trên laptop thứ hai, đăng nhập tài khoản được cấp và xác nhận Face ID được đồng bộ từ Cloud.

**Không khôi phục hoặc sao chép dữ liệu Face ID từ laptop chính vào GitHub**. Dữ liệu sinh trắc học được quản lý qua ứng dụng và Supabase. Nếu phát sinh lỗi mạng hoặc chưa thấy ô `1`, hãy kiểm tra trạng thái ghi thực tế trước khi thử lại.

## 7. Tạo EXE cho người chỉ sử dụng

Đây là phần **dành cho người quản lý / phát hành**, không phải bước bắt buộc khi chỉnh sửa mã nguồn.

1. Trên laptop Windows có Python và môi trường phát triển, mở `APP_WINDOWS`.
2. Đảm bảo `cloud_public_config.json` chứa **đúng hai thông tin công khai** của dự án, `config.json` hợp lệ và Internet hoạt động.
3. Nhấp đúp **`TAO_GOI_CHO_MAY_KHAC.bat`**. Công cụ tạo EXE bằng PyInstaller, chuẩn bị hai model AI và kiểm tra gói không chứa các file dữ liệu/khóa cấm.
4. Theo dõi cửa sổ CMD tới khi báo hoàn thành; nếu có lỗi, xử lý lỗi trước khi phát hành.
5. Lấy file kết quả trong `APP_WINDOWS/PHAT_HANH/FaceID_Taekwondo_UIT_V45_CHI_DANG_NHAP.zip`.
6. **Kiểm thử ZIP trên laptop Windows khác** trước khi chia sẻ qua GitHub Releases/Google Drive.

**Người sử dụng bản EXE:** tải ZIP phát hành → giải nén **toàn bộ** → mở `FaceID_Taekwondo_UIT.exe` → đăng nhập. Không cần cài Python, không cần `credentials.json`. Không lấy riêng EXE ra khỏi thư mục vì PyInstaller dạng onedir có các thư viện đi kèm.

> Không tải ZIP chứa EXE lên nhánh mã nguồn `main` nếu mục tiêu là quản lý code. Dùng **GitHub Releases** (người xem phải được cấp quyền repo Private) hoặc Drive nội bộ để phát hành.

## 8. Sửa lỗi thường gặp

| Triệu chứng | Nguyên nhân thường gặp / cách xử lý |
| --- | --- |
| **“Cần cấu hình URL Supabase công khai…”** | Thiếu `APP_WINDOWS/cloud_public_config.json`, URL còn placeholder hoặc sai định dạng. Tạo từ file mẫu, nhập Project URL thật, lưu và mở lại. |
| **“Chưa có Publishable Key…”** | Thiếu `publishable_key` hoặc chưa điền khóa `sb_publishable_...` thật; không dùng `sb_secret_...`. |
| **Không tìm thấy `py` / Python** | Cài Python 3.12 (64-bit) kèm Python Launcher, mở lại terminal và chạy `py -3 --version`. |
| **No module named…** | Chạy lại `1_CAI_DAT_MOT_LAN.bat` hoặc trong `APP_WINDOWS` chạy `py -3 -m pip install -r requirements.txt`. |
| **Không tìm thấy model ONNX / camera không nhận diện** | Chạy `py -3 prepare_models.py`, kiểm tra `models` và quyền truy cập webcam trên Windows. |
| **Đăng nhập sai / không có quyền** | Kiểm tra email/mật khẩu Auth và nhờ quản lý kiểm tra quyền `manager`/`attendance` trong `tk_app_users`. Không gửi mật khẩu qua GitHub Issues. |
| **Lỗi kết nối / chờ lâu** | Kiểm tra Internet, Project URL, trạng thái Edge Function `faceid-gateway`; xem Logs trên Supabase nếu là quản lý. |
| **Không thể mở ứng dụng** | Chạy `MO_APP_CO_HIEN_LOI.bat` và đọc lỗi ở terminal; chụp **thông báo lỗi**, không chụp mật khẩu. |
| **Màn hình nhỏ bị cắt nút** | V4.5 hỗ trợ cuộn/co giãn. Thử tối đa hóa cửa sổ hoặc giảm Windows Display scaling tạm thời để xác định vấn đề. |
| **Đổi Google Sheet nhưng máy khác vẫn thấy Sheet cũ** | Kiểm tra `public.tk_sheet_settings` trên Supabase và đồng bộ lại sau khi đăng nhập; không thay `SHEET_ID` bằng cách đăng mã bí mật lên GitHub. |

## 9. Cộng tác phát triển và bảo mật

### Quy trình cùng sửa mã nguồn

1. Chủ dự án mời người khác qua **Settings → Collaborators → Add people**.
2. Cộng tác viên dùng GitHub Desktop để **Clone** repo Private.
3. Tạo nhánh riêng (ví dụ `fix/login-speed`, `fix/responsive-ui`), thay đổi code và chạy thử.
4. **Commit → Push origin → Pull Request**; chủ dự án kiểm tra trước khi merge vào `main`.
5. Khi có thay đổi mới từ GitHub, nhấn **Fetch origin → Pull origin** trên máy đang phát triển.

### Tuyệt đối không commit

- `credentials.json`, Google Service Account JSON, `sb_secret_`, `service_role`, khóa mã hóa và mật khẩu.
- `APP_WINDOWS/data/` (Face ID, token/phiên đăng nhập, sao lưu), `faces.json`, `faces.json.enc`.
- File `.env` có bí mật, bản phát hành từ máy quản lý chứa dữ liệu cá nhân, hoặc dữ liệu điểm danh thực của người tập.

`cloud_public_config.json` chỉ được đưa lên repository khi **đúng hai trường công khai** `url` và `publishable_key`. Mã nguồn được xem bởi cộng tác viên Private nhưng vẫn có thể bị sao chép; bảo mật thực sự phải do Supabase Auth, RLS và Edge Function kiểm tra quyền.

**Chú ý:** `.gitignore` không xóa lịch sử commit cũ. Nếu từng đưa bí mật lên Git, phải thu hồi/đổi khóa bị lộ.

### Cấu trúc dự án

```text
FaceID-Taekwondo-UIT/
├── APP_WINDOWS/           # Ứng dụng Python/Tkinter, file .bat/.vbs, mẫu cấu hình
├── supabase/
│   ├── functions/faceid-gateway/
│   └── migrations/
├── tests/                 # Bộ kiểm thử
├── .gitignore
└── README.md
```

**Trạng thái:** V4.5 beta dành cho thử nghiệm nội bộ có giám sát. Cần kiểm thử camera, Supabase, Google Sheets và đóng gói EXE trên Windows thật trước khi phát hành cho nhiều người.
