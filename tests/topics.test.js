const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./load.js');

test('no two files use the same name for different things', () => {
  // All the files share one space, so a repeated name silently replaces the first.
  const folder = path.join(__dirname, '..', 'js');
  const seen = {};
  for (const file of fs.readdirSync(folder)) {
    const code = fs.readFileSync(path.join(folder, file), 'utf8');
    for (const [, name] of code.matchAll(/^(?:async function|function|const|let) ([\w$]+)/gm)) {
      assert.ok(!seen[name], `${name} is in both ${seen[name]} and ${file}`);
      seen[name] = file;
    }
  }
});

test('every question is in exactly one topic group', () => {
  const grouped = Object.values(TOPIC_GROUPS).flat();
  assert.equal(new Set(grouped).size, grouped.length);
  assert.deepEqual([...grouped].sort(), TEMPLATES.map((t) => t.id).sort());
  assert.equal(groupOf('chord-2'), 'Graphs, circles and vectors');
});

test('a saved match has broad topics, no names and the right marks', () => {
  const paper = makePaper('KQTM');
  const recording = newRecording('technique', 'KQTM', 300);
  recording.name = 'Secret';
  record(recording, 0, 'open', '1');
  record(recording, 50, 'answer', '1', '27');
  record(recording, 50, 'open', '2');
  endRecording(recording, 300);
  recordOvertime(recording, '2', 20, '6');
  const { p_match: match, p_answers: answers } = matchToSave(paper, recording, 'solo', null, 'solo');
  assert.equal(match.score, 3);
  assert.deepEqual(answers.map((a) => [a.part_id, a.topic, a.result, a.marks, a.overtime_right]), [
    ['1', 'Differentiation', 'right', 3, null],
    ['2', 'Exponentials and logs', 'skipped', 0, true],
  ]);
  assert.ok(!JSON.stringify([match, answers]).includes('Secret'));
});

const row = (topic, knew, met) => ({ topic, right_in_match: knew, wrong_in_match: met - knew, skipped: 0, knew_it: knew, percent_known: (100 * knew) / met });

test('the page recommends the weakest topic with enough questions', () => {
  assert.equal(topicsSummary([]).title, 'No topics yet');
  assert.equal(topicsSummary([row('Algebra', 0, 2)]).title, 'Keep playing');
  const summary = topicsSummary([row('Integration', 0, 1), row('Trigonometry', 2, 8), row('Algebra', 9, 10)]);
  assert.equal(summary.title, 'Trigonometry');
  assert.match(summary.text, /2 of the 8/);
  assert.equal(topicsSummary([row('Algebra', 5, 5)]).title, 'Nothing weak yet');
});

test('text from the database is never treated as HTML', () => {
  const html = topicsHtml([row('<img src=x>', 1, 4)]);
  assert.ok(!html.includes('<img'));
});
