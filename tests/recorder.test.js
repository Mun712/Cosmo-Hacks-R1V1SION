const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

test('time is split between parts and choosing, and adds up to the match', () => {
  const recording = newRecording('technique', 'TEST', 300);
  record(recording, 5, 'open', '3');
  record(recording, 65, 'open', null);
  record(recording, 70, 'open', '9a');
  record(recording, 100, 'open', '3');
  endRecording(recording, 300);
  assert.deepEqual(secondsPerPart(recording), { choosing: 10, 3: 260, '9a': 30 });
});

test('nothing is accepted after time runs out', () => {
  const recording = newRecording('technique', 'TEST', 300);
  assert.equal(record(recording, 300, 'answer', '1', '5'), true);
  assert.equal(record(recording, 300.01, 'answer', '1', '6'), false);
  endRecording(recording, 312);
  assert.equal(recording.endedAt, 300);
  assert.equal(record(recording, 299, 'answer', '1', '7'), false);
  assert.equal(finalAnswers(recording)[1], '5');
});

test('handing in early stops the clock early', () => {
  const recording = newRecording('technique', 'TEST', 300);
  record(recording, 20, 'open', '1');
  endRecording(recording, 50);
  assert.deepEqual(secondsPerPart(recording), { choosing: 20, 1: 30 });
});
