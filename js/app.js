// app.js
// Runs the five screens: home, live room, match, result, study mode and
// weak topics.

const $ = (id) => document.getElementById(id);
const STORE = 'skip-or-stick-matches';
const NAME = 'skip-or-stick-name';
const PLAYER = 'skip-or-stick-player';
const NOW = 'skip-or-stick-now'; // the match in progress, kept in case of a refresh

let setup = null; // what the home screen is set to: { mode, against, ghost, variant, code }
let live = null; // the open live room: { room, channel, ticker }, or null
let match = null; // the match being played, or null
let shared = null; // the recording on the result screen, ready to send to a friend

// ==================== Small helpers ====================

const marksText = (n) => `${n} mark${n === 1 ? '' : 's'}`;

// Show one screen, hide the others and start at the top.
function showScreen(name) {
  for (const id of ['home', 'lobby', 'match', 'result', 'study', 'topics']) $(id).hidden = id !== name;
  window.scrollTo(0, 0);
}

const isRace = () => match.paper.mode === 'race';
const findPart = (id) => allParts(match.paper).find((part) => part.id === id);
const questionOf = (paper, id) => paper.questions.find((q) => q.parts.some((part) => part.id === id));

// Saved matches. Private windows may refuse to store anything, and the game
// should still work if they do.
function loadMatches() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '[]');
  } catch {
    return [];
  }
}

function loadName() {
  try {
    return localStorage.getItem(NAME) || '';
  } catch {
    return '';
  }
}

function saveName(name) {
  try {
    localStorage.setItem(NAME, name);
  } catch { /* the name is just not remembered */ }
}

function saveMatch(recording) {
  try {
    const others = loadMatches().filter((old) => old.date !== recording.date);
    localStorage.setItem(STORE, JSON.stringify([...others, recording]));
  } catch (error) {
    console.warn('This match could not be saved.', error);
  }
}

// ==================== Home ====================

const MODE_HELP = {
  technique: 'Skip questions or stick with them. Most marks wins.',
  race: 'One at a time, one try each. Most correct wins.',
};

const chosen = (name) => document.querySelector(`#setup input[name=${name}]:checked`).value;

function choose(name, value) {
  document.querySelector(`#setup input[name=${name}][value=${value}]`).checked = true;
}

// Your last finished match in this mode that has at least one answer.
function lastMatch(mode) {
  const played = loadMatches().filter((old) => old.mode === mode && old.events.some((event) => event.type === 'answer'));
  return played.length ? checkRecording(played[played.length - 1]) : null;
}

// Read the home screen, work out who the opponent is and update the text.
function updateSetup() {
  const against = chosen('against');
  const link = $('ghost-link').value.trim();
  const roomCode = $('room-code').value.trim();
  let ghost = null;
  let code = cleanCode($('code').value);
  let variant = 0;
  let ready = code !== null;
  let label = 'Start';
  let help = 'Just you and the clock.';

  if (against === 'ghost') {
    // With a link, race that friend. Without one, race your own last match.
    ghost = link === '' ? lastMatch(chosen('mode')) : readGhost(link);
    if (ghost && link !== '') choose('mode', ghost.mode);
    if (ghost) {
      code = ghost.code;
      // Your own ghost gets a new variant, because you have seen the old answers.
      variant = link === '' ? ghost.variant + 1 : ghost.variant;
      help = link === '' ? 'Race your last match. Same topics, new numbers.' : `You’ll race ${ghost.name || 'your friend'} on the same paper.`;
    } else {
      help = link === '' ? 'Play a match first, or paste a friend’s link.' : 'That link doesn’t work. Copy the whole thing and try again.';
    }
    ready = ghost !== null;
  }
  if (against === 'live') {
    code = roomCode === '' ? newCode() : cleanCode(roomCode);
    ready = code !== null;
    label = roomCode === '' ? 'Create room' : 'Join room';
    help = roomCode === '' ? 'Start together. Your friend joins with a code.' : 'Your friend chooses the game.';
  }

  const mode = chosen('mode');
  setup = { mode, against, ghost, link, variant, code, joining: roomCode !== '' };

  $('mode-help').textContent = MODE_HELP[mode];
  $('against-help').textContent = help;
  $('ghost-link').hidden = against !== 'ghost';
  $('live-row').hidden = against !== 'live';
  $('code-row').hidden = against !== 'solo';
  $('code-now').textContent = against === 'solo' && code ? code : '';
  $('code-help').textContent = ready || against !== 'solo' ? 'The same code always gives the same questions.' : 'A code is 4 letters. It never uses I or O.';
  $('start').textContent = label;
  $('start').disabled = !ready;
}

function goHome() {
  leaveRoom();
  $('code').value = newCode();
  $('room-code').value = '';
  choose('against', 'solo');
  updateSetup();
  showScreen('home');
  $('home').querySelector('h1').focus();
}

// ==================== Live rooms ====================

