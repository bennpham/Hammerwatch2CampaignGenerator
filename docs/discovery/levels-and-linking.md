# Levels and linking

## The level file (.lvl / .pfb) [VERIFIED]

Levels are plain-text SVAL XML: tab-indented, LF line endings, booleans written `t`/`f`. A prefab (`.pfb`) has the same structure without `game-mode`. The root keys, in order:

| Key | Content |
|---|---|
| `game-mode` dict | `Class`, `DefaultRegion`, and optionally `AllowSave`, `SlideShow`, `WorldMap`, `ShowPosOnWorldMap`, `WMWorldPos*`/`WMMapPos*` (see below). |
| `version` | int, `1`. |
| `lighting` dict | `environment` = `effects/env/<x>.env`. |
| `tiles` | Array of 512-px chunks: `{vec2 pos, datasets:[{tileset, bytes data-rle, optional bytes color-data}]}`. |
| `units` | Dict of arrays keyed by asset path, or a physics pseudo-type (`:Physics_Rectangle`, `:Physics_Circle`, `:Physics_Freeform`), or a light png. An entry is a bare `vec2, int id` pair, or `array[vec2, int id, dict state]` when it has per-instance state. |
| `statics` (optional) | Path → positions; units with no id. |
| `scripts` | Array of world-script nodes (see below). |
| `prefabs` | Alternating `string path`, `vec3 pos`. |

**Game mode `Class`:**

| Class | Count in the official campaign | Notes |
|---|---|---|
| `WorldGameMode` | 7 | Outdoor regions. |
| `DungeonGameMode` | 89 | Indoors, line of sight. `m_indoors = true; m_lineOfSight = true` (`A/scripts/GameModes/Dungeon.as`). |
| `BossLevel` | 13 | A legacy alias of Dungeon. Boss levels set `AllowSave f`. |

Also seen: `MainMenu`, `StaticLevel`, `TestLevel`.

**`DefaultRegion`** is an id from `A/tweak/regions.sval` (`%block location <id> "<name>" "<sub>" <music> <ambient> <tier>`). It sets music, ambience, tier, dig table and weather tags. `RegionArea` nodes override it inside an area.

Regions we already use:
- `his_town_haart`, town;
- `his_region_w`, outdoor;
- `prison0`, prison;
- `level_mysterious`, used by the stock random caves.

A scenario can add regions by overriding `tweak/regions.sval`, as TS does.

**`environment`**: only `effects/env/outside.env` follows the day/night cycle (see [day-night.md](day-night.md)). The others in `A/effects/env/` are fixed:
- `_day`, `_morning`, `_evening`, `_night*`;
- `grotto`, `prison`, `sewers`, `spidercave`, `thievestower`, `wolfcave`, `obsidian_spire`;
- `crypt_boss*`, `boss_challange`, `black`;
- `rain/`, `snow/` weather variants.

### Tiles [VERIFIED]

- A chunk is centred on `pos`, a multiple of 512, and covers `pos-256 .. pos+256`.
- It holds `(512/size)²` cells in row-major order. `size` comes from `<tileset size="…">` in the `.tileset` file.
- **RLE:** each byte is a signed int8. `+n` means n painted cells, `-n` (written `256-n`) means n empty cells, capped at ±126. The engine picks variants and borders itself.
- **Full chunks:**
  - 32-px tileset (`grass_1_default`, `beach`, `desert_fine`, `cave_light`, `stone_cobble`): `7e7e04`.
  - 16-px tileset (`prison_tiles`): `7e7e7e7e7e7e7e7e10`.
- **Layering:** a tileset with a higher `layer` (from `A/tilesets/layers.inc`) draws over a lower one where both are painted. See [level-building-assets.md](level-building-assets.md).

### Units, sensors, lights [VERIFIED]

- Per-instance state, e.g. the starting scene: `<dict><string name="start">hole_rope</string></dict>`.
- **Sensors** are physics pseudo-units that scripts reference by id in `Areas`:

```xml
<array name=":Physics_Circle">
	<array><vec2>128 0</vec2><int>11</int><dict>
		<bool name="active">t</bool><bool name="jam-through">t</bool><bool name="sensor">t</bool>
		<bool name="shot-through">t</bool><bool name="aim-through">t</bool><float name="radius">20</float>
	</dict></array>
</array>
```

  `:Physics_Rectangle` takes `<vec2 name="size">w h</vec2>`, centred on its position.
