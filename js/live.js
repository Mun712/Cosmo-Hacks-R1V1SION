// live.js
// Live rooms for two players, using Supabase Realtime. Supabase only passes
// messages between the two browsers. Nothing is stored and there is no database
// table. Your friend is treated as a ghost that keeps updating.

const CONNECT_SECONDS = 8;
const LOST_SECONDS = 15;

// ==================== The connection ====================

// Join a channel. Anything one player sends reaches the other player's
// onMessage. This follows Supabase's published Realtime protocol: open a
// WebSocket, ask to join, then send a heartbeat so it stays open.
// The promise fails if it cannot connect in time.
function openChannel(name, onMessage) {
  const topic = `realtime:${name}`;
  const address = `${SUPABASE_URL.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${SUPABASE_KEY}&vsn=1.0.0`;
  let socket = null;
  let sent = 0;
  let joinRef = null;
  let closed = false;

  function push(to, event, payload) {
    if (socket.readyState !== WebSocket.OPEN) return;
    sent += 1;
    if (event === 'phx_join') joinRef = String(sent);
    socket.send(JSON.stringify({ topic: to, event, payload, ref: String(sent), join_ref: joinRef }));
  }

  function close() {
    closed = true;
    clearInterval(heartbeat);
    if (socket) socket.close();
  }

  const heartbeat = setInterval(() => push('phoenix', 'heartbeat', {}), 20000);
  const channel = {
    send: (message) => push(topic, 'broadcast', { type: 'broadcast', event: 'message', payload: message }),
    close,
  };

  return new Promise((resolve, reject) => {
    const fail = (reason) => {
      close();
      reject(new Error(reason));
    };
    const timer = setTimeout(() => fail('Could not connect in time'), CONNECT_SECONDS * 1000);

    function connect() {
      socket = new WebSocket(address);
      socket.onopen = () => push(topic, 'phx_join', {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false },
      });
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.topic !== topic) return;
        if (message.event === 'broadcast') onMessage(message.payload.payload);
        if (message.event === 'phx_reply' && message.ref === joinRef) {
          clearTimeout(timer);
          if (message.payload.status === 'ok') resolve(channel);
          else fail('Supabase refused the connection');
        }
      };
      // If the connection drops, keep trying until we leave the room.
      socket.onclose = () => { if (!closed) setTimeout(() => { if (!closed) connect(); }, 2000); };
    }
    connect();
  });
}

// ==================== The room ====================

// The rules for two players in one room. The host made the room. The guest
// joined with the code. Messages:
//   hello    guest: I'm here, repeated until the match starts
//   welcome  host: you're in, and this is the game we're playing
//   full     host: someone else already has your place
//   start    host: begin in this many milliseconds, repeated during the countdown
//   state    both: my whole recording so far, sent on every change
//   bye      both: I've left
// send passes a message to the channel. onChange runs when anything changes.
function makeRoom({ host, code, mode, name, send, onChange, clock = Date.now, me = Math.random().toString(36).slice(2, 12) }) {
  const say = (type, more = {}) => send({ from: me, type, ...more });
  let ticks = 0;

  const room = {
    me, // a random ID, so each player knows whose message it is
    name,
    host,
    code,
    mode, // the guest only knows this once the host says welcome
    friend: null,
    full: false,
    outdated: false, // the two pages have different versions of the questions
    startAt: null,
    mine: null, // my own recording, once the match starts
  };

  function meet(message) {
    room.friend = {
      id: message.from,
      name: typeof message.name === 'string' && message.name.trim() ? message.name.trim().slice(0, LONGEST_NAME) : 'Your friend',
      recording: null,
      finished: false,
      left: false,
      heardAt: clock(),
    };
  }

  // Messages come from outside, so check them before believing them.
  room.receive = (message) => {
    if (typeof message !== 'object' || message === null || typeof message.from !== 'string') return;
    if (message.from === me || (message.to !== undefined && message.to !== me)) return;
    const known = room.friend !== null && room.friend.id === message.from;

    // Different versions would give the two players different papers.
    if (['hello', 'welcome'].includes(message.type) && room.friend === null && message.bank !== BANK) {
      room.outdated = true;
      if (host) say('welcome', { to: message.from, name, mode, bank: BANK }); // so the guest finds out too
      return onChange();
    }
    if (message.type === 'hello' && host && room.startAt === null) {
      if (room.friend === null) meet(message);
      room.outdated = false;
      if (room.friend.id === message.from) say('welcome', { to: message.from, name, mode, bank: BANK });
      else say('full', { to: message.from });
    }
    if (message.type === 'full' && !host && room.friend === null) room.full = true;
    if (message.type === 'welcome' && !host && room.friend === null && ['technique', 'race'].includes(message.mode)) {
      room.mode = message.mode;
      room.outdated = false;
      meet(message);
    }
    if (message.type === 'start' && !host && known && room.startAt === null && message.in >= 0 && message.in <= 5000) {
      room.startAt = clock() + message.in;
    }
    if (message.type === 'state' && known) {
      const recording = readGhost(String(message.recording));
      if (recording && recording.code === code && recording.mode === room.mode && recording.variant === 0 && recording.bank === BANK) {
        room.friend.recording = recording;
        room.friend.finished = message.finished === true;
      }
    }
    if (known) {
      room.friend.heardAt = clock();
      room.friend.left = message.type === 'bye';
      if (room.friend.left && room.startAt === null) room.friend = null; // their place is free again
    }
    onChange();
  };

  // Tell your friend everything you have done so far. Sending the whole
  // recording each time means a lost message never matters.
  room.shareState = () => {
    if (room.mine === null) return;
    const soFar = Math.min((clock() - room.startAt) / 1000, MATCH_SECONDS);
    const endedAt = room.mine.endedAt === null ? soFar : room.mine.endedAt;
    say('state', { recording: packGhost({ ...room.mine, endedAt }, name), finished: room.mine.endedAt !== null });
  };

  // The host starts a 3 second countdown for both players.
  room.start = () => {
    if (!host || room.friend === null || room.startAt !== null) return;
    room.startAt = clock() + 3000;
    say('start', { in: 3000 });
  };

  // Runs twice a second while the room is open.
  room.tick = () => {
    if (room.startAt === null) {
      if (!host && !room.full && ticks % 4 === 0) say('hello', { name, bank: BANK });
      if (host && room.friend && room.isLost()) room.friend = null;
    } else if (clock() < room.startAt) {
      if (host) say('start', { in: room.startAt - clock() });
    } else if (ticks % 10 === 0) {
      room.shareState();
    }
    ticks += 1;
    onChange();
  };

  room.isLost = () => room.friend.left || clock() - room.friend.heardAt > LOST_SECONDS * 1000;
  room.leave = () => say('bye');
  return room;
}
