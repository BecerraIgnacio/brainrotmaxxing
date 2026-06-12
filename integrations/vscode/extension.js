'use strict';

const vscode = require('vscode');

let pollTimer = null;
let statusItem = null;

function cfg() {
  return vscode.workspace.getConfiguration('brainrotmaxxing');
}

function baseUrl() {
  return `http://127.0.0.1:${cfg().get('port', 48400)}`;
}

async function request(path, options) {
  const opts = Object.assign({ signal: AbortSignal.timeout(1000) }, options);
  return fetch(baseUrl() + path, opts);
}

async function postEvent(event) {
  try {
    await request('/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'vscode', event, timestamp: new Date().toISOString() }),
    });
  } catch (_) {
    vscode.window.showWarningMessage('BrainrotMaxxing daemon not reachable. Start it with `pnpm dev`.');
  }
}

const STATE_LABELS = {
  idle: 'Brainrot: idle',
  agent_running: 'Brainrot: running',
  waiting_for_input: 'Brainrot: input needed',
};

async function refreshStatus() {
  try {
    const res = await request('/status');
    const data = await res.json();
    statusItem.text = STATE_LABELS[data.state] || 'Brainrot: off';
  } catch (_) {
    statusItem.text = 'Brainrot: off';
  }
}

function runInTerminal(name, commandLine) {
  const term = vscode.window.createTerminal(name);
  term.show();
  term.sendText(commandLine);
}

function activate(context) {
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusItem.text = 'Brainrot: off';
  statusItem.tooltip = 'BrainrotMaxxing — click to resume brainrot';
  statusItem.command = 'brainrotmaxxing.resume';
  statusItem.show();

  refreshStatus();
  pollTimer = setInterval(refreshStatus, 2000);

  context.subscriptions.push(
    statusItem,
    vscode.commands.registerCommand('brainrotmaxxing.resume', () => postEvent('resume_brainrot')),
    vscode.commands.registerCommand('brainrotmaxxing.runClaude', () => {
      runInTerminal('Claude Code (brainrot)', `${cfg().get('cliPath', 'brainrotmaxxing')} wrap -- claude`);
    }),
    vscode.commands.registerCommand('brainrotmaxxing.runCodex', () => {
      runInTerminal('Codex (brainrot)', `${cfg().get('cliPath', 'brainrotmaxxing')} wrap -- codex`);
    }),
    vscode.commands.registerCommand('brainrotmaxxing.runCustom', () => {
      const custom = (cfg().get('customAgentCommand', '') || '').trim();
      if (!custom) {
        vscode.window.showErrorMessage('Set "brainrotmaxxing.customAgentCommand" in settings first.');
        return;
      }
      runInTerminal('Agent (brainrot)', `${cfg().get('cliPath', 'brainrotmaxxing')} wrap -- ${custom}`);
    }),
    vscode.commands.registerCommand('brainrotmaxxing.openWindow', async () => {
      try {
        await request('/open', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        });
      } catch (_) {
        vscode.window.showWarningMessage('BrainrotMaxxing daemon not reachable. Start it with `pnpm dev`.');
      }
    })
  );
}

function deactivate() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

module.exports = { activate, deactivate };
