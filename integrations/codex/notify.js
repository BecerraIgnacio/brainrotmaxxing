#!/usr/bin/env node
'use strict';

const PORT = process.env.BRAINROT_PORT || 48400;
const TIMEOUT_MS = 1500;

async function send(event) {
  await fetch(`http://127.0.0.1:${PORT}/event`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      source: 'codex',
      event,
      timestamp: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function main() {
  const raw = process.argv[process.argv.length - 1];
  if (!raw) return;
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return;
  }
  const type = String(payload.type || payload['notification-type'] || '');
  if (type === 'agent-turn-complete') {
    await send('agent_stopped');
  } else if (type.includes('approval')) {
    await send('needs_input');
  }
}

main().catch(() => {}).finally(() => process.exit(0));
