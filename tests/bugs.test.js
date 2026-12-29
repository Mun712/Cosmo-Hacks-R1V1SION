// Bugs found while testing. Each one has a test so it cannot come back.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
require('./load.js');

test('mixed numbers are read properly, not squashed together', () => {
  assert.equal(readNumber('3 1/2'), 3.5);
  assert.equal(readNumber('-3 1/2'), -3.5);
  assert.equal(readNumber('−2  3 / 4'), -2.75);
  assert.equal(readNumber('x = 1 1/3'), 4 / 3);
  assert.ok(isRight(exact(7, 2), '3 1/2'));
  for (const unclear of ['3 4', '3 5/2', '3 1/0', '1 2 3', '3.5 1/2', '3 1/2/3']) assert.equal(readNumber(unclear), null, unclear);
  assert.equal(readNumber('12 000'), 12000, 'a space between thousands is still fine');
  assert.equal(readNumber('1 / 4'), 0.25);
  assert.equal(readNumber('- 3'), -3);
});

test('a rounded answer to an exact question is spotted, so it can be explained', () => {
  const answer = exact(7, 3);
  for (const typed of ['2.33', '2.3', '2.333333']) {
    assert.ok(!isRight(answer, typed));
    assert.ok(isRounded(answer, typed), typed);
  }
  for (const typed of ['2.34', '2', '7/3', '5', '', 'abc']) assert.ok(!isRounded(answer, typed), typed);
  assert.ok(!isRounded(sf3(2.333), '2.33'));
});

test('two players never both win, however close the times', () => {
  const paper = makePaper('KQTM');
  const random = makeRandom(99);
  const play = (seconds) => {
    const recording = newRecording('technique', 'KQTM', 300);
    record(recording, 1, 'open', '1');
    record(recording, seconds, 'answer', '1', '27');
    endRecording(recording, 300);
    return recording;
  };
  for (let i = 0; i < 2000; i++) {
    const start = random.int(200, 2000) / 10;
    const [ali, sam] = [play(start + random.int(0, 300) / 1000), play(start + random.int(0, 300) / 1000)];
    const sent = (recording) => markMatch(paper, readGhost(packGhost(recording, '')));
    const aliSees = winner(markMatch(paper, ali), sent(sam), 'technique');
    const samSees = winner(markMatch(paper, sam), sent(ali), 'technique');
    const opposite = { first: 'second', second: 'first', draw: 'draw' };
    assert.equal(samSees, opposite[aliSees]);
  }
});

// ---- Question bank versions ----

// A fingerprint of what the questions ask and their answers, but not the exact
// wording, so spelling mistakes can still be fixed.
function fingerprint(bank) {
  const papers = ['KQTM', 'ABCD', 'ZZZZ', 'FERN', 'DUCK', 'BEEF'].flatMap((code) => [0, 1].flatMap((variant) => [makePaper(code, variant, bank), makeRace(code, variant, bank)]));
  const facts = papers.map((paper) => paper.questions.map((q) => [q.templateId, q.given, q.parts.map((p) => [p.id, p.marks, p.answer.type, p.answer.value ?? p.answer.correct])]));
  return crypto.createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 16);
}

test('questions people have already played have not changed', () => {
  // If this fails, a question changed. Undo it, and add the change as a new
  // version instead: see "Changing the questions" in questions.js.
  const FINGERPRINTS = { 1: '9698734c942f5cb8' };
  for (let bank = 1; bank <= BANK; bank++) assert.equal(fingerprint(bank), FINGERPRINTS[bank], `question bank ${bank}`);
});

test('adding a new version leaves old papers and links alone', () => {
  const link = packGhost({ ...newRecording('technique', 'KQTM', 300), endedAt: 300 }, 'Sam');
  const before = JSON.stringify(makePaper('KQTM', 0, 1));
  const old = TEMPLATES.find((t) => t.id === makePaper('KQTM').questions[0].templateId);
  old.until = 1;
  TEMPLATES.splice(0, 0, { ...old, id: 'brand-new', since: 2, until: undefined });
  try {
    assert.equal(JSON.stringify(makePaper('KQTM', 0, 1)), before);
    assert.equal(JSON.stringify(paperFor(readGhost(link))), before);
    assert.ok(!makePaper('KQTM', 0, 2).questions.some((q) => q.templateId === old.id));
  } finally {
    TEMPLATES.shift();
    delete old.until;
  }
});

test('a link made with questions this page does not have is refused', () => {
  const good = JSON.parse(Buffer.from(packGhost({ ...newRecording('technique', 'KQTM', 300), endedAt: 300 }, ''), 'base64url').toString());
  const read = (change) => readGhost(Buffer.from(JSON.stringify({ ...good, ...change })).toString('base64url'));
  assert.equal(read({}).bank, BANK);
  assert.equal(read({ b: undefined }).bank, 1, 'links from before versions existed');
  for (const b of [0, BANK + 1, 1.5, 'x']) assert.equal(read({ b }), null);
});

test('two players on different versions are told, instead of getting different papers', () => {
  const messages = [];
  const guest = makeRoom({ host: false, code: 'KQTM', mode: 'race', name: '', send: (m) => messages.push(m), onChange: () => {} });
  guest.receive({ from: 'host', type: 'welcome', mode: 'race', name: 'Ali', bank: BANK + 1 });
  assert.equal(guest.friend, null);
  assert.equal(guest.outdated, true);
});
