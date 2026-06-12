#!/usr/bin/env node
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_PORT = 48400;
const FETCH_TIMEOUT_MS = 1500;

function parseGlobal(argv) {
  const args = [];
  let port = process.env.BRAINROT_PORT ? Number(process.env.BRAINROT_PORT) : DEFAULT_PORT;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1] !== undefined) {
      port = Number(argv[++i]);
    } else {
      args.push(argv[i]);
    }
  }
  if (!Number.isInteger(port) || port <= 0 || port > 65535) port = DEFAULT_PORT;
  return { args, port };
}

function baseUrl(port) {
  return `http://127.0.0.1:${port}`;
}

async function request(port, method, route, body) {
  const res = await fetch(baseUrl(port) + route, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { res, data };
}

function daemonNotRunning() {
  console.error('daemon not running — start it with `pnpm dev`');
}

function getFlag(args, name) {
  const i = args.indexOf(name);
  if (i !== -1 && args[i + 1] !== undefined) return args[i + 1];
  return undefined;
}

const USAGE = `brainrotmaxxing — control the BrainrotMaxxing daemon

Usage:
  brainrotmaxxing open [--url <url>]            open the brainrot window
  brainrotmaxxing event --source <s> --event <e>  send an event (fire-and-forget)
  brainrotmaxxing status                        show daemon state
  brainrotmaxxing wrap -- <command...>          run a command, emit events from its output
  brainrotmaxxing install-hooks claude [--global|--project]
                                                install Claude Code hooks
  brainrotmaxxing help                          show this help

Global options:
  --port <p>          daemon port (default ${DEFAULT_PORT}, or BRAINROT_PORT env)

Events: prompt_submitted, agent_started, agent_streaming, needs_input,
        agent_stopped, user_replied, pause_brainrot, resume_brainrot
`;

async function cmdOpen(args, port) {
  const url = getFlag(args, '--url');
  try {
    const { data } = await request(port, 'POST', '/open', url ? { url } : {});
    if (data && data.ok) console.log('window opened');
    return 0;
  } catch {
    daemonNotRunning();
    return 1;
  }
}

async function sendEvent(port, source, event) {
  const { data } = await request(port, 'POST', '/event', {
    source,
    event,
    timestamp: new Date().toISOString(),
  });
  return data;
}

async function cmdEvent(args, port) {
  const source = getFlag(args, '--source');
  const event = getFlag(args, '--event');
  if (!source || !event) {
    console.error('usage: brainrotmaxxing event --source <s> --event <e>');
    return 0;
  }
  try {
    const data = await sendEvent(port, source, event);
    if (data && data.state) console.log(`state: ${data.state}`);
  } catch { /* daemon down — never break the agent */ }
  return 0;
}

async function cmdStatus(args, port) {
  try {
    const { data } = await request(port, 'GET', '/status');
    console.log(`state:      ${data ? data.state : 'unknown'}`);
    console.log(`windowOpen: ${data ? data.windowOpen : 'unknown'}`);
    return 0;
  } catch {
    daemonNotRunning();
    return 1;
  }
}

async function cmdWrap(args, port) {
  const sep = args.indexOf('--');
  const command = sep === -1 ? args : args.slice(sep + 1);
  if (command.length === 0) {
    console.error('usage: brainrotmaxxing wrap -- <command...>');
    return 1;
  }

  const fireEvent = (event) => {
    sendEvent(port, 'wrap', event).catch(() => {});
  };

  fireEvent('agent_started');

  const inputPatterns = /needs input|waiting for input|approve|confirm|continue\?|permission/i;
  const donePatterns = /\b(done|completed|finished)\b/i;

  const DEBOUNCE_MS = 5000;
  const lastSentAt = Object.create(null);
  let lastEvent = 'agent_started';

  const sendDebounced = (event) => {
    const now = Date.now();
    if (lastSentAt[event] !== undefined && now - lastSentAt[event] < DEBOUNCE_MS) return;
    lastSentAt[event] = now;
    lastEvent = event;
    fireEvent(event);
  };

  const makeScanner = (target) => {
    let buf = '';
    return (chunk) => {
      target.write(chunk);
      buf += chunk.toString();
      let idx;
      while ((idx = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        if (inputPatterns.test(line)) sendDebounced('needs_input');
        else if (donePatterns.test(line)) sendDebounced('agent_stopped');
      }
    };
  };

  return new Promise((resolve) => {
    let child = null;
    let retriedWithShell = false;

    const finish = (code) => {
      sendEvent(port, 'wrap', 'agent_stopped')
        .catch(() => {})
        .finally(() => {
          process.stdin.pause();
          process.stdin.unref();
          resolve(code);
        });
    };

    const start = (useShell) => {
      const self = { abandoned: false };
      child = spawn(command[0], command.slice(1), {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: useShell,
      });
      child.on('error', (err) => {
        if (!retriedWithShell && process.platform === 'win32' && err.code === 'ENOENT') {
          retriedWithShell = true;
          self.abandoned = true;
          start(true);
          return;
        }
        console.error(`wrap: failed to start command: ${err.message}`);
        finish(1);
      });
      child.stdout.on('data', makeScanner(process.stdout));
      child.stderr.on('data', makeScanner(process.stderr));
      child.on('exit', (code) => {
        if (!self.abandoned) finish(code === null ? 1 : code);
      });
    };

    process.stdin.on('data', (chunk) => {
      if (lastEvent === 'needs_input') sendDebounced('user_replied');
      if (child && child.stdin.writable) child.stdin.write(chunk);
    });
    process.stdin.on('end', () => {
      if (child && child.stdin.writable) child.stdin.end();
    });
    process.stdin.resume();

    start(false);
  });
}

const HOOK_EVENTS = {
  UserPromptSubmit: 'prompt_submitted',
  Notification: 'needs_input',
  Stop: 'agent_stopped',
  SubagentStop: 'agent_stopped',
};

function cmdInstallHooks(args, port) {
  if (args[0] !== 'claude') {
    console.error('usage: brainrotmaxxing install-hooks claude [--global|--project]');
    return 1;
  }
  const project = args.includes('--project');
  const dir = project
    ? path.join(process.cwd(), '.claude')
    : path.join(os.homedir(), '.claude');
  const settingsPath = path.join(dir, 'settings.json');

  let settings = {};
  if (fs.existsSync(settingsPath)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    } catch (err) {
      console.error(`cannot parse ${settingsPath}: ${err.message}`);
      return 1;
    }
  }
  if (!settings.hooks || typeof settings.hooks !== 'object') settings.hooks = {};

  const cliPath = __filename;
  let changed = false;
  for (const [hookName, event] of Object.entries(HOOK_EVENTS)) {
    const command = `node "${cliPath}" event --source claude-code --event ${event}`;
    if (!Array.isArray(settings.hooks[hookName])) settings.hooks[hookName] = [];
    const exists = settings.hooks[hookName].some((entry) =>
      Array.isArray(entry.hooks) &&
      entry.hooks.some((h) =>
        typeof h.command === 'string' &&
        (h.command.includes('brainrotmaxxing') || h.command.includes(cliPath))
      )
    );
    if (exists) continue;
    settings.hooks[hookName].push({
      hooks: [{ type: 'command', command }],
    });
    changed = true;
  }

  if (!changed) {
    console.log(`BrainrotMaxxing hooks already installed in ${settingsPath}`);
    return 0;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  console.log(`BrainrotMaxxing hooks installed in ${settingsPath}`);
  return 0;
}

async function main() {
  const { args, port } = parseGlobal(process.argv.slice(2));
  const cmd = args[0];
  const rest = args.slice(1);

  switch (cmd) {
    case 'open': return cmdOpen(rest, port);
    case 'event': return cmdEvent(rest, port);
    case 'status': return cmdStatus(rest, port);
    case 'wrap': return cmdWrap(rest, port);
    case 'install-hooks': return cmdInstallHooks(rest, port);
    case 'help':
    case undefined:
      console.log(USAGE);
      return 0;
    default:
      console.error(`unknown command: ${cmd}\n`);
      console.log(USAGE);
      return 1;
  }
}

main().then(
  (code) => {
    // Let the event loop drain instead of process.exit(): tearing down a
    // resumed stdin handle mid-close crashes libuv on Windows.
    process.exitCode = code;
  },
  (err) => {
    console.error(err && err.message ? err.message : String(err));
    process.exitCode = 1;
  }
);
