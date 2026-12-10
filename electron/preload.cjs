const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("planforgeDesktop", {
  isDesktop: true,
  getPlatformInfo: () => ipcRenderer.invoke("planforge:get-platform-info"),
  openPdfDialog: () => ipcRenderer.invoke("planforge:open-pdf-dialog"),
  saveFileDialog: (payload) => ipcRenderer.invoke("planforge:save-file-dialog", payload),
  minimizeWindow: () => ipcRenderer.invoke("planforge:window-minimize"),
  maximizeWindow: () => ipcRenderer.invoke("planforge:window-maximize"),
  closeWindow: () => ipcRenderer.invoke("planforge:window-close"),
});
