"""Signed-in cloud sync status. Pairing and encryption-password dialogs removed."""
import threading
import tkinter as tk
from tkinter import messagebox
from adaptive_ui import fit_geometry, ScrollableFrame

class GatewayDialog(tk.Toplevel):
    def __init__(self,app,root,facefile):
        super().__init__(app)
        self.app=app
        self.title('Cloud Sync | Taekwondo UIT')
        fit_geometry(self, 520, 340, min_width=350, min_height=260)
        self.configure(bg='#edf6fb')
        scroller=ScrollableFrame(self,bg='#edf6fb')
        scroller.pack(fill='both',expand=True)
        body=scroller.content
        tk.Label(body,text='☁  ĐỒNG BỘ FACE ID',font=('Segoe UI',16,'bold'),
                 fg='white',bg='#0b4c92',height=3).pack(fill='x')
        name=app.gateway.email or 'Chưa đăng nhập'
        role='Quản lý' if app.gateway.is_manager else 'Điểm danh'
        tk.Label(body,text='Tài khoản: '+name+'\nQuyền: '+role,bg='#edf6fb',fg='#164168',
                 justify='left',font=('Segoe UI',11)).pack(anchor='w',padx=24,pady=(17,10))
        self.status=tk.StringVar(value='Face ID được kiểm tra cập nhật tự động ~15 giây/lần khi camera tắt.\n'
                        'Thay đổi Face ID sẽ được gửi lên Cloud sau khi lưu.')
        tk.Label(body,textvariable=self.status,bg='#edf6fb',fg='#4e6480',wraplength=470,
                 justify='left').pack(anchor='w',padx=24,pady=8)
        row=tk.Frame(body,bg='#edf6fb');row.pack(fill='x',padx=24,pady=10)
        self.button=tk.Button(row,text='ĐỒNG BỘ NGAY',bg='#0868e9',fg='white',relief='flat',
                              padx=13,pady=10,command=self.sync);self.button.pack(side='left')
        tk.Button(row,text='Đăng xuất',bg='#e4e9f0',fg='#164168',relief='flat',
                  padx=13,pady=10,command=self.logout).pack(side='left',padx=12)

    def sync(self):
        if self.app.camera_mode:
            messagebox.showwarning('Camera','Dừng camera rồi đồng bộ để không thay đổi danh sách trong lúc quét.',parent=self);return
        self.button.config(state='disabled')
        self.status.set('Đang đồng bộ...')
        def job():
            try:
                result=self.app.cloud_manager.sync()
                message='Đồng bộ thành công: '+str(result['count'])+' Face ID.'
                if result.get('changed_local'):self.app.emit('cloud_changed',result['count'])
            except Exception as exc:message='Lỗi: '+str(exc)
            try:self.after(0,lambda:self.done(message))
            except RuntimeError:pass
        threading.Thread(target=job,daemon=True).start()

    def done(self,message):
        if self.winfo_exists():
            self.status.set(message)
            self.button.config(state='normal')

    def logout(self):
        if self.app.camera_mode:
            messagebox.showwarning('Camera','Dừng camera trước khi đăng xuất.',parent=self);return
        self.destroy()
        self.app.logout_user()
