# Scenario format and packaging

## What a scenario is

A scenario is a folder under `HW2/scenarios/<id>/`. PACKAGER packs it into `HW2/scenarios/<id>.hsc`, and **the game lists only `.hsc` files** [VERIFIED, `HW2.exe.log`].

| Path in the scenario | What it is |
|---|---|
| `info.xml` | Name, players, start levels, modifiers, includes. |
| `logos.png` | The scenario's picture in the list. Every stock and community scenario ships one; the archived generator used 256×256. |
| `levels/<id>/*.lvl` | Levels as plain-text SVAL. |
| `tweak/**` | Data loaded at runtime: quests, shops, items, travel, regions… |
| `actors/**`, `items/**`, `doodads/**`, `prefabs/**` | Units, prefabs and textures. |
| `scripts/**` | AngelScript. Tranquility Shores adds enemy skills and a world-script node; see the override question below. |
| `*.lang` | Localised strings, anywhere in the scenario (TS: `Dialogue.lang`, EX: `kelly.lang`). |
| `info.sval` | **Never write this.** PACKAGER compiles it from `info.xml`. |

**Ids and paths are global.** Namespace every file we add: `levels/<id>/…`, `tweak/quests/<id>.mas`, flags `<id>_…`.

## info.xml [VERIFIED]

Official ARPG (`HW2/scenarios/hammerwatch2-arpg/info.xml`):

```xml
<info>
	<name>.scenario.hw2arpg.name</name>
	<description>.scenario.hw2.desc</description>
	<players min="1" max="4" />
	<saving>all</saving>
	<start><level name=".location.his" lvl="levels/hammer_island/prison_hw.lvl" /></start>
	<modifiers><modifier forced="true" id="PERSISTENT_CHARS" /></modifiers>
	<includes><include name="hammerwatch2" levels="true" modifiers="true" /></includes>
</info>
```

- **`<players min max>`**
  - The lobby calls `Lobby::SetPlayerLimit(MaxPlayers())`, or 8 when it is -1. `ValidatePlayerCount()` disables Ready when the count is out of range (`A/scripts/GUI/Menus/LobbyMenu.as:533,607`).
  - Nothing else caps the count. Stock values: official 4, TS 6, EX 16.
  - The co-op HUD (`HUDCoop.as`) sizes itself to the player count.
  - Enemy HP scales with players: `g_mpEnemyHealthScale = (n-1)·n^-0.35 + max(0,(n-2)·0.3)` (`BaseGameMode.as:1866`).
  - XP is **not** split between players: `g_mpExpScale = 1.0`, and the reduction formula is commented out (`BaseGameMode.as:1867`).
  - Whether 8 players work in play is ASSUMED → probe 1, row **L1**.
- **`<saving>all</saving>`** compiles to `Saving 2`; when omitted it is 1.
- **`<start>`** may list several `<level name lvl/>` entries. They compile to `StartLevels[]{Name, Level}`.
  - Whether the game then offers a choice is ASSUMED → probe 1, row **L2**.
  - A new game spawns at the level's `LevelStart` with an empty `StartID` (`BaseGameMode.as` ~1530). So every level that can be a start needs a default LevelStart.
  - A level's `game-mode` can name a `SlideShow` to play on a new game. The official start uses `gui/slideshow/slideshows.sval:intro`.
