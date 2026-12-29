// app.js
// Runs the three screens: home, match and result.

const $ = (id) => document.getElementById(id);
const STORE = 'skip-or-stick-matches';

let match = null; // the match being played, or null

// ==================== Small helpers ====================

const marksText = (n) => `[${n} mark${n === 1 ? '' : 's'}]`;

// Typed text must never be treated as HTML.
function escapeText(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Show one screen, hide the others and start at the top.
function showScreen(name) {
  for (const id of ['home', 'match', 'result']) $(id).hidden = id !== name;
  window.scrollTo(0, 0);
}

const isRace = () => match.paper.mode === 'race';
const findPart = (id) => allParts(match.paper).find((part) => part.id === id);
const questionOf = (id) => match.paper.questions.find((q) => q.parts.some((part) => part.id === id));

// ==================== Starting and the clock ====================

function startMatch(mode) {
  const code = cleanCode($('code').value);
  if (code === null) {
    $('code-help').textContent = 'A code is 4 letters. It never uses I or O.';
    $('code-help').classList.add('warning');
    $('code').focus();
    return;
  }

  match = {
    paper: mode === 'race' ? makeRace(code) : makePaper(code),
    recording: newRecording(mode, code, MATCH_SECONDS),
    startedAt: Date.now(),
    openId: null,
    ticker: setInterval(tick, 200),
    warned: false,
    overtime: null, // filled in when overtime starts
  };
  match.recording.date = new Date().toISOString();

  $('match-name').textContent = `${mode === 'race' ? 'Knowledge race' : 'Exam technique'} · ${code}`;
  $('strip').hidden = mode === 'race';
  $('match').classList.remove('overtime');
  $('announce').textContent = '';
  resetHandIn();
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
  if (left <= 30 && !match.warned) {
    match.warned = true;
    $('announce').textContent = '30 seconds left';
  }
  if (left <= 0) finishMatch();
}

// ==================== Answering ====================

// What is in the answer box, or which option is circled.
function typedAnswer() {
  const circled = document.querySelector('#answer input[type=radio]:checked');
  if (circled) return circled.value;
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

// Open a part, or the list of questions if id is null.
function openPart(id) {
  match.openId = id;
  record(match.recording, now(), 'open', id);
  resetHandIn();
  drawPage();
}

// "Stick": save, then go to the next empty part of this question, or the list.
function stick() {
  const typed = typedAnswer();
  const part = findPart(match.openId);
  if (part.answer.type !== 'choice' && typed !== '' && readNumber(typed) === null) {
    return warn('Type one number, such as 3, −0.5 or 7/2.');
  }
  if (typed === '') return warn(`Answer first, or press “${skipLabel()}”.`);

  if (match.overtime) return finishOvertimePart(typed);
  saveAnswer();
  if (isRace()) return nextInRace();

  const answers = finalAnswers(match.recording);
  const next = questionOf(match.openId).parts.find((p) => !isAnswered(p, answers[p.id]));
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

function skipLabel() {
  if (match.overtime) return 'I can’t do this one';
  return isRace() ? 'Pass' : 'Skip for now';
}

function nextInRace() {
  const next = Number(match.openId) + 1;
  if (next > match.paper.questions.length) return finishMatch(false);
  openPart(String(next));
}

function warn(message) {
  $('hint').textContent = message;
  $('hint').classList.add('warning');
  if ($('box')) $('box').focus();
}

// ==================== Overtime ====================

// Explain overtime. The player can skip it, but then the best route is limited
// to the questions they finished in time.
function offerOvertime() {
  const left = unfinishedParts(match.paper, match.recording);
  match.overtime = { queue: left.map((part) => part.id), place: 0, startedAt: 0, before: 0 };
  match.openId = null;
  $('strip').hidden = true;
  $('match').classList.remove('last-30');
  $('match').classList.add('overtime');
  $('match-name').textContent = `Overtime · ${match.paper.code}`;
  $('clock').textContent = '0:00';
  $('hand-in').hidden = true;
  $('page').innerHTML = `
    <h2>${match.recording.endedAt < match.recording.limit ? 'Handed in' : 'Time’s up'}</h2>
    <p class="lead">Your answers are locked in. You have ${left.length} unfinished part${left.length === 1 ? '' : 's'}.</p>
    <p class="lead">In overtime you finish them with a stopwatch running. These marks don’t count. They show how long each one really takes you, which is how your best route is worked out.</p>
    <div class="actions">
      <button type="button" id="start-overtime">Start overtime</button>
      <button type="button" id="skip-overtime" class="plain">Go to my result</button>
    </div>`;
  window.scrollTo(0, 0);
}

function startOvertime() {
  $('hand-in').hidden = false;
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
  $('match-name').textContent = `Overtime ${place + 1} of ${queue.length} · your time on this one`;
  resetHandIn();
  drawPage();
  tick();
  window.scrollTo(0, 0);
}

function finishOvertimePart(value) {
  recordOvertime(match.recording, match.openId, overtimeSeconds(), value);
  match.overtime.place += 1;
  if (match.overtime.place < match.overtime.queue.length) openOvertimePart();
  else showResult();
}

// ==================== Drawing the match ====================

function drawPage() {
  if (!isRace() && !match.overtime) drawStrip();
  $('page').innerHTML = match.openId === null ? listHtml() : questionHtml();
  // Put the cursor in the box, except on phones, where the keyboard would
  // pop up and cover the question.
  if ($('box') && matchMedia('(pointer: fine)').matches) $('box').focus();
}

// The row of nine question buttons.
function drawStrip() {
  const answers = finalAnswers(match.recording);
  $('strip').innerHTML = match.paper.questions.map((q) => {
    const done = q.parts.filter((part) => isAnswered(part, answers[part.id])).length;
    const open = q.parts.some((part) => part.id === match.openId);
    const state = done === 0 ? '' : done === q.parts.length ? '✓' : `${done}/${q.parts.length}`;
    return `<button type="button" data-question="${q.number}" class="${open ? 'open' : ''} ${done === q.parts.length ? 'done' : ''}"
      ${open ? 'aria-current="true"' : ''} aria-label="Question ${q.number}, ${q.marks} marks, ${done} of ${q.parts.length} answered">
      <b>${q.number}</b><span>${q.marks}m</span><em>${state}</em></button>`;
  }).join('');
}

// The list of topics and marks, shown when no question is open.
function listHtml() {
  const answers = finalAnswers(match.recording);
  const rows = match.paper.questions.map((q) => {
    const done = q.parts.filter((part) => isAnswered(part, answers[part.id])).length;
    const state = done === 0 ? '' : done === q.parts.length ? 'Answered' : `${done} of ${q.parts.length} parts answered`;
    return `<li><button type="button" data-question="${q.number}">
      <b>${q.number}</b><span>${q.topic}</span><em>${state}</em><strong>${marksText(q.marks)}</strong></button></li>`;
  }).join('');
  return `<h2>Which question next?</h2><ol class="list">${rows}</ol>`;
}

// One question, with the open part and its answer box.
function questionHtml() {
  const question = questionOf(match.openId);
  const part = findPart(match.openId);
  const saved = finalAnswers(match.recording)[part.id] || '';

  const tabs = question.parts.length === 1 || match.overtime ? '' : `<div class="parts">${question.parts.map((p) => `
    <button type="button" data-part="${p.id}" ${p === part ? 'aria-current="true"' : ''}>(${p.letter}) ${marksText(p.marks)}</button>`).join('')}</div>`;

  return `<article class="question">
    <h2 aria-label="Question ${question.number}">${question.number}</h2>
    <div>
      ${question.stem ? `<p>${question.stem}</p>${tabs}` : ''}
      <p>${part.letter ? `<b>(${part.letter})</b> ` : ''}${part.text}</p>
      <p class="marks">${marksText(part.marks)}</p>
      <form id="answer">
        ${part.answer.type === 'choice' ? choiceHtml(part, saved) : boxHtml(part, saved)}
        <div class="actions">
          <button type="submit">${match.overtime ? 'Save answer' : isRace() ? 'Submit answer' : 'Stick: save answer'}</button>
          <button type="button" id="skip" class="plain">${skipLabel()}</button>
        </div>
      </form>
    </div>
  </article>`;
}

function choiceHtml(part, saved) {
  const options = part.answer.options.map((option, i) => `
    <label><input type="radio" name="option" value="${i}" ${saved === String(i) ? 'checked' : ''}><span>${option}</span></label>`).join('');
  return `<fieldset><legend id="hint" role="status">Circle your answer.</legend><div class="options">${options}</div></fieldset>`;
}

function boxHtml(part, saved) {
  const hint = part.answer.type === '3sf'
    ? 'Give 3 significant figures.'
    : 'Exact answer: a whole number, decimal or fraction such as 7/2.';
  // Number keypads on phones often have no minus or slash, so add our own.
  return `<label for="box">Answer</label>
    <div class="box-row">
      <input id="box" inputmode="decimal" autocomplete="off" value="${escapeText(saved)}" aria-describedby="hint">
      <button type="button" class="key" data-key="−" aria-label="Minus">−</button>
      <button type="button" class="key" data-key="/" aria-label="Fraction line">/</button>
    </div>
    <p id="hint" role="status">${hint}</p>`;
}

// ==================== Finishing ====================

// The first press asks and the second press hands in, or stops overtime.
function handIn() {
  if ($('hand-in').classList.contains('sure')) return match.overtime ? showResult() : finishMatch();
  $('hand-in').classList.add('sure');
  $('hand-in').textContent = match.overtime ? 'Sure? Stop' : 'Sure? Hand in';
}

function resetHandIn() {
  $('hand-in').classList.remove('sure');
  $('hand-in').textContent = match.overtime ? 'Stop overtime' : 'Hand in early';
}

// Stop the clock and save. Whatever is typed when the time runs out still
// counts. Nothing is marked on screen yet, because overtime comes first.
function finishMatch(keepTyped = true) {
  clearInterval(match.ticker);
  if (keepTyped) saveAnswer();
  endRecording(match.recording, now());
  storeRecording(match.recording);
  if (!isRace() && unfinishedParts(match.paper, match.recording).length > 0) offerOvertime();
  else showResult();
}

// Mark the match and start the replay.
function showResult() {
  const { paper, recording } = match;
  clearInterval(match.ticker);
  storeRecording(recording); // again, now that it includes overtime
  match = null;
  $('hand-in').hidden = false;
  $('result').innerHTML = resultHtml(paper, recording);
  showScreen('result');
  $('result').querySelector('h1').focus();
  startReplay($('result'), paper, recording);
}

// Keep recordings in this browser only. Private windows may refuse to save,
// and the game should still work if they do.
function storeRecording(recording) {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) || '[]');
    const others = all.filter((old) => old.date !== recording.date);
    localStorage.setItem(STORE, JSON.stringify([...others, recording]));
  } catch (error) {
    console.warn('This match could not be saved.', error);
  }
}

