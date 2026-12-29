// Two players in one room, joined by a pretend connection. Time is pretend too,
// so 5 minutes can pass in a moment.
const test = require('node:test');
const assert = require('node:assert/strict');
require('./load.js');

function makeWorld({ lose = () => false } = {}) {
  let time = 1000000;
  const rooms = [];
  const sent = [];
  const add = (options) => {
    const room = makeRoom({
      code: 'KQTM',
      name: '',
      onChange: () => {},
      clock: () => time,
      ...options,
      send: (message) => {
        const copy = JSON.stringify(message); // real messages travel as text
        sent.push(message);
        if (lose(message)) return;
        for (const other of rooms) if (other !== room && !other.offline && !room.offline) other.receive(JSON.parse(copy));
      },
    });
    rooms.push(room);
    return room;
  };
  const pass = (seconds) => {
    for (let i = 0; i < seconds * 2; i++) {
      time += 500;
      for (const room of rooms) if (!room.offline) room.tick();
    }
  };
  return { add, pass, sent, now: () => time };
}

function pair(options) {
  const world = makeWorld(options);
  const host = world.add({ host: true, mode: 'race', name: 'Ali' });
  const guest = world.add({ host: false, mode: 'technique', name: 'Sam' });
  world.pass(3);
  return { ...world, host, guest };
}

test('a guest finds the host and learns which game it is', () => {
  const { host, guest } = pair();
  assert.equal(host.friend.name, 'Sam');
  assert.equal(guest.friend.name, 'Ali');
  assert.equal(guest.mode, 'race');
});

test('the guest can arrive first', () => {
  const world = makeWorld();
  const guest = world.add({ host: false, mode: 'race' });
  world.pass(20);
  assert.equal(guest.friend, null);
  const host = world.add({ host: true, mode: 'technique' });
  world.pass(3);
  assert.ok(host.friend && guest.friend);
  assert.equal(guest.friend.name, 'Your friend', 'no nickname is fine');
});

test('a third person is told the room is full', () => {
  const { host, guest, add, pass } = pair();
  const third = add({ host: false, mode: 'race', name: 'Eve' });
  pass(3);
  assert.equal(third.full, true);
  assert.equal(third.friend, null);
  assert.equal(host.friend.name, 'Sam');
  assert.equal(guest.full, false);
});

test('only the host can start, and both start together', () => {
  const { host, guest, now } = pair();
  guest.start();
  assert.equal(guest.startAt, null);
  host.start();
  assert.equal(host.startAt, now() + 3000);
  assert.equal(guest.startAt, host.startAt);
});

test('a host cannot start alone', () => {
  const world = makeWorld();
  const host = world.add({ host: true, mode: 'race' });
  host.start();
  assert.equal(host.startAt, null);
});

test('the start still gets through if some messages are lost', () => {
  let n = 0;
  const { host, guest, pass } = pair({ lose: (message) => message.type === 'start' && n++ < 3 });
  host.start();
  assert.equal(guest.startAt, null, 'the first one was lost');
  pass(3);
  assert.ok(Math.abs(guest.startAt - host.startAt) <= 1);
});

test('each player sees the other’s recording, even when half the messages are lost', () => {
  let n = 0;
  const { host, guest, pass, now } = pair({ lose: (message) => message.type === 'state' && n++ % 2 === 0 });
  host.start();
  pass(3.5);
  for (const room of [host, guest]) room.mine = newRecording('race', 'KQTM', 300);
  const at = () => (now() - host.startAt) / 1000;
  record(host.mine, at(), 'open', '1');
  pass(10);
  record(host.mine, at(), 'answer', '1', '5');
  host.shareState();
  pass(12);
  assert.equal(finalAnswers(guest.friend.recording)[1], '5');
  assert.equal(guest.friend.finished, false);
  endRecording(host.mine, at());
  pass(12);
  assert.equal(guest.friend.finished, true);
  assert.equal(markMatch(makeRace('KQTM'), guest.friend.recording).total, markMatch(makeRace('KQTM'), host.mine).total);
});

test('a friend who goes quiet counts as lost, and can come back', () => {
  const { host, guest, pass } = pair();
  host.start();
  pass(4);
  for (const room of [host, guest]) room.mine = newRecording('race', 'KQTM', 300);
  pass(6);
  assert.equal(host.isLost(), false);
  guest.offline = true;
  pass(16);
  assert.equal(host.isLost(), true);
  guest.offline = false;
  pass(6);
  assert.equal(host.isLost(), false);
});

test('leaving the lobby frees the place, and leaving a match is noticed', () => {
  const { host, guest, add, pass } = pair();
  guest.offline = false;
  guest.leave();
  assert.equal(host.friend, null);
  guest.offline = true;
  add({ host: false, mode: 'race', name: 'Eve' });
  pass(3);
  assert.equal(host.friend.name, 'Eve');

  const match = pair();
  match.host.start();
  match.pass(4);
  match.guest.leave();
  assert.equal(match.host.isLost(), true);
  assert.ok(match.host.friend, 'their score so far is kept');
});

test('strangers and nonsense are ignored', () => {
  const { host, guest, pass } = pair();
  host.start();
  pass(4);
  const id = guest.friend.id;
  const good = packGhost({ ...newRecording('race', 'KQTM', 300), endedAt: 5 }, 'Ali');
  for (const message of [null, 5, 'hi', {}, { from: 5 }, { from: 'stranger', type: 'state', recording: good, finished: true }, { from: 'stranger', type: 'bye' },
    { from: id, type: 'state', recording: 'rubbish', finished: true }, { from: id, type: 'state' }, { from: id, type: 'dance' },
    { from: id, type: 'state', recording: packGhost({ ...newRecording('race', 'ABCD', 300), endedAt: 5 }, ''), finished: true }]) {
    guest.receive(message);
  }
  assert.equal(guest.friend.recording, null);
  assert.equal(guest.friend.finished, false);
  assert.equal(guest.isLost(), false);

  const fresh = pair();
  for (const wait of [-1, 60000, 'soon', NaN, undefined]) fresh.guest.receive({ from: fresh.guest.friend.id, type: 'start', in: wait });
  assert.equal(fresh.guest.startAt, null);
});

test('a whole match stays far below the free plan’s message limit', () => {
  const { host, guest, pass, sent } = pair();
  host.start();
  pass(3.5);
  for (const room of [host, guest]) room.mine = newRecording('race', 'KQTM', 300);
  const before = sent.length;
  pass(300);
  assert.ok(sent.length - before < 200, `${sent.length - before} messages`);
});
