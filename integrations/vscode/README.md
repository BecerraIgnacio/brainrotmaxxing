# BrainrotMaxxing for VS Code / Cursor / Windsurf

Status bar indicator + one-click agent launchers for the [BrainrotMaxxing](../../README.md) daemon. Plain JS, zero dependencies, stable VS Code API only — works unmodified in Cursor and Windsurf.

## What it does

- **Status bar item** (bottom right) polls the daemon every 2 seconds:
  - `Brainrot: idle` / `Brainrot: running` / `Brainrot: input needed`
  - `Brainrot: off` when the daemon isn't running
  - Click it to send `resume_brainrot` (restores the window and resumes playback)
- **Commands** (Ctrl+Shift+P):
  - `BrainrotMaxxing: Run Claude Code` — opens a terminal running `brainrotmaxxing wrap -- claude`
  - `BrainrotMaxxing: Run Codex` — `brainrotmaxxing wrap -- codex`
  - `BrainrotMaxxing: Run Custom Agent` — wraps the command from your settings
  - `BrainrotMaxxing: Open Brainrot Window` — `POST /open` to the daemon

The extension does **not** detect agent activity itself — the `brainrotmaxxing wrap` wrapper does the event detection (start/needs-input/stop) by watching the agent's output and posting events to the daemon.

## Install

Option A — package and install:

```sh
cd integrations/vscode
npx @vscode/vsce package
code --install-extension brainrotmaxxing-vscode-0.1.0.vsix
```

(For Cursor/Windsurf, replace `code` with `cursor` / `windsurf`.)

Option B — run from source: open this folder in VS Code and press **F5** (Extension Development Host).

## Settings

| Setting | Default | Description |
|---|---|---|
| `brainrotmaxxing.customAgentCommand` | `""` | Command launched by *Run Custom Agent* (wrapped by the CLI) |
| `brainrotmaxxing.cliPath` | `"brainrotmaxxing"` | Path to the CLI; use `node <abs-path>/bin/cli.js` if not globally linked |
| `brainrotmaxxing.port` | `48400` | Local daemon port |
