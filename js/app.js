// app.js
// Runs the three screens: home, match and result.

const $ = (id) => document.getElementById(id);
const STORE = 'skip-or-stick-matches';

let match = null; // the match being played, or null

// ==================== Small helpers ====================

// 65.2 seconds becomes "1:05".
function clockText(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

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
  };

  $('match-name').textContent = `${mode === 'race' ? 'Knowledge race' : 'Exam technique'} · ${code}`;
  $('strip').hidden = mode === 'race';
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
  if (typed === '') {
    return warn(isRace() ? 'Answer first, or press Pass.' : 'Answer first, or skip it for now.');
  }

  saveAnswer();
  if (isRace()) return nextInRace();

  const answers = finalAnswers(match.recording);
  const next = questionOf(match.openId).parts.find((p) => !isAnswered(p, answers));
  openPart(next ? next.id : null);
}

// "Skip": leave this question. Anything typed is still saved, except in a
// race, where passing means you gave no answer.
function skip() {
  if (isRace()) return nextInRace();
  saveAnswer();
  openPart(null);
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

// Has this part got an answer the marker can read? Something like "3√2" gets
// no tick, so the player can see it still needs fixing.
function isAnswered(part, answers) {
  const typed = answers[part.id] || '';
  return typed !== '' && (part.answer.type === 'choice' || readNumber(typed) !== null);
}

// ==================== Drawing the match ====================

function drawPage() {
  if (!isRace()) drawStrip();
  $('page').innerHTML = match.openId === null ? listHtml() : questionHtml();
  // Put the cursor in the box, except on phones, where the keyboard would
  // pop up and cover the question.
  if ($('box') && matchMedia('(pointer: fine)').matches) $('box').focus();
}

// The row of nine question buttons.
function drawStrip() {
  const answers = finalAnswers(match.recording);
  $('strip').innerHTML = match.paper.questions.map((q) => {
    const done = q.parts.filter((part) => isAnswered(part, answers)).length;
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
    const done = q.parts.filter((part) => isAnswered(part, answers)).length;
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

  const tabs = question.parts.length === 1 ? '' : `<div class="parts">${question.parts.map((p) => `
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
          <button type="submit">${isRace() ? 'Submit answer' : 'Stick: save answer'}</button>
          <button type="button" id="skip" class="plain">${isRace() ? 'Pass' : 'Skip for now'}</button>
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

// The first press asks and the second press hands in.
function handIn() {
  if ($('hand-in').classList.contains('sure')) return finishMatch();
  $('hand-in').classList.add('sure');
  $('hand-in').textContent = 'Sure? Hand in';
}

function resetHandIn() {
  $('hand-in').classList.remove('sure');
  $('hand-in').textContent = 'Hand in early';
}

// Stop the clock, save, mark and show the result. Whatever is typed when the
// time runs out still counts.
function finishMatch(keepTyped = true) {
  clearInterval(match.ticker);
  if (keepTyped) saveAnswer();
  endRecording(match.recording, now());
  storeRecording(match.recording);
  $('result').innerHTML = resultHtml(match.paper, match.recording);
  match = null;
  showScreen('result');
  $('result').querySelector('h1').focus();
}

// Keep recordings in this browser only. Private windows may refuse to save,
// and the game should still work if they do.
function storeRecording(recording) {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) || '[]');
    all.push({ ...recording, date: new Date().toISOString() });
    localStorage.setItem(STORE, JSON.stringify(all));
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
  const blankMarks = result.outOf - paper.questions.flatMap((q) => q.parts)
    .filter((part) => byId[part.id].answered).reduce((sum, part) => sum + part.marks, 0);

  const ended = recording.endedAt >= recording.limit ? 'Time’s up' : `Handed in after ${clockText(recording.endedAt)}`;
  const facts = race
    ? [[result.wrong, 'wrong'], [shown.length - result.correct - result.wrong, 'not answered'], [clockText(wasted), 'spent on questions that scored nothing']]
    : [[clockText(wasted), 'spent on questions that scored nothing'], [clockText(result.choosing), 'spent choosing'], [blankMarks, 'marks left blank']];

  const questions = paper.questions.filter((q) => q.parts.some((part) => shown.includes(byId[part.id])));

  return `
    <header class="score">
      <p>${ended} · ${race ? 'Knowledge race' : 'Exam technique'} · ${recording.code}</p>
      <h1 tabindex="-1">${race ? `${result.correct} <span>correct</span>` : `${result.total} <span>out of ${result.outOf} marks</span>`}</h1>
      <dl>${facts.map(([number, label]) => `<div><dt>${label}</dt><dd>${number}</dd></div>`).join('')}</dl>
      <div class="actions">
        <button type="button" data-again="${paper.mode}">Play a new paper</button>
        <button type="button" id="go-home" class="plain">Home</button>
      </div>
    </header>
    <section class="marked">
      <h2>Your marked paper</h2>
      ${questions.map((q) => markedHtml(q, byId)).join('')}
    </section>`;
}

// One question on the marked paper, with a mark scheme for each part.
function markedHtml(question, byId) {
  const parts = question.parts.map((part) => {
    const mine = byId[part.id];
    let answer = 'left blank';
    if (mine.answered) {
      answer = part.answer.type === 'choice' ? part.answer.options[mine.typed] : escapeText(mine.typed);
    }
    return `<div class="part">
      <p>${part.letter ? `<b>(${part.letter})</b> ` : ''}${part.text}</p>
      <p class="pen ${mine.right ? 'right' : ''}">${mine.right ? '✓' : mine.answered ? '✗' : '–'} ${mine.earned}/${part.marks}</p>
      <p class="answers">You: <b>${answer}</b>${mine.right ? '' : ` &nbsp; Answer: <b>${part.answer.show}</b>`} &nbsp; Time: <b>${clockText(mine.seconds)}</b></p>
      <details><summary>Mark scheme</summary>
        <ol>${part.scheme.map(([mark, line]) => `<li><b>${mark}</b><span>${line}</span></li>`).join('')}</ol>
      </details>
    </div>`;
  }).join('');
  return `<article class="question"><h3 aria-label="Question ${question.number}">${question.number}</h3>
    <div>${question.stem ? `<p>${question.stem}</p>` : ''}${parts}</div></article>`;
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
    openPart((parts.find((part) => !isAnswered(part, answers)) || parts[0]).id);
  }
});

$('match').addEventListener('submit', (event) => {
  event.preventDefault(); // stop the browser reloading the page
  if (match) stick();
});

$('result').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  dealCode();
  if (button.dataset.again) startMatch(button.dataset.again);
  if (button.id === 'go-home') {
    showScreen('home');
    $('home').querySelector('h1').focus();
  }
});

dealCode();
