; Installs the built Electrobun app folder (bin + Resources) into a folder the user picks.
; makensis /DAPP=<display name> /DVERSION=<x.y.z> /DSRC=<app dir> /DICON=<icon.ico> /DSIDEBAR=<welcome.bmp> /DHEADER=<header.bmp> /DOUT=<exe path> windows.nsi
Unicode true
!include "MUI2.nsh"

!define PUBLISHER "Taekwondo UIT"
!define REGKEY "Software\vn.taekwondouit.faceid"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\vn.taekwondouit.faceid"

Name "${APP}"
OutFile "${OUT}"
; Program Files is the Windows default and needs admin. The app keeps its data in the user profile, so it runs from a read-only folder.
RequestExecutionLevel admin
InstallDir "$PROGRAMFILES64\${APP}"
InstallDirRegKey HKLM "${REGKEY}" "InstallDir"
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
!define MUI_LANGDLL_REGISTRY_ROOT HKLM
!define MUI_LANGDLL_REGISTRY_KEY "${REGKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Language"

!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\bin\launcher.exe"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchApp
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
LangString WelcomeText ${LANG_ENGLISH} "${APP} ${VERSION} marks club attendance by recognizing members' faces on the camera.$\r$\n$\r$\nThis wizard installs the app for everyone on this PC. The next page lets you choose the folder."
LangString WelcomeText ${LANG_VIETNAMESE} "${APP} ${VERSION} điểm danh thành viên câu lạc bộ bằng cách nhận diện khuôn mặt qua camera.$\r$\n$\r$\nTrình cài đặt này cài ứng dụng cho mọi người dùng trên máy này. Trang tiếp theo cho phép bạn chọn thư mục cài đặt."
LangString RunApp ${LANG_ENGLISH} "Launch ${APP}"
LangString RunApp ${LANG_VIETNAMESE} "Mở ${APP}"
LangString DesktopShortcut ${LANG_ENGLISH} "Create a desktop shortcut"
LangString DesktopShortcut ${LANG_VIETNAMESE} "Tạo lối tắt trên màn hình nền"
LangString CloseApp ${LANG_ENGLISH} "${APP} is running. Close it, then press Retry."
LangString CloseApp ${LANG_VIETNAMESE} "${APP} đang chạy. Hãy đóng ứng dụng rồi nhấn Retry."

Function .onInit
  SetShellVarContext all
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Function un.onInit
  SetShellVarContext all
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

; Explorer starts the app as the signed-in user. Launching it directly would inherit the installer's admin token.
Function LaunchApp
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\bin\launcher.exe"'
FunctionEnd

Function CreateDesktopShortcut
  SetOutPath "$INSTDIR\bin"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\bin\launcher.exe" "" "$INSTDIR\bin\launcher.exe"
FunctionEnd

Section "Install"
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

  WriteRegStr HKLM "${REGKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "${APP}"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\bin\launcher.exe"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  SectionGetSize 0 $1
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" $1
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
  DeleteRegKey HKLM "${UNINSTKEY}"
  DeleteRegKey HKLM "${REGKEY}"
SectionEnd
