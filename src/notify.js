'use strict';

const { Notification } = require('electron');

const MIN_INTERVAL_MS = 5000;
let lastShown = 0;

function showNeedsInput() {
  if (!Notification.isSupported()) return;
  const now = Date.now();
  if (now - lastShown < MIN_INTERVAL_MS) return;
  lastShown = now;
  new Notification({
    title: 'BrainrotMaxxing',
    body: 'Your AI needs human supervision.',
  }).show();
}

module.exports = { showNeedsInput };
