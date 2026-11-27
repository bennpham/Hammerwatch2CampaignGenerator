# Death, respawn and the time penalty

## What happens on death [VERIFIED by code]

Hammerwatch 2 has **no lives**.

1. **One player dies**: they become a corpse that teammates can revive. Revive takes `Tweak::ReviveTime` 1000/3000/6000 ms by difficulty (`PlayerCorpse.as:114`).
2. **Everyone is dead**: the dead menu opens (`A/scripts/GameModes/HW2GameMode.as:166–181`).
3. **Revive** (`A/scripts/GUI/DeadMenu.as:113–171`) sends players to a saved respawn point and applies three penalties:

| Penalty | Detail |
|---|---|
| **Time** | `g_worldTimeLevelChangeDelay = Tweak::RespawnTimeDelay[slot]`, which is `{6, 7, 8}` hours (`A/scripts/Data/Misc.as:58`). The Town slot costs 8 h, the most recent slot 6 h. |
| **Gold kept** | Single-player `{0.8, 0.85, 0.9}`, multiplayer `{0.7, 0.75, 0.8}`. Serious difficulty: `{0.4, 0.45, 0.5}` / `{0.3, 0.35, 0.4}`. Town keeps the most. |
| **Equipment loss** | Only with the `EQUIPMENT_LOSS` switch: one random equipped item is unequipped. |

   Then `RestorePlayers()` (HP, mana, stamina, potions) and `ChangeLevel(pt.level)` with `g_startId = pt.spawnId`.
4. **No respawn point saved**: the default `revive1` button (`A/gui/deadmenu.gui:17`) reloads the current level, with no time or gold penalty.

## Respawn points [VERIFIED by code]

**`A/scripts/Modules/RespawnModule.as`:**
- `enum RespawnPointType { Town = 1, Safe = 2, Unsafe = 3 }`.
- `SetSpawnPoint(type, …)` truncates the list from slot `type-1` and appends:
  - setting a **Town** point clears Safe and Unsafe;
  - setting a **Safe** point clears Unsafe.
- So there are at most 3 entries, a duplicate `spawnId` is skipped, and the points are saved with the game.

**World-script node `SetRespawnPoint`** (`A/scripts/WorldScript/SetRespawnPoint.as`):

| Param | Meaning |
|---|---|
| `SpawnId` | Must match a `LevelStart.StartID` in the target level. |
| `LevelOverride` | Empty means the current level. |
| `SpawnpointType` | Default 2 = Safe. |
| `Name` | Empty means the current region name. |

It also queues an autosave.

**Official example** (`S/levels/hammer_island/_region.lvl`): `SpawnId birth_haarts_landing, SpawnpointType 1, Name .location.haarts`. TS sets one in every dungeon (`Cabin_cellar_1b`, "Cabin cellar") and in its hub.

## What this means for the generator

- **"Die → back to town"** is the native behaviour if the town sets a **Town** point on entry (`GameEventTrigger{Event 9}` → `SetRespawnPoint{SpawnpointType 1}`) and dungeons set **no** Safe or Unsafe points.
  - **IN-GAME 2026-11-26 (L4):** the dead menu shows "You died! Where would you like to revive?" with one button per saved point, and reviving lands at the town's `LevelStart`.
  - **The button label is `Resources::GetString(Name)` + gold cost + time** (`DeadMenu.as:56`). A plain-text `Name` ("Probe Town") showed as **"?"**, so `Name` must be a `.lang` key, as in the official `.location.haarts`.
- **Hub model B (a town per act):** each act town sets its own Town point, which replaces the previous one. The latest town wins.
- **Optional mid-dungeon checkpoints:** a `SetRespawnPoint{SpawnpointType 2}` at a floor's arrival. Off by default; the user wants "die → town".
- **The time jump on respawn (+6–8 h) cannot be switched off from level data.** It only matters if something is gated by time, so the generator never gates anything by time (see [day-night.md](day-night.md)). Measuring the jump in play → **L5**.
- **The gold penalty is stock behaviour.** The Workshop mod `no_gold_loss_on_death.bin` changes it, so disable it while probing.
