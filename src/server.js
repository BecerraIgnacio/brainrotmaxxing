'use strict';

const http = require('node:http');
const { app } = require('electron');
const settings = require('./settings');
const { SUPPORTED_EVENTS } = require('./state-machine');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function startServer({ onEvent, getStatus, openWindow }) {
  const port = settings.get().port;

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'POST' && req.url === '/event') {
        let body;
        try {
          body = JSON.parse(await readBody(req));
        } catch {
          return send(res, 400, { ok: false, error: 'invalid JSON' });
        }
        const { source, event } = body || {};
        if (!SUPPORTED_EVENTS.has(event)) {
          return send(res, 400, { ok: false, error: `unsupported event: ${event}` });
        }
        const state = onEvent(event, source);
        return send(res, 200, { ok: true, state });
      }

      if (req.method === 'GET' && req.url === '/status') {
        return send(res, 200, getStatus());
      }

      if (req.method === 'POST' && req.url === '/open') {
        let body = {};
        try {
          const raw = await readBody(req);
          if (raw) body = JSON.parse(raw);
        } catch {
          return send(res, 400, { ok: false, error: 'invalid JSON' });
        }
        openWindow(body && body.url);
        return send(res, 200, { ok: true });
      }

      return send(res, 404, { ok: false, error: 'not found' });
    } catch (err) {
      return send(res, 500, { ok: false, error: err.message });
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`[brainrotmaxxing] daemon already running on port ${port}`);
      app.quit();
      return;
    }
    console.error('[brainrotmaxxing] server error:', err.message);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[brainrotmaxxing] listening on http://127.0.0.1:${port}`);
  });

  return server;
}

module.exports = { startServer };
