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
function laneHtml(blocks, limit, extra = '') {
  const percent = (seconds) => `${(seconds / limit) * 100}%`;
  return `<div class="lane ${extra}">${blocks.map((block) => {
    const shade = (parseInt(block.part, 10) - 1) % 9 + 1;
    const gain = block.gain === 0 ? '' : block.gain > 0 ? `+${block.gain}` : `−${-block.gain}`;
    const outcome = block.earned ? '' : ', earned nothing';
    return `<div class="block q${shade} ${block.earned ? '' : 'wasted'}" style="left:${percent(block.from)};width:${percent(block.to - block.from)}"
      title="Question ${block.part}: ${clockText(block.to - block.from)}${outcome}"><b>${block.part}</b><span>${gain}</span></div>`;
  }).join('')}<div class="cover"></div></div>`;
}

// The replay: one lane for each player, sharing one playhead and one clock.
// players is a list of { name, paper, recording, choices }. The first is you.
function replayHtml(players) {
  const { limit } = players[0].recording;
  const lanes = players.map(({ name, paper, recording, choices }) => `
    <div class="player">
      <p class="lane-head"><span>${escapeText(name)}</span><b data-score>0</b></p>
      ${laneHtml(matchBlocks(paper, recording), limit)}
      ${choices && choices.route.marks > 0 ? `<div class="reveal">
        <p class="lane-head small"><span>Best route${choices.unfinished > 0 ? ' so far' : ''}</span><b>${choices.route.marks}</b></p>
        ${laneHtml(routeBlocks(paper, choices), limit, 'thin')}</div>` : ''}
    </div>`).join('');

  return `<section class="replay" aria-label="Replay">
    ${lanes}
    <div class="controls">
      <button type="button" id="play" aria-label="Pause"></button>
      <input type="range" id="scrub" min="0" max="${limit}" step="any" value="0" aria-label="Replay time">
      <span id="replay-time">0:00</span>
      <button type="button" id="to-end" class="link">Skip</button>
    </div>
    <p class="legend"><i class="wasted"></i>Striped time earned no marks</p>
  </section>`;
}

// Make the replay move. screen is the result page. When the replay first
// reaches the end, the page gets the class "done", which shows everything else.
function startReplay(screen, players) {
  const find = (selector) => screen.querySelector(selector);
  const replay = find('.replay');
  const { limit } = players[0].recording;
  const end = Math.max(...players.map((player) => player.recording.endedAt));
  const changes = players.map((player) => scoreOverTime(player.paper, player.recording));
  const scores = replay.querySelectorAll('[data-score]');
  let time = 0;
  let playing = false;
  let lastFrame = 0;

  // Draw one moment of the match.
  function show(t) {
    time = Math.min(t, end);
    const across = `${(time / limit) * 100}%`;
    // Each lane has a cover over everything that has not happened yet. Its left
    // edge is drawn as a white line, which is the playhead.
    replay.querySelectorAll('.lane:not(.thin) .cover').forEach((cover) => { cover.style.left = across; });
    scores.forEach((score, i) => { score.textContent = scoreAt(changes[i], time); });
    find('#replay-time').textContent = clockText(time);
    find('#scrub').value = time;
    find('#scrub').setAttribute('aria-valuetext', clockText(time));
    if (time >= end) {
      setPlaying(false);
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

  function setPlaying(on) {
    playing = on;
    find('#play').classList.toggle('playing', on);
    find('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function play() {
    if (time >= end) time = 0;
    setPlaying(true);
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  find('#play').addEventListener('click', () => (playing ? setPlaying(false) : play()));
  find('#to-end').addEventListener('click', () => show(end));
  find('#scrub').addEventListener('input', (event) => {
    setPlaying(false);
    show(Number(event.target.value));
  });

  screen.classList.remove('done');
  show(0);
  // Some people turn off animation in their settings, so start at the end.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) show(end);
  else if (time < end) play();
}
