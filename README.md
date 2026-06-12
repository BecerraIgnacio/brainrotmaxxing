# BrainrotMaxxing

Your AI needs human supervision. Until it does, you deserve brainrot.

BrainrotMaxxing is a tiny Electron daemon that plays short-form video (YouTube Shorts, TikTok, Reels — your call) while your AI coding agent grinds away, then **yanks you back the moment the agent needs you**:

1. You submit a prompt → a brainrot window opens and plays.
2. The agent needs input or finishes → playback **pauses first**, the window minimizes, and a desktop toast fires: *"Your AI needs human supervision."*
3. You reply → the window restores, the brainrot resumes. The loop is complete.

Integrations (Claude Code hooks, Codex notify, the VS Code extension, or the generic `wrap` command) only *emit events* over HTTP to `127.0.0.1:48400`. The daemon's state machine is the single decision point.

## Quickstart

```sh
git clone https://github.com/BecerraIgnacio/brainrotmaxxing.git
cd brainrotmaxxing
corepack enable pnpm   # one-time, if pnpm isn't installed (or: npm i -g pnpm)
pnpm install
pnpm dev               # starts the Electron daemon (tray icon + HTTP on 48400)
```

In a second terminal (use `brainrotmaxxing` instead of `node bin/cli.js` after `pnpm link --global`):

```sh
node bin/cli.js open --url "https://www.youtube.com/shorts"
```

### The acceptance test (do the loop by hand)

```sh
node bin/cli.js event --source manual --event prompt_submitted
# → window opens/restores and plays; status shows agent_running

node bin/cli.js event --source manual --event needs_input
# → video pauses FIRST, window minimizes, toast "Your AI needs human supervision."
#   status shows waiting_for_input

node bin/cli.js event --source manual --event prompt_submitted
# → window restores, playback resumes; status back to agent_running

node bin/cli.js status
```

## Settings

Stored as JSON at `%APPDATA%/brainrotmaxxing/settings.json` (Electron `userData`), deep-merged over these defaults:

| Key | Default | What it does |
|---|---|---|
| `brainrotUrl` | `"https://www.youtube.com/shorts"` | URL the brainrot window loads |
| `openOnPrompt` | `true` | Open/restore the window when the agent starts |
| `resumeOnPrompt` | `true` | Resume playback when the agent starts |
| `pauseOnInputNeeded` | `true` | Pause playback when the agent needs you |
| `onInputNeeded` | `"minimize"` | Window action when input is needed: `pause` \| `minimize` \| `hide` \| `close` |
| `pauseBeforeMinimize` | `true` | Guarantee pause happens before the window action |
| `notifyOnInputNeeded` | `true` | Desktop toast on `needs_input` / `agent_stopped` |
| `alwaysOnTop` | `true` | Keep the brainrot window on top |
| `miniPlayer` | `false` | Small 420×740 window pinned bottom-right instead of a normal window |
| `bossModeHotkey` | `"CommandOrControl+Shift+B"` | Global hotkey: instantly hide + pause; press again to restore |
| `port` (`BRAINROT_PORT`) | `48400` | Daemon HTTP port (loopback only) |

Why is `minimize` the default for `onInputNeeded`? Because `close` destroys the page — you lose your spot in the feed, playback position, and logins. Minimize keeps everything warm for the next resume. Invalid values fall back to `minimize`.

## Integrations

### Claude Code

```sh
node bin/cli.js install-hooks claude    # --global or --project
```

This merges hooks into your Claude Code settings: `UserPromptSubmit` → `prompt_submitted`, `Notification` → `needs_input`, `Stop`/`SubagentStop` → `agent_stopped`. Hooks are fire-and-forget with a short timeout — a stopped daemon never blocks or breaks Claude Code. Template lives in `integrations/claude-code/hooks.json`.

### Codex

Add a notify program to `~/.codex/config.toml`:

```toml
notify = ["node", "<repo>/integrations/codex/notify.js"]
```