// Connect, then wait in the lobby. If anything goes wrong, offer a ghost race.
async function openRoom() {
  const { mode, code, joining } = setup;
  const name = $('my-name').value.trim();
  saveName(name);
  lobbyHtml('Connecting', '');
  showScreen('lobby');

  let room = null;
  try {
    if (SUPABASE_URL === '') throw new Error('Live rooms are not set up');
    const channel = await openChannel(`skip-or-stick-${code}`, (message) => room && room.receive(message));
    room = makeRoom({ host: !joining, code, mode, name, send: channel.send, onChange: updateRoom });
    live = { room, channel, ticker: setInterval(room.tick, 500), shown: '' };
    if ($('lobby').hidden) return leaveRoom(); // they went home while it connected
    room.tick();
  } catch {
    if (!$('lobby').hidden) offerGhost();
  }
}

function leaveRoom(sayGoodbye = true) {
  if (!live) return;
  clearInterval(live.ticker);
  if (sayGoodbye) live.room.leave();
  live.channel.close();
  live = null;
}

// Runs whenever something in the room changes.
function updateRoom() {
  if (!live) return;
  const { room } = live;
  if (match && match.ghost && match.ghost.friend) {
    if (room.friend.recording) match.ghost.recording = room.friend.recording;
    if (match.waiting) {
      $('wait-status').textContent = `${match.ghost.name} is ${rivalStatus()}`;
      if (room.friend.finished || room.isLost()) showResult();
    }
  } else if (!$('lobby').hidden) {
    updateLobby();
  }
}

// Show the right message for this moment in the lobby.
function updateLobby() {
  const { room } = live;
  if (room.startAt !== null) {
    const left = room.startAt - Date.now();
    if (left <= 0) {
      setup = { ...setup, mode: room.mode, code: room.code, variant: 0, ghost: null };
      startMatch();
      return;
    }
    setTimeout(updateRoom, Math.min(left, 100)); // check often, so both start on time
    return lobbyHtml(String(Math.ceil(left / 1000)), 'Pen and paper ready');
  }
  const friend = room.friend && escapeText(room.friend.name);
  if (room.outdated && !room.friend) return lobbyHtml('Different versions', 'You and your friend have different versions of this page. Both refresh, then try again.');
  if (room.full) return lobbyHtml('Room full', 'Two people are already in this room.');
  if (room.host && !friend) return lobbyHtml(room.code, 'Your friend chooses Live and types this code.');
  if (room.host) return lobbyHtml(room.code, `${friend} is here.`, '<button type="button" id="start-live" class="main">Start</button>');
  if (!friend) return lobbyHtml('Joining', `Looking for room ${room.code}. Check the code if this takes a while.`);
  return lobbyHtml('You’re in', `Waiting for ${friend} to start ${room.mode === 'race' ? 'a knowledge race' : 'exam technique'}.`);
}

// Only redraw when the words change, so buttons keep working while you tap.
function lobbyHtml(title, text, button = '') {
  const html = `<h1 class="${/^[A-Z]{4}$|^\d$/.test(title) ? 'huge' : ''}">${title}</h1>
    <p class="intro">${text}</p>${button}
    <button type="button" id="leave" class="link">${button || title.length === 1 ? 'Leave' : 'Home'}</button>`;
  if (live && live.shown === html) return;
  if (live) live.shown = html;
  $('lobby').innerHTML = html;
}

// Live is not working, so offer the version that always does.
function offerGhost() {
  const ghost = lastMatch(setup.mode);
  lobbyHtml('Race a ghost instead', `Live rooms can’t connect right now. ${ghost ? 'You can race your last match, with no internet needed.' : 'Play once, then race your own ghost or send it to a friend.'}`,
    `<button type="button" id="ghost-instead" class="main">${ghost ? 'Race my ghost' : 'Play solo'}</button>`);
}

// ==================== Starting and the clock ====================

// The other player, if there is one. In a live match, friend is the person in
// the room, and their recording keeps changing.
function makeRival({ mode, code, ghost, link }, paper) {
  if (live) {
    const { friend } = live.room;
    const blank = newRecording(mode, code, MATCH_SECONDS);
    endRecording(blank, 0);
    return { name: friend.name, paper, recording: friend.recording || blank, friend };
  }
  if (!ghost) return null;
  return { name: link === '' ? 'Your ghost' : ghost.name || 'Your friend', paper: paperFor(ghost), recording: ghost };
}

// Start a match, or carry on with one that was saved before a refresh.
function startMatch(saved = null) {
  const { mode, code, variant } = setup;
  const paper = paperFor({ mode, code, variant, bank: saved ? saved.recording.bank : BANK });

  match = {
    paper,
    recording: saved ? saved.recording : newRecording(mode, code, MATCH_SECONDS, variant),
    ghost: makeRival(setup, paper),
    startedAt: saved ? saved.startedAt : live ? live.room.startAt : Date.now(),
    openId: null,
    ticker: setInterval(tick, 200),
    spent: null, // overtime already used on a part before a refresh
    warned: false,
    overtime: null, // filled in when overtime starts
  };
  if (!saved) {
    match.recording.date = new Date().toISOString();
    match.recording.against = setup.against;
  }
  if (live) live.room.mine = match.recording;

  $('match').className = mode;
  $('match-title').textContent = mode === 'race' ? 'Knowledge race' : 'Exam technique';
  $('announce').textContent = '';
  $('caption').textContent = '';
  $('finish').hidden = false;
  resetFinish();
  showScreen('match');
  if (saved) return carryOn(saved);
  if (mode === 'race') openPart('1');
  else drawPage();
  keepForRefresh();
  tick();
}

