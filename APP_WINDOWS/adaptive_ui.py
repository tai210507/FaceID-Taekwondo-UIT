"""Responsive helpers for laptop screens and Windows DPI scaling.

No business state, credentials or network activity lives here.
"""
from __future__ import annotations
import tkinter as tk
from tkinter import ttk


def fit_geometry(window, width, height, *, min_width=350, min_height=280):
    """Fit to Tk's DPI-adjusted desktop dimensions; keep dialog on-screen."""
    sw=max(320,window.winfo_screenwidth())
    sh=max(300,window.winfo_screenheight())
    # Reserve room for Windows taskbar/title bar and window shadows.
    avail_w=max(300,sw-48)
    avail_h=max(260,sh-96)
    w=min(width,avail_w)
    h=min(height,avail_h)
    x=max(0,(sw-w)//2)
    y=max(0,(sh-h)//2-12)
    window.geometry(f"{w}x{h}+{x}+{y}")
    window.minsize(min(min_width,avail_w),min(min_height,avail_h))
    return (w,h)


class ScrollableFrame(tk.Frame):
    """Content frame inside an ordinary vertical scrollbar.

    Only handles wheel input while the cursor is over this scroll area.
    Treeview/Text maintain their native scroll behavior.
    """
    def __init__(self, master, bg='#ffffff', **kw):
        super().__init__(master,bg=bg,**kw)
        self.canvas=tk.Canvas(self,highlightthickness=0,borderwidth=0,bg=bg)
        self.scrollbar=ttk.Scrollbar(self,orient='vertical',command=self.canvas.yview)
        self.canvas.configure(yscrollcommand=self.scrollbar.set)
        self.canvas.pack(side='left',fill='both',expand=True)
        self.scrollbar.pack(side='right',fill='y')
        self.content=tk.Frame(self.canvas,bg=bg)
        self._win=self.canvas.create_window((0,0),anchor='nw',window=self.content)
        self.content.bind('<Configure>',self._content_changed)
        self.canvas.bind('<Configure>',self._canvas_changed)
        # Mouse wheel must work when hovering labels, cards and buttons too.
        # The descendant/top-level check prevents scrolling another popup.
        root=self._root()
        if not getattr(root,'_faceid_wheel_dispatcher_installed',False):
            root._faceid_wheel_dispatcher_installed=True
            for sequence in ('<MouseWheel>','<Button-4>','<Button-5>'):
                root.bind_all(sequence,self._dispatch_wheel,add='+')
    def _content_changed(self,event=None):
        self.canvas.configure(scrollregion=self.canvas.bbox('all'))
    def _canvas_changed(self,event):
        self.canvas.itemconfigure(self._win,width=max(1,event.width))
        self._content_changed()
    @staticmethod
    def _dispatch_wheel(event):
        widget=event.widget
        # Let Treeview, log Text and Listbox consume wheel events natively.
        if isinstance(widget,(tk.Text,tk.Listbox,ttk.Treeview)):
            return
        while widget is not None and not isinstance(widget,ScrollableFrame):
            widget=getattr(widget,'master',None)
        if not isinstance(widget,ScrollableFrame) or not widget.winfo_exists():
            return
        if getattr(event,'num',None)==5: delta=2
        elif getattr(event,'num',None)==4: delta=-2
        else:
            raw=getattr(event,'delta',0)
            delta=-max(-3,min(3,int(raw/120) if abs(raw)>=120 else (1 if raw>0 else -1)))*2
        if delta:widget.canvas.yview_scroll(delta,'units')
        return 'break'
