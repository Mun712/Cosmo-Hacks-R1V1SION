// paper.js
// Builds a paper from a code by picking question templates.
//
// A paper also has a variant. Variants of one code have the same questions in
// the same order but different numbers, so racing your own last match is fair:
// you have not seen the answers before.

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
    group: groupOf(template.id),
    marks: template.marks,
    given: made.given,
    stem: made.stem || '',
    parts,
  };
}

// The random numbers used to fill in the questions. Variant 0 carries on from
// the numbers that chose the questions.
function numbersFor(code, variant, random) {
  return variant === 0 ? random : makeRandom(codeToSeed(code) + variant * 400009);
}

// The questions that were in use at one version of the question bank.
function templatesIn(bank) {
  return TEMPLATES.filter((t) => (t.since || 1) <= bank && bank <= (t.until || Infinity));
}

// Exam technique: 3 one-mark, 5 three-mark and 1 six-mark question = 24 marks.
// Each paper mixes quick and slow questions, so what you skip matters.
function makePaper(code, variant = 0, bank = BANK) {
  const random = makeRandom(codeToSeed(code));

  function choose(marks, speed, howMany) {
    const matching = templatesIn(bank).filter((t) => t.marks === marks && t.speed === speed);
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

  const numbers = numbersFor(code, variant, random);
  return {
    mode: 'technique',
    code,
    variant,
    bank,
    questions: chosen.map((template, i) => buildQuestion(template, i + 1, numbers)),
  };
}

// Knowledge race: every 1-mark and 3-mark template in a random order. The list
// repeats with new numbers, so even a fast player will not run out.
function makeRace(code, variant = 0, bank = BANK) {
  const random = makeRandom(codeToSeed(code) + 1000000);
  const short = templatesIn(bank).filter((t) => t.marks < 6);
  const order = [...random.shuffle(short), ...random.shuffle(short), ...random.shuffle(short)];
  const numbers = numbersFor(code, variant, random);
  return {
    mode: 'race',
    code,
    variant,
    bank,
    questions: order.map((template, i) => buildQuestion(template, i + 1, numbers)),
  };
}

// The paper that a recording was made on. Matches saved before versions existed
// all used version 1.
function paperFor({ mode, code, variant, bank = 1 }) {
  return mode === 'race' ? makeRace(code, variant, bank) : makePaper(code, variant, bank);
}
