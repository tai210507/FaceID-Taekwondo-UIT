@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang cai thu vien cho ung dung Face ID...
py -3 -c "import sys; raise SystemExit(sys.version_info < (3, 12))"
if errorlevel 1 (
    echo LOI: Can Python 3.12 tro len. Hay cai Python moi hon va thu lai.
    pause
    exit /b 1
)
py -3 -m pip install -r requirements.txt
if errorlevel 1 (
    echo LOI: Khong cai duoc thu vien. Vui long kiem tra Python 3.12 tro len va Internet.
    pause
    exit /b 1
)
echo THANH CONG! Bay gio nhap dup 2_MO_APP.vbs.
pause