// ==================== Surviving a refresh ====================

// Save the match in progress. sessionStorage belongs to one tab, so it survives
// a refresh but does not start the same match in a second tab.
function keepForRefresh() {
  if (!match) return;
  const { recording, startedAt, openId, overtime, ghost } = match;
  const friend = ghost && ghost.friend;
  const progress = {
    setup: { ...setup, ghost: friend ? null : setup.ghost },
    recording,
    startedAt,
    openId,
    draft: openId === null ? '' : typedAnswer(),
    spent: overtime && openId !== null ? { part: openId, seconds: overtime.earlier + overtimeSeconds() } : match.spent,
    room: friend ? { me: live ? live.room.me : '', name: live ? live.room.name : '', host: live ? live.room.host : false, startAt: startedAt, friend } : null,
  };
  try {
    sessionStorage.setItem(NOW, JSON.stringify(progress));
    match.safe = true;
  } catch {
    match.safe = false;
  }
}

function forgetMatch() {
  try {
    sessionStorage.removeItem(NOW);
  } catch { /* nothing was saved */ }
}

// Runs when the page opens. Returns true if there was a match to go back to.
function resumeMatch() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(NOW));
    if (!saved) return false;
    setup = saved.setup;
    if (saved.room) rejoinRoom(saved.room);
    startMatch(saved);
    return true;
  } catch (error) {
    console.warn('The match could not be brought back.', error);
    if (match) clearInterval(match.ticker);
    match = null;
    forgetMatch();
    return false;
  }
}

// Put the screen back as it was. The clock kept running, as it would in an exam.
function carryOn(saved) {
  if (match.recording.endedAt !== null) { // the refresh was after the 5 minutes
    clearInterval(match.ticker);
    match.spent = saved.spent;
    return afterMatch();
  }
  match.openId = saved.openId;
  drawPage();
  if ($('box')) $('box').value = saved.draft;
  const option = document.querySelector(`#answer input[value="${saved.draft}"]`);
  if (option) option.checked = true;
  if ($('stick')) $('stick').disabled = typedAnswer() === '';
  keepForRefresh();
  tick(); // hands in straight away if the time has run out
}

// Go back into a live room as the same player. The match carries on even if
// this never connects.
function rejoinRoom({ me, name, host, startAt, friend }) {
  const { mode, code } = setup;
  const offline = { send() {}, close() {} };
  const room = makeRoom({ me, host, code, mode, name, send: (message) => live && live.channel.send(message), onChange: updateRoom });
  room.friend = { ...friend, heardAt: Date.now() };
  room.startAt = startAt;
  live = { room, channel: offline, ticker: setInterval(room.tick, 500), shown: '' };
  openChannel(`skip-or-stick-${code}`, room.receive).then((channel) => {
    if (live && live.room === room) live.channel = channel;
    else channel.close();
  }, () => {});
}

// Seconds since the start. It uses the real clock instead of counting ticks,
// because browsers slow timers down when the tab is in the background.
function now() {
  return Math.min((Date.now() - match.startedAt) / 1000, MATCH_SECONDS);
}

function tick() {
  if (match.overtime) {
    $('clock').textContent = clockText(match.overtime.before + match.overtime.earlier + overtimeSeconds());
    keepForRefresh(); // so a refresh keeps the stopwatch's time
    return;
  }
  const left = MATCH_SECONDS - now();
  $('clock').textContent = clockText(Math.ceil(left));
  $('time-left').style.width = `${(left / MATCH_SECONDS) * 100}%`;
  $('match').classList.toggle('last-30', left <= 30);
  if (match.ghost) $('caption').textContent = `${match.ghost.name}: ${rivalStatus()}`;
  if (left <= 30 && !match.warned) {
    match.warned = true;
    $('announce').textContent = '30 seconds left';
  }
  if (left <= 0) finishMatch();
}

// What the other player is doing now. For a friend, use everything they have
// sent, and only say "finished" when they say so.
function rivalStatus() {
  const { paper, recording, friend } = match.ghost;
  if (!friend) return ghostStatus(paper, recording, now());
  if (friend.finished) return 'finished';
  if (!live || live.room.isLost()) return 'lost connection';
  return ghostStatus(paper, { ...recording, endedAt: Infinity }, MATCH_SECONDS);
}

// ==================== Answering ====================

// What is in the answer box, or which option is chosen.
function typedAnswer() {
  const option = document.querySelector('#answer input[type=radio]:checked');
  if (option) return option.value;
  const box = $('box');
  return box ? box.value.trim() : '';
}

