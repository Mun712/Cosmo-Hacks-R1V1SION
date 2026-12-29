// questions.js
// The question bank. Each template makes one exam-style question with fresh
// numbers. The wording is original. Topics, marks and style follow the pure
// maths in AQA AS-level Maths (7356).
//
// speed is a guess at how long a question takes FOR ITS MARKS:
//   quick = a bargain, steady = about normal, slow = a trap.
//
// make(r) uses the random helper r and returns:
//   given  the numbers used, so the tests can check the answer another way
//   stem   text shared by all parts (6-mark questions only)
//   parts  [{ marks, text, answer, scheme }]
//
// Each scheme line is [mark, working], using AQA's codes:
//   M = method, A = accuracy, B = a mark that needs no method.

// ---- The three kinds of answer ----

// An exact value: exact(5), exact(12.8) or, for two thirds, exact(2, 3).
function exact(top, bottom = 1) {
  const show = Number.isInteger(top) ? lowestTerms(top, bottom) : top;
  return { type: 'exact', value: top / bottom, show: math(show) };
}

// A decimal given to 3 significant figures.
function sf3(value) {
  return { type: '3sf', value, show: math(round3(value)) };
}

// "Circle your answer". The options are shuffled; correct is the right one's place.
function choice(r, right, wrong) {
  const options = r.shuffle([right, ...wrong]);
  return { type: 'choice', options, correct: options.indexOf(right), show: right };
}

// ---- Changing the questions ----
//
// Saved matches and shared links only hold a paper code, so the same code must
// always make the same questions. To add or change one:
//   1. Add 1 to BANK.
//   2. Leave the old template as it is, and give it until: (the old number).
//   3. Add the new template with a new id and since: (the new number).
//   4. Add the new fingerprint to tests/bugs.test.js.
// Old papers keep using the old template. Fixing a typing mistake in the words
// is fine without any of this.
const BANK = 1;

// ---- Topic groups ----
//
// Broad areas for the weak topics page. Single topics come up too rarely to
// show a pattern. Changing a group does not change any paper.
const TOPIC_GROUPS = {
  Algebra: ['indices', 'surds', 'equal-roots', 'factor-theorem', 'integer-inequality', 'translation', 'binomial-coefficient', 'binomial-unknown'],
  'Graphs, circles and vectors': ['perpendicular', 'triangle-area', 'circle-radius', 'chord', 'perpendicular-bisector', 'circle-diameter', 'magnitude'],
  Trigonometry: ['trig-exact', 'trig-maximum', 'count-roots', 'cosine-rule', 'triangle-angle', 'trig-multiple', 'trig-quadratic'],
  'Exponentials and logs': ['log-value', 'log-law', 'depreciation', 'exponential-equation', 'log-equation', 'cooling', 'growth'],
  Differentiation: ['derivative', 'gradient', 'tangent', 'stationary-reciprocal', 'cubic', 'ball'],
  Integration: ['definite-integral', 'curve-from-gradient', 'area-between'],
};

// A new version of a question, such as 'chord-2', stays in the same group.
function groupOf(templateId) {
  const id = templateId.replace(/-\d+$/, '');
  return Object.keys(TOPIC_GROUPS).find((group) => TOPIC_GROUPS[group].includes(id)) || 'Other';
}

const pounds = (n) => `£${n.toLocaleString('en-GB')}`;
const dydx = frac('dy', 'dx');

// Write a + b√n, leaving out zeros and ones.
function surd(a, b, n) {
  const size = Math.abs(b) === 1 ? '' : String(Math.abs(b));
  if (b === 0) return row(a);
  if (a === 0) return row(b < 0 ? '-' : '', size, root(n));
  return row(a, b < 0 ? '-' : '+', size, root(n));
}

// "+ 3x" or "− 3x", for the middle of an expression.
const signedTerm = (n, letter) => row(n < 0 ? '-' : '+', poly([Math.abs(n), 0], letter));

