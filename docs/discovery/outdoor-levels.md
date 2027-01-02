# Outdoor levels (M3)

This page covers how HW2 builds its outdoor maps, and what our compact outdoor zones use. Start zones (beach, escape, desert, town road) and the optional outdoor zone per act are built from it. Read [level-building-assets.md](level-building-assets.md) first for the tilesets and doodads.

Surveyed 2026-12-06: `S/summer_shore/_region.lvl`, `S/aridara/_region.lvl`, `TS/Frozen_summit.lvl`, `A/doodads/cliffs/`, `A/doodads/terrain/`, `A/prefabs/system/randomcave_entrance_*`. The AE generator's `src/generator/world/` builder and `custom/hw2/biomes.ts` are the starting point.

## How the stock maps do it [VERIFIED]

- **Game mode and env.** Every stock region is `WorldGameMode` with `effects/env/outside.env`, which follows the clock (L7). A fixed env such as `_day.env` keeps the sky still (L6). Fixed envs: `_day`, `_morning`, `_evening`, `_night`, `_night_bright`, `_night_twilight`, plus `rain/` and `snow/` variants of each (`snow/_day_snow.env`).
- **Most of a region comes from prefabs** (summer_shore: `coconutpalm.pfb` ×16, `fishpuddle.pfb` ×13, `level_setup.pfb`, houses). The level file itself holds the ground tiles, the hand-placed terrain doodads and a handful of physics shapes.
- **Fences are solid physics shapes**, not walls:

  | Level | Solid shapes (`sensor f`, `shot-through t`, `jam-through t`) | Sensors |
  |---|---|---|
  | summer_shore | 4 `:Physics_Rectangle`, 4 `:Physics_Freeform` | 1 circle |
  | aridara | 3 `:Physics_Freeform`, 1 `:Physics_Circle` | 4 circles |

  A rectangle takes `size` (centred, as for sensors); a freeform takes `points` (an array of vec2) and `decompose 2`. Our level model only writes rectangles and circles, which is enough: the AE coast fence is one solid rectangle per run of tiles.
- **Water blocks nothing.** `tilesets/water_clear.tileset` (8 px, layer -36) has no collision, only `block-dig` and `prio-step-effect`. The stock beach paints, from the bottom up: `beach` everywhere, `water_clear` over the sea, `_splash_*_32/64` foam along the shore, `_____step_water_dummy` for the step sound, and the minimap helpers `____minimap_waterline`/`____minimap_shoreline`. It also hand-places 167 `doodads/terrain/water_coastline.unit` (a wave edge with per-angle scenes) and 68 `wave_ripple.unit`.
- **The stock coasts' palette** (VERIFIED 2026-12-15, tile areas and unit counts in `summer_shore/_region.lvl` and `hammer_island/_region.lvl`): `beach` under everything; grass is `grass_1_default` edged with `grass_1_sparse` (about half its area on hammer_island) and the `_noise_8` tiles, dotted with `grass_1_thin` doodads (1,037 on summer_shore); paths are `stones_river` and `mud_*`, no `desert_cobble`; the cliffs are granite (hammer_island: 101 `s_32`, 4 `_exit_s`), with `bend_32`/`bend_64` pieces to round corners.
- **Cliffs.** aridara rims its mesas with `doodads/cliffs/basalt/` pieces: `s_32` ×35, `bend_64_se(_i)` ×75, `bend_32_se(_i)` ×17, `e_32` ×9, the ramps `s_cap_l_ramp`/`s_cap_r_ramp`, and one `_exit_s` (a cave mouth). Big `rock_cave_dark_cliff` boulders and hundreds of `stone_cave_basalt_small` pebbles dress it.

## Cliff pieces [VERIFIED]

Sets: `basalt`, `granite`, `silt`, `g_b_blend`. Each set's `.unit` files are one line, `%include "doodads/cliffs/<piece>.inc"`, and the `.inc` holds the geometry, so **every set has the same shapes**. AE `granite2` does not exist in HW2.

