// app.js
// Runs the three screens: home, match and result.

const $ = (id) => document.getElementById(id);
const STORE = 'skip-or-stick-matches';
const NAME = 'skip-or-stick-name';

let setup = null; // what the home screen is set to: { mode, ghost, variant, code }
let match = null; // the match being played, or null
let shared = null; // the recording on the result screen, ready to send to a friend

// ==================== Small helpers ====================

const marksText = (n) => `${n} mark${n === 1 ? '' : 's'}`;

// Show one screen, hide the others and start at the top.
function showScreen(name) {
  for (const id of ['home', 'match', 'result']) $(id).hidden = id !== name;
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
  let ghost = null;
  let help = 'Just you and the clock.';

  if (against === 'friend') {
    ghost = readGhost($('ghost-link').value);
    if (ghost) {
      choose('mode', ghost.mode);
      help = `You’ll race ${ghost.name || 'your friend'} on the same paper.`;
    } else {
      help = $('ghost-link').value.trim() === '' ? 'They tap Challenge after a match to get one.' : 'That link doesn’t work. Copy the whole thing and try again.';
    }
  }
  const mode = chosen('mode');
  if (against === 'self') {
    ghost = lastMatch(mode);
    help = ghost ? 'Race your last match. Same topics, new numbers.' : 'Play a match first, then you can race it here.';
  }

  const code = ghost ? ghost.code : cleanCode($('code').value);
  // Your own ghost gets a new variant, because you have seen the old answers.
  const variant = ghost ? ghost.variant + (against === 'self' ? 1 : 0) : 0;
  setup = { mode, against, ghost, variant, code };

  $('mode-help').textContent = MODE_HELP[mode];
  $('against-help').textContent = help;
  $('ghost-link').hidden = against !== 'friend';
  $('code-row').hidden = against !== 'solo';
  $('code-now').textContent = code || '';
  $('code-help').textContent = code || against !== 'solo' ? 'The same code always gives the same questions.' : 'A code is 4 letters. It never uses I or O.';
  $('start').disabled = code === null || (against !== 'solo' && ghost === null);
}

function goHome() {
  $('code').value = newCode();
  choose('against', 'solo');
  updateSetup();
  showScreen('home');
  $('home').querySelector('h1').focus();
}

// ==================== Starting and the clock ====================

function startMatch() {
  const { mode, code, variant, ghost, against } = setup;
  const paper = paperFor({ mode, code, variant });

  match = {
    paper,
    recording: newRecording(mode, code, MATCH_SECONDS, variant),
    ghost: ghost && {
      name: against === 'self' ? 'Your ghost' : ghost.name || 'Your friend',
      recording: ghost,
      paper: paperFor(ghost),
    },
    startedAt: Date.now(),
    openId: null,
    ticker: setInterval(tick, 200),
    warned: false,
    overtime: null, // filled in when overtime starts
  };
  match.recording.date = new Date().toISOString();

  $('match').className = mode;
  $('announce').textContent = '';
  $('caption').textContent = '';
  $('finish').hidden = false;
  resetFinish();
  showScreen('match');
  if (mode === 'race') openPart('1');
  else drawPage();
  tick();
}

// Seconds since the start. It uses the real clock instead of counting ticks,
// because browsers slow timers down when the tab is in the background.
function now() {
  return Math.min((Date.now() - match.startedAt) / 1000, MATCH_SECONDS);
}

