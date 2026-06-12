'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { ON_INPUT_NEEDED_VALUES } = require('./state-machine');

const DEFAULTS = {
  brainrotUrl: 'https://www.youtube.com/shorts',
  openOnPrompt: true,
  resumeOnPrompt: true,
  pauseOnInputNeeded: true,
  onInputNeeded: 'minimize',
  pauseBeforeMinimize: true,
  notifyOnInputNeeded: true,
  alwaysOnTop: true,
  miniPlayer: false,
  bossModeHotkey: 'CommandOrControl+Shift+B',
  port: 48400,
};

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

let current = null;

function load() {
  let stored = {};
  try {
    stored = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
  } catch {
    // Missing or corrupt file -> defaults.
  }
  current = { ...DEFAULTS, ...stored };
  if (!ON_INPUT_NEEDED_VALUES.has(current.onInputNeeded)) {
    current.onInputNeeded = 'minimize';
  }
  if (process.env.BRAINROT_PORT) {
    const p = Number(process.env.BRAINROT_PORT);
    if (Number.isInteger(p) && p > 0 && p < 65536) current.port = p;
  }
  return current;
}

function get() {
  return current || load();
}

function update(patch) {
  current = { ...get(), ...patch };
  if (!ON_INPUT_NEEDED_VALUES.has(current.onInputNeeded)) {
    current.onInputNeeded = 'minimize';
  }
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(current, null, 2));
  } catch (err) {
    console.error('[brainrotmaxxing] failed to save settings:', err.message);
  }
  return current;
}

module.exports = { DEFAULTS, load, get, update, settingsPath };
