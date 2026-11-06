; Installs the built Electrobun app folder (bin + Resources) for the current user, in the folder Electrobun's updater expects.
; makensis /DAPP=<display name> /DVERSION=<x.y.z[-nightly.n]> /DFILE_VERSION=<a.b.c.d> /DCHANNEL=<stable|canary> /DSRC=<app dir> /DICON=<icon.ico> /DSIDEBAR=<welcome.bmp> /DHEADER=<header.bmp> /DOUT=<exe path> windows.nsi
; Keep this file UTF-8 with a BOM. Without the BOM, makensis reads the Vietnamese strings in the system code page.
Unicode true
!include "MUI2.nsh"

; Names for the shortcuts and the Settings entry. On its first launch, Electrobun's launcher registers the app under these names.
; Matching them keeps one shortcut and one Settings entry per channel. The installer's own pages show only the app name.
!if "${CHANNEL}" == "stable"
  !define PRODUCT "${APP}"
  !define OTHER_CHANNEL "canary"
!else if "${CHANNEL}" == "canary"
  !define PRODUCT "${APP} (Canary)"
  !define OTHER_CHANNEL "stable"
!else
  !error "CHANNEL must be stable or canary"
!endif

!define PUBLISHER "Taekwondo UIT"
!define IDENTIFIER "vn.taekwondouit.faceid"
!define REGKEY "Software\${IDENTIFIER}\${CHANNEL}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${IDENTIFIER}.${CHANNEL}"
!define OTHER_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${IDENTIFIER}.${OTHER_CHANNEL}"
; Versions up to 0.1.2 installed for all users under Program Files.
!define LEGACY_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${IDENTIFIER}"
; Electrobun's updater runs the channel folder's "uninstall.exe" as its update helper, so ours needs another name.
!define UNINSTALLER "faceid-uninstall.exe"
!define CHANNEL_DIR "$LOCALAPPDATA\${IDENTIFIER}\${CHANNEL}"

Name "${APP}"
OutFile "${OUT}"
; Electrobun's updater refuses to update an app outside %LOCALAPPDATA%\<identifier>\<channel>.
RequestExecutionLevel user
InstallDir "${CHANNEL_DIR}\app"
SetCompressor lzma
BrandingText "${APP} ${VERSION}"

VIProductVersion "${FILE_VERSION}"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "CompanyName" "${PUBLISHER}"
VIAddVersionKey "LegalCopyright" "© ${PUBLISHER}"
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
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\bin\launcher.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunApp)"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Vietnamese"

LangString WelcomeTitle ${LANG_ENGLISH} "Welcome to ${APP}"
LangString WelcomeTitle ${LANG_VIETNAMESE} "Chào mừng đến với ${APP}"
LangString WelcomeText ${LANG_ENGLISH} "${APP} ${VERSION} marks club attendance by recognizing members' faces on the camera.$\r$\n$\r$\nThis wizard installs the app for your Windows account."
LangString WelcomeText ${LANG_VIETNAMESE} "${APP} ${VERSION} điểm danh thành viên câu lạc bộ bằng cách nhận diện khuôn mặt qua camera.$\r$\n$\r$\nTrình cài đặt này cài ứng dụng cho tài khoản Windows của bạn."
LangString RunApp ${LANG_ENGLISH} "Launch ${APP}"
LangString RunApp ${LANG_VIETNAMESE} "Mở ${APP}"
LangString CloseApp ${LANG_ENGLISH} "${APP} is running. Close it, then press Retry."
LangString CloseApp ${LANG_VIETNAMESE} "${APP} đang chạy. Hãy đóng ứng dụng rồi nhấn Retry."

Function .onInit
  !insertmacro MUI_LANGDLL_DISPLAY

  ; Both channels serve the app on the same port, so only one stays installed.
  ClearErrors
  ReadRegStr $0 HKCU "${OTHER_UNINSTKEY}" "InstallLocation"
  IfErrors other_done
  StrCpy $0 "$LOCALAPPDATA\${IDENTIFIER}\${OTHER_CHANNEL}"
  ; _?= runs the uninstaller in place. Without it, the uninstaller copies itself to TEMP and returns at once.
  ExecWait '"$0\${UNINSTALLER}" /S _?=$0'
  Delete "$0\${UNINSTALLER}"
  RMDir "$0"
  other_done:

  ; Removing the Program Files install needs admin, so this is the only UAC prompt.
  ClearErrors
  ReadRegStr $0 HKLM "${LEGACY_UNINSTKEY}" "InstallLocation"
  IfErrors legacy_done
  ExecShellWait "runas" "$0\uninstall.exe" "/S"
  IfErrors legacy_done
  ; The old uninstaller returns before its TEMP copy finishes. That copy deletes the key last.
  StrCpy $1 0
  legacy_wait:
    ClearErrors
    ReadRegStr $0 HKLM "${LEGACY_UNINSTKEY}" "InstallLocation"
    IfErrors legacy_done
    IntOp $1 $1 + 1
    IntCmp $1 60 legacy_done
    Sleep 500
    Goto legacy_wait
  legacy_done:
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

Section "Install"
  ; A running app locks its exe, so an upgrade has to wait for it to close.
  retry:
    ClearErrors
    Delete "$INSTDIR\bin\launcher.exe"
    Delete "$INSTDIR\bin\bun.exe"
    ; Installs from before the switch to Bun still run cottontail.exe.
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
  WriteUninstaller "${CHANNEL_DIR}\${UNINSTALLER}"

  SetOutPath "$INSTDIR\bin"
  CreateShortcut "$SMPROGRAMS\${PRODUCT}.lnk" "$INSTDIR\bin\launcher.exe" "" "$INSTDIR\bin\launcher.exe"

  ; Drops values such as QuietUninstallString that Electrobun's registration added.
  DeleteRegKey HKCU "${UNINSTKEY}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${PRODUCT}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\bin\launcher.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"${CHANNEL_DIR}\${UNINSTALLER}"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  SectionGetSize 0 $1
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" $1
SectionEnd

; The uninstaller sits in the channel folder, so $INSTDIR here is that folder.
Section "Uninstall"
  ; The working directory is $INSTDIR, which would block removing it.
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR\app"
  Delete "$INSTDIR\${UNINSTALLER}"
  ; Left by Electrobun's first-launch registration.
  Delete "$INSTDIR\uninstall.exe"
  Delete "$INSTDIR\.electrobun-uninstall.json"
  ; The channel folder also holds the app's sign-in data, which stays.
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${PRODUCT}.lnk"
  Delete "$DESKTOP\${PRODUCT}.lnk"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "${REGKEY}"
  DeleteRegKey /ifempty HKCU "Software\${IDENTIFIER}"
SectionEnd
