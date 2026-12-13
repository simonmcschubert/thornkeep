# Thornkeep

Grow a living fortress around the last moon moth. Shape the lanes, specialize the plants and keep the eggs alive through twenty waves.

## Play on Omarchy or Arch Linux

[Download Thornkeep for x86-64 Linux](https://github.com/simonmcschubert/thornkeep/releases/latest/download/Thornkeep-linux-x86_64). This native Qt 6 game runs offline on Wayland or X11. The executable contains the game, campaign and artwork.

From a terminal, install the runtime and update tools once and add the game to your app launcher. These commands assume the download is in `~/Downloads`.

```bash
sudo pacman -S --needed qt6-declarative qt6-wayland qt6-imageformats qt6-multimedia curl jq git gcc make
chmod +x ~/Downloads/Thornkeep-linux-x86_64
~/Downloads/Thornkeep-linux-x86_64 --install
```

Open **Thornkeep** from the app launcher or run the executable directly. The main menu offers **Campaign**, **Settings**, **Help** and **Quit game**. Settings includes sound, fullscreen and updates. The game pauses when its window loses focus.

The launcher uses `~/.local/share/thornkeep/Thornkeep`. Scores, unlocks, sound and the update channel live in `~/.config/Thornkeep/Thornkeep.conf`. Both respect your XDG directories. A live run ends when you close the game. The Linux app starts with its own records, separate from the earlier browser version.

## Updates

Open **Settings**, choose a channel and click **Update now**.

- **Stable** (default) downloads the Linux executable from the latest GitHub release and checks its SHA-256 digest.
- **Experimental** downloads the current `main` branch and builds it locally. Git, GCC and Make are only needed for this channel. Switch back to Stable and update again to return to a release.

The candidate runs an offline self-test before replacing the launcher copy. If you have started a run, the update opens on your next run. Otherwise it opens immediately. Only an explicit update contacts GitHub.

## Start a campaign

Choose **Campaign**, select an unlocked clearing and check its opening routes. Pick a difficulty and choose **Start map** to begin planning. Easy gives enemies 75% of their usual health, Normal keeps the original balance, Hard gives them 120% and Expert gives them 140%.

Any win unlocks the next clearing on every difficulty. Each map records your best remaining nest health separately for each difficulty. Existing scores count toward Normal. A perfect run keeps all 100 health.

Open **Menu** during a wave to pause. **Back to game** returns to the board. Restarting begins at wave one and keeps the selected difficulty.

## First wave

- Each clearing has an 18 × 11 grid. The burrows and nest sit outside it in different places on each map. Follow the gold arrows and keep the gold-outlined edge squares open.
- Hover over a square to preview the new route. A red cross means you cannot plant there.
- Click to plant a bud for 10 gold. Click the bud and hover over a form to preview its reach. The choice is permanent once you start the wave.
- Undo as often as you like until you start the wave. During combat you can pause and buy upgrades. Kills pay immediately. Survivors deal full nest damage and pay at wave end.
- Sell a tower between waves to recover 100% of its cost, including upgrades.
- Click the wave number to inspect every wave, including resistances. Hover over an entrance to isolate its route. Click the map name to view the campaign.

## Choosing a defense

Specializing a bud gives it a level 1 skill. Levels 2 and 4 focus on basic stats. **Levels 3 and 5** strengthen the skill and give a smaller damage increase. Click a tower to compare its current and next levels.

- **Guard** picks off the leader. Each kill earns another shot, up to 1, 2 or 3 follow-ups per attack. Place it near the eggs to finish wounded enemies.
- **Focus** locks onto the toughest enemy in reach. Damage builds over three seconds to 5×, 6× or 7× the first hit. Cover a bend to hold the lock. Its reach grows from 4.5 to 6.5 tiles.
- **Mortar** marks the densest group and hits the marked spot 0.65 seconds later. The blast radius grows from 1.5 to 1.75 to 2 tiles.
- **Frost** chills enemies within 1.5 tiles of impact for 2.5, 3 or 3.5 seconds, even after they leave its reach. Ice around their feet shows the slow. Pair it with Mortar to keep runners inside the blast.
- **Beam** fires through the leader to the far edge of the map. Plant at the end of a straight lane. Skill upgrades make the beam 25% and 50% wider than at level 1.
- **Venom** spreads poison across fresh targets. It keeps working for 4, 5 or 6 seconds outside the tower’s reach. Another hit deals the remaining damage immediately and renews the poison.
- **Bloom** turns nearby deaths into bursts. The burst radius grows from 1.45 to 1.65 to 1.85 tiles. Enemies killed by a burst continue the chain beyond the tower’s reach.
- **Beacon** speeds up attacks from all eight surrounding tiles, including diagonals. Its bonus rises from 30% to 90% in steps of 15 percentage points. Gold vines show the connections. Only the strongest bonus applies.

## Keys

| Key | Action |
| --- | --- |
| ↑, ↓, Enter | Choose a menu item or map and confirm |
| ←, → | Change difficulty on the campaign screen |
| Space | Start, pause or resume |
| 1, 2, 4 | Change game speed |
| Z | Undo a planning change |
| W | Inspect waves |
| M, F | Toggle sound or fullscreen |
| ? | Open help |
| Esc | Close a panel or toggle the main menu |

## Development

Build in a separate directory with Qt 6.8 or newer and the packages above.

```bash
mkdir -p build && cd build
qmake6 ../native/Thornkeep.pro
make -j2
./Thornkeep --self-test
./Thornkeep
```

For a stable release, pass the version to qmake6, for example `qmake6 ../native/Thornkeep.pro REVISION=v0.2.0`. Publish the tested binary as `Thornkeep-linux-x86_64` on the matching GitHub release.

Run `bash test/linux.sh build/Thornkeep` from the repository root to test desktop installation, offline launch and update verification in an isolated home directory.

Run `node --test` from the repository root with Node.js 22 for gameplay, interface, update and balance tests. The campaign tests include complete solutions.

- [Campaign](src/campaign.js) defines the maps, wave schedules and tower stats.
- [Simulation](src/game.js) steps at 30 ticks per game second. Reverse flood fill supplies the same routes for planning and combat. Upgrades can change damage and reach while the active paths stay fixed.
- [Forest](src/forest.js) draws the clearing, grid and moving units. The WebP backgrounds and sprites in [assets](assets) are original images generated for Thornkeep with OpenAI ImageGen.
- [Linux](native/main.cpp) handles window events, storage, sound, installation and [updates](native/update.sh). The Qt scripting engine runs the [interface](native/desktop.js) and shared game logic. [QPainter](native/brush.h) renders the scene directly.
- The previous browser client remains buildable from source with `node build.mjs` for existing players.
