"""Offline test: secure login bootstraps the first Face ID sync with two HTTP calls."""
import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'APP_WINDOWS'))
from gateway_client import Gateway, GatewayError
from gateway_sync import GatewaySynchronizer
from registry import set_session_key,clear_session_key,write_registry,read_registry

class FakeResponse:
    def __init__(self,data,status=200):
        self.ok=status<400
        self.status_code=status
        self.data=data
    def json(self):return self.data

class LoginSpeedTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.dir=Path(self.temp.name)
        (self.dir/'cloud_public_config.json').write_text(json.dumps({
            'url':'https://test.supabase.co', 'publishable_key':'sb_publishable_'+'q'*32}))
        self.g=Gateway(self.dir)
        self.key=bytes(range(32))
    def tearDown(self):
        clear_session_key()
        self.temp.cleanup()
    def respond(self,url, json, **_kwargs):
        if '/auth/v1/' in url:
            return FakeResponse({'access_token':'test-token','refresh_token':'test-refresh','expires_in':3600})
        if json['action']=='bootstrap':
            return FakeResponse({'ok':True,'user_id':'test-user','role':'manager',
                'version':0,'ciphertext':None,'updated_at':None,
                'key':base64.b64encode(self.key).decode(),
                'sheet':{'spreadsheet_id':'REPLACE_WITH_YOUR_SHEET_ID','tab':'HKI','version':1}})
        raise AssertionError('Unexpected third HTTP call: '+str(json))
    def test_first_login_and_sync_only_two_calls(self):
        calls=[]
        def call(url,**kw):
            calls.append(url)
            return self.respond(url,**kw)
        with patch.object(self.g._http,'post',side_effect=call):
            status=self.g.login('manager@example.com','pass')
            self.assertTrue(self.g.paired)
            self.assertEqual(status['role'],'manager')
            self.assertEqual(self.g.vault_key,self.key)
            set_session_key(self.g.vault_key)
            sync=GatewaySynchronizer(self.g,self.dir/'data/faces.json',self.dir/'data/sync.json')
            result=sync.sync()
        self.assertEqual(result['count'],0)
        self.assertFalse(result['uploaded'])
        self.assertEqual(len(calls),2)
        self.assertIsNone(self.g.take_login_bootstrap())
        self.assertEqual(self.g.sheet_config['tab'],'HKI')
    def test_bad_role_stops_before_local_read(self):
        def call(url, json,**_kwargs):
            if '/auth/v1/' in url: return FakeResponse({'access_token':'token','refresh_token':'refresh','expires_in':3600})
            return FakeResponse({'ok':False,'error':'Tài khoản chưa được cấp quyền'},403)
        with patch.object(self.g._http,'post',side_effect=call):
            with self.assertRaises(GatewayError):self.g.login('other@example.com','pass')
        self.assertFalse(self.g.paired)
        self.assertIsNone(self.g.vault_key)
    def test_old_gateway_fallback_still_authenticates(self):
        calls=[]
        def call(url,json,**kwargs):
            if '/auth/v1/' in url:return FakeResponse({'access_token':'token','refresh_token':'refresh','expires_in':3600})
            action=json['action']; calls.append(action)
            if action=='bootstrap':return FakeResponse({'ok':False,'error':'Unknown action'},404)
            if action=='status':return FakeResponse({'ok':True,'user_id':'test-user','role':'manager','version':0,
                        'sheet':{'spreadsheet_id':'id','tab':'HKI','version':1}})
            if action=='vault_key':return FakeResponse({'ok':True,'key':base64.b64encode(self.key).decode()})
            if action=='face_get':return FakeResponse({'ok':True,'version':0,'ciphertext':None})
            raise AssertionError(action)
        with patch.object(self.g._http,'post',side_effect=call):
            self.g.login('manager@example.com','pass')
            set_session_key(self.g.vault_key)
            manager=GatewaySynchronizer(self.g,self.dir/'data/faces.json',self.dir/'data/state.json')
            self.assertEqual(manager.sync()['count'],0)
        self.assertEqual(calls,['bootstrap','status','vault_key','status','face_get'])

if __name__=='__main__':unittest.main()
