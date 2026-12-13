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

Open **Thornkeep** from the app launcher or run the executable directly. The main menu offers **Campaign**, **Settings** and **Help**. Settings includes sound, fullscreen and updates. The game pauses when its window loses focus.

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

- Follow the gold arrows from the burrow to the eggs. Hover over a square to preview the new route. A red cross means you cannot plant there.
- Click to plant a bud for 10 gold. Click the bud to specialize it. Guard is versatile, Focus wears down big targets and Mortar bursts over groups. A bend gives a tower more time to hit the same enemy.
- Undo as often as you like until you start the wave. During combat you can pause and buy upgrades. Kills pay immediately. Survivors deal full nest damage and pay at wave end.
- Sell between waves for 70% of committed gold, rounded down, plus everything spent on that plant since the last wave.
- Click the wave number to inspect every wave, including resistances. Hover over an entrance to isolate its route. Click the map name to view the campaign.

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
- [Forest](src/forest.js) draws the clearing, grid and moving units. The WebP background and transparent sprite atlas in [assets](assets) are original images generated for Thornkeep with OpenAI ImageGen.
- [Linux](native/main.cpp) handles window events, storage, sound, installation and [updates](native/update.sh). The Qt scripting engine runs the [interface](native/desktop.js) and shared game logic. [QPainter](native/brush.h) renders the scene directly.
- The previous browser client remains buildable from source with `node build.mjs` for existing players.
