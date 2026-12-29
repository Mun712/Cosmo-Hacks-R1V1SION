// paper.js
// Builds a paper from a code by picking question templates.

const MATCH_SECONDS = 300;

// Fill in one template and give each part an id: '4', or '9a', '9b', '9c'.
function buildQuestion(template, number, random) {
  const made = template.make(random);
  const several = made.parts.length > 1;
  const parts = made.parts.map((part, i) => {
    const letter = several ? 'abc'[i] : '';
    return { ...part, id: `${number}${letter}`, letter };
  });
  return {
    number,
    templateId: template.id,
    topic: template.topic,
    marks: template.marks,
    given: made.given,
    stem: made.stem || '',
    parts,
  };
}

// Exam technique: 3 one-mark, 5 three-mark and 1 six-mark question = 24 marks.
// Each paper mixes quick and slow questions, so what you skip matters.
function makePaper(code) {
  const random = makeRandom(codeToSeed(code));

  function choose(marks, speed, howMany) {
    const matching = TEMPLATES.filter((t) => t.marks === marks && t.speed === speed);
    return random.shuffle(matching).slice(0, howMany);
  }

  const chosen = random.shuffle([
    ...choose(1, 'quick', 2),
    ...choose(1, 'slow', 1),
    ...choose(3, 'quick', 2),
    ...choose(3, 'steady', 2),
    ...choose(3, 'slow', 1),
    ...choose(6, 'steady', 1),
  ]);

  return {
    mode: 'technique',
    code,
    questions: chosen.map((template, i) => buildQuestion(template, i + 1, random)),
  };
}

// Knowledge race: every 1-mark and 3-mark template in a random order. The list
// repeats with new numbers, so even a fast player will not run out.
function makeRace(code) {
  const random = makeRandom(codeToSeed(code) + 1000000);
  const short = TEMPLATES.filter((t) => t.marks < 6);
  const order = [...random.shuffle(short), ...random.shuffle(short), ...random.shuffle(short)];
  return {
    mode: 'race',
    code,
    questions: order.map((template, i) => buildQuestion(template, i + 1, random)),
  };
}
