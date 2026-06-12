# BrainrotMaxxing × Claude Code

Hooks that tell the BrainrotMaxxing daemon what Claude Code is doing, so brainrot
plays while the agent works and pauses when it needs you.

## Install

From the repo root:

```sh
# user-wide (~/.claude/settings.json) — default
node bin/cli.js install-hooks claude

# or only for the current project (./.claude/settings.json)
node bin/cli.js install-hooks claude --project
```

The installer merges into your existing settings (nothing is overwritten) and is
idempotent — running it twice won't duplicate entries. It writes the absolute
path to `bin/cli.js`, so re-run it if you move the repo.

`hooks.json` in this folder is a documentation template of what gets installed
(`<ABSOLUTE_PATH_TO_REPO>` is filled in automatically by the installer).

## Hook → event mapping

| Claude Code hook   | BrainrotMaxxing event | Effect in the daemon                          |
| ------------------ | --------------------- | --------------------------------------------- |
| `UserPromptSubmit` | `prompt_submitted`    | open/restore the brainrot window, resume play |
| `Notification`     | `needs_input`         | pause, minimize, desktop notification         |
| `Stop`             | `agent_stopped`       | pause, minimize, desktop notification         |
| `SubagentStop`     | `agent_stopped`       | same as `Stop`                                |

## Fire-and-forget

Hooks are fire-and-forget: the CLI uses a ~1.5s timeout, swallows all connection
errors, and always exits 0. If the daemon isn't running, the hooks are silent
no-ops — they will never block, slow down, or break Claude Code.
