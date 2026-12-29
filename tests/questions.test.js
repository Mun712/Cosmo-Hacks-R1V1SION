// Every question is checked by working out its answer a DIFFERENT way from the
// template: numerical calculus, searching, or counting.
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

const GOES = 400; // papers' worth of random numbers for each template

// ---- Numerical tools ----
const RAD = Math.PI / 180;
const value = (curve, x) => curve.reduce((total, c) => total * x + c, 0);
const slopeAt = (f, x, h = 1e-4) => (f(x + h) - f(x - h)) / (2 * h);
function area(f, low, high, strips = 2000) { // Simpson's rule
  const h = (high - low) / strips;
  let total = f(low) + f(high);
  for (let i = 1; i < strips; i++) total += f(low + i * h) * (i % 2 ? 4 : 2);
  return total * h / 3;
}
function solve(f, low, high) { // bisection: f must change sign once
  assert.ok(f(low) * f(high) < 0, 'no sign change');
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (f(low) * f(mid) <= 0) high = mid; else low = mid;
  }
  return (low + high) / 2;
}
function solutions(f, low, high, steps = 7200) { // every place f crosses zero
  const found = [];
  const h = (high - low) / steps;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [low + (i + 1e-6) * h, low + (i + 1 + 1e-6) * h];
    if (f(a) * f(b) < 0) found.push(solve(f, a, b));
  }
  return found;
}
function expand(a, b, n) { // coefficients of (a + bx)^n, by repeated multiplying
  let out = [1];
  for (let i = 0; i < n; i++) {
    const next = Array(out.length + 1).fill(0);
    out.forEach((c, j) => { next[j] += c * a; next[j + 1] += c * b; });
    out = next;
  }
  return out;
}
// Plain text of some MathML, with fractions shown as {top bottom}.
const plain = (html) => html
  .replace(/<mfrac>/g, '{').replace(/<\/mfrac>/g, '}').replace(/<\/mtr>/g, ';')
  .replace(/<[^>]+>|\u2060/g, '');