// Save the answer on screen, but only if it has changed.
function saveAnswer() {
  if (match.openId === null) return;
  const saved = finalAnswers(match.recording)[match.openId] || '';
  const typed = typedAnswer();
  if (typed !== saved) record(match.recording, now(), 'answer', match.openId, typed);
}

function tellFriend() {
  if (live) live.room.shareState();
}

// Open a part, or go back to the questions if id is null.
function openPart(id) {
  match.openId = id;
  record(match.recording, now(), 'open', id);
  tellFriend();
  resetFinish();
  drawPage();
  keepForRefresh();
}

// "Stick": save, then go to the next empty part of this question, or back to
// the questions.
function stick() {
  const typed = typedAnswer();
  const part = findPart(match.openId);
  if (typed === '') return;
  if (!isAnswered(part, typed)) {
    $('hint').textContent = 'Type one number, such as 3, −0.5 or 7/2.';
    $('hint').classList.add('warning');
    $('box').focus();
    return;
  }

  if (match.overtime) return finishOvertimePart(typed);
  saveAnswer();
  if (isRace()) return nextInRace();

  const answers = finalAnswers(match.recording);
  const next = questionOf(match.paper, match.openId).parts.find((p) => !isAnswered(p, answers[p.id]));
  openPart(next ? next.id : null);
}

// "Skip": leave this question. Anything typed is still saved, except in a
// race, where passing means you gave no answer.
function skip() {
  if (match.overtime) return finishOvertimePart('');
  if (isRace()) return nextInRace();
  saveAnswer();
  openPart(null);
}

function nextInRace() {
  const next = Number(match.openId) + 1;
  if (next > match.paper.questions.length) return finishMatch(false);
  openPart(String(next));
}

// Open a question at its first unanswered part.
function openQuestion(number) {
  saveAnswer();
  const answers = finalAnswers(match.recording);
  const { parts } = match.paper.questions[number - 1];
  openPart((parts.find((part) => !isAnswered(part, answers[part.id])) || parts[0]).id);
}

function backToList() {
  saveAnswer();
  openPart(null);
}

// ==================== Overtime ====================

// Explain overtime. The player can skip it, but then the best route only knows
// about the questions they finished in time.
function offerOvertime() {
  const left = unfinishedParts(match.paper, match.recording);
  match.overtime = { queue: left.map((part) => part.id), place: 0, startedAt: 0, before: 0, earlier: 0 };
  match.openId = null;
  $('match').className = 'overtime offer';
  $('caption').textContent = '';
  $('finish').hidden = true;
  $('page').innerHTML = `<div class="middle">
    <h1>${match.recording.endedAt < match.recording.limit ? 'Handed in' : 'Time’s up'}</h1>
    <p class="intro">Your answers are locked in. Now finish the ${left.length === 1 ? 'one' : left.length} you left, against a stopwatch.</p>
    <p class="note">Overtime marks don’t count. They show how long each question really takes you, so we can find your best route.</p>
    <button type="button" id="start-overtime" class="main">Start overtime</button>
    <button type="button" id="skip-overtime" class="link">See my result</button>
  </div>`;
  window.scrollTo(0, 0);
}

function startOvertime() {
  $('match').className = 'overtime';
  $('finish').hidden = false;
  match.ticker = setInterval(tick, 200);
  openOvertimePart();
}

// Seconds spent on the open part since it appeared in overtime.
function overtimeSeconds() {
  return (Date.now() - match.overtime.startedAt) / 1000;
}

// Open the next unfinished part. The stopwatch carries on from the time already
// spent on that part during the match.
function openOvertimePart() {
  const { queue, place } = match.overtime;
  match.openId = queue[place];
  match.overtime.before = secondsPerPart(match.recording)[match.openId] || 0;
  match.overtime.startedAt = Date.now();
  // After a refresh, add the overtime this part had already used.
  match.overtime.earlier = match.spent && match.spent.part === match.openId ? match.spent.seconds : 0;
  match.spent = null;
  $('caption').textContent = `Overtime, ${place + 1} of ${queue.length}`;
  resetFinish();
  drawPage();
  tick();
}

function finishOvertimePart(value) {
  recordOvertime(match.recording, match.openId, match.overtime.earlier + overtimeSeconds(), value);
  tellFriend();
  match.overtime.place += 1;
  if (match.overtime.place < match.overtime.queue.length) openOvertimePart();
  else showResult();
}

// ==================== Drawing the match ====================

// Phones show the questions or one open question. Laptops show both.
function drawPage() {
  $('match').classList.toggle('reading', match.openId !== null);
  if (!isRace() && !match.overtime) $('list').innerHTML = listHtml();
  $('page').innerHTML = match.openId === null
    ? '<p class="empty">Choose a question<span class="note mouse-only">or press 1 to 9</span></p>'
    : questionHtml();
  window.scrollTo(0, 0);
  moveFocus();
}

