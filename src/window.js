'use strict';

const { BrowserWindow, screen } = require('electron');
const settings = require('./settings');

let win = null;
let forceQuit = false;

function setForceQuit(value) {
  forceQuit = !!value;
}

function isOpen() {
  return !!win && !win.isDestroyed();
}

function createWindow() {
  const s = settings.get();
  const opts = {
    width: 1100,
    height: 800,
    alwaysOnTop: !!s.alwaysOnTop,
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  };
  if (s.miniPlayer) {
    opts.width = 420;
    opts.height = 740;
    const { workArea } = screen.getPrimaryDisplay();
    opts.x = workArea.x + workArea.width - opts.width - 16;
    opts.y = workArea.y + workArea.height - opts.height - 16;
  }
  win = new BrowserWindow(opts);
  win.on('close', (e) => {
    // Tray-app pattern: manual close hides instead of destroying.
    if (!forceQuit) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
  });
  return win;
}

function createOrRestore(url) {
  const fresh = !isOpen();
  if (fresh) createWindow();
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.showInactive();
  const target = url || settings.get().brainrotUrl;
  if (fresh || (url && url !== win.webContents.getURL())) {
    win.loadURL(target).catch(() => {});
  }
  return win;
}

function inject(script) {
  if (!isOpen() || win.webContents.isDestroyed()) return;
  win.webContents.executeJavaScript(script, true).catch(() => {});
}

function pausePlayback() {
  inject('document.querySelectorAll("video").forEach(v => v.pause())');
}

function resumePlayback() {
  inject('document.querySelectorAll("video").forEach(v => v.play().catch(() => {}))');
}

function minimize() {
  if (isOpen()) win.minimize();
}

function hide() {
  if (isOpen()) win.hide();
}

function close() {
  // Actually destroy so a later createOrRestore recreates the window.
  if (isOpen()) win.destroy();
  win = null;
}

function isVisible() {
  return isOpen() && win.isVisible();
}

module.exports = {
  createOrRestore,
  pausePlayback,
  resumePlayback,
  minimize,
  hide,
  close,
  isOpen,
  isVisible,
  setForceQuit,
};
