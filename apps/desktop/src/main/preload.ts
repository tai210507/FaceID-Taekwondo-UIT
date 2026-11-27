import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

/** apps/web/src/lib/external-links.ts declares this as window.desktop. Only present inside the desktop shell. */
contextBridge.exposeInMainWorld("desktop", {
  send: (message: unknown) => ipcRenderer.send("host-message", message),
  onUpdates: (listener: (updates: unknown) => void) => {
    const receive = (_event: IpcRendererEvent, updates: unknown) => listener(updates);
    ipcRenderer.on("updates", receive);
    return () => void ipcRenderer.off("updates", receive);
  },
});
