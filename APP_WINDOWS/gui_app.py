"""Minimal face attendance app: just Face ID registration and Google Sheets marking."""
from __future__ import annotations

import json
import queue
import shutil
import sys
import threading
import time
import traceback
import webbrowser
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from rounded_ui import RoundedButton, RoundedPanel, RoundedEntry, RoundedTabs, BrandHeader
from adaptive_ui import fit_geometry, ScrollableFrame

from registry import read_registry, write_registry, upsert_person, delete_person, clear_session_key
from gateway_client import Gateway, GatewaySheetService, GatewayError
from gateway_sync import GatewaySynchronizer
SheetService = GatewaySheetService
SheetError = GatewayError
from matrix_sheet import col_label

APP_ROOT = (Path(sys.executable).resolve().parent if getattr(sys, "frozen", False)
            else Path(__file__).resolve().parent)
CONFIG_FILE = APP_ROOT / "config.json"
DATA_FILE = APP_ROOT / "data" / "faces.json"
MODELS = APP_ROOT / "models"
ASSET_ROOT = APP_ROOT / "assets"

DEFAULTS = {
    "spreadsheet_id": "REPLACE_WITH_YOUR_SHEET_ID",
    "worksheet_name": "HKI", "name_column": "A", "student_id_column": "B",
    "name_start_row": 6, "date_header_row": 5, "date_start_column": "C",
    "day_only_month": "", "auto_create_date": True, "camera_index": 0,
    "recognition_threshold": 0.5, "second_best_margin": 0.05,
    "frames_required": 4, "timezone": "Asia/Ho_Chi_Minh",
    "ai_fps": 8, "preview_fps": 10, "preview_width": 560
}


def get_config():
    cfg = DEFAULTS.copy()
    if CONFIG_FILE.exists():
        with CONFIG_FILE.open(encoding="utf-8") as fp:
            cfg.update(json.load(fp))
    return cfg


def now_local(cfg):
    return datetime.now(ZoneInfo(cfg.get("timezone", "Asia/Ho_Chi_Minh")))


def save_config(cfg):
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")


