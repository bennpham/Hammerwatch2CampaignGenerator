# Assets for building our own levels

The user chose **our own compact levels** over the official overworld maps. This page lists what HW2 gives us to build them with. The generator's asset scanner, ported from the archived project, will snapshot all of it. Every emitted path must exist in that snapshot.

## Tilesets by biome (`A/tilesets/*.tileset`) [VERIFIED]

Most are 32 px; check `<tileset size>`. `prison_tiles` is 16 px.

| Biome | Ground and paths |
|---|---|
| Beach / coast | `beach`, `beach_grain`, `beach_noise_8`, `beach_spots`, `water_clear`, `_splash_*` |
| Desert | `desert_fine`, `desert_grain`, `desert_rough`, `desert_waves`, `desert_cobble` (a good trail) |
| Grassland / highland | `grass_1..4_default`, `*_sparse`, `*_grain`, `*_noise_8`, `leaf_dry`, `leaf_dry_highland`, `moss` |
| Woods / swamp | `mud_1..7`, `coniferneedle`, `moss`, `stones_river`, `water_corrupt` |
| Snow | `snow` (+ env `snow/_day_snow.env`) |
| Cave | `cave_light`, `cave_light_grain`, `cave_light_stone`, `cave_dark`, `cave_dark_stone` |
| Prison / dungeon | `prison_tiles` (16), `prison_dirt`, `prison_grass_sparse`, `bricks`, `brick_*_8` |
| Crypt | `crypt_*`, `ethereal_crypt_*` |
| Castle / temple | `marble_1..3`, `jade*`, `church_ground`, `superbia_tower_32_*`, `stone_1_*`, `obsidian*` |
| Town | `stone_cobble`, `wood_*` |
| Minimap helpers | `____minimap_*` (blocked, road, shoreline, …) |

**Layering** (`A/tilesets/layers.inc`): a higher `layer` draws over a lower one. The AE generator's `src/generator/custom/hw2/biomes.ts` already records the values and three working HW2 biomes:

| Biome | Tilesets (layer) | Env | Scatter |
|---|---|---|---|
| **Highlands** | `grass_2_default` (-148), `grass_3_default` (-156), patches `grass_2_sparse` (-46) and `leaf_dry_highland` (-67), trail `desert_cobble` (-128), water `water_clear` (-36) | `_day` | Oaks, ash, bushes; grasses and flowers |
| **Coast** | `beach` (-241), `grass_1_default` (-140), patches `beach_spots` (-58) and `beach_noise_8` (-120), trail `desert_cobble` | `_day` | Palms, silt rocks; shells, starfish, reeds |
| **Night woods** | `mud_2` (-174), `mud_1` (-171), `moss` (-54), `coniferneedle` (-73), trail `stones_river` (-72), water `water_corrupt` (-35) | `_night_bright` | Fir, pine; fern, skulls |

A **desert** biome (`desert_*` + `doodads/terrain` cacti and rocks) and a **snow** biome still need defining.

## Prefab pieces [VERIFIED]

- **`A/prefabs/__levels/theme_<theme>/`** for the themes `cave_dark`, `cave_light`, `crypt`, `granite`, `grassland`, `hideout`, `highland`, `maze`, `obsidian`, `prison`, `roughland`, `sewer`, `silt`, `spidercave`, `stone_1`, `superbia`, `thievestower`:
  - pieces `flat_128/256`, `lane_h|v_*`, `crn_*_256`, `x_256/512*`, `wall_*_256`, `divider_*`, `secret_small_*`, `storage_small_*`, `exit_<dir>_<up|dn>`, `dst_*`, `__randomcave_*_exit_*`;
  - each holds real tiles, walls and lights; `*_system.pfb` picks a variant;
  - `__base/__all_<piece>.pfb` swaps the theme on `GlobalEventTrigger theme_<x>`.
