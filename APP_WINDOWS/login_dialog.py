"""Mandatory login gate: no main window shown before authorized Cloud session + first sync."""
import threading
import tkinter as tk
from tkinter import ttk, messagebox
from gateway_sync import GatewaySynchronizer
from adaptive_ui import fit_geometry, ScrollableFrame
from registry import set_session_key,clear_session_key

class LoginDialog(tk.Toplevel):
    def __init__(self, app):
        super().__init__(app)
        self.app=app
        self.title('Đăng nhập | Taekwondo UIT')
        fit_geometry(self, 490, 430, min_width=350, min_height=290)
        self.resizable(True,True)
        self.configure(bg='#edf6fb')
        self.protocol('WM_DELETE_WINDOW',self.cancel)
        self.email=tk.StringVar()
        self.password=tk.StringVar()
        self.status=tk.StringVar(value='Chỉ tài khoản được quản trị viên cấp quyền mới có thể sử dụng.')
        tk.Label(self,text='FACE ID  •  TAEKWONDO UIT',font=('Segoe UI',18,'bold'),
                 bg='#0b4c92',fg='white',height=3).pack(fill='x')
        scroller=ScrollableFrame(self,bg='#edf6fb')
        scroller.pack(fill='both',expand=True)
        body=scroller.content
        body.configure(padx=24,pady=13)
        for title,var,hide in [('Email',self.email,False),('Mật khẩu',self.password,True)]:
            tk.Label(body,text=title,bg='#edf6fb',fg='#164168',font=('Segoe UI',10,'bold')).pack(anchor='w')
            entry=ttk.Entry(body,textvariable=var,show='●' if hide else '')
            entry.pack(fill='x',pady=(5,16),ipady=6)
            if not hide:entry.focus_set()
        self.submit=tk.Button(body,text='ĐĂNG NHẬP VÀ ĐỒNG BỘ',command=self.login,
                              bg='#0868e9',fg='white',font=('Segoe UI',11,'bold'),relief='flat',pady=12)
        self.submit.pack(fill='x')
        tk.Label(body,textvariable=self.status,fg='#365674',bg='#edf6fb',
                 wraplength=350,justify='left',font=('Segoe UI',9)).pack(fill='x',pady=(16,0))
        self.bind('<Return>',lambda _e:self.login())
        self.grab_set()

    def login(self):
        mail=self.email.get().strip();passwd=self.password.get()
        if not mail or not passwd:
            messagebox.showwarning('Thiếu thông tin','Nhập email và mật khẩu.',parent=self);return
        self.submit.config(state='disabled')
        self.status.set('Đang xác thực tài khoản Supabase...')
        def job():
            def progress(message):
                # Schedule changes on the Tk UI loop (worker never edits widgets).
                try:self.after(0,lambda text=message:self.status.set(text))
                except RuntimeError:pass
            try:
                self.app.gateway.login(mail,passwd,progress=progress)
                progress('Đã đăng nhập. Đang kiểm tra đồng bộ Face ID...')
                set_session_key(self.app.gateway.vault_key)
                manager=GatewaySynchronizer(self.app.gateway,self.app.facefile,
                                            self.app.sync_statefile)
                result=manager.sync()
                if result.get('skipped'):raise RuntimeError('Đồng bộ chưa hoàn thành')
                error=None
            except Exception as exc:
                error=str(exc);manager=None;result=None
                clear_session_key()
                self.app.gateway.logout()
            try:self.after(0,lambda:self._complete(error,manager,result))
            except RuntimeError:pass
        threading.Thread(target=job,daemon=True).start()

    def _complete(self,error,manager,result):
        if not self.winfo_exists():return
        self.password.set('')
        self.submit.config(state='normal')
        if error:
            self.status.set('Không thể đăng nhập/đồng bộ: '+error)
            return
        self.app.cloud_manager=manager
        self.app.cloud_auto=True
        self.app.refresh_people()
        self.app.refresh_permissions()
        self.app.update_sheet_info()
        self.app.log('Đã đăng nhập, đồng bộ '+str(result['count'])+' Face ID.')
        self.grab_release()
        self.destroy()
        self.app._login_open=False
        self.app.deiconify()
        self.app.after(1000,self.app._cloud_tick)
        # First-run users get inference models without manual configuration.
        from pathlib import Path
        models=self.app.facefile.parent.parent/'models'
        if not (models/'face_detection_yunet_2023mar.onnx').exists() or not (models/'face_recognition_sface_2021dec.onnx').exists():
            self.app.download_models()

    def cancel(self):
        self.grab_release()
        self.app.destroy()
