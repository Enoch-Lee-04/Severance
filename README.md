# Severance MDR Task Simulator

**[Play it here](https://enochlee-severance.vercel.app)**

A web-based simulator of the Macrodata Refinement (MDR) task from the Apple TV+ show "Severance." Somewhere in every file are numbers that feel wrong. Find them, box them, and refine them into the bins.

## Features

- A CRT-style MDR terminal: scanlines, phosphor glow, a striped progress header, the Lumon logo tinted to match the screen, and hex coordinates that change as you pan
- Hidden "scary" clusters in every file, each belonging to one of the Four Tempers (WO Woe, FC Frolic, DR Dread, MA Malice)
- Each temper has its own subtle movement, so you can learn to feel them
- A magnifier that swells the numbers around your mouse cursor
- Drag-to-box selection, and bins that open to show their four temper bars
- Hidden scoring: only scary numbers count, and every bin wants its own secret mix of tempers
- An ending sequence for each finished file, with a report, the quarterly quota and perks (and something special for Cold Harbor)
- Progress, perks and settings saved in your browser, so you can pick up where you left off
- Synthesized sound (no audio files) with a mute button
- Works with a mouse, a trackpad or a touchscreen, on desktop and phones

## How to Play

1. Look for numbers that move differently from the rest:

   | Temper | Name   | Tell                  |
   |--------|--------|-----------------------|
   | WO     | Woe    | sinks and sags        |
   | FC     | Frolic | skips and hops        |
   | DR     | Dread  | trembles              |
   | MA     | Malice | lashes out sideways   |

2. Select them: drag a box around the group (on a phone, press and hold, then drag). Click or tap single numbers to add or remove them.
3. Deposit the selection by clicking a bin, or pressing 1–5.
4. Each bin has a hidden target for each temper. When a temper's bar is full, extra numbers bounce back, so try another bin.
5. A batch with too many ordinary numbers is rejected. A bin's percentage is the average of its four bars, and the file is complete when every bar is full.

Press **?** in the game for the full guide and **M** for the menu (difficulty, sound, new file, clock out).

### Controls

| Action        | Mouse / trackpad                        | Touch                        | Keyboard     |
|---------------|-----------------------------------------|------------------------------|--------------|
| Magnify       | Hover                                   | None (pinch to zoom instead) |              |
| Box select    | Drag                                    | Press and hold, then drag    |              |
| Toggle number | Click                                   | Tap                          |              |
| Pan           | Scroll, middle-drag, or Space + drag    | Drag                         | Arrows, WASD |
| Zoom          | Ctrl + scroll, or pinch on a trackpad   | Pinch                        | + / − / 0    |
| Deposit       | Click a bin                             | Tap a bin                    | 1–5          |
| Clear         |                                         |                              | Esc          |

### Difficulty

- **Orientation**: obvious tells, loose batches accepted
- **Standard**: subtle tells, at least 40% of a batch must be scary
- **Senior Refiner**: faint tells, only precise batches accepted

## How to Run

The game uses JavaScript modules, so it needs to be served by a web server. Opening `index.html` directly from your file system won't work.

1. Clone this repository
2. Run `npm start` (uses `npx serve`) and open `http://localhost:3000`, or use VS Code's Live Server extension
3. Start refining

It's a static site, so it deploys to Vercel as-is.

### Debug mode

Add `?debug` to the URL (for example `http://localhost:3000/?debug`). The menu gains **Reveal clusters**, **Leave one cluster** (to test the ending quickly) and **Jump to Cold Harbor**, and `window.__mdr` is available in the console.

## Project Structure

```
index.html            Screens and overlays
404.html              Not-found page
src/css/styles.css    All styling; colors are CSS variables in :root
src/js/
  script.js           Entry point: wires everything up and runs login → welcome → terminal
  config.js           Tunable numbers: file order, cluster sizes, perks, difficulty
  rng.js              Seeded randomness (mulberry32)
  file.js             Builds a file from its name: digits, hidden clusters, bin quotas
  game.js             Rules: selection, depositing, scoring, saving, switching files
  grid.js             Canvas renderer, camera, magnifier and temper tells
  input.js            Mouse, touch and keyboard handling (Pointer Events)
  bins.js             The bins and their temper panels
  ending.js           File-complete sequence, report, perks, Cold Harbor celebration
  ui.js               Screens, menu/help overlays, dialogs, toasts, typing effect
  audio.js            Synthesized sounds (Web Audio API)
  fx.js               Flying numbers and confetti
  storage.js          localStorage with fallbacks
public/fonts/nunito/  Self-hosted Nunito font and its license
public/images/        Lumon logo
test/game.test.js     Checks scoring, saving and that every file can be finished (npm test)
```

Every file is generated from its name, so "Cold Harbor" always has the same layout. Files are worked in order, with Cold Harbor last.

## Credits

- [Nunito](https://github.com/googlefonts/nunito) by the Nunito Project Authors, licensed under the SIL Open Font License 1.1 (see `public/fonts/nunito/OFL.txt`)
- The interface is inspired by the MDR terminals in the show: the grid of numbers, file names like "Cold Harbor" and "Dranesville," the bins and their temper bars, and the Lumon logo

## Note

This is a fan project inspired by the Apple TV+ show "Severance" and is not affiliated with Apple Inc. or the show's creators.

---

Please enjoy your simulated work experience. Praise Kier!