The shapes match the AE cliffs that the AE world builder places (AE boot checklist #96, in-game in HW1AE). Read from the `.inc` files, on a 16-px grid, anchored at the bottom-left:

| Piece | Sprite | Collision (static, `shoot-through`) |
|---|---|---|
| `s_16`, `s_32` | a 16-px lip at `origin 0 48` and a 32-px face at `origin 0 32` | rect `0 -40 w 40` |
| `n_16`, `n_32` | a 16-px lip | rect `0 -16 w 8` (its top 8 px) |
| `e_16`, `e_32` (and `w_`) | a 16-px-wide lip, one or two rows | rect `8 -h 8 h` (the outer 8 px) |
| `ne`, `nw`, `se`, `sw` | outer corners | polygons |
| `*_i` | inner corners | a triangle |
| `bend_32_*`, `bend_64_*` | rounded corners, 32 or 64 px | — |
| `_exit_s` (also `_exit_n/e/w`) | a cave mouth in a south face | the face's rect minus a 16-px doorway, with sloped jambs |
| `_stairs`, `*_cap_*_ramp` | stairs and ramps up a face | — |

So the AE placement maths (`world/coast.ts`, `ANCHOR_ROWS`) ports unchanged: each piece sits on the land cell at the edge; a south face hangs two rows below its lip. Our grid is already 16 px (`TILE = 16`), as AE's is.

## Cave mouths [VERIFIED]

`A/prefabs/system/randomcave_entrance_basalt_s_setup.pfb` holds a `doodads/cliffs/basalt/_exit_s.unit` next to an `s_32`, a `:Physics_Circle` sensor in the doorway, and an `AllPlayersLevelExit{Areas:[circle], StartID random-instance}` behind a `CheckFlag`. Sets `basalt`, `granite` and `silt`, each facing `n`, `e`, `s` or `w`.

Our outdoor zones put a cave mouth in the south face of a small rock outcrop: a block of raised cells rimmed with cliff pieces on every side, so its top can't be reached, with `_exit_s` in the middle of the south face, a circle sensor in the doorway and a `LevelStart` just in front of it (for arrivals from below). Its top corners are cut in a row at a time (by at most one tile a row, so every edge cell still takes a piece), a few of the biome's clumps stand on top, and an ellipse of land surrounds it, set south to leave room before the face. A plain 10×6 box on a box of land looked odd (hw2cg_62, row Z8).

## Tile layers [VERIFIED]

A higher `layer` draws over a lower one wherever both are painted (`A/tilesets/layers.inc`). So a trail must be on a **higher** layer than the ground under it, or the ground hides it.

> The M1 start road and town plaza painted `stone_cobble` (COBBLESTONE, -226) over `grass_1_default` (-140), so the grass hid the cobbles. Fixed 2026-12-06: `paintWalledArea` keeps the floor out from under its inner tiles (`TileLayers.paint16`'s `except`). Row O10.

| Tileset | Layer | Size |
|---|---|---|
| `water_corrupt`, `water_clear` | -35, -36 | 8 |
| `grass_1..4_sparse` | -44 … -50 | |
| `moss` | -54 | 16 |
| `beach_spots` | -58 | |
| `leaf_dry`, `leaf_dry_highland` | -65, -67 | 16 |
| `stones_granite`, `stones_basalt`, `stones_silt`, `stones_river` | -68, -70, -71, -72 | 32 |
| `coniferneedle` | -73 | 16 |
| `snow` | -75 | 32 |
| `desert_grain`, `desert_waves`, `desert_fine`, `desert_rough`, `desert_cobble` | -122, -123, -125, -127, -128 | 16, 32, 32, 32, 32 |
| `grass_1_default`, `grass_2_default`, `grass_3_default` | -140, -148, -156 | 32 |
| `mud_1` … `mud_7` | -171 … -189 | 32 |
| `stone_cobble` (COBBLESTONE) | -226 | 32 |
| `beach` | -241 | 32 |

## Scatter [VERIFIED]

Solid radius in 16-px tiles (half the collision box, rounded up), measured with AE `scripts/dev/hw2-scatter-survey.mjs` on build 137:

- **Solid:** `tree_fir` 2, `bush_rough` 2, `log` 2, `rock_silt_cliff` 2, `rock_cave_dark(_cliff)` 2, `castle_debris_pile_rock` 2; `tree_palm`, `tree_pine`, `tree_ash`, `tree_oak_red`, `tree_oak_shadowed`, `tree_oak_apple`, `bush_trimmed`, `rock_silt_cliff_small`, `rock_snow_cliff`, `rock_cave_small`, `stalagmite_*`, `tree_*_stump` 1.
- **Cover** (no collision): grasses, flowers, `fern`, `moss_bits`, `skulls`, `petal`, `beach_shells`, `beach_stars`, `beach_holes_small`, `stone_*_small`, `stone_silt`, `desert_peak`, `glass_debris`, `plank_burried(_small)`.
- **Dunes** (`dune_small_*` 11–14, `dune_medium_*` 23–30, `dune_large_1` 53) are landforms, not props. Their boxes are too big for scatter.

## Our build

- **Shape.** The zone is the AE island: a noise-and-falloff land mask, cleaned until a cliff piece fits every edge cell (`world/island.ts`). The land is raised, rimmed with cliff pieces. Below it, the biome's low ground (the sea, sand, snow) is fenced with solid, invisible rectangles one tile out (`world/coast.ts`).
- **The way through.** A neck of land runs off the map edge at the far end with the trail on it, and the exit sensor sits across it. Arrivals come in at the other end: a beach, a neck, or a cave mouth. One trail joins them (`world/paths.ts`, a Dijkstra over noise), two tiles wide, kept clear of solid scatter.
- **Coast.** On a beach the sand runs into the water with no cliff: `water_clear` over `beach`, `_splash_medium_32` foam on the first water row, and the fence on that row too. Three rows out felt like walking on water (O4). The water also draws its edge over the last strip of land, so standing at any shore looks a little like standing in the water (O2).
- **Scatter** (`world/scatter.ts`): solid clumps off the trail, cover anywhere, a flood fill to prove the exit can still be reached. **Only props a stock level or prefab places** (a test checks): `tree_oak_shadowed`, which nothing in stock uses, drew as a pink silhouette (O5). Low ground that isn't water gets `lowScatter` rocks from the third row out, so the fence doesn't feel like an invisible wall (O1, the desert).
- **Biomes:**

  | Biome | Ground (patches) | Trail | Low ground | Cliffs | Env |
  |---|---|---|---|---|---|
  | Coast | `beach`, `grass_1_default` edged with `grass_1_sparse` (`beach_spots`, `beach_noise_8`) | `stones_river` | `water_clear` | granite | `_day` |
  | Highlands | `grass_2_default`, `grass_3_default` (`grass_2_sparse`, `leaf_dry_highland`) | `desert_cobble` | `water_clear` | granite | `_day` |
  | Woods | `mud_2`, `mud_1` (`moss`, `coniferneedle`) | `stones_river` | `water_corrupt` | basalt | `_night_bright` |
  | Desert | `desert_rough` (`desert_waves`, `desert_grain`) | `stones_basalt` | `desert_fine` | basalt | `_day` |
  | Snow | `snow` (`coniferneedle`, `stones_granite`) | `stones_river` | `water_clear` | granite | `snow/_day_snow` |

  Every trail, patch and second ground is on a higher layer than the ground (VERIFIED by a test against `layers.inc`). How the desert and snow look is new (O3).

## Zone sizes

`zoneSize`: `small` is the original zone, byte for byte. The others are ASSUMED in play (rows F1–F3).

| Size | Tiles | Bends | Packs on the trail | Sites wanted (fewest) |
|---|---|---|---|---|
| `small` | 60×84 | 2 | ×1 | none |
| `medium` | 88×116 | 3 | ×1.5 | 3 (2) |
| `large` | 116×148 | 4 | ×2.25 | 6 (4) |

- A site (`outdoor/sites.ts`) sits at least 8 tiles off the main trail, at the end of its own side trail, with one chest of the act's tier and one enemy pack. The generator proves every chest reachable on foot.
- **Plateau stairs [VERIFIED]:** `doodads/cliffs/<set>/_stairs.unit` takes the place of an `s_32` in a south face (same anchor, with `s_16`/`s_32` on either side in `hammer_island/_region.lvl`). Its collision leaves a gap of 16 px. 24 stock uses in granite, 7 in silt, only 2 in basalt.
- **Chests [VERIFIED]:** `items/misc/chest_<tier>_<quality>.unit` placed as plain units, as stock levels do (54 uses). No stock level places the master uncommon or rare ones; they come from the same prefab family.
- The main trail is one tile wider than a side trail, and the way-forward marker shows from anywhere (by default a waypoint hides beyond 550 px).

## Open zones

The option `openWorld` (DESIGN.md, Open world). The layout is in `outdoor/open.ts`, the guidance in `addSearch` (`levels/common.ts`). ASSUMED in play (rows F56–F60).

| Size | Tiles | Land, against the guided zone | Packs | Landmarks wanted (fewest) | Crags | Marker after |
|---|---|---|---|---|---|---|
| `small` | 84×84 | about 1.4× | ×1.25 | 3 (2) | 3 | 120 s |
| `medium` | 108×104 | about the same | ×1.75 | 4 (3) | 5 | 150 s |
| `large` | 136×128 | about the same | ×2.5 | 6 (4) | 7 | 180 s |

- A clear corridor from the arrival to the way down and to every landmark is kept free of props but not painted, so nothing can grow across it. Only a worn patch of trail shows round each.
- **The minimap [VERIFIED]:** the game uncovers 250 px round every player as they walk (`OverlayModule.as`). The way counts as found within 240 px.
- **A waypoint added twice shows twice [VERIFIED]** (`WaypointAdd.as` makes a new one every time), so every way to show the marker goes through a `CheckFlag` on the run flag `<id>_act<n>_way`.
- **Long delays:** a link's delay is in ms. The longest in the official levels is 120,000 (`maze_cursed.lvl`, `ScriptLink` to `ScriptLink`, as ours). No stock level has one of 150 or 180 seconds.
- No official level places a `WaypointAdd`; ours have worked in play since M1.

## Open questions (the outdoor probe)

The probe `hw2cg_probe_outdoor` is built by the generator's own code, as the boss probe is. Its rows are O1–O9 in [../VERIFICATION.md](../VERIFICATION.md):

- O1: solid rectangles block players and enemies, and let shots through. **IN-GAME ✅** (2026-12-14).
- O2: cliff rims render as an edge and block at the expected line, with AE's anchors. **IN-GAME ✅** (2026-12-14).
- O3: each biome's layers read well; the trail is visible. **IN-GAME ✅** (2026-12-14).
- O4: the beach shoreline: sand into water, foam, fence.
- O5: scatter density and collision; the trail stays clear.
- The desert start's **oasis** (2026-12-15): aridara has no water, so it is built from the stock coasts' pieces: `water_clear` over the sand in an ellipse, `_splash_less_32` on its first row, `_____step_water_dummy` under it, a two-tile ring of `grass_1_sparse` (`grass_1_default`, layer -140, would draw under the desert grounds at -125/-127), palms on the ring's outer row and reeds inside. Water blocks nothing, so the pool is fenced past its first row, as the beach (O4). ASSUMED until row Z10.
- O6: a cave mouth in an outcrop works as an exit, and as an arrival. **IN-GAME ✅** (2026-12-14).
- O7: each biome's env (`_day`, `_night_bright`, `snow/_day_snow`).
- O8: the minimap reveal shows the island, cliffs and water.
- O9: a `WorldGameMode` zone with `PlaceEnemies` places its packs (as on the start road, M2).
- O10 (any campaign build): the town plaza and start road now show their cobbles.
