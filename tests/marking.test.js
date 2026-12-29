const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

test('readNumber accepts the ways a student might type a number', () => {
  const cases = {
    '3': 3, ' 3 ': 3, '-3': -3, '−3': -3, '0.5': 0.5, '.5': 0.5, '5.': 5,
    '1/2': 0.5, '-7/2': -3.5, '7/-2': -3.5, '1 / 4': 0.25, '1,200': 1200,
    '24,000.5': 24000.5, 'x = 3': 3, 'k=-2': -2,
  };
  for (const [typed, value] of Object.entries(cases)) assert.equal(readNumber(typed), value, typed);
});

test('readNumber refuses anything it cannot read', () => {
  for (const typed of ['', 'abc', '1/0', '1/2/3', '--3', '3x', '1,2', '3 or 4', '.', '-']) {
    assert.equal(readNumber(typed), null, typed);
  }
});

test('exact answers accept equal forms only', () => {
  const half = exact(1, 2);
  for (const typed of ['0.5', '1/2', '2/4', '.50']) assert.ok(isRight(half, typed), typed);
  for (const typed of ['0.51', '0.499', '-1/2', '', 'half']) assert.ok(!isRight(half, typed), typed);
  assert.ok(isRight(exact(1, 3), '1/3'));
  assert.ok(!isRight(exact(1, 3), '0.333'), 'a rounded decimal is not exact');
});

test('3 significant figure answers accept anything that rounds correctly', () => {
  const x = sf3(2.4571);
  for (const typed of ['2.46', '2.457', '2.4571', '2.460']) assert.ok(isRight(x, typed), typed);
  for (const typed of ['2.45', '2.47', '2.5', '2', '-2.46']) assert.ok(!isRight(x, typed), typed);
  assert.ok(isRight(sf3(1.0052), '1.005'), 'more figures than needed is fine');
  assert.ok(isRight(sf3(148.35), '148'));
  assert.ok(!isRight(sf3(148.35), '149'));
  assert.ok(isRight(sf3(0.05123), '0.0512'));
});

test('multiple choice checks the option number', () => {
  const answer = { type: 'choice', options: ['a', 'b', 'c', 'd'], correct: 2 };
  assert.ok(isRight(answer, '2'));
  assert.ok(!isRight(answer, '0'));
  assert.ok(!isRight(answer, ''));
  assert.ok(!isRight({ ...answer, correct: 0 }, undefined));
});

// A tiny made-up paper: question 1 is worth 1 mark, question 2 is worth 3.
const paper = {
  questions: [
    { parts: [{ id: '1', marks: 1, answer: exact(5) }] },
    { parts: [{ id: '2', marks: 3, answer: exact(7) }] },
  ],
};
function play(events, end = 300) {
  const recording = newRecording('technique', 'TEST', 300);
  for (const [t, type, part, value] of events) record(recording, t, type, part, value);
  endRecording(recording, end);
  return recording;
}

test('a match adds up marks, not questions', () => {
  const result = markMatch(paper, play([
    [10, 'open', '2'], [50, 'answer', '2', '7'], [51, 'open', '1'], [60, 'answer', '1', '4'],
  ]));
  assert.equal(result.total, 3);
  assert.equal(result.outOf, 4);
  assert.equal(result.correct, 1);
  assert.equal(result.wrong, 1);
});

test('only the last answer to a question counts', () => {
  const result = markMatch(paper, play([[10, 'answer', '2', '7'], [20, 'answer', '2', '8']]));
  assert.equal(result.total, 0);
});

test('clearing an answer leaves the question unanswered, not wrong', () => {
  const result = markMatch(paper, play([[10, 'answer', '1', '4'], [20, 'answer', '1', '']]));
  assert.equal(result.wrong, 0);
});

test('an empty match scores 0', () => {
  const result = markMatch(paper, play([]));
  assert.deepEqual([result.total, result.correct, result.wrong, result.reachedAt], [0, 0, 0, 0]);
});

test('reachedAt is when the final score was last reached, for tie-breaks', () => {
  const recording = play([
    [10, 'answer', '1', '5'], // 1
    [20, 'answer', '2', '7'], // 4
    [30, 'answer', '2', '8'], // back to 1
    [40, 'answer', '2', '7'], // 4 again
    [50, 'answer', '2', '7.0'], // still right, so no change
  ]);
  assert.deepEqual(scoreOverTime(paper, recording).map((c) => c.score), [1, 4, 1, 4]);
  assert.equal(markMatch(paper, recording).reachedAt, 40);
});
