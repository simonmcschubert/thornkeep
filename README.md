# Thornkeep

Grow a living fortress around the last moon moth. Shape the lanes, specialize the plants and keep the eggs alive through twenty waves.

## Play offline

Open [index.html](index.html) in a desktop browser. On Linux, run `xdg-open index.html` from the checkout. The game has no install step, server or network dependency.

To take the game to another machine, run `node build.mjs` with Node.js 22 and copy **Thornkeep.html**. That single file includes the code and artwork. Keep opening the same copy in the same browser profile to retain progress. Scores and campaign unlocks use local storage if available. A live run ends when you close the page.

## Updates

Open **Settings** in the top bar, choose a channel and click **Update now**.

- **Stable** (default) uses the latest published GitHub release tagged `vX.Y.Z` or `X.Y.Z`. Drafts and pre-releases are excluded.
- **Experimental** uses the latest commit on `main`. Choose Stable and update again to return to a release.

Only an update contacts GitHub. It needs public read access to [the repository](https://github.com/simonmcschubert/thornkeep) and browser storage. The game checks every downloaded file against the selected commit before saving the build. If you have started a run, the update opens on your next run. Otherwise it opens immediately.

Keep using the same file. The installed version lives in the browser and works offline. **Use original file** removes it and keeps your scores. To play directly from a changed checkout, use that option first.

## First wave

- Follow the gold arrows from the burrow to the eggs. Hover over a square to preview the new route. A red cross means you cannot plant there.
- Click to plant a bud for 10 gold. Click the bud to specialize it. Guard is versatile, Focus wears down big targets and Mortar bursts over groups. A bend gives a tower more time to hit the same enemy.
- Undo as often as you like until you start the wave. During combat you can pause and buy upgrades. Kills pay immediately. Survivors deal full nest damage and pay at wave end.
- Sell between waves for 70% of committed gold, rounded down, plus everything spent on that plant since the last wave.
- Click the wave number to inspect every wave, including resistances. Hover over an entrance to isolate its route. Click the map name to view the campaign.

Any win unlocks the next map. Six clearings have fixed layouts, enemy lineups and tower choices. Your best remaining nest health is your score. A perfect run keeps all 100 health. Restarting always begins at wave one.

## Keys

| Key | Action |
| --- | --- |
| Space | Start, pause or resume |
| 1, 2, 4 | Change game speed |
| Z | Undo a planning change |
| W | Inspect waves |
| M, F | Toggle sound or fullscreen |
| ?, Esc | Help or close the current panel |

## Development

Run `node --test` for the rules and campaign balance checks. The final tests include complete solutions, so avoid reading them if you want to discover your own.

- [Campaign](src/campaign.js) defines the maps, wave schedules and tower stats.
- [Simulation](src/game.js) steps at 30 ticks per game second. Reverse flood fill supplies the same routes for planning and combat. Upgrades can change damage and reach while the active paths stay fixed.
- [Forest](src/forest.js) draws the clearing, grid and moving units. The WebP background and transparent sprite atlas in [assets](assets) are original images generated for Thornkeep with OpenAI ImageGen.
- [Controls](src/play.js) manage planning, timing, audio, results and local scores.
