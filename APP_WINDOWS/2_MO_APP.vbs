Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName)
result = sh.Run("cmd /c py -3 -c ""import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)""", 0, True)
If result <> 0 Then
    MsgBox "Can Python 3.12 tro len. Hay cai Python moi hon va chay lai 1_CAI_DAT_MOT_LAN.bat.", vbExclamation, "Face ID Taekwondo UIT"
    WScript.Quit 1
End If
sh.Run "cmd /c py -3 gui_app.py", 0, False
