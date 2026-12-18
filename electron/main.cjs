const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let serverHandle = null;

async function createDesktopWindow() {
  const saveDir = path.join(app.getPath('userData'), 'saves');
  const serverModuleUrl = pathToFileURL(path.join(__dirname, '..', 'dist', 'ui', 'server.mjs')).href;
  const { startUiServer } = await import(serverModuleUrl);

  serverHandle = await startUiServer(0, saveDir);

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    fullscreen: process.argv.includes('--fullscreen'),
    autoHideMenuBar: true,
    backgroundColor: '#18130e',
    title: 'primordial-sim',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.removeMenu();
  await mainWindow.loadURL(`http://127.0.0.1:${serverHandle.port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('desktop:toggleFullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

app.whenReady().then(createDesktopWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  if (serverHandle) {
    await serverHandle.close();
    serverHandle = null;
  }
});