- **Lights:** `effects/lights/light_L.png` with `cast-shadows` (int), `size` (float), `color` (vec4), `overlay` (bool), `overbright` (float).
- **Ids:** units and scripts share **one id space per level**.

### Script nodes [VERIFIED]

```
<array>
  <string>Class</string> <int>id</int> <vec3>x y z</vec3> <bool>enabled</bool>
  <int>triggerTimes (-1 = unlimited)</int> <bool>executeOnStart</bool>
  [<string>comment/label</string>] [<dict>params</dict>] [<array> targetId delayMs … </array>]
</array>
```

- **Links:** the trailing array is `(targetId, delayMs)` pairs, executed when the node fires.
- **Comments** are used as handles: `ExecuteScriptsGlobal{ScriptComment}` and `QueryWorldScripts*{ScriptComment, RequireComment}` find nodes by them.
- **UnitFeed params come in two shapes:**
  - plain ids: `<array name="OnRefilled"><int>6276</int></array>`;
  - id + source, with a `#` prefix: `<array name="#PlayerTarget"><int>8</int><string>User</string></array>`. Sources: `User`, `LastSpawned`, `AllSpawned`, `LastEntered`, `AllInside`, `Query`.
- The global event **`_autostart`** is **not** fired by the engine. `prefabs/system/level_setup.pfb` fires it, with a `GlobalEvent` 500 ms after start [VERIFIED; IN-GAME 2026-11-26, M2: a level without that prefab never got it]. Many stock prefabs listen for it. A level that doesn't place `level_setup.pfb` starts its own scripts with an `executeOnStart` `ScriptLink` instead.
- Params are the node class's `[Editable]` fields in `A/scripts/WorldScript/**`. See [worldscript-catalogue.md](worldscript-catalogue.md).

## Linking levels [VERIFIED]

- **`LevelStart{StartID}`** registers a spawn point. With no StartID it is the default start. `TeamLevelStart` is the multi-player variant.
- **`AllPlayersLevelExit{Areas, Level, StartID, TimeTravelHours, TooFewPlayersMsg, ResetLevel}`** is an IUsable:
  - a player inside `Areas` gets a use prompt;
  - using it needs every living player inside;
  - the official campaign has 261 of them.
- **`LevelExit`** is the single-player version.
- **Arrival:** the destination level spawns players at the `LevelStart` whose StartID matches.
- **`TimeTravelHours`** advances the world clock on exit. Set it to `0` (see [day-night.md](day-night.md)).
- **TS naming convention:** the hub side uses `X_1a`, the child side `X_1b`, e.g. `Cabin_cellar_1a`. Every level also has a `Default` start.
- **In-level teleports:** `Teleport`, `UseTeleport`, `TeleportUnit`.
- **Fast travel:** see [guidance-and-travel.md](guidance-and-travel.md).

**Invariant for the generator:** every exit's `Level` + `StartID` has a matching `LevelStart` in the target, and every start level has a default LevelStart. `probes/install.mjs --check` enforces this for the probes; the generator's `check.ts` will too.

## Official campaign structure

`S/levels/` holds 9 region folders:
- `hammer_island`, `fallowfields`, `blackbarrow`, `lockdey`, `mistdeep`, `aridara`, `astral_heights`, `summer_shore`;
- `_rottensink`, whose files are ~1.3 KB stubs.

Each region has `_region.lvl` (a `WorldGameMode` hub, several MB) and satellite dungeons. Bosses live in `_boss_*.lvl` files.
- **Start:** `hammer_island/prison_hw.lvl`.
- **End:** `fallowfields/superbia/restored_throne_room.lvl`.

More in [../REFERENCE-CAMPAIGNS.md](../REFERENCE-CAMPAIGNS.md).

## The game's random caves (dungeon floors) [VERIFIED structure]

**`S/levels/lockdey/cave_a.lvl`** is the minimal random cave. It has **no tiles and no units**:
- `SpawnPrefab` (executeOnStart) of `levels/_random/<theme>/___random_<size>_caller.pfb`. Each caller is a `PrefabPicker` over complete rooms `__<theme>_random_<size>_<x>.pfb`.
  - Themes and sizes: cave_light s/m/l (26/13/4 rooms), cave_dark s/m/l (15/5/3), cave_silt s, prison m (9).
