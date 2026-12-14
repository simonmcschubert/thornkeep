# The Last Moth artwork

The built-in ImageGen tool generated the original clearing and four-by-four sprite atlas from the tower-filled planning scene. The menu keeps the original clearing. During play the game draws the burrows from the atlas and the nest separately on an empty field. Both new images used the original clearing as their reference.

## [Playing field](field.webp)

```text
Use case: precise-object-edit. Edit the supplied Thornkeep background into a clean, empty, wide 16:9 forest clearing for a tower-defense game. REMOVE the entire ivory moth, golden eggs and their light in the upper right, AND remove the whole burrow with glowing eyes at lower left. Inpaint with natural dark roots, moss and ferns. Keep the same crisp painterly nocturnal forest, camera, scale, cool moonlight, luminous blue mushrooms and fine wet detail along the perimeter. The entire middle 78% of width and 68% of height, including all four corners of that central rectangle, needs to be contiguous, quiet dark emerald moss with fine texture. No visible boundary around that rectangle. Keep tree roots and plants to the outermost edges, no high-contrast elements in the middle. No structures, creatures, holes, eggs, grid, markings, text or UI.
```

## [Nest](nest.webp)

The transparent sprite ships at 450 × 300 pixels.

```text
Use case: background-extraction. Extract just the ivory moon moth sheltering its golden clutch of eggs in the upper right of the supplied Thornkeep painting. Make one isolated game sprite on a truly transparent background. Recreate the complete moth including both wingtips fully in frame. Keep the original graceful wide wings, delicate ivory and pale sage wing veins, golden antennae, downward facing pose and warm luminous golden eggs nestled together in a tiny dark moss and twig nest directly beneath her. The eggs must be visible and bright. Match the crisp hand-painted moonlit fantasy forest style, readable at a small size. Compact landscape composition, centered entire subject filling most of the canvas with clear transparent padding on all sides. No surrounding forest or floor, no shadow plane, no UI, lettering or other objects.
```

## [Clearing](clearing.webp)

```text
Use case: precise-object-edit. Make a clean EMPTY background plate from this exact planning view for the actual game. REMOVE ALL 16 small remaining defensive towers in the middle: delete the upper vertical row of five thorn plants, the horizontal row of five plant towers, and the lower vertical row of six plants. Delete all their thorns, ornaments and cast shadows, as well as the two small obstacles on the moss (dead branch at upper left, rock in lower right). Seamlessly inpaint everything with more of the same low-key dark emerald moss in the clearing. Keep the SAME ivory moth and golden eggs on the upper RIGHT, EXACT camera and wide 16:9 crop, same small entrance with two amber eyes at lower LEFT, same dark forest cliffs, shafts of moonlight, blue fungi, wet ferns and roots along outer perimeter. The playable middle should be a large contiguous open clearing of QUIET, fine dark moss, uniformly clear from left to right with a few soft cool highlights and just a few natural muted variations, same exact lighting and mood. No new elements, no grid, absolutely no towers, enemies, markers, UI or writing. This is purely the landscape. Preserve crisp original detail.
```

## [Grove sprites](grove.webp)

```text
Original game sprite sheet with transparent alpha background, square canvas 1:1, STRICTLY 4 columns by 4 rows, sixteen separate isolated game pieces, no backdrop. Use the reference for the plant forms, rendering, scale and light only. No scene. These are individually usable game assets for the moonlit dark forest. Each object entirely isolated in its own exact 1/4 by 1/4 square cell, centered at x=12.5%,37.5%,62.5%,87.5%, y=12.5%,37.5%,62.5%,87.5%. Give every object generous transparent padding all around. Nothing touches a cell boundary. Crisp tactile dimensional shapes from slightly above, moody yet bright readable edges, AAA game art, moonlight highlights, realistic botanical detail. Short squat thorn structures with intricate twisted footings, luminous tips. No flat tile bases, no UI, no lettering, no extra objects, no gridlines or cast shadows.
Row ONE left to right: (1) basic dark woody roots with ONE pointed pearly closed bud, (2) stronger guard plant with THREE large ivory spear buds, (3) branched black thorns holding a single luminous GOLD oval gem, (4) wide deep red OPEN CUP carnivorous pitcher with gold rim.
Row TWO left to right: (1) tall sapphire blade prism in thorn arms, (2) luminous LIME GREEN dripping venom pods hanging from black curved stalk, (3) eight-point frost flower carved from ice blue crystals, (4) vivid lush pink magnolia flower in full bloom on short stump.
Row THREE left to right: (1) two concentric vertical golden rings around a floating radiant white star, rooted in bark, (2) small mossy jagged dark grey rock outcrop with green leaves, (3) tiny circular blue forest pond with stone rim, (4) gnarled root arch like a dark cave entrance with red eyes glowing inside.
Row FOUR: four DIFFERENT dangerous forest beasts in side profile FACE RIGHT so they can be used as moving sprites. Complete legs, no ground shadows. (1) small spiky ember-red insect with a plump red abdomen and sharp black legs, (2) slender ghostly ivory white running wolf with red eyes, (3) powerful dark stag with red glowing antlers, (4) massive armored black stag beetle with huge horns and orange fissures. Same detail and scale, all 16 cells filled. TRANSPARENT between and behind all sprites.
```

