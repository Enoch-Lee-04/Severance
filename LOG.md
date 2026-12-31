# Severance MDR simulator: project log

What was done, what was tested, and why things worked or didn't. Old entries are never changed.

A fan-made browser game based on the MDR task in Severance. [Live game](https://enochlee-severance.vercel.app) · [Repo](https://github.com/Enoch-Lee-04/Severance) · Rules and file list: `README.md` · Easy-to-break rules: `CLAUDE.md`

Entries #1 to #5 were reconstructed on 31 Dec 2026, mainly from git history.

## Where you left off

- **Last thing done:** Started this log (31 Dec 2026). The last code change removed the magnifier (enlarging nearby numbers) on touch. It is merged and deployed, but not checked on a phone.
- **Next step:** No next feature has been decided. Play the live game on a phone to check the touch change.
- **Waiting on you:** Decide whether to push the `project-log` branch, which holds `LOG.md` and `AGENTS.md`.

## Tests at a glance

| Entry | Date | Test | Result | Worked? |
|---|---|---|---|---|
| #6 | 31 Dec 2026 | `npm test` and live file check | 24 of 24 pass; live `input.js` matches | Partly |

## Entries

<!-- newest entry goes below this line -->

### #7 · 31 Dec 2026 · Decision · Start a project log
- **What happened:** The owner asked to start this log.
- **Why:** Not recorded.
- **What it changes:** Work and tests are now logged here.

### #6 · 31 Dec 2026 · Test · State after the touch change
- **What we tried:** Ran `npm test` on the `remove-touch-magnifier` branch. Compared the live site's `src/js/input.js` with the one in commit `7695582`.
- **What we expected:** Not recorded.
- **Result:** 24 of 24 tests pass. The live file is identical, so the touch change is deployed.
- **Did it work?** Partly. Touch behaviour was not played or checked on a phone.
- **Why it worked:** Not known yet. The tests do not cover drawing, input or sound, so they do not prove the touch change works.
- **What we do next:** No check is scheduled. A play-through on a phone would test the touch change.

### #5 · 29 Dec 2026 · Change · No magnifier on touch (reconstructed from git history)
- **What happened:** PR #2 (pull request, a proposed set of changes; commit `7695582`, merged as `97e3e7f`) removed the magnifier on touch. Mouse hover still magnifies. Changed `src/js/input.js`. The live link went to the top of `README.md`. 2 files, 8 insertions, 9 deletions.
- **Why:** The owner decided this because touch has no mouse cursor. The owner also asked for the live link.
- **What it changes:** Touching the screen no longer enlarges nearby numbers.

### #4 · 29 Dec 2026 · Change · Save fixes, tests and cleanup (reconstructed from git history)
- **What happened:** PR #1 (commit `a7da373`, merged as `44a8061`). 15 files, 349 insertions, 124 deletions.
  - Clocking out no longer leaves the current file behind.
  - "New file" right after finishing no longer skips a file.
  - An old tab can no longer overwrite newer progress. It reloads instead.
  - Screens behind an open overlay (a panel on top) can't be reached by keyboard.
  - Added tests for scoring, saving and two open tabs. Added `CLAUDE.md`.
  - Removed unused code, `@vercel/analytics`, the lock file and two pictures.
- **Why:** To fix the problems listed above. A reason for the cleanup is not recorded.
- **What it changes:** Those fixes are in, and there are now automated tests.

### #3 · 21 Sep 2026 · Change · Large update (reconstructed from git history)
- **What happened:** Commits `d0fccdf` to `c07227c` created the `src/js` modules (audio, bins, config, ending, fx, storage, ui, rng, input, grid, game, file). Updated `script.js`, `styles.css`, `index.html`, `404.html` and `README.md`. Added the Nunito font, hosted with the site.
- **Why:** Not recorded.
- **What it changes:** The code now has separate modules under `src/js`.

### #2 · 16 Jun 2026 · Change · "fixes" commit (reconstructed from git history)
- **What happened:** One commit, `7f267bf`, titled only "fixes". Its details were not examined.
- **Why:** Not recorded.
- **What it changes:** Not known yet.

### #1 · 6 Apr 2025 to 16 Jun 2025 · Change · First version (reconstructed from git history)
- **What happened:** First commit on 6 Apr 2025. HTML, CSS and script edits through 24 Apr 2025. `vercel.json` (hosting settings) added 20 Apr 2025. `README.md` updated 6 Jun and 16 Jun 2025.
- **Why:** Not recorded.
- **What it changes:** Started the project.
