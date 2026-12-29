// progress.js
// Saves finished matches to Supabase, so weak topics build up over time.
//
// Players never sign up. The first save makes an anonymous account, and its key
// stays in this browser. A player who clears the browser or changes device starts
// again. The database only lets each player see their own matches.
//
// Load it after settings.js and marking.js. It uses SUPABASE_URL and SUPABASE_KEY.

const SESSION = 'skip-or-stick-session';
const UNSENT = 'skip-or-stick-unsent';

// ==================== Talking to Supabase ====================

function keep(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* private windows may refuse, and the game should still work */ }
}

function kept(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

async function callSupabase(method, path, body, token) {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const reply = await fetch(SUPABASE_URL + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await reply.text();
  if (!reply.ok) throw Object.assign(new Error(`Supabase said ${reply.status}: ${text}`), { status: reply.status });
  return text === '' ? null : JSON.parse(text);
}

// The player's access token. It lasts about an hour, so refresh it when needed.
let signingIn = null; // shared, so two calls at once cannot make two accounts
function accessToken() {
  signingIn = signingIn || findToken().finally(() => { signingIn = null; });
  return signingIn;
}

async function findToken() {
  const old = kept(SESSION);
  if (old && old.expires_at * 1000 > Date.now() + 60000) return old.access_token;
  const session = old
    ? await callSupabase('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: old.refresh_token })
    : await callSupabase('POST', '/auth/v1/signup', { data: {} });
  const { access_token, refresh_token, expires_at } = session;
  keep(SESSION, { access_token, refresh_token, expires_at });
  return access_token;
}

// ==================== Saving a match ====================

// Turn a finished match into what the database expects.
//   against  'solo', 'ghost' or 'live'
//   rival    the opponent's markMatch result, or null
//   outcome  'win', 'loss', 'draw', 'solo' or 'unfinished'
function matchToSave(paper, recording, against, rival, outcome) {
  const result = markMatch(paper, recording);
  const score = (marked) => (paper.mode === 'race' ? marked.correct : marked.total);
  const answers = result.parts.filter((mine) => mine.opened).map((mine) => {
    const question = paper.questions.find((q) => q.parts.some((part) => part.id === mine.id));
    const part = question.parts.find((p) => p.id === mine.id);
    const extra = recording.overtime[mine.id];
    return {
      part_id: mine.id,
      template_id: question.templateId,
      topic: question.group, // a broad area, because single topics come up too rarely
      result: mine.right ? 'right' : mine.answered ? 'wrong' : 'skipped',
      marks: mine.earned,
      max_marks: part.marks,
      seconds: mine.seconds,
      overtime_right: extra ? isRight(part.answer, extra.value) : null,
      overtime_seconds: extra ? extra.seconds : null,
    };
  });
  return {
    p_match: {
      match_id: crypto.randomUUID(),
      mode: paper.mode,
      opponent: against,
      paper_code: paper.code,
      paper_variant: paper.variant,
      score: score(result),
      opponent_score: rival ? score(rival) : null,
      outcome,
    },
    p_answers: answers,
  };
}

// Keep the match in this browser first, then send it. If the internet is down
// it stays in the queue and goes with the next one.
async function saveProgress(match) {
  keep(UNSENT, [...(kept(UNSENT) || []), match]);
  return sendUnsent();
}

async function sendUnsent() {
  let allSent = true;
  for (const match of kept(UNSENT) || []) {
    try {
      await callSupabase('POST', '/rest/v1/rpc/save_match', match, await accessToken());
    } catch (error) {
      console.warn('This match will be sent later.', error);
      allSent = false;
      continue; // one bad match must not hold up the others
    }
    // Saving the same match twice changes nothing, so a repeat is safe.
    keep(UNSENT, (kept(UNSENT) || []).filter((other) => other.p_match.match_id !== match.p_match.match_id));
  }
  return allSent;
}

// ==================== Reading it back ====================

// Every topic this player has met, weakest first.
async function weakTopics() {
  return callSupabase('GET', '/rest/v1/my_topics?select=*', null, await accessToken());
}

// The last 20 matches, newest first.
async function pastMatches() {
  return callSupabase('GET', '/rest/v1/matches?select=*&order=finished_at.desc&limit=20', null, await accessToken());
}
