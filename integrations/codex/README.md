# BrainrotMaxxing × Codex

`notify.js` is a zero-dependency Node script used as Codex's `notify` program.
Codex invokes it with a JSON payload; the script forwards the relevant events to
the BrainrotMaxxing daemon at `http://127.0.0.1:48400`.

## Setup

Add to `~/.codex/config.toml` (use the absolute path to this repo; on Windows
use forward slashes or escaped backslashes):

```toml
notify = ["node", "<ABSOLUTE_PATH>/integrations/codex/notify.js"]
```

## Event mapping

| Codex notification              | BrainrotMaxxing event |
| ------------------------------- | --------------------- |
| `agent-turn-complete`           | `agent_stopped`       |
| `approval` / approval-requested | `needs_input`         |

The script is fire-and-forget: ~1.5s timeout, swallows all errors, always exits 0.
A stopped daemon never affects Codex.

## Full loop (start / input / stop)

Codex has no native "prompt submitted" hook, so `notify` alone can't trigger
`agent_started`. For the complete loop, run Codex through the wrapper, which
detects start, input prompts, and completion from terminal output:

```sh
brainrotmaxxing wrap -- codex
# or, without linking the bin:
node <ABSOLUTE_PATH>/bin/cli.js wrap -- codex
```