Turn-complete maps to `agent_stopped`, approval requests to `needs_input`. Codex has no native prompt-submitted hook, so for full coverage run it wrapped: `brainrotmaxxing wrap -- codex`. See `integrations/codex/README.md`.

### VS Code / Cursor / Windsurf

A minimal extension in `integrations/vscode/`: a status bar item showing the daemon state (`Brainrot: idle / running / input needed`, click to resume) and commands to launch Claude Code / Codex / a custom agent in a wrapped terminal. See `integrations/vscode/README.md`.

### Anything else

```sh
brainrotmaxxing wrap -- <any agent command>
```

`wrap` posts `agent_started`, mirrors the child's output while scanning it for input/completion patterns (→ `needs_input` / `agent_stopped`), detects your reply on stdin (→ `user_replied`), and posts `agent_stopped` on exit.

## HTTP API

All endpoints bind `127.0.0.1:48400` only.

### `POST /event`

```sh
curl -X POST http://127.0.0.1:48400/event \
  -H "content-type: application/json" \
  -d '{"source":"manual","event":"needs_input","timestamp":"2026-06-12T15:00:00Z"}'
```

Events: `prompt_submitted`, `agent_started`, `agent_streaming`, `needs_input`, `agent_stopped`, `user_replied`, `pause_brainrot`, `resume_brainrot`. Returns `{ "ok": true, "state": "waiting_for_input" }`; unknown events get a 400.

### `GET /status`

```sh
curl http://127.0.0.1:48400/status
# { "state": "agent_running", "windowOpen": true, "settings": { ... } }
```

States: `idle` | `agent_running` | `waiting_for_input`.

### `POST /open`

```sh
curl -X POST http://127.0.0.1:48400/open \
  -H "content-type: application/json" \
  -d '{"url":"https://www.youtube.com/shorts"}'
```

Opens (or restores) the brainrot window; `url` is optional.

## State machine

```
                 prompt_submitted / agent_started /
                 agent_streaming (when not running)
        ┌────────────────────────────────────────────┐
        │                                            ▼
   ┌─────────┐                                ┌───────────────┐
   │  idle   │                                │ agent_running │◀─┐
   └─────────┘                                └───────┬───────┘  │
                                                      │          │ agent_streaming
              needs_input / agent_stopped /           │          │ (no-op)
              pause_brainrot (pause only,             │          │
              no minimize, no notify)                 ▼          │
                                          ┌────────────────────┐│
                                          │ waiting_for_input  │┘
                                          └─────────┬──────────┘
                                                    │
                 user_replied / resume_brainrot /   │
                 prompt_submitted                   ▼
                                            back to agent_running

  On needs_input:  pausePlayback  →  minimize/hide/close (onInputNeeded)  →  notify
                   (pause always runs BEFORE the window action;
                    repeated needs_input while waiting does not re-notify)
```

## Troubleshooting

- **Port busy / "daemon already running"** — only one daemon can own 48400. Check with `node bin/cli.js status`; kill the stale Electron process or set `BRAINROT_PORT` (and `brainrotmaxxing.port` in the VS Code extension) to another port.
- **Videos won't autoplay/resume** — the daemon launches Chromium with `autoplay-policy=no-user-gesture-required`, but some sites still demand one click. Click play once in the window; the session persists, so it sticks.
- **No Windows toasts** — Windows notifications require Focus Assist / Do Not Disturb to be off, and notifications enabled for the app (Settings → System → Notifications). The app sets its AppUserModelID (`com.brainrotmaxxing.app`); if toasts still don't show, toggle `notifyOnInputNeeded` off/on and restart the daemon.
- **Logged out of YouTube/TikTok every restart** — don't use `onInputNeeded: "close"`; minimize/hide keep the session alive.

## Development

```sh
pnpm dev      # run the daemon
node --test   # unit tests for the pure state machine (no Electron required)
```

## License

[MIT](LICENSE)
