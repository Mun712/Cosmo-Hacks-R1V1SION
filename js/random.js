// random.js
// Repeatable random numbers. The same paper code always gives the same
// numbers, so two players who share a code get exactly the same paper.

// I and O are left out because they look like 1 and 0.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

// Make a new 4-letter code. This is the only place that uses Math.random.
function newCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  }
  return code;
}

// Tidy up a typed code. Returns null if it is not a real code.
function cleanCode(text) {
  const code = text.trim().toUpperCase();
  if (code.length !== 4) return null;
  for (const letter of code) {
    if (!CODE_LETTERS.includes(letter)) return null;
  }
  return code;
}

// Read the code as a base-24 number, so every code has its own seed.
function codeToSeed(code) {
  let seed = 0;
  for (const letter of code) {
    seed = seed * CODE_LETTERS.length + CODE_LETTERS.indexOf(letter);
  }
  return seed + 1; // never 0, because 0 would stay 0 for ever below
}

// Park-Miller generator: multiply, then keep the remainder.
// The numbers look random but the same seed always gives the same list.
function makeRandom(seed) {
  let state = seed;

  function next() { // a number between 0 and 1
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  }

  // Seeds that are close together start off similar, so skip the first few.
  for (let i = 0; i < 10; i++) next();

  // A whole number from low to high, including both ends.
  function int(low, high) {
    return low + Math.floor(next() * (high - low + 1));
  }

  // Like int, but never 0.
  function nonZero(low, high) {
    const n = int(low, high);
    return n === 0 ? high : n;
  }

  // One item from a list.
  function pick(list) {
    return list[int(0, list.length - 1)];
  }

  // A shuffled copy of a list (Fisher-Yates: swap each item with an
  // earlier one, working backwards).
  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  return { int, nonZero, pick, shuffle };
}