// Redrawing the page loses the keyboard's place, so put it somewhere useful:
// the answer, then the question's heading, then the next unanswered question.
// Phones skip the answer box, or the keyboard would cover the question.
function moveFocus() {
  const answer = matchMedia('(pointer: fine)').matches && document.querySelector('#box, #answer input');
  const target = answer || document.querySelector('#page h2') || document.querySelector('#list button:not(.done)');
  if (target) target.focus({ preventScroll: true });
}

function listHtml() {
  const answers = finalAnswers(match.recording);
  return match.paper.questions.map((q) => {
    const done = q.parts.filter((part) => isAnswered(part, answers[part.id])).length;
    const open = q.parts.some((part) => part.id === match.openId);
    let state = '';
    if (done > 0) state = `${done}/${q.parts.length}<i class="hidden-text"> parts answered</i>`;
    if (done === q.parts.length) state = '✓<i class="hidden-text"> answered</i>';
    return `<button type="button" data-question="${q.number}" class="${done === q.parts.length ? 'done' : ''}" ${open ? 'aria-current="true"' : ''}>
      <b>${q.number}</b><span>${q.topic}</span><em>${state}</em><span class="worth">${marksText(q.marks)}</span></button>`;
  }).join('');
}

// One question, with the open part and its answer box.
function questionHtml() {
  const question = questionOf(match.paper, match.openId);
  const part = findPart(match.openId);
  const saved = finalAnswers(match.recording)[part.id] || '';
  const [yes, no] = match.overtime ? ['Save', 'Can’t do it'] : isRace() ? ['Submit', 'Pass'] : ['Stick', 'Skip'];

  const tabs = question.parts.length === 1 || match.overtime ? '' : `<div class="segments">${question.parts.map((p) => `
    <button type="button" data-part="${p.id}" ${p === part ? 'aria-current="true"' : ''}>Part ${p.letter}</button>`).join('')}</div>`;

  // Explain the two buttons until the first answer is saved.
  const isNew = !isRace() && !match.overtime && Object.keys(finalAnswers(match.recording)).length === 0;

  return `<h2 tabindex="-1">Question ${question.number}${part.letter && match.overtime ? part.letter : ''}<span>${marksText(part.marks)}</span></h2>
    ${question.stem ? `<p class="text">${question.stem}</p>${tabs}` : ''}
    <p class="text">${part.text}</p>
    <form id="answer">
      ${part.answer.type === 'choice' ? choiceHtml(part, saved) : boxHtml(part, saved)}
      <div class="pair">
        <button type="button" id="skip">${no}</button>
        <button type="submit" id="stick" class="main" ${saved === '' ? 'disabled' : ''}>${yes}</button>
      </div>
      ${isNew ? '<p class="note">Stick saves your answer. Skip leaves it for later.</p>' : ''}
    </form>`;
}

function choiceHtml(part, saved) {
  const options = part.answer.options.map((option, i) => `
    <label><input type="radio" name="option" value="${i}" ${saved === String(i) ? 'checked' : ''}><span>${option}</span></label>`).join('');
  return `<fieldset class="options"><legend class="hidden-text">Choose one answer</legend>${options}</fieldset>`;
}

function boxHtml(part, saved) {
  const hint = part.answer.type === '3sf' ? 'Give 3 significant figures' : 'Exact answer. Don’t round: write 7/3, not 2.33';
  // Number keypads on phones often have no minus or slash, so add our own.
  return `<div class="box-row">
      <input id="box" type="text" inputmode="decimal" maxlength="${LONGEST_ANSWER}" placeholder="Answer" aria-label="Answer" autocomplete="off" value="${escapeText(saved)}" aria-describedby="hint">
      <button type="button" class="key" data-key="−" aria-label="Minus">−</button>
      <button type="button" class="key" data-key="/" aria-label="Fraction line">/</button>
    </div>
    <p id="hint" class="note" role="status">${hint}</p>`;
}

// ==================== Finishing ====================

// The first press asks and the second press finishes.
function pressFinish() {
  if ($('finish').classList.contains('sure')) return match.overtime ? showResult() : finishMatch();
  $('finish').classList.add('sure');
  $('finish').textContent = 'Finish now?';
}

function resetFinish() {
  $('finish').classList.remove('sure');
  $('finish').textContent = 'Finish';
}

// Stop the clock and save. Whatever is typed when the time runs out still
// counts. Nothing is marked on screen yet, because overtime comes first.
function finishMatch(keepTyped = true) {
  clearInterval(match.ticker);
  if (keepTyped) saveAnswer();
  endRecording(match.recording, now());
  tellFriend();
  saveMatch(match.recording);
  afterMatch();
}

// Overtime comes next if there is anything left to finish.
function afterMatch() {
  match.openId = null;
  keepForRefresh();
  if (!isRace() && unfinishedParts(match.paper, match.recording).length > 0) offerOvertime();
  else showResult();
}

// Finished before your friend: wait, because their score could still change.
function waitForFriend() {
  clearInterval(match.ticker);
  match.waiting = true;
  match.openId = null;
  $('match').className = 'overtime offer';
  $('page').innerHTML = `<div class="middle">
    <h1>Waiting for ${escapeText(match.ghost.name)}</h1>
    <p id="wait-status" class="intro" role="status"></p>
    <button type="button" id="stop-waiting" class="link">Don’t wait</button>
  </div>`;
}

