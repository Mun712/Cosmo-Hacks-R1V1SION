// study.js
// Study mode: does your choice gap get smaller as you play more? It only uses
// exam technique matches, because a knowledge race has no choices to judge.

const COMPARE = 3; // compare the first 3 full matches with the latest 3
const COLUMNS_SHOWN = 20;

// The numbers for one match. These are saved with the match when it ends, so
// they stay true even if the question bank changes later.
function summarise(paper, recording) {
  const result = markMatch(paper, recording);
  const choices = judgeChoices(paper, recording);
  const answered = result.parts.filter((part) => part.answered).length;
  const usedAllTime = recording.endedAt >= recording.limit || answered === result.parts.length;
  return {
    score: result.total,
    best: choices.route.marks,
    gap: choices.gap,
    used: Math.round(recording.endedAt),
    choosing: Math.round(result.choosing),
    wasted: Math.round(result.parts.filter((part) => part.earned === 0).reduce((sum, part) => sum + part.seconds, 0)),
    answered,
    right: result.correct,
    unfinished: choices.unfinished,
    // Stopping early or missing overtime makes the choice gap unfair, so only
    // full matches count towards the comparison.
    full: usedAllTime && choices.unfinished === 0,
  };
}

// Turn the saved matches into rows, oldest first. Anything unreadable is left out.
function studyRows(matches) {
  const rows = [];
  for (const saved of matches) {
    if (!saved || saved.mode !== 'technique') continue;
    const recording = saved.summary ? saved : readSaved(saved);
    if (recording === null) continue;
    const summary = saved.summary || summarise(paperFor(recording), recording);
    rows.push({ ...summary, date: saved.date, code: saved.code, variant: saved.variant || 0, bank: saved.bank || 1, against: saved.against || '' });
  }
  rows.sort((a, b) => new Date(a.date) - new Date(b.date));

  // Whole days since the first match, so the real dates never leave the browser.
  const first = rows.length ? new Date(rows[0].date) : 0;
  return rows.map((row, i) => ({ ...row, match: i + 1, day: Math.floor((new Date(row.date) - first) / 86400000) || 0 }));
}

// A saved match that was never finished has no end time, so it cannot be read.
function readSaved(saved) {
  try {
    return checkRecording(saved);
  } catch {
    return null;
  }
}

const average = (rows) => rows.reduce((sum, row) => sum + row.gap, 0) / rows.length;

// What the matches show so far. It only compares once there is enough to go on.
function studySummary(rows) {
  const full = rows.filter((row) => row.full);
  const needed = COMPARE * 2 - full.length;
  if (full.length === 0) {
    return { title: 'No full matches yet', text: 'Play exam technique to the end, then finish overtime, to see your choice gap here.' };
  }
  if (needed > 0) {
    return {
      title: `${full.length} full match${full.length === 1 ? '' : 'es'}`,
      text: `Play ${needed} more to compare your first ${COMPARE} with your latest ${COMPARE}.`,
    };
  }
  const before = average(full.slice(0, COMPARE)).toFixed(1);
  const after = average(full.slice(-COMPARE)).toFixed(1);
  const change = Number(after) - Number(before);
  return {
    title: change === 0 ? `Steady at ${after}` : `${before} to ${after}`,
    text: `Your average choice gap ${change === 0 ? 'hasn’t changed' : change < 0 ? 'got smaller' : 'got bigger'}, from your first ${COMPARE} full matches to your latest ${COMPARE}.`,
  };
}

// The export: one line for each match. player is a random ID. There are no
// names, dates or answers.
function studyCsv(rows, player) {
  const columns = {
    player: () => player,
    match: (row) => row.match,
    day: (row) => row.day,
    opponent: (row) => row.against,
    paper: (row) => row.code,
    variant: (row) => row.variant,
    question_bank: (row) => row.bank,
    full_match: (row) => (row.full ? 1 : 0),
    score: (row) => row.score,
    best_route: (row) => row.best,
    choice_gap: (row) => row.gap,
    seconds_used: (row) => row.used,
    seconds_choosing: (row) => row.choosing,
    seconds_earning_nothing: (row) => row.wasted,
    parts_answered: (row) => row.answered,
    parts_right: (row) => row.right,
    parts_unfinished: (row) => row.unfinished,
  };
  const lines = rows.map((row) => Object.values(columns).map((read) => read(row)).join(','));
  return [Object.keys(columns).join(','), ...lines].join('\n') + '\n';
}

// ==================== The page ====================

function studyHtml(rows, player) {
  const { title, text } = studySummary(rows);
  const head = `<button type="button" id="leave-study" class="link">‹ Home</button>
    <header class="result-head"><h1 tabindex="-1">${title}</h1><p class="intro">${text}</p></header>`;
  if (rows.length === 0) return head;

  // One column for each match. Its height is the best route: the solid part is
  // what you scored and the striped part is the choice gap.
  const percent = (marks) => `${(marks / 24) * 80}%`; // the labels need the other 20%
  const columns = rows.slice(-COLUMNS_SHOWN).map((row) => `
    <div class="column ${row.full ? '' : 'partial'}">
      <b>${row.gap}</b>
      <i class="wasted" style="height:${percent(row.gap)}"></i>
      <i class="scored" style="height:${percent(row.score)}"></i>
      <span>${row.match}</span>
    </div>`).join('');
  const partial = rows.some((row) => !row.full);

  const list = [...rows].reverse().map((row) => `<li>
      <b>${row.match}</b><span>Scored ${row.score}, best route ${row.best}${row.full ? '' : '<em>Not a full match</em>'}</span>
      <span class="worth">Gap ${row.gap}</span></li>`).join('');

  return `${head}
    <section class="replay" aria-label="Choice gap for each match">
      <div class="columns" aria-hidden="true">${columns}</div>
      <p class="legend"><i class="scored"></i>Your score</p>
      <p class="legend"><i class="wasted"></i>Choice gap: marks better choices would have added</p>
      ${partial ? '<p class="legend">Faded matches ended early or missed overtime, so they don’t count.</p>' : ''}
    </section>
    <div class="pair">
      <button type="button" id="delete-matches">Delete matches</button>
      <button type="button" id="export" class="main">Export CSV</button>
    </div>
    <p id="export-help" class="note" role="status">Anonymous. The file has a random player ID, ${player}, and no names, dates or answers.</p>
    <textarea id="csv" readonly aria-label="Your matches as CSV" hidden></textarea>
    <h2>Your matches</h2>
    <ol class="marked matches">${list}</ol>`;
}