// ==================== The result ====================

function resultHtml(paper, recording) {
  const result = markMatch(paper, recording);
  const race = paper.mode === 'race';
  const byId = Object.fromEntries(result.parts.map((part) => [part.id, part]));
  const shown = result.parts.filter((part) => !race || part.opened);
  const wasted = shown.filter((part) => part.earned === 0).reduce((sum, part) => sum + part.seconds, 0);
  const choices = race ? null : judgeChoices(paper, recording);

  const score = race ? result.correct : result.total;
  const unit = race ? 'correct' : `out of ${result.outOf} marks`;
  const ended = recording.endedAt >= recording.limit ? 'Time’s up' : `Handed in after ${clockText(recording.endedAt)}`;
  const facts = race
    ? [[result.wrong, 'wrong'], [shown.length - result.correct - result.wrong, 'not answered'], [clockText(wasted), 'spent on questions that scored nothing']]
    : [[choices.route.marks, 'best route'], [choices.gap, 'choice gap'], [clockText(wasted), 'spent on questions that scored nothing'], [clockText(result.choosing), 'spent choosing']];

  const questions = paper.questions.filter((q) => q.parts.some((part) => shown.includes(byId[part.id])));

  // Everything with the class "reveal" stays hidden until the replay ends.
  return `
    <header class="score">
      <p>${ended} · ${race ? 'Knowledge race' : 'Exam technique'} · ${recording.code}</p>
      <h1 tabindex="-1" aria-label="${score} ${unit}"><b data-score>0</b><span>${unit}</span></h1>
      ${replayHtml(paper, recording)}
      <div class="reveal">
        ${race ? '' : routeHtml(paper, recording, choices)}
        <dl>${facts.map(([number, label]) => `<div><dt>${label}</dt><dd>${number}</dd></div>`).join('')}</dl>
      </div>
      <div class="actions">
        <button type="button" data-again="${paper.mode}">Play a new paper</button>
        <button type="button" id="go-home" class="plain">Home</button>
      </div>
    </header>
    <section class="marked reveal">
      <h2>Your marked paper</h2>
      ${questions.map((q) => markedHtml(q, byId, recording)).join('')}
    </section>`;
}

