// recorder.js
// Keeps a diary of a match. Times are in seconds since the start.
// Events look like this:
//   { t: 0,    type: 'open',   part: null }              looking at the paper
//   { t: 4.2,  type: 'open',   part: '3' }               opened question 3
//   { t: 31.7, type: 'answer', part: '3', value: '12' }  saved an answer
// The replay and ghost mode can be rebuilt from this list alone.
//
// Overtime is kept apart, because it never changes the score:
//   overtime: { '7': { seconds: 48.3, value: '1.19' } }

// code, variant and bank say which paper it was (see paper.js).
function newRecording(mode, code, limit, variant = 0, bank = BANK) {
  return {
    version: 1,
    mode,
    code,
    variant,
    bank,
    limit,
    endedAt: null,
    events: [{ t: 0, type: 'open', part: null }],
    overtime: {},
  };
}

// Add an event. Nothing is accepted once the match is over.
function record(recording, t, type, part, value) {
  if (recording.endedAt !== null || t > recording.limit) return false;
  const event = { t, type, part };
  if (type === 'answer') event.value = value;
  recording.events.push(event);
  return true;
}

function endRecording(recording, t) {
  recording.endedAt = Math.min(t, recording.limit);
}

// Every stay on a question, in order: [{ part: '3', from: 4.2, to: 31.7 }].
// Each "open" event lasts until the next one, or until the match ends.
function visits(recording) {
  const opens = recording.events.filter((event) => event.type === 'open');
  return opens.map((event, i) => ({
    part: event.part,
    from: event.t,
    to: i + 1 < opens.length ? opens[i + 1].t : recording.endedAt,
  }));
}

// Seconds spent on each part. Time with no question open is "choosing".
function secondsPerPart(recording) {
  const totals = {};
  for (const { part, from, to } of visits(recording)) {
    const name = part === null ? 'choosing' : part;
    totals[name] = (totals[name] || 0) + (to - from);
  }
  return totals;
}

// Note how long an unfinished part took in overtime, and the answer given.
// An empty answer means the player said they could not do it.
function recordOvertime(recording, part, seconds, value) {
  recording.overtime[part] = { seconds, value };
}
