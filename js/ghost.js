// ghost.js
// A ghost is a recording of an earlier match that you race against. This file
// turns a recording into text that can be sent to a friend, and back again.

const LONGEST_ANSWER = 20;
const LONGEST_NAME = 20;

// Pack a recording into text that is safe to put in a link. It holds what the
// player did, never a score: the score is always worked out again by marking.
function packGhost(recording, name) {
  const tenths = (t) => Math.round(t * 10) / 10;
  const short = {
    m: recording.mode,
    c: recording.code,
    v: recording.variant,
    b: recording.bank || 1,
    n: name,
    z: tenths(recording.endedAt),
    // [time, part] means opened. [time, part, value] means answered.
    e: recording.events.map((event) => (event.type === 'open'
      ? [tenths(event.t), event.part]
      : [tenths(event.t), event.part, event.value])),
    o: Object.entries(recording.overtime).map(([part, { seconds, value }]) => [part, tenths(seconds), value]),
  };
  // btoa only takes simple characters, so turn the text into bytes first.
  const bytes = new TextEncoder().encode(JSON.stringify(short));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Unpack a pasted link or code. Returns null if anything about it is wrong.
function readGhost(text) {
  try {
    const packed = text.trim().split('#').pop().replaceAll('-', '+').replaceAll('_', '/');
    if (packed === '' || packed.length > 20000) return null;
    const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
    const short = JSON.parse(new TextDecoder().decode(bytes));
    return checkRecording({
      mode: short.m,
      code: short.c,
      variant: short.v,
      bank: short.b,
      name: short.n,
      endedAt: short.z,
      events: short.e.map(([t, part, value]) => (value === undefined
        ? { t, type: 'open', part }
        : { t, type: 'answer', part, value })),
      overtime: Object.fromEntries(short.o.map(([part, seconds, value]) => [part, { seconds, value }])),
    });
  } catch {
    return null; // not a ghost at all
  }
}

// A link can be edited by anyone, so check every value and build a clean copy.
function checkRecording(data) {
  const { mode, variant = 0, bank = 1, events, endedAt, overtime = {} } = data;
  const code = cleanCode(String(data.code));
  const between = (n, low, high) => typeof n === 'number' && n >= low && n <= high;
  const isAnswer = (value) => typeof value === 'string' && value.length <= LONGEST_ANSWER;

  if (mode !== 'technique' && mode !== 'race') return null;
  if (code === null || !Number.isInteger(variant) || !between(variant, 0, 9999)) return null;
  if (!Number.isInteger(bank) || !between(bank, 1, BANK)) return null; // made with questions we don't have
  if (!Array.isArray(events) || events.length === 0 || events.length > 5000) return null;

  const clean = newRecording(mode, code, MATCH_SECONDS, variant, bank);
  clean.name = typeof data.name === 'string' ? data.name.trim().slice(0, LONGEST_NAME) : '';
  const ids = allParts(paperFor(clean)).map((part) => part.id);

  // Events must start at 0, stay in order and be about real questions.
  clean.events = [];
  let last = 0;
  for (const { t, type, part, value } of events) {
    if (!between(t, last, MATCH_SECONDS)) return null;
    if (type === 'open' ? part !== null && !ids.includes(part) : !ids.includes(part) || !isAnswer(value)) return null;
    record(clean, t, type === 'open' ? 'open' : 'answer', part, value);
    last = t;
  }
  if (clean.events[0].type !== 'open' || clean.events[0].t !== 0) return null;
  if (!between(endedAt, last, MATCH_SECONDS)) return null;
  endRecording(clean, endedAt);

  for (const [part, extra] of Object.entries(overtime)) {
    if (!ids.includes(part) || !between(extra.seconds, 0, 36000) || !isAnswer(extra.value)) return null;
    recordOvertime(clean, part, extra.seconds, extra.value);
  }
  return clean;
}

// What the ghost is doing at one moment. It never says whether the ghost was
// right, because marks stay hidden until the end.
function ghostStatus(paper, recording, t) {
  if (t >= recording.endedAt) return 'finished';
  const stay = visits(recording).findLast((visit) => visit.from <= t);
  const soFar = finalAnswers({ events: recording.events.filter((event) => event.t <= t) });
  const answered = allParts(paper).filter((part) => isAnswered(part, soFar[part.id])).length;
  return `${stay.part === null ? 'choosing' : `on ${stay.part}`}, ${answered} answered`;
}
