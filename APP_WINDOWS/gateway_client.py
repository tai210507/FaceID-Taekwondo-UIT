"""Supabase Auth login + authenticated Edge Function client.

Only a PUBLIC Supabase URL and publishable API key ship with the application.
Passwords, refresh/access tokens and the Face ID data encryption key exist only
in process memory for the logged-in session.
"""
from __future__ import annotations
import json
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlparse
import requests

class GatewayError(RuntimeError):
    pass

class Gateway:
    def __init__(self, root):
        self.root = Path(root)
        cfg_path = self.root / 'cloud_public_config.json'
        try:
            self.cfg = json.loads(cfg_path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            self.cfg = {}
        self.lock = threading.RLock()
        self.access_token = None
        self.refresh_token = None
        self.expires_at = 0.0
        self.role = None
        self.email = None
        self.uid = None
        self.vault_key = None
        self.sheet_config = None  # Cloud is the only source of truth for the destination.
        self._http = requests.Session()  # Reuse connections and TLS handshakes.
        self._login_bootstrap = None

    def _base(self):
        url = str(self.cfg.get('url') or '').strip().rstrip('/')
        parsed = urlparse(url)
        if parsed.scheme != 'https' or not re.fullmatch(r'[a-z0-9-]+\.supabase\.co', parsed.hostname or '') or parsed.path or parsed.query or parsed.fragment:
            raise GatewayError('Cần cấu hình URL Supabase công khai trước khi phát hành app.')
        return url

    def _apikey(self):
        key = str(self.cfg.get('publishable_key') or '').strip()
        if not key.startswith('sb_publishable_') or len(key) < 25:
            raise GatewayError('Chưa có Publishable Key trong cloud_public_config.json.')
        return key

    def _headers(self):
        return {'Content-Type': 'application/json', 'apikey': self._apikey()}

    @property
    def paired(self):
        # Old GUI compatibility. No machine pairing needed: each session must be signed in.
        return bool(self.access_token and self.role in ('manager', 'attendance'))

    @property
    def is_manager(self):
        return self.paired and self.role == 'manager'

    def logout(self):
        with self.lock:
            self.access_token = self.refresh_token = self.role = self.email = self.uid = self.vault_key = None
            self.expires_at = 0.0
            self.sheet_config = None
            self._login_bootstrap = None

    def take_login_bootstrap(self):
        with self.lock:
            value = self._login_bootstrap
            self._login_bootstrap = None
            return value

    @staticmethod
    def _notify(progress, message):
        if progress is not None:
            try: progress(message)
            except Exception: pass  # Status text must never break authentication.

    def _post(self, url, headers, payload, *, readonly=False, progress=None):
        """Bounded retries only for login or non-mutating requests.

        Never automatically repeat a write (face_put / attendance / person_add /
        sheet_switch): an HTTP timeout does NOT imply the server didn't commit.
        """
        tries = 2 if readonly else 1
        for attempt in range(tries):
            try:
                response = self._http.post(url, headers=headers, json=payload,
                                           timeout=(5, 24 if readonly else 32))
                # Edge cold starts and transient upstream failures can be retried
                # on reads only; credential errors and rate limiting are not retried.
                if readonly and response.status_code in (500, 502, 503, 504) and attempt + 1 < tries:
                    self._notify(progress, 'Cloud đang bận, tự kết nối lại (lần 2/2)...')
                    time.sleep(0.8)
                    continue
                return response
            except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as exc:
                if attempt + 1 >= tries:
                    raise GatewayError(
                        'Không thể kết nối Supabase sau '+str(tries)+' lần thử ('+
                        type(exc).__name__+'). Kiểm tra Internet hoặc trạng thái dự án Cloud.'
                    ) from exc
                self._notify(progress, 'Mạng chập chờn, đang thử kết nối lại (lần 2/2)...')
                time.sleep(0.8)
            except requests.RequestException as exc:
                raise GatewayError('Lỗi kết nối Cloud: '+type(exc).__name__) from exc
        raise GatewayError('Không thể kết nối Cloud.')

    def _cached_version(self):
        """Hint only. Server still authenticates and checks its own current version."""
        try:
            data = json.loads((self.root / 'data' / 'gateway_sync_state.json').read_text(encoding='utf-8'))
            v = data.get('version')
            if (str(data.get('url', '')).rstrip('/') == self._base()
                    and type(v) is int and 0 <= v < 2**53):
                return v
        except (OSError, ValueError, TypeError, GatewayError):
            pass
        return None

    def _auth_call(self, path, payload, progress=None):
        r = self._post(self._base() + '/auth/v1/' + path, self._headers(),
                       payload, readonly=True, progress=progress)
        try:
            info = r.json()
        except ValueError:
            raise GatewayError('Supabase Auth trả về dữ liệu không hợp lệ (HTTP '+str(r.status_code)+').')
        if not r.ok:
            msg = str(info.get('msg') or info.get('error_description') or info.get('message') or 'Đăng nhập không thành công')
            if r.status_code == 429:
                msg = 'Đăng nhập quá nhiều lần. Vui lòng thử lại sau, không bấm liên tục.'
            raise GatewayError(msg)
        return info

    def login(self, email, password, progress=None):
        with self.lock:
            self.logout()
            if '@' not in email or not password:
                raise GatewayError('Nhập email và mật khẩu tài khoản đã được cấp.')
            self._notify(progress, 'Đang xác thực tài khoản Supabase...')
            info = self._auth_call('token?grant_type=password', {'email':email.strip(), 'password':password}, progress=progress)
            self.access_token = info.get('access_token')
            self.refresh_token = info.get('refresh_token')
            self.expires_at = time.time() + max(60, int(info.get('expires_in',3600))) - 80
            if not self.access_token or not self.refresh_token:
                self.logout(); raise GatewayError('Không nhận được phiên đăng nhập.')
            try:
                # A V4.2 server returns authorization + current Face ID snapshot
                # + encryption key in a single authenticated call. A V4.1 server
                # still works, but will take the older, slower request path.
                self._notify(progress, 'Đã xác thực. Đang kiểm tra phiên bản Face ID trên Cloud...')
                known = self._cached_version()
                try:
                    status = self.request('bootstrap', _progress=progress, **({'known_version':known} if known is not None else {}))
                except GatewayError as exc:
                    if 'Unknown action' not in str(exc):
                        raise
                    status = self.request('status', _progress=progress)
                    status['key'] = self.request('vault_key', _progress=progress)['key']
                self.role = status['role']
                self.uid = status['user_id']
                self.email = email.strip()
                import base64
                key = base64.b64decode(status['key'], validate=True)
                if len(key) != 32: raise GatewayError('Khóa mã hóa trên server không hợp lệ.')
                self.vault_key = key
                # First synchronizer pass can use this consistent snapshot;
                # uploads still use the server's version compare-and-swap.
                if 'ciphertext' in status or status.get('snapshot_unchanged'):
                    self._login_bootstrap = status
                return status
            except Exception:
                self.logout()
                raise

    def _refresh(self):
        if time.time() < self.expires_at: return
        if not self.refresh_token: raise GatewayError('Phiên đăng nhập đã hết hạn. Đăng nhập lại.')
        try:
            info = self._auth_call('token?grant_type=refresh_token', {'refresh_token':self.refresh_token})
        except GatewayError:
            # A failed refresh means the existing session may no longer be trusted.
            self.logout()
            raise GatewayError('Phiên đăng nhập không còn hợp lệ hoặc mất kết nối. Vui lòng đăng nhập lại.')
        self.access_token = info['access_token']
        self.refresh_token = info['refresh_token']
        self.expires_at = time.time() + max(60,int(info.get('expires_in',3600))) - 80

    def request(self, action, _progress=None, **args):
        with self.lock:
            if not self.access_token: raise GatewayError('Bạn cần đăng nhập để sử dụng ứng dụng.')
            self._refresh()
            headers = {**self._headers(), 'Authorization':'Bearer '+self.access_token}
            # Mutating actions never retry implicitly: request timeout may mean
            # the server already committed an update. "bootstrap" is read-only.
            safe_read = action in ('bootstrap', 'status', 'face_get', 'vault_key',
                                   'sheet_check', 'sheet_preview', 'person_plan')
            response = self._post(self._base() + '/functions/v1/faceid-gateway',
                                  headers, {'action':action, **args},
                                  readonly=safe_read, progress=_progress)
            try:
                info = response.json()
            except ValueError:
                raise GatewayError('Cloud trả về dữ liệu không phải JSON (HTTP '+str(response.status_code)+').')
            if not response.ok or not info.get('ok'):
                if response.status_code in (401,403):
                    self.role = None
                if response.status_code == 429:
                    raise GatewayError('Cloud đang giới hạn yêu cầu (HTTP 429). Vui lòng thử lại sau.')
                raise GatewayError(str(info.get('error') or info.get('message') or 'HTTP '+str(response.status_code)))
            sheet = info.get('sheet')
            if isinstance(sheet, dict) and all(x in sheet for x in ('spreadsheet_id','tab','version')):
                self.sheet_config = dict(sheet)
            return info

    def get_status(self): return self.request('status')
    def get_snapshot(self): return self.request('face_get')
    def put_snapshot(self, ciphertext, expected):
        return self.request('face_put', ciphertext=ciphertext, expected_version=expected)
    def sheet_check(self): return self.request('sheet_check')
    def preview_sheet(self, spreadsheet_id, tab):
        return self.request('sheet_preview', spreadsheet_id=spreadsheet_id, tab=tab)
    def switch_sheet(self, spreadsheet_id, tab, expected_version, fingerprint):
        return self.request('sheet_switch', spreadsheet_id=spreadsheet_id, tab=tab,
                            expected_version=int(expected_version), fingerprint=fingerprint)
    def attendance(self, sid):
        # HTTP 423 means the server refused the lock BEFORE touching the Sheet.
        # Safe to retry with a small bounded delay across two laptops. Do not
        # retry connection timeouts or ambiguous failures: the write may have
        # already succeeded and must be checked before another attempt.
        for attempt in range(3):
            try:
                return self.request('attendance', student_id=str(sid))
            except GatewayError as exc:
                if str(exc) != 'Sheet busy, try again in a few seconds' or attempt == 2:
                    raise
                time.sleep((0.4, 0.8)[attempt])

    def plan_person(self,sid,name): return self.request('person_plan',student_id=str(sid),name=name)
    def add_person(self,sid,name,row): return self.request('person_add',student_id=str(sid),name=name,expected_row=row)

class GatewaySheetService:
    """Bridge for GUI. Sheets credentials are never shipped to laptops."""
    def __init__(self,cfg,root,gateway=None):
        self.cfg=cfg
        self.gateway=gateway or Gateway(root)
        self.worksheet=None
        self.selected_date=None
        self.date_column=None

    def connect(self):
        x=self.gateway.sheet_check()
        self.worksheet=type('RemoteSheet',(),{'title':x['tab']})()
        return self.worksheet

    def ensure_date(self,today):
        self.selected_date=today
        self.date_column=1
        return 1,False

    def mark(self,sid,name,today):
        result=self.gateway.attendance(sid)
        return result['result'],result['address']

    def plan_new_person(self,sid,name):
        data=self.gateway.plan_person(sid,name)
        return data['state'],data['row']

    def sync_new_person(self,sid,name,expected_row=None,expected_state=None):
        data=self.gateway.add_person(sid,name,expected_row)
        return data['state'],data['row']
