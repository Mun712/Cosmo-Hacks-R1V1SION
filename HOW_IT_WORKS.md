# How the code works

A plain-English guide for the team. Written by the AI that wrote the code, so read it next to the
files and check you agree. Everything is plain HTML, CSS and JavaScript with no libraries.

## The big idea

A match is saved as a **recording**: a list of what the player did and when.

```
{ t: 4.2,  type: 'open',   part: '3' }               opened question 3 after 4.2 seconds
{ t: 31.7, type: 'answer', part: '3', value: '12' }  saved the answer 12
```

The score, the replay, ghosts, live rooms and Study mode are all worked out from that one list.

## The files

| File | What it does |
|---|---|
| `js/random.js` | Turns a 4-letter code into numbers that look random but are always the same for that code |
| `js/maths.js` | Draws fractions, powers and roots using MathML, which browsers understand |
| `js/questions.js` | 38 question templates, each with an answer and a mark scheme |
| `js/paper.js` | Picks nine templates for a code: some quick for their marks, some slow |
| `js/recorder.js` | Keeps the recording and adds up the time on each question |
| `js/marking.js` | Reads typed answers, marks them and decides who won |
| `js/route.js` | Finds the best route |
| `js/ghost.js` | Packs a recording into a link, and checks every link that comes in |
| `js/live.js` | Connects two browsers through Supabase |
| `js/replay.js` | Draws the timelines and plays them back |
| `js/study.js` | Compares choice gaps across matches and makes the CSV |
| `js/progress.js` | Saves finished matches online (from the friend who built the database) |
| `js/topics.js` | Shows which topics to revise next |
| `js/app.js` | Runs the screens and buttons |

## The best route

Each part of the paper has a time (how long it took you, including overtime) and a value (its marks,
or 0 if you never got it right). We want the most marks that fit in 300 seconds. Each part is either
in or out, which makes it the **0/1 knapsack problem**.

Example with 100 seconds: A is 3 marks in 60s, B is 2 marks in 50s and C is 2 marks in 45s.
Taking the biggest first gives A alone, 3 marks. B and C together take 95s and score 4.

Trying every combination works, but doubles with every extra part. Instead, `bestRoute` keeps a list
called `fastest`, where `fastest[m]` is the quickest way found so far to score exactly `m` marks. It
goes through the parts one at a time and asks: does adding this part reach some total faster? The
answer is the highest total still inside the time limit. A test compares it with trying every
combination on 200 random papers.

## Questions a judge might ask

**Why does the same code give the same paper?** The code is turned into a starting number. Each new
number is the last one times 48271, keeping the remainder after dividing by 2147483647. Same start,
same list.

**Why use the real clock instead of counting down each second?** Browsers slow timers down in
background tabs. The time left is always worked out from when the match started.

**How do you know the answers are right?** The tests work each answer out a different way, for
example by adding up thin strips instead of integrating, 400 times for every template.

**Can someone cheat with a ghost link?** They can edit it, but a link holds answers, not a score. We
mark the answers again and refuse anything impossible, like going back in time.

**What happens if someone refreshes?** The match is saved in that tab after every change, so it
comes back. The clock keeps running, as it would in an exam.

**What if you change the questions later?** Each version of the question bank has a number, saved
with every match. Old matches keep using the old questions, and a test fails if one is changed.

**How do live rooms work?** Each browser sends its whole recording to the other whenever something
changes. The friend is just a ghost that keeps updating. The room itself is never stored.

**What is saved online?** After each match, the score, the result of each question and the time it
took. There is no name, email or sign-up. The first save makes an anonymous account, and its key stays
in that browser. The database only lets each player see their own matches. If saving fails, the match
waits in the browser and is sent next time.

**What are the limits?** Only final answers are marked, so there are no method marks. Which questions
count as quick or slow is an estimate. A smaller choice gap could come from better choices or from
knowing fewer topics, so Study mode also shows the score and the best route.

## Running the tests

```
npm test
```
