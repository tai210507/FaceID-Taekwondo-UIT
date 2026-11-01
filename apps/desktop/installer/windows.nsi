; Wraps Electrobun's Setup.zip (bootstrapper + .installer payload) into one exe.
; makensis /DAPP=<name> /DSRC=<unzipped dir> /DOUT=<exe path> windows.nsi
Unicode true
Name "${APP}"
OutFile "${OUT}"
RequestExecutionLevel user
SilentInstall silent
; The payload is already zstd-compressed; recompressing only costs time.
SetCompress off

Section
  InitPluginsDir
  SetOutPath $PLUGINSDIR
  ; /r keeps the .installer folder next to the bootstrapper, where it looks for it.
  File /r "${SRC}\*.*"
  ExecWait '"$PLUGINSDIR\${APP}-Setup.exe"' $0
  SetErrorLevel $0
SectionEnd
