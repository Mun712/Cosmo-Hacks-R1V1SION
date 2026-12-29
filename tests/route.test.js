const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

// Try every possible choice of parts. Slow, but obviously correct.
function bruteForce(items, limit) {
  let best = { marks: 0, seconds: 0 };
  for (let choice = 0; choice < 2 ** items.length; choice++) {
    const chosen = items.filter((item, i) => (choice >> i) & 1);
    const marks = chosen.reduce((sum, item) => sum + item.marks, 0);
    const seconds = chosen.reduce((sum, item) => sum + item.seconds, 0);
    if (seconds > limit + 1e-6) continue;
    if (marks > best.marks || (marks === best.marks && seconds < best.seconds)) best = { marks, seconds };
  }
  return best;
}

// Play a random match on a real paper: random jumps, answers and overtime.
function randomMatch(seed) {
  const random = makeRandom(seed);
  let code = '';
  while (code.length < 4) code += random.pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ']);
  const paper = makePaper(code);
  const recording = newRecording('technique', code, 300);
  const rightAnswer = (part) => String(part.answer.type === 'choice' ? part.answer.correct : part.answer.value);
  const wrongAnswer = (part) => (part.answer.type === 'choice' ? String((part.answer.correct + 1) % 4) : '987654');

  let t = 0;
  while (true) {
    t += random.int(1, 900) / 10;
    if (t > 300) break;
    const part = random.pick(allParts(paper));
    record(recording, t, 'open', part.id);
    t += random.int(1, 900) / 10;
    if (t > 300) break;
    if (random.int(1, 4) > 1) record(recording, t, 'answer', part.id, random.int(1, 3) > 1 ? rightAnswer(part) : wrongAnswer(part));
    if (random.int(1, 2) === 1) record(recording, t, 'open', null);
  }
  endRecording(recording, 300);
  for (const part of unfinishedParts(paper, recording)) {
    if (random.int(1, 5) === 1) continue; // left out of overtime
    recordOvertime(recording, part.id, random.int(30, 2000) / 10, random.pick([rightAnswer(part), rightAnswer(part), wrongAnswer(part), '']));
  }
  return { paper, recording };
}

test('best route matches brute force on 200 random papers', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { paper, recording } = randomMatch(seed * 7919);
    const items = routeItems(paper, recording);
    const route = bestRoute(items, 300);
    const check = bruteForce(items, 300);
    assert.equal(route.marks, check.marks, `seed ${seed}`);
    assert.ok(Math.abs(route.seconds - check.seconds) < 1e-6, `seed ${seed}: not the quickest`);

    // The listed parts really do add up to the marks and time claimed.
    const chosen = items.filter((item) => route.ids.includes(item.id));
    assert.equal(new Set(route.ids).size, route.ids.length, 'no part used twice');
    assert.equal(chosen.reduce((sum, item) => sum + item.marks, 0), route.marks);
    assert.ok(chosen.every((item) => item.marks > 0), 'no part that was never right');
  }
});

test('best route also matches brute force on tight and awkward limits', () => {
  const random = makeRandom(12345);
  for (let i = 0; i < 200; i++) {
    const items = Array.from({ length: 11 }, (_, n) => ({ id: String(n), marks: random.pick([0, 1, 1, 2, 3, 3, 6]), seconds: random.int(0, 400) / 4 }));
    const limit = random.int(0, 300);
    assert.equal(bestRoute(items, limit).marks, bruteForce(items, limit).marks);
  }
});

test('best route handles the edges', () => {
  assert.equal(bestRoute([], 300).marks, 0);
  assert.equal(bestRoute([{ id: '1', marks: 3, seconds: 301 }], 300).marks, 0, 'too slow to fit');
  assert.equal(bestRoute([{ id: '1', marks: 3, seconds: 300 }], 300).marks, 3, 'exactly fits');
  assert.equal(bestRoute([{ id: '1', marks: 0, seconds: 1 }], 300).marks, 0);
});

