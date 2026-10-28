"""Offline regression tests for V4.1 manager-only Sheet switching client contract.
Server SQL + Deno still require deployment testing in the owner's Supabase project.
"""
import json
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'APP_WINDOWS'))
from gateway_client import Gateway,GatewayError

class FakeResponse:
    def __init__(self, data, status_code=200):
        self.data=data
        self.status_code=status_code
        self.ok=status_code < 400
    def json(self):return self.data

class SheetSwitchTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        base=Path(self.tmp.name)
        (base/'cloud_public_config.json').write_text(json.dumps({
            'url':'https://test.supabase.co','publishable_key':'sb_publishable_'+'a'*32}))
        self.g=Gateway(base)
        self.g.role='manager'
        self.g.access_token='temporarytesttoken'
        self.g.refresh_token='temporaryrefresh'
        self.g.expires_at=time.time()+3600
    def tearDown(self):self.tmp.cleanup()

    def test_status_updates_dynamic_sheet_without_editing_config_file(self):
        old={'spreadsheet_id':'REPLACE_WITH_YOUR_SHEET_ID','tab':'HKI','version':1}
        new={'spreadsheet_id':'SOME_NEW_SHEET_ID_12345678901234','tab':'HKII','version':2}
        with patch.object(self.g._http,'post',side_effect=[FakeResponse({'ok':True,'role':'manager','user_id':'u','version':0,'sheet':old}),FakeResponse({'ok':True,'role':'manager','user_id':'u','version':0,'sheet':new})]):
            self.g.get_status()
            self.assertEqual(self.g.sheet_config,old)
            self.g.get_status()
            self.assertEqual(self.g.sheet_config,new)
        self.assertFalse((Path(self.tmp.name)/'config.json').exists())

    def test_preview_is_distinct_from_commit_and_sends_expected_version(self):
        new={'spreadsheet_id':'SOME_NEW_SHEET_ID_12345678901234','tab':'HKII','version':2}
        events=[]
        def respond(url, json, **kwargs):
            events.append(json)
            if json['action']=='sheet_preview':
                return FakeResponse({'ok':True,'spreadsheet_id':new['spreadsheet_id'],'tab':'HKII',
                    'expected_version':1,'fingerprint':'a'*64,'people_count':20,
                    'empty_warning':False,'current_sheet':{'spreadsheet_id':'old','tab':'HKI','version':1}})
            return FakeResponse({'ok':True,'sheet':new,'unchanged':False})
        with patch.object(self.g._http,'post',side_effect=respond):
            result=self.g.preview_sheet(new['spreadsheet_id'],new['tab'])
            self.assertIsNone(self.g.sheet_config) # preview must not change the active Sheet
            self.g.switch_sheet(new['spreadsheet_id'],new['tab'],result['expected_version'],result['fingerprint'])
        self.assertEqual([e['action'] for e in events],['sheet_preview','sheet_switch'])
        self.assertEqual(events[1]['expected_version'],1)
        self.assertEqual(events[1]['fingerprint'],'a'*64)
        self.assertEqual(self.g.sheet_config,new)

    def test_failed_switch_preserves_current_sheet(self):
        old={'spreadsheet_id':'REPLACE_WITH_YOUR_SHEET_ID','tab':'HKI','version':1}
        self.g.sheet_config=dict(old)
        with patch.object(self.g._http,'post',return_value=FakeResponse({'ok':False,'error':'Version conflict'},409)):
            with self.assertRaises(GatewayError):self.g.switch_sheet('SOME_NEW_SHEET_ID_12345678901234','HKII',1,'a'*64)
        self.assertEqual(self.g.sheet_config,old)

    def test_server_keeps_role_check_and_cloud_sheet_config_is_only_db_source(self):
        ts=(ROOT/'supabase/functions/faceid-gateway/index.ts').read_text()
        self.assertIn("if(action==='sheet_preview'){\n     manager(user);",ts)
        self.assertIn("if(action==='sheet_switch'){\n     manager(user);",ts)
        self.assertIn('const setting=target||await currentSheet();',ts)
        self.assertNotIn("const spreadsheet=requireText(env('SHEET_ID')",ts)
        self.assertIn('p_expected:expected,p_spreadsheet_id:spreadsheet_id,p_tab:tab,p_actor:user.id',ts)

if __name__=='__main__':unittest.main()
