"""Smoke tests for the Python bridge exposed to the React desktop UI."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'APP_WINDOWS'))
from gui_app import FaceAttendanceApp

class UIBridgeTests(unittest.TestCase):
    def setUp(self):
        self.app=FaceAttendanceApp()

    def tearDown(self):
        self.app.close_window()

    def test_initial_state_does_not_require_a_display(self):
        state=self.app.get_state()
        self.assertFalse(state['authenticated'])
        self.assertIsNone(state['cameraMode'])
        self.assertIsInstance(state['people'],list)

    def test_event_cursor_returns_only_new_events(self):
        self.app.log('bridge smoke test')
        events=self.app.poll_events(0)
        self.assertEqual(events[-1]['type'],'log')
        self.assertEqual(events[-1]['data'][0]['message'],'bridge smoke test')
        self.assertEqual(self.app.poll_events(events[-1]['id']),[])

if __name__=='__main__':unittest.main()
