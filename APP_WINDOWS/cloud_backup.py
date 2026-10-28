"""Encrypted Supabase Storage backups for Taekwondo UIT.

All biometric material is encrypted *before* HTTPS upload. Supabase has a
private Storage bucket with per-auth.uid() RLS. No service_role key is used.

Sync is explicit, with a three-way merge and ancestry check. It never silently
chooses between two concurrent edits of the same person.
"""
from __future__ import annotations

import base64
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import threading
import uuid
from urllib.parse import quote

import requests
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

BUCKET = "faceid-backups"
AAD = b"FaceID-Taekwondo-UIT/cloud-backup/v1"
MAX_DOWNLOAD = 12 * 1024 * 1024
MAX_BACKUPS_LIST = 500
ABSENT = object()


class CloudError(Exception):
    pass


class ConflictError(CloudError):
    pass


def _compact(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":")).encode("utf-8")


def _digest(obj):
    if obj is ABSENT:
        return None
    return hashlib.sha256(_compact(obj)).hexdigest()


def _digests(registry):
    return {sid: _digest(obj) for sid, obj in registry.items()}


def _ensure_registry(registry):
    if not isinstance(registry, dict) or len(registry) > 10000:
        raise CloudError("Danh sách Face ID không hợp lệ hoặc quá lớn.")
    for sid, person in registry.items():
        if not isinstance(sid, str) or not sid or not isinstance(person, dict):
            raise CloudError("MSSV hoặc dữ liệu Face ID không hợp lệ.")
        if not isinstance(person.get("name"), str) or not isinstance(person.get("features"), list):
            raise CloudError("Bản ghi Face ID bị thiếu tên hoặc mẫu khuôn mặt.")
    return registry


def _derive(passphrase, salt):
    if len(passphrase) < 12:
        raise CloudError("Mật khẩu mã hóa phải dài ít nhất 12 ký tự.")
    return Scrypt(salt=salt, length=32, n=2**15, r=8, p=1).derive(passphrase.encode('utf-8'))


def encrypt_registry(registry, passphrase, *, parent=None, ancestors=()):
    """Generate an immutable encrypted snapshot with non-sensitive ancestry metadata."""
    _ensure_registry(registry)
    salt, nonce = os.urandom(16), os.urandom(12)
    ciphertext = AESGCM(_derive(passphrase, salt)).encrypt(
        nonce, _compact({"registry": registry, "schema": 1}), AAD)
    doc = {
        "format": "faceid-encrypted-snapshot", "version": 1,
        "parent": parent, "ancestors": list(ancestors),
        "salt": base64.b64encode(salt).decode('ascii'),
        "nonce": base64.b64encode(nonce).decode('ascii'),
        "ciphertext": base64.b64encode(ciphertext).decode('ascii'),
    }
    return _compact(doc)


def decrypt_registry(blob, passphrase):
    if len(blob) > MAX_DOWNLOAD:
        raise CloudError("Bản sao lưu vượt kích thước cho phép.")
    try:
        env = json.loads(blob)
        if env.get("format") != "faceid-encrypted-snapshot" or env.get("version") != 1:
            raise CloudError("Định dạng bản sao lưu không được hỗ trợ.")
        salt = base64.b64decode(env['salt'], validate=True)
        nonce = base64.b64decode(env['nonce'], validate=True)
        ciphertext = base64.b64decode(env['ciphertext'], validate=True)
        if len(salt) != 16 or len(nonce) != 12:
            raise CloudError("Bản sao lưu không hợp lệ.")
        payload = AESGCM(_derive(passphrase, salt)).decrypt(nonce, ciphertext, AAD)
        doc = json.loads(payload)
        if doc.get('schema') != 1:
            raise CloudError("Phiên bản dữ liệu không được hỗ trợ.")
        return _ensure_registry(doc['registry']), env
    except InvalidTag as exc:
        raise CloudError("Sai mật khẩu mã hóa hoặc bản sao lưu bị thay đổi.") from exc
    except (ValueError, KeyError, TypeError, UnicodeDecodeError) as exc:
        raise CloudError("Không thể giải mã bản sao lưu: dữ liệu không hợp lệ.") from exc


def three_way_merge(base_hashes, local, remote):
    """Base is digest map (not PII); honor additions/edits/deletes and reject conflicts."""
    _ensure_registry(local)
    _ensure_registry(remote)
    merged, conflicts = {}, []
    for sid in sorted(set(base_hashes) | set(local) | set(remote)):
        lh = _digest(local.get(sid, ABSENT))
        rh = _digest(remote.get(sid, ABSENT))
        bh = base_hashes.get(sid)
        if lh == rh:
            selected = local.get(sid, ABSENT)
        elif lh == bh:
            selected = remote.get(sid, ABSENT)
        elif rh == bh:
            selected = local.get(sid, ABSENT)
        else:
            conflicts.append(sid)
            continue
        if selected is not ABSENT:
            merged[sid] = selected
    if conflicts:
        raise ConflictError("Cùng một MSSV đã bị sửa khác nhau trên các máy: "
                            + ", ".join(conflicts[:15])
                            + ". Không ghi đè; cần xử lý xung đột thủ công.")
    return merged