// Mark the match and start the replay.
function showResult(wait = true) {
  const { paper, recording, ghost } = match;
  const friend = ghost && ghost.friend;
  if (friend && wait && !friend.finished && live && !live.room.isLost()) return waitForFriend();
  clearInterval(match.ticker);
  if (paper.mode === 'technique') recording.summary = summarise(paper, recording); // for study mode
  saveMatch(recording); // again, now that it includes overtime
  match = null;
  forgetMatch();
  shared = recording;

  const players = [{ name: 'You', paper, recording }];
  if (ghost) players.push(ghost);
  for (const player of players) {
    player.result = markMatch(player.paper, player.recording);
    player.choices = paper.mode === 'race' ? null : judgeChoices(player.paper, player.recording);
  }

  saveOnline(players, friend);
  $('result').innerHTML = resultHtml(players);
  showScreen('result');
  $('result').querySelector('h1').focus();
  startReplay($('result'), players);
}

// Save the match online with progress.js, to build up the weak topics page. It
// never waits, and a failure must not stop the result from showing.
function saveOnline([you, rival], friend) {
  try {
    const { paper, recording } = you;
    const against = friend ? 'live' : rival ? 'ghost' : 'solo';
    const won = rival && winner(you.result, rival.result, paper.mode);
    let outcome = rival ? { first: 'win', second: 'loss', draw: 'draw' }[won] : 'solo';
    if (friend && !friend.finished) outcome = 'unfinished';
    saveProgress(matchToSave(paper, recording, against, rival ? rival.result : null, outcome));
  } catch (error) {
    console.warn('This match could not be saved online.', error);
  }
}

// ==================== The result ====================

function resultHtml(players) {
  const [you, ghost] = players;
  const { paper, recording, result, choices } = you;
  const race = paper.mode === 'race';
  const score = (player) => (race ? player.result.correct : player.result.total);

  let title = race ? `${score(you)} correct` : `${score(you)} out of ${result.outOf}`;
  if (ghost) {
    const won = winner(result, ghost.result, paper.mode);
    const [high, low] = [score(you), score(ghost)].sort((a, b) => b - a);
    title = `${won === 'draw' ? 'Draw' : won === 'first' ? 'You win' : `${escapeText(ghost.name)} wins`}, ${high}–${low}`;
  }

  const wasted = result.parts.filter((part) => part.earned === 0).reduce((sum, part) => sum + part.seconds, 0);
  const facts = race
    ? [[result.correct, 'Correct'], [result.wrong, 'Wrong'], [clockText(wasted), 'Earned nothing']]
    : [[choices.route.marks, 'Best route'], [choices.gap, 'Choice gap'], [clockText(wasted), 'Earned nothing']];

  // Everything with the class "reveal" stays hidden until the replay ends.
  return `
    <button type="button" id="go-home" class="link">‹ Home</button>
    <header class="result-head">
      <h1 tabindex="-1"><span class="until-done">Your replay</span><span class="reveal">${title}</span></h1>
      <p class="intro reveal">${sentence(players, score)}</p>
    </header>
    ${replayHtml(players)}
    <div class="reveal">
      <dl>${facts.map(([number, label]) => `<div><dt>${label}</dt><dd>${number}</dd></div>`).join('')}</dl>
      ${choices && choices.unfinished > 0 ? `<p class="note">${choices.unfinished} left unfinished, so your real best route could be higher.</p>` : ''}
      <div class="pair">
        <button type="button" id="challenge">Challenge</button>
        <button type="button" id="again" class="main">Play again</button>
      </div>
      <form id="share" hidden>
        <input id="name" type="text" maxlength="${LONGEST_NAME}" placeholder="Your nickname" aria-label="Your nickname" autocomplete="off">
        <button type="submit">Copy link</button>
        <p id="share-help" class="note" role="status">Your friend races a recording of this match.</p>
      </form>
      <h2>Your paper</h2>
      <div class="marked">${markedRows(paper, recording, result)}</div>
    </div>`;
}

// The line under the title. If the scores were level, it says what decided it.
function sentence([you, ghost], score) {
  const { mode } = you.paper;
  let tieBreak = ghost && ghost.friend && !ghost.friend.finished ? `${escapeText(ghost.name)} didn’t finish, so this is their score so far. ` : '';
  if (ghost && score(you) === score(ghost) && tieBreak === '') {
    const won = winner(you.result, ghost.result, mode);
    const name = won === 'first' ? 'you' : escapeText(ghost.name);
    const fewer = mode === 'race' && you.result.wrong !== ghost.result.wrong;
    if (won !== 'draw') tieBreak = `Level scores, but ${name} ${fewer ? 'got fewer wrong' : 'got there first'}. `;
  }
  return mode === 'race' ? tieBreak : tieBreak + verdict(you.paper, you.choices);
}

