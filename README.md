<div align="center">

# 🧠 BrainrotMaxxing

<img src="assets/me_irl.png" alt="me, supervising my AI agent" width="380" />

**Your AI needs human supervision. Until it does, you deserve brainrot.**

[![CI](https://github.com/BecerraIgnacio/brainrotmaxxing/actions/workflows/ci.yml/badge.svg)](https://github.com/BecerraIgnacio/brainrotmaxxing/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-purple.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/electron-33-9feaf9.svg)](https://www.electronjs.org/)
[![Brainrot](https://img.shields.io/badge/brainrot-maxxed-ff69b4.svg)](#faq)

</div>

---

## The problem

You prompt your AI coding agent. It says *"I'll analyze the codebase"* and disappears for 4 minutes. You alt-tab to YouTube Shorts. One reel becomes forty-seven. The agent finished 20 minutes ago and has been sitting there asking *"May I run `rm -rf node_modules`?"* into the void. Your tokens are burning. Your standup is in 8 minutes.

There is no cure. But there is **infrastructure**.

## The solution

BrainrotMaxxing is an Electron daemon that industrializes your doomscrolling:

1. 🚀 You submit a prompt → a brainrot window opens and **plays** (Shorts, TikTok, Reels — dealer's choice).
2. 🛑 The agent needs input or finishes → playback **pauses first**, the window minimizes, and a desktop toast slaps you back to reality: *"Your AI needs human supervision."*
3. ✍️ You reply → the window restores, the brainrot resumes, **exactly where you left it**.

You never miss an agent prompt again. You also never miss a reel. This is what peak performance looks like.

Integrations (Claude Code hooks, Codex notify, the VS Code extension, the generic `wrap` command) only *emit events* over HTTP to `127.0.0.1:48400`. The daemon's state machine is the single source of truth — your dopamine pipeline has an architecture diagram now.

## Quickstart

```sh
git clone https://github.com/BecerraIgnacio/brainrotmaxxing.git
cd brainrotmaxxing
corepack enable pnpm   # one-time, if pnpm isn't installed (or: npm i -g pnpm)
pnpm install
pnpm dev               # starts the daemon (tray icon + HTTP on 48400)
```

In a second terminal (use `brainrotmaxxing` instead of `node bin/cli.js` after `pnpm link --global`):

```sh
node bin/cli.js open --url "https://www.youtube.com/shorts"
```

### Try the loop by hand

```sh
node bin/cli.js event --source manual --event prompt_submitted
# → window opens and plays. you are now rotting. as intended.

node bin/cli.js event --source manual --event needs_input
# → video pauses FIRST, window minimizes, toast: "Your AI needs human supervision."

node bin/cli.js event --source manual --event prompt_submitted
# → window restores, playback resumes. the cycle of life continues.

node bin/cli.js status
```

## Integrations

### Claude Code (the good ending)

```sh
node bin/cli.js install-hooks claude    # --global or --project
```

Merges hooks into your Claude Code settings — fully automatic from then on:

| Claude Code hook | Event | Meaning |
|---|---|---|
| `UserPromptSubmit` | `prompt_submitted` | rot resumes |
| `Notification` | `needs_input` | rot pauses, you're needed |
| `Stop` / `SubagentStop` | `agent_stopped` | rot pauses, work's done |

Hooks are fire-and-forget with a 1.5s timeout — a stopped daemon **never** blocks or breaks Claude Code. Template in [`integrations/claude-code/`](integrations/claude-code/).

### Codex

Add a notify program to `~/.codex/config.toml`:

```toml
notify = ["node", "<repo>/integrations/codex/notify.js"]
```

Turn-complete → `agent_stopped`, approval requests → `needs_input`. Codex has no native prompt-submitted hook, so for full coverage run it wrapped: `brainrotmaxxing wrap -- codex`. See [`integrations/codex/`](integrations/codex/).

### VS Code / Cursor / Windsurf

A minimal extension in [`integrations/vscode/`](integrations/vscode/): a status bar item showing the daemon state (`Brainrot: idle / running / input needed` — click to resume) plus commands to launch Claude Code / Codex / a custom agent in a wrapped terminal.

### Literally anything else

```sh
brainrotmaxxing wrap -- <any agent command>
```

`wrap` posts `agent_started`, mirrors the child's output while scanning for input/completion patterns (→ `needs_input` / `agent_stopped`), detects your reply on stdin (→ `user_replied`), and posts `agent_stopped` on exit. If it prints to a terminal, it can feed your rot.

## Settings

JSON at `%APPDATA%/brainrotmaxxing/settings.json` (Electron `userData`), merged over these defaults:

| Key | Default | What it does |
|---|---|---|
| `brainrotUrl` | `"https://www.youtube.com/shorts"` | Your poison of choice |
| `openOnPrompt` | `true` | Open/restore the window when the agent starts |
| `resumeOnPrompt` | `true` | Resume playback when the agent starts |
| `pauseOnInputNeeded` | `true` | Pause playback when the agent needs you |
| `onInputNeeded` | `"minimize"` | Window action: `pause` \| `minimize` \| `hide` \| `close` |
| `pauseBeforeMinimize` | `true` | Guarantee pause happens before the window action |
| `notifyOnInputNeeded` | `true` | Desktop toast on `needs_input` / `agent_stopped` |
| `alwaysOnTop` | `true` | Brainrot above all. Literally |
| `miniPlayer` | `false` | 420×740 window pinned bottom-right, phone-shaped, as nature intended |
| `bossModeHotkey` | `"CommandOrControl+Shift+B"` | Panic button: instantly hide + pause. Press again to restore |
| `port` (`BRAINROT_PORT`) | `48400` | Daemon HTTP port (loopback only) |

> **Why is `minimize` the default and not `close`?** Because `close` destroys the page — your spot in the feed, playback position, and logins, gone. Minimize keeps everything warm for the next resume. We take feed continuity *seriously* here. Invalid values fall back to `minimize`.

## HTTP API

All endpoints bind `127.0.0.1:48400` only. Your brainrot is not exposed to the network. You're welcome.

### `POST /event`

```sh
curl -X POST http://127.0.0.1:48400/event \
  -H "content-type: application/json" \
  -d '{"source":"manual","event":"needs_input","timestamp":"2026-06-12T15:00:00Z"}'
```

Events: `prompt_submitted`, `agent_started`, `agent_streaming`, `needs_input`, `agent_stopped`, `user_replied`, `pause_brainrot`, `resume_brainrot`. Returns `{ "ok": true, "state": "waiting_for_input" }`; unknown events get a 400 and a moment of silence.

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

## The state machine

Yes, your doomscrolling has a formally specified state machine. With 19 unit tests. We are not the same.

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
                   (pause ALWAYS runs before the window action;
                    repeated needs_input while waiting does not re-notify)
```

## FAQ

**Is this good for me?**
No.

**Will it boost my productivity?**
Your agent's idle-prompt latency drops to near zero, so technically... yes? Don't fact-check this.

**My boss walked in.**
`Ctrl+Shift+B`. That's why it's called boss mode. Window hides, video pauses, you were reviewing the codebase the whole time.

**Can I use it with something that isn't an AI agent?**
`brainrotmaxxing wrap -- cargo build` is between you and your god.

**Why not just MCP?**
MCP would make the *agent* responsible for your entertainment. Detection belongs in hooks, wrappers, and editor integrations — deterministic, zero tokens, works even when the model is having a moment.

## Troubleshooting

- **Port busy / "daemon already running"** — only one daemon can own 48400. Check with `node bin/cli.js status`; kill the stale Electron process or set `BRAINROT_PORT` (and `brainrotmaxxing.port` in the VS Code extension) to another port.
- **Videos won't autoplay/resume** — the daemon launches Chromium with `autoplay-policy=no-user-gesture-required`, but some sites still demand one click. Click play once; the session persists, so it sticks.
- **No Windows toasts** — turn off Focus Assist / Do Not Disturb and enable notifications for the app (Settings → System → Notifications). The app sets its AppUserModelID (`com.brainrotmaxxing.app`); if toasts still don't show, toggle `notifyOnInputNeeded` off/on and restart the daemon.
- **Logged out of YouTube/TikTok every restart** — you used `onInputNeeded: "close"`, didn't you. Use minimize/hide; they keep the session alive.

## Development

```sh
pnpm dev      # run the daemon
node --test   # 19 unit tests for the pure state machine (no Electron required)
```

PRs welcome. Especially ones that add more brainrot sources.

## License

[MIT](LICENSE) — rot responsibly.
