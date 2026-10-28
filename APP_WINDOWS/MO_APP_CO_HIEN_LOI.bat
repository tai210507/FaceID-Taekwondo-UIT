@echo off
chcp 65001 >nul
cd /d "%~dp0"
py -3.12 gui_app.py
if errorlevel 1 (
    echo Chuong trinh gap loi khi khoi dong. Chup anh loi nay de kiem tra.
)
pause
