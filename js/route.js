// route.js
// Works out the best score a player could have got with their own speed and
// their own knowledge, and compares it with what they did.

// One item for each part of the paper:
//   seconds  all the time the player spent on it, in the match and in overtime
//   marks    what it is worth, or 0 if they never got it right
function routeItems(paper, recording) {
  const seconds = secondsPerPart(recording);
  const answers = finalAnswers(recording);
  return allParts(paper).map((part) => {
    const extra = recording.overtime[part.id];
    const typed = extra ? extra.value : answers[part.id];
    return {
      id: part.id,
      seconds: (seconds[part.id] || 0) + (extra ? extra.seconds : 0),
      marks: isRight(part.answer, typed) ? part.marks : 0,
    };
  });
}

// The best route: the most marks that fit in the time limit.
//
// Each part is either in the route or not, so this is the 0/1 knapsack problem.
// fastest[m] holds the quickest way found so far to score exactly m marks.
// Times stay as exact decimals, because only the marks are used as positions.
function bestRoute(items, limit) {
  const allMarks = items.reduce((sum, item) => sum + item.marks, 0);
  const fastest = Array(allMarks + 1).fill(null);
  fastest[0] = { marks: 0, seconds: 0, ids: [] };

  for (const item of items) {
    if (item.marks === 0) continue;

    // Go from high marks to low, so this item cannot be added twice.
    for (let m = allMarks; m >= item.marks; m--) {
      const before = fastest[m - item.marks];
      if (before === null) continue;

      const seconds = before.seconds + item.seconds;
      if (seconds > limit + 1e-6) continue; // 1e-6 allows for rounding errors
      if (fastest[m] === null || seconds < fastest[m].seconds) {
        fastest[m] = { marks: m, seconds, ids: [...before.ids, item.id] };
      }
    }
  }

  // The last entry that could be reached is the highest score.
  return fastest.filter((entry) => entry !== null).pop();
}

// Parts with no answer from the match and no try in overtime. While there are
// any, the real best route could be higher than the one we can work out.
function unfinishedParts(paper, recording) {
  const answers = finalAnswers(recording);
  return allParts(paper).filter((part) => !isAnswered(part, answers[part.id]) && !recording.overtime[part.id]);
}

// Everything the result page says about choices.
function judgeChoices(paper, recording) {
  const result = markMatch(paper, recording);
  const items = routeItems(paper, recording);
  const route = bestRoute(items, recording.limit);

  // The most match time spent on a part that the best route leaves out.
  const detours = result.parts.filter((part) => !route.ids.includes(part.id) && part.seconds >= 1);
  detours.sort((a, b) => b.seconds - a.seconds);

  return {
    route,
    items,
    score: result.total,
    gap: route.marks - result.total,
    detour: detours[0] || null,
    unfinished: unfinishedParts(paper, recording).length,
  };
}

// The sentence at the end of the replay.
function verdict(paper, choices) {
  const { route, score, gap, detour, unfinished } = choices;
  const marks = (n) => `${n} mark${n === 1 ? '' : 's'}`;

  if (gap === 0 && unfinished > 0) return `You got ${marks(score)}. Finish overtime to see if other choices would have scored more.`;
  if (route.marks === 0) return 'Nothing was right this time, so there is no best route yet.';
  if (gap === 0) return `You got ${marks(score)}, and no other choice would have scored more at your speed.`;

  const ending = `Your best route scored ${route.marks}. You got ${score}.`;
  if (detour === null) return `You left marks behind. ${ending}`;
  const part = allParts(paper).find((p) => p.id === detour.id);
  const outcome = detour.earned > 0 ? `for ${marks(part.marks)}` : 'and it scored nothing';
  return `You spent ${clockText(detour.seconds)} on question ${detour.id} ${outcome}. ${ending}`;
}