// ---- One independent answer for each part ----
const CHECKS = {
  indices: (g) => [g.base ** g.power],
  'log-value': (g) => [Math.log(g.first) / Math.log(g.b) - Math.log(g.second) / Math.log(g.b)],
  'log-law': (g) => [g.plus ? `log10(x${g.m}y)` : `log10({x${g.m}y})`],
  derivative: (g) => [`−{${g.a * g.n}x${g.n + 1}}`],
  translation: (g) => {
    // Follow the lowest point of y = x²: f(x + a) puts it at −a, f(x) + a lifts it.
    const f = (x) => x * x;
    const moved = (x) => (g.inside ? f(x + g.a) : f(x) + g.a);
    let best = -20;
    for (let x = -20; x <= 20; x++) if (moved(x) < moved(best)) best = x;
    return [`[${best};${moved(best)};]`.replace(/-/g, '−')];
  },
  'trig-exact': (g) => {
    const angle = solve((x) => Math.sin(x) - g.a / g.c, Math.PI / 2, Math.PI);
    const b = Math.round(-g.a / Math.tan(angle));
    return [`−{${g.a}${b}}`];
  },
  'trig-maximum': (g) => {
    let top = -Infinity;
    for (let x = 0; x <= 2 * Math.PI; x += Math.PI / 5040) top = Math.max(top, g.a + g.b * Math[g.wave](g.k * x));
    return [top];
  },
  perpendicular: (g) => {
    const y = (x) => -g.a * x / g.b;
    return [-1 / (y(1) - y(0))];
  },
  magnitude: (g) => [Math.hypot(g.X, g.Y)],
  depreciation: (g) => {
    let years = 0;
    let worth = g.start;
    while (worth >= g.target) { worth *= g.d; years++; }
    return [years];
  },
  'count-roots': (g) => [solutions((x) => Math[g.wave](g.k * x * RAD) - g.c, 0, g.limit).length],
  'integer-inequality': (g) => {
    let count = 0;
    for (let x = -50; x <= 50; x++) if (g.strict ? value(g.curve, x) < 0 : value(g.curve, x) <= 0) count++;
    return [count];
  },
  'triangle-area': (g) => [area((x) => (g.c - g.a * x) / g.b, 0, g.c / g.a)],
  gradient: (g) => [slopeAt((x) => value(g.curve, x), g.x)],
  'definite-integral': (g) => [area((x) => value(g.curve, x), g.low, g.high)],
  'exponential-equation': (g) => [solve((x) => g.a ** (g.m * x - g.n) - g.b, 0, 20)],
  'log-equation': (g) => [solve((x) => (Math.log(x + g.p) - Math.log(x)) / Math.log(g.b) - g.n, 0.01, 100)],
  'factor-theorem': (g) => [solve((k) => value([g.a, k, g.b, g.c], g.p), -50.3, 50)],
  'equal-roots': (g) => [solve((k) => k * k - 4 * g.a * g.c, 0, 1000)],
  'cosine-rule': (g) => [Math.hypot(g.c - g.b * Math.cos(g.angle * RAD), g.b * Math.sin(g.angle * RAD))],
  'triangle-angle': (g) => [solve((C) => g.a * g.b * Math.sin(C * RAD) / 2 - g.area, 90, 180)],
  tangent: (g) => {
    const f = (x) => value(g.curve, x);
    return [f(g.x) - slopeAt(f, g.x) * g.x];
  },
  'binomial-coefficient': (g) => [expand(g.a, g.b, g.n)[g.m]],
  'circle-radius': (g) => {
    // The top of the circle is above the centre, which is halfway across.
    const y = solutions((k) => g.g * g.g - 2 * g.g * g.g + k * k + 2 * g.f * k + g.c, -30.123, 30.123);
    return [(y[1] - y[0]) / 2];
  },
  'trig-multiple': (g) => [solutions((x) => g.a * Math.sin(2 * x * RAD) - g.c, 0, 90)[1]],
  surds: (g) => [((g.top + g.topRoots * Math.sqrt(g.n)) / (g.c - Math.sqrt(g.n)) - g.a) / Math.sqrt(g.n)],
  'stationary-reciprocal': (g) => {
    const f = (x) => g.a * x + g.b / x;
    return [f(solve((x) => slopeAt(f, x), 0.5, 20))];
  },
  'curve-from-gradient': (g) => [g.from[1] + area((x) => value(g.slope, x), g.from[0], g.x)],
  'trig-quadratic': (g) => {
    const f = (x) => g.m * Math.cos(x * RAD) ** 2 + g.middle * Math.sin(x * RAD) - g.last;
    const found = solutions(f, 0, 180);
    assert.equal(found.length, 2);
    return [found[1]];
  },
  chord: (g) => {
    // Distance from the centre to the line, then Pythagoras.
    const distance = Math.abs(g.c) / Math.hypot(g.a, g.b);
    return [2 * Math.sqrt(g.radius ** 2 - distance ** 2)];
  },
  'area-between': (g) => {
    const gap = (x) => value(g.line, x) - value(g.curve, x);
    const [low, high] = solutions(gap, -20.123, 20.123);
    return [area(gap, low, high)];
  },
  'binomial-unknown': (g) => {
    const fits = [];
    for (let n = 1; n <= 40; n++) {
      const terms = expand(1, g.first / n, n);
      if (n > 1 && Math.abs(terms[2] - g.second) < 1e-6) fits.push(n);
    }
    assert.equal(fits.length, 1);
    return fits;
  },
  'perpendicular-bisector': (g) => {
    // (0, k) is the same distance from A and from B.
    const far = (P, k) => P[0] ** 2 + (P[1] - k) ** 2;
    return [solve((k) => far(g.A, k) - far(g.B, k), -500.7, 500)];
  },
  cooling: (g) => {
    const H = (t) => g.room + g.extra * Math.exp(-g.k * t);
    return [H(0), H(g.time), solve((t) => H(t) - g.target, 0, 500)];
  },
  growth: (g) => {
    const N = (t) => g.start * Math.exp(g.k * t);
    return [N(0), slopeAt(N, g.time), solve((t) => N(t) - g.target, 0, 100)];
  },
  cubic: (g) => {
    const f = (x) => value(g.curve, x);
    const turning = solutions((x) => slopeAt(f, x), -10.123, 10.123);
    const lowest = turning.filter((x) => f(x) < f(x - 0.1) && f(x) < f(x + 0.1));
    assert.equal(lowest.length, 1);
    return [f(0), slopeAt(f, g.x), lowest[0]];
  },
  ball: (g) => {
    const h = (t) => g.a + g.b * t - 5 * t * t;
    return [h(0), h(g.time), h(solve((t) => slopeAt(h, t), 0, 10))];
  },
  'circle-diameter': (g) => {
    const [A, B] = [g.A, g.B];
    // On the tangent, the line from A is at right angles to AB.
    const k = solve((y) => (0 - A[0]) * (B[0] - A[0]) + (y - A[1]) * (B[1] - A[1]), -500.7, 500);
    return [(A[0] + B[0]) / 2, Math.hypot(B[0] - A[0], B[1] - A[1]) ** 2 / 4, k];
  },
};