- Rooms carry `EnemyPlacement{Type few|several|pack|lots}` nodes.
- `PlaceEnemies{Race, Radius 9999}` fills them from the `<race>_<type>` schemes in `A/actors/enemies.sval`.
- `GlobalEvent tier_<tier>` and `theme_<theme>` select the variation.
- **Exits:** `QueryWorldScriptsRange{Type AllPlayersLevelExit, IncludeDisabled}` → `SetScriptParamString{Param Level|StartID, Value, #Scripts:[q, Query]}`.
- **System prefabs:**
  - `prefabs/system/level_setup.pfb`: the startup event chain `_autostart`, `start_initiate`, `start_theme`, `start_variation`, `start_enemies`, `start_items`, `start_option`, `start_crystal`.
  - `prefabs/system/randomcave_exit_setup.pfb`: four main exits, plus `LevelStart random-instance`.

**`S/levels/blackbarrow/cave_a → cave_a_2 → cave_a_3`** chain floors:
- **Room size:** three `ScriptLink`s (small/med/large); the one with executeOnStart decides.
- **Deeper exit:** a hidden secondary exit is revealed by `RandomCount` over `show_secondary_exit`, and retargeted with `Level` = the next floor, `StartID` = `random-instance`. Coming back up arrives at `random_secondary-instance`.
- **Never fire `autoscript_spawn_secondary_door_*`.** It spawns a heart-key door, and heart keys never drop.
- **Loot:** `start_items` → `RandomChance(0.75)` → `MinMaxRandomCount` over `spawn_level_random_reward`.
- **Stock pairings:** `theme_cave_light` with cave_light rooms; `theme_cave_dark` with dark or light rooms; `theme_prison` with prison m rooms (region `prison2`). Env is always `grotto.env`.
- **The theme event alone picks the pieces:** each `__base/__all_*` placeholder has one `GlobalEventTrigger` per theme, which spawns only that theme's pieces.
- **Lever gates (prison only):** a lever fires `on` (the two-way lever also `left`/`right`) within 8 px of itself; a `GlobalEventTrigger` there, labelled with the event, runs the `DoorHelper`s of its gates. In the prison pieces and rooms these lead to nothing else, so `ExecuteScriptsGlobal{Type GlobalEventTrigger, ScriptComment on}` opens every lever gate (a test checks it). In `theme_hideout` and `theme_thievestower` the same event also fires traps. Opening an open gate does nothing, and the door saves its state.
- **Key doors** (`DoorHelper` with `KeyItemID`) guard treasure. When a piece rolled no treasure, it swaps the key door for a plain one 1.1 s after it spawns.

- **Quest spots:** `prefabs/loot/quest.pfb` (a `SpawnItem` labelled `script_spawnitem`) marks where stock quests put their items. Every room we use has at least one, at a fixed spot. `npm run scan` records them (`HW2_ROOM_QUEST_SPOTS`), leaving out those next to a treasure when the room has others. Our side quests put their targets there (→ Z21, Z22).

The archived generator rebuilt this as `randomCaveFloor.ts` (see [../REUSE.md](../REUSE.md)). It is a quick way to get dense dungeon floors. The rooms are the game's own, so they look and play like the official random caves.

**Where a room's deeper exits are** [VERIFIED by the scanner]:
- A room places each hidden deeper exit as `prefabs/__levels/__base/___randomcave_second_exit_<dir>.pfb` at a fixed spot. Of the stock rooms, 56 have one, 10 have two, 8 have three, and `cave_silt/small/a` has none.
- That base prefab spawns the themed one (`theme_<x>/__randomcave_second_exit_<dir>.pfb`) on the theme event. Inside it, relative to its origin, the `show_secondary_exit` ScriptLink sits at (-32, -192), or (-32, -152) for `s`, and the door's `random_secondary-instance` LevelStart one tile off the origin. The offsets are the same in every theme.
- `npm run scan` records both (`HW2_ROOM_EXITS`, `HW2_SECOND_EXIT_OFFSETS`).

**What M1 does with it** (`levels/caveFloor.ts`):
- It spawns one chosen room with `SpawnPrefab` instead of the stock `PrefabPicker` caller, and never the same room twice in an act.
- It reveals one chosen exit with `ExecuteScriptsRanged{Type ScriptLink, ScriptComment show_secondary_exit, Radius 40}` placed on that exit's link. `OnExecutedNothing` falls back to the stock `RandomCount` reveal [ASSUMED → M6]. The waypoint goes on that exit's door.
- The act's last floor also sets `ResetLevel` on its retargeted deeper exits with `SetScriptParamBool`, so the boss arena is always entered fresh [ASSUMED → M10]. `AllPlayersLevelExit.Use` calls `ChangeLevel(Level, ResetLevel)` [VERIFIED by code].