class FaceAttendanceApp(tk.Tk):
    BG, CARD, DARK, BLUE, GREEN, MUTED, BORDER = (
        "#edf6fb", "#ffffff", "#092f61", "#0868e9", "#078653", "#647a9e", "#d4e6f5"
    )
    CYAN = "#12c6d9"
    NAVY = "#071e36"
    PANEL = "#f6fbff"

    def __init__(self):
        super().__init__()
        self.withdraw()  # MANDATORY authentication gate before the main window is displayed
        self.cfg = get_config()
        self.cfg["auto_create_date"] = True
        self.title("Face ID | Điểm danh tập luyện")
        fit_geometry(self, 1480, 900, min_width=630, min_height=460)
        self._responsive_mode = None
        self._resize_job = None
        self._preview_width_safe = 560
        self._preview_height_safe = 330
        self._idle_image_source = None
        self.configure(bg=self.BG)
        self.protocol("WM_DELETE_WINDOW", self.close_window)

        self.ui_messages = queue.Queue()
        self.frame_messages = queue.Queue(maxsize=1)
        self.mark_requests = queue.Queue()
        self.stop_event = threading.Event()
        self.capture_request = threading.Event()
        self.vision_thread = None
        self.writer_thread = None
        self.camera_mode = None
        self.lock = threading.Lock()
        self.checked = set()
        self.pending = set()
        self.retry_after = {}
        self.cam_photo = None
        self.idle_photo = None
        self.header_photo = None
        self.brand_logo_photo = None
        self.active_date = None
        self.is_closing = False
        self.sheet_sync_busy = False
        self.cloud_manager = None
        self.cloud_auto = True
        self.gateway = Gateway(APP_ROOT)
        self.facefile = DATA_FILE
        self.sync_statefile = APP_ROOT / 'data' / 'gateway_sync_state.json'
        self._cloud_busy = False
        self._last_cloud_version = None
        self._last_sheet_ui = None
        self._login_open = False
        try:
            self.iconbitmap(str(ASSET_ROOT / "taekwondo_uit_logo.ico"))
        except (tk.TclError, OSError):
            pass
        self._make_style()
        self._make_window()
        self.refresh_people()
        self.after(80, self._poll_events)
        self._update_clock()
        self.log("Sẵn sàng. Chọn 'Bắt đầu điểm danh' hoặc thêm Face ID mới.")
        self.refresh_permissions()
        self.after(200, self.show_login)

    def _make_style(self):
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure("Treeview", font=("Segoe UI", 10), rowheight=34,
                        background="#ffffff", fieldbackground="#ffffff",
                        foreground="#13375d", borderwidth=0)
        style.configure("Treeview.Heading", background="#eaf4ff", foreground="#073d7b",
                        font=("Segoe UI", 10, "bold"), padding=9, borderwidth=0)
        style.map("Treeview", background=[("selected", "#d8f6ff")],
                  foreground=[("selected", "#074a7c")])
        style.configure("TLabel", background=self.CARD, foreground=self.DARK,
                        font=("Segoe UI", 10))
        style.configure("Hint.TLabel", background=self.CARD, foreground=self.MUTED,
                        font=("Segoe UI", 9))
        style.configure("TEntry", padding=7)

    def _section_heading(self, parent, title, icon, right_note=""):
        row = tk.Frame(parent, bg=self.CARD)
        row.pack(fill="x", padx=5, pady=(6, 12))
        tk.Label(row, text=icon, font=("Segoe UI Symbol", 17), bg=self.CARD,
                 fg="#0860a5").pack(side="left", padx=(0, 9))
        tk.Label(row, text=title, font=("Segoe UI", 12, "bold"),
                 bg=self.CARD, fg="#07356a").pack(side="left")
        if right_note:
            tk.Label(row, text=right_note, font=("Segoe UI", 10),
                     fg=self.GREEN, bg=self.CARD).pack(side="right",padx=4)
        return row

    def _btn(self, parent, text, command, kind="secondary", width=145, height=45, bg=None):
        return RoundedButton(parent, text=text, command=command, kind=kind,
                             width=width, height=height, surface_bg=bg or self.CARD)

    def _make_window(self):
        from PIL import Image, ImageTk, ImageOps
        # Scroll the whole app when the usable screen area is small. The header,
        # camera and forms remain accessible even on 1366x768 @ 150% DPI.
        self.page_scroller = ScrollableFrame(self, bg=self.BG)
        self.page_scroller.pack(fill='both', expand=True)
        self.page = self.page_scroller.content
        self.header = BrandHeader(self.page, ASSET_ROOT / 'logo_round.png', height=132)
        self.header.pack(fill='x', padx=10, pady=(10, 0))
        layout = tk.Frame(self.page, bg=self.BG)
        layout.pack(fill='both', expand=True, padx=12, pady=12)
        self.main_layout = layout
        layout.columnconfigure(0, weight=51)
        layout.columnconfigure(1, weight=49)
        layout.rowconfigure(0, weight=1, minsize=755)

        left_panel = RoundedPanel(layout, bg=self.CARD, surface_bg=self.BG,
                                  radius=19, pad=13, border=self.BORDER)
        left_panel.grid(row=0,column=0,sticky='nsew',padx=(0,7))
        self.left_panel = left_panel
        left_outer=left_panel.inner
        self._section_heading(left_outer, 'CAMERA ĐIỂM DANH', '◉', '●  Camera sẵn sàng')
        video_panel = RoundedPanel(left_outer, bg=self.NAVY, surface_bg=self.CARD,
                                   radius=15,pad=3,border='#144b79',height=345)
        video_panel.pack(fill='x',padx=0)
        self.video_panel = video_panel
        self.camera_label=tk.Label(video_panel.inner,bg=self.NAVY,fg='#ecf8ff',
                                   text='Camera đang tắt',font=('Segoe UI',14),
                                   justify='center',compound='center',borderwidth=0)
        self.camera_label.pack(fill='both',expand=True)
        idlefile=ASSET_ROOT/'camera_idle.png'
        if idlefile.exists():
            image=Image.open(idlefile).convert('RGB')
            self._idle_image_source=image
            resized=ImageOps.contain(image,(660,310),method=Image.Resampling.LANCZOS)
            self.idle_photo=ImageTk.PhotoImage(resized)
        self._show_idle_preview()
        buttons=tk.Frame(left_outer,bg=self.CARD)
        buttons.pack(fill='x',pady=(13,6))
        self.camera_buttons = buttons
        for i,weight in enumerate((4,3,3)):
            buttons.columnconfigure(i,weight=weight,uniform='controls')
        self.start_btn=self._btn(buttons,'▶  Bắt đầu điểm danh',self.start_attendance,
                                 kind='primary',width=215,height=49)
        self.start_btn.grid(row=0,column=0,sticky='ew',padx=(0,4))
        self.stop_btn=self._btn(buttons,'■  Dừng camera',self.stop_camera,height=49,width=160)
        self.stop_btn.grid(row=0,column=1,sticky='ew',padx=4)
        self.stop_btn.config(state='disabled')
        self.snap_btn=self._btn(buttons,'◉  Chụp mẫu (0/5)',self.capture_face,height=49,width=170)
        self.snap_btn.grid(row=0,column=2,sticky='ew',padx=(4,0))
        self.snap_btn.config(state='disabled')
        strip_panel=RoundedPanel(left_outer,bg='#edf8ff',surface_bg=self.CARD,
                                 radius=12,pad=3,border='#d7eaf8',height=46)
        strip_panel.pack(fill='x',pady=(0,12))
        strip=strip_panel.inner
        self.sheet_label=tk.Label(strip,text='▦  Google Sheet: chưa kết nối',
                            font=('Segoe UI',10,'bold'),bg='#edf8ff',fg='#165181',anchor='w')
        self.sheet_label.pack(side='left',fill='x',expand=True,padx=10)
        self.state_label=tk.Label(strip,text='●  Sẵn sàng',bg='#edf8ff',
                                 fg=self.GREEN,font=('Segoe UI',10,'bold'))
        self.state_label.pack(side='right',padx=10)

        log_panel=RoundedPanel(left_outer,bg=self.CARD,surface_bg=self.CARD,
                                radius=16,pad=6,border='#dbe9f8',height=150)
        log_panel.pack(fill='both',expand=True)
        self.log_panel = log_panel
        loginner=log_panel.inner
        loghead=tk.Frame(loginner,bg=self.CARD)
        loghead.pack(fill='x',pady=(3,6))
        tk.Label(loghead,text='▤  NHẬT KÝ HOẠT ĐỘNG',fg=self.DARK,
                bg=self.CARD,font=('Segoe UI',11,'bold')).pack(side='left')
        self._btn(loghead,'Mở Google Sheet',self.open_google_sheet,kind='sheets',
                  width=152,height=37).pack(side='right')
        self.logbox=tk.Text(loginner,height=5,font=('Consolas',9),bg='#f4f9ff',
                fg='#1a4776',wrap='word',borderwidth=0,padx=12,pady=8,
                state='disabled',selectbackground='#c4f2ff')
        self.logbox.pack(fill='both',expand=True)

        right_panel=RoundedPanel(layout,bg=self.CARD,surface_bg=self.BG,
                                radius=19,pad=10,border=self.BORDER)
        right_panel.grid(row=0,column=1,sticky='nsew',padx=(7,0))
        self.right_panel = right_panel
        self.tabs=RoundedTabs(right_panel.inner,bg=self.CARD)
        self.tabs.pack(fill='both',expand=True)
        enroll=tk.Frame(self.tabs.body,bg=self.CARD)
        options=tk.Frame(self.tabs.body,bg=self.CARD)
        self.tabs.add(enroll,text='◉  Face ID')
        self.tabs.add(options,text='▦  Google Sheets')
        self._make_enroll(enroll)
        self._make_settings(options)
        self.page_scroller.canvas.bind('<Configure>', self._on_viewport_resize, add='+')
        self.bind('<Configure>', self._root_resized, add='+')
        self.after_idle(lambda: self._relayout(self.winfo_width()))

    def _root_resized(self, event):
        if event.widget is self and event.width > 1:
            self._schedule_relayout(event.width)

    def _on_viewport_resize(self, event):
        if event.width > 1:
            self._schedule_relayout(event.width)

    def _schedule_relayout(self, width):
        if self._resize_job is not None:
            self.after_cancel(self._resize_job)
        self._resize_job = self.after(90, lambda: self._relayout(width))

    def _relayout(self, width):
        self._resize_job = None
        # Layout thresholds are measured in Tk logical pixels (DPI-aware).
        narrow = width < 1180
        very_narrow = width < 790
        dpi_factor=max(1.0,min(2.0, float(self.tk.call('tk','scaling')) / (96/72)))
        mode = ('single' if narrow else 'double', very_narrow, width<720)
        self._preview_width_safe = max(280, min(760, width-85 if narrow else int(width*.52)-65))
        self._preview_height_safe = round((290 if very_narrow else (325 if narrow else 345))*min(dpi_factor,1.35))-26
        self.header.configure(height=round((100 if narrow else 132)*min(dpi_factor,1.3)))
        self.video_panel.configure(height=round((290 if very_narrow else (325 if narrow else 345))*min(dpi_factor,1.35)))
        self.form_panel.configure(height=round(334*dpi_factor))
        self.list_panel.configure(height=round(225*dpi_factor))
        self.log_panel.configure(height=round(150*dpi_factor))
        if self._idle_image_source is not None and not self.camera_mode:
            from PIL import Image, ImageTk, ImageOps
            source=self._idle_image_source
            resized=ImageOps.contain(source,
                (self._preview_width_safe,max(100,self._preview_height_safe)),
                method=Image.Resampling.LANCZOS)
            self.idle_photo=ImageTk.PhotoImage(resized)
            self._show_idle_preview()
        if self._responsive_mode == mode:
            return
        self._responsive_mode = mode
        lay = self.main_layout
        self.left_panel.grid_forget()
        self.right_panel.grid_forget()
        if narrow:
            lay.columnconfigure(0, weight=1)
            lay.columnconfigure(1, weight=0)
            lay.rowconfigure(0, weight=1, minsize=round((675 if very_narrow else 710)*dpi_factor))
            lay.rowconfigure(1, weight=1, minsize=round((725 if very_narrow else 710)*dpi_factor))
            self.left_panel.grid(row=0,column=0,sticky='nsew',padx=0,pady=(0,10))
            self.right_panel.grid(row=1,column=0,sticky='nsew',padx=0)
        else:
            lay.columnconfigure(0, weight=51)
            lay.columnconfigure(1, weight=49)
            lay.rowconfigure(0, weight=1, minsize=round(755*dpi_factor))
            lay.rowconfigure(1, weight=0, minsize=0)
            self.left_panel.grid(row=0,column=0,sticky='nsew',padx=(0,7))
            self.right_panel.grid(row=0,column=1,sticky='nsew',padx=(7,0))
        # Compact buttons must wrap instead of clipping against the panel edge.
        for b in (self.start_btn,self.stop_btn,self.snap_btn):
            b.grid_forget()
        if very_narrow:
            self.start_btn.grid(row=0,column=0,columnspan=3,sticky='ew',pady=(0,5))
            self.stop_btn.grid(row=1,column=0,columnspan=2,sticky='ew',padx=(0,4))
            self.snap_btn.grid(row=1,column=2,sticky='ew',padx=(4,0))
        else:
            self.start_btn.grid(row=0,column=0,sticky='ew',padx=(0,4))
            self.stop_btn.grid(row=0,column=1,sticky='ew',padx=4)
            self.snap_btn.grid(row=0,column=2,sticky='ew',padx=(4,0))
        for btn in (self.register_btn,self.sync_btn):
            btn.grid_forget()
        if width < 720:
            self.register_btn.grid(row=0,column=0,columnspan=2,sticky='ew',pady=(0,5))
            self.sync_btn.grid(row=1,column=0,columnspan=2,sticky='ew')
        else:
            self.register_btn.grid(row=0,column=0,sticky='ew',padx=(0,4))
            self.sync_btn.grid(row=0,column=1,sticky='ew',padx=(4,0))
        self.people_heading.pack_forget()
        self.people_search.pack_forget()
        if width < 720:
            self.people_heading.pack(anchor='w')
            self.people_search.pack(fill='x',padx=0,pady=(4,0))
        else:
            self.people_heading.pack(side='left')
            self.people_search.pack(side='right',fill='x',padx=(10,0))
        self.test_sheet_btn.pack_forget()
        self.models_btn.pack_forget()
        if width < 720:
            self.test_sheet_btn.pack(fill='x',pady=(0,6))
            self.models_btn.pack(fill='x')
        else:
            self.test_sheet_btn.pack(side='left',padx=(0,8))
            self.models_btn.pack(side='left')
        self.page_scroller.canvas.configure(scrollregion=self.page_scroller.canvas.bbox('all'))

    def _show_idle_preview(self):
        self.camera_label.config(image=self.idle_photo if self.idle_photo else '',
                                 text="\n\n\n\nCamera sẵn sàng\nNhấn 'Bắt đầu điểm danh' để nhận diện")

    def _make_enroll(self, frame):
        form_panel=RoundedPanel(frame,bg=self.CARD,surface_bg=self.CARD,
                      radius=15,pad=13,border='#d6e8f6',height=334)
        form_panel.pack(fill='x',padx=5,pady=(8,8))
        self.form_panel = form_panel
        form=form_panel.inner
        self._section_heading(form,'THÊM / CẬP NHẬT FACE ID','♙')
        tk.Label(form,text='Mã người tập / MSSV',fg='#123a74',bg=self.CARD,
            font=('Segoe UI',10,'bold')).pack(anchor='w',padx=3)
        self.id_var=tk.StringVar()
        RoundedEntry(form,textvariable=self.id_var,height=43,surface_bg=self.CARD).pack(fill='x',pady=(4,8))
        tk.Label(form,text='Họ tên (giống như trong Sheet)',fg='#123a74',bg=self.CARD,
            font=('Segoe UI',10,'bold')).pack(anchor='w',padx=3)
        self.name_var=tk.StringVar()
        RoundedEntry(form,textvariable=self.name_var,height=43,surface_bg=self.CARD).pack(fill='x',pady=(4,7))
        self.consent_var=tk.BooleanVar(value=False)
        tk.Checkbutton(form,text='Người đăng ký đã đồng ý lưu mẫu khuôn mặt',
                       variable=self.consent_var,fg='#143d75',bg=self.CARD,
                       activebackground=self.CARD,selectcolor='#edf8ff',
                       font=('Segoe UI',9),borderwidth=0).pack(anchor='w',pady=(0,8))
        actions=tk.Frame(form,bg=self.CARD)
        actions.pack(fill='x')
        self.form_actions = actions
        actions.columnconfigure(0,weight=1,uniform='enrollbtn')
        actions.columnconfigure(1,weight=1,uniform='enrollbtn')
        self.register_btn=self._btn(actions,'◎  Đăng ký Face ID (5 mẫu)',self.start_registration,
                                    kind='primary',width=235,height=46)
        self.register_btn.grid(row=0,column=0,sticky='ew',padx=(0,4))
        self.sync_btn=self._btn(actions,'▦  Thêm / kiểm tra trên Sheet',self.sync_person_from_form,
                                kind='sheets',width=238,height=46)
        self.sync_btn.grid(row=0,column=1,sticky='ew',padx=(4,0))
        tk.Label(form,text='Thêm MSSV vào cuối Sheet mà không cần chụp Face ID trước.',
                 bg=self.CARD,fg=self.MUTED,font=('Segoe UI',8)).pack(anchor='w',pady=(6,0))

        list_panel=RoundedPanel(frame,bg=self.CARD,surface_bg=self.CARD,
                     radius=15,pad=12,border='#d6e8f6',height=225)
        list_panel.pack(fill='both',expand=True,padx=5,pady=(0,5))
        self.list_panel = list_panel
        inner=list_panel.inner
        header=tk.Frame(inner,bg=self.CARD)
        header.pack(fill='x',pady=(0,7))
        self.people_header = header
        self.people_heading = tk.Label(header,text='♟  FACE ID ĐÃ ĐĂNG KÝ',font=('Segoe UI',11,'bold'),
            bg=self.CARD,fg=self.DARK)
        self.people_heading.pack(side='left')
        self.search_var=tk.StringVar()
        self.search_var.trace_add('write',lambda *_:self.refresh_people())
        # Search field has its own rounded white border.
        self.people_search = RoundedEntry(header,textvariable=self.search_var,height=37,surface_bg=self.CARD)
        self.people_search.pack(side='right',fill='x',padx=(10,0))
        ops=tk.Frame(inner,bg=self.CARD)
        ops.pack(fill='x',pady=(0,8))
        self.delete_btn=self._btn(ops,'✕  Xóa Face ID đã chọn',self.remove_person,
                                 kind='danger',width=200,height=40)
        self.delete_btn.pack(side='left',padx=(0,8))
        self._btn(ops,'↻  Làm mới',self.refresh_people,width=105,height=40).pack(side='left')
        listframe=tk.Frame(inner,bg=self.CARD)
        listframe.pack(fill='both',expand=True)
        self.people_tree=ttk.Treeview(listframe,columns=('sid','name'),show='headings',height=5)
        self.people_tree.heading('sid',text='Mã số')
        self.people_tree.heading('name',text='Họ và tên')
        self.people_tree.column('sid',width=145,stretch=False)
        self.people_tree.column('name',width=260,stretch=True)
        scrollbar=ttk.Scrollbar(listframe,command=self.people_tree.yview)
        self.people_tree.configure(yscrollcommand=scrollbar.set)
        self.people_tree.pack(side='left',fill='both',expand=True)
        scrollbar.pack(side='right',fill='y')
        self.people_tree.bind('<<TreeviewSelect>>',self.select_person)
        tk.Label(inner,text='Xóa Face ID không xóa tên hoặc dữ liệu trên Google Sheet.',
            bg=self.CARD,fg=self.MUTED,font=('Segoe UI',8)).pack(anchor='w',pady=(7,0))

    def _make_settings(self, frame):
        self._section_heading(frame,'CLOUD & GOOGLE SHEETS','☁')
        sf = tk.Frame(frame, bg=self.CARD)
        sf.pack(fill='both', expand=True, padx=16, pady=12)
        tk.Label(sf, text='Dữ liệu Face ID dùng chung • Google Sheet được máy chủ quản lý',
                 bg=self.CARD, fg=self.MUTED, font=('Segoe UI',10),
                 wraplength=450).pack(anchor='w',pady=(2,15))
        self.remote_label = tk.Label(sf, text='Chưa đăng nhập',
                 bg=self.CARD, fg=self.DARK, font=('Segoe UI',11,'bold'),
                 anchor='w', justify='left', wraplength=490)
        self.remote_label.pack(fill='x', pady=(0,14))
        self._btn(sf,'☁  Tài khoản / Đồng bộ Face ID',self.open_cloud_dialog,
                  kind='primary',width=310,height=49).pack(anchor='w',pady=(0,12))
        row = tk.Frame(sf,bg=self.CARD);row.pack(fill='x',pady=(0,12))
        self.sheet_actions = row
        self.test_sheet_btn = self._btn(row,'Kiểm tra kết nối Cloud & Sheet',self.test_connection,
                  kind='sheets',width=280)
        self.test_sheet_btn.pack(side='left',padx=(0,8))
        self.models_btn = self._btn(row,'Tải model AI',self.download_models,width=145)
        self.models_btn.pack(side='left')
        self.sheet_switch_btn = self._btn(sf, '▦  Đổi Google Sheet (quản lý)',
                            self.open_sheet_switch, kind='sheets', width=315, height=44)
        self.sheet_switch_btn.pack(anchor='w', pady=(0,11))
        tk.Label(sf,text='Điểm danh, thêm người và tạo cột ngày đều ghi qua Supabase Edge Function.\n'
                 'Không đưa credentials.json lên laptop khác.\n'
                 'Tài khoản chỉ điểm danh không thể đăng ký hoặc xóa Face ID.',
                 bg=self.CARD,fg=self.MUTED,justify='left',font=('Segoe UI',10),
                 wraplength=490).pack(anchor='w',pady=12)
        self.save_btn = self._btn(sf,'Đổi camera (đang dùng camera số '+str(self.cfg.get('camera_index',0))+')',
                                  self.set_camera_index,width=330,height=41)
        self.save_btn.pack(anchor='w',pady=8)

    def set_camera_index(self):
        if self.camera_mode:
            messagebox.showwarning('Camera','Dừng camera trước khi đổi camera.');return
        from tkinter.simpledialog import askinteger
        n=askinteger('Chỉ số camera','Nhập 0 cho camera tích hợp, 1 cho camera ngoài:',
                     minvalue=0,maxvalue=5,initialvalue=int(self.cfg.get('camera_index',0)),parent=self)
        if n is not None:
            self.cfg['camera_index']=n;save_config(self.cfg)
            self.save_btn.config(text='Đổi camera (đang dùng camera số '+str(n)+')')

    def refresh_permissions(self):
        is_manager=self.gateway.paired and self.gateway.is_manager
        state='normal' if is_manager else 'disabled'
        if not self.camera_mode:
            for attr in ('register_btn','sync_btn','delete_btn'):
                btn=getattr(self,attr,None)
                if btn:btn.config(state=state)
        info=('Đã đăng nhập: '+str(self.gateway.email)+
              ' | Quyền: '+('Quản lý' if is_manager else 'Chỉ điểm danh')) if self.gateway.paired else 'Chưa đăng nhập'
        if hasattr(self,'remote_label'):self.remote_label.config(text=info)
        if hasattr(self,'sheet_switch_btn'):
            self.sheet_switch_btn.config(state='normal' if is_manager and not self.camera_mode else 'disabled')

    def update_sheet_info(self):
        """Update local display from authoritative Cloud config (never save to config.json)."""
        info = self.gateway.sheet_config
        if not self.gateway.paired or not info:
            return
        signature=(info['spreadsheet_id'],info['tab'],int(info['version']))
        if self._last_sheet_ui==signature:
            return
        previous=self._last_sheet_ui
        self._last_sheet_ui=signature
        self.cfg['spreadsheet_id']=info['spreadsheet_id']
        self.cfg['worksheet_name']=info['tab']
        self.sheet_label.config(text='Google Sheet: '+info['tab']+' · cập nhật Cloud v'+str(info['version']))
        if previous is not None:
            self.log('Google Sheet đã chuyển sang tab '+info['tab']+' (Cloud v'+str(info['version'])+').')
        else:
            self.log('Google Sheet đang dùng: '+info['tab']+'.')

    def _cloud_tick(self):
        if self.is_closing:return
        if not self.gateway.paired and not self._login_open:
            self.logout_user()
        if self.cloud_manager is not None and self.gateway.paired and not self._cloud_busy:
            if not self.camera_mode:
                self._cloud_busy=True
                def job():
                    try:
                        result=self.cloud_manager.sync()
                        if result['changed_local']:
                            self.emit('cloud_changed',result['count'])
                    except Exception as exc:
                        self.emit('cloud_issue',str(exc))
                        if not self.gateway.paired:self.emit('auth_required')
                    finally:self._cloud_busy=False
                threading.Thread(target=job,daemon=True).start()
            else:
                # While camera runs, check authorization but do not change Face ID index.
                self._cloud_busy=True
                def check_auth():
                    try:self.gateway.get_status()
                    except Exception as exc:
                        self.emit('cloud_issue',str(exc))
                        if not self.gateway.paired:self.emit('auth_required')
                    finally:self._cloud_busy=False
                threading.Thread(target=check_auth,daemon=True).start()
        self.after(15000,self._cloud_tick)

    def log(self, message):
        self.logbox.configure(state="normal")
        stamp = datetime.now().strftime("%H:%M:%S")
        self.logbox.insert("end", f"[{stamp}] {message}\n")
        if int(self.logbox.index("end-1c").split(".")[0]) > 90:
            self.logbox.delete("1.0", "31.0")
        self.logbox.see("end")
        self.logbox.configure(state="disabled")

    def emit(self, event, *args):
        self.ui_messages.put((event, args))

    def _update_clock(self):
        if self.is_closing:
            return
        try:
            now = now_local(self.cfg)
            self.header.set_clock(now.strftime("%d/%m/%Y  •  %H:%M:%S") + "  (Việt Nam)")
        except Exception as exc:
            self.header.set_clock(str(exc))
        self.after(1000, self._update_clock)

    def _poll_events(self):
        if self.is_closing:
            return
        self.update_sheet_info()
        try:
            # Bound work on the Tk main thread so a burst of Cloud events
            # cannot starve rendering and mouse input.
            for _ in range(40):
                event, args = self.ui_messages.get_nowait()
                if event == "log":
                    self.log(args[0])
                elif event == "state":
                    label, color = args
                    self.state_label.config(text="●  " + label, fg=color)
                elif event == "ready":
                    date_str, col, created = args
                    self.sheet_label.config(text=f"Google Sheet: {self.cfg['worksheet_name']} · {date_str} · cột {col}")
                    self.log(f"Ngày {date_str}: cột {col}" + (" (vừa tự thêm)" if created else " (đã có)"))
                elif event == "attended":
                    sid, name, result, address = args
                    self.log(f"{name} [{sid}] · {address}: " + ("đã ghi 1" if result == "new" else "đã có 1"))
                elif event == "captured":
                    count = args[0]
                    self.snap_btn.configure(text=f"◉  Chụp mẫu ({count}/5)")
                    self.log(f"Đã chụp {count}/5 mẫu khuôn mặt")
                elif event == "registered":
                    sid, name = args
                    self.log(f"Đăng ký thành công: {name} ({sid})")
                    self.refresh_people()
                    self.cloud_on_change()
                    messagebox.showinfo("Hoàn tất", f"Đã đăng ký Face ID cho {name} ({sid}).\n"
                                                     "Ứng dụng sẽ kiểm tra và đồng bộ thông tin lên Google Sheet.")
                    self.sync_person(sid, name, from_registration=True)
                elif event == "sync_plan":
                    sid, name, state, row, origin = args
                    if state == "already":
                        self.log(f"Google Sheet đã có {name} ({sid}) ở hàng {row}; không thêm trùng.")
                        self.sheet_sync_busy = False
                        self.sync_btn.configure(state="normal")
                        if origin != "registration":
                            messagebox.showinfo("Đã có trên Sheet", f"Đã có {name} ({sid}) ở hàng {row}.")
                    elif messagebox.askyesno("Thêm người vào cuối Google Sheet",
                           f"Thêm {name}\nMSSV: {sid}\n"
                           f"Tab: {self.cfg['worksheet_name']}\n"
                           f"Hàng mới: {row} (sau hàng cuối có dữ liệu)\n\n"
                           "Không chèn giữa danh sách, không ghi đè các hàng cũ.\n"
                           "Bạn có muốn thêm người này không?"):
                        threading.Thread(target=self._sync_apply_worker,
                                         args=(sid, name, row, state, origin), daemon=True).start()
                    else:
                        self.sheet_sync_busy = False
                        self.sync_btn.configure(state="normal")
                        self.log("Đã hủy thêm người vào Google Sheet. Không thay đổi Face ID.")
                elif event == "sync_result":
                    sid, name, state, row, origin = args
                    self.sheet_sync_busy = False
                    self.sync_btn.configure(state="normal")
                    self.log(f"Đồng bộ Sheet: {name} ({sid}) ở hàng {row}: " +
                             ("đã thêm" if state == "added" else "đã tồn tại"))
                    messagebox.showinfo("Google Sheet", f"{name} ({sid}): " +
                                        (f"đã thêm vào hàng {row}." if state == "added"
                                         else f"đã có ở hàng {row}, không thêm trùng."))
                elif event == "sync_error":
                    self.sheet_sync_busy = False
                    self.sync_btn.configure(state="normal")
                    self.log("CHƯA THÊM ĐƯỢC VÀO GOOGLE SHEET: " + args[0])
                    messagebox.showwarning("Chưa thêm được vào Sheet", args[0] +
                        "\n\nKhông thay đổi Face ID. Kiểm tra khóa Google và quyền chỉnh sửa Sheet.")
                elif event == "cloud_changed":
                    self.refresh_people()
                    self.log('Cloud tự động cập nhật '+str(args[0])+' người Face ID.')
                elif event == "cloud_issue":
                    self.log('Cloud chưa đồng bộ: '+args[0])
                elif event == "auth_required":
                    if not self._login_open:self.logout_user()
                elif event == "open_cloud_sheet":
                    url=args[0]
                    webbrowser.open(url)
                elif event == "stopped":
                    self._set_buttons_idle()
                    self.after(500, self._cloud_tick)
                    self._show_idle_preview()
                    self.cam_photo = None
                    self.state_label.config(text="●  Sẵn sàng", fg=self.GREEN)
                elif event == "error":
                    self.log("LỖI: " + args[0])
                    messagebox.showerror("Chương trình gặp lỗi", args[0])
        except queue.Empty:
            pass
        try:
            while True:
                img = self.frame_messages.get_nowait()
                from PIL import ImageTk
                self.cam_photo = ImageTk.PhotoImage(img)
                self.camera_label.configure(image=self.cam_photo, text="", compound="center")
        except queue.Empty:
            pass
        self.after(80, self._poll_events)

    def _set_buttons_busy(self, mode):
        self.camera_mode = mode
        self.start_btn.config(state="disabled")
        self.register_btn.config(state="disabled")
        self.sync_btn.config(state="disabled")
        self.delete_btn.config(state="disabled")
        self.stop_btn.config(state="normal")
        self.save_btn.config(state="disabled")
        self.snap_btn.config(state="normal" if mode == "register" else "disabled")
        self.snap_btn.config(text="◉  Chụp mẫu (0/5)")
        self.state_label.config(text="●  Đang khởi động camera...", fg=self.BLUE)

    def _set_buttons_idle(self):
        self.camera_mode = None
        self.start_btn.config(state="normal")
        self.register_btn.config(state="normal")
        self.sync_btn.config(state="disabled" if self.sheet_sync_busy else "normal")
        self.delete_btn.config(state="normal")
        self.stop_btn.config(state="disabled")
        self.snap_btn.config(state="disabled")
        self.save_btn.config(state="normal")
        self.refresh_permissions()


    def refresh_people(self):
        for item in self.people_tree.get_children():
            self.people_tree.delete(item)
        try:
            people = read_registry(DATA_FILE)
            query = self.search_var.get().strip().casefold() if hasattr(self, "search_var") else ""
            for sid, p in sorted(people.items()):
                if query and query not in sid.casefold() and query not in p.get("name", "").casefold():
                    continue
                self.people_tree.insert("", "end", iid=sid, values=(sid, p.get("name", "")))
        except Exception as exc:
            self.log(f"Không đọc được data/faces.json: {exc}")

    def select_person(self, _event=None):
        choices = self.people_tree.selection()
        if choices:
            values = self.people_tree.item(choices[0], "values")
            self.id_var.set(values[0])
            self.name_var.set(values[1])

    def remove_person(self):
        if not self.gateway.paired or not self.gateway.is_manager:
            messagebox.showwarning('Thiếu quyền','Tài khoản này không có quyền Quản lý.');return
        if self.cloud_manager is None:
            messagebox.showwarning('Cloud','Bật đồng bộ Cloud trước khi sửa Face ID.');return
        choices = self.people_tree.selection()
        if not choices:
            messagebox.showinfo("Chọn người tập", "Chọn một người trong danh sách để xóa Face ID.")
            return
        sid = choices[0]
        p = self.people_tree.item(sid, "values")
        if not messagebox.askyesno("Xác nhận xóa", f"Xóa Face ID của {p[1]} ({sid})?\n\nCác ô 1 đã điểm danh trên Sheet sẽ giữ nguyên."):
            return
        try:
            delete_person(DATA_FILE, sid)
            self.refresh_people()
            self.cloud_on_change()
            self.log(f"Đã xóa mẫu Face ID: {p[1]} ({sid}).")
        except Exception as exc:
            messagebox.showerror("Không thể xóa", str(exc))

    def sync_person_from_form(self):
        if not self.gateway.paired or not self.gateway.is_manager:
            messagebox.showwarning('Thiếu quyền','Tài khoản này không có quyền Quản lý.');return
        if self.camera_mode:
            messagebox.showwarning("Đang dùng camera", "Hãy dừng camera trước khi đồng bộ danh sách.")
            return
        sid, name = self.id_var.get().strip(), self.name_var.get().strip()
        if not sid or not name:
            messagebox.showwarning("Thiếu thông tin", "Nhập đủ họ tên và MSSV để thêm vào Google Sheet.")
            return
        self.sync_person(sid, name, origin="face_tab")

    def sync_person(self, sid, name, from_registration=False, origin=None):
        origin = origin or ("registration" if from_registration else "face_tab")
        if self.sheet_sync_busy:
            self.log("Đang đồng bộ người khác, vui lòng thực hiện sau.")
            return
        self.sheet_sync_busy = True
        self.sync_btn.config(state="disabled")
        self.log(f"Đang tìm MSSV {sid} trong tab {self.cfg['worksheet_name']}...")
        threading.Thread(target=self._sync_plan_worker,
                         args=(sid, name, origin), daemon=True).start()

    def _sync_plan_worker(self, sid, name, origin):
        try:
            service = SheetService(dict(self.cfg), APP_ROOT, self.gateway)
            state, row = service.plan_new_person(sid, name)
            self.emit("sync_plan", sid, name, state, row, origin)
        except Exception as exc:
            self.emit("sync_error", str(exc))

    def _sync_apply_worker(self, sid, name, expected_row, expected_state, origin):
        try:
            service = SheetService(dict(self.cfg), APP_ROOT, self.gateway)
            result, row = service.sync_new_person(sid, name, expected_row=expected_row, expected_state=expected_state)
            self.emit("sync_result", sid, name, result, row, origin)
        except Exception as exc:
            self.emit("sync_error", str(exc))

    def start_registration(self):
        if not self.gateway.paired or not self.gateway.is_manager:
            messagebox.showwarning('Thiếu quyền','Tài khoản này không có quyền Quản lý.');return
        if self.cloud_manager is None:
            messagebox.showwarning('Cloud','Bật đồng bộ Cloud trước khi sửa Face ID.');return
        if self.vision_thread and self.vision_thread.is_alive():
            messagebox.showwarning("Camera đang bận", "Vui lòng dừng camera trước.")
            return
        sid, name = self.id_var.get().strip(), self.name_var.get().strip()
        if not sid or not name:
            messagebox.showwarning("Thiếu thông tin", "Nhập mã người tập/MSSV và họ tên như trên Google Sheet.")
            return
        if not self.consent_var.get():
            messagebox.showwarning("Cần có sự đồng ý", "Hãy xác nhận sự đồng ý lưu mẫu sinh trắc khuôn mặt.")
            return
        try:
            existing = read_registry(DATA_FILE)
        except Exception as exc:
            messagebox.showerror("Lỗi dữ liệu", str(exc))
            return
        replace = sid in existing
        if replace and not messagebox.askyesno("Đăng ký lại?", f"Mã số {sid} đã có Face ID. Chụp lại 5 mẫu mới và thay mẫu cũ?"):
            return
        self.stop_event.clear()
        self.capture_request.clear()
        self._set_buttons_busy("register")
        self.log(f"Đăng ký {name} ({sid}). Bấm 'Chụp mẫu' đủ 5 lần, mỗi lần thay đổi góc mặt nhẹ.")
        self.vision_thread = threading.Thread(target=self._camera_worker,
                                              args=("register", sid, name, replace), daemon=True)
        self.vision_thread.start()

    def start_attendance(self):
        if not self.gateway.paired:
            messagebox.showwarning('Cloud','Vui lòng đăng nhập trước khi điểm danh.');return
        if self.cloud_manager is None:
            messagebox.showwarning('Dữ liệu Face ID','Cần kết nối Cloud và đồng bộ Face ID trước khi điểm danh.');return
        if self.vision_thread and self.vision_thread.is_alive():
            messagebox.showwarning("Camera đang bận", "Vui lòng dừng camera trước.")
            return
        try:
            people = read_registry(DATA_FILE)
            if not people:
                messagebox.showwarning("Chưa có Face ID", "Hãy thêm khuôn mặt trong tab Face ID người tập trước.")
                self.tabs.select(0)
                return
        except Exception as exc:
            messagebox.showerror("Dữ liệu không hợp lệ", str(exc))
            return
        self.checked, self.pending, self.retry_after = set(), set(), {}
        self.stop_event.clear()
        self._set_buttons_busy("attend")
        self.vision_thread = threading.Thread(target=self._camera_worker, args=("attend", "", "", False), daemon=True)
        self.vision_thread.start()

    def stop_camera(self):
        self.stop_event.set()
        self.capture_request.clear()
        self.state_label.config(text="●  Đang dừng camera...", fg=self.MUTED)
        self.stop_btn.config(state="disabled")

    def capture_face(self):
        if self.camera_mode == "register":
            self.capture_request.set()

    def _camera_worker(self, mode, sid, name, replace):
        import cv2
        from face_core import make_engine, open_camera, detect, embedding, index_registry, FastFaceIndex
        from PIL import Image
        cap = None
        try:
            cfg = dict(self.cfg)
            # Avoid OpenCV consuming every CPU core and freezing the Tk window.
            cv2.setNumThreads(2)
            detector, recognizer = make_engine(MODELS)
            indexed = []
            matcher = None
            if mode == "attend":
                people = read_registry(DATA_FILE)
                indexed = index_registry(people)
                matcher = FastFaceIndex(indexed)
                if not matcher.people:
                    raise RuntimeError("Chua co du lieu khuon mat hop le")
                service = SheetService(cfg, APP_ROOT, self.gateway)
                service.connect()
                today = now_local(cfg).date()
                self.active_date = today
                self.emit("ready", today.strftime("%d/%m/%Y"), "Cloud", False)
                self.writer_thread = threading.Thread(target=self._writer_loop, args=(service,), daemon=True)
                self.writer_thread.start()
            cap = open_camera(cfg.get("camera_index", 0))
            self.emit("state", "Camera đang chạy" if mode == "attend" else "Đang đăng ký Face ID", self.GREEN)
            features = []
            last_sample = 0.0
            last_picture = 0.0
            last_inference = -1.0
            last_annotations = []
            ai_fps = max(3, min(15, int(cfg.get("ai_fps", 8))))
            preview_fps = max(4, min(20, int(cfg.get("preview_fps", 10))))
            preview_w = max(360, min(760, int(cfg.get("preview_width", 560))))
            inference_period = 1.0 / ai_fps
            preview_period = 1.0 / preview_fps
            streak = {person_id: 0 for person_id, _, _ in indexed}
            while not self.stop_event.is_set():
                success, frame = cap.read()
                if not success:
                    raise RuntimeError("Camera bị ngắt. Thử đóng các ứng dụng khác đang dùng camera.")
                frame = cv2.flip(frame, 1)
                now_tick = time.monotonic()
                # A manual capture must still run immediately. Other frames may
                # reuse overlay annotations to keep camera preview responsive.
                run_ai = ((now_tick - last_inference >= inference_period) or
                          (mode == "register" and self.capture_request.is_set()
                           and now_tick - last_sample >= .55))
                if run_ai:
                    last_inference = now_tick
                    faces = detect(detector, frame)
                    last_annotations = []
                    seen = set()
                    if mode == "register":
                        for face in faces:
                            last_annotations.append((face, "FACE", (70, 200, 255)))
                        if self.capture_request.is_set() and now_tick - last_sample >= .55:
                            self.capture_request.clear()
                            if len(faces) != 1:
                                self.emit("log", "Hãy để đúng một khuôn mặt trong camera rồi chụp lại.")
                            else:
                                feat = embedding(recognizer, frame, faces[0]).reshape(-1)
                                features.append(feat.astype(float).tolist())
                                last_sample = now_tick
                                self.emit("captured", len(features))
                                if len(features) == 5:
                                    upsert_person(DATA_FILE, sid, name, features, overwrite=replace)
                                    self.emit("registered", sid, name)
                                    break
                    else:
                        if self.active_date != now_local(cfg).date():
                            self.active_date = now_local(cfg).date()
                            with self.lock:
                                self.checked.clear()
                                self.pending.clear()
                                self.retry_after.clear()
                            streak = {key: 0 for key in streak}
                            self.emit("log", "Đã qua ngày mới; sẽ tự tạo cột ngày khi có người điểm danh.")
                        # Obtain every embedding BEFORE drawing boxes on the frame.
                        for face in faces:
                            feat = embedding(recognizer, frame, face)
                            result = matcher.match(
                                feat, float(cfg.get("recognition_threshold", .5)),
                                float(cfg.get("second_best_margin", .05)))
                            if not result:
                                last_annotations.append((face, "UNKNOWN", (60, 70, 250)))
                                continue
                            student_id, person, score = result
                            seen.add(student_id)
                            with self.lock:
                                done = (self.active_date, student_id) in self.checked
                            last_annotations.append((face, f"{student_id}: {'OK' if done else format(score,'.2f')}",
                                                     (35, 200, 90)))
                        for key in streak:
                            streak[key] = streak[key] + 1 if key in seen else 0
                        for student_id, person, _samples in indexed:
                            if streak[student_id] < int(cfg.get("frames_required", 4)):
                                continue
                            with self.lock:
                                key = (self.active_date, student_id)
                                ready = (key not in self.checked and key not in self.pending and
                                         time.monotonic() >= self.retry_after.get(key, 0.0))
                                if ready:
                                    self.pending.add(key)
                            if ready:
                                self.mark_requests.put((student_id, person, now_local(cfg).date()))
                if now_tick - last_picture >= preview_period:
                    for face, label, color in last_annotations:
                        self._draw_face(cv2, frame, face, label, color)
                    cv2.putText(frame, ("REGISTER" if mode == "register" else "ATTENDANCE") + " | Stop: nut Dung camera",
                                (10, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (225, 240, 250), 2)
                    # Downsize with OpenCV before conversion; no large PIL resize on CPU.
                    h, w = frame.shape[:2]
                    fitted_w = min(preview_w, self._preview_width_safe,
                                   int(max(160,self._preview_height_safe) * w / max(1,h)))
                    preview = cv2.resize(frame, (fitted_w, max(1,int(fitted_w * h / w))),
                                         interpolation=cv2.INTER_AREA)
                    img = Image.fromarray(cv2.cvtColor(preview, cv2.COLOR_BGR2RGB))
                    if self.frame_messages.full():
                        try:
                            self.frame_messages.get_nowait()
                        except queue.Empty:
                            pass
                    try:
                        self.frame_messages.put_nowait(img)
                    except queue.Full:
                        pass
                    last_picture = now_tick
        except Exception as exc:
            self.emit("error", str(exc))
            self.emit("log", "Chi tiết: " + traceback.format_exc().splitlines()[-1])
        finally:
            if cap is not None:
                cap.release()
            self.stop_event.set()
            # Drain accepted attendance entries before finishing, except on network error.
            if self.writer_thread and self.writer_thread.is_alive():
                self.writer_thread.join(timeout=5)
            self.emit("stopped")

    @staticmethod
    def _draw_face(cv2, frame, face, label, color):
        x, y, w, h = map(int, face[:4])
        cv2.rectangle(frame, (x, y), (x + w, y + h), color, 2)
        cv2.putText(frame, label, (max(0, x), max(22, y - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX, .62, color, 2, cv2.LINE_AA)

    def _writer_loop(self, service):
        while not self.stop_event.is_set() or not self.mark_requests.empty():
            try:
                sid, name, today = self.mark_requests.get(timeout=.3)
            except queue.Empty:
                continue
            try:
                result, address = service.mark(sid, name, today)
                with self.lock:
                    self.checked.add((today, sid))
                self.emit("attended", sid, name, result, address)
            except Exception as exc:
                with self.lock:
                    self.retry_after[(today, sid)] = time.monotonic() + 20
                self.emit("log", f"CHƯA GHI {name} ({sid}): {exc}. Sẽ thử lại khi còn nhận diện.")
            finally:
                with self.lock:
                    self.pending.discard((today, sid))
                self.mark_requests.task_done()

    def show_login(self):
        if self.is_closing or self._login_open:return
        self._login_open=True
        from login_dialog import LoginDialog
        LoginDialog(self)

    def logout_user(self):
        if self.camera_mode:self.stop_event.set()
        self.withdraw()
        self.gateway.logout()
        clear_session_key()
        self.cloud_manager=None
        self.cloud_auto=False
        self.refresh_permissions()
        if not self._login_open:
            self.after(100,self.show_login)

    def open_cloud_dialog(self):
        from gateway_dialog import GatewayDialog
        GatewayDialog(self, APP_ROOT, DATA_FILE)

    def open_sheet_switch(self):
        if not self.gateway.is_manager:
            messagebox.showwarning('Quyền truy cập','Chỉ tài khoản quản lý mới đổi được Google Sheet.')
            return
        if self.camera_mode or self.sheet_sync_busy:
            messagebox.showwarning('Điểm danh đang chạy',
                'Hãy dừng camera và hoàn thành việc thêm người trước khi đổi Google Sheet.')
            return
        from sheet_switch_dialog import SheetSwitchDialog
        SheetSwitchDialog(self)

    def cloud_on_change(self):
        """Upload changes immediately; periodic tick will retry if offline."""
        if not self.cloud_auto or self.cloud_manager is None:
            return
        manager = self.cloud_manager
        def worker():
            try:
                result = manager.sync()
                self.emit("log", f"Cloud tự đồng bộ OK ({result['count']} Face ID).")
            except Exception as exc:
                self.emit("log", f"Cloud chưa đồng bộ: {exc}. Nhấn Đồng bộ Cloud để xử lý.")
        threading.Thread(target=worker, daemon=True).start()

    def save_settings(self):
        messagebox.showinfo('Cài đặt','Google Sheet được cấu hình phía máy chủ, không chỉnh từ laptop.')

    def select_credentials(self):
        messagebox.showinfo('Cloud','Không cần credentials.json trên laptop. Máy chủ Supabase quản lý khóa Google.')

    def open_google_sheet(self):
        # Always ask Cloud before opening; config.json in old EXEs can be stale.
        def job():
            try:
                info=self.gateway.get_status()['sheet']
                self.emit('open_cloud_sheet','https://docs.google.com/spreadsheets/d/' +
                          info['spreadsheet_id'] + '/edit')
            except Exception as exc:
                self.emit('error','Không lấy được Sheet hiện hành: '+str(exc))
        threading.Thread(target=job,daemon=True).start()

    def test_connection(self):
        self.emit('log','Đang kiểm tra Cloud và Google Sheets...')
        threading.Thread(target=self._test_connection_worker,daemon=True).start()

    def _test_connection_worker(self):
        try:
            if not self.gateway.paired:raise GatewayError('Chưa đăng nhập')
            data=self.gateway.sheet_check()
            self.emit('log','Cloud kết nối OK | tab '+str(data['tab'])+
                      ' | Phiên bản '+str(data['sheet']['version']))
        except Exception as exc:self.emit('error',str(exc))

    def download_models(self):
        if self.camera_mode:
            messagebox.showwarning("Camera đang chạy", "Hãy dừng camera trước khi tải model.")
            return
        self.emit("log", "Đang tải model AI về thư mục models (cần Internet)...")
        threading.Thread(target=self._download_models_worker, daemon=True).start()

    def _download_models_worker(self):
        try:
            from urllib.request import Request, urlopen
            MODELS.mkdir(exist_ok=True)
            items = [
                ("face_detection_yunet", "face_detection_yunet_2023mar.onnx", 100_000),
                ("face_recognition_sface", "face_recognition_sface_2021dec.onnx", 1_000_000)
            ]
            for folder, file, minimum in items:
                target = MODELS / file
                if target.exists() and target.stat().st_size > minimum:
                    self.emit("log", f"Đã có model {file}")
                    continue
                url = f"https://github.com/opencv/opencv_zoo/raw/refs/heads/main/models/{folder}/{file}"
                request = Request(url, headers={"User-Agent": "Mozilla/5.0"})
                temp = MODELS / (file + ".partial")
                try:
                    with urlopen(request, timeout=100) as response, temp.open("wb") as dest:
                        shutil.copyfileobj(response, dest)
                    if temp.stat().st_size < minimum:
                        raise ValueError("Tệp tải không hợp lệ")
                    temp.replace(target)
                finally:
                    temp.unlink(missing_ok=True)
                self.emit("log", f"Đã tải {file}")
            self.emit("log", "Model AI đã sẵn sàng.")
        except Exception as exc:
            self.emit("error", f"Không tải được model AI: {exc}")

    def close_window(self):
        if self.camera_mode:
            if not messagebox.askyesno("Thoát ứng dụng", "Dừng camera và đóng ứng dụng?"):
                return
            self.stop_event.set()
        self.is_closing = True
        self.after(300, self._finish_close)

    def _finish_close(self):
        if self.vision_thread and self.vision_thread.is_alive():
            self.after(200, self._finish_close)
            return
        clear_session_key()
        self.gateway.logout()
        self.destroy()


def main():
    APP_ROOT.mkdir(parents=True, exist_ok=True)
    FaceAttendanceApp().mainloop()


if __name__ == "__main__":
    main()
