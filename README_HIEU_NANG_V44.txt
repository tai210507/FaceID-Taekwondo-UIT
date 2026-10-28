FACE ID TAEKWONDO UIT V4.4 - KIEM TRA VA TOI UU HIEU NANG
Ngay: 27/10/2026

GOI NAY DANH CHO MAY DANG CHAY FACE ID V4.1 / V4.2 / V4.3.
Day la ban CAP NHAT, KHONG PHAI file cai EXE va khong chua du lieu Face ID.

1) CAC CAI TIEN
- MO CAMERA LAN THU HAI: giu model YuNet/SFace trong RAM thay vi nap ONNX lai.
- DIEM DANH: Edge Function chi doc cot MSSV va hang ngay (batchGet),
  khong doc toan bo A1:ZZZ cho tung lan quet.
- TOKEN GOOGLE: tai su dung OAuth token khi Edge isolate van hoat dong,
  khong xin lai token Google cho tung nguoi.
- METADATA SHEET: cache 20 giay trong Edge isolate, tu huy khi them cot ngay
  hay doi Google Sheet (khong cache spreadsheet_id tu CSDL, nham dam bao doi Sheet).
- XAC THUC: moi API van kiem tra tai khoan Supabase va quyen trong tk_app_users.
- HAI LAPTOP: neu ben kia dang giu khoa Sheet (HTTP 423), app thu lai co gioi han.
  Tuyet doi khong tu retry timeout cua yeu cau ghi vi co the server da ghi thanh cong.
- DANG NHAP: giu cai tien V4.3 (khong tai snapshot Face ID neu phien ban chua doi).
- CAMERA: giu dieu chinh ai_fps, preview_fps, preview_width trong config.json.

2) CAP NHAT MAY WINDOWS (KHONG XOA FACE ID)
- Dong hoan toan app Face ID Taekwondo UIT, dung camera.
- Giai nen ZIP cap nhat vao mot thu muc rieng.
- Trong File Explorer mo thu muc APP_WINDOWS dang SU DUNG (noi co gui_app.py,
  2_MO_APP.vbs va config.json), bam dia chi -> Ctrl+C.
- Chay CAP_NHAT_TU_DONG.bat trong goi moi, dan duong dan vua sao chep, Enter.
- Cong cu backup 5 file .py truoc khi thay. KHONG cham vao data, models, assets,
  config.json, cloud_public_config.json, khoa Google hay faceid.json.enc.
- Neu ban dang chay ban EXE dong goi bang PyInstaller, phai tao lai EXE sau khi
  cap nhat MA NGUON: chay TAO_EXE_CLOUD.bat. EXE cu khong tu thay doi.

3) CAP NHAT EDGE FUNCTION (BAT BUOC NEU MUON TANG TOC GHI SHEET)
- Supabase -> du an FaceID -> Edge Functions -> faceid-gateway -> Code.
- MO FILE: supabase/functions/faceid-gateway/index.ts TRONG GOI V4.4.
- Ctrl+A, Ctrl+C -> dan de toan bo index.ts tren Supabase -> Deploy.
- Giu Verify JWT OFF NEU code hien hanh tu xac thuc bang auth.getUser.
- Khong can chay lai SQL 001/002/003; KHONG sua 7 Secrets da luu.
- Khong xoa bang tk_face_state, tk_face_history, tk_sheet_settings.

4) THU SAU CAP NHAT
- Mo app -> dang nhap tai khoan manager nhu cu.
- Thu dong/mo camera 2 lan, kiem tra lan thu 2 bat dau nhanh hon.
- Thu quet 1 nguoi da co Face ID; doi khi 4 khung hinh xac nhan.
- Google Sheet HKI: kiem tra dung MSSV, ngay, o 1. Quet lai: bao da diem danh.
- Kiem tra nut doi Sheet chi hien cho manager, khong can su dung nut do khi test.
- Supabase -> Edge Functions -> faceid-gateway -> Logs, xem loi neu co.

5) QUAY LAI PHIEN BAN CU (ROLLBACK)
- Neu app moi bi loi, dong app.
- Trong APP_WINDOWS tim _backup_truoc_V44_YYYYMMDD_HHMMSS.
- Chep 5 file .py tu thu muc backup ve APP_WINDOWS, chon Replace.
- Trong Supabase, vao Edge Functions -> faceid-gateway -> Deployments,
  su dung chuc nang rollback/restore neu Dashboard ho tro; hoac dan lai index.ts
  cua goi V4.3 da luu truoc do va Deploy lai.
- KHONG phai xoa hay sao luu lai du lieu khuon mat.

6) GIOI HAN
- Chua test truc tiep du an Supabase, API Google Sheets, webcam hay EXE Windows
  tren laptop cua ban. Token cache va metadata cache chi ton tai khi Edge isolate
  con hoat dong; cold start se xin lai token 1 lan.
- Mang cham, OAuth Supabase Auth, cold start, Google Sheets quota van co the gay tre.
- Chi su dung noi bo co nguoi giam sat; Edge chua xac minh khuon mat phia server.
- Diem danh ngoai tuyen va hang doi ghi ben vung chua duoc thuc hien.
- Gia tri config.json da toi uu V4.2 nen giu: ai_fps=8, preview_fps=10,
  preview_width=560, frames_required=4 (chi dieu chinh neu may CPU qua yeu).

KIEM THU OFFLINE: 24 Python unit tests, TypeScript transpilation, Edge API mock
(token, doc metadata, narrow range, row matching, lock contention, duplicate
MSSV, repeated attendance, auth rejection and date column insertion), GUI smoke
run. KHONG co so lieu latency that tren may nguoi dung.
