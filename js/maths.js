// maths.js
// Small helpers that write maths using MathML, the maths version of HTML.
// Browsers can draw it without a library.

// Turn plain text such as "y = 3x" into MathML tags:
// <mn> for numbers, <mi> for letters and <mo> for symbols.
function tokens(text) {
  return text.replace(/\d+(\.\d+)?|sin|cos|tan|ln|log|\S/g, (bit) => {
    if (/^\d/.test(bit)) return `<mn>${bit}</mn>`;
    if (/^(sin|cos|tan|ln|log)$/.test(bit)) {
      return `<mspace width="0.17em"/><mi>${bit}</mi><mspace width="0.17em"/>`;
    }
    if (/^[a-zA-Zθπ]/.test(bit)) return `<mi>${bit}</mi>`;
    if (bit === '<') return '<mo>&lt;</mo>';
    if (bit === '-') return '<mo>−</mo>';
    return `<mo>${bit}</mo>`;
  });
}

// Join parts into one row. A part can be a number, plain text, or MathML
// that another helper has already made (it starts with "<m").
function row(...parts) {
  const inside = parts.map((part) => {
    if (typeof part === 'number') {
      return `<mn>${String(part).replace('-', '−')}</mn>`;
    }
    return part.startsWith('<m') ? part : tokens(part);
  });
  return `<mrow>${inside.join('')}</mrow>`;
}

// \u2060 is an invisible character that stops a full stop or comma after the
// maths from slipping onto the next line on its own.
const math = (...parts) => `<math>${row(...parts)}</math>\u2060`;
const frac = (top, bottom) => `<mfrac>${row(top)}${row(bottom)}</mfrac>`;
const pow = (base, power) => (power === 1 ? row(base) : `<msup>${row(base)}${row(power)}</msup>`);
const root = (inside) => `<msqrt>${row(inside)}</msqrt>`;
const logBase = (base) => `<mspace width="0.17em"/><msub><mi>log</mi>${row(base)}</msub><mspace width="0.17em"/>`;
const trigSquared = (name) => `<mspace width="0.17em"/><msup><mi>${name}</mi><mn>2</mn></msup><mspace width="0.17em"/>`;
const integral = (low, high) => `<msubsup><mo>∫</mo>${row(low)}${row(high)}</msubsup>`;

// A column vector with x above y.
const vector = (x, y) => `<mrow><mo>[</mo><mtable><mtr><mtd>${row(x)}</mtd></mtr><mtr><mtd>${row(y)}</mtd></mtr></mtable><mo>]</mo></mrow>`;

// "+ 5" or "− 5", for the middle of an expression.
const signed = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);

// Write a polynomial from its coefficients, highest power first.
// poly([2, 0, -1]) gives 2x² − 1.
function poly(coefficients, letter = 'x') {
  let out = '';
  coefficients.forEach((c, i) => {
    if (c === 0) return;
    const power = coefficients.length - 1 - i;
    if (c < 0) out += '<mo>−</mo>';
    else if (out !== '') out += '<mo>+</mo>';
    if (Math.abs(c) !== 1 || power === 0) out += `<mn>${Math.abs(c)}</mn>`;
    if (power === 1) out += `<mi>${letter}</mi>`;
    if (power > 1) out += pow(letter, power);
  });
  return `<mrow>${out}</mrow>`;
}

// Highest common factor, by Euclid's method.
function hcf(a, b) {
  return b === 0 ? Math.abs(a) : hcf(b, a % b);
}

// A fraction in its lowest terms, or a whole number if it cancels.
function lowestTerms(top, bottom) {
  const factor = hcf(top, bottom) * (bottom < 0 ? -1 : 1);
  const t = top / factor;
  const b = bottom / factor;
  if (b === 1) return row(t);
  return t < 0 ? row('-', frac(-t, b)) : frac(t, b);
}

// Remove tiny decimal errors such as 0.1 + 0.2 = 0.30000000000000004.
const tidy = (n) => Math.round(n * 1e6) / 1e6;

// Round to 3 significant figures.
const round3 = (n) => Number(n.toPrecision(3));

// 65.2 seconds becomes "1:05".
function clockText(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// Typed text must never be treated as HTML.
function escapeText(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
