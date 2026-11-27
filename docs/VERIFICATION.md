# In-game verification

Every ASSUMED mechanic the design relies on has a row here. Each probe scenario in [../probes/](../probes/README.md) covers a group of rows.

**Before you test:**
- Turn off Workshop resource mods. This machine has `fasttravel`, `no_gold_loss_on_death`, `better_shops`, `guiv7` and others, and they change what is being measured.
- Use Normal difficulty. Hard and Serious change XP by ×0.75 and the death gold penalty.

**After you test:** fill in **Result** (✅ / ❌ / ⚠️ + a note) and the date. Then update the tag on the matching fact in [discovery/](discovery/README.md) to IN-GAME, or correct it.

## K: packaging (no probe needed)

| Row | Check | How | Result |
|---|---|---|---|
| K1 | Hand-written probes pack into `.hsc` and include quest, lang, unit and script files | `node probes/install.mjs --all` | ✅ 2026-11-26: four `.hsc` files, `HW2S` magic, entries listed |
| K2 | Each probe is listed **once** in the scenario list (the source folder was removed after packing) | Open the scenario list | |

## L: probe 1, `hw2cg_probe_lobby` (lobby, respawn, day/night)

| Row | Check | Expected | Result |
|---|---|---|---|
| L1 | `<players max="8">` | The lobby allows 8. With friends, a 5th to 8th player can join and the co-op HUD holds up. | |
| L2 | Three `<start>` levels | The new-game screen offers a choice: Town / Dungeon / Static sky. Each spawns at its default LevelStart. | |
| L3 | Forced `PERSISTENT_CHARS` | The character picker shows your **official ARPG characters** (shared pool 1000000) | |
| L4 | Town `SetRespawnPoint` on entry; die in the dungeon trap | The dead menu offers revive → you appear at **Probe Town**'s `town` start | |
| L5 | Time jump on that revive | About +8 game hours (watch the sky, or the time if shown) | |
| L6 | `WorldGameMode` with `_day.env` | The sky **does not change** over 5+ minutes | |
| L7 | `WorldGameMode` with `outside.env` | The sky **does change** over time (1 game hour = 2.5 min) | |
| L8 | `AllPlayersLevelExit` with `TimeTravelHours 0` | No time jump between town, dungeon and static sky | |
| L9 | Well → `UseTrigger` → `PotionRefill{State 1}` | Drink a potion, use the well: the potions refill | |

## P: probe 2, `hw2cg_probe_progression` (no persistence: fresh characters)

| Row | Check | Expected | Result |
|---|---|---|---|
| P1 | `GameEventTrigger{Event 10}` on character creation | The "Created-character event fired" announcement appears; you are level 2 | |
| P2 | Statue → `GiveExperience{Amount 2401000}` | Level 50 at once, for **every player** in the session, with stat points to spend | |
| P3 | Trainer query → `AddRewardTierUpgrade("master")` from apprentice | Tier becomes master directly; master equipment can be equipped | |
| P4 | Same prompt → `AddRewardGold(100000)` | +100,000 gold | |
| P5 | Install-time override `scripts/Data/Player.as` with `XPScale 10.0` | A green beetle gives **120 XP** (not 12). If 12, script overrides are ignored → fall back to `_actor_stats.inc` scaling. If the game errors, note the message. | |
| P6 | Quest start effects `AddStartGold(5000)`, `AddStartExperience(1000)` | Accepting the Quartermaster's quest gives 5,000 gold and 1,000 XP immediately | |
| P7 | `AddMissionKillEnemyUnit(beetle_green, 3)` | The quest counts kills and completes on turn-in (5,000 XP) | |

## G: probe 3, `hw2cg_probe_guidance`

| Row | Check | Expected | Result |
|---|---|---|---|
| G1 | Additive `tweak/quests/<id>.mas` (no `world.mas` override) | The Guide's dialog appears with two quest offers (also confirms probe 2's NPCs) | |
| G2 | Quest tracking | Accepted quests are in the quest log; the tracked one's objective shows on the Tab overlay | |
| G3 | `WaypointAdd{Sprite waypoint-player-ping, ShowDistance}` at the node position | An arrow or marker toward the cave hole, an edge arrow when off-screen, distance text | |
| G4 | `WaypointAdd{AttachTo:[guide]}` | A marker that follows the Guide | |
| G5 | `ExploreMinimap{Radius 2000}` | The whole camp is revealed on the minimap on entry | |
| G6 | Additive `tweak/hw2cg_probe_guidance_travel.sval` with `<loader>TravelAgency::LoadMultiple</loader>` | Using the obelisk opens the "Probe Waystone" travel window | |
| G7 | Destination `conditional` on a flag | Before entering the cave: the destination is hidden or greyed (record which). After: it is listed and works (arrive at `from_waystone`). The never-set destination stays hidden or greyed. | |
| G8 | `AddMissionFlag` + level `SetFlag{State 2}` | Entering the cave completes the "find the cave" mission; hand it in to the Guide for 2,000 XP | |
| G9 | NPC with a single `<f>0</f>` Dialog | The Guide is talkable at **night** too (wait for night, or die once to jump the clock) | |
| G10 | `AnnounceText` on `LevelEntered` | Title and text show on each level entry | |

## E: probe 4, `hw2cg_probe_ending`

| Row | Check | Expected | Result |
|---|---|---|---|
| E1 | `SpawnUnit` Shock Widow in a bare custom arena | The boss spawns and fights normally (spits, lays eggs) without its official arena scripts | |
| E2 | `CreateBossBar{#Actors:[spawn, LastSpawned], Style default}` | A boss health bar appears and tracks damage | |
| E3 | `UnitDestroyedTrigger{#Units:[spawn, LastSpawned]}` | "Boss defeated" shows when it dies (use the middle statue to kill it instantly) | |
| E4 | `OpenPopupWindow{gui/slideshow/popup_end.gui, EndPopupWindow}` | The end popup appears 4 s later with Continue / Exit game; Continue closes it | |
| E5 | `OpenSlideShow{gui/slideshow/slideshows.sval:outro}` | The stock outro plays (it is skippable); note what happens after it | |
| E6 | `DamageUnits` with an `AllSpawned` feed | The middle statue kills the boss at once (a debug tool for later testing) | |
