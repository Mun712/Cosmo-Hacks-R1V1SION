// replay.js
// Draws a match as a timeline and plays it back while the score ticks up.

const REPLAY_SPEED = 25; // 25 times faster, so 5 minutes plays in 12 seconds

// Turn a recording into blocks. Each stay on a question is one block:
//   earned  did this part score marks in the end?
//   gain    how much the score changed during this block
function matchBlocks(paper, recording) {
  const right = markMatch(paper, recording).parts.filter((part) => part.right).map((part) => part.id);
  const blocks = visits(recording)
    .filter((visit) => visit.part !== null && visit.to - visit.from > 0.05)
    .map((visit) => ({ ...visit, earned: right.includes(visit.part), gain: 0 }));

  let before = 0;
  for (const change of scoreOverTime(paper, recording)) {
    const block = blocks.find((b) => b.part === change.part && change.t >= b.from && change.t <= b.to);
    if (block) block.gain += change.score - before;
    before = change.score;
  }
  return blocks;
}

// The best route as blocks, one after another from the start.
function routeBlocks(paper, choices) {
  let from = 0;
  return allParts(paper).filter((part) => choices.route.ids.includes(part.id)).map((part) => {
    const { seconds } = choices.items.find((item) => item.id === part.id);
    const block = { part: part.id, from, to: from + seconds, earned: true, gain: part.marks };
    from += seconds;
    return block;
  });
}

// The score at one moment of the match.
function scoreAt(changes, t) {
  const past = changes.filter((change) => change.t <= t);
  return past.length ? past[past.length - 1].score : 0;
}

// A lane is 100% wide for the whole time limit. The shade depends on the
// question number, and stripes mean the time earned nothing.
function laneHtml(blocks, limit) {
  const percent = (seconds) => `${(seconds / limit) * 100}%`;
  return `<div class="lane">${blocks.map((block) => {
    const shade = (parseInt(block.part, 10) - 1) % 9 + 1;
    const gain = block.gain === 0 ? '' : block.gain > 0 ? `+${block.gain}` : `−${-block.gain}`;
    const outcome = block.earned ? '' : ', earned nothing';
    return `<div class="block q${shade} ${block.earned ? '' : 'wasted'}" style="left:${percent(block.from)};width:${percent(block.to - block.from)}"
      title="Question ${block.part}: ${clockText(block.to - block.from)}${outcome}"><b>${block.part}</b><span>${gain}</span></div>`;
  }).join('')}<div class="cover"></div><div class="playhead"></div></div>`;
}

function replayHtml(paper, recording) {
  const minutes = [0, 1, 2, 3, 4, 5].map((m) => `<span style="left:${(m * 60 / recording.limit) * 100}%">${m}:00</span>`).join('');
  return `<div class="replay">
    <h2>What you did</h2>
    ${laneHtml(matchBlocks(paper, recording), recording.limit)}
    <div class="axis" aria-hidden="true">${minutes}</div>
    <p class="caption"></p>
    <div class="controls">
      <button type="button" id="play">Pause</button>
      <input type="range" id="scrub" min="0" max="${recording.endedAt}" step="any" value="0" aria-label="Replay time">
      <button type="button" id="to-end" class="plain">Skip to end</button>
    </div>
    <p class="legend"><i class="wasted"></i> Striped blocks earned no marks.${paper.mode === 'race' ? '' : ' Dark gaps are time spent choosing.'}</p>
  </div>`;
}

// Make the replay move. screen is the result page. When the replay first
// reaches the end, the page gets the class "done", which shows everything else.
function startReplay(screen, paper, recording) {
  const changes = scoreOverTime(paper, recording);
  const stays = visits(recording);
  const end = recording.endedAt;
  const find = (selector) => screen.querySelector(selector);
  const replay = find('.replay');
  let time = 0;
  let playing = false;
  let lastFrame = 0;

  // Draw one moment of the match.
  function show(t) {
    time = Math.min(t, end);
    // The cover hides everything the playhead has not reached yet.
    find('.replay .playhead').style.left = `${(time / recording.limit) * 100}%`;
    find('.replay .cover').style.left = `${(time / recording.limit) * 100}%`;
    find('[data-score]').textContent = scoreAt(changes, time);
    find('#scrub').value = time;

    const stay = stays.findLast((visit) => visit.from <= time);
    const doing = stay.part === null ? 'choosing a question' : `on question ${stay.part}`;
    find('.caption').textContent = time >= end ? `${clockText(end)} · finished` : `${clockText(time)} · ${doing}`;
    find('#scrub').setAttribute('aria-valuetext', find('.caption').textContent);
    if (time >= end) {
      pause();
      screen.classList.add('done');
    }
  }

  // The browser calls this before each new frame, about 60 times a second.
  function frame(stamp) {
    if (!playing || !replay.isConnected) return; // paused, or a new result took over
    show(time + ((stamp - lastFrame) / 1000) * REPLAY_SPEED);
    lastFrame = stamp;
    if (playing) requestAnimationFrame(frame);
  }

  function play() {
    if (time >= end) time = 0;
    playing = true;
    lastFrame = performance.now();
    find('#play').textContent = 'Pause';
    requestAnimationFrame(frame);
  }

  function pause() {
    playing = false;
    find('#play').textContent = time >= end ? 'Play again' : 'Play';
  }

  find('#play').addEventListener('click', () => (playing ? pause() : play()));
  find('#to-end').addEventListener('click', () => show(end));
  find('#scrub').addEventListener('input', (event) => {
    pause();
    show(Number(event.target.value));
    pause(); // sets the button text for the new time
  });

  screen.classList.remove('done');
  show(0);
  // Some people turn off animation in their settings, so start at the end.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) show(end);
  else if (time < end) play();
}