- **`<modifiers>`**: entries take `name`, `tooltip`, `id`, optionally `forced="true"` (always on, cannot be unticked), and `locked-by`.
  - Each id becomes the script define `MOD_<ID>`.
  - The stock optional switches, as TS ships them: `NO_HP_REGEN`, `EXTRA_REGEN`, `EXTRA_DAMAGE`, `EQUIPMENT_LOSS`. Each uses `name=".menu.switches.<x>.name" tooltip=".menu.switches.<x>.desc"`.
  - `PERSISTENT_CHARS` is covered in [progression.md](progression.md#persistent-characters).
- **`<includes>`**: `<include name="hammerwatch2" levels="true" modifiers="true"/>` pulls in another scenario's levels and switches.
  - We do **not** include the official campaign: our levels are our own.
- **`<tag>`**: free text.
- **`<name>` / `<description>`**: a literal string, or a `.lang` key with a leading dot.
- **Compiled-only fields** (`info.sval`): `ID`, `NameID`, `ClassMaps{Behaviors, Scripts, Gamemodes}` (empty in every scenario seen), `IncludeScenarios`, `Switches[]`, `ForcedSwitches`.

## PACKAGER.exe [VERIFIED 2026-10-16 and 2026-11-26]

- **Command**: `PACKAGER.exe -l <id>`, run with cwd = `HW2/`. It packs `scenarios/<id>/` into `scenarios/<id>.hsc`.
- **It exits 127 even on success.** Judge success by the output file, which starts with `HW2S`.
- **It needs Steam running and logged in.** Otherwise it prints "You must have the steam application running".
- **Harmless noise:**
  - It always logs `[ERR] Failed to parse XML tree: "" (source: scenarios/<id>/resources.xml)`.
  - It logs one `[WRN] Stray unknown file: <name>.bin` per subscribed Workshop resource mod (see below).
- **It packs every file in the folder**, including `.mas`, `.inc`, `.lang`, `.unit`, `.as` and `.sval` [VERIFIED 2026-11-26: probe packs contain their quest, lang, NPC and script files].
- **Leftover source folders**: as with AE, leaving the source folder next to the `.hsc` may list the scenario twice [ASSUMED]. `probes/install.mjs` and the archived installer delete it after packing.
- **`.hsc` layout** [VERIFIED]:
  - `HW2S` + version byte `03` + 4-byte hash + u32 header length;
  - the binary SValue of info;
  - u32 length + `logos.png`;
  - then entries `u32 pathLen, path, u8 type, u32 rawSize, u32 lz4Size, LZ4 block`. Type 01 is raw text; type 03 is binary SValue (levels, converted textures).
- **Resource mods** are `.bin` files with an `HW2R` header.

## Overriding files vs adding them

| Mode | How it works | Example |
|---|---|---|
| **Add a file** [VERIFIED by EX] | Ship a new file under a unique path. Files that carry a `<loader>` line are picked up by their loader. | EX ships `tweak/shop/k_shop.sval` (`<loader>GenericShopProvider::LoadMultiple</loader>`) and `tweak/quests/k_world.mas` alongside the base ones. |
| **Override a file** [VERIFIED by TS] | Ship a file at the same path as a base file; it replaces the base file while the scenario runs. | TS ships its own `tweak/quests/world.mas`, `tweak/shop/shops.sval`, `tweak/regions.sval`, `actors/_actor_stats.inc`. |

Open questions:
- **Script overrides** (`scripts/Data/Player.as`) are ASSUMED to work the same way → probe 2, row **P5**. No community scenario overrides a base script; TS only adds new scripts.
- **Additive travel files** (`tweak/<x>.sval` with `<loader>TravelAgency::LoadMultiple</loader>`) are ASSUMED → probe 3, row **G6**.

**Policy:** we never commit copies of game files. An override is built at install time from the user's own `unpacked_assets_<n>` (see `probes/install.mjs` `PATCHES`).

## .lang files [VERIFIED]

```xml
<lang>
	<string name="npc.kelly.name">Kelly!</string>
	<string name="quest.sandwich.objective">Fetch Kelly something to eat!</string>
</lang>
```

- Code refers to a key with a leading dot: `.npc.kelly.name`.
- Colour markup: `\c8fce00text\d`. Newline: `\n`.
- Stock key patterns: `npc.<id>.name/.short/.quest.intro/.active/.complete/.after`, `quest.<id>.name/.detail/.objective`, `item.<id>.name/.desc`.

## Workshop resource mods [VERIFIED 2026-11-26]

- Subscribed HW2 Workshop items sit in `<Steam>/steamapps/workshop/content/1538970/<item>/*.bin`.
- This machine has, among others:
  - `fasttravel.bin`;
  - `no_gold_loss_on_death.bin`;
  - `better_shops.bin`;
  - `guiv7.bin`;
  - `priest_v8.bin`, `Gundalf.bin`, `Mists_Necromancer.bin`, `dead_unique_pack.bin`.
- **Turn them off while probing.** They change the very mechanics the probes measure: death penalty, travel, shops, GUI.