## [Additional tower sprites](towers.webp)

OpenAI ImageGen used the Grove sprites as a style reference. The second sheet ships at 640 × 640 pixels with transparent backgrounds.

```text
Create a companion sprite sheet to the reference. Square canvas, strictly TWO columns and TWO rows with FOUR new isolated fantasy plant towers on a truly transparent background. Match the reference's first two rows in painterly realism, viewing angle, gnarled dark wood and mossy roots, moonlight and luminous highlights. Center them at (25%,25%), (75%,25%), (25%,75%), (75%,75%). Each fully contained in its own quadrant, equal scale, filling about 86% of cell height including the roots. Leave a transparent gutter at the center both vertically and horizontally. Distinct simple silhouettes readable at tiny size.
Top left Reaper is a curling dark stem crowned with one great luminous purple crescent-shaped petal like a sickle moon above a cluster of violet leaves. Top right Thunder is a pair of tall forked twisted roots with vivid cyan-white jagged lightning arcing between them and a bright electric orb. Bottom left Flytrap is a single open lime green Venus flytrap with a scarlet interior and ivory interlocking spines, jaws turned slightly right. Bottom right Hawkeye is an enormous glowing amber hawk eye, vertical pupil, framed by two swept copper feather-like leaves like raised wings. All four are rooted plants. No characters, no text, no lines, no borders, no terrain, no floor or cast shadows.
```

## [Enemy sprites](enemies.webp)

The built-in OpenAI ImageGen tool extracted six regular enemies and ten bosses from the illustrated family sheet. The transparent atlas ships at 1024 × 1024 pixels. The first four regular enemies still use the Grove sprites.

```text
Use case: background-extraction. Convert the provided bestiary sheet into a production game sprite sheet with a completely TRANSPARENT alpha background. Preserve all sixteen colorful detailed fantasy creature illustrations, unchanged in content and order. Remove the entire ivory background to transparency including the gaps in the legs. Each of the 16 separate sprites must be fully contained at the exact center of its own cell on an evenly spaced four-column, four-row grid. Centers 12.5%, 37.5%, 62.5%, 87.5% both axes. Scale each to occupy no more than 84% of its cell and leave transparent gutters around every animal. Keep the same handpainted, dimensional shading, clean strong silhouettes and bright highlights readable at small scale on a dark forest floor. No background, no writing, no tiles or borders, no shadows, no glow spill. All facing right, exactly as pictured. Square 1:1 image.
```

## [Boss upgrades](boss-levels.webp)

The ten level 1 bosses use [the original sheet](enemies.webp). Campaign and Custom Game share a separate transparent 1280 × 1024 WebP for the 20 upgraded bosses.

Read the sheet left to right in 256 × 256 cells. The first two rows hold level 2 (sprites 36–45) and the last two hold level 3 (sprites 46–55). Each pair follows the [boss rotation](../src/enemies.js).

Health bonuses are relative to level 1 on the same wave. They apply to each boss segment and leave escorts and summons unchanged.

| Level 1 | Level 2 (+15% health) | Level 3 (+30% health) | Ability across levels |
| --- | --- | --- | --- |
| Ember chain | Cinder spine | Inferno chain | 6 → 7 → 8 segments |
| Moonchaser | Frostfang | Eclipse wolf | Sprint bonus of 40% → 55% → 70% |
| Hive Queen | Amber Queen | Sun Empress | Hatches 24 → 30 → 36 glowflies |
| Old Hart | Autumn Hart | Sunfire Hart | Blocks 50% → 60% → 70% of damage to nearby runners |
| Marsh king | Lotus king | Marsh titan | Leaps at 4× → 4.5× → 5× speed |
| Silk Matriarch | Thornweaver | Veilweaver | Mites move 45% → 60% → 75% faster on silk |
| Mist vixen | Tide vixen | Aurora vixen | Casts 2 → 3 → 4 decoys per bend |
| Grove elder | Bloom elder | Everroot | Heals 4% → 6% → 8% per second while rooted |
| Geode king | Shard king | Geode titan | Regrows 3 → 4 → 5 crystals per bend |
| Crown eater | Crown breaker | Kingsbane | Releases 4 → 6 → 8 mites |

