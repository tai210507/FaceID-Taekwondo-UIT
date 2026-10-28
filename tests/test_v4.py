import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1] / 'APP_WINDOWS'
sys.path.insert(0, str(ROOT))
from gateway_sync import encrypt_v4,decrypt_v4,GatewaySynchronizer
from gateway_client import Gateway,GatewayError
from registry import (read_registry,write_registry,set_session_key,clear_session_key,
                      encrypted_path,LockedRegistryError)
from cloud_backup import ConflictError

class MockCloud:
    def __init__(self):
        self.version=0
        self.blob=None
        self.put_count=0

class API:
    def __init__(self,server,root,role='manager',uid='test-user'):
        self.cloud=server
        self.cfg={'url':'https://test.supabase.co'}
        self.uid=uid
        self.is_manager=role=='manager'
        self.paired=True
        self.vault_key=bytes(range(32))

    def get_status(self):return {'version':self.cloud.version,'role':'manager' if self.is_manager else 'attendance'}
    def get_snapshot(self):return {'version':self.cloud.version,'ciphertext':self.cloud.blob}
    def put_snapshot(self,blob,expected):
        if not self.is_manager:raise GatewayError('Forbidden')
        if expected != self.cloud.version:raise GatewayError('Cloud version conflict')
        self.cloud.blob=blob
        self.cloud.version+=1
        self.cloud.put_count+=1
        return {'version':self.cloud.version}

class V4Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=Path(self.temp.name)
        self.key=bytes(range(32))
        set_session_key(self.key)

    def tearDown(self):
        clear_session_key()
        self.temp.cleanup()

    def file(self,name):return self.root/name/'data'/'faces.json'
    def manager(self,server,name='a',role='manager',uid='user1'):
        f=self.file(name)
        api=API(server,self.root,role,uid)
        return GatewaySynchronizer(api,f,self.root/name/'data'/'sync_state.json')

    def sample(self,v):return {'12345678':{'name':'Nguyen Van A','features':[[v]*128 for _ in range(5)]}}

    def test_aes_256_roundtrip_and_bad_key(self):
        blob=encrypt_v4(self.sample(.3),self.key)
        self.assertEqual(decrypt_v4(blob,self.key),self.sample(.3))
        with self.assertRaises(Exception):decrypt_v4(blob,os.urandom(32))

    def test_local_registry_is_encrypted_and_requires_session(self):
        path=self.file('a');write_registry(path,self.sample(.2))
        self.assertFalse(path.exists())
        self.assertTrue(encrypted_path(path).exists())
        self.assertNotIn('Nguyen Van A',encrypted_path(path).read_text())
        clear_session_key()
        with self.assertRaises(LockedRegistryError):read_registry(path)

    def test_legacy_plaintext_migrates_after_sync(self):
        cloud=MockCloud();f=self.file('a');f.parent.mkdir(parents=True)
        f.write_text(json.dumps(self.sample(.2)))
        result=self.manager(cloud).sync()
        self.assertTrue(result['uploaded'])
        self.assertFalse(f.exists())
        self.assertTrue(encrypted_path(f).exists())
        self.assertEqual(decrypt_v4(cloud.blob,self.key),self.sample(.2))

    def test_second_laptop_gets_face_from_cloud(self):
        cloud=MockCloud()
        write_registry(self.file('a'),self.sample(.7))
        self.manager(cloud,'a').sync()
        remote=self.manager(cloud,'b',role='attendance',uid='user2')
        result=remote.sync()
        self.assertTrue(result['changed_local'])
        self.assertEqual(read_registry(self.file('b')),self.sample(.7))
        self.assertEqual(cloud.put_count,1)

    def test_attendance_user_cannot_upload_local_changes(self):
        cloud=MockCloud()
        write_registry(self.file('b'),self.sample(.1))
        with self.assertRaises(ConflictError):self.manager(cloud,'b',role='attendance',uid='user2').sync()
        self.assertEqual(cloud.put_count,0)

    def test_changed_face_auto_sync_once(self):
        cloud=MockCloud();m=self.manager(cloud)
        write_registry(self.file('a'),self.sample(.2))
        self.assertTrue(m.sync()['uploaded'])
        self.assertFalse(m.sync()['uploaded'])
        write_registry(self.file('a'),self.sample(.4))
        self.assertTrue(m.sync()['uploaded'])
        self.assertEqual(cloud.version,2)

    def test_conflicts_preserve_local_and_cloud(self):
        cloud=MockCloud()
        write_registry(self.file('a'),self.sample(.1))
        self.manager(cloud,'a').sync()
        b=self.manager(cloud,'b',uid='u2');b.sync()
        write_registry(self.file('a'),self.sample(.2))
        self.manager(cloud,'a').sync()
        write_registry(self.file('b'),self.sample(.3))
        with self.assertRaises(ConflictError):b.sync()
        self.assertEqual(read_registry(self.file('b')),self.sample(.3))
        self.assertEqual(decrypt_v4(cloud.blob,self.key),self.sample(.2))

    def test_old_v3_snapshot_is_rejected_without_destroying_local(self):
        cloud=MockCloud();cloud.version=1
        cloud.blob=json.dumps({'format':'faceid-encrypted-snapshot','version':1})
        write_registry(self.file('a'),self.sample(.2))
        with self.assertRaises(Exception):self.manager(cloud).sync()
        self.assertEqual(read_registry(self.file('a')),self.sample(.2))

    def test_gateway_login_denied_nonmember(self):
        p=self.root/'pc';p.mkdir()
        (p/'cloud_public_config.json').write_text(json.dumps({'url':'https://test.supabase.co',
            'publishable_key':'sb_publishable_'+'a'*32}))
        g=Gateway(p)
        mock_token={'access_token':'fakejwt','refresh_token':'fakerefresh','expires_in':3600}
        with patch.object(g,'_auth_call',return_value=mock_token),patch.object(g,'request',side_effect=GatewayError('Unauthorized')):
            with self.assertRaises(GatewayError):g.login('member@example.com','test')
        self.assertFalse(g.paired)
        self.assertIsNone(g.vault_key)

if __name__=='__main__':unittest.main()