for (const template of TEMPLATES) {
  test(`answers are right: ${template.id}`, () => {
    for (let seed = 1; seed <= GOES; seed++) {
      const made = template.make(makeRandom(seed * 7919));
      const expected = CHECKS[template.id](made.given);
      assert.equal(expected.length, made.parts.length);
      made.parts.forEach((part, i) => {
        const where = `seed ${seed}: ${JSON.stringify(made.given)}`;
        if (part.answer.type === 'choice') {
          const { options, correct } = part.answer;
          assert.equal(options.length, 4, where);
          assert.equal(new Set(options.map(plain)).size, 4, `two options match, ${where}`);
          assert.equal(plain(options[correct]), expected[i], where);
        } else {
          const gap = Math.abs(part.answer.value - expected[i]);
          assert.ok(gap < 1e-5 * Math.max(1, Math.abs(expected[i])), `${part.answer.value} is not ${expected[i]}, ${where}`);
        }
      });
    }
  });
}

test('question text is clean and mark schemes add up', () => {
  for (const template of TEMPLATES) {
    for (let seed = 1; seed <= GOES; seed++) {
      const made = template.make(makeRandom(seed * 104729));
      let marks = 0;
      for (const part of made.parts) {
        const words = [made.stem || '', part.text, part.answer.show, ...part.scheme.map((line) => line[1])].join(' ');
        assert.ok(!/undefined|NaN|Infinity|null|\[object/.test(words), `${template.id}: ${plain(words)}`);
        assert.ok(!/\d\.\d{6,}/.test(words), `long decimal in ${template.id}: ${plain(words)}`);
        assert.equal(part.scheme.length, part.marks, `${template.id} needs one scheme line per mark`);
        marks += part.marks;
      }
      assert.equal(marks, template.marks, template.id);
    }
  }
});

test('typing the answer printed in the mark scheme earns the marks', () => {
  for (const template of TEMPLATES) {
    for (let seed = 1; seed <= GOES; seed++) {
      for (const { answer } of template.make(makeRandom(seed * 31337)).parts) {
        if (answer.type === 'choice') continue;
        const typed = answer.show.replace(/<mfrac><mrow>(.*?)<\/mrow><mrow>(.*?)<\/mrow><\/mfrac>/, '$1/$2').replace(/<[^>]+>|\u2060/g, '');
        assert.ok(isRight(answer, typed), `${template.id}: ${typed}`);
      }
    }
  }
});

test('every paper has 9 questions, 24 marks and the right mix', () => {
  for (let i = 0; i < 1000; i++) {
    const paper = makePaper(newCode());
    const count = (marks) => paper.questions.filter((q) => q.marks === marks).length;
    assert.deepEqual([count(1), count(3), count(6)], [3, 5, 1]);
    assert.equal(allParts(paper).reduce((sum, part) => sum + part.marks, 0), 24);
    assert.equal(new Set(paper.questions.map((q) => q.templateId)).size, 9, 'no repeats');
    assert.equal(new Set(allParts(paper).map((p) => p.id)).size, 11, 'ids are unique');
  }
});

test('the same code gives the same paper, and other codes give other papers', () => {
  assert.deepEqual(makePaper('ABCD'), makePaper('ABCD'));
  assert.deepEqual(makeRace('ABCD'), makeRace('ABCD'));
  assert.notDeepEqual(makePaper('ABCD'), makePaper('ABCE'));
});

test('codes are read safely', () => {
  assert.equal(cleanCode(' abcd '), 'ABCD');
  for (const bad of ['', 'ABC', 'ABCDE', 'AB1D', 'ABOD', 'AB D']) assert.equal(cleanCode(bad), null, bad);
  assert.equal(new Set(['AAAA', 'AAAB', 'ZZZZ'].map(codeToSeed)).size, 3);
});

test('a race has plenty of single-part questions', () => {
  const race = makeRace('RACE');
  assert.ok(race.questions.length >= 90);
  assert.ok(race.questions.every((q) => q.parts.length === 1));
});
