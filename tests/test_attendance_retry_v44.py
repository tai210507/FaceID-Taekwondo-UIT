"""Authenticated attendance only retries an explicit server-side unacquired lock."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'APP_WINDOWS'))
from gateway_client import Gateway, GatewayError

class AttendanceRetryTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        root=Path(self.tmp.name)
        (root/'cloud_public_config.json').write_text(json.dumps({'url':'https://test.supabase.co','publishable_key':'sb_publishable_'+'q'*32}))
        self.g=Gateway(root)
        self.g.access_token='authorized-token';self.g.expires_at=10**12
        self.g.role='attendance'

    def test_busy_is_retried_and_succeeds(self):
        calls=[]
        def handler(action,**kw):
            calls.append((action,kw))
            if len(calls)<3:raise GatewayError('Sheet busy, try again in a few seconds')
            return {'ok':True,'result':'new','address':'C6'}
        with patch.object(self.g,'request',side_effect=handler),patch('gateway_client.time.sleep') as nap:
            result=self.g.attendance('12345678')
        self.assertEqual(result['address'],'C6')
        self.assertEqual(len(calls),3)
        self.assertEqual(nap.call_count,2)

    def test_timeout_is_not_retried(self):
        with patch.object(self.g,'request',side_effect=GatewayError('Không thể kết nối Supabase sau 1 lần thử')) as req,patch('gateway_client.time.sleep') as nap:
            with self.assertRaises(GatewayError):self.g.attendance('12345678')
        self.assertEqual(req.call_count,1)
        nap.assert_not_called()

    def test_busy_retries_are_bounded(self):
        with patch.object(self.g,'request',side_effect=GatewayError('Sheet busy, try again in a few seconds')) as req,patch('gateway_client.time.sleep') as nap:
            with self.assertRaises(GatewayError):self.g.attendance('12345678')
        self.assertEqual(req.call_count,3)
        self.assertEqual(nap.call_count,2)

    def test_other_errors_not_retried(self):
        with patch.object(self.g,'request',side_effect=GatewayError('Attendance cell not empty; no overwrite: C6')) as req:
            with self.assertRaises(GatewayError):self.g.attendance('12345678')
        self.assertEqual(req.call_count,1)

if __name__=='__main__':unittest.main()
