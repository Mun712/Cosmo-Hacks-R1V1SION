const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

function sample(mode = 'technique', variant = 0) {
  const recording = newRecording(mode, 'KQTM', 300, variant);
  record(recording, 3.21, 'open', '1');
  record(recording, 40.04, 'answer', '1', '27');
  record(recording, 40.05, 'open', '2');
  record(recording, 99.99, 'answer', '2', '−7/2');
  if (mode === 'technique') record(recording, 100, 'open', null);
  endRecording(recording, 300);
  if (mode === 'technique') recordOvertime(recording, '4a', 12.3, '7');
  return recording;
}
// Pack any object at all, the way someone tampering with a link would.
const packRaw = (object) => Buffer.from(JSON.stringify(object)).toString('base64url');
const unpackRaw = (text) => JSON.parse(Buffer.from(text, 'base64url').toString());

test('a ghost survives being packed and unpacked', () => {
  for (const mode of ['technique', 'race']) {
    for (const variant of [0, 3]) {
      const original = sample(mode, variant);
      const ghost = readGhost(packGhost(original, 'Zoë 😀'));
      assert.equal(ghost.name, 'Zoë 😀');
      assert.deepEqual([ghost.mode, ghost.code, ghost.variant, ghost.endedAt], [mode, 'KQTM', variant, 300]);
      assert.deepEqual(finalAnswers(ghost), finalAnswers(original));
      assert.equal(markMatch(paperFor(ghost), ghost).total, markMatch(paperFor(original), original).total);
      assert.deepEqual(Object.keys(ghost.overtime), Object.keys(original.overtime));
    }
  }
});

test('a whole link can be pasted, with spaces around it', () => {
  const packed = packGhost(sample(), 'Sam');
  assert.equal(readGhost(`  https://example.com/play/#${packed}\n`).name, 'Sam');
  assert.match(packed, /^[A-Za-z0-9_-]+$/, 'safe in a link');
  assert.ok(packed.length < 1000);
});

test('nonsense is refused, not crashed on', () => {
  for (const text of ['', '   ', '#', 'hello', 'https://example.com', '%%%%', 'e30', packRaw(null), packRaw([]), packRaw(5), 'A'.repeat(30000)]) {
    assert.equal(readGhost(text), null, text.slice(0, 40));
  }
});

test('a tampered ghost is refused', () => {
  const good = unpackRaw(packGhost(sample(), 'Sam'));
  const bad = (change) => readGhost(packRaw({ ...good, ...change }));
  assert.ok(bad({}), 'the untouched copy is fine');
  assert.equal(bad({ m: 'cheat' }), null);
  assert.equal(bad({ c: 'K0TM' }), null);
  assert.equal(bad({ v: -1 }), null);
  assert.equal(bad({ v: 1.5 }), null);
  assert.equal(bad({ z: 400 }), null);
  assert.equal(bad({ z: null }), null);
  assert.equal(bad({ e: [] }), null);
  assert.equal(bad({ e: [[5, null]] }), null, 'must start at 0');
  assert.equal(bad({ e: [[0, null], [50, '1'], [20, '2']] }), null, 'time cannot go backwards');
  assert.equal(bad({ e: [[0, null], [301, '1']] }), null, 'after time');
  assert.equal(bad({ e: [[0, null], [5, '99']] }), null, 'no such question');
  assert.equal(bad({ e: [[0, null], [5, '1', 27]] }), null, 'answers are text');
  assert.equal(bad({ e: [[0, null], [5, '1', 'x'.repeat(21)]] }), null, 'far too long');
  assert.equal(bad({ e: [[0, null], [5, null, '27']] }), null);
  assert.equal(bad({ o: [['99', 5, '1']] }), null);
  assert.equal(bad({ o: [['4a', -5, '1']] }), null);
  assert.equal(bad({ n: { evil: true } }).name, '', 'a name that is not text is dropped');
  assert.equal(bad({ n: 'x'.repeat(500) }).name.length, 20);
});

test('recordings saved by earlier versions still load', () => {
  const { variant, overtime, ...old } = sample();
  const ghost = checkRecording(old);
  assert.equal(ghost.variant, 0);
  assert.deepEqual(ghost.overtime, {});
});

test('variants keep the questions and change the numbers', () => {
  const kinds = (paper) => paper.questions.map((q) => q.templateId);
  for (const make of [makePaper, makeRace]) {
    const [first, second, third] = [0, 1, 2].map((variant) => make('KQTM', variant));
    assert.deepEqual(kinds(first), kinds(second));
    assert.deepEqual(kinds(first), kinds(third));
    assert.notDeepEqual(first.questions.map((q) => q.given), second.questions.map((q) => q.given));
    assert.notDeepEqual(second.questions.map((q) => q.given), third.questions.map((q) => q.given));
    assert.deepEqual(make('KQTM', 2), third, 'and are repeatable');
  }
});

test('the winner rules', () => {
  const result = (total, reachedAt, correct = 0, wrong = 0) => ({ total, reachedAt, correct, wrong });
  assert.equal(winner(result(9, 200), result(7, 20), 'technique'), 'first');
  assert.equal(winner(result(7, 20), result(9, 200), 'technique'), 'second');
  assert.equal(winner(result(9, 200), result(9, 150), 'technique'), 'second', 'reached it first');
  assert.equal(winner(result(0, 0), result(0, 0), 'technique'), 'draw');
  assert.equal(winner(result(9, 1, 3), result(5, 9, 4), 'race'), 'second', 'a race counts questions');
  assert.equal(winner(result(0, 9, 4, 1), result(0, 5, 4, 2), 'race'), 'first', 'fewest wrong');
  assert.equal(winner(result(0, 9, 4, 1), result(0, 5, 4, 1), 'race'), 'second', 'then the quickest');
});

test('the ghost status follows the recording and gives no marks away', () => {
  const recording = sample();
  const paper = paperFor(recording);
  assert.equal(ghostStatus(paper, recording, 0), 'choosing, 0 answered');
  assert.equal(ghostStatus(paper, recording, 10), 'on 1, 0 answered');
  assert.equal(ghostStatus(paper, recording, 60), 'on 2, 1 answered');
  assert.equal(ghostStatus(paper, recording, 200), 'choosing, 2 answered');
  assert.equal(ghostStatus(paper, recording, 300), 'finished');
});
