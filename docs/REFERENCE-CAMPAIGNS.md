# Reference campaigns

These are the campaigns studied for structure. HW2 ones are the basis for mechanics. HW1 Anniversary Edition ones are for structural ideas only, since their engine is the same family but their game is different.

## HW2 official campaign (`HW2/scenarios/hammerwatch2`, and `hammerwatch2-arpg` with forced persistent characters)

**Structure:**
- 9 region folders, 147 levels: 7 `WorldGameMode` overworlds, 89 dungeons, 13 boss levels.
- Each region has a huge `_region.lvl` hub (Fallowfields is 11 MB) and satellite caves, cellars, crypts and towers.
- **Start:** `hammer_island/prison_hw.lvl` with the intro slideshow.
- **End:** `fallowfields/superbia/restored_throne_room.lvl`, where the dialog `AddRewardGlobalEvent("endwindow")` → `OpenSlideShow …:outro`.

**Travel:**
- Region maps with "you are here" calibration (`WorldMap`, `WM*`).
- Boat pilots (time-gated) and travel agencies (`tweak/travel.sval`).
- 261 `AllPlayersLevelExit`, 169 `Teleport`.

**Dungeons and bosses** [VERIFIED in the level files: each `_boss_*.lvl`, the exit that leads out of it, and the race its dungeon's floors place]:

| Dungeon | Enemies | Boss | Region tier |
|---|---|---|---|
| `hammer_island/hideout*` | pirate, beetle | Sinkage | apprentice |
| `fallowfields/thievestower` | thief | Barrington | none set |
| `fallowfields/crypt` | horde | Dace Arden | expert |
| `fallowfields/ruins/maze_cursed` | horde | Malgar | none set |
| `hammer_island/spidercave` | spider | Shock Widow | expert |
| `blackbarrow/hollows` | troll, shambler | none | none set |
| `blackbarrow/spire` | archon | Judge Supreme (after floor 4), then Doombringer (after floor 5) | master |
| `fallowfields/superbia` | empire, further down rotten | Archibald (off floor 1), Blight (below floor 6) | none set |

The official order isn't strict: the king's talk in `quests_main.inc` has a version for every combination of Doombringer and Blight dead or alive, before and after Archibald. Our route through them: DESIGN.md, The official route.

**Progression:** 50 levels. Tiers bought from three trainers (level 5/15/30 + gold). Quests from `world.mas` (main, self, pilots, stores, tiers).

| Borrow | Avoid |
|---|---|
| Quest/dialog API, trainers, shops, crafting, boss actors and bars, the end popup, the random-cave floor system, respawn points | The vast overworld, the backtracking, time-gated NPCs and pilots, quests that send you across regions |

## Tranquility Shores v0.6.2 (community, by Toshis8; `HW2/scenarios/Tranquility Shores v0.6.2`)

**Structure:**
- One outdoor hub, `Tranquility_shores.lvl` (6 MB).
- 9 dungeons: Cabin/Tavern cellars, Cave, Deep caves, Brigands' hideout, Crypt, Flooded cave, Ancient temple, The Gauntlet.
- A second outdoor level, Frozen summit.
- Start "Coastal arrival", which is a coast start like the one we want.

**Links:**
- Hub ↔ every dungeon. Cave ↔ Deep caves ↔ Hideout. Temple → Frozen summit.
- StartID pairs `X_1a` (hub side) / `X_1b` (child side).

**Quests:**
- An override of `tweak/quests/world.mas` that includes all the official quests plus `quests_custom.inc`.
- Mira's portal quest (collect 3 cubes → global event `open_portal`), gem/attunement quests, heists gated by level flags, trainers, custom shops and crafting.

**Other features:**
- `SetRespawnPoint` in every dungeon.
- Sleep at home (free) or the tavern (paid).
- Fountains (`PotionRefill`).

**Day/night:**
- NPCs talkable only during their hours.
- The **Ancient Temple only opens 22:00–05:00** (`CheckTimeOfDay` + `GameTimeTrigger` toggle the barrier and the exit). This is exactly the kind of lock we avoid.
- Travelling merchant 7–17.

**Bosses:** no boss bar. Strong units + waves + `GiveExperience`.

**Ending:** none yet. A "TEMPORARY" sign says the story ends here.

| Borrow | Avoid |
|---|---|
| Coast start, compact hub + dungeons, flag-chained quests, respawn per dungeon, custom regions (override `regions.sval`) | Overriding `world.mas`, the night-only dungeon, NPC hours |

## example_scenario (official modding sample; `HW2/scenarios/example_scenario`)

- **Additive quests:** `tweak/quests/k_world.mas` → `temp/k_quests.sval`, `temp/k_dialog.sval`. This is the model for our quest files.
- **NPC wrappers:** Kelly (a quest gates a shop), Khosa (a yes/no prompt opens a drawbridge via a global event), Matt (a query with two outcomes).
- **Custom content:** an item, a recipe, a loot table, a shop, and `kelly.lang`.
- `<players max="16">`.

## HW1AE: Shaftlocke Tower (`Hammerwatch Anniversary Edition/scenarios/shaftlocke_tower`; Heroes of Hammerwatch content)

**Shape:** one **town**, then a linear chain of acts:

| Act | Levels |
|---|---|
| Mines | `mines_1..3` (+ `mines_bonus`) → `boss_mines` |
| Prison | `prison_1..3` (+ `challenge_prison`) → `boss_prison` |
| Armory | `armory_1..3` (+ challenge) → `boss_armory` |
| Archives | `archives_1..3` (+ challenge) → `boss_archives` |
| Chambers | `chambers_1..2` (+ challenge) → `boss_chambers` |
| Then | `battlements_1..2` → `bridge` → `boss_dragon` → `town_ending` → `ending_passage` |

**Shortcuts:**
- The town links straight to each act's mid-floor and boss floor.
- These **elevators** unlock per act through flags `<act>_elevator_fixed` and elevator operators `elevatorguy0..5`.
- Mid-act floors and boss floors link back to town.

**Economy:** shop tiers through flags `shop_offensive_1..5`, `shop_healing_1..5`, `shop_equipment_1..5`.

**Side content:** each act has a side challenge room off floor 2 or 3.

| Borrow | Avoid |
|---|---|
| **The overall act chain, per-act shortcut unlocks, shop tiers by progress, optional challenge rooms per act, a dedicated ending sequence** | Nothing major. It is an HW1 rogue-lite (no levels or XP), so pacing must be adapted to HW2's leveling. |

## HW1AE: Temple of the Sun (`…/scenarios/sun_temple`, the desert)

- **Hub:** `level_hub.lvl` links to every level (caves 1–3, temples 1–3, library, entrance, bonus, boss 3), with teleporters that open as levels are reached.
- **Bosses:** boss 1 and boss 2 off cave 3, boss 3 off temple 3. `level_passage` joins the cave and temple branches.

| Borrow | Avoid |
|---|---|
| A **desert hub** with every reached area one step away | Its branching is more maze-like than we want |

## HW1AE: Castle Hammerwatch and Mysteries of Mistdeep

- Castle Hammerwatch: linear acts with bonus levels.
- Mistdeep: a swamp demo starting outdoors (`level_1_swamp.lvl`).

Both are only useful as more examples of HW1 act structure.
