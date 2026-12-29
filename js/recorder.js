// recorder.js
// Keeps a diary of a match. Times are in seconds since the start.
// Events look like this:
//   { t: 0,    type: 'open',   part: null }              looking at the paper
//   { t: 4.2,  type: 'open',   part: '3' }               opened question 3
//   { t: 31.7, type: 'answer', part: '3', value: '12' }  saved an answer
// The replay and ghost mode can be rebuilt from this list alone.

function newRecording(mode, code, limit) {
  return {
    version: 1,
    mode,
    code,
    limit,
    endedAt: null,
    events: [{ t: 0, type: 'open', part: null }],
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

// Seconds spent on each part. Time with no question open is "choosing".
// Each "open" event lasts until the next one, or until the match ends.
function secondsPerPart(recording) {
  const totals = {};
  const opens = recording.events.filter((event) => event.type === 'open');
  opens.forEach((event, i) => {
    const until = i + 1 < opens.length ? opens[i + 1].t : recording.endedAt;
    const name = event.part === null ? 'choosing' : event.part;
    totals[name] = (totals[name] || 0) + (until - event.t);
  });
  return totals;
}
