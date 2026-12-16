# Thornkeep

Protect the last moon moth. Build towers to guide enemies along longer paths and stop them before they reach your base. Each enemy that gets through costs you lives. When you run out of lives, the game ends.

## Play on Omarchy or Arch Linux

[Download Thornkeep for x86-64 Linux](https://github.com/simonmcschubert/thornkeep/releases/latest/download/Thornkeep-linux-x86_64). This native Qt 6 game runs offline on Wayland or X11. The executable contains the game, campaign and artwork.

From a terminal, install the runtime and update tools once and add the game to your app launcher. These commands assume the download is in `~/Downloads`.

```bash
sudo pacman -S --needed qt6-declarative qt6-wayland qt6-imageformats qt6-multimedia curl jq git gcc make
chmod +x ~/Downloads/Thornkeep-linux-x86_64
~/Downloads/Thornkeep-linux-x86_64 --install
```

Open **Thornkeep** from the app launcher or run the executable directly. The main menu offers **Campaign**, **Custom Game**, **Settings**, **Help** and **Quit game**. Settings includes landscape, sound, fullscreen and updates. The game pauses when its window loses focus.

Choose **Settings → Landscape** or press **L** to cycle through Terrace, Moonveil (the default) and Eclipse. You can switch during a wave without changing the map or interrupting the battle. The game remembers your choice on this device. Existing saved landscapes take precedence over the default.

The launcher uses `~/.local/share/thornkeep/Thornkeep`. Scores, unlocks, sound and the update channel live in `~/.config/Thornkeep/Thornkeep.conf`. Both respect your XDG directories. A live run ends when you close the game. The Linux app starts with its own records, separate from the earlier browser version.

## Updates

Open **Settings**, choose a channel and click **Update now**.

- **Stable** (default) downloads the Linux executable from the latest GitHub release and checks its SHA-256 digest.
- **Experimental** downloads the current `main` branch and builds it locally. Git, GCC and Make are only needed for this channel. Switch back to Stable and update again to return to a release.

The candidate runs an offline self-test before replacing the launcher copy. If you have started a run, the update opens on your next run. Otherwise it opens immediately. Only an explicit update contacts GitHub.

## Start a campaign

Choose **Campaign** and pick one of three modes. All three share the same 30 maps and bosses.

- **Basic** uses the original campaign rules.
- **Mutation** lets you choose one card before each of waves 1, 4 and 7. Each pick lasts for the rest of the run.
- **Living Map** grows enchanted terrain around a forest spirit. Every fifth wave, two spirits compete for ground.

Press **V** to inspect your mutations or read about the spirits. Replaying a map with the same choices and defenses repeats the draws and visits. See [Garden modes](#garden-modes) for the effects.

Use the numbered tabs to browse six maps at a time. Select any map, including a locked one, to preview its paths and see the boss’s ability. Each map has 20 waves. Wave 20 features a different boss on each map. Each of the ten families appears once at level 1 on maps 1–10, level 2 on maps 11–20 and level 3 on maps 21–30.

Watch for a familiar pair returning in greater numbers. On First Hollow, runners catch up to Ironhorns. On Reed Steps, toads leap past the decoys that foxes leave at bends. On Hush Lake, spiders lay silk for a stream of mites. Press **W** to check which entrances they use. Waves 14 and 18 give you a breather before the next big attack.

Pick an unlocked map and a difficulty, then choose **Start map**. Easy gives enemies 75% of their usual health, Normal keeps the original balance, Hard gives them 120% and Expert gives them 140%.

Each mode starts at map 1. A win unlocks the next map on every difficulty within that mode. **Next map** keeps the mode and difficulty. After a loss or the final map, **Play again** restarts that map.

Your score is the number of lives you have left when you win. Each mode, map and difficulty keeps your best score. A perfect run keeps all 100 lives. Your previous campaign scores and unlocks carry over to Basic. If you finished the original six maps, you can start at Reed Steps.

The bottom dock shows the wave, lives, gold and speed. Click the speed to cycle through 1×, 2× and 4×. **Start wave** becomes **Pause** during combat and **Resume** when paused.

In every mode, the opening march plays at 4× until an enemy approaches a tower or the base, or takes a hit. Then play returns to your chosen speed for the rest of the wave. Changing speed during the approach takes effect immediately.

Click **Auto off** to turn on automatic waves for this run. Start the first wave yourself. After each wave and any required Garden choice, you have five seconds to build, sell or undo at any speed. Click **Auto on** to cancel the countdown or press Space to start early. The countdown pauses while a menu is open or the game is out of focus.

Open **Menu** to pause and see your map and difficulty. **Back to game** returns to the board. **Restart** begins at wave one and keeps the selected difficulty.

## Start a custom game

Choose **Custom Game** for a random map. The preview shows the paths enemies will follow. **Randomize map** generates another layout with the same rules. **Start game** uses the map shown. Custom games leave campaign scores and unlocks unchanged.

- **Quick Play** lasts 10 waves.
- **Maze Builder** opens with 200 gold and no obstacles.
- **Overgrown** has dense terrain and three entrances.
- **Last Stand** starts you with one life on Expert.
- **Marathon** runs for 200 waves with a boss every 10 waves.

Each preset replaces the Basic and Advanced settings and keeps your Garden rules. In **Basic**, choose a difficulty, 5, 10, 15, 20, 30, 50, 100 or 200 waves, one to four entrances, obstacle density and terrain (rocks, water or both). For the first 20 waves, enemy health and gold increase as in Campaign. After that, enemy health keeps rising and the reward stays at 64 gold per wave before income adjustments.

In **Advanced**, set starting gold, starting lives, gold income, enemy mix and resistances. Choose a boss every 5 or 10 waves, only in the final wave or never. The map seed picks the first boss. All ten families appear before any repeats. To face each once, choose 50 waves and a boss every 5.

With **Balanced**, the seed also picks an enemy pairing for waves 9 and 19. Longer games introduce a different pair every 20 waves. On maps with multiple entrances, watch for Ironhorns on one path and runners on another.

In Custom Game, each family starts at level 1, returns at level 2 and stays at level 3 from its third appearance onward. Each upgrade strengthens the boss's ability. Compared with level 1 on the same wave, level 2 has 15% more health and level 3 has 30% more. Press **W** to check the forecast or see [all 30 bosses and their abilities](assets/README.md#boss-upgrades).

**Marathon** reaches level 2 on wave 110. To face all three levels, choose **200 waves** and **Every 5**. Level 2 begins on wave 55 and level 3 on wave 105.

All twelve tower types are available by default. Keep at least one enabled. **Sell refund** sets how much gold you get back, including upgrades. Choose 100% (default), 70%, 50% or 25%, rounded down to whole gold. **None** disables selling. Undo still reverses the full planning action.

**Restart** repeats the same layout and enemies. Choose **Menu** → **Custom Game** to edit the rules. After a run, **New map** previews a fresh layout with the same rules.

In both modes, **Back home** returns to the main menu and **Quit game** closes Thornkeep. Saved scores and unlocks stay intact.

### Garden modes

Open **Custom Game → Garden**. Each preset supports **Mutations** or **Living Ecosystem** on its own. **Wild Garden** combines both. **Classic** turns both off.

**Mutations** lets you pick one of three cards before waves 1, 4 and 7. A five-wave game uses waves 1, 2 and 3. Each pick lasts for the rest of the run. **Random** makes all three picks for you. The same seed and choices repeat the draw.

- **The Moon Blinks** turns each enemy back up to four tiles once, halfway to the base. Build near the moon on the path to hit enemies on all three passes.
- **The Afterlife** sends a ghost back along the path every second kill. It hits up to two enemies for 15% of their own maximum health each. A kill near the base gives the ghost a longer path.
- **Fairy Rings** form between two towers with a one-tile gap, horizontally or vertically. Two Buds work. Enemies within 2 tiles lose their resistances and move 25% slower. The curse lasts two seconds after they leave. Only the strongest slow applies.
- **Blood Sacrifice** makes towers attack 40% faster for three seconds after a kill. Each kill restarts the timer. This speeds up Flytrap digestion. Bramble has no cooldown.
- **The Other Side** copies each tower at 20% power across the center of the map. Hover over a spot while planning to preview the copy and its range. Copies leave the path open.
- **Scorched Earth** makes the first enemy at each bend leave a trail for three seconds. Each tile burns every enemy on it for two seconds, including the one that started the fire. Add bends to cover more ground.
- **Briar Teeth** makes enemies bleed for four seconds after the first hit. Every tile traveled costs 3.5% of their maximum health, including leaps and retreats.
- **Thunderstorm** strikes the enemy closest to the base every three seconds, starting 1.5 seconds into the wave. Lightning jumps to the nearest other enemy within two tiles.
- **Last Wishes** marks every other arrival starting with the first. Marked enemies take 50% more damage for 30 seconds. If they die while marked, their mark and other effects pass to the nearest survivor for the remaining time. Each mark jumps once.

**Living Ecosystem** uses the same spirits as Living Map. Look for a small creature beside the path, among the rocks and ponds or on the bank. Its magic spreads outward as the ground changes. Spells start after 1.5 game seconds and work only on the ground the spirit has reached. The paths, obstacles and building spots stay in place.

All four spirits lead a wave before the order shuffles again. Every fifth wave, a second spirit arrives four seconds into the fight. The first to reach each spot keeps it. Crossing into another territory ends the previous spirit’s spell. At wave end, all magic stops. Traces of the changed landscape linger while you build and fade during the next six game seconds.

- **Grave Robber** dries up ponds and uncovers tombs. It steals effects on dry ground every five seconds. A second later, the weakest enemy there from each entrance gets the stolen effects. Kill a marked enemy within four seconds on dry ground to damage nearby enemies in that territory.
- **Dream Bat** brings moonlight. Towers there fire 40% slower for three seconds, then 40% faster for four. At dawn, enemies there retreat up to two tiles, once per enemy.
- **Hungry Mushroom** grows moss and fungi. Enemies on fungal ground take poison for up to three seconds. Every three kills there release fresh spores.
- **Moon Weaver** grows silvery grass and spins silk across ruins. Each hit on woven ground echoes to the nearest other enemy there. Echoes alternate between 30% and 60% damage every three seconds.

Watch the dock icons light up when a mutation triggers. Press **V** to pause and see what each mutation has done so far. The tips show this wave’s fire and lightning damage. Between waves the recap shows what each card and spirit did or why it stayed quiet.

## First wave

- Each map has an 18 × 11 grid. The entrances and the base sit outside it. Follow the gold arrows and keep the edge tiles outlined in gold open.
- Hover over a tile to preview the new path. A red cross means you cannot build there.
- Point at an empty tile and press **E** to build a Bud for 10 gold. Press **R** to choose a tower type. Hover over a tower to preview it on the tile. With the keyboard, press **1** to preview Guard and **1** again to buy it. Press **R** and choose **A** for Volley or **B** for Heavy. That uses the starting 50 gold in First Hollow.
- Each upgrade adds a gold diamond at the roots. Your tower keeps attacking while you preview an upgrade.
- Point at a tower to act on it. Press **E** or click the tower to pin it in the top strip. The range and upgrades stay on that tower even if the pointer moves. Select another tower to switch, or press **Esc** to release it. **D** compares the current and next levels.
- You can build and upgrade towers during a wave or while paused. Enemies change paths immediately. Keep the tiles they are crossing clear and leave a path to the base for every enemy and entrance.
- Click an empty tile to build a Bud or a tower to inspect it. With the strip open, the first click on an empty tile dismisses it. Right-click also dismisses it.
- The bottom dock shows incoming enemies, gold, lives and wave controls. **Z** undoes a planning change. You can undo repeatedly until the wave starts. Changes during combat are permanent. Kills earn gold right away. An enemy that reaches the base costs you the same number of lives even if it has little health left. You get its gold at the end of the wave.
- Press **X** to sell between waves. Campaign refunds the full cost including upgrades. **W** opens the wave forecast, including resistances. Hover over an entrance to see just its path.

## Plan a maze

Between waves, press **P** for a blueprint. Drag from an empty tile to draw a wall or from a translucent Bud to erase. **E** toggles one tile. The arrows show the finished maze and the top strip shows its remaining cost and the length of each path. A stroke skips blocked tiles. **Z** undoes a stroke, a build or a clear.

Press **B** to build as many planned Buds as you can afford, in drawing order. For a particular section, choose **Done** and build on those tiles normally. Only towers you’ve built affect combat. Unbuilt Buds stay on the plan through later waves of this run. If a separate purchase blocks the draft, erase a planned Bud to reopen it.

Press **H** for the heatmap. Use **← →** to switch between level 1 tower types. Gold tiles are the best spots for the selected tower. Hover over a tile to preview how building there would change the path, including any planned towers. Dots mark relevant tiles along the path. Rings show an example Mortar blast, possible Thunder jumps or how far an enemy slowed by Frost could move. You can also see these estimates when choosing a tower type for a Bud.

These are placement estimates. They use the fastest incoming enemy’s normal speed and the shape of the paths. Focus works best when it can keep attacking the same enemy. Frost scores higher when it slows enemies within range of Mortar. Bramble shows the number of thorn hits per path. Moonflower counts newly covered path tiles and towers that can hit enemies there. Neither tool spends gold on its own. Both pause the automatic countdown. **Esc** returns to building and **Space** starts the wave with the towers you’ve built.

## Compare towers

Press **T** or choose **Stats** during play or from Results. Combat pauses and the automatic countdown waits. Press **T** or **Esc** to return. Use **Resume** to continue a paused fight.

**Last wave** shows the last wave that ended, including a loss. **All waves** combines the run through that wave. A fight in progress and later planning changes leave both reports unchanged.

**By tower** starts with the most damage. Scroll the list or use the arrow keys to compare individual towers. Select a column to sort by damage, kills or damage per gold. Buds share one expandable row at the bottom.

- Select **Most damage** or **Best damage / gold** to find that tower. These comparisons exclude Buds. If any towers had no targets, select the warning to inspect each one in turn. Otherwise the report highlights the most kills.
- The dot in each row shows the tower’s position. Select a row to see the exact spot, range, damage history and placement tips. Gold dots on the map show where enemies reached last wave. A tower can still help by making the path longer.
- During play, **Pin on board** returns to the same tower for upgrades. It only appears if that placement still exists and the planning tools are closed.
- **By type** shows totals and the spread of individual results. Expand a type to see its towers. **On the map** colors the last wave’s layout by the selected column. Select a tower there and choose **Back to list** to find its row.

Damage counts health removed after resistance, capped at remaining health. The finishing hit gets the kill. Frost also reports time enemies spent slowed. Moonflower’s damage includes the extra health enemies lost to hits from other towers in its circle. The pollen figure shows that part of its total. The attacking tower keeps its own damage and the kill. Garden effects and tower copies count separately.

Gold includes the Bud and all upgrades at the end of the wave. For **All waves**, damage per gold divides total damage by the sum of those costs across the waves each tower played. A tower keeps its history as a Bud when you choose a tower type. Sold towers remain in the totals. Building on the same tile starts a new history.

## Enemy families

Press **W** to see when and where each group enters, what each enemy does, and how many lives you lose if it reaches the base. The forecast also shows enemy resistances. While planning, orange stretches mark sprints, turquoise rings mark leaps and purple rings mark decoys or crystal refills. The gold marker shows where the Hive Queen checks her health.

| Enemy | Boss |
| --- | --- |
| **Cinder mite** marches at a steady pace. | **Ember chain** has six segments, each with its own health. Each segment that reaches the base costs 6 lives. |
| **Pale runner** sprints once after four straight steps. A bend ends the 40% boost early. After at most 1.5 seconds it rests for 0.6 seconds. | **Moonchaser** can sprint again on each new straight. |
| **Briar stag** cuts damage to mites within two tiles by 25%. | **Old Hart** halves damage to runners within three tiles. Delay the runners so they miss his cover. |
| **Ironhorn** drops its armor and gains 30% speed at half health. | **Crown eater** sheds its armor and releases four mites at 70% health. At 30% it accelerates to 3.5 times its speed over 1.5 seconds. |
| **Glowflies** emerge in groups of 24. Each costs one life. | **Hive Queen** hatches 24 glowflies halfway along her path if she still has more than half her health. |
| **Mossback** recovers 1% of its maximum health per second after three seconds without damage. Each hit or poison tick restarts the wait. | **Grove elder** shares that rule. Once at half health, it roots for three seconds and recovers 4% per second even under fire. |
| **Trail spider** leaves silk that speeds mites by 45% for three seconds on each tile. | **Silk Matriarch** keeps her entire trail active until she dies or leaves. |
| **Lantern toad** leaps at its first bend. It stays on the path and can still be hit. | **Marsh king** leaps at every bend. |
| **Mirror fox** creates a decoy one step ahead at its first bend. It draws fire for up to two seconds and cannot cost you lives. | **Mist vixen** casts two decoys at each bend. |
| **Quartz crab** has three crystals. Each absorbs 80% of one hit. | **Geode king** regrows all three crystals at every bend. |

Summoned mites, hatchlings and decoys pay no gold. Moonchaser guards Last Light. Crown breaker and Kingsbane bring runners from another entrance.

## Choosing a defense

When you upgrade a Bud, you choose a tower type and gain its level 1 ability. At level 2, choose one of two permanent paths for the same price. **Levels 3 and 5** strengthen that path. The descriptions below follow path A.

- **Guard** attacks the enemy closest to the base. Each kill earns another shot, up to 1, 2 or 3 extra shots per attack. Place it near the base to finish wounded enemies.
- **Focus** locks onto the enemy in range with the most health. Damage builds over three seconds to 5×, 6× or 7× the first hit. Cover a bend to hold the lock. Its range grows from 4.5 to 6.5 tiles.
- **Mortar** marks the densest group and hits the marked spot 0.65 seconds later. The blast radius grows from 1.5 to 1.75 to 2 tiles.
- **Frost** slows enemies within 1.5 tiles of impact for 2.5, 3 or 3.5 seconds, even after they leave its range. Ice around their feet shows the effect. Pair it with Mortar to keep runners inside the blast.
- **Bramble** (Glasswater) hits every enemy once each time it enters any of the eight surrounding tiles, including diagonals. A straight path along one side gives three hits. Wrap it around a corner for five. Barbs adds 20%, 35% or 50% of base damage per repeat hit on the same enemy, up to four increases.
- **Venom** targets enemies without poison first. Poison lasts 4, 5 or 6 seconds, even outside the tower’s range. Another hit deals the remaining damage immediately and renews the poison.
- **Bloom** makes enemies killed in range explode. The blast radius grows from 1.45 to 1.65 to 1.85 tiles. Each explosion can trigger another beyond the tower’s range.
- **Moonflower** (Emberfen) attacks the enemy closest to the base. Enemies within 3.25 tiles take 20% more damage from allies firing from any distance. Poison, chill and timed Garden effects last 50% longer while enemies stay inside. Only the strongest pollen applies. Place the circle where several towers cover the same path.
- **Reaper** (Emberfen) targets the enemy in range with the least health. At half health or less, enemies take 50%, 75% or 100% extra damage. Place it beside Bloom to start a chain.
- **Thunder** (Hush Lake) strikes the enemy closest to the base, then jumps 2, 3 or 4 times to the nearest enemy it hasn't hit. Each jump can cross up to 2.5 tiles, even to another path or beyond the tower’s range.
- **Flytrap** (Hush Lake) swallows a Cinder mite or Pale runner instantly. It ignores larger enemies. The green bar fills as it digests for 5, 4 or 3 seconds.
- **Hawkeye** (Last Light) hits the farthest enemy on the map. Each tile of straight-line distance adds 10%, 15% or 20% of its base damage. Try a corner far from the entrances.

| Tower | Path A | Path B |
| --- | --- | --- |
| Guard | Volley gives extra shots after kills | Heavy fires more slowly and hits harder, with no extra shots |
| Focus | Surge reaches a higher peak | Memory holds charge for 1–3 seconds between locks |
| Mortar | Crater widens the blast | Barrage fires smaller blasts that land after 0.35 seconds |
| Bramble | Barbs increases damage on repeat hits | Snare slows by 20–40% for one second per hit |
| Venom | With Spores, a dying enemy passes its poison to a nearby enemy | Toxin uses stronger poison on the enemy with the most health |
| Frost | Winter slows enemies more and for longer | Mist slows enemies in a wider area |
| Bloom | Meadow increases the blast radius | Briar deals more damage in a smaller blast |
| Moonflower | Radiance raises the damage bonus to 30–50% | Halo expands the circle and attack range to 3.75–4.75 tiles |
| Reaper | Harvest hits harder at half health or less | Cull gives a smaller damage bonus starting at 70–90% health |
| Thunder | Chain reaches more enemies | Bolt strikes harder and jumps once |
| Flytrap | Hunger digests faster | Vines reaches farther |
| Hawkeye | Horizon rewards distance | Patrol fires faster with a smaller distance bonus |

## Keys

| Key | Action |
| --- | --- |
| Tab, Shift+Tab | Jump between sections in a dialog |
| Arrows, Enter | Move within a section and confirm. In Campaign, use ↑ ↓ for maps and ← → for difficulty. |
| E | Build a Bud on an empty tile or pin the tower under the cursor |
| P, H | Blueprint or heatmap between waves |
| B | Build affordable planned Buds in blueprint mode |
| A, B | Choose a path in the level 2 picker |
| R or U | Choose a tower type for a Bud or upgrade the pinned or hovered tower |
| D, X | Toggle details or sell |
| Space | Start, pause or resume. In Custom Game, start the previewed map. |
| `Shift+.` | Increase game speed up to 4× |
| `Shift+,` | Decrease game speed down to 1× |
| 1, 2, 4 | Set game speed directly to 1×, 2× or 4× |
| A | Toggle automatic waves outside the pickers |
| Z | Undo a planning change |
| W | Inspect waves |
| T | Open or close tower statistics |
| V | Inspect your Garden. In a draft, use 1, 2 or 3 to pick a mutation. |
| M, F | Toggle sound or fullscreen |
| ? | Open help |
| Esc | Back out of a picker or dialog, release a tower or toggle the menu |

While choosing a tower type, these keys take over from the board shortcuts. Press once to preview, then repeat the key or press **Enter** to confirm. Unavailable tower types leave gaps so the others keep their keys.

| | | | |
| --- | --- | --- | --- |
| **1** Guard | **2** Focus | **3** Mortar | **4** Bramble |
| **Q** Venom | **W** Frost | **E** Bloom | **R** Moonflower |
| **A** Reaper | **S** Thunder | **D** Flytrap | **F** Hawkeye |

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

Run `bash test/linux.sh build/Thornkeep` from the repository root to test desktop installation, offline launch and update verification in an isolated home directory. With Cage and wtype installed, append `--wayland` to test an in-game update and restart in a headless Wayland session.

Run `node --test` from the repository root with Node.js 22 for gameplay, interface, update and balance tests. The campaign tests include complete solutions.

- [Enemies](src/enemies.js) defines the ten families, their abilities and the boss rotation.
- [Clearings](src/clearings.js) lists the shared layouts, wave orders and boss families in save order. [Campaign](src/campaign.js) builds the maps and waves and defines tower stats.
- [Campaign modes](src/campaign-modes.js) maps stable mode IDs to Garden rules and creates fresh settings for each run. Both clients share its selection and progress logic. Keep IDs stable across rule changes so scores and restarts stay with the right mode.
- [Planning](src/planning.js) tracks blueprints and scores placement previews for both clients.
- [Garden](src/garden.js) handles mutation offers, interactions and recaps. [Spirits](src/spirits.js) schedules visits and tracks the spread of each territory. Both use the same [combat effects](src/effects.js) as towers.
- [Custom Game](src/custom.js) defines the presets, random maps and custom wave schedules.
- [Simulation](src/game.js) steps at 30 ticks per game second. Reverse flood fill supplies routes for planning and combat. Building during a wave reroutes affected enemies from their current positions.
- [Statistics](src/statistics.js) records each placement’s contribution and prepares the same comparisons for both clients.
- [Controls](src/controls.js) handles tower selection and shortcuts for upgrades and game speed in both clients.
- [Forest](src/forest.js) draws the map, grid and enemies. Both clients interpolate between simulation ticks and read pre-rendered poses from the same [animation sheet](assets/README.md). Linux decodes the three landscapes at startup, caches the board and reuses a copy at the display resolution when it stays unchanged. The browser refreshes foliage and lighting at 20 Hz on a separate canvas while combat follows the display.
- [Linux](native/main.cpp) handles window events, storage, sound, installation and [updates](native/update.sh). The Qt scripting engine runs the [interface](native/desktop.js) and shared game logic. [QPainter](native/brush.h) renders the scene directly.
- The previous browser client remains buildable from source with `node build.mjs` for existing players.