// The best route lane and the sentence that sums up the match.
function routeHtml(paper, recording, choices) {
  const { route, unfinished } = choices;
  const note = unfinished === 0 ? '' : `<p>${unfinished} part${unfinished === 1 ? ' was' : 's were'} never finished, so your real best route could be higher.</p>`;
  return `<div class="best">
    <h2>Your best route: ${route.marks} marks in ${clockText(route.seconds)}</h2>
    ${laneHtml(routeBlocks(paper, choices), recording.limit)}
    <p class="verdict">${verdict(paper, choices)}</p>
    ${note}
  </div>`;
}

// One question on the marked paper, with a mark scheme for each part.
function markedHtml(question, byId, recording) {
  const parts = question.parts.map((part) => {
    const mine = byId[part.id];
    let answer = 'left blank';
    if (mine.answered) {
      answer = part.answer.type === 'choice' ? part.answer.options[mine.typed] : escapeText(mine.typed);
    }
    return `<div class="part">
      <p>${part.letter ? `<b>(${part.letter})</b> ` : ''}${part.text}</p>
      <p class="pen ${mine.right ? 'right' : ''}">${mine.right ? '✓' : mine.answered ? '✗' : '–'} ${mine.earned}/${part.marks}</p>
      <p class="answers">You: <b>${answer}</b>${mine.right ? '' : ` &nbsp; Answer: <b>${part.answer.show}</b>`} &nbsp; Time: <b>${clockText(mine.seconds)}</b>${overtimeText(part, recording.overtime[part.id])}</p>
      <details><summary>Mark scheme</summary>
        <ol>${part.scheme.map(([mark, line]) => `<li><b>${mark}</b><span>${line}</span></li>`).join('')}</ol>
      </details>
    </div>`;
  }).join('');
  return `<article class="question"><h3 aria-label="Question ${question.number}">${question.number}</h3>
    <div>${question.stem ? `<p>${question.stem}</p>` : ''}${parts}</div></article>`;
}

