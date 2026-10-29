@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Tao file EXE khong kem du lieu Face ID hay credentials.json...
py -3 -c "import sys; raise SystemExit(sys.version_info < (3, 12))"
if errorlevel 1 goto FAIL
py -3 -m pip install pyinstaller
if errorlevel 1 goto FAIL
py -3 -m pip install -r requirements.txt
if errorlevel 1 goto FAIL
echo Dang chuan bi 2 AI model de nguoi dung chi can dang nhap...
py -3 prepare_models.py
if errorlevel 1 goto FAIL
where npm >nul 2>nul
if errorlevel 1 (
    echo LOI: Can cai Node.js va npm de tao giao dien React.
    goto FAIL
)
echo Dang tao giao dien React va Tailwind...
pushd ui
call npm ci
if errorlevel 1 (
    popd
    goto FAIL
)
call npm run build
if errorlevel 1 (
    popd
    goto FAIL
)
popd
py -3 -m PyInstaller --noconfirm --clean --onedir --noconsole --name FaceID_Taekwondo_UIT --icon "assets\taekwondo_uit_logo.ico" --collect-all webview --collect-all pythonnet --collect-all clr_loader gui_app.py
if errorlevel 1 goto FAIL
xcopy /E /I /Y "assets" "dist\FaceID_Taekwondo_UIT\assets" >nul
if errorlevel 1 goto FAIL
xcopy /E /I /Y "ui\dist" "dist\FaceID_Taekwondo_UIT\ui\dist" >nul
if errorlevel 1 goto FAIL
xcopy /E /I /Y "models" "dist\FaceID_Taekwondo_UIT\models" >nul
if not exist "dist\FaceID_Taekwondo_UIT\data" mkdir "dist\FaceID_Taekwondo_UIT\data"
copy /Y "config.json" "dist\FaceID_Taekwondo_UIT\config.json" >nul
copy /Y "cloud_public_config.json" "dist\FaceID_Taekwondo_UIT\cloud_public_config.json" >nul
echo DA TAO: dist\FaceID_Taekwondo_UIT\FaceID_Taekwondo_UIT.exe
echo Chi gui thu muc dist\FaceID_Taekwondo_UIT sau khi da dien PROJECT URL va PUBLISHABLE KEY cong khai.
echo KHONG dong goi faces.json, faces.json.enc, credentials.json, hay data cua nguoi quan ly.
pause
exit /b 0
:FAIL
echo DONG GOI THAT BAI. Hay xem loi o tren.
pause
exit /b 1