test('the choice gap is never negative', () => {
  let gaps = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const { paper, recording } = randomMatch(seed * 104729);
    const { gap } = judgeChoices(paper, recording);
    assert.ok(gap >= 0, `seed ${seed}: ${gap}`);
    if (gap > 0) gaps++;
  }
  assert.ok(gaps > 100, 'the random matches should include real gaps');
});

test('overtime never changes the score', () => {
  const { paper, recording } = randomMatch(4242);
  const before = markMatch({ ...paper }, { ...recording, overtime: {} }).total;
  assert.equal(markMatch(paper, recording).total, before);
});

// A small paper for checking the words. Question 2 is a trap.
const paper = {
  mode: 'technique',
  questions: [
    { parts: [{ id: '1', marks: 3, answer: exact(5) }] },
    { parts: [{ id: '2', marks: 1, answer: exact(7) }] },
    { parts: [{ id: '3', marks: 6, answer: exact(9) }] },
  ],
};
function play(events, overtime = {}) {
  const recording = newRecording('technique', 'TEST', 300);
  for (const [t, type, part, value] of events) record(recording, t, type, part, value);
  endRecording(recording, 300);
  recording.overtime = overtime;
  return recording;
}

test('the verdict names the biggest detour', () => {
  const recording = play(
    [[0, 'open', '1'], [50, 'answer', '1', '5'], [50, 'open', '2'], [174, 'answer', '2', '7'], [174, 'open', '3']],
    { 3: { seconds: 60, value: '9' } },
  );
  const choices = judgeChoices(paper, recording);
  assert.equal(choices.score, 4);
  assert.equal(choices.route.marks, 9); // question 3 takes 126 + 60 = 186 seconds
  assert.equal(choices.gap, 5);
  assert.equal(verdict(paper, choices), 'You spent 2:04 on question 2 for 1 mark. Your best route scored 9. You got 4.');
});

test('the verdict is honest in the special cases', () => {
  const say = (recording) => verdict(paper, judgeChoices(paper, recording));
  const gaveUp = { seconds: 5, value: '' };
  assert.match(say(play([[0, 'open', '1'], [90, 'answer', '1', '5']], { 2: gaveUp, 3: gaveUp })), /^You got 3 marks, and no other choice/);
  assert.match(say(play([[0, 'open', '1'], [90, 'answer', '1', '5']])), /Finish overtime/);
  assert.match(say(play([[0, 'open', '1'], [90, 'answer', '1', '4']], { 2: gaveUp, 3: gaveUp })), /no best route yet/);
  assert.match(say(play([[0, 'open', '1'], [90, 'answer', '1', '4']], { 2: { seconds: 9, value: '7' }, 3: gaveUp })), /^You spent 5:00 on question 1 and it scored nothing\. Your best route scored 1\. You got 0\.$/);
});

test('replay blocks follow the match and carry every change of score', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const match = randomMatch(seed * 31337);
    const blocks = matchBlocks(match.paper, match.recording);
    blocks.forEach((block, i) => {
      assert.ok(block.from >= 0 && block.to <= 300 && block.to > block.from);
      if (i > 0) assert.ok(block.from >= blocks[i - 1].to - 1e-9, 'blocks do not overlap');
    });
    const total = markMatch(match.paper, match.recording).total;
    assert.equal(blocks.reduce((sum, block) => sum + block.gain, 0), total, `seed ${seed}`);
    assert.equal(scoreAt(scoreOverTime(match.paper, match.recording), 300), total);

    const route = routeBlocks(match.paper, judgeChoices(match.paper, match.recording));
    if (route.length) assert.ok(route[route.length - 1].to <= 300 + 1e-6, 'the best route fits');
  }
});

test('a knowledge race replay counts questions, not marks', () => {
  const race = { mode: 'race', questions: paper.questions };
  const recording = play([[0, 'open', '1'], [20, 'answer', '1', '5'], [20, 'open', '3'], [40, 'answer', '3', '9']]);
  assert.deepEqual(scoreOverTime(race, recording).map((change) => change.score), [1, 2]);
});
