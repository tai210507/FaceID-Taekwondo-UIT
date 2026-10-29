@echo off
chcp 65001 >nul
cd /d "%~dp0"
py -3 -c "import sys; raise SystemExit(sys.version_info < (3, 12))"
if errorlevel 1 (
    echo LOI: Can Python 3.12 tro len. Hay cai Python moi hon va thu lai.
    pause
    exit /b 1
)
py -3 gui_app.py
if errorlevel 1 (
    echo Chuong trinh gap loi khi khoi dong. Chup anh loi nay de kiem tra.
)
pause
