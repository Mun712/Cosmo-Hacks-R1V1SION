// topics.js
// My weak topics: which areas to revise next. The figures come from the matches
// saved online by progress.js.

const ENOUGH = 3; // fewer questions than this is too few to judge a topic

// How many questions the player has met in one topic.
const timesMet = (row) => row.right_in_match + row.wrong_in_match + row.skipped;

// What to revise next. rows come from the database with the weakest topic first.
function topicsSummary(rows) {
  if (rows.length === 0) {
    return { title: 'No topics yet', text: 'Finish a match and the topics you met will show up here.' };
  }
  const weakest = rows.find((row) => timesMet(row) >= ENOUGH);
  if (!weakest) {
    return { title: 'Keep playing', text: `A topic needs ${ENOUGH} questions before it can be judged fairly.` };
  }
  if (weakest.percent_known >= 100) {
    return { title: 'Nothing weak yet', text: 'You’ve known every question in the topics you’ve met often enough to judge.' };
  }
  return { title: weakest.topic, text: `Revise this next. You knew ${weakest.knew_it} of the ${timesMet(weakest)} questions you met.` };
}

function topicsHtml(rows) {
  const { title, text } = topicsSummary(rows);
  const list = rows.map((row) => {
    const met = timesMet(row);
    const percent = Math.round(Number(row.percent_known) || 0);
    return `<li class="${met < ENOUGH ? 'few' : ''}">
      <span>${escapeText(row.topic)}<em>Knew ${Number(row.knew_it)} of ${met}${met < ENOUGH ? ', too few to judge' : ''}</em></span>
      <span class="worth">${percent}%</span>
      <span class="meter" aria-hidden="true"><i style="width:${percent}%"></i></span></li>`;
  }).join('');

  return `<button type="button" id="leave-topics" class="link">‹ Home</button>
    <header class="result-head"><h1 tabindex="-1">${escapeText(title)}</h1><p class="intro">${escapeText(text)}</p></header>
    ${rows.length === 0 ? '' : `<ol class="marked topics">${list}</ol>
    <p class="note">You knew a question if you got it right in the match or in overtime.</p>`}`;
}