// What happened to this part in overtime, if anything.
function overtimeText(part, extra) {
  if (!extra) return '';
  const outcome = extra.value === '' ? 'not done' : isRight(part.answer, extra.value) ? '✓ right' : '✗ wrong';
  return ` &nbsp; Overtime: <b>${outcome} after ${clockText(extra.seconds)} more</b>`;
}

// ==================== Buttons ====================

function dealCode() {
  $('code').value = newCode();
  $('code-help').textContent = 'Same code, same paper. Share it to sit the same questions as a friend.';
  $('code-help').classList.remove('warning');
}

$('home').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.id === 'new-code') dealCode();
  if (button.dataset.start) startMatch(button.dataset.start);
});

$('match').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || !match) return;

  if (button.id === 'hand-in') handIn();
  if (button.id === 'skip') skip();
  if (button.id === 'start-overtime') startOvertime();
  if (button.id === 'skip-overtime') showResult();

  if (button.dataset.key) { // our own − and / keys
    const box = $('box');
    box.setRangeText(button.dataset.key, box.selectionStart, box.selectionEnd, 'end');
    box.focus();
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

$('match').addEventListener('submit', (event) => {
  event.preventDefault(); // stop the browser reloading the page
  if (match) stick();
});

$('result').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.again) {
    dealCode();
    startMatch(button.dataset.again);
  }
  if (button.id === 'go-home') {
    dealCode();
    showScreen('home');
    $('home').querySelector('h1').focus();
  }
});

dealCode();
