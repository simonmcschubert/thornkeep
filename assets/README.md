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