// The marked paper: one row for each part, which opens to show the working.
function markedRows(paper, recording, result) {
  return result.parts.filter((mine) => paper.mode === 'technique' || mine.opened).map((mine) => {
    const question = questionOf(paper, mine.id);
    const part = question.parts.find((p) => p.id === mine.id);
    let answer = 'No answer';
    if (mine.answered) answer = part.answer.type === 'choice' ? part.answer.options[mine.typed] : escapeText(mine.typed);

    return `<details>
      <summary><b class="tick ${mine.right ? 'right' : ''}" aria-label="${mine.right ? 'Right' : mine.answered ? 'Wrong' : 'No answer'}">${mine.right ? '✓' : mine.answered ? '✕' : '–'}</b>
        <span>${mine.id}. ${question.topic}</span><em>${mine.seconds < 1 ? '' : clockText(mine.seconds)}</em><span class="worth">${mine.earned}/${part.marks}</span></summary>
      <div class="working">
        ${question.stem ? `<p class="text">${question.stem}</p>` : ''}
        <p class="text">${part.text}</p>
        <p>You: <b>${answer}</b></p>
        ${mine.right ? '' : `<p>Correct answer: <b>${part.answer.show}</b></p>`}
        ${isRounded(part.answer, mine.typed) ? '<p class="note">So close. You rounded, but this needed an exact answer.</p>' : ''}
        ${overtimeText(part, recording.overtime[part.id])}
        <ol>${part.scheme.map(([mark, line]) => `<li><b>${mark}</b><span>${line}</span></li>`).join('')}</ol>
      </div>
    </details>`;
  }).join('');
}

// What happened to this part in overtime, if anything.
function overtimeText(part, extra) {
  if (!extra) return '';
  const outcome = extra.value === '' ? 'not done' : isRight(part.answer, extra.value) ? 'right' : 'wrong';
  return `<p>Overtime: <b>${outcome}, ${clockText(extra.seconds)} more</b></p>`;
}

// Copy a link that holds this match. The part after # never leaves the
// browser, so no server sees it.
async function copyLink() {
  const name = $('name').value.trim();
  saveName(name);
  // Inside a preview frame the address is no use to anyone else, so copy only
  // the recording. It can be pasted in the same way.
  const address = window.top === window ? location.href.split('#')[0] : '';
  const link = `${address}#${packGhost(shared, name)}`;
  try {
    await navigator.clipboard.writeText(link);
    $('share-help').textContent = 'Copied. Send it to your friend.';
  } catch {
    $('share-help').textContent = 'Copying is blocked here. Select the link and copy it:';
    $('name').maxLength = 100000;
    $('name').value = link;
    $('name').select();
  }
}

// ==================== Study mode ====================

// A random ID, so several people's files can be told apart without names.
function playerId() {
  try {
    if (!localStorage.getItem(PLAYER)) localStorage.setItem(PLAYER, newCode());
    return localStorage.getItem(PLAYER);
  } catch {
    return 'NONE';
  }
}

function openStudy() {
  $('study').innerHTML = studyHtml(studyRows(loadMatches()), playerId());
  showScreen('study');
  $('study').querySelector('h1').focus();
}

