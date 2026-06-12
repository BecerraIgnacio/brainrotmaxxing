'use strict';

// Terminals inside VS Code/Cursor inherit ELECTRON_RUN_AS_NODE=1, which makes
// the electron binary run as plain Node (require('electron') returns a path
// string instead of the API). Respawn without it.
if (typeof require('electron') === 'string') {
  const { spawn } = require('node:child_process');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  spawn(require('electron'), [require('node:path').join(__dirname, '..')], {
    env,
    stdio: 'inherit',
  }).on('exit', (code) => process.exit(code === null ? 1 : code));
  return;
}

const { app, globalShortcut } = require('electron');
const settings = require('./settings');
const { STATES, transition } = require('./state-machine');
const window = require('./window');
const notify = require('./notify');
const { startServer } = require('./server');
const { createTray } = require('./tray');

// Must be set before app is ready so playback can resume programmatically.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.brainrotmaxxing.app');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let currentState = STATES.IDLE;
let trayHandle = null;

const ACTION_HANDLERS = {
  openOrRestoreWindow: () => window.createOrRestore(),
  resumePlayback: () => window.resumePlayback(),
  pausePlayback: () => window.pausePlayback(),
  minimizeWindow: () => window.minimize(),
  hideWindow: () => window.hide(),
  closeWindow: () => window.close(),
  notify: () => notify.showNeedsInput(),
};

function handleEvent(event, source) {
  const { state, actions } = transition(currentState, event, settings.get());
  for (const action of actions) {
    const handler = ACTION_HANDLERS[action];
    if (handler) handler();
  }
  currentState = state;
  if (trayHandle) trayHandle.updateState(currentState);
  console.log(
    `[brainrotmaxxing] event=${event} source=${source || 'unknown'} ` +
      `state=${currentState} actions=${actions.join(',')}`
  );
  return currentState;
}

function toggleBossMode() {
  if (window.isVisible()) {
    window.pausePlayback();
    window.hide();
  } else {
    window.createOrRestore();
  }
}

app.whenReady().then(() => {
  settings.load();

  startServer({
    onEvent: handleEvent,
    getStatus: () => ({
      state: currentState,
      windowOpen: window.isOpen(),
      settings: settings.get(),
    }),
    openWindow: (url) => window.createOrRestore(url),
  });

  trayHandle = createTray({
    getState: () => currentState,
    onShowHide: () => {
      if (window.isVisible()) window.hide();
      else window.createOrRestore();
    },
    onPauseResume: () => {
      if (currentState === STATES.WAITING_FOR_INPUT) handleEvent('resume_brainrot', 'tray');
      else handleEvent('pause_brainrot', 'tray');
    },
    onQuit: () => {
      window.setForceQuit(true);
      app.quit();
    },
  });

  const hotkey = settings.get().bossModeHotkey;
  if (hotkey) {
    try {
      globalShortcut.register(hotkey, toggleBossMode);
    } catch (err) {
      console.error('[brainrotmaxxing] failed to register boss-mode hotkey:', err.message);
    }
  }
});

// Tray daemon: keep running when all windows are closed.
app.on('window-all-closed', () => {});

app.on('before-quit', () => {
  window.setForceQuit(true);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