<details>
<summary>Built-in OpenAI ImageGen prompts</summary>

Each reference repeated the original sprites in two rows. All three sheets used this opening prompt with transparency enabled.

```text
Use case: stylized-concept. Edit the attached Thornkeep boss atlas. It shows the SAME level 1 animals twice as a placement template. Paint two NEW more powerful evolutions of each creature, only those upgrades. Keep its species, posture, direction, distinctive colors and visual identity, in the SAME columns as the reference. The UPPER ROW must be a visibly upgraded level 2, the LOWER ROW a spectacular final level 3 that develops the level 2 feature into a striking new silhouette even at 80 pixels. Make the differences bold and anatomical. No generic accessories. Match the reference: beautifully detailed hand-painted 2.5D high fantasy game miniatures for a dark mossy forest. Rich luminous colors inside crisp dark contours, sculpted depth, bright highlights from top left, strong large shapes, clean edges, no noise. All creatures side view facing RIGHT.
Layout: exactly TWO separate evenly spaced rows, CENTERS at 25% and 75% of canvas height. Each sprite fits within 84% of its own invisible square, full body and extremities including feet. Even sizing. Wide completely transparent gutters between animals in both directions. Genuine transparent alpha background including gaps between limbs. NO scenery, base, floor, shadows, text, letters, labels, borders, boxes, grids, frames, bells, jewelry, people or floating particles. Keep glow sharply contained within silhouettes.
```

Each sheet appended one of the following prompts.

```text
Wide 2:1 atlas, FOUR columns centered at 12.5%, 37.5%, 62.5%, 87.5%. Exactly EIGHT separate creatures. From left to right:
1. Ember chain, horizontal lava centipede. Upper: rows of hooked red obsidian spines rise along its glossy rounded black-red plates, hotter orange seams. Lower: every segment erupts into a tall sharply defined swept-back flame fin with a yellow-white molten heart and a dark volcanic shell.
2. Moonchaser, running white arctic wolf. Upper: a great collar of oversize teal ice blades sweeps back around its neck and over powerful shoulders. Lower: an enormous crescent of glacial blades frames the white face and forms a dramatic spiky mane, with midnight blue shadows and radiant cyan cores, long windswept ivory tail.
3. Hive Queen, honey bee with glowing honeycomb abdomen. Upper: a second pair of broad amber-veined wings and an amber chitin crest. Lower: majestic sprawling stained-glass fan of four golden honeycomb wings with glowing white tips, a bold sun-shaped head crest and bright swollen amber abdomen. No flowers.
4. Old Hart, walking elk with a tree for antlers. Upper: exposed forked pale wood antlers extend high out of a rust-red canopy, bark shoulder plates. Lower: towering thick golden branched antlers spread above a deep crimson tree canopy lit by the veins of a golden sun, massive dark bark body with glowing golden fissures.
```

```text
Landscape 3:2 atlas. THREE columns centered at 16.7%, 50%, 83.3%. Exactly SIX separate creatures. Left to right:
1. Marsh king, a squat jade toad with a turquoise throat. Upper: large orange water lily blooms among broad golden lotus pads on its head and back, muscular hind legs and bright gold cheek. Lower: massive deep teal toad, gigantic fiery orange and coral lotus with golden heart emerges from layered lily pads high on its back. Glowing cyan ribbed throat expands forward. Keep head visible, squat and powerful.
2. Silk Matriarch, violet spider with glowing rose abdomen dressed in fine silk. Upper: dark thorny purple chitin and two open rose-pink flowers on her abdomen, pearl white web netting. Lower: several long, arching, black-violet thorns grow out from her back like a ribcage with a large, very visible fan of snowy white scalloped spiderweb stretched between them like a sail, bright magenta heart within. Eight clean angular legs.
3. Mist vixen, long-legged slim blue fox. Upper: three distinctly separated thick curved tails fan up and back from her rump, each a sapphire plume with brilliant turquoise and white tip, deep blue body. Lower: dramatic huge spread fan of SEVEN long distinct curling tails with negative space between their tips rising high and sweeping back from the rump, graduated from indigo to electric violet to silvery white flame tips. Bright icy chest ruff. Keep the pointed ears, face and four graceful running legs clearly visible.
```

