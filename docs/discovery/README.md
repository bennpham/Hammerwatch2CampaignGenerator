# Hammerwatch 2 discovery

This folder holds what we know about Hammerwatch 2 (build 137) that the campaign generator relies on.

## Tags

Every fact carries one of these tags:

| Tag | Meaning |
|---|---|
| **VERIFIED** | Read in the game's own files, or produced by running the game's tools (e.g. PACKAGER). |
| **IN-GAME** | Seen while playing. Each one links to a row in [../VERIFICATION.md](../VERIFICATION.md). |
| **ASSUMED** | Read from code or inferred, but not yet seen in play. Each one needs a VERIFICATION row before we build on it. |

When a probe confirms or refutes something, update the tag here and fill in the VERIFICATION row.

## Path aliases

| Alias | Path |
|---|---|
| `HW2/` | `<Steam>/steamapps/common/Hammerwatch 2/` (here: `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch 2\`) |
| `A/` | `HW2/unpacked_assets_137/`, the base resources unpacked from `res/assets.bin`. Scripts, units, tweak data, prefabs, tilesets. |
| `S/` | `HW2/scenarios/hammerwatch2/`, the official campaign levels. `hammerwatch2-arpg/levels` is byte-identical. |
| `TS/` | `HW2/scenarios/Tranquility Shores v0.6.2/`, a community campaign by Toshis8. |
| `EX/` | `HW2/scenarios/example_scenario/`, the official minimal modding example. |

## Pages

| Page | Covers |
|---|---|
| [scenario-format-and-packaging.md](scenario-format-and-packaging.md) | `info.xml`, PACKAGER, `.hsc`, overriding files vs adding them, `.lang`, Workshop mods |
| [levels-and-linking.md](levels-and-linking.md) | `.lvl` SVAL format, game modes, regions, envs, tiles, units, script nodes, level links, random caves |
| [progression.md](progression.md) | XP curve, XP multipliers, tiers, start state, persistence, the levers for "XP rate" and "start maxed" |
| [death-respawn-time.md](death-respawn-time.md) | Respawn slots, the death penalty, the world clock jump |
| [day-night.md](day-night.md) | The world clock, which envs cycle, everything gated by time of day, how to avoid it |
| [quests-dialogue-npcs.md](quests-dialogue-npcs.md) | The `.mas` quest/dialog pipeline, API, conditionals, NPC units, quest nodes |
| [guidance-and-travel.md](guidance-and-travel.md) | Quest tracker, waypoint arrows, minimap, world map, travel agencies, teleports |
| [shops-crafting-bosses-ending.md](shops-crafting-bosses-ending.md) | Shops, crafting, potions, sleep, bosses and boss bars, how to end a campaign |
| [worldscript-catalogue.md](worldscript-catalogue.md) | The world-script nodes we expect to use, by purpose, with param shapes and enums |
| [level-building-assets.md](level-building-assets.md) | Tilesets by biome, theme prefab pieces, random-cave rooms, doodads, start-zone candidates |
| [outdoor-levels.md](outdoor-levels.md) | Outdoor zones: fences, cliff pieces, cave mouths, water and beaches, tile layers, scatter, the biomes |
| [towns.md](towns.md) | The official towns: which are self-contained, what they contain, how one is imported from the install, and ready-made house prefabs |

## How to look things up

Never guess a world-script node's params. Read `A/scripts/WorldScript/**/<Node>.as`: its `[Editable]` fields are the params. Or copy the shape from a stock level that uses the node.

This one-liner prints a level's scripts compactly:

```sh
tr -d '\t' < level.lvl | paste -sd '' | sed 's/<array><string>/\n&/g' \
 | sed 's/<\/\?\(bool\|int\|string\|vec3\|vec2\|float\)>/ /g; s/<dict>/{/g; s/<\/dict>/}/g; s/<array>/[/g; s/<\/array>/]/g; s/<[a-z0-9]* name="\([^"]*\)">/\1=/g; s/<\/[a-z0-9]*>//g'
```
