"""GUI smoke tests: require an available display (use xvfb-run on Linux)."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'APP_WINDOWS'))
import tkinter as tk
from adaptive_ui import fit_geometry

class UIResponsiveTests(unittest.TestCase):
    def setUp(self):
        try:
            from gui_app import FaceAttendanceApp
            self.app=FaceAttendanceApp()
            self.app.deiconify()
            self.app.update()
        except tk.TclError as exc:
            self.skipTest('GUI display unavailable: '+str(exc))
    def tearDown(self):
        if hasattr(self,'app'):
            try:self.app.destroy()
            except tk.TclError:pass
    def test_wide_and_narrow_layout_and_scroll(self):
        for width,height in ((650,500),(765,560),(1000,600),(1300,700)):
            self.app.geometry(f'{width}x{height}+0+0')
            self.app.update()
            self.app._relayout(width)
            self.app.update()
            self.assertEqual(self.app._responsive_mode[0],
                'single' if width<1180 else 'double')
            self.assertGreater(self.app.left_panel.winfo_width(),300)
            self.assertGreater(self.app.page_scroller.canvas.winfo_width(),300)
            region=str(self.app.page_scroller.canvas.cget('scrollregion')).split()
            self.assertEqual(len(region),4)
            self.assertGreater(int(float(region[-1])),700)
    def test_modal_geometry_within_screen(self):
        from login_dialog import LoginDialog
        dialog=LoginDialog(self.app)
        dialog.update()
        self.assertLessEqual(dialog.winfo_height(),dialog.winfo_screenheight())
        self.assertLessEqual(dialog.winfo_width(),dialog.winfo_screenwidth())
        dialog.grab_release(); dialog.destroy()
    def test_header_renders_compact_without_canvas_error(self):
        self.app.geometry('650x500+0+0')
        self.app.update()
        self.app._relayout(650)
        self.app.update()
        self.assertGreater(self.app.header.find_all().__len__(),2)

if __name__=='__main__':unittest.main()
