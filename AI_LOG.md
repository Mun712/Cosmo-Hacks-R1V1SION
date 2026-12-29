# AI log

A complete record of what AI did on this project and what I did.
AI tool: Claude, used through Claude Code.

## Stage 1: one-player match (29 December 2026)

### Me
- The idea: skipping as a skill, most marks wins, overtime, best route, choice gap and replay.
- The match rules, the two modes, the colour scheme and the order of the build.
- Decisions: AQA AS-level Maths only; no marks shown until the 5 minutes end.
- Asked the AI to write the best-route function in Stage 2.

### AI
- Pointed out problems in the plan: only two mixes of 1, 3 and 6 marks make 24 from
  nine questions; skipping needs slow 1-mark and quick 3-mark questions; the best route
  must treat each part as its own item, or it can come out below the real score.
- Suggested pure maths only, numbers that change with a paper code, and the detailed
  knowledge race rules. I accepted these.
- Wrote all the code in `js/`, `index.html` and `style.css`.
- Wrote all 38 question templates and their mark schemes. It downloaded AQA AS papers
  (7356, 2018 to 2024) and skimmed some of them for topics, layout and mark sizes.
  The wording and numbers are its own.
- Guessed which questions are quick, steady or slow. Not yet tested on real students.
- Wrote and ran 57 automated tests, and played matches in a scripted browser.

### Other people's work
- Fonts: Barlow Condensed and STIX Two Math, both under the SIL Open Font License
  (licence files are in `fonts/`).

## Stage 2: overtime, best route and replay (29 December 2026)

### Me
- The design of overtime, the best route, the choice gap, the replay and the closing sentence.
- Wrote the commit message for Stage 1 (picked from the AI's suggestion).
- Chose to start Stage 2 before answering the AI's practice judge questions.
- Wrote the commit message for Stage 2 (picked from the AI's suggestion).

### AI
- Wrote all the code, including the best-route function in `js/route.js`.
- Decided the details: overtime covers only parts left blank, wrong answers are not
  revealed until the result, the replay hides what has not happened yet, and block
  shades were calculated so that the numbers on them can be read.
- Wrote 9 more tests (66 in total). One compares the best route with trying every
  combination of parts on 200 random papers.
- Played the new screens in a scripted browser at laptop and phone sizes.

## Redesign and Stage 3: ghost mode (29 December 2026)

### Me
- Rejected the first design and asked for a minimal, modern, Apple-style one that is easy to
  use, based on Apple's own design guidance. Kept my three colours.
- The idea of ghost mode: racing a recording of a friend or of your own last match.
- Wrote the commit message (picked from the AI's suggestion).

### AI
- Read Apple's Human Interface Guidelines online and redesigned every screen: `index.html`,
  `style.css` and the screen code in `js/app.js` and `js/replay.js` were rewritten.
- Wrote ghost mode in `js/ghost.js`: a match is packed into a link, and every value in a
  pasted link is checked before it is used.
- Decided the details: racing yourself uses the same topics with new numbers, scores are
  always worked out again from the answers, and the ghost's marks stay hidden until the end.
- Wrote 8 more tests (74 in total) and played every screen in a scripted browser, at laptop
  and phone sizes and with the keyboard only.

### Other people's work
- Font: Inter, under the SIL Open Font License, for devices without Apple's own font. It
  replaced Barlow Condensed.

## Stage 4: live rooms (29 December 2026)

### Me
- The idea of live rooms with a 4-letter code, and offering ghost mode if live fails.
- Arranged for a friend to set up the Supabase project.
- Wrote the commit message (picked from the AI's suggestion).

### AI
- Wrote live rooms in `js/live.js`, the lobby screens and `js/settings.js`. It connects to
  Supabase Realtime directly, using its published message format, with no library.
- Decided the details: only the host starts, each player sends their whole recording so a lost
  message never matters, and a friend is treated as a ghost that keeps updating.
- Merged "My ghost" and "Friend" on the home screen into one "Ghost" choice.
- Wrote the instructions for the friend who is setting up Supabase.
- Wrote 11 more tests (85 in total). Played live matches between two scripted browsers through a
  pretend Supabase server. Not yet tested with a real Supabase project.

### Other people's work
- A friend is setting up the Supabase project.

## Stage 5: polish and accessibility (29 December 2026)

### Me
- Asked for design polish, a better phone layout, keyboard use and a colour-blind check.
- Wrote the commit message (picked from the AI's suggestion).

### AI
- Checked every screen with an automatic accessibility tool (axe) at laptop and phone sizes, and
  looked at the replay in four simulated kinds of colour blindness.
- Fixed what that found: answer boxes were too faint, dark replay blocks almost vanished for
  red-blind players, screen readers got no main heading in a match, and very large text spilled
  off phones.
- Added keyboard shortcuts, a warning before a refresh loses a match, scrolling that keeps the
  buttons above a phone's keyboard, a short explanation of Stick and Skip, and a tab icon.
- Tested in a scripted browser only, not on a real phone or with a real screen reader.

## Stage 6: Study mode, and bug fixes (29 December 2026)

### Me
- The idea of Study mode: the choice gap across matches, with an anonymous CSV export.
- Reported five bugs: mixed numbers misread, refreshing lost the match, changing questions broke old
  matches, both players could be told they won, and no warning about rounding exact answers.
- Pointed out that there was no README and that the team must be able to explain the code.
- Wrote the commit message (picked from the AI's suggestion).

### AI
- Wrote Study mode in `js/study.js`, including which matches count: only those that used the full
  time and finished overtime.
- Fixed all five bugs, writing a failing test for each problem first where a unit test could show it.
- Wrote `HOW_IT_WORKS.md`, a plain-English guide to the code for the team.
- Wrote 15 more tests (100 in total), and tested refreshing in a scripted browser during a match,
  after time ran out, in overtime and in a live match.

## Online saving and weak topics (29 December 2026)

### Me
- Passed on my friend's notes and code, and asked for them to be built in.
- Agreed to save results online without names. This replaced my first rule that results stay in the
  browser only.
- Wrote the commit message (picked from the AI's suggestion).

### AI
- Added the Supabase details, and connected `js/progress.js` to the end of each match.
- Changed one line of that file, so that it saves broad topic groups instead of single topics.
- Wrote the weak topics page in `js/topics.js`, and sorted the 38 questions into six groups.
- Renamed one of its own functions that clashed with one in `js/progress.js`, and added a test that
  catches clashes like that.
- Wrote 5 more tests (105 in total). Played one live match between two scripted browsers on the real
  Supabase project, which left two test players in the database.

### Other people's work
- A friend set up the Supabase project and database, wrote `js/progress.js`, tested the site and
  reported the five bugs fixed in Stage 6. TO DO: ask whether AI was used for that work.