function tick() {
  if (match.overtime) {
    $('clock').textContent = clockText(match.overtime.before + overtimeSeconds());
    return;
  }
  const left = MATCH_SECONDS - now();
  $('clock').textContent = clockText(Math.ceil(left));
  $('time-left').style.width = `${(left / MATCH_SECONDS) * 100}%`;
  $('match').classList.toggle('last-30', left <= 30);
  if (match.ghost) {
    const { name, paper, recording } = match.ghost;
    $('caption').textContent = `${name}: ${ghostStatus(paper, recording, now())}`;
  }
  if (left <= 30 && !match.warned) {
    match.warned = true;
    $('announce').textContent = '30 seconds left';
  }
  if (left <= 0) finishMatch();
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

// Open a part, or go back to the questions if id is null.
function openPart(id) {
  match.openId = id;
  record(match.recording, now(), 'open', id);
  resetFinish();
  drawPage();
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

// ==================== Overtime ====================

// Explain overtime. The player can skip it, but then the best route only knows
// about the questions they finished in time.
function offerOvertime() {
  const left = unfinishedParts(match.paper, match.recording);
  match.overtime = { queue: left.map((part) => part.id), place: 0, startedAt: 0, before: 0 };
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
  $('caption').textContent = `Overtime, ${place + 1} of ${queue.length}`;
  resetFinish();
  drawPage();
  tick();
}

function finishOvertimePart(value) {
  recordOvertime(match.recording, match.openId, overtimeSeconds(), value);
  match.overtime.place += 1;
  if (match.overtime.place < match.overtime.queue.length) openOvertimePart();
  else showResult();
}

// ==================== Drawing the match ====================

// Phones show the questions or one open question. Laptops show both.
function drawPage() {
  $('match').classList.toggle('reading', match.openId !== null);
  if (!isRace() && !match.overtime) $('list').innerHTML = listHtml();
  $('page').innerHTML = match.openId === null ? '<p class="empty">Choose a question</p>' : questionHtml();
  window.scrollTo(0, 0);
  // Put the cursor in the box, except on phones, where the keyboard would
  // pop up and cover the question.
  if ($('box') && matchMedia('(pointer: fine)').matches) $('box').focus();
}

function listHtml() {
  const answers = finalAnswers(match.recording);
  return match.paper.questions.map((q) => {
    const done = q.parts.filter((part) => isAnswered(part, answers[part.id])).length;
    const open = q.parts.some((part) => part.id === match.openId);
    const state = done === 0 ? '' : done === q.parts.length ? '✓' : `${done}/${q.parts.length}`;
    return `<button type="button" data-question="${q.number}" ${open ? 'aria-current="true"' : ''}
      aria-label="Question ${q.number}, ${q.topic}, ${marksText(q.marks)}, ${done} of ${q.parts.length} answered">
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

  return `<h2>Question ${question.number}${part.letter && match.overtime ? part.letter : ''}<span>${marksText(part.marks)}</span></h2>
    ${question.stem ? `<p class="text">${question.stem}</p>${tabs}` : ''}
    <p class="text">${part.text}</p>
    <form id="answer">
      ${part.answer.type === 'choice' ? choiceHtml(part, saved) : boxHtml(part, saved)}
      <div class="pair">
        <button type="button" id="skip">${no}</button>
        <button type="submit" id="stick" class="main" ${saved === '' ? 'disabled' : ''}>${yes}</button>
      </div>
    </form>`;
}

function choiceHtml(part, saved) {
  const options = part.answer.options.map((option, i) => `
    <label><input type="radio" name="option" value="${i}" ${saved === String(i) ? 'checked' : ''}><span>${option}</span></label>`).join('');
  return `<fieldset class="options"><legend class="hidden-text">Choose one answer</legend>${options}</fieldset>`;
}

function boxHtml(part, saved) {
  const hint = part.answer.type === '3sf' ? '3 significant figures' : 'Whole number, decimal or fraction';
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
  saveMatch(match.recording);
  if (!isRace() && unfinishedParts(match.paper, match.recording).length > 0) offerOvertime();
  else showResult();
}

// Mark the match and start the replay.
function showResult() {
  const { paper, recording, ghost } = match;
  clearInterval(match.ticker);
  saveMatch(recording); // again, now that it includes overtime
  match = null;
  shared = recording;

  const players = [{ name: 'You', paper, recording }];
  if (ghost) players.push(ghost);
  for (const player of players) {
    player.result = markMatch(player.paper, player.recording);
    player.choices = paper.mode === 'race' ? null : judgeChoices(player.paper, player.recording);
  }

  $('result').innerHTML = resultHtml(players);
  showScreen('result');
  $('result').querySelector('h1').focus();
  startReplay($('result'), players);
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
  let tieBreak = '';
  if (ghost && score(you) === score(ghost)) {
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
  try { localStorage.setItem(NAME, name); } catch { /* the name is just not remembered */ }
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

// ==================== Buttons ====================

$('setup').addEventListener('input', updateSetup);
$('setup').addEventListener('submit', (event) => {
  event.preventDefault(); // stop the browser reloading the page
  updateSetup();
  if (!$('start').disabled) startMatch();
});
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
  if (button.id === 'back') {
    saveAnswer();
    openPart(null);
  }
  if (button.dataset.key) { // our own − and / keys
    const box = $('box');
    box.setRangeText(button.dataset.key, box.selectionStart, box.selectionEnd, 'end');
    box.focus();
    $('stick').disabled = false;
  }
  if (button.dataset.part) {
    saveAnswer();
    openPart(button.dataset.part);
  }
  if (button.dataset.question) {
    saveAnswer();
    const answers = finalAnswers(match.recording);
    const { parts } = match.paper.questions[button.dataset.question - 1];
    openPart((parts.find((part) => !isAnswered(part, answers[part.id])) || parts[0]).id);
  }
});

// Stick only works once there is something to save.
$('match').addEventListener('input', () => { $('stick').disabled = typedAnswer() === ''; });
$('match').addEventListener('submit', (event) => {
  event.preventDefault();
  if (match) stick();
});

$('result').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id === 'go-home') goHome();
  if (button.id === 'again') { // the same game with a new paper
    choose('against', 'solo');
    $('code').value = newCode();
    updateSetup();
    startMatch();
  }
  if (button.id === 'challenge') {
    $('share').hidden = false;
    try { $('name').value = localStorage.getItem(NAME) || ''; } catch { /* no saved name */ }
    $('name').focus();
  }
});
$('result').addEventListener('submit', (event) => {
  event.preventDefault();
  copyLink();
});

// ==================== Opening the page ====================

// A friend's link has their match after the #, so set up the race straight away.
function openLink() {
  if (location.hash.length < 2 || match) return;
  $('ghost-link').value = location.hash;
  choose('against', 'friend');
  updateSetup();
  showScreen('home');
}

$('code').value = newCode();
updateSetup();
openLink();
window.addEventListener('hashchange', openLink);
