'use strict';

const path = require('path');
const { Tray, Menu } = require('electron');

let tray = null;

function createTray({ getState, onShowHide, onPauseResume, onQuit }) {
  tray = new Tray(path.join(__dirname, '..', 'assets', 'icon.png'));
  tray.setToolTip('BrainrotMaxxing');

  function buildMenu(state) {
    return Menu.buildFromTemplate([
      { label: `State: ${state || getState()}`, enabled: false },
      { type: 'separator' },
      { label: 'Show/Hide window', click: onShowHide },
      { label: 'Pause/Resume', click: onPauseResume },
      { type: 'separator' },
      { label: 'Quit', click: onQuit },
    ]);
  }

  tray.setContextMenu(buildMenu());

  function updateState(state) {
    if (!tray || tray.isDestroyed()) return;
    tray.setContextMenu(buildMenu(state));
  }

  return { tray, updateState };
}

module.exports = { createTray };