def _atomic_json(path, payload):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".writing-" + uuid.uuid4().hex)
    try:
        with temp.open("w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.flush(); os.fsync(f.fileno())
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def read_local(path):
    path = Path(path)
    if not path.exists():
        return {}
    return _ensure_registry(json.loads(path.read_text(encoding='utf-8')))


def _safe_local_write(facefile, value):
    """Protect current registry before any restore or merge."""
    facefile = Path(facefile)
    _ensure_registry(value)
    facefile.parent.mkdir(parents=True, exist_ok=True)
    if facefile.exists():
        prior = facefile.parent / "local_backups"
        prior.mkdir(exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        shutil.copy2(facefile, prior / (stamp + "_faces.json"))
    _atomic_json(facefile, value)


class SupabaseCloud:
    """Limited-privilege client; Supabase password auth, JWT in memory only."""
    def __init__(self, url, publishable_key, timeout=25):
        self.url = url.strip().rstrip('/')
        self.api_key = publishable_key.strip()
        if not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::443)?', self.url):
            raise CloudError("Địa chỉ Supabase phải là URL HTTPS hợp lệ.")
        if not self.api_key or self.api_key.startswith(('sb_secret_', 'eyJ')):
            raise CloudError("Chỉ dùng Publishable Key (sb_publishable_), không dùng secret/service_role key.")
        self.timeout = timeout
        self.user_id = None
        self.access_token = None
        self.refresh_token = None
        self._lock = threading.RLock()

    def _request(self, method, path, *, auth=True, **kwargs):
        with self._lock:
            h = {'apikey': self.api_key}
            if auth:
                if not self.access_token:
                    raise CloudError("Chưa kết nối tài khoản Cloud.")
                h['Authorization'] = 'Bearer ' + self.access_token
            h.update(kwargs.pop('headers', {}))
            try:
                response = requests.request(method, self.url + path, headers=h,
                                            timeout=self.timeout, **kwargs)
                if response.status_code == 401 and auth and self.refresh_token:
                    self._refresh()
                    h['Authorization'] = 'Bearer ' + self.access_token
                    response = requests.request(method, self.url + path, headers=h,
                                                timeout=self.timeout, **kwargs)
                if not response.ok:
                    try:
                        detail = response.json()
                        message = detail.get('message') or detail.get('error_description') or detail.get('error')
                    except Exception:
                        message = response.text[:200]
                    raise CloudError(f"Supabase HTTP {response.status_code}: {str(message)[:220]}")
                return response
            except requests.RequestException as exc:
                raise CloudError(f"Không kết nối được Supabase: {exc}") from exc

    def _refresh(self):
        response = requests.post(self.url + '/auth/v1/token?grant_type=refresh_token',
                                 headers={'apikey': self.api_key},
                                 json={'refresh_token': self.refresh_token}, timeout=self.timeout)
        if not response.ok:
            self.access_token = None
            raise CloudError("Phiên Cloud đã hết hạn. Hãy đăng nhập lại trong mục Cloud.")
        data = response.json()
        self.access_token = data['access_token']
        self.refresh_token = data.get('refresh_token', self.refresh_token)

    def login(self, email, password):
        response = self._request('POST', '/auth/v1/token?grant_type=password',
                                 auth=False, json={'email': email, 'password': password})
        data = response.json()
        self.access_token = data['access_token']
        self.refresh_token = data.get('refresh_token')
        self.user_id = data['user']['id']
        return self.user_id

    def _prefix(self):
        if not self.user_id:
            raise CloudError("Hãy đăng nhập Supabase trước.")
        return f'{self.user_id}/backups'

    def list_backups(self):
        results = []
        offset = 0
        while True:
            r = self._request('POST', f'/storage/v1/object/list/{BUCKET}',
                              json={'prefix': self._prefix(), 'limit': 100,
                                    'offset': offset, 'sortBy': {'column':'name','order':'desc'}})
            batch = r.json()
            if not isinstance(batch, list):
                raise CloudError("Phản hồi danh sách bản sao lưu không hợp lệ.")
            for item in batch:
                name = item.get('name', '')
                if name.endswith('.json'):
                    results.append(self._prefix() + '/' + name)
            if len(batch) < 100:
                break
            offset += 100
            if offset >= MAX_BACKUPS_LIST:
                raise CloudError("Có quá nhiều bản sao lưu. Hãy quản lý các phiên bản cũ trong Supabase.")
        return sorted(set(results), reverse=True)

    def download(self, path):
        if not path.startswith(self._prefix()+'/') or '..' in path:
            raise CloudError("Đường dẫn sao lưu không hợp lệ.")
        r = self._request('GET', '/storage/v1/object/authenticated/' + BUCKET + '/' + quote(path, safe='/'))
        if len(r.content) > MAX_DOWNLOAD:
            raise CloudError("Bản sao lưu quá lớn.")
        return r.content

    def upload(self, blob):
        if len(blob) > MAX_DOWNLOAD:
            raise CloudError("Bản sao lưu quá lớn.")
        now = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        name = self._prefix() + f'/{now}_{secrets.token_hex(8)}.json'
        self._request('POST', '/storage/v1/object/' + BUCKET + '/' + quote(name, safe='/'),
                      headers={'Content-Type':'application/json'}, data=blob)
        return name


class CloudSynchronizer:
    """Manual sync plus optional in-session sync after local changes."""
    def __init__(self, api, facefile, statefile, passphrase):
        self.api = api
        self.facefile = Path(facefile)
        self.statefile = Path(statefile)
        self.passphrase = passphrase
        self._lock = threading.Lock()

    def _state(self):
        try:
            st = json.loads(self.statefile.read_text(encoding='utf8'))
            if st.get('user_id') == self.api.user_id and st.get('url') == self.api.url:
                return st
        except (ValueError, OSError):
            pass
        return {'snapshot': None, 'hashes': {}}

    def _set_state(self, snapshot, registry):
        _atomic_json(self.statefile, {
            'url':self.api.url, 'user_id':self.api.user_id,
            'snapshot':snapshot, 'hashes':_digests(registry)
        })

    def _latest(self):
        paths = self.api.list_backups()
        if not paths:
            return None, {}, None
        registry, envelope = decrypt_registry(self.api.download(paths[0]), self.passphrase)
        return paths[0], registry, envelope

    def sync(self):
        """Merge against last synced version, then create a new immutable snapshot.

        Offline failures and divergent snapshots are errors rather than overwrites.
        Local file backup made before an actual merge/restore; no secrets in cloud.
        """
        if not self._lock.acquire(blocking=False):
            raise CloudError("Đang có một lượt đồng bộ khác.")
        try:
            local = read_local(self.facefile)
            base = self._state()
            latest, remote, envelope = self._latest()
            prior = base.get('snapshot')
            if prior and latest and prior != latest:
                ancestors = envelope.get('ancestors') or []
                if prior not in ancestors and envelope.get('parent') != prior:
                    raise ConflictError(
                        "Phát hiện hai nhánh sao lưu độc lập hoặc bản sao lưu quá cũ. "
                        "Không ghi đè lên Cloud; vui lòng kiểm tra lại các laptop.")
            if prior and not latest:
                raise ConflictError("Cloud không còn bản sao lưu trước đây. Từ chối ghi đè ngoài ý muốn.")
            if not prior and latest:
                # First join: only union disjoint people, never replace same MSSV with different embeddings.
                base_hashes = {}
                # A missing person on both sides means no conflict. A shared same SID with
                # different records gets rejected by the three-way merge.
            else:
                base_hashes = base.get('hashes', {})
            merged = three_way_merge(base_hashes, local, remote)
            # A remote snapshot may have been replaced by a racing upload since listing.
            # Recheck before writing (race still possible; ancestry check on next sync detects it).
            if latest != (self.api.list_backups() or [None])[0]:
                raise ConflictError("Có laptop vừa sao lưu lên Cloud. Hãy nhấn Đồng bộ lại.")
            if merged != local:
                _safe_local_write(self.facefile, merged)
            if latest is None or merged != remote:
                ancestors = ([latest] if latest else []) + (envelope.get('ancestors', []) if envelope else [])
                # Preserve recent ancestry; refuse old branches rather than infer deletions.
                blob = encrypt_registry(merged, self.passphrase, parent=latest, ancestors=ancestors[:300])
                newest = self.api.upload(blob)
            else:
                newest = latest
            self._set_state(newest, merged)
            return {'count': len(merged), 'uploaded': newest != latest,
                    'changed_local': merged != local, 'snapshot': newest}
        finally:
            self._lock.release()

    def restore_latest(self):
        if not self._lock.acquire(blocking=False):
            raise CloudError("Đang có một lượt đồng bộ khác.")
        try:
            newest, remote, _ = self._latest()
            if not newest:
                raise CloudError("Chưa có bản sao lưu nào trên Cloud.")
            _safe_local_write(self.facefile, remote)
            self._set_state(newest, remote)
            return {'count': len(remote), 'snapshot': newest}
        finally:
            self._lock.release()
