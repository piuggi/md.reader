const { app, BrowserWindow, dialog, Menu, ipcMain, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const chokidar = require('chokidar');

let mainWindow;
let currentFilePath = null;
let fileWatcher = null;
let openFolderPath = null;
let folderWatcher = null;
let paneFiles = {}; // { paneId: filePath }
let isQuitting = false;

// ─── Window ──────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 1000,
    minWidth: 500,
    minHeight: 400,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#111110',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Open links in external browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Only auto-open if a file or folder was passed via CLI
  mainWindow.webContents.once('did-finish-load', () => {
    const arg = process.argv.find(
      (a) => !a.startsWith('-') && a !== process.execPath && !a.endsWith('electron') && a !== '.'
    );
    const resolved = arg ? path.resolve(arg) : null;

    if (resolved && fs.existsSync(resolved)) {
      if (fs.statSync(resolved).isDirectory()) {
        openFolder(resolved);
      } else if (MD_PATTERN.test(resolved)) {
        openFolder(path.dirname(resolved));
        openFile(resolved);
      }
    }
    // No args → show empty state, user picks a folder via ⌘O or ⌘⇧O
  });
}

// ─── File Operations ─────────────────────────────────────

function openFile(filePath, pane = 'left') {
  // Auto-open parent folder if no folder is open
  if (!openFolderPath) {
    openFolder(path.dirname(filePath));
  }

  let content;
  try {
    content = fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    console.error('Failed to read file:', filePath, err.message);
    return;
  }

  currentFilePath = filePath;
  paneFiles[pane || '0'] = filePath;

  mainWindow.webContents.send('file-opened', {
    content,
    filePath,
    fileName: path.basename(filePath),
    dirName: path.dirname(filePath),
    pane,
  });

  mainWindow.setTitle(path.basename(filePath));

  // Watch for changes (skip if folder watcher already covers this file)
  if (fileWatcher) fileWatcher.close();
  fileWatcher = null;
  const insideWatchedFolder = openFolderPath && filePath.startsWith(openFolderPath + path.sep);
  if (!insideWatchedFolder) {
    fileWatcher = chokidar.watch(filePath, { ignoreInitial: true });
    fileWatcher.on('change', () => {
      if (isQuitting) return;
      try {
        const updated = fs.readFileSync(filePath, 'utf-8');
        sendToRenderer('file-updated', { content: updated, filePath });
      } catch (err) {
        console.error('Failed to reload file:', filePath, err.message);
      }
    });
  }

  // Add to recent documents
  app.addRecentDocument(filePath);
}

async function openFileDialog() {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'txt'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    openFile(result.filePaths[0]);
  }
}

// ─── Folder Operations ───────────────────────────────────

const MD_PATTERN = /\.(md|markdown|mdown|mkd|txt)$/i;

function scanFolder(dirPath, depth = 0) {
  if (depth > 10) return [];
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const dirs = [];
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    if (entry.isDirectory()) {
      dirs.push(entry);
    } else if (MD_PATTERN.test(entry.name)) {
      files.push(entry);
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));

  const items = [];

  for (const d of dirs) {
    const fullPath = path.join(dirPath, d.name);
    const children = scanFolder(fullPath, depth + 1);
    if (children.length > 0) {
      items.push({ name: d.name, path: fullPath, type: 'folder', children });
    }
  }

  for (const f of files) {
    items.push({ name: f.name, path: path.join(dirPath, f.name), type: 'file' });
  }

  return items;
}

let folderRescanTimeout = null;

