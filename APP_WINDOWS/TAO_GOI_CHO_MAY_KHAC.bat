@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo DONG GOI FACE ID TAEKWONDO UIT V4.5 CHO THANH VIEN
echo Khong can mat khau Supabase o buoc dong goi.
py -3.12 TAO_BAN_CHI_DANG_NHAP.py
if errorlevel 1 (
  echo.
  echo DONG GOI THAT BAI - HAY XEM LOI O TREN.
) else (
  echo.
  echo THANH CONG. XEM THU MUC APP_WINDOWS\PHAT_HANH.
)
pause
