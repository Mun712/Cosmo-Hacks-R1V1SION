const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

const paper = makePaper('KQTM');
const rightAnswer = (id) => {
  const { answer } = allParts(paper).find((part) => part.id === id);
  return String(answer.type === 'choice' ? answer.correct : answer.value);
};

// Answer the listed parts, one after another. Then do overtime for the rest,
// taking 30 seconds each, unless it is skipped.
function saved({ parts, seconds = 40, end = 300, overtime = true, date = '2027-01-02T10:00:00Z', ...more }) {
  const recording = newRecording('technique', 'KQTM', 300);
  let t = 0;
  for (const id of parts) {
    record(recording, t, 'open', id);
    t += seconds;
    record(recording, t, 'answer', id, rightAnswer(id));
  }
  endRecording(recording, end);
  if (overtime) for (const part of unfinishedParts(paper, recording)) recordOvertime(recording, part.id, 30, rightAnswer(part.id));
  return { ...recording, date, ...more };
}

test('a match is summed up correctly', () => {
  const summary = summarise(paper, saved({ parts: ['1', '2'], seconds: 100 }));
  assert.deepEqual([summary.score, summary.answered, summary.right, summary.used, summary.full], [4, 2, 2, 300, true]);
  assert.equal(summary.gap, summary.best - summary.score);
  assert.ok(summary.gap > 0);
});

test('only matches that used the time and finished overtime count as full', () => {
  const full = (options) => summarise(paper, saved(options)).full;
  assert.equal(full({ parts: ['1'] }), true);
  assert.equal(full({ parts: ['1'], end: 120 }), false, 'stopped early');
  assert.equal(full({ parts: ['1'], overtime: false }), false, 'skipped overtime');
  assert.equal(full({ parts: allParts(paper).map((p) => p.id), seconds: 5, end: 60 }), true, 'answered everything early');
});

test('rows are in date order, numbered, and count days without giving dates', () => {
  const rows = studyRows([
    saved({ parts: ['1'], date: '2027-01-05T09:00:00Z' }),
    saved({ parts: ['2'], date: '2027-01-02T10:00:00Z' }),
    saved({ parts: ['3'], date: '2027-01-02T22:00:00Z', against: 'ghost' }),
  ]);
  assert.deepEqual(rows.map((row) => [row.match, row.day, row.score]), [[1, 0, 1], [2, 0, 3], [3, 2, 3]]);
  assert.equal(rows[1].against, 'ghost');
});

test('races, damaged matches and unfinished matches are left out', () => {
  const good = saved({ parts: ['1'] });
  const rows = studyRows([null, 5, { mode: 'race' }, { mode: 'technique' }, { ...good, events: 'broken' }, { ...good, endedAt: null }, good]);
  assert.equal(rows.length, 1);
});

test('the saved summary is trusted, so changing questions later changes nothing', () => {
  const summary = { score: 9, best: 14, gap: 5, used: 300, choosing: 1, wasted: 2, answered: 5, right: 4, unfinished: 0, full: true };
  assert.equal(studyRows([saved({ parts: ['1'], summary })])[0].gap, 5);
});

const rowsWith = (gaps, full = () => true) => gaps.map((gap, i) => ({ gap, full: full(i) }));

test('the summary waits for enough full matches, then compares fairly', () => {
  assert.match(studySummary([]).title, /No full matches/);
  assert.match(studySummary(rowsWith([5], () => false)).title, /No full matches/);
  assert.equal(studySummary(rowsWith([5])).title, '1 full match');
  assert.match(studySummary(rowsWith([9, 8, 7, 3, 2])).text, /^Play 1 more/);
  const better = studySummary(rowsWith([9, 8, 7, 3, 2, 1]));
  assert.equal(better.title, '8.0 to 2.0');
  assert.match(better.text, /got smaller/);
  assert.match(studySummary(rowsWith([1, 1, 1, 5, 5, 5])).text, /got bigger/);
  assert.match(studySummary(rowsWith([4, 4, 4, 4, 4, 4])).text, /hasn’t changed/);
  // Match 4 was not a full match, so it must not affect the average.
  assert.equal(studySummary(rowsWith([9, 9, 9, 0, 3, 3, 3], (i) => i !== 3)).title, '9.0 to 3.0');
});

test('the CSV is tidy and anonymous', () => {
  const rows = studyRows([
    saved({ parts: ['1'], date: '2027-01-02T10:00:00Z', against: 'solo', name: 'Secret Name' }),
    saved({ parts: ['1', '2'], date: '2027-01-03T10:00:01Z', against: 'ghost', overtime: false }),
  ]);
  const csv = studyCsv(rows, 'ABCD');
  const lines = csv.trim().split('\n').map((line) => line.split(','));
  assert.equal(lines.length, 3);
  assert.ok(lines.every((line) => line.length === lines[0].length), 'every line has every column');
  const second = Object.fromEntries(lines[0].map((name, i) => [name, lines[2][i]]));
  assert.deepEqual([second.player, second.match, second.day, second.opponent, second.paper, second.full_match, second.score], ['ABCD', '2', '1', 'ghost', 'KQTM', '0', '4']);
  assert.ok(!/Secret|2027|undefined|NaN/.test(csv));
});

test('every choice gap in the CSV is best route minus score', () => {
  const rows = studyRows(['1', '2', '4c', '8'].map((id, i) => saved({ parts: [id], date: `2027-01-0${i + 2}T10:00:00Z` })));
  for (const row of rows) assert.equal(row.gap, row.best - row.score);
});