function openFolder(folderPath) {
  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) return;

  openFolderPath = folderPath;
  const tree = scanFolder(folderPath);

  mainWindow.webContents.send('folder-opened', {
    folderPath,
    folderName: path.basename(folderPath),
    tree,
  });

  mainWindow.setTitle(path.basename(folderPath));

  if (folderWatcher) folderWatcher.close();
  folderWatcher = chokidar.watch(folderPath, {
    ignoreInitial: true,
    ignored: [/(^|[/\\])\../, /node_modules/],
    depth: 10,
  });

  const debouncedRescan = () => {
    clearTimeout(folderRescanTimeout);
    folderRescanTimeout = setTimeout(() => {
      const tree = scanFolder(folderPath);
      mainWindow.webContents.send('folder-updated', { tree });
    }, 300);
  };

  folderWatcher.on('add', (filePath) => {
    if (MD_PATTERN.test(filePath)) debouncedRescan();
  });
  folderWatcher.on('unlink', (filePath) => {
    if (MD_PATTERN.test(filePath)) debouncedRescan();
  });
  folderWatcher.on('change', (changedPath) => {
    if (isQuitting) return;
    if (Object.values(paneFiles).includes(changedPath)) {
      const updated = fs.readFileSync(changedPath, 'utf-8');
      sendToRenderer('file-updated', { content: updated, filePath: changedPath });
    }
  });
}

async function openFolderDialog() {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    openFolder(result.filePaths[0]);
  }
}

// ─── Menu ────────────────────────────────────────────────

function sendToRenderer(channel, ...args) {
  if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function ensureWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  }
}

function buildMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'File',
      submenu: [
        {
          label: 'Open…',
          accelerator: 'CmdOrCtrl+O',
          click: () => { ensureWindow(); openFileDialog(); },
        },
        {
          label: 'Open Folder\u2026',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => { ensureWindow(); openFolderDialog(); },
        },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Theme',
          accelerator: 'CmdOrCtrl+Shift+T',
          click: () => sendToRenderer('toggle-theme'),
        },
        {
          label: 'Toggle File Tree',
          accelerator: 'CmdOrCtrl+B',
          click: () => sendToRenderer('toggle-file-tree'),
        },
        {
          label: 'Toggle Table of Contents',
          accelerator: 'CmdOrCtrl+Shift+K',
          click: () => sendToRenderer('toggle-toc'),
        },
        { type: 'separator' },
        {
          label: 'Increase Font Size',
          accelerator: 'CmdOrCtrl+=',
          click: () => sendToRenderer('font-size', 'increase'),
        },
        {
          label: 'Decrease Font Size',
          accelerator: 'CmdOrCtrl+-',
          click: () => sendToRenderer('font-size', 'decrease'),
        },
        {
          label: 'Reset Font Size',
          accelerator: 'CmdOrCtrl+0',
          click: () => sendToRenderer('font-size', 'reset'),
        },
        { type: 'separator' },
        {
          label: 'Toggle Split View',
          accelerator: 'CmdOrCtrl+\\',
          click: () => sendToRenderer('toggle-split'),
        },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'copy' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          label: 'Find…',
          accelerator: 'CmdOrCtrl+F',
          click: () => sendToRenderer('toggle-find'),
        },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ─── IPC Handlers ────────────────────────────────────────

ipcMain.handle('open-file-dialog', () => openFileDialog());
ipcMain.handle('open-folder-dialog', () => openFolderDialog());
ipcMain.handle('switch-file', (_, filePath, pane) => openFile(filePath, pane || '0'));
ipcMain.handle('close-pane', (_, paneId) => {
  delete paneFiles[paneId];
});
ipcMain.handle('open-parent-folder', () => {
  if (openFolderPath) {
    const parent = path.dirname(openFolderPath);
    if (parent !== openFolderPath) {
      openFolder(parent);
    }
  }
});
ipcMain.handle('get-file-path', () => currentFilePath);
ipcMain.handle('read-file', (_, filePath) => {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
});

// ─── App Lifecycle ───────────────────────────────────────

app.whenReady().then(() => {
  // Set dock icon from PNG
  try {
    const iconPath = path.join(__dirname, 'icon.png');
    if (fs.existsSync(iconPath)) {
      const icon = nativeImage.createFromPath(iconPath);
      if (process.platform === 'darwin' && app.dock) app.dock.setIcon(icon);
    }
  } catch (err) {
    console.error('Failed to set dock icon:', err.message);
  }

  createWindow();
  buildMenu();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (fileWatcher) { fileWatcher.close(); fileWatcher = null; }
  if (folderWatcher) { folderWatcher.close(); folderWatcher = null; }
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Handle file open from Finder (macOS)
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (mainWindow) {
    openFile(filePath);
  } else {
    app.whenReady().then(() => openFile(filePath));
  }
});
