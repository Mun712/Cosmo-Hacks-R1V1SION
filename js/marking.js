// marking.js
// Decides whether an answer is right, then adds up the marks.

// Turn typed text into a number. Returns null if it cannot be read.
// It accepts 0.5, .5, 1/2, 3 1/2, -3, 1,200 and "x = 3".
function readNumber(text) {
  let clean = String(text).replace(/[−–]/g, '-').trim();
  clean = clean.replace(/^[a-zA-Z]\s*=\s*/, '').replace(/\s*([-/])\s*/g, '$1');

  // A mixed number such as 3 1/2 means 3 + 1/2.
  const mixed = clean.match(/^(-?)(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const [whole, over, under] = mixed.slice(2).map(Number);
    if (over >= under) return null; // 3 5/2 is not a proper mixed number
    return (mixed[1] === '-' ? -1 : 1) * (whole + over / under);
  }

  // 12,000 and 12 000 are fine. Any other space or comma is unclear.
  if (/^-?\d{1,3}([ ,]\d{3})+(\.\d+)?$/.test(clean)) clean = clean.replace(/[ ,]/g, '');

  const number = '-?(?:\\d+\\.?\\d*|\\.\\d+)';
  const match = clean.match(new RegExp(`^(${number})(?:/(${number}))?$`));
  if (!match) return null;

  const top = Number(match[1]);
  const bottom = match[2] === undefined ? 1 : Number(match[2]);
  return bottom === 0 ? null : top / bottom;
}

// Is this answer right? There are three kinds of answer.
function isRight(answer, typed) {
  if (typed === undefined || typed === '') return false;

  if (answer.type === 'choice') return Number(typed) === answer.correct;

  const n = readNumber(typed);
  if (n === null) return false;

  if (answer.type === 'exact') {
    // Computers store 1/3 with a tiny error, so allow a tiny gap.
    return Math.abs(n - answer.value) <= 1e-9 * Math.max(1, Math.abs(answer.value));
  }

  // '3sf': like "awrt" in a real mark scheme. The answer must be within half
  // a unit of the third significant figure.
  const target = round3(answer.value);
  const unit = 10 ** (Math.floor(Math.log10(Math.abs(target))) - 2);
  return Math.abs(n - target) <= unit / 2 + 1e-9;
}

// Was this the right value, but rounded, when the question wanted it exact?
// It still scores nothing, but the marked paper can say why.
function isRounded(answer, typed) {
  if (answer.type !== 'exact' || isRight(answer, typed)) return false;
  const n = readNumber(typed);
  const decimals = (String(typed).split('.')[1] || '').length;
  return n !== null && decimals > 0 && Number(answer.value.toFixed(decimals)) === n;
}

// Is there an answer the marker can read? Something like "3√2" does not count,
// so the player can see that it still needs fixing.
function isAnswered(part, typed) {
  if (typed === undefined || typed === '') return false;
  return part.answer.type === 'choice' || readNumber(typed) !== null;
}

// Every part of every question in one flat list.
function allParts(paper) {
  return paper.questions.flatMap((question) => question.parts);
}

// The last answer saved for each part, for example { '4': '12', '9a': '3' }.
function finalAnswers(recording) {
  const answers = {};
  for (const event of recording.events) {
    if (event.type === 'answer') answers[event.part] = event.value;
  }
  return answers;
}

// What a right answer adds to the score: its marks, or 1 in a knowledge race.
const worth = (paper, part) => (paper.mode === 'race' ? 1 : part.marks);

// Play the answers back in order and note each time the score changes.
// Returns [{ t: 12.4, part: '1', score: 1 }, { t: 60.1, part: '4', score: 4 }].
function scoreOverTime(paper, recording) {
  const parts = Object.fromEntries(allParts(paper).map((part) => [part.id, part]));
  const earned = {};
  const changes = [];
  let score = 0;

  for (const event of recording.events) {
    if (event.type !== 'answer') continue;
    const part = parts[event.part];
    const before = earned[part.id] || 0;
    earned[part.id] = isRight(part.answer, event.value) ? worth(paper, part) : 0;
    if (earned[part.id] !== before) {
      score += earned[part.id] - before;
      changes.push({ t: event.t, part: part.id, score });
    }
  }
  return changes;
}

// Mark a whole match.
function markMatch(paper, recording) {
  const answers = finalAnswers(recording);
  const seconds = secondsPerPart(recording);

  const parts = allParts(paper).map((part) => {
    const typed = answers[part.id];
    const answered = typed !== undefined && typed !== '';
    const right = isRight(part.answer, typed);
    return {
      id: part.id,
      typed,
      answered,
      right,
      earned: right ? part.marks : 0,
      seconds: seconds[part.id] || 0,
      opened: part.id in seconds,
    };
  });

  const changes = scoreOverTime(paper, recording);
  return {
    parts,
    total: parts.reduce((sum, part) => sum + part.earned, 0),
    outOf: allParts(paper).reduce((sum, part) => sum + part.marks, 0),
    correct: parts.filter((part) => part.right).length,
    wrong: parts.filter((part) => part.answered && !part.right).length,
    // For tie-breaks: when the score last changed to its final value.
    reachedAt: changes.length ? changes[changes.length - 1].t : 0,
    choosing: seconds.choosing || 0,
  };
}

// Who won? Each result becomes a list of numbers where bigger is better, and
// the first difference decides it.
//   exam technique: most marks, then whoever reached that score first
//   knowledge race: most correct, then fewest wrong, then whoever got there first
// Returns 'first', 'second' or 'draw'.
//
// Times are compared in tenths of a second, because that is how they are sent
// between players. If each player used their own exact time, both could win.
function winner(first, second, mode) {
  const tenths = (result) => Math.round(result.reachedAt * 10);
  const rank = (result) => (mode === 'race'
    ? [result.correct, -result.wrong, -tenths(result)]
    : [result.total, -tenths(result)]);
  const [a, b] = [rank(first), rank(second)];
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 'first' : 'second';
  }
  return 'draw';
}
