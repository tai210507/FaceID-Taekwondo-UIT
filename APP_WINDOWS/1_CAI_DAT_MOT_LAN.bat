@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang cai thu vien cho ung dung Face ID...
py -3.12 -m pip install -r requirements.txt
if errorlevel 1 (
    echo LOI: Khong cai duoc thu vien. Vui long kiem tra Python 3.12 va Internet.
    pause
    exit /b 1
)
echo THANH CONG! Bay gio nhap dup 2_MO_APP.vbs.
pause