```text
Landscape 3:2 atlas. THREE columns centered at 16.7%, 50%, 83.3%. Exactly SIX separate creatures. Left to right:
1. Grove elder, snail with an enormous bronze spiral shell and a living tree. Upper: a thick root braces the shell and a windswept tree in pale pink blossom grows from it. Lower: a towering sacred bonsai with multiple shelves of brilliant pink cherry blossoms, glowing gold sap, an ancient gnarled trunk with thick braided roots wrapped around an exposed shiny golden spiral. Still very obviously a right-facing snail with eyestalks.
2. Geode king, armored blue crab with purple crystal cluster on its back. Upper: purple quartz blades also grow from the backs of its two new, oversized cobalt pincers. Lower: enormous curved amethyst geode claws framing face, with a huge cathedral of tall, clear, faceted indigo crystal spears with radiant lilac cores and sharp white tips growing from its back, dark blue armor, cyan eyes.
3. Crown eater, stag beetle with dark shell, ruby red eggs and gold horn. Upper: two large upward-curving gilded antler mandibles with forked tips, chunky obsidian and red chitin plates protecting the ruby eggs on its back. Lower: colossal branching gold-edged black stag beetle mandibles form a jagged open crown shape ahead of its head, ruby-red flared spiky armored wing cases open on its back to reveal an incandescent scarlet core. Keep a beetle with six jointed insect legs and a red eye.
```

A final pass removed the haze around the toad, spider and fox before packing the atlas.

```text
Use case: background-extraction. Request: extract the SIX existing game sprites in this sheet exactly, as individual sharp clean cutouts with NO colored haze anywhere. Remove the entire hazy colored background including the faint luminous cloud around each animal. REPLACE it with absolute ZERO ALPHA 100% TRANSPARENCY up to each animal's sharp outline. Very important, all 6 distinct silhouettes must be individually usable on a DARK forest background. No fog, no shadows, no bloom, no surrounding colored light, no aura. Complete transparency in the gaps between legs and between the tips of the fox tails. Preserve every hair, leaf, thin leg, bright firelight inside and the intricate white silk wings between the spider spines. Keep exactly the supplied characters, colors, shapes, textures, face, pose, level differences, arrangement, details, and size relationship. Top row: lotus toad, flower spider, ice-blue three-tailed fox. Bottom: giant-lotus toad, spider with fan of webs, many-tailed violet fox. Each remains inside its same respective cell of a 3 columns × 2 rows grid with slightly more padding of transparent space around each sprite. 3:2 landscape. No writing or grids, no ground or scenery, no bells.
```

</details>

## Forest spirits (spirits.webp)

The built-in ImageGen tool generated the transparent sheet from this prompt. It ships at 640 × 640 pixels.

```text
One square transparent sprite atlas for Thornkeep, an original moonlit woodland tower defense game. EXACTLY two equal rows of two equal columns, four isolated floating forest spirits on transparent alpha, centered precisely at (25%,25%), (75%,25%), (25%,75%), (75%,75%) of the whole square. Each fills 78 percent of its cell with generous completely clear gutter and outer margin, no overlap. Front facing magical little creatures, painterly storybook realism, exquisite hand painted highlights with a pale luminous rim and dark contrasting outlines for a deep forest background, very clear silhouettes readable at tiny size. Upper left Grave Robber, mysterious small floating raccoon in teal hood with a white leaf mask, two glowing eyes and a large square glass lantern of amber soul light. Upper right Dream Bat, lavender fluffy bat with starry purple wings folded like a cape, closed eyes and pale crescent marking on forehead. Lower left Hungry Mushroom, plump curious floating orange red toadstool spirit with bright ivory spots, open round hungry mouth on cream stem, tiny leaf arms. Lower right Moon Weaver, a small magical silvery pale blue spider with eight elegant curved legs holding a fine circular silver silk web and a silver moon marking. No bells anywhere. No bases, backgrounds, roots, ground, frames, shadows, text or UI.
```

## Mutation icons (mutations.webp)

The built-in ImageGen tool generated the transparent sheet from this prompt. It ships at 576 × 576 pixels.

```text
One square transparent sprite sheet for a fantasy woodland game. STRICT 3x3 grid of NINE separate magic spell icons. Cells of equal size in three rows of three. Center each at 16.7%,50%,83.3% on both axes with lots of transparent padding around each symbol. Each silhouette fits inside 80 percent of its cell. No frames. Handsome high contrast painterly fantasy game inventory icons, jewel colors bright ivory highlights, deep shaded outlines, simple unmistakable shapes readable at 24px against a dark background. FIRST ROW left to right: (1) brilliant golden crescent moon (2) a friendly translucent turquoise ghost wisp with two eyes (3) a wreath of tiny lavender flowers with an open center. SECOND ROW left to right: (4) a large blood red ruby teardrop (5) ornate teal oval mirror with silver rim and reflection streak (6) fiery orange flame. THIRD ROW left to right: (7) curved emerald briar stem with sharp triangular ivory thorns (8) vivid sky blue lightning bolt (9) pale spectral purple skull crowned with a small gold star. No bells, letters, text, interface, numbers, glow cloud, grid lines, ground, borders, background or cast shadows. Nine isolated items with genuine alpha transparency.
```
