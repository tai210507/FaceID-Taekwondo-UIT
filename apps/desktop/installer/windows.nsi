; Installs the built Electrobun app folder (bin + Resources) into a folder the user picks.
; makensis /DAPP=<display name> /DVERSION=<x.y.z> /DSRC=<app dir> /DICON=<icon.ico> /DSIDEBAR=<welcome.bmp> /DHEADER=<header.bmp> /DOUT=<exe path> windows.nsi
Unicode true
!include "MUI2.nsh"

!define PUBLISHER "Taekwondo UIT"
!define REGKEY "Software\vn.taekwondouit.faceid"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\vn.taekwondouit.faceid"

Name "${APP}"
OutFile "${OUT}"
; A per-user install needs no admin prompt. A folder that needs admin (Program Files) is refused by the write test.
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "${REGKEY}" "InstallDir"
SetCompressor lzma
BrandingText "${APP} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "CompanyName" "${PUBLISHER}"
VIAddVersionKey "FileDescription" "${APP} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "${HEADER}"
!define MUI_HEADERIMAGE_UNBITMAP "${HEADER}"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBAR}"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${SIDEBAR}"
!define MUI_LANGDLL_ALLLANGUAGES
!define MUI_LANGDLL_REGISTRY_ROOT HKCU
!define MUI_LANGDLL_REGISTRY_KEY "${REGKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Language"

!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\bin\launcher.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunApp)"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(DesktopShortcut)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateDesktopShortcut
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Vietnamese"

LangString WelcomeTitle ${LANG_ENGLISH} "Welcome to ${APP}"
LangString WelcomeTitle ${LANG_VIETNAMESE} "Chào mừng đến với ${APP}"
LangString WelcomeText ${LANG_ENGLISH} "${APP} ${VERSION} marks club attendance by recognizing members' faces on the camera.$\r$\n$\r$\nThis wizard installs the app for your Windows account. The next page lets you choose the folder."
LangString WelcomeText ${LANG_VIETNAMESE} "${APP} ${VERSION} điểm danh thành viên câu lạc bộ bằng cách nhận diện khuôn mặt qua camera.$\r$\n$\r$\nTrình cài đặt này cài ứng dụng cho tài khoản Windows của bạn. Trang tiếp theo cho phép bạn chọn thư mục cài đặt."
LangString RunApp ${LANG_ENGLISH} "Launch ${APP}"
LangString RunApp ${LANG_VIETNAMESE} "Mở ${APP}"
LangString DesktopShortcut ${LANG_ENGLISH} "Create a desktop shortcut"
LangString DesktopShortcut ${LANG_VIETNAMESE} "Tạo lối tắt trên màn hình nền"
LangString CloseApp ${LANG_ENGLISH} "${APP} is running. Close it, then press Retry."
LangString CloseApp ${LANG_VIETNAMESE} "${APP} đang chạy. Hãy đóng ứng dụng rồi nhấn Retry."
LangString NotWritable ${LANG_ENGLISH} "Cannot write to $INSTDIR. Choose a folder in your user profile."
LangString NotWritable ${LANG_VIETNAMESE} "Không thể ghi vào $INSTDIR. Hãy chọn thư mục trong hồ sơ người dùng của bạn."

Function .onInit
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

Function CreateDesktopShortcut
  SetOutPath "$INSTDIR\bin"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\bin\launcher.exe" "" "$INSTDIR\bin\launcher.exe"
FunctionEnd

Section "Install"
  ClearErrors
  CreateDirectory "$INSTDIR"
  FileOpen $0 "$INSTDIR\.write-test" w
  IfErrors 0 +3
    MessageBox MB_OK|MB_ICONSTOP "$(NotWritable)"
    Abort
  FileClose $0
  Delete "$INSTDIR\.write-test"

  ; A running app locks its exe, so an upgrade has to wait for it to close.
  retry:
    ClearErrors
    Delete "$INSTDIR\bin\launcher.exe"
    Delete "$INSTDIR\bin\cottontail.exe"
    IfErrors 0 done
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(CloseApp)" IDRETRY retry
    Abort
  done:

  ; Drop files from the previous version so stale assets do not pile up.
  RMDir /r "$INSTDIR\bin"
  RMDir /r "$INSTDIR\Resources"

  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  SetOutPath "$INSTDIR\bin"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\bin\launcher.exe" "" "$INSTDIR\bin\launcher.exe"

  WriteRegStr HKCU "${REGKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\bin\launcher.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  SectionGetSize 0 $1
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" $1
SectionEnd

Section "Uninstall"
  ; The working directory is $INSTDIR, which would block removing it.
  SetOutPath "$TEMP"
  ; Remove only what the installer put there: the user may have picked a folder that holds other files.
  RMDir /r "$INSTDIR\bin"
  RMDir /r "$INSTDIR\Resources"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "${REGKEY}"
SectionEnd
