# Day/night

## The clock [VERIFIED by code, `A/scripts/Modules/WeatherManager.as`]

- `timeScale = 1 / (1000·60·60) · 24`: **24 game hours per real hour**, so 1 game hour = 2.5 real minutes.
- Every frame: `g_worldTime += ms·timeScale; g_timeOfDay = g_worldTime % 24`.
- A new game starts at a random time between 10 and 14.
- The module always exists and always ticks. `g_timeofday` is overwritten every frame, so it cannot be used to freeze the clock.
- **The clock moves forward on:**
  - death (+6–8 h, see [death-respawn-time.md](death-respawn-time.md));
  - sleeping (`PlayerSleep`, `AllPlayersSleep`);
  - travel (`time` per destination);
  - level exits with `TimeTravelHours`.

## What cycles visually

- Only levels whose `lighting.environment` is **`effects/env/outside.env`** get the dynamic sky (`GetEnvironment("effects/env/outside.env").ReplaceEnvironment(m_env)`).
- The keyframes are in `A/effects/env/__cycle.sval`:

| Hour | Environment |
|---|---|
| 3 | `_night` |
| 5 | `_night_bright` |
| 7 | `_morning` |
| 10–18 | `_day` |
| 20 | `_evening` |
| 22 | `_night_twilight` |
| 24 | `_night` |

- Any other env is fixed, e.g. `_day.env` on an outdoor `WorldGameMode` level (TS's `Frozen_summit` uses `snow/_day_snow.env`).
  - **IN-GAME 2026-11-26:** a `_day.env` outdoor level never changes (L6); `outside.env` cycles (L7); exits with `TimeTravelHours 0` don't jump the clock (L8).

## Everything that can be gated by time

| Mechanism | Where | Example |
|---|---|---|
| NPC dialog by hour | Unit `Dialog` block `<f>hour</f><s>dialogfile:id</s>`; an empty string means not talkable. Read by `NPCBehavior.as:202`. | Blacksmith `npc_barbas`: talkable only 8–22. TS Mira 05–23. |
| NPC location by hour | Unit `Schedule` block → level `NPCPlaceArea`/`NPCPlaceAnim` nodes with that name (`ScheduleMovement.as`). | `barbas_upstairs` at 0, `barbas_idle` at 8. |
| Dialog conditionals | `AddConditional("<s>time</s><f>from</f><f>to</f>")` | Boat pilot: "can't sail" 16–05 (`quests_pilots.inc`). 10 uses in `quests_stores.inc`. |
| World scripts | `CheckTimeOfDay{After, Before, OnTrue, OnFalse}`, `GameTimeTrigger{TimeOfDay}`, `GameTimerTrigger`, `GameTimedScriptLink`, `WorldTimeDelayedEvent` | TS Ancient Temple: barrier opens at 22, closes at 5 (night-only dungeon). TS travelling merchant 7–17. |
| Shop restock | `restock-time` in hours, default 24 (`ShopProvider.as:105,257`) | — |
| Spawners and lamps | `SpawnerBehavior.as`, `Lamp.as` | Night undead spawns (`prefabs/enemies/undead_night_raise*.pfb`) |

## The generator's rules

1. **Never gate anything by time.**
   - No `time` conditionals, no `CheckTimeOfDay`/`GameTimeTrigger` on progression.
   - Every NPC's `Dialog` and `Schedule` blocks get a single `<f>0</f>` entry: always talkable, always in place. VERIFIED by code (G9).
2. **Day/night option:**
   - **cosmetic** (default): outdoor levels use `outside.env`; nothing depends on the hour.
   - **off**: outdoor levels use a fixed env (`_day.env`, or a biome's fixed variant).
   - Dungeons always use fixed envs.
3. **Exits use `TimeTravelHours = 0`.** Sleep and travel, if offered, use `time 0` and price 0 where possible.
4. **Shops:** with "always restocked" wanted, set a short `restock-time` on generated shops. This is optional.
5. **A hard clock freeze** would need a `WeatherManager.as` override, the same question as **P5**. Not needed if rules 1–3 hold.
