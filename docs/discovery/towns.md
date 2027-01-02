# Stock towns (M4)

How a campaign's town can be made of an official one. Read on build 137; the option is `town` (`--town`), default `random`: one of the official towns, never our own `square`.

## Where the official towns are [VERIFIED]

Only the camp has a level of its own. The rest are corners of the regions (`scenarios/hammerwatch2/levels/`):

| Town | Level | Around | Self-contained? |
|---|---|---|---|
| The band camp | `lockdey/bandcamp.lvl` (388 KB) | the whole level | Yes: a forest clearing with natural edges |
| Haart's Landing | `hammer_island/_region.lvl` (2.5 MB) | -400, 20 | One road, open on all sides |
| Scalem | `fallowfields/_region.lvl` (10.9 MB) | 2700, -1700 | River to the west, rock to the north and east |
| Aventurine | `fallowfields/_region.lvl` | -1150, -390 | Large; its west plaza works alone |
| Sild | `blackbarrow/_region.lvl` | -300, 60 | Its houses are a prefab that story flags swap (ruins, rebuilt). Not used |

What ties them to the story, all of it in the level's **scripts and actors**, not its scenery:
- `NPCPlaceArea`/`NPCPlaceAnim`, `GameTimeTrigger` and `CheckTimeOfDay` send people about by the hour;
- `AllPlayersLevelExit`, `AllPlayersTravel` and `SetRespawnPoint` point into the official world;
- prefabs such as `enemies/undead_night_raise`, `enemies/debt_collector_*`, `dialogue/*` and `quests/*` bring raids and quest steps.

## Our build [ASSUMED in play: rows F4–F7]

- The generator writes `town.lvl` as always, with only our services, the starts and a hedge round a play area (`catalog/stockTowns.ts`).
- The installer (`hw2/townImport.ts`, called from `applyInstallPatches`) reads the stock level from the user's install. It adds the ground, props, houses and trees of that rectangle plus 416 px on each side, and drops **every** script, actor, pickup, sensor and non-scenery prefab. So nothing needs retargeting, and nothing is locked by the time of day.
- No game file is in the repo, only coordinates. If the official level isn't there, the install stops and says to choose `square`.
- Each service spot was chosen on a collision map (`tests/walkability.ts` reads the units' own shapes). `tests/sweeps/stockTownSweep.ts` builds all four from the install and proves that every spot is free, dry and reachable from the arrival, and that the hedge doesn't leak.

Houses keep their doors and furniture. Their few scripts only shuffle furniture. Fishing, cooking, beds and the fruit on the apple trees' daily timer aren't carried over as services.
