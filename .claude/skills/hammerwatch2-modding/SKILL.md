---
name: hammerwatch2-modding
description: Hammerwatch 2 scenario/level format knowledge — SVAL .lvl/.pfb structure, world-script nodes, quests/dialog (.mas), NPC units, respawn, day/night, XP/tiers, packaging (.hsc via PACKAGER -l). Use before writing or changing anything this project emits for Hammerwatch 2, or before relying on an HW2 mechanic.
---

# Hammerwatch 2 modding

1. **Check the facts first.** The fact base is [docs/discovery/](../../../docs/discovery/README.md); every fact there is tagged VERIFIED, IN-GAME or ASSUMED. [references/DISCOVERY-LOG.md](references/DISCOVERY-LOG.md) is the archived rogue-like generator's log, kept for history and detail.
2. **Check what has been seen in play.** If a mechanic is ASSUMED, look at its row in [docs/VERIFICATION.md](../../../docs/VERIFICATION.md) before building on it. If it has no row, add one and a probe step.

## Where to look in a Hammerwatch 2 install

| Path | What's there |
|---|---|
| `unpacked_assets_137/scripts/WorldScript/**` | Every world-script node. Its `[Editable]` fields are its params. |
| `unpacked_assets_137/scripts/Quests/QuestDialogGeneration.inc` | The quest/dialog API |
| `unpacked_assets_137/tweak/quests/world.mas` | API reference comments (lines 1–135) |
| `scenarios/hammerwatch2/levels/` | The official levels, plain text. `lockdey/cave_a.lvl` is the minimal random cave; `blackbarrow/cave_a(_2,_3).lvl` is a chained floor set. |
| `scenarios/example_scenario/` | A minimal additive mod: NPC, quest, shop, item, `.lang` |
| `scenarios/Tranquility Shores v0.6.2/` | A full community campaign: hub, dungeons, quests, trainers, custom regions |

## Rules of thumb

- **Never guess a node's params.** Read its `.as`, or copy the shape from a stock level.
- **Every emitted asset path must exist in the scanned snapshot.** Note that AE-only doodads (e.g. `outlook_fountain`) don't exist in HW2.
- **Ids:** units and scripts share one id space per level.
- **Exits:** every exit's `Level` + `StartID` must have a matching `LevelStart`. Every start level needs a default (StartID-less) LevelStart.
- **Waypoints:** `WaypointAdd` must name a real HUD sprite (`waypoint-player-ping|icon|circle|dead`); the default `"waypoint"` doesn't exist.
- **Time of day:** never gate anything by it. NPC `Dialog`/`Schedule` get a single `<f>0</f>` entry.
- **Never commit copies of game files.** Overrides are patched at install time from the user's install.
- **Recording results:** when something is confirmed in play, fill in its VERIFICATION row and change the fact's tag to IN-GAME.

## Compact dump of a level's scripts
```sh
tr -d '\t' < level.lvl | paste -sd '' | sed 's/<array><string>/\n&/g' \
 | sed 's/<\/\?\(bool\|int\|string\|vec3\|vec2\|float\)>/ /g; s/<dict>/{/g; s/<\/dict>/}/g; s/<array>/[/g; s/<\/array>/]/g; s/<[a-z0-9]* name="\([^"]*\)">/\1=/g; s/<\/[a-z0-9]*>//g'
```
