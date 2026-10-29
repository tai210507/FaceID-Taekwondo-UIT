# -*- coding: utf-8 -*-
"""Windows-only release builder for trusted Taekwondo UIT club admins.

A built client ZIP contains only PyInstaller output, public Supabase project
configuration, camera models, non-sensitive UI assets, and blank local data.
It NEVER copies the running manager's face database, Google credentials, logs,
private keys, tokens or the whole source app directory.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
NAME = 'FaceID_Taekwondo_UIT'
BASE = HERE / 'PHAT_HANH'
CONFIG = HERE / 'cloud_public_config.json'
BANNED = {'credentials.json','faces.json','faces.json.enc','gateway_sync_state.json',
          '.env','cloud_config.json','service-account.json','secret.json'}

def say(message=''):
    print(message, flush=True)

def check_public_config(info):
    if not isinstance(info,dict): return False
    url = str(info.get('url','')).strip().rstrip('/')
    pub = str(info.get('publishable_key','')).strip()
    p = urlparse(url)
    if not (p.scheme=='https' and re.fullmatch(r'[a-z0-9-]+\.supabase\.co',p.hostname or '')
            and not(p.path or p.query or p.fragment or p.username or p.password)):
        return False
    if not pub.startswith('sb_publishable_') or len(pub)<25 or any(x.isspace() for x in pub):
        return False
    if any(k in info for k in ('secret_key','service_role','password','credentials')):
        return False
    if any(marker in url.lower() for marker in ('your-project', 'example.supabase.co', 'xxxx')):
        return False
    if any(marker in pub.lower() for marker in ('paste', 'your_', 'example', 'xxxx')):
        return False
    return True

def load_existing_public(path):
    """Accept strings *and* pathlib.Path (WindowsPath on Windows).

    The old builder accidentally called .strip() on a WindowsPath when loading
    its own configuration, which crashed before asking for the manager folder.
    """
    if path is None:
        return None
    raw = os.fspath(path)
    if isinstance(raw, bytes):
        raw = os.fsdecode(raw)
    raw = raw.strip().strip('"').strip()
    if not raw:
        return None
    path = Path(raw).expanduser()
    if path.is_dir():
        path = path / 'cloud_public_config.json'
    try:
        return json.loads(path.read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return None

def config_interactive():
    copied_models=0
    info=load_existing_public(CONFIG)
    if not check_public_config(info):
        say('\nCan nhap thong tin CLOUD CONG KHAI (KHONG nhap mat khau).')
        say('Neu laptop hien tai dang mo duoc app V4.4, hay chi duong dan APP_WINDOWS dang dung.')
        locate=input('Duong dan APP_WINDOWS cu (Enter de bo qua): ').strip()
        if locate:
            from_old=load_existing_public(locate)
            if not check_public_config(from_old):
                raise RuntimeError('Khong tim thay URL/Publishable Key hop le trong APP_WINDOWS vua nhap.')
            info=from_old
            oldpath=Path(locate.strip().strip('\"'))
            oldfolder=oldpath if oldpath.is_dir() else oldpath.parent
            for name, minimum in [('face_detection_yunet_2023mar.onnx',100_000),
                                  ('face_recognition_sface_2021dec.onnx',1_000_000)]:
                existing=oldfolder/'models'/name
                if existing.is_file() and existing.stat().st_size>minimum:
                    (HERE/'models').mkdir(exist_ok=True)
                    shutil.copy2(existing,HERE/'models'/name)
                    copied_models+=1
            if copied_models:
                say('Da sao chep '+str(copied_models)+'/2 model AI tu laptop quan ly; khong sao chep Face ID.')
        else:
            url=input('Supabase Project URL (https://...supabase.co): ').strip()
            pub=input('Supabase Publishable Key (sb_publishable_...): ').strip()
            info={'url':url,'publishable_key':pub}
            if not check_public_config(info):
                raise RuntimeError('Project URL hoac Publishable Key khong dung dinh dang.')
        # Copy only 2 explicitly public fields; do not import source data/config.
        info={k:info[k].strip() for k in ('url','publishable_key')}
        CONFIG.write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    say('\nDu an Supabase: '+info['url'])
    if input('Dung du an nay de tao EXE cho CLB? (Y/n): ').strip().lower() not in ('','y','yes'):
        raise RuntimeError('Da huy. Chua tao ban phat hanh.')
    return info

def run(cmd):
    say('\nDang chay: '+' '.join(map(str,cmd[:6]))+ (' ...' if len(cmd)>6 else ''))
    subprocess.check_call([str(x) for x in cmd],cwd=str(HERE))

def run_ui(cmd):
    say('\nDang chay giao dien: '+' '.join(map(str,cmd)))
    subprocess.check_call([str(x) for x in cmd],cwd=str(HERE/'ui'))

def package_dist():
    original=BASE/'dist'/NAME
    exe=original/(NAME+'.exe')
    if not exe.is_file() or exe.stat().st_size<100_000:
        raise RuntimeError('PyInstaller chua tao duoc EXE Windows hop le.')
    client=BASE/'FINAL'/NAME
    if client.exists():shutil.rmtree(client)
    client.mkdir(parents=True)
    # This is a clean PyInstaller-generated directory, not the installed app.
    for item in original.iterdir():
        if item.is_symlink():raise RuntimeError('Dist khong duoc chua symbolic link.')
        if item.is_dir():shutil.copytree(item,client/item.name)
        else:shutil.copy2(item,client/item.name)
    for item in ('assets','models'):
        shutil.copytree(HERE/item,client/item,dirs_exist_ok=True)
    shutil.copytree(HERE/'ui'/'dist',client/'ui'/'dist',dirs_exist_ok=True)
    for item in ('config.json','cloud_public_config.json'):
        shutil.copy2(HERE/item,client/item)
    (client/'data').mkdir(exist_ok=True)
    (client/'HUONG_DAN_CHO_THANH_VIEN.txt').write_text("""FACE ID - TAEKWONDO UIT V4.5 | HUONG DAN THANH VIEN

