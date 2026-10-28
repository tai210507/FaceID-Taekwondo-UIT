"""Client AES-GCM Face ID snapshots, versioned server CAS and 3-way merge.
Cloud key supplied only to signed-in, authorized users at runtime.
"""
import base64
import json
import os
import threading
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cloud_backup import (three_way_merge,_digests,_ensure_registry,_atomic_json,ConflictError,CloudError)
from registry import read_registry,write_registry,is_migration_pending,encrypted_path
from gateway_client import GatewayError

AAD=b'FaceID-Taekwondo-UIT/authorized-user-v4'

def encrypt_v4(registry,key):
    _ensure_registry(registry)
    if len(key)!=32:raise CloudError('Khóa dữ liệu Face ID không hợp lệ')
    nonce=os.urandom(12)
    plaintext=json.dumps({'schema':1,'registry':registry},ensure_ascii=False,sort_keys=True,
                         separators=(',',':')).encode('utf-8')
    ct=AESGCM(key).encrypt(nonce,plaintext,AAD)
    return json.dumps({'format':'faceid-encrypted-snapshot','version':2,
                       'nonce':base64.b64encode(nonce).decode(),
                       'ciphertext':base64.b64encode(ct).decode()},separators=(',',':'))

def decrypt_v4(blob,key):
    try:
        info=json.loads(blob)
        if info.get('format')!='faceid-encrypted-snapshot' or info.get('version')!=2:
            raise CloudError('Cloud đang chứa bản mã hóa V3 không tương thích. Cần chuyển dữ liệu từ laptop chính trước, không ghi đè.')
        nonce=base64.b64decode(info['nonce'],validate=True)
        ct=base64.b64decode(info['ciphertext'],validate=True)
        if len(nonce)!=12 or len(ct)>12_000_000:raise CloudError('Dữ liệu Cloud không hợp lệ')
        payload=json.loads(AESGCM(key).decrypt(nonce,ct,AAD))
        if payload.get('schema')!=1:raise CloudError('Lược đồ dữ liệu không được hỗ trợ')
        return _ensure_registry(payload['registry'])
    except (ValueError,KeyError,TypeError,UnicodeError) as exc:
        raise CloudError('Không giải mã được bản sao lưu Face ID') from exc

class GatewaySynchronizer:
    def __init__(self,gateway,facefile,statefile):
        self.api=gateway
        self.facefile=Path(facefile)
        self.statefile=Path(statefile)
        self.lock=threading.Lock()

    def _state(self):
        try:
            d=json.loads(self.statefile.read_text(encoding='utf-8'))
            if d['url']==self.api.cfg['url'] and d['user_id']==self.api.uid:
                return d
        except (OSError,ValueError,KeyError):pass
        return {'version':None,'hashes':{}}

    def _save_state(self,version,registry):
        _atomic_json(self.statefile, {'url':self.api.cfg['url'], 'user_id':self.api.uid,
                                      'version':version,'hashes':_digests(registry)})

    def sync(self):
        if not self.api.paired or not self.api.vault_key:
            raise GatewayError('Cần đăng nhập và có quyền Cloud.')
        if not self.lock.acquire(blocking=False):
            # A timer can overlap an event-triggered sync; do not cause an error storm.
            return {'skipped':True,'changed_local':False,'count':len(read_registry(self.facefile))}
        try:
            local=read_registry(self.facefile)
            before=_digests(local)
            previous=self._state()
            # Missing cache is not an intentional deletion of every person.
            # Explicit deletes produce a valid encrypted (possibly empty) file.
            cache_missing=(not encrypted_path(self.facefile).exists() and not self.facefile.exists())
            # Login bootstrap contains a permission-checked snapshot and the
            # status version. Reuse it instead of issuing two further requests.
            bootstrap=self.api.take_login_bootstrap() if hasattr(self.api,'take_login_bootstrap') else None
            status=bootstrap if bootstrap is not None else self.api.get_status()
            if (previous['version'] is not None and int(status['version'])==previous['version']
                    and previous['hashes']==before and not is_migration_pending(self.facefile)):
                return {'count':len(local),'version':previous['version'],'uploaded':False,
                        'changed_local':False}
            remote=bootstrap if bootstrap is not None and 'ciphertext' in bootstrap else self.api.get_snapshot()
            version=int(remote['version'])
            registry={} if not remote.get('ciphertext') else decrypt_v4(remote['ciphertext'], self.api.vault_key)
            if previous['version'] is not None and version<previous['version']:
                raise ConflictError('Phiên bản Cloud cũ hơn dữ liệu đã đồng bộ; từ chối ghi đè.')
            if cache_missing and previous['version'] is not None:
                merged=registry  # Restore remote Face ID after local file loss.
            else:
                merged=three_way_merge(previous['hashes'] if previous['version'] is not None else {},local,registry)
            if _digests(read_registry(self.facefile))!=before:
                raise ConflictError('Face ID local vừa được chỉnh sửa. Sẽ thử đồng bộ lại.')
            if merged!=registry:
                if not self.api.is_manager:
                    raise ConflictError('Tài khoản điểm danh không được phép thay đổi Face ID.')
                output=encrypt_v4(merged,self.api.vault_key)
                result=self.api.put_snapshot(output,version)
                new_version=int(result['version'])
            else:new_version=version
            if merged!=local or is_migration_pending(self.facefile):write_registry(self.facefile,merged)
            self._save_state(new_version,merged)
            return {'count':len(merged),'version':new_version,'uploaded':new_version!=version,
                    'changed_local':merged!=local}
        finally:self.lock.release()