// Save the file. A preview frame blocks downloads, so copy the text there.
async function exportCsv() {
  const csv = studyCsv(studyRows(loadMatches()), playerId());
  if (window.top === window) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `skip-or-stick-${playerId()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    $('export-help').textContent = `Saved as ${link.download}.`;
    return;
  }
  try {
    await navigator.clipboard.writeText(csv);
    $('export-help').textContent = 'Copied. Paste it into a spreadsheet or a text file.';
  } catch {
    $('export-help').textContent = 'Downloads are blocked here. Select this and copy it:';
    $('csv').hidden = false;
    $('csv').value = csv;
    $('csv').select();
  }
}

// The first press asks and the second deletes. The next player gets a new ID,
// so friends can take turns on one laptop.
function deleteMatches() {
  const button = $('delete-matches');
  if (!button.classList.contains('sure')) {
    button.classList.add('sure');
    button.textContent = 'Delete them all?';
    $('export-help').textContent = 'This can’t be undone, so export first if you need the data. Results already saved online stay there, without your name.';
    return;
  }
  try {
    localStorage.removeItem(STORE);
    localStorage.removeItem(PLAYER);
    localStorage.removeItem(SESSION); // the next player starts a new anonymous account
    localStorage.removeItem(UNSENT);
  } catch { /* nothing was saved */ }
  openStudy();
}

// ==================== Weak topics ====================

async function openTopics() {
  const page = (html) => { $('topics').innerHTML = html; };
  const message = (title, text) => page(`<button type="button" id="leave-topics" class="link">‹ Home</button>
    <header class="result-head"><h1 tabindex="-1">${title}</h1><p class="intro">${text}</p></header>`);

  showScreen('topics');
  // Without a saved match there is nothing to fetch, so don't make an account.
  if (!kept(SESSION)) {
    page(topicsHtml([]));
  } else {
    message('Loading', 'Fetching your topics.');
    try {
      page(topicsHtml(await weakTopics()));
    } catch (error) {
      console.warn('The topics could not be loaded.', error);
      message('Can’t load your topics', 'Check your internet connection and try again. You can still play.');
    }
  }
  if (!$('topics').hidden) $('topics').querySelector('h1').focus();
}

// ==================== Buttons ====================

$('open-topics').addEventListener('click', openTopics);
$('topics').addEventListener('click', (event) => {
  if (event.target.closest('#leave-topics')) goHome();
});
$('open-study').addEventListener('click', openStudy);
$('study').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id === 'leave-study') goHome();
  if (button.id === 'export') exportCsv();
  if (button.id === 'delete-matches') deleteMatches();
});

$('setup').addEventListener('input', updateSetup);
$('setup').addEventListener('submit', (event) => {
  event.preventDefault(); // stop the browser reloading the page
  updateSetup();
  if ($('start').disabled) return;
  if (setup.against === 'live') openRoom();
  else startMatch();
});
$('lobby').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id === 'leave') goHome();
  if (button.id === 'start-live') live.room.start();
  if (button.id === 'ghost-instead') {
    choose('against', lastMatch(setup.mode) ? 'ghost' : 'solo');
    $('ghost-link').value = '';
    updateSetup();
    startMatch();
  }
});
// Closing the tab tells your friend you have gone. In a match it stays quiet,
// because this could be a refresh and you may be back in a second.
window.addEventListener('pagehide', () => leaveRoom(match === null));
$('new-code').addEventListener('click', () => {
  $('code').value = newCode();
  updateSetup();
});

$('match').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || !match) return;

  if (button.id === 'finish') pressFinish();
  if (button.id === 'skip') skip();
  if (button.id === 'start-overtime') startOvertime();
  if (button.id === 'skip-overtime') showResult();
  if (button.id === 'stop-waiting') showResult(false);
  if (button.id === 'back') backToList();
  if (button.dataset.key) { // our own − and / keys
    const box = $('box');
    box.setRangeText(button.dataset.key, box.selectionStart, box.selectionEnd, 'end');
    box.focus();
    $('stick').disabled = false;
    keepForRefresh();
  }
  if (button.dataset.part) {
    saveAnswer();
    openPart(button.dataset.part);
  }
  if (button.dataset.question) openQuestion(Number(button.dataset.question));
});

// Stick only works once there is something to save.
$('match').addEventListener('input', () => {
  $('stick').disabled = typedAnswer() === '';
  keepForRefresh();
});
$('match').addEventListener('submit', (event) => {
  event.preventDefault();
  if (match) stick();
});

$('result').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id === 'go-home') goHome();
  if (button.id === 'again') { // the same game with a new paper
    leaveRoom();
    choose('against', 'solo');
    $('code').value = newCode();
    updateSetup();
    startMatch();
  }
  if (button.id === 'challenge') {
    $('share').hidden = false;
    $('name').value = loadName();
    $('name').focus();
  }
});
$('result').addEventListener('submit', (event) => {
  event.preventDefault();
  copyLink();
});

// Keyboard shortcuts. In exam technique, 1 to 9 open a question and Escape goes
// back to the list. On the result, Space plays and pauses. Enter already saves
// an answer, because the answer is a form.
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (match && !match.overtime && !isRace()) {
    const typing = event.target.matches('input[type=text]');
    if (event.key === 'Escape' && match.openId !== null) backToList();
    if (!typing && /^[1-9]$/.test(event.key)) {
      event.preventDefault(); // or the number would land in the new answer box
      openQuestion(Number(event.key));
    }
  }
  if (!$('result').hidden && event.key === ' ' && event.target.matches('body, h1')) {
    event.preventDefault();
    $('play').click();
  }
});

// When a phone's keyboard opens, scroll just enough to keep the buttons above it.
function clearKeyboard() {
  if (!$('box') || document.activeElement !== $('box')) return;
  const screenEnd = visualViewport.offsetTop + visualViewport.height;
  const hidden = $('stick').getBoundingClientRect().bottom + 12 - screenEnd;
  if (hidden > 0) window.scrollBy(0, hidden);
}
if (window.visualViewport) visualViewport.addEventListener('resize', clearKeyboard);

// A refresh brings the match back. Only ask first if it could not be saved.
window.addEventListener('beforeunload', (event) => { if (match && !match.safe) event.preventDefault(); });

// Going back to a page the browser had frozen: start again from the saved match.
window.addEventListener('pageshow', (event) => { if (event.persisted && match) location.reload(); });

// ==================== Opening the page ====================

// A friend's link has their match after the #, so set up the race straight away.
function openLink() {
  if (location.hash.length < 2 || match) return;
  $('ghost-link').value = location.hash;
  choose('against', 'ghost');
  updateSetup();
  showScreen('home');
}

$('code').value = newCode();
$('my-name').value = loadName();
updateSetup();
if (!resumeMatch()) openLink();
sendUnsent(); // matches that could not be saved online last time
window.addEventListener('hashchange', openLink);
