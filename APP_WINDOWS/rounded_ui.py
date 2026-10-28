"""Rounded, DPI-aware Tkinter widgets.  Requires only Pillow (already used by FaceID)."""
from __future__ import annotations

import tkinter as tk
from PIL import Image, ImageDraw, ImageTk

COLOR = {
    'primary': ('#1769f6', '#05bfdb', '#ffffff', '#05acd9', '#277ce5'),
    'secondary': ('#f7fbff', '#e6f0fa', '#15447b', '#b8d1e8', '#dfecfa'),
    'sheets': ('#f4fffe', '#e9f7f5', '#086e67', '#8ecac5', '#d6f3ef'),
    'danger': ('#fff8f9', '#ffe9ed', '#c93251', '#ffbdc9', '#ffe3e8'),
    'tab_active': ('#079cdb', '#07c9d2', '#ffffff', '#11bfdd', '#17b0df'),
    'tab': ('#f9fcff', '#ebf3fc', '#4b698e', '#c8dded', '#e2f1fa'),
}


def as_rgb(hex_color):
    return tuple(int(hex_color[i:i+2], 16) for i in (1, 3, 5))


def gradient(w, h, a, b, radius=13, border=None, *, vertical=False):
    w, h = max(2, int(w)), max(2, int(h))
    image = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    da, db = as_rgb(a), as_rgb(b)
    d = ImageDraw.Draw(image)
    for k in range(h if vertical else w):
        t = k / max(1, (h if vertical else w) - 1)
        col = tuple(round((1-t)*da[j] + t*db[j]) for j in range(3)) + (255,)
        if vertical:
            d.line((0, k, w, k), fill=col)
        else:
            d.line((k, 0, k, h), fill=col)
    mask = Image.new('L', (w, h))
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, w-1, h-1), radius=min(radius,h//2,w//2), fill=255)
    image.putalpha(mask)
    if border:
        ImageDraw.Draw(image).rounded_rectangle((0, 0, w-1, h-1),
                              radius=min(radius,h//2,w//2), outline=border, width=1)
    return image


class RoundedButton(tk.Canvas):
    """Compatible with .config(state=..., text=...) in current application."""
    def __init__(self, master, text='', command=None, kind='secondary', height=46,
                 width=140, radius=12, font=('Segoe UI', 10, 'bold'), **kwargs):
        self.surface_bg = kwargs.pop('surface_bg', '#ffffff')
        super().__init__(master, width=width, height=height, bg=self.surface_bg,
                         highlightthickness=0, borderwidth=0, takefocus=1, **kwargs)
        self._label, self._command, self.kind = text, command, kind
        self._radius, self._font = radius, font
        self._state, self._hover, self._photo = 'normal', False, None
        self.bind('<Configure>', self._redraw)
        self.bind('<Enter>', self._enter)
        self.bind('<Leave>', self._leave)
        self.bind('<Button-1>', self._click)
        self.bind('<space>', self._click)
        self.bind('<Return>', self._click)
        self.configure(cursor='hand2')

    def _enter(self, e=None):
        self._hover = True
        self._redraw()
    def _leave(self, e=None):
        self._hover = False
        self._redraw()
    def _click(self, e=None):
        if self._state != 'disabled' and self._command:
            self._command()
    def _redraw(self, e=None):
        w, h = self.winfo_width(), self.winfo_height()
        if w < 3 or h < 3:
            return
        self.delete('all')
        a, b, fg, border, hover = COLOR[self.kind]
        if self._state == 'disabled':
            a, b, fg, border = '#e8eff8', '#e8eff8', '#a0aec3', '#dce7f2'
        elif self._hover:
            a, b = hover, b
        self._photo = ImageTk.PhotoImage(gradient(w-2, h-2, a,b,self._radius,border))
        self.create_image(1,1,anchor='nw',image=self._photo)
        self.create_text(w/2,h/2,text=self._label,fill=fg,font=self._font,anchor='center',width=max(20,w-16))
        if self.focus_get() == self:
            self.create_rectangle(4, 4, w-5,h-5,outline='#8fdffd',width=1)

    def configure(self, cnf=None, **kw):
        if cnf: kw.update(cnf)
        if 'text' in kw: self._label = kw.pop('text')
        if 'state' in kw: self._state = kw.pop('state')
        if 'command' in kw: self._command = kw.pop('command')
        if kw: super().configure(**kw)
        if hasattr(self, '_label'): self._redraw()
    config = configure


class RoundedPanel(tk.Canvas):
    def __init__(self, master, bg='#ffffff', surface_bg='#eff6fc', radius=18,
                 pad=12, border='#dceaf6', **kw):
        super().__init__(master, bg=surface_bg, highlightthickness=0,
                         borderwidth=0, **kw)
        self.bg_panel,self.radius,self.pad,self.border=bg,radius,pad,border
        self.inner=tk.Frame(self,bg=bg,borderwidth=0,highlightthickness=0)
        self.window=self.create_window((pad,pad),window=self.inner,anchor='nw')
        self._photo=None
        self._last_drawn_size=None
        self.bind('<Configure>',self._resize)
    def _resize(self,event=None):
        w,h=self.winfo_width(),self.winfo_height()
        if w<=2 or h<=2: return
        if self._last_drawn_size==(w,h):return
        self._last_drawn_size=(w,h)
        self._photo=ImageTk.PhotoImage(gradient(w,h,self.bg_panel,self.bg_panel,self.radius,self.border))
        self.delete('panelbg')
        self.create_image(0,0,image=self._photo,anchor='nw',tags='panelbg')
        self.tag_lower('panelbg')
        self.itemconfigure(self.window,width=max(1,w-2*self.pad),height=max(1,h-2*self.pad))


class RoundedEntry(tk.Canvas):
    def __init__(self, master,textvariable=None,placeholder='',height=45,font=('Segoe UI',11), **kw):
        self.surface_bg=kw.pop('surface_bg','#ffffff')
        super().__init__(master,height=height,bg=self.surface_bg,highlightthickness=0,borderwidth=0)
        self._photo=None
        self.var=textvariable if textvariable is not None else tk.StringVar()
        self.placeholder=placeholder
        self.entry=tk.Entry(self,textvariable=self.var,relief='flat',borderwidth=0,
                            bg='#ffffff',fg='#123b70',insertbackground='#076ab6',
                            highlightthickness=0, font=font)
        self.entry_win=self.create_window(15,height//2,anchor='w',window=self.entry)
        self.bind('<Configure>',self._redraw)
        self.entry.bind('<FocusIn>',lambda e:self._redraw())
        self.entry.bind('<FocusOut>',lambda e:self._redraw())
        self.bind('<Button-1>',lambda e:self.entry.focus_set())
    def _redraw(self, event=None):
        w,h=self.winfo_width(),self.winfo_height()
        if w<3 or h<3: return
        border='#20b8e9' if self.entry.focus_get() == self.entry else '#c1d6eb'
        self._photo=ImageTk.PhotoImage(gradient(w,h,'#ffffff','#ffffff',10,border))
        self.delete('entrybg')
        self.create_image(0,0,anchor='nw',image=self._photo,tags='entrybg')
        self.tag_lower('entrybg')
        self.coords(self.entry_win,15,h//2)
        self.itemconfigure(self.entry_win,width=max(w-30,10))


class RoundedTabs(tk.Frame):
    """Two-tab view; select(0) API matches ttk Notebook usage."""
    def __init__(self,master, bg='#ffffff',**kw):
        super().__init__(master,bg=bg,**kw)
        self.pages=[];self.controls=[];self.active=-1
        self.bar=tk.Frame(self,bg=bg)
        self.bar.pack(fill='x',padx=4,pady=(0,0))
        self.body=tk.Frame(self,bg=bg)
        self.body.pack(fill='both',expand=True)
    def add(self, page, text):
        idx=len(self.pages)
        self.pages.append(page)
        button=RoundedButton(self.bar,text=text,command=lambda idx=idx:self.select(idx),
                              kind='tab',width=160,height=46,surface_bg=self.bar['bg'])
        button.pack(side='left',padx=(0,6))
        self.controls.append(button)
        if idx==0:self.select(0)
    def select(self, index=None):
        if index is None:return self.active
        if isinstance(index, tk.Widget):index=self.pages.index(index)
        if not isinstance(index,int):index=int(index)
        if self.active>=0:self.pages[self.active].pack_forget()
        self.active=index
        self.pages[index].pack(fill='both',expand=True)
        for i,b in enumerate(self.controls):
            b.kind='tab_active' if i==index else 'tab'
            b._redraw()

class BrandHeader(tk.Canvas):
    """Resizable rounded gradient masthead with a *live* clock and circular logo."""
    def __init__(self, master, logo_path, height=138, **kw):
        super().__init__(master,height=height,bg=master['bg'],highlightthickness=0,
                         borderwidth=0,**kw)
        self._photo=None
        self._logo_photo=None
        self._logo_small_photo=None
        self._clock=''
        self._last_drawn_size=None
        try:
            logo=Image.open(logo_path).convert('RGBA')
            # Trim off original white rectangular background if present; preserve logo transparency.
            if logo.getpixel((0,0))[3] == 255:
                mask=Image.new('L',logo.size,0)
                ImageDraw.Draw(mask).ellipse((0,0,logo.width-1,logo.height-1),fill=255)
                logo.putalpha(mask)
            logo.thumbnail((108,108),Image.Resampling.LANCZOS)
            self._logo_photo=ImageTk.PhotoImage(logo)
            little=logo.copy(); little.thumbnail((68,68),Image.Resampling.LANCZOS)
            self._logo_small_photo=ImageTk.PhotoImage(little)
        except (FileNotFoundError, OSError):pass
        self.bind('<Configure>',self._redraw)

    def _redraw(self,e=None):
        w,h=self.winfo_width(),self.winfo_height()
        if w<5 or h<5:return
        if self._last_drawn_size==(w,h):return
        self._last_drawn_size=(w,h)
        image=gradient(w,h,'#07366e','#0094c5',24)
        art=Image.new('RGBA',(w,h),(0,0,0,0))
        d=ImageDraw.Draw(art)
        d.polygon([(int(w*.60),h),(int(w*.92),0),(w,0),(int(w*.70),h)],fill=(35,225,247,25))
        d.polygon([(int(w*.77),h),(int(w*.96),0),(w,0),(int(w*.89),h)],fill=(0,17,108,32))
        # Subtle flowing graphic on the right like the concept artwork.
        for i in range(5):
            x=int(w*.72)+i*52
            d.arc((x,-115,x+400,195),200,338,fill=(122,247,250,60-i*8),width=13)
        image=Image.alpha_composite(image,art)
        capsule=Image.new('RGBA',(w,h),(0,0,0,0))
        d=ImageDraw.Draw(capsule)
        if w >= 1120:
            d.rounded_rectangle((w-316,30,w-23,min(h-16,115)),radius=25,
                                fill=(2,41,105,138),outline=(120,234,250,135),width=2)
        image=Image.alpha_composite(image,capsule)
        self._photo=ImageTk.PhotoImage(image)
        self.delete('all')
        self.create_image(0,0,anchor='nw',image=self._photo)
        compact = w < 1180
        if self._logo_photo:
            logo=self._logo_small_photo if compact else self._logo_photo
            size=68 if compact else 108
            self.create_image(13 if compact else 18,max(5,(h-size)//2),image=logo,anchor='nw')
        x=95 if compact else 170
        self.create_line(x-16,18,x-16,h-18,fill='#36dbf7',width=2)
        if w < 650:
            title='FACE ID • TAEKWONDO UIT'
            title_size=15
        elif compact:
            title='FACE ID  |  ĐIỂM DANH TẬP LUYỆN'
            title_size=19
        else:
            title='FACE ID  |  ĐIỂM DANH TẬP LUYỆN'
            title_size=25
        self.create_text(x, h//2-(12 if compact else 22), text=title,anchor='w',
                         font=('Segoe UI',title_size,'bold'),fill='white')
        if w >= 760:
            self.create_text(x, h//2+(14 if compact else 23),anchor='w',
                             text=('CLB TAEKWONDO UIT  •  ĐIỂM DANH TẬP LUYỆN' if compact else
                                   'CLB TAEKWONDO UIT   •   KỶ LUẬT   •   SỨC KHỎE   •   KẾT NỐI'),
                             font=('Segoe UI',10 if compact else 11),fill='#bdeaf7')
        if w >= 1120:
            self.clock_id=self.create_text(w-37,67,anchor='e',text=self._clock,
                              fill='#ffffff',font=('Segoe UI',12,'bold'))
            self.create_text(w-37,97,anchor='e',text='GIỜ VIỆT NAM  ·  GMT+7',
                             fill='#b4eaf9',font=('Segoe UI',9))
        else:
            self.clock_id=None
    def set_clock(self,text):
        self._clock=text
        if getattr(self,'clock_id',None):
            self.itemconfigure(self.clock_id,text=text)
