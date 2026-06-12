'use strict';

// Pure state machine for the brainrot loop. No Electron imports — unit-testable.
//
// States: idle -> agent_running -> waiting_for_input -> agent_running -> ...
//
// transition(state, event, settings) returns { state, actions } where actions
// is an ordered list of side effects for the caller to execute. Order matters:
// playback must pause BEFORE the window is minimized/hidden/closed.

const STATES = {
  IDLE: 'idle',
  AGENT_RUNNING: 'agent_running',
  WAITING_FOR_INPUT: 'waiting_for_input',
};

const RESUME_EVENTS = new Set([
  'prompt_submitted',
  'agent_started',
  'user_replied',
  'resume_brainrot',
]);

const PAUSE_EVENTS = new Set(['needs_input', 'agent_stopped', 'pause_brainrot']);

const SUPPORTED_EVENTS = new Set([
  ...RESUME_EVENTS,
  ...PAUSE_EVENTS,
  'agent_streaming',
]);

const ON_INPUT_NEEDED_VALUES = new Set(['pause', 'minimize', 'hide', 'close']);

function transition(state, event, settings) {
  if (!SUPPORTED_EVENTS.has(event)) {
    return { state, actions: [], error: `unsupported event: ${event}` };
  }

  if (event === 'agent_streaming') {
    // No-op while already running; otherwise treat as a missed agent_started.
    if (state === STATES.AGENT_RUNNING) return { state, actions: [] };
    event = 'agent_started';
  }

  if (RESUME_EVENTS.has(event)) {
    const actions = [];
    if (settings.openOnPrompt) actions.push('openOrRestoreWindow');
    if (settings.resumeOnPrompt) actions.push('resumePlayback');
    return { state: STATES.AGENT_RUNNING, actions };
  }

  // Pause-family events.
  if (event === 'pause_brainrot') {
    // Manual pause: only pause playback, never minimize/notify.
    return { state: STATES.WAITING_FOR_INPUT, actions: ['pausePlayback'] };
  }

  const actions = [];
  if (settings.pauseOnInputNeeded) actions.push('pausePlayback');
  const onInputNeeded = ON_INPUT_NEEDED_VALUES.has(settings.onInputNeeded)
    ? settings.onInputNeeded
    : 'minimize';
  if (onInputNeeded !== 'pause') {
    actions.push({ minimize: 'minimizeWindow', hide: 'hideWindow', close: 'closeWindow' }[onInputNeeded]);
  }
  // Only notify on the transition into waiting_for_input; repeated needs_input
  // events while already waiting stay quiet (caller also rate-limits).
  if (settings.notifyOnInputNeeded && state !== STATES.WAITING_FOR_INPUT) {
    actions.push('notify');
  }
  return { state: STATES.WAITING_FOR_INPUT, actions };
}

module.exports = { STATES, SUPPORTED_EVENTS, ON_INPUT_NEEDED_VALUES, transition };
