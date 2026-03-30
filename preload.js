const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mdread', {
  onFileOpened: (callback) =>
    ipcRenderer.on('file-opened', (_, data) => callback(data)),
  onFileUpdated: (callback) =>
    ipcRenderer.on('file-updated', (_, data) => callback(data)),
  onToggleTheme: (callback) =>
    ipcRenderer.on('toggle-theme', () => callback()),
  onToggleToc: (callback) =>
    ipcRenderer.on('toggle-toc', () => callback()),
  onFontSize: (callback) =>
    ipcRenderer.on('font-size', (_, direction) => callback(direction)),
  onToggleFind: (callback) =>
    ipcRenderer.on('toggle-find', () => callback()),
  onFolderOpened: (callback) =>
    ipcRenderer.on('folder-opened', (_, data) => callback(data)),
  onFolderUpdated: (callback) =>
    ipcRenderer.on('folder-updated', (_, data) => callback(data)),
  onToggleFileTree: (callback) =>
    ipcRenderer.on('toggle-file-tree', () => callback()),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  onToggleSplit: (callback) =>
    ipcRenderer.on('toggle-split', () => callback()),
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  openParentFolder: () => ipcRenderer.invoke('open-parent-folder'),
  switchFile: (filePath, pane) => ipcRenderer.invoke('switch-file', filePath, pane),
  closePane: (paneId) => ipcRenderer.invoke('close-pane', paneId),
});
