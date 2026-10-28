"""Local encrypted Face ID cache. A login is required before any read/write.

New files use faces.json.enc (AES-256-GCM). Legacy plaintext faces.json is read
only after authorized login and migrated, then deleted after encrypted write.
Old plaintext .bak files are not silently removed: operator should securely handle.
"""
import base64
import json
import os
import shutil
import threading
import uuid
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_KEY = None
_KEY_LOCK = threading.RLock()
AAD = b'FaceID-Taekwondo-UIT/encrypted-local-v4'

class LockedRegistryError(RuntimeError):pass

def set_session_key(key):
    global _KEY
    if not isinstance(key,bytes) or len(key)!=32:
        raise LockedRegistryError('Khóa Face ID không hợp lệ.')
    with _KEY_LOCK:_KEY=key

def clear_session_key():
    global _KEY
    with _KEY_LOCK:_KEY=None

def _require_key():
    with _KEY_LOCK:
        if _KEY is None:raise LockedRegistryError('Bạn phải đăng nhập trước khi đọc dữ liệu Face ID.')
        return _KEY

def encrypted_path(path):
    return Path(str(Path(path))+'.enc')

def is_migration_pending(path):
    return Path(path).exists()

def read_registry(path):
    key=_require_key()
    path=Path(path)
    secured=encrypted_path(path)
    if secured.exists():
        try:
            data=json.loads(secured.read_text(encoding='utf-8'))
            if data.get('format')!='tk-local-encrypted-v4':raise ValueError('Unknown local format')
            nonce=base64.b64decode(data['nonce'],validate=True)
            ciphertext=base64.b64decode(data['ciphertext'],validate=True)
            result=json.loads(AESGCM(key).decrypt(nonce,ciphertext,AAD))
        except Exception as exc:
            raise LockedRegistryError('Không thể mở Face ID local đã mã hóa. Có thể khóa Cloud đã thay đổi.') from exc
    elif path.exists():
        # One-time migration from V2/V3. Never create a NEW plaintext file.
        result=json.loads(path.read_text(encoding='utf-8'))
    else:
        return {}
    if not isinstance(result,dict):raise ValueError('Dữ liệu Face ID không hợp lệ')
    return result

def write_registry(path, people):
    key=_require_key()
    if not isinstance(people,dict):raise ValueError('Dữ liệu Face ID phải là đối tượng JSON')
    path=Path(path)
    secured=encrypted_path(path)
    secured.parent.mkdir(parents=True,exist_ok=True)
    nonce=os.urandom(12)
    blob=AESGCM(key).encrypt(nonce,json.dumps(people,ensure_ascii=False,separators=(',',':')).encode('utf-8'),AAD)
    envelope={'format':'tk-local-encrypted-v4','nonce':base64.b64encode(nonce).decode(),
              'ciphertext':base64.b64encode(blob).decode()}
    tmp=secured.with_name(secured.name+'.'+uuid.uuid4().hex+'.tmp')
    try:
        with tmp.open('w',encoding='utf-8') as f:
            json.dump(envelope,f,separators=(',',':'))
            f.flush();os.fsync(f.fileno())
        # Backup encrypted bytes only.
        if secured.exists():
            backup=secured.parent/'local_backups'/('faces_'+uuid.uuid4().hex+'.enc')
            backup.parent.mkdir(exist_ok=True)
            shutil.copy2(secured,backup)
        os.replace(tmp,secured)
    finally:tmp.unlink(missing_ok=True)
    # Once a durable encrypted copy exists, discard only the known legacy plaintext.
    # Do NOT automatically delete independent old .bak backups.
    if path.exists():path.unlink()


def upsert_person(path, student_id, name, features, overwrite=False):
    student_id,name=str(student_id).strip(),str(name).strip()
    if not student_id or not name:raise ValueError('Vui lòng nhập đủ tên và MSSV')
    if len(features)<5:raise ValueError('Cần đủ 5 mẫu khuôn mặt')
    people=read_registry(path)
    if student_id in people and not overwrite:raise ValueError('MSSV đã tồn tại')
    people[student_id]={'name':name,'features':features}
    write_registry(path,people)


def delete_person(path, student_id):
    people=read_registry(path)
    if student_id not in people:raise ValueError('MSSV này không tồn tại')
    del people[student_id]
    write_registry(path,people)