<a id="looks-for-our-own-floors"></a>
- **Looks for our own floors** [VERIFIED by a scan, 2026-12-31]. The random rooms use 41 different `__base` placeholders. Each has one `GlobalEventTrigger theme_<x>` per look it exists in:

  | Look | Placeholders | Missing |
  |---|---|---|
  | `cave_light`, `cave_dark` | 41 | nothing |
  | `prison`, `crypt`, `sewer` | 37 | the four round cave corners (`_cave_crn_*`) |
  | `hideout` | 36 | the deeper exits |
  | `spidercave` | 33 | the deeper exits, storage rooms |
  | `thievestower`, `superbia` | 33 | the deeper exits, round corners |
  | `obsidian` | 7 | most |
  | the others | 0–2 | not made for this |

  - Stock levels that use them: `crypt_1/2/4`, `sewer_1/2`, `hideout`, `spidercave`, `floor_*` of the thieves' tower, `superbia_1–4`. No stock level fires `theme_crypt` or `theme_sewer` on a random room.
  - A random room is **not** only placeholders: the walls, floor tiles and props between them are its own look's (`prison_tiles`, `doodads/walls/prison/…`). Another look's event would give a patchwork.
  - **What we do instead** (`levels/builtFloor.ts`): our own ground plan with the look's walls, tiles and props.
  - **Doors of a wall set** [VERIFIED in `crypt_1.lvl`]: `doodads/walls/<set>/_exit_n.unit` and `_exit_s.unit`, four tiles wide, start scenes `up` and `dn`. The doorway is the two middle tiles; the sensor (32×16) sits at (32, 8) from the unit and the `LevelStart` in front of it. None in `corrupted`, `pyramid_inside` and `hedge_corrupt`.
  - **Closets** [VERIFIED in `dst_v_system.pfb`, `secret_small_*_system.pfb`]: one tile of `_secret_dst_v.unit` in a west or east wall. `UnitDestroyedTrigger` on it, then `GlobalEventRanged spawn_hidden_room_reward` near `prefabs/loot/special_treasure_hidden_room.pfb`.
- **Region segments** for outdoor regions: `region_his/segment_1..3[a-d].pfb` (Hammer Island) and `region_ffl/` (Fallowfields).
- **Level-specific sets:** `level_bb_hollows`, `level_ffl_crypt`, `level_his_hideout`, `level_his_spidercave`, `level_his_wolfcave`, `level_maze`, `level_spire`, `his_cellar`, `ffl_sewers`.
- **Random-cave rooms:** `A/levels/_random/{cave_light,cave_dark,cave_silt,prison}/` (see [levels-and-linking.md](levels-and-linking.md#the-games-random-caves-dungeon-floors-verified-structure)).
- **System prefabs** (`A/prefabs/system/`):
  - `level_setup.pfb`, `randomcave_exit_setup.pfb`;
  - `randomcave_entrance_{basalt,granite,silt}_{n,e,s,w}_setup.pfb`, `randomcave_entrance_hole_rope.pfb` (cave entrances for outdoor levels);
  - `random_exits_setup.pfb`, `crystal_setup.pfb`, `maps_setup.pfb`, `distance_check_*`.

## Doodads worth knowing [VERIFIED paths]

| Use | Paths |
|---|---|
| Exits | `doodads/generic/exit_hole.unit` (scene `hole_rope`; walkable, IN-GAME), `portal_stairs.unit`, `map_device_portal.unit`, `portal_wall.unit` |
| Waystones and landmarks | `doodads/generic/obelisk.unit` (scenes `off`/`on`), `obelisk_plattform.unit`, `teleport_beacon.unit`, `statue_angel.unit`, `statue_armor.unit`, `statue_atlas.unit` |
| Town | `doodads/generic/well.unit`, `counter_wood.unit` (scene `h_open`), `tent_shaman.unit`, `campfire.unit` (unlit by default, IN-GAME 2026-12-31; lit with start scene `on`, as in `prefabs/misc/sild_makeshift.pfb`), `smith_anvil.unit`, `cauldron.unit`, `doodads/fallowfields/fountain.unit`, `doodads/furniture/workbench.unit`, lamps, `prefabs/houses/tavern_1..4.pfb`. Note: AE's `outlook_fountain` and `deco_vendor_cart` **do not exist in HW2**. |
| Signs | `doodads/signs/sign_generic.unit`, `sign_pole.unit`, `sign_potion.unit`, `sign_symbol.unit`, `sign_posters.unit` |
| Walls | `doodads/walls/<set>/…` (placed by the ported `walls.ts`); the town hedge is `hedge_trimmed` |

## Start-zone candidates

| Start | Stock reference to study | Our build |
|---|---|---|
| **Town** | `S/levels/hammer_island/_region.lvl` @ `birth_haarts_landing` | Compact town level, the hub |
| **Shipwreck beach** | `S/levels/summer_shore/_region.lvl` @ `boat`, Hammer Island @ `boat` | Coast biome; wreck doodads on the shore; a trail to town |
| **Cave or prison escape** | `S/levels/hammer_island/prison_hw.lvl` (the official start, with the intro slideshow) | A short prison or cave floor leading out to the surface, then to town |
| **Desert** | `S/levels/aridara/_region.lvl` @ `lz`, `pyramid-outside` | Desert biome; an oasis; a trail to town |

All four should be **small, with a single trail** to the town or the first objective, an intro announcement, and an arrow.