const TEMPLATES = [

  // ==================== 1 MARK, QUICK ====================

  {
    id: 'indices', topic: 'Indices', marks: 1, speed: 'quick',
    make(r) {
      const [b, q] = r.pick([[2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [2, 5]]);
      const p = q - 1;
      const negative = r.pick([true, false]);
      const power = negative ? row('-', frac(p, q)) : frac(p, q);
      return {
        given: { base: b ** q, power: (negative ? -1 : 1) * p / q },
        parts: [{
          marks: 1,
          text: `Find the exact value of ${math(pow(b ** q, power))}.`,
          answer: negative ? exact(1, b ** p) : exact(b ** p),
          scheme: [['B1', `The ${['cube', 'fourth', 'fifth'][q - 3]} root of ${b ** q} is ${b}. Then ${math(pow(b, negative ? -p : p), '=', negative ? frac(1, b ** p) : b ** p)}.`]],
        }],
      };
    },
  },

  {
    id: 'log-value', topic: 'Logarithms', marks: 1, speed: 'quick',
    make(r) {
      const b = r.pick([2, 3, 5]);
      const p = r.int(2, 4);
      const q = r.int(1, 2);
      return {
        given: { b, first: b ** p, second: 1 / b ** q },
        parts: [{
          marks: 1,
          text: `Find the value of ${math(logBase(b), b ** p, '-', logBase(b), '(', frac(1, b ** q), ')')}.`,
          answer: exact(p + q),
          scheme: [['B1', `${math(p, '-', '(', -q, ')', '=', p + q)}`]],
        }],
      };
    },
  },

  {
    id: 'log-law', topic: 'Laws of logs', marks: 1, speed: 'quick',
    make(r) {
      const m = r.int(2, 5);
      const plus = r.pick([true, false]);
      const log = logBase(10);
      const power = pow('x', m);
      const right = plus ? math(log, '(', power, 'y)') : math(log, '(', frac(power, 'y'), ')');
      const wrong = plus
        ? [math(log, `(${m}xy)`), math(log, '(', power, '+ y)'), math(m, log, '(xy)')]
        : [math(log, '(', frac(`${m}x`, 'y'), ')'), math(log, '(', power, '- y)'), math(m, log, '(', frac('x', 'y'), ')')];
      return {
        given: { m, plus },
        parts: [{
          marks: 1,
          text: `Express ${math(m, log, 'x', plus ? '+' : '-', log, 'y')} as a single logarithm.`,
          answer: choice(r, right, wrong),
          scheme: [['B1', `${math(m, log, 'x =', log, power)}, then ${plus ? 'adding logs multiplies' : 'subtracting logs divides'}: ${right}`]],
        }],
      };
    },
  },

  {
    id: 'derivative', topic: 'Differentiating powers', marks: 1, speed: 'quick',
    make(r) {
      const a = r.int(2, 6);
      const n = r.int(2, 4);
      const right = math('-', frac(a * n, pow('x', n + 1)));
      return {
        given: { a, n },
        parts: [{
          marks: 1,
          text: `Given that ${math('y =', frac(a, pow('x', n)))}, find ${math(dydx)}.`,
          answer: choice(r, right, [
            math(frac(a * n, pow('x', n + 1))),
            math('-', frac(a * n, pow('x', n - 1))),
            math('-', frac(a, pow('x', n + 1))),
          ]),
          scheme: [['B1', `${math('y =', a, pow('x', -n))}, so ${math(dydx, '=', -a * n, pow('x', -n - 1))}`]],
        }],
      };
    },
  },

  {
    id: 'translation', topic: 'Graph transformations', marks: 1, speed: 'quick',
    make(r) {
      const a = r.int(2, 9);
      const inside = r.pick([true, false]);
      const sign = r.pick(['+', '-']);
      // f(x + a) moves left, f(x − a) moves right, f(x) ± a moves up or down.
      const moves = { 'true+': [-a, 0], 'true-': [a, 0], 'false+': [0, a], 'false-': [0, -a] };
      const right = moves[`${inside}${sign}`];
      const wrong = Object.values(moves).filter((move) => move !== right);
      const show = ([x, y]) => math(vector(x, y));
      return {
        given: { a: sign === '+' ? a : -a, inside },
        parts: [{
          marks: 1,
          text: `The graph of ${math('y = f(x)')} is translated to give the graph of ${inside ? math(`y = f(x ${sign} ${a})`) : math(`y = f(x) ${sign} ${a}`)}. Find the vector that describes this translation.`,
          answer: choice(r, show(right), wrong.map(show)),
          scheme: [['B1', inside
            ? `A change inside the bracket moves the graph sideways, the opposite way to the sign: ${show(right)}`
            : `A change outside the bracket moves the graph up or down: ${show(right)}`]],
        }],
      };
    },
  },

  {
    id: 'trig-exact', topic: 'Exact trig values', marks: 1, speed: 'quick',
    make(r) {
      const [a, b, c] = r.pick([[5, 12, 13], [12, 5, 13], [8, 15, 17], [15, 8, 17], [7, 24, 25], [24, 7, 25]]);
      const right = math('-', frac(a, b));
      return {
        given: { a, c },
        parts: [{
          marks: 1,
          text: `It is given that ${math('sin', 'θ =', frac(a, c))} and ${math('90° < θ < 180°')}. Find the value of ${math('tan', 'θ')}.`,
          answer: choice(r, right, [math(frac(a, b)), math('-', frac(b, a)), math(frac(b, a))]),
          scheme: [['B1', `The triangle has sides ${a}, ${b}, ${c}. Tan is negative for an obtuse angle, so ${math('tan', 'θ = -', frac(a, b))}.`]],
        }],
      };
    },
  },

  {
    id: 'trig-maximum', topic: 'Trig graphs', marks: 1, speed: 'quick',
    make(r) {
      const a = r.int(3, 12);
      const b = r.int(2, 9);
      const k = r.int(2, 5);
      const minus = r.pick([true, false]);
      const wave = r.pick(['sin', 'cos']);
      return {
        given: { a, b: minus ? -b : b, k, wave },
        parts: [{
          marks: 1,
          text: `Write down the maximum value of ${math(a, minus ? '-' : '+', b, wave, `${k}x`)}.`,
          answer: exact(a + b),
          scheme: [['B1', `${math(wave, `${k}x`)} lies between −1 and 1, so the maximum is ${math(a, '+', b, '=', a + b)}.`]],
        }],
      };
    },
  },

  {
    id: 'perpendicular', topic: 'Straight lines', marks: 1, speed: 'quick',
    make(r) {
      const a = r.int(2, 5);
      const b = r.pick([-1, 1]) * r.int(6, 9);
      const c = r.nonZero(-9, 9);
      return {
        given: { a, b },
        parts: [{
          marks: 1,
          text: `The line ${math('l')} has equation ${math(poly([a, 0]), signedTerm(b, 'y'), signed(c), '= 0')}. Write down the gradient of a line perpendicular to ${math('l')}.`,
          answer: exact(b, a),
          scheme: [['B1', `The gradient of ${math('l')} is ${math(lowestTerms(-a, b))}, so the perpendicular gradient is ${math(lowestTerms(b, a))}.`]],
        }],
      };
    },
  },

  {
    id: 'magnitude', topic: 'Vectors', marks: 1, speed: 'quick',
    make(r) {
      const [x, y, size] = r.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [8, 15, 17]]);
      const scale = r.int(1, 3);
      const X = x * scale * r.pick([-1, 1]);
      const Y = y * scale * r.pick([-1, 1]);
      return {
        given: { X, Y },
        parts: [{
          marks: 1,
          text: `Find the magnitude of the vector ${math(vector(X, Y))}.`,
          answer: exact(size * scale),
          scheme: [['B1', math(root(row(pow(Math.abs(X), 2), '+', pow(Math.abs(Y), 2))), '=', size * scale)]],
        }],
      };
    },
  },

  // ==================== 1 MARK, SLOW ====================

  {
    id: 'depreciation', topic: 'Exponential model', marks: 1, speed: 'slow',
    make(r) {
      const start = r.pick([12000, 16000, 18000, 20000, 24000]);
      const d = r.pick([0.8, 0.85, 0.88, 0.9]);
      const target = start * r.pick([25, 30, 40]) / 100;
      const years = Math.ceil(Math.log(target / start) / Math.log(d));
      return {
        given: { start, d, target },
        parts: [{
          marks: 1,
          text: `The value, £${math('V')}, of a van ${math('t')} years after it was bought is modelled by ${math('V =', start, '×', pow(d, 't'))}. Find the smallest whole number ${math('t')} for which the value is below ${pounds(target)}.`,
          answer: exact(years),
          scheme: [['B1', `${math(pow(d, 't'), '<', target / start)} gives ${math('t >', round3(Math.log(target / start) / Math.log(d)))}, so ${math('t =', years)}.`]],
        }],
      };
    },
  },

  {
    id: 'count-roots', topic: 'Counting solutions', marks: 1, speed: 'slow',
    make(r) {
      const k = r.int(2, 4);
      const turns = r.pick([1, 2]);
      const c = r.pick([0.3, 0.6, 0.8, -0.4, -0.7]);
      const wave = r.pick(['sin', 'cos']);
      return {
        given: { k, limit: 360 * turns, c, wave },
        parts: [{
          marks: 1,
          text: `How many solutions does ${math(wave, `${k}x° =`, c)} have for ${math('0 ≤ x ≤', 360 * turns)}?`,
          answer: exact(2 * k * turns),
          scheme: [['B1', `The graph completes ${k * turns} full waves and each wave gives 2 solutions, so there are ${2 * k * turns}.`]],
        }],
      };
    },
  },

  {
    id: 'integer-inequality', topic: 'Quadratic inequality', marks: 1, speed: 'slow',
    make(r) {
      const p = r.int(-9, -1);
      const q = p + r.int(6, 13);
      const strict = r.pick([true, false]);
      const count = strict ? q - p - 1 : q - p + 1;
      return {
        given: { curve: [1, -(p + q), p * q], strict },
        parts: [{
          marks: 1,
          text: `Find the number of integers that satisfy ${math(poly([1, -(p + q), p * q]), strict ? '<' : '≤', '0')}.`,
          answer: exact(count),
          scheme: [['B1', `The solution is ${math(p, strict ? '<' : '≤', 'x', strict ? '<' : '≤', q)}, which contains ${count} integers.`]],
        }],
      };
    },
  },

  {
    id: 'triangle-area', topic: 'Line and axes', marks: 1, speed: 'slow',
    make(r) {
      const a = r.int(2, 5);
      const b = r.int(6, 9);
      const m = r.int(1, 3);
      const c = a * b * m;
      return {
        given: { a, b, c },
        parts: [{
          marks: 1,
          text: `The line ${math(`${a}x + ${b}y =`, c)} crosses the axes at ${math('A')} and ${math('B')}. Find the area of triangle ${math('OAB')}, where ${math('O')} is the origin.`,
          answer: exact(b * m * a * m / 2),
          scheme: [['B1', `It crosses at ${math('x =', b * m)} and ${math('y =', a * m)}, so the area is ${math(frac(1, 2), '×', b * m, '×', a * m, '=', b * m * a * m / 2)}.`]],
        }],
      };
    },
  },

  // ==================== 3 MARKS, QUICK ====================

  {
    id: 'gradient', topic: 'Gradient of a curve', marks: 3, speed: 'quick',
    make(r) {
      const curve = [r.int(1, 4), r.nonZero(-6, 6), r.nonZero(-9, 9), r.nonZero(-9, 9)];
      const [a, b, c] = curve;
      const x = r.pick([-2, -1, 2, 3]);
      const gradient = 3 * a * x * x + 2 * b * x + c;
      return {
        given: { curve, x },
        parts: [{
          marks: 3,
          text: `A curve has equation ${math('y =', poly(curve))}. Find the gradient of the curve at the point where ${math('x =', x)}.`,
          answer: exact(gradient),
          scheme: [
            ['M1', 'Differentiates: at least one power goes down by 1.'],
            ['A1', math(dydx, '=', poly([3 * a, 2 * b, c]))],
            ['A1', `At ${math('x =', x)} the gradient is ${gradient}.`],
          ],
        }],
      };
    },
  },

  {
    id: 'definite-integral', topic: 'Definite integral', marks: 3, speed: 'quick',
    make(r) {
      const a = r.int(1, 3);
      const b = r.nonZero(-4, 4);
      const c = r.int(1, 8);
      const top = r.int(2, 4);
      const F = (x) => a * x ** 3 + b * x ** 2 + c * x;
      return {
        given: { curve: [3 * a, 2 * b, c], low: 1, high: top },
        parts: [{
          marks: 3,
          text: `Find the value of ${math(integral(1, top), '(', poly([3 * a, 2 * b, c]), ') dx')}.`,
          answer: exact(F(top) - F(1)),
          scheme: [
            ['M1', 'Integrates: at least one power goes up by 1.'],
            ['A1', math(poly([a, b, c, 0]))],
            ['A1', math(F(top), '-', '(', F(1), ')', '=', F(top) - F(1))],
          ],
        }],
      };
    },
  },

  {
    id: 'exponential-equation', topic: 'Exponential equation', marks: 3, speed: 'quick',
    make(r) {
      const a = r.int(2, 7);
      const m = r.int(2, 3);
      const n = r.int(1, 3);
      const b = r.int(20, 200);
      const x = (Math.log(b) / Math.log(a) + n) / m;
      return {
        given: { a, m, n, b },
        parts: [{
          marks: 3,
          text: `Solve ${math(pow(a, `${m}x - ${n}`), '=', b)}, giving your answer to 3 significant figures.`,
          answer: sf3(x),
          scheme: [
            ['M1', `Takes logs: ${math(`(${m}x - ${n})`, 'ln', a, '=', 'ln', b)}`],
            ['M1', `Rearranges: ${math('x =', frac(1, m), '(', frac(row('ln', b), row('ln', a)), '+', n, ')')}`],
            ['A1', math('x =', round3(x))],
          ],
        }],
      };
    },
  },

  {
    id: 'log-equation', topic: 'Log equation', marks: 3, speed: 'quick',
    make(r) {
      const [b, n] = r.pick([[2, 2], [2, 3], [3, 2], [5, 2]]);
      const x = r.int(1, 6);
      const p = x * (b ** n - 1);
      const log = logBase(b);
      return {
        given: { b, n, p },
        parts: [{
          marks: 3,
          text: `Solve ${math(log, `(x + ${p}) -`, log, 'x =', n)}.`,
          answer: exact(x),
          scheme: [
            ['M1', `Combines the logs: ${math(log, '(', frac(`x + ${p}`, 'x'), ')')}`],
            ['A1', `Removes the log: ${math(frac(`x + ${p}`, 'x'), '=', pow(b, n), '=', b ** n)}`],
            ['A1', math('x =', x)],
          ],
        }],
      };
    },
  },

  {
    id: 'factor-theorem', topic: 'Factor theorem', marks: 3, speed: 'quick',
    make(r) {
      const a = r.int(1, 3);
      const p = r.pick([-3, -2, 2, 3]);
      const k = r.nonZero(-6, 6);
      const b = r.nonZero(-9, 9);
      const c = -(a * p ** 3 + k * p ** 2 + b * p);
      const known = a * p ** 3 + b * p + c;
      return {
        given: { a, b, c, p },
        parts: [{
          marks: 3,
          text: `${math('f(x) =', poly([a, 0, 0, 0]), '+ k', pow('x', 2), signedTerm(b, 'x'), c === 0 ? '' : signed(c))}, where ${math('k')} is a constant. Given that ${math('(x', signed(-p), ')')} is a factor of ${math('f(x)')}, find the value of ${math('k')}.`,
          answer: exact(k),
          scheme: [
            ['M1', `Sets ${math('f(', p, ') = 0')}`],
            ['A1', math(p * p, 'k', signed(known), '= 0')],
            ['A1', math('k =', k)],
          ],
        }],
      };
    },
  },

  {
    id: 'equal-roots', topic: 'Discriminant', marks: 3, speed: 'quick',
    make(r) {
      const s = r.int(1, 4);
      const t = r.int(2, 7);
      const k = 2 * s * t;
      return {
        given: { a: s * s, c: t * t },
        parts: [{
          marks: 3,
          text: `The equation ${math(poly([s * s, 0, 0]), '+ kx +', t * t, '= 0')}, where ${math('k')} is a positive constant, has equal roots. Find the value of ${math('k')}.`,
          answer: exact(k),
          scheme: [
            ['M1', `Sets ${math(pow('b', 2), '- 4ac = 0')}`],
            ['A1', math(pow('k', 2), '=', k * k)],
            ['A1', `${math('k =', k)}, taking the positive root`],
          ],
        }],
      };
    },
  },

  {
    id: 'cosine-rule', topic: 'Cosine rule', marks: 3, speed: 'quick',
    make(r) {
      const b = r.int(5, 14);
      const c = r.int(5, 14);
      const angle = r.pick([35, 40, 50, 55, 65, 70, 100, 110, 115, 125]);
      const square = b * b + c * c - 2 * b * c * Math.cos(angle * Math.PI / 180);
      return {
        given: { b, c, angle },
        parts: [{
          marks: 3,
          text: `In triangle ${math('ABC')}, ${math('AB =', c)} cm, ${math('AC =', b)} cm and angle ${math('BAC =', angle, '°')}. Find the length of ${math('BC')} in cm, to 3 significant figures.`,
          answer: sf3(Math.sqrt(square)),
          scheme: [
            ['M1', `Uses ${math(pow('a', 2), '=', pow('b', 2), '+', pow('c', 2))} ${math('- 2bc', 'cos', 'A')}`],
            ['A1', math(pow('BC', 2), '=', round3(square), '…')],
            ['A1', `${math('BC =', round3(Math.sqrt(square)))} cm`],
          ],
        }],
      };
    },
  },

  {
    id: 'triangle-angle', topic: 'Area of a triangle', marks: 3, speed: 'quick',
    make(r) {
      const a = r.int(6, 14);
      const b = r.int(6, 14);
      const roughly = r.int(115, 150); // the area is rounded, so the angle moves a little
      const area = Math.round(a * b * Math.sin(roughly * Math.PI / 180) / 2);
      const acute = Math.asin(2 * area / (a * b)) * 180 / Math.PI;
      return {
        given: { a, b, area },
        parts: [{
          marks: 3,
          text: `In triangle ${math('ABC')}, ${math('BC =', a)} cm, ${math('AC =', b)} cm and angle ${math('C')} is obtuse. The area of the triangle is ${area} cm². Find angle ${math('C')} in degrees, to 3 significant figures.`,
          answer: sf3(180 - acute),
          scheme: [
            ['M1', `Uses ${math(frac(1, 2), '×', a, '×', b, '×', 'sin', 'C =', area)}`],
            ['A1', `The acute angle is ${math(round3(acute), '°')}`],
            ['A1', `The obtuse angle is ${math('180 -', round3(acute), '=', round3(180 - acute), '°')}`],
          ],
        }],
      };
    },
  },

  // ==================== 3 MARKS, STEADY ====================

  {
    id: 'tangent', topic: 'Tangent to a curve', marks: 3, speed: 'steady',
    make(r) {
      const p = r.pick([-1, 1, 2, 3]);
      let b = r.nonZero(-4, 4);
      if (3 * p + 2 * b === 0) b += 1; // avoid a flat tangent
      const c = r.int(1, 8);
      const y = p ** 3 + b * p ** 2 + c;
      const m = 3 * p * p + 2 * b * p;
      return {
        given: { curve: [1, b, 0, c], x: p },
        parts: [{
          marks: 3,
          text: `The curve ${math('C')} has equation ${math('y =', poly([1, b, 0, c]))}. The tangent to ${math('C')} at the point where ${math('x =', p)} meets the ${math('y')}-axis at ${math('(0, k)')}. Find the value of ${math('k')}.`,
          answer: exact(y - m * p),
          scheme: [
            ['M1', `Differentiates and substitutes: ${math(dydx, '=', poly([3, 2 * b, 0]))}, so the gradient is ${m}`],
            ['M1', `Tangent: ${math('y - (', y, ') =', m, '(x', signed(-p), ')')}`],
            ['A1', math('k =', y - m * p)],
          ],
        }],
      };
    },
  },

  {
    id: 'binomial-coefficient', topic: 'Binomial expansion', marks: 3, speed: 'steady',
    make(r) {
      const n = r.int(5, 7);
      const a = r.int(2, 3);
      const b = r.nonZero(-3, 3);
      const m = r.int(2, 3);
      const ways = m === 2 ? n * (n - 1) / 2 : n * (n - 1) * (n - 2) / 6;
      const answer = ways * a ** (n - m) * b ** m;
      return {
        given: { n, a, b, m },
        parts: [{
          marks: 3,
          text: `Find the coefficient of ${math(pow('x', m))} in the binomial expansion of ${math(pow(row('(', a, signedTerm(b, 'x'), ')'), n))}.`,
          answer: exact(answer),
          scheme: [
            ['M1', `Picks the right term, with ${math(pow(a, n - m))} and ${math(pow(row('(', b, ')'), m))}`],
            ['A1', math(ways, '×', a ** (n - m), '×', '(', b ** m, ')')],
            ['A1', String(answer).replace('-', '−')],
          ],
        }],
      };
    },
  },

  {
    id: 'circle-radius', topic: 'Equation of a circle', marks: 3, speed: 'steady',
    make(r) {
      const g = r.nonZero(-6, 6);
      const f = r.nonZero(-6, 6);
      const radius = r.int(3, 9);
      const c = g * g + f * f - radius * radius;
      return {
        given: { g, f, c },
        parts: [{
          marks: 3,
          text: `A circle has equation ${math(pow('x', 2), '+', pow('y', 2), signedTerm(2 * g, 'x'), signedTerm(2 * f, 'y'), c === 0 ? '' : signed(c), '= 0')}. Find the radius of the circle.`,
          answer: exact(radius),
          scheme: [
            ['M1', 'Completes the square for x and for y'],
            ['A1', math(pow(row('(x', signed(g), ')'), 2), '+', pow(row('(y', signed(f), ')'), 2), '=', radius * radius)],
            ['A1', `Radius = ${radius}`],
          ],
        }],
      };
    },
  },

  {
    id: 'trig-multiple', topic: 'Trig equation', marks: 3, speed: 'steady',
    make(r) {
      const a = r.int(4, 9);
      const c = r.int(1, a - 1);
      const alpha = Math.asin(c / a) * 180 / Math.PI;
      const x = 90 - alpha / 2;
      return {
        given: { a, c },
        parts: [{
          marks: 3,
          text: `The equation ${math(a, 'sin', '2x =', c)} has two solutions in ${math('0° < x < 90°')}. Find the larger solution in degrees, to 3 significant figures.`,
          answer: sf3(x),
          scheme: [
            ['M1', `${math('sin', '2x =', lowestTerms(c, a))}, so one value is ${math('2x =', round3(alpha), '°')}`],
            ['M1', `Uses ${math('2x = 180 -', round3(alpha))} for the other value`],
            ['A1', math('x =', round3(x), '°')],
          ],
        }],
      };
    },
  },

  {
    id: 'surds', topic: 'Rationalising surds', marks: 3, speed: 'steady',
    make(r) {
      const n = r.pick([2, 3, 5, 7]);
      const c = r.int(3, 5);
      const a = r.int(1, 6);
      const b = r.int(2, 5);
      // Work backwards: (a + b√n)(c − √n) gives the top of the fraction.
      const top = a * c - b * n;
      const topRoots = b * c - a;
      return {
        given: { n, c, top, topRoots, a },
        parts: [{
          marks: 3,
          text: `${math(frac(surd(top, topRoots, n), surd(c, -1, n)))} can be written in the form ${math('a + b', root(n))}, where ${math('a')} and ${math('b')} are integers. Find the value of ${math('b')}.`,
          answer: exact(b),
          scheme: [
            ['M1', `Multiplies top and bottom by ${math(surd(c, 1, n))}`],
            ['A1', `The denominator becomes ${math(c * c, '-', n, '=', c * c - n)}`],
            ['A1', `${math(surd(a, b, n))}, so ${math('b =', b)}`],
          ],
        }],
      };
    },
  },

  {
    id: 'stationary-reciprocal', topic: 'Stationary point', marks: 3, speed: 'steady',
    make(r) {
      const a = r.int(1, 5);
      const x = r.int(2, 5);
      const b = a * x * x;
      return {
        given: { a, b },
        parts: [{
          marks: 3,
          text: `The curve ${math('y =', poly([a, 0]), '+', frac(b, 'x'))}, for ${math('x > 0')}, has one stationary point. Find the ${math('y')}-coordinate of this point.`,
          answer: exact(2 * a * x),
          scheme: [
            ['M1', `Differentiates and sets to 0: ${math(a, '-', frac(b, pow('x', 2)), '= 0')}`],
            ['A1', math('x =', x)],
            ['A1', math('y =', a * x, '+', b / x, '=', 2 * a * x)],
          ],
        }],
      };
    },
  },

  {
    id: 'curve-from-gradient', topic: 'Finding a curve', marks: 3, speed: 'steady',
    make(r) {
      const a = r.int(1, 3);
      const b = r.nonZero(-4, 4);
      const c = r.nonZero(-6, 9);
      const x = r.int(2, 4);
      const y = (at) => a * at ** 3 + b * at ** 2 + c;
      return {
        given: { slope: [3 * a, 2 * b, 0], from: [1, y(1)], x },
        parts: [{
          marks: 3,
          text: `A curve has gradient function ${math(dydx, '=', poly([3 * a, 2 * b, 0]))} and passes through the point ${math('(1,', y(1), ')')}. Find the value of ${math('y')} when ${math('x =', x)}.`,
          answer: exact(y(x)),
          scheme: [
            ['M1', `Integrates: ${math('y =', poly([a, b, 0, 0]), '+ c')}`],
            ['A1', `Uses the point to find ${math('c =', c)}`],
            ['A1', math('y =', y(x))],
          ],
        }],
      };
    },
  },

  // ==================== 3 MARKS, SLOW ====================

  {
    id: 'trig-quadratic', topic: 'Trig identity equation', marks: 3, speed: 'slow',
    make(r) {
      const m = r.int(2, 5);
      const n = r.int(1, m - 1);
      const p = r.int(2, 3);
      const x = 180 - Math.asin(n / m) * 180 / Math.PI;
      return {
        given: { m, middle: n + m * p, last: m + n * p },
        parts: [{
          marks: 3,
          text: `The equation ${math(m, trigSquared('cos'), 'x +', n + m * p, 'sin', 'x -', m + n * p, '= 0')} has two solutions in ${math('0° < x < 180°')}. Find the larger solution in degrees, to 3 significant figures.`,
          answer: sf3(x),
          scheme: [
            ['M1', `Uses ${math(trigSquared('cos'), 'x = 1 -', trigSquared('sin'), 'x')} to make a quadratic in ${math('sin', 'x')}`],
            ['A1', `${math('(', m, 'sin', 'x -', n, ')')}${math('(', 'sin', 'x -', p, ') = 0')}, so ${math('sin', 'x =', frac(n, m))}`],
            ['A1', math('x =', round3(x), '°')],
          ],
        }],
      };
    },
  },

  {
    id: 'chord', topic: 'Line meets circle', marks: 3, speed: 'slow',
    make(r) {
      // Points with whole-number coordinates on the circle x² + y² = 25.
      const points = [[3, 4], [4, 3], [-3, 4], [-4, 3], [3, -4], [4, -3], [-3, -4], [-4, -3], [0, 5], [5, 0], [0, -5], [-5, 0]];
      let P, Q, a, b, c;
      do { // try again if the line is flat, upright or through the centre
        [P, Q] = r.shuffle(points);
        a = Q[1] - P[1];
        b = P[0] - Q[0];
        c = a * P[0] + b * P[1];
      } while (a === 0 || b === 0 || c === 0);
      const factor = hcf(hcf(a, b), c) * (a < 0 ? -1 : 1);
      [a, b, c] = [a / factor, b / factor, c / factor];
      const scale = r.pick([1, 2]);
      const square = scale * scale * ((P[0] - Q[0]) ** 2 + (P[1] - Q[1]) ** 2);
      const show = ([x, y]) => math('(', x * scale, ',', y * scale, ')');
      return {
        given: { a, b, c: c * scale, radius: 5 * scale },
        parts: [{
          marks: 3,
          text: `The line ${math(poly([a, 0]), signedTerm(b, 'y'), '=', c * scale)} meets the circle ${math(pow('x', 2), '+', pow('y', 2), '=', 25 * scale * scale)} at the points ${math('A')} and ${math('B')}. Find the length of ${math('AB')}, to 3 significant figures.`,
          answer: sf3(Math.sqrt(square)),
          scheme: [
            ['M1', 'Substitutes the line into the circle to make a quadratic'],
            ['A1', `The points are ${show(P)} and ${show(Q)}`],
            ['A1', math('AB =', root(square), '=', round3(Math.sqrt(square)))],
          ],
        }],
      };
    },
  },

  {
    id: 'area-between', topic: 'Area between graphs', marks: 3, speed: 'slow',
    make(r) {
      const p = r.int(-2, 1);
      const q = p + r.int(2, 5);
      const m = r.nonZero(-3, 3);
      const d = r.int(1, 9);
      // curve = line + (x − p)(x − q), so they meet at x = p and x = q.
      const curve = [1, m - p - q, d + p * q];
      return {
        given: { curve, line: [m, d] },
        parts: [{
          marks: 3,
          text: `Find the exact area of the region enclosed by the curve ${math('y =', poly(curve))} and the line ${math('y =', poly([m, d]))}.`,
          answer: exact((q - p) ** 3, 6),
          scheme: [
            ['B1', `The graphs meet at ${math('x =', p)} and ${math('x =', q)}`],
            ['M1', `Integrates line − curve: ${math(integral(p, q), '(', poly([-1, p + q, -p * q]), ') dx')}`],
            ['A1', math(lowestTerms((q - p) ** 3, 6))],
          ],
        }],
      };
    },
  },

  {
    id: 'binomial-unknown', topic: 'Unknown in a binomial', marks: 3, speed: 'slow',
    make(r) {
      const n = r.int(5, 10);
      const a = r.int(2, 4);
      const first = n * a;
      const second = n * (n - 1) / 2 * a * a;
      return {
        given: { first, second },
        parts: [{
          marks: 3,
          text: `The expansion of ${math(pow('(1 + ax)', 'n'))} begins ${math('1 +', first, 'x +', second, pow('x', 2), '+ …')}, where ${math('a')} is a constant and ${math('n')} is a positive integer. Find the value of ${math('n')}.`,
          answer: exact(n),
          scheme: [
            ['B1', math('na =', first)],
            ['M1', `Uses ${math(frac('n(n - 1)', 2), pow('a', 2), '=', second)} and eliminates ${math('a')}`],
            ['A1', `${math('n =', n)} (and ${math('a =', a)})`],
          ],
        }],
      };
    },
  },

  {
    id: 'perpendicular-bisector', topic: 'Perpendicular bisector', marks: 3, speed: 'slow',
    make(r) {
      const e = r.int(1, 4);
      const f = r.nonZero(-3, 3);
      const A = [r.int(-3, 4), r.int(-4, 5)];
      const B = [A[0] + 2 * e, A[1] + 2 * f];
      const mid = [A[0] + e, A[1] + f];
      return {
        given: { A, B },
        parts: [{
          marks: 3,
          text: `${math('A')} is the point ${math('(', A[0], ',', A[1], ')')} and ${math('B')} is the point ${math('(', B[0], ',', B[1], ')')}. The perpendicular bisector of ${math('AB')} crosses the ${math('y')}-axis at ${math('(0, k)')}. Find the exact value of ${math('k')}.`,
          answer: exact(mid[1] * f + mid[0] * e, f),
          scheme: [
            ['B1', `The midpoint is ${math('(', mid[0], ',', mid[1], ')')}`],
            ['M1', `The gradient of ${math('AB')} is ${math(lowestTerms(f, e))}, so the bisector has gradient ${math(lowestTerms(-e, f))}`],
            ['A1', math('k =', lowestTerms(mid[1] * f + mid[0] * e, f))],
          ],
        }],
      };
    },
  },

  // ==================== 6 MARKS: (a) 1, (b) 2, (c) 3 ====================
  // Every part can be answered without doing the others first.

  {
    id: 'cooling', topic: 'Cooling model', marks: 6, speed: 'steady',
    make(r) {
      const room = r.int(18, 24);
      const extra = 5 * r.int(10, 14);
      const k = r.pick([0.05, 0.08, 0.1, 0.12]);
      const time = r.pick([4, 5, 6, 8]);
      const gap = r.pick([10, 15, 20]);
      const H = (t) => room + extra * Math.exp(-k * t);
      const when = Math.log(extra / gap) / k;
      return {
        given: { room, extra, k, time, target: room + gap },
        stem: `The temperature, ${math('H')} °C, of a cup of tea ${math('t')} minutes after it is made is modelled by ${math('H =', room, '+', extra, pow('e', `-${k}t`))}.`,
        parts: [
          {
            marks: 1,
            text: 'Write down the temperature of the tea, in °C, when it is made.',
            answer: exact(room + extra),
            scheme: [['B1', `${math('t = 0')} gives ${room} + ${extra} = ${room + extra}`]],
          },
          {
            marks: 2,
            text: `Find the temperature of the tea, in °C, after ${time} minutes. Give your answer to 3 significant figures.`,
            answer: sf3(H(time)),
            scheme: [
              ['M1', `Substitutes ${math('t =', time)}`],
              ['A1', `${round3(H(time))} °C`],
            ],
          },
          {
            marks: 3,
            text: `Find the time, in minutes, for the tea to cool to ${room + gap} °C. Give your answer to 3 significant figures.`,
            answer: sf3(when),
            scheme: [
              ['M1', `Rearranges to ${math(pow('e', `-${k}t`), '=', lowestTerms(gap, extra))}`],
              ['M1', `Takes logs: ${math(`-${k}t =`, 'ln', lowestTerms(gap, extra))}`],
              ['A1', `${math('t =', round3(when))} minutes`],
            ],
          },
        ],
      };
    },
  },

  {
    id: 'growth', topic: 'Growth model', marks: 6, speed: 'steady',
    make(r) {
      const start = 50 * r.int(4, 18);
      const k = r.pick([0.15, 0.2, 0.25, 0.3]);
      const time = r.int(2, 5);
      const times = r.pick([4, 5, 8, 10]);
      const rate = start * k * Math.exp(k * time);
      const when = Math.log(times) / k;
      return {
        given: { start, k, time, target: start * times },
        stem: `The number of bacteria, ${math('N')}, in a dish ${math('t')} hours after an experiment starts is modelled by ${math('N =', start, pow('e', `${k}t`))}.`,
        parts: [
          {
            marks: 1,
            text: 'Write down the number of bacteria when the experiment starts.',
            answer: exact(start),
            scheme: [['B1', `${math('t = 0')} gives ${math('N =', start)}`]],
          },
          {
            marks: 2,
            text: `Find the rate of growth, in bacteria per hour, when ${math('t =', time)}. Give your answer to 3 significant figures.`,
            answer: sf3(rate),
            scheme: [
              ['M1', `Differentiates: ${math(frac('dN', 'dt'), '=', tidy(start * k), pow('e', `${k}t`))}`],
              ['A1', `${round3(rate)} per hour`],
            ],
          },
          {
            marks: 3,
            text: `Find the time, in hours, for the number of bacteria to reach ${(start * times).toLocaleString('en-GB')}. Give your answer to 3 significant figures.`,
            answer: sf3(when),
            scheme: [
              ['M1', `Rearranges to ${math(pow('e', `${k}t`), '=', times)}`],
              ['M1', `Takes logs: ${math(`${k}t =`, 'ln', times)}`],
              ['A1', `${math('t =', round3(when))} hours`],
            ],
          },
        ],
      };
    },
  },

  {
    id: 'cubic', topic: 'Cubic curve', marks: 6, speed: 'steady',
    make(r) {
      const p = r.int(-3, 1);
      const q = p + r.pick([2, 4]);
      const c = r.int(2, 12);
      const curve = [1, -3 * (p + q) / 2, 3 * p * q, c];
      const slope = [3, -3 * (p + q), 3 * p * q];
      const x = q + r.int(1, 2);
      const gradient = 3 * (x - p) * (x - q);
      return {
        given: { curve, x },
        stem: `The curve ${math('C')} has equation ${math('y =', poly(curve))}.`,
        parts: [
          {
            marks: 1,
            text: `Write down the ${math('y')}-coordinate of the point where ${math('C')} crosses the ${math('y')}-axis.`,
            answer: exact(c),
            scheme: [['B1', `${math('x = 0')} gives ${math('y =', c)}`]],
          },
          {
            marks: 2,
            text: `Find the gradient of ${math('C')} at the point where ${math('x =', x)}.`,
            answer: exact(gradient),
            scheme: [
              ['M1', `Differentiates: ${math(dydx, '=', poly(slope))}`],
              ['A1', `${gradient}`],
            ],
          },
          {
            marks: 3,
            text: `Find the ${math('x')}-coordinate of the local minimum point of ${math('C')}.`,
            answer: exact(q),
            scheme: [
              ['M1', `Sets ${math(poly(slope), '= 0')}`],
              ['A1', `${math('x =', p)} or ${math('x =', q)}`],
              ['A1', `${math('x =', q)}, because the gradient changes from negative to positive there`],
            ],
          },
        ],
      };
    },
  },

  {
    id: 'ball', topic: 'Height model', marks: 6, speed: 'steady',
    make(r) {
      const a = r.pick([1, 1.5, 2, 2.5]);
      const b = r.pick([10, 12, 14, 16, 18, 20]);
      const time = r.pick([0.5, 1.5]);
      const height = tidy(a + b * time - 5 * time * time);
      const top = tidy(a + b * b / 20);
      return {
        given: { a, b, time },
        stem: `A ball is thrown upwards. Its height, ${math('h')} metres, after ${math('t')} seconds is modelled by ${math('h =', a, '+', b, 't - 5', pow('t', 2))}.`,
        parts: [
          {
            marks: 1,
            text: 'Write down the height, in metres, from which the ball is thrown.',
            answer: exact(a),
            scheme: [['B1', `${math('t = 0')} gives ${math('h =', a)}`]],
          },
          {
            marks: 2,
            text: `Find the height of the ball, in metres, after ${time} seconds.`,
            answer: exact(height),
            scheme: [
              ['M1', `Substitutes ${math('t =', time)}`],
              ['A1', `${height} m`],
            ],
          },
          {
            marks: 3,
            text: 'Find the greatest height reached by the ball, in metres.',
            answer: exact(top),
            scheme: [
              ['M1', `Sets ${math(frac('dh', 'dt'), '=', b, '- 10t = 0')}, or completes the square`],
              ['A1', math('t =', b / 10)],
              ['A1', `${top} m`],
            ],
          },
        ],
      };
    },
  },

  {
    id: 'circle-diameter', topic: 'Circle and tangent', marks: 6, speed: 'steady',
    make(r) {
      const e = r.int(1, 5);
      const f = r.nonZero(-4, 4);
      const A = [r.nonZero(-6, 6), r.int(-5, 7)];
      const B = [A[0] + 2 * e, A[1] + 2 * f];
      const top = A[1] * f + A[0] * e;
      return {
        given: { A, B },
        stem: `${math('A')} is the point ${math('(', A[0], ',', A[1], ')')} and ${math('B')} is the point ${math('(', B[0], ',', B[1], ')')}. ${math('AB')} is a diameter of the circle ${math('C')}.`,
        parts: [
          {
            marks: 1,
            text: `Find the ${math('x')}-coordinate of the centre of ${math('C')}.`,
            answer: exact(A[0] + e),
            scheme: [['B1', `The centre is the midpoint of ${math('AB')}, which is ${math('(', A[0] + e, ',', A[1] + f, ')')}`]],
          },
          {
            marks: 2,
            text: `The radius of ${math('C')} is ${math('r')}. Find the value of ${math(pow('r', 2))}.`,
            answer: exact(e * e + f * f),
            scheme: [
              ['M1', `Uses Pythagoras from the centre to ${math('A')}, or halves ${math('AB')}`],
              ['A1', math(pow('r', 2), '=', e * e, '+', f * f, '=', e * e + f * f)],
            ],
          },
          {
            marks: 3,
            text: `The tangent to ${math('C')} at ${math('A')} crosses the ${math('y')}-axis at ${math('(0, k)')}. Find the exact value of ${math('k')}.`,
            answer: exact(top, f),
            scheme: [
              ['M1', `The gradient of ${math('AB')} is ${math(lowestTerms(f, e))}`],
              ['M1', `The tangent is perpendicular, with gradient ${math(lowestTerms(-e, f))}`],
              ['A1', math('k =', lowestTerms(top, f))],
            ],
          },
        ],
      };
    },
  },
];