1. Giai nen toan bo thu muc FaceID_Taekwondo_UIT o noi ban co quyen ghi file
   (vi du D:\\Apps\\FaceID_Taekwondo_UIT hoac Documents; KHONG dat trong Program Files).
2. Mo FaceID_Taekwondo_UIT.exe (hoac MO_FACE_ID.bat).
3. Dang nhap email va mat khau do quan ly CLB cap.
4. Cap quyen camera cho ung dung khi Windows hoi. Can mang Internet de dang nhap.
5. Neu app bao loi, nhan Windows+R, go cmd, roi chay file EXE tu CMD de xem loi,
   hoac bao quan ly CLB kem anh thong bao (khong chup mat khau).

QUAN TRONG:
- Khong xoa thu muc data khi cap nhat neu chua dong bo thanh cong.
- Khong chia se mat khau, tep trong data, hoac du lieu khuon mat cua nguoi tap.
- App chi hoat dong voi tai khoan da duoc quan ly cap quyen tren Supabase.
- Moi laptop luu ban cache Face ID da ma hoa cuc bo trong thu muc data.
- Diem danh can Internet de ghi vao Google Sheets; co nguoi giam sat.
- Neu Windows canh bao phan mem chua ky so, hay xac minh nguon tep voi quan ly CLB.
""",encoding='utf-8')
    (client/'MO_FACE_ID.bat').write_text('@echo off\r\ncd /d "%~dp0"\r\nstart "" "%~dp0'+NAME+'.exe"\r\n',encoding='utf-8')
    (client/'TAO_LOI_TAT_DESKTOP.vbs').write_text(
        'Set fso = CreateObject("Scripting.FileSystemObject")\n'
        'Set wsh = CreateObject("WScript.Shell")\n'
        'folder = fso.GetParentFolderName(WScript.ScriptFullName)\n'
        'Set link = wsh.CreateShortcut(wsh.SpecialFolders("Desktop") & "\\Face ID Taekwondo UIT.lnk")\n'
        'link.TargetPath = folder & "\\FaceID_Taekwondo_UIT.exe"\n'
        'link.WorkingDirectory = folder\n'
        'link.IconLocation = folder & "\\assets\\taekwondo_uit_logo.ico,0"\n'
        'link.Save\n', encoding='utf-8')
    forbidden=[]
    for f in client.rglob('*'):
        if f.is_file() and (f.name.lower() in BANNED or f.suffix.lower() in ('.p12','.pfx','.key') or (f.suffix.lower()=='.pem' and f.name.lower()!='cacert.pem') or 'local_backups' in [parent.lower() for parent in f.parts]):
            forbidden.append(str(f.relative_to(client)))
    if forbidden:
        raise RuntimeError('TU CHOI DONG GOI VI FILE NHAY CAM: '+', '.join(forbidden))
    zip_path=BASE/('FaceID_Taekwondo_UIT_V45_CHI_DANG_NHAP.zip')
    if zip_path.exists():zip_path.unlink()
    with zipfile.ZipFile(zip_path,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for f in sorted(client.rglob('*')):
            if f.is_file():archive.write(f,f.relative_to(BASE/'FINAL'))
    with zipfile.ZipFile(zip_path) as archive:
        errors=archive.testzip()
        if errors:raise RuntimeError('ZIP bi loi: '+errors)
        names=archive.namelist()
        if not any(n.endswith('/'+NAME+'.exe') for n in names):
            raise RuntimeError('ZIP khong co EXE')
        if any(Path(n).name.lower() in BANNED or 'local_backups' in [part.lower() for part in Path(n).parts] for n in names):
            raise RuntimeError('ZIP chua du lieu khong duoc phep!')
    say('\n=======================================')
    say('DA TAO XONG GOI CHO MAY KHAC:')
    say(str(zip_path))
    say('Dung luong ZIP: '+str(round(zip_path.stat().st_size/1_048_576,1))+' MB')
    say('CHI GUI FILE ZIP NAY. Khong gui thu muc APP_WINDOWS cua laptop quan ly.')
    say('=======================================')
    return zip_path

def main():
    if os.name!='nt':
        raise RuntimeError('Phai chay tren WINDOWS de tao duoc Windows EXE (khong tao tu Linux).')
    if sys.version_info < (3,12):
        raise RuntimeError('Yeu cau Python 3.12 tro len tren laptop quan ly.')
    info=config_interactive()
    say('\n[1/4] Cai cong cu dong goi PyInstaller va thu vien...')
    run([sys.executable,'-m','pip','install','-r','requirements.txt'])
    run([sys.executable,'-m','pip','install','pyinstaller>=6,<7'])
    if shutil.which('npm') is None:
        raise RuntimeError('Can cai Node.js va npm de tao giao dien React.')
    run_ui(['npm','ci'])
    run_ui(['npm','run','build'])
    say('\n[2/4] Tai 2 model AI ve MAY QUAN LY, kem vao ban phat hanh...')
    run([sys.executable,'prepare_models.py'])
    from face_core import make_engine
    make_engine(HERE/'models') # Validate both models with real OpenCV loaders.
    say('\n[3/4] Dong goi Windows EXE, KHONG nhung file data/credentials...')
    bld=BASE/'build';dst=BASE/'dist';spec=BASE/'spec'
    for path in (bld,dst,spec):path.mkdir(parents=True,exist_ok=True)
    run([sys.executable,'-m','PyInstaller','--noconfirm','--clean','--onedir','--noconsole',
         '--name',NAME,'--icon',str(HERE/'assets'/'taekwondo_uit_logo.ico'),
         '--collect-all','webview','--collect-all','pythonnet','--collect-all','clr_loader',
         '--collect-data','tzdata',
         '--distpath',str(dst),'--workpath',str(bld),'--specpath',str(spec),
         'gui_app.py'])
    say('\n[4/4] Tao file ZIP sach de gui thanh vien...')
    package_dist()

if __name__=='__main__':
    try:main()
    except Exception as exc:
        say('\nLOI: '+str(exc))
        say('Chua phat hanh duoc. Hay chup man hinh loi va gui nguoi phat trien.')
        sys.exit(1)
