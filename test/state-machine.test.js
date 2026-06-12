'use strict';

const test = require('node:test');
const assert = require('node:assert');
const {
  STATES,
  SUPPORTED_EVENTS,
  ON_INPUT_NEEDED_VALUES,
  transition,
} = require('../src/state-machine.js');

function defaults(overrides) {
  return Object.assign(
    {
      openOnPrompt: true,
      resumeOnPrompt: true,
      pauseOnInputNeeded: true,
      onInputNeeded: 'minimize',
      pauseBeforeMinimize: true,
      notifyOnInputNeeded: true,
    },
    overrides
  );
}

test('exports the expected API surface', () => {
  assert.deepStrictEqual(STATES, {
    IDLE: 'idle',
    AGENT_RUNNING: 'agent_running',
    WAITING_FOR_INPUT: 'waiting_for_input',
  });
  assert.ok(SUPPORTED_EVENTS instanceof Set);
  assert.strictEqual(SUPPORTED_EVENTS.size, 8);
  assert.deepStrictEqual(
    [...ON_INPUT_NEEDED_VALUES].sort(),
    ['close', 'hide', 'minimize', 'pause']
  );
});

test('idle + prompt_submitted -> agent_running with open then resume', () => {
  const r = transition(STATES.IDLE, 'prompt_submitted', defaults());
  assert.strictEqual(r.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(r.actions, ['openOrRestoreWindow', 'resumePlayback']);
  assert.strictEqual(r.error, undefined);
});

test('agent_running + needs_input -> waiting_for_input, pause before minimize, with notify', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults());
  assert.strictEqual(r.state, STATES.WAITING_FOR_INPUT);
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'minimizeWindow', 'notify']);
  assert.ok(
    r.actions.indexOf('pausePlayback') < r.actions.indexOf('minimizeWindow'),
    'pause must come before minimize'
  );
});

test('repeated needs_input while waiting_for_input does not notify again', () => {
  const r = transition(STATES.WAITING_FOR_INPUT, 'needs_input', defaults());
  assert.strictEqual(r.state, STATES.WAITING_FOR_INPUT);
  assert.ok(!r.actions.includes('notify'));
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'minimizeWindow']);
});

test('onInputNeeded: pause performs no window action', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ onInputNeeded: 'pause' }));
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'notify']);
});

test('onInputNeeded: hide maps to hideWindow', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ onInputNeeded: 'hide' }));
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'hideWindow', 'notify']);
});

test('onInputNeeded: close maps to closeWindow', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ onInputNeeded: 'close' }));
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'closeWindow', 'notify']);
});

test('invalid onInputNeeded falls back to minimize', () => {
  for (const bad of ['explode', '', null, undefined, 42]) {
    const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ onInputNeeded: bad }));
    assert.deepStrictEqual(r.actions, ['pausePlayback', 'minimizeWindow', 'notify']);
  }
});

test('pause_brainrot only pauses: no notify, no minimize', () => {
  const r = transition(STATES.AGENT_RUNNING, 'pause_brainrot', defaults());
  assert.strictEqual(r.state, STATES.WAITING_FOR_INPUT);
  assert.deepStrictEqual(r.actions, ['pausePlayback']);
});

test('resume_brainrot -> agent_running', () => {
  const r = transition(STATES.WAITING_FOR_INPUT, 'resume_brainrot', defaults());
  assert.strictEqual(r.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(r.actions, ['openOrRestoreWindow', 'resumePlayback']);
});

test('user_replied -> agent_running', () => {
  const r = transition(STATES.WAITING_FOR_INPUT, 'user_replied', defaults());
  assert.strictEqual(r.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(r.actions, ['openOrRestoreWindow', 'resumePlayback']);
});

test('agent_streaming is a no-op while agent_running', () => {
  const r = transition(STATES.AGENT_RUNNING, 'agent_streaming', defaults());
  assert.strictEqual(r.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(r.actions, []);
});

test('agent_streaming in idle acts like agent_started', () => {
  const streaming = transition(STATES.IDLE, 'agent_streaming', defaults());
  const started = transition(STATES.IDLE, 'agent_started', defaults());
  assert.deepStrictEqual(streaming, started);
  assert.strictEqual(streaming.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(streaming.actions, ['openOrRestoreWindow', 'resumePlayback']);
});

test('unsupported event keeps state, no actions, sets error', () => {
  const r = transition(STATES.AGENT_RUNNING, 'coffee_break', defaults());
  assert.strictEqual(r.state, STATES.AGENT_RUNNING);
  assert.deepStrictEqual(r.actions, []);
  assert.match(r.error, /unsupported event/);
});

test('openOnPrompt:false omits openOrRestoreWindow', () => {
  const r = transition(STATES.IDLE, 'prompt_submitted', defaults({ openOnPrompt: false }));
  assert.deepStrictEqual(r.actions, ['resumePlayback']);
});

test('resumeOnPrompt:false omits resumePlayback', () => {
  const r = transition(STATES.IDLE, 'prompt_submitted', defaults({ resumeOnPrompt: false }));
  assert.deepStrictEqual(r.actions, ['openOrRestoreWindow']);
});

test('pauseOnInputNeeded:false omits pausePlayback', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ pauseOnInputNeeded: false }));
  assert.deepStrictEqual(r.actions, ['minimizeWindow', 'notify']);
});

test('notifyOnInputNeeded:false omits notify', () => {
  const r = transition(STATES.AGENT_RUNNING, 'needs_input', defaults({ notifyOnInputNeeded: false }));
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'minimizeWindow']);
});

test('agent_stopped behaves like needs_input (pause family)', () => {
  const r = transition(STATES.AGENT_RUNNING, 'agent_stopped', defaults());
  assert.strictEqual(r.state, STATES.WAITING_FOR_INPUT);
  assert.deepStrictEqual(r.actions, ['pausePlayback', 'minimizeWindow', 'notify']);
});
