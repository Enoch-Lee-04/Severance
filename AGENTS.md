# Severance MDR simulator

A fan-made browser game: find numbers that move oddly and drop them into five bins. Plain JavaScript modules, no build step, no server, no dependencies. `README.md` has the rules, controls and a list of what each file does.

## Commands

- `npm start`: serve the game, then open `http://localhost:3000`
- `npm test`: run the tests (Node's built-in runner, no browser needed)
- Add `?debug` to the URL for shortcuts in the menu, such as "Leave one cluster" to reach the ending quickly

## Rules that are easy to break

- **File layouts must stay the same.** Each file is generated from its name. Changing `src/js/file.js`, `src/js/rng.js`, or the file names, grid or cluster sizes in `config.js` can change the layouts, and players' saves for the file they are on are then refused.
- **Bin targets must add up** to the scary numbers in the file, or the file can't be finished.
- **Another tab may have newer progress.** In `src/js/game.js`, call `catchUp()` before anything that changes the saves and stop if it returns true. After saving real progress, call `markChanged()`. Autosaves only add time and camera position, so they don't call it.
- **Storage can be blocked or wiped.** Use `src/js/storage.js`, never `localStorage` directly. The game must keep running without it.
- **Overlays cover the screens.** Open and close them through `UI` in `src/js/ui.js`, so the screens behind them stay out of reach of the keyboard.

## Checking a change

- Run `npm test`. It covers scoring, saving and two open tabs, not drawing, input or sound.
- For those, play it in a browser, with a mouse and at phone size.

## Deployment

Static site on Vercel, set up in `vercel.json`. `/_vercel/insights/script.js` gives a 404 locally, which is expected.
