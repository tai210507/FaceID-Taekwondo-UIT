"""Manager-only Google Sheet switch: preview -> confirm -> atomic Cloud update.

Never writes or stores credentials on Windows; the Supabase Edge Function
validates the destination and commits it for all clients.
"""
import threading
import tkinter as tk
from tkinter import messagebox, ttk
from adaptive_ui import fit_geometry, ScrollableFrame

class SheetSwitchDialog(tk.Toplevel):
    BG='#edf6fb'
    def __init__(self,app):
        super().__init__(app)
        self.app=app
        self.title('Đổi Google Sheet | Quản lý Taekwondo UIT')
        fit_geometry(self, 650, 570, min_width=390, min_height=340)
        self.configure(bg=self.BG)
        self.transient(app)
        self.protocol('WM_DELETE_WINDOW',self.close)
        self.preview=None
        self.busy=False
        self.url=tk.StringVar()
        self.tab=tk.StringVar()
        current=app.gateway.sheet_config or {}
        if current.get('spreadsheet_id'):
            self.url.set('https://docs.google.com/spreadsheets/d/'+current['spreadsheet_id']+'/edit')
        self.tab.set(current.get('tab','HKI'))

        tk.Label(self,text='▦  ĐỔI GOOGLE SHEET ĐIỂM DANH',bg='#0b4c92',fg='white',
                 font=('Segoe UI',15,'bold'),height=3).pack(fill='x')
        scroller=ScrollableFrame(self,bg=self.BG)
        scroller.pack(fill='both',expand=True)
        body=scroller.content
        body.configure(padx=20,pady=15)
        tk.Label(body,text='Chỉ tài khoản quản lý có thể thay đổi Sheet dùng chung trên Cloud.',
                 bg=self.BG,fg='#315a7e',font=('Segoe UI',10),wraplength=580,
                 justify='left').pack(anchor='w',pady=(0,12))
        self.current_label=tk.Label(body,text='Đang dùng: '+current.get('tab','...')+
                   ' · Phiên bản '+str(current.get('version','?')),
                   bg=self.BG,fg='#0868e9',font=('Segoe UI',11,'bold'),justify='left')
        self.current_label.pack(anchor='w',pady=(0,12))
        tk.Label(body,text='Đường dẫn Google Sheet mới (hoặc ID)',bg=self.BG,fg='#143d75',
                 font=('Segoe UI',10,'bold')).pack(anchor='w')
        ttk.Entry(body,textvariable=self.url,font=('Segoe UI',10)).pack(fill='x',pady=(6,12),ipady=5)
        tk.Label(body,text='Tên tab (ví dụ: HKI hoặc HKII)',bg=self.BG,fg='#143d75',
                 font=('Segoe UI',10,'bold')).pack(anchor='w')
        ttk.Entry(body,textvariable=self.tab,font=('Segoe UI',10)).pack(fill='x',pady=(6,15),ipady=5)
        self.status=tk.StringVar(value='Bước 1: Dán link và tên tab, sau đó nhấn Kiểm tra.')
        tk.Label(body,textvariable=self.status,bg=self.BG,fg='#365674',
                 font=('Segoe UI',10),wraplength=580,justify='left',anchor='nw',
                 height=7).pack(fill='x',pady=(6,3))
        buttons=tk.Frame(body,bg=self.BG);buttons.pack(fill='x',pady=(7,6))
        self.preview_button=tk.Button(buttons,text='1. KIỂM TRA SHEET MỚI',
             bg='#e1f3ff',fg='#064c86',font=('Segoe UI',10,'bold'),
             relief='flat',padx=14,pady=11,command=self.run_preview)
        self.preview_button.pack(side='left')
        self.switch_button=tk.Button(buttons,text='2. XÁC NHẬN ĐỔI',
             bg='#0868e9',fg='white',font=('Segoe UI',10,'bold'),
             relief='flat',padx=14,pady=11,command=self.commit,state='disabled')
        self.switch_button.pack(side='left',padx=(12,0))
        tk.Label(body,text='Lưu ý: Không xóa hoặc chuyển dữ liệu trên Sheet cũ. '
                 'Danh sách MSSV và ngày phải được chuẩn bị trên Sheet mới. '
                 'Mọi laptop sẽ tự nhận địa chỉ mới qua Cloud.',
                 bg=self.BG,fg='#647a9e',font=('Segoe UI',9),
                 wraplength=575,justify='left').pack(anchor='w',pady=(12,0))
        self.url.trace_add('write',self.invalidate)
        self.tab.trace_add('write',self.invalidate)
        self.grab_set()

    def invalidate(self,*_):
        self.preview=None
        self.switch_button.config(state='disabled')

    def set_busy(self,on):
        self.busy=on
        self.preview_button.config(state='disabled' if on else 'normal')
        self.switch_button.config(state='disabled' if on or self.preview is None else 'normal')

    def run_preview(self):
        if self.busy:return
        if not self.app.gateway.is_manager:
            messagebox.showwarning('Không có quyền','Bạn không còn quyền quản lý.',parent=self);return
        link=self.url.get().strip();tab=self.tab.get().strip()
        if not link or not tab:
            messagebox.showwarning('Thiếu thông tin','Nhập link Google Sheet và tên tab.',parent=self);return
        self.set_busy(True)
        self.status.set('Đang kiểm tra Google Sheet mới ở máy chủ. Chưa thay đổi gì...')
        def worker():
            try: result=self.app.gateway.preview_sheet(link,tab);err=None
            except Exception as e:result=None;err=str(e)
            try:self.after(0,lambda:self.preview_complete(link,tab,result,err))
            except RuntimeError:pass
        threading.Thread(target=worker,daemon=True).start()

    def preview_complete(self,link,tab,result,error):
        if not self.winfo_exists():return
        if error:
            self.status.set('Không thể kiểm tra Sheet: '+error)
            self.set_busy(False)
            return
        if link!=self.url.get().strip() or tab!=self.tab.get().strip():
            self.set_busy(False);self.status.set('Nội dung đã đổi. Vui lòng kiểm tra lại.');return
        self.preview=result
        warning=('\n⚠ Bảng hiện chưa có người tập; bạn phải nhập danh sách MSSV trước khi điểm danh.'
                 if result['empty_warning'] else '')
        self.status.set('KIỂM TRA THÀNH CÔNG!\n'
            'Tab: '+result['tab']+' | '+str(result['people_count'])+' người tập | '+
            str(result['date_headers'])+' cột ngày.\n'
            'Google Service Account đã đọc được bảng. Chưa ghi dữ liệu.\n'
            'Hãy kiểm tra MSSV và ngày trong bảng mới trước khi nhấn Xác nhận.'+warning)
        self.set_busy(False)

    def commit(self):
        if self.busy or not self.preview:return
        if not self.app.gateway.is_manager:
            messagebox.showwarning('Không có quyền','Chỉ quản lý mới được đổi Sheet.',parent=self);return
        if self.app.camera_mode or self.app.sheet_sync_busy:
            messagebox.showwarning('Đang điểm danh','Dừng camera và hoàn tất thêm người trước khi chuyển Sheet.',parent=self);return
        p=self.preview
        old=p['current_sheet']
        text=(f"Google Sheet đang dùng: {old['tab']} (v{old['version']})\n\n"
              f"Chuyển sang: {p['tab']}\n{p['spreadsheet_id']}\n"
              f"Số MSSV ở bảng mới: {p['people_count']}\n\n"
              'Kể từ khi đổi, MỌI laptop sẽ ghi điểm danh vào bảng mới.\n'
              'Google Sheet cũ vẫn được giữ nguyên. Bạn chắc chắn chứ?')
        if not messagebox.askyesno('XÁC NHẬN ĐỔI SHEET',text,icon='warning',parent=self):return
        self.set_busy(True)
        self.status.set('Đang kiểm tra lại và lưu cấu hình chung trên Cloud...')
        def worker():
            try:
                result=self.app.gateway.switch_sheet(p['spreadsheet_id'],p['tab'],
                                     p['expected_version'],p['fingerprint'])
                err=None
            except Exception as e:result=None;err=str(e)
            try:self.after(0,lambda:self.commit_complete(result,err))
            except RuntimeError:pass
        threading.Thread(target=worker,daemon=True).start()

    def commit_complete(self,result,error):
        if not self.winfo_exists():return
        self.set_busy(False)
        if error:
            self.invalidate()
            self.status.set('Không thể đổi Sheet: '+error+'\nHãy bấm Kiểm tra lại.')
            return
        self.app.update_sheet_info()
        self.app.log('Quản lý đã đổi Google Sheet. Các laptop khác sẽ nhận qua Cloud.')
        messagebox.showinfo('Đã đổi thành công',
            'Sheet dùng chung đã được đổi trên Cloud.\n'
            'Các máy khác không cần cài lại hoặc sửa config.json.\n'
            'Hãy thử điểm danh một người vào bảng mới.',parent=self)
        self.close()

    def close(self):
        if self.busy:
            messagebox.showwarning('Đang xử lý','Hoàn tất thao tác hiện tại trước khi đóng.',parent=self);return
        try:self.grab_release()
        except tk.TclError:pass
        self.destroy()
