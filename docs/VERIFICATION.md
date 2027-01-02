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
| K2 | Each probe is listed **once** in the scenario list (the source folder was removed after packing) | Open the scenario list | **→ M1.** |

## L: probe 1, `hw2cg_probe_lobby` (lobby, respawn, day/night)

| Row | Check | Expected | Result |
|---|---|---|---|
| L1 | `<players max="8">` | The lobby allows 8. With friends, a 5th to 8th player can join and the co-op HUD holds up. | ✅ |
| L2 | Three `<start>` levels | The new-game screen offers a choice: Town / Dungeon / Static sky. Each spawns at its default LevelStart. | ✅ |
| L3 | Forced `PERSISTENT_CHARS` | The character picker shows your **official ARPG characters** (shared pool 1000000) | ✅ <br>**Corrected by M1 (2026-11-27):** a custom scenario only offers characters made in that same campaign, not the official ones; the user calls it a game limit. See progression.md. |
| L4 | Town `SetRespawnPoint` on entry; die in the dungeon trap | The dead menu offers revive → you appear at **Probe Town**'s `town` start | ⚠️ - I didn't die I just appeared in town so not sure where the trap was <br>**Claude:** the trap was an invisible 64-px square, and its long instruction text was cut off. The probe now has a 128-px trap centred on the sign: walk into the sign. **Re-test.** <br>**Re-test 2026-11-26: ✅.** Walked into the sign → "You died! Where would you like to revive?" → revived in Probe Town. The button label showed **"?"** instead of the town name. `DeadMenu.as:56` builds it as `Resources::GetString(pt.name) + gold + time`. The official campaign passes a lang key (`.location.haarts`); we passed plain text ("Probe Town"). **Rule:** respawn-point names must be `.lang` keys. Check in M1. <br>**→ M8** (the revive name, now a .lang key). |
| L5 | Time jump on that revive | About +8 game hours (watch the sky, or the time if shown) | ⚠️ - I can't verify or have the patience for this or care tooo much |
| L6 | `WorldGameMode` with `_day.env` | The sky **does not change** over 5+ minutes | ✅ |
| L7 | `WorldGameMode` with `outside.env` | The sky **does change** over time (1 game hour = 2.5 min) | ✅ |
| L8 | `AllPlayersLevelExit` with `TimeTravelHours 0` | No time jump between town, dungeon and static sky | ✅ |
| L9 | Well → `UseTrigger` → `PotionRefill{State 1}` | Drink a potion, use the well: the potions refill | ✅ |

## P: probe 2, `hw2cg_probe_progression` (no persistence: fresh characters)

| Row | Check | Expected | Result |
|---|---|---|---|
| P1 | `GameEventTrigger{Event 10}` on character creation | The "Created-character event fired" announcement appears; you are level 2 | ✅ |
| P2 | Statue → `GiveExperience{Amount 2401000}` | Level 50 at once, for **every player** in the session, with stat points to spend | ✅ |
| P3 | Trainer query → `AddRewardTierUpgrade("master")` from apprentice | Tier becomes master directly; master equipment can be equipped | ✅ |
| P4 | Same prompt → `AddRewardGold(100000)` | +100,000 gold | ✅ |
| P5 | Install-time override `scripts/Data/Player.as` with `XPScale 10.0` | A green beetle gives **120 XP** (not 12). If 12, script overrides are ignored → fall back to `_actor_stats.inc` scaling. If the game errors, note the message. | ⚠️- I don't see text to tell me how many XP but I killed all the beetles and filled my EXP bar to 24% from level 2 starting. This works while I'm using custom classes too <br>**Claude: ✅ by arithmetic.** Level 2→3 spans 3,000 XP; 6 beetles × 120 XP = 720 = **24%**. Unpatched it would be 72 XP = 2.4%. So the install-time `Player.as` override **works** (IN-GAME 2026-11-26). |
| P6 | Quest start effects `AddStartGold(5000)`, `AddStartExperience(1000)` | Accepting the Quartermaster's quest gives 5,000 gold and 1,000 XP immediately | ✅ |
| P7 | `AddMissionKillEnemyUnit(beetle_green, 3)` | The quest counts kills and completes on turn-in (5,000 XP) | ✅ |
| P8 | Does a rebuild keep characters? (any generated campaign; two builds of `hw2cg_42` already gave two keys: see progression.md) | 1) Make a character in build A. 2) Reinstall A unchanged: is it offered? 3) Install B, which has the same id **and the same name** but slightly different contents: is it offered? If yes, the key follows the name, so names must stay stable across rebuilds. If no, it follows the contents, and every rebuild starts a new character pool. | ❌ **User 2026-11-27:** a new game on the rebuilt #42 offered no characters, including last night's, which was made on a build with the same name but older contents. **Characters follow the build**; any rebuild means fresh characters. Accepted as a game limit. |

## G: probe 3, `hw2cg_probe_guidance`

| Row | Check | Expected | Result |
|---|---|---|---|
| G1 | Additive `tweak/quests/<id>.mas` (no `world.mas` override) | The Guide's dialog appears with two quest offers (also confirms probe 2's NPCs) | ⚠️ - I chat with the guy and there's one quest to the dungeon unless that's what you're talking about <br>**Claude: ✅, with a finding.** The additive `.mas` loads. A dialog shows only the **first** prompt whose conditionals pass (`Dialog.as` ShowPrompt loop), so the beetle quest could never appear. The probe now chains it with `quest not finished`. Re-test optional. |
| G2 | Quest tracking | Accepted quests are in the quest log; the tracked one's objective shows on the Tab overlay | ✅ |
| G3 | `WaypointAdd{Sprite waypoint-player-ping, ShowDistance}` at the node position | An arrow or marker toward the cave hole, an edge arrow when off-screen, distance text | ✅ - It's not exactly an arrow but a meters away from the cave indicator so it's not exactly an arrow but it floats towards the cave |
| G4 | `WaypointAdd{AttachTo:[guide]}` | A marker that follows the Guide | ✅ |
| G5 | `ExploreMinimap{Radius 2000}` | The whole camp is revealed on the minimap on entry | ⚠️-what camp? It's just the one NPC and the dungeon downstairs just like how Hammerwatch 1 AE does minimaps. <br>**Claude:** inconclusive. The camp is too small to tell. It moves to M1, where it will be checked on a real-size level. <br>**→ M6** (a real-size floor). |
| G6 | Additive `tweak/hw2cg_probe_guidance_travel.sval` with `<loader>TravelAgency::LoadMultiple</loader>` | Using the obelisk opens the "Probe Waystone" travel window | ✅ You get a notice nowhere to fast travel if you haven't found the dungeon yet otherwise you have options |
| G7 | Destination `conditional` on a flag | Before entering the cave: the destination is hidden or greyed (record which). After: it is listed and works (arrive at `from_waystone`). The never-set destination stays hidden or greyed. | ✅ |
| G8 | `AddMissionFlag` + level `SetFlag{State 2}` | Entering the cave completes the "find the cave" mission; hand it in to the Guide for 2,000 XP | ✅ - we should add an indicator above the NPC that we can talk to him again to return rather than just ... above his head <br>**Claude:** NPC icons follow the quest state: `q` (available), `qo` (in progress), `e` (ready to hand in), `s` = speech "…" (finished or plain talk). See `NPCBehavior.as`. **Question pending:** when was the "…" showing? <br>**User 2026-11-26:** the "…" showed after *accepting* the quest, i.e. while it was in progress. That is the game’s in-progress icon (`qo`). Once the mission is solved it should switch to the hand-in icon (`e`). Confirm that switch in M1, and if `qo`/`e` are too subtle, add an explicit marker (a `WaypointAdd` on the quest giver once the quest is solved). <br>**→ M3** (the hand-in icon), with a waypoint marker on the quest giver as well. |
| G9 | NPC with a single `<f>0</f>` Dialog | The Guide is talkable at **night** too (wait for night, or die once to jump the clock) | ⚠️ - Can't prove it as night never comes <br>**Claude: ✅ by code (VERIFIED).** `NPCBehavior.GetDialog` picks the last entry with hour ≤ now. A single `<f>0</f>` entry therefore applies at every hour. |
| G10 | `AnnounceText` on `LevelEntered` | Title and text show on each level entry | ⚠️ It shows up but I notice some long text that announce end up cut off the screen a bit <br>**Claude:** rule adopted: Title ≤ 30 characters, Text ≤ ~50 characters, one line. Probe texts were shortened. |

## E: probe 4, `hw2cg_probe_ending`

**2026-11-26:** the first install was broken by my bug. Two scripts reused the ids of the left statue and its use-area, and the game log showed `Unit ID 12 replacement … -> UseTrigger`. So the spawn statue did nothing. Fixed and reinstalled, and `install.mjs --check` now rejects duplicate ids. **Re-test all E rows.**

| Row | Check | Expected | Result |
|---|---|---|---|
| E1 | `SpawnUnit` Shock Widow in a bare custom arena | The boss spawns and fights normally (spits, lays eggs) without its official arena scripts | ✅ |
| E2 | `CreateBossBar{#Actors:[spawn, LastSpawned], Style default}` | A boss health bar appears and tracks damage | ⚠️ - When you respawn, the health bar and damage tracker disappears but works initially <br>**Claude: known engine bug.** Stock bosses have a built-in `bossbar` block in their unit file. `CompositeActorBehavior.LoadParams` adds the bar only if the HUD already exists, and the devs left a comment: *"If the actor loads before the HUD exists then we won’t add the bar"*. A reload with the boss alive therefore loses the bar. (Our `CreateBossBar` was redundant for a stock boss.) **Rule:** a boss must never survive a reload. Spawn it by script when the fight starts; enter the arena with `ResetLevel` and no respawn point inside it. |
| E3 | `UnitDestroyedTrigger{#Units:[spawn, LastSpawned]}` | "Boss defeated" shows when it dies (use the middle statue to kill it instantly) | ✅ |
| E4 | `OpenPopupWindow{gui/slideshow/popup_end.gui, EndPopupWindow}` | The end popup appears 4 s later with Continue / Exit game; Continue closes it | ✅ |
| E5 | `OpenSlideShow{gui/slideshow/slideshows.sval:outro}` | The stock outro plays (it is skippable); note what happens after it | ⚠️ - I didn't see it I was a little stuck and click escape to cancel and kept playing but we're done <br>**Claude:** not needed. The stock outro is HW2’s own ~4-minute story credits. We end with the E4 popup (✅) and may write our own short slideshow later. |
| E6 | `DamageUnits` with an `AllSpawned` feed | The middle statue kills the boss at once (a debug tool for later testing) | ✅ |

## M: the M1 campaign, `hw2cg_42`

The first generated campaign: `npm run gen -- --seed 42 --install` (Steam running). It carries the M0 rows that needed a real level (G5, G8, the L4 revive name) and checks the new campaign flow. Seed 42 is the prison look: Ashford, Elder Maren, *The Sunken Gaol*, two floors, then the Shock Widow.

Play it once with **persistent characters** (the default; only characters made in this campaign are offered) and, for M2, once with a **fresh character** (`npm run gen -- --seed 42 --no-persist --install`).

| Row | Check | Expected | Result |
|---|---|---|---|
| M1 | Scenario list and lobby | "Hammerwatch 2 Campaign #42" is listed **once** (K2), allows 8 players, forces persistent characters, and offers one start: "The road to Ashford" | ✅ - Do note that persistent characters is only for players across the same exact campaign. Custom scenarios don't carry over game engine limit. <br>**Claude:** the game code points persistent characters at the official ARPG pool (`HW2GameMode.as:79`, pool `1000000`), and L3 showed your ARPG characters. **Question pending:** did the picker show your official characters here, or only ones made in this campaign? <br>**User 2026-11-27:** only characters made in this campaign; official-campaign characters can't be used (a game limit). Docs corrected (progression.md, DESIGN option, L3). |
| M2 | Start road, the first quest | Announcement "The Road to Ashford"; the minimap is revealed; a ping marker with a distance sits on the gap in the hedge at the north end. **"Find Ashford" is in the quest log and tracked** with both a fresh character (event 10) and a persistent one (the on-entry fallback). Two small groups of enemies stand on the road. | ⚠️ - I didn't see a single enemy. Also are we just doing grass and edges for simplicity vs something prettier (is that later)? <br>**Claude: fixed, re-test.** `_autostart` comes from `level_setup.pfb`, not the engine, and the road doesn't place that prefab, so `PlaceEnemies` never ran. It now runs from an on-start link. The plain grass, hedge and cobbles are on purpose for M1; M3 brings biomes, scatter and trails (the AE world builder). <br>**Re-test 2026-11-27: ✅** (enemies on the road). |
| M3 | Town arrival (**G8**) | Announcement "Ashford"; the ping points at the hole north of the plaza; an icon marker sits on Elder Maren. "Find Ashford" is now solved: **the Elder's overhead icon is the hand-in icon (`e`)**, not "…". Hand it in: +500 XP. | ✅ |
| M4 | The quest chain | After the hand-in, the Elder offers "Act 1: The Sunken Gaol" (one prompt at a time: the `q` icon). Accept it; the tracker shows "Descend into The Sunken Gaol". | ✅ |
| M5 | Town services | The Armory stall opens a shop and buying works. The well refills potions. The waystone, **before** entering the act, says there is nowhere to travel. | ✅ Shop opens but it wasn't obvious that was a shop so you'd need some NPCs or something to label better <br>**Claude: changed, re-test.** An Armorer NPC now stands behind the counter. Its dialog opens the same shop, and it has the shop icon overhead. <br>**Re-test 2026-11-27: ✅** (the Armorer). |
| M6 | Floor 1 (**G5**) | Announcement "The Sunken Gaol / Depth 1 of 2"; **the whole floor is revealed on the minimap**. The ping marker sits on the deeper exit, and that exit is the open one. "Act 1" finishes on arrival (+1,000 XP) and "Slay the Shock Widow" starts by itself. | ✅ |
| M7 | Ways back | On floor 1, the exits at the arrival point lead up to town (arriving by the hole). On floor 2, they lead up to floor 1, arriving at its deeper exit. Back in town, the waystone now lists "Act 1: The Sunken Gaol" and travel lands at floor 1's arrival point. | ✅ |
| M8 | Death (**L4** name) | Die on a floor. The revive button reads **"Ashford"** plus the cost, not "?"; reviving lands in the town centre. | ✅ |
| M9 | Boss arena | Floor 2's deeper exit opens "Lair of the Shock Widow". Stepping forward past the middle spawns the Shock Widow, shows "Slay the Shock Widow!", and the boss bar appears. | ✅ |
| M10 | Wipe and retry (E2 workaround) | Die in the arena: you revive in town (no respawn point in the arena). Go back down: the arena is fresh, the boss spawns again on step-in, **with its boss bar**. | ✅ |
| M11 | Victory (E3, E4) | Killing the boss: "Victory!" shows, "Slay the Shock Widow" is finished (+2,000 gold), a hole with a ping marker appears in the arena's middle, and the end popup (Continue / Exit game) opens 4 s later. Continue closes it; the hole leads to town. | ⚠️ Can't test but I remember auto killing and winning in another test as I'm too weak to kill the widow <br>**Claude: re-test with the debug build** (`npm run gen -- --seed 42 --debug --install`, listed as "#42 (debug)"). Cross the fight line so the boss spawns, then use the angel statue right of the arrival point: it kills the boss outright (E6). The Widow being too strong for a first act goes into M2's boss ladder. <br>**Re-test 2026-11-27: ✅** with the debug statue. |
| M12 | Save and continue | Quit in town, continue the save: quests, the waystone destination and the respawn point are all kept. | ✅ |

## C: checkpoints and fresh floors (M2, planned)

Checked on the first M2 campaign. See DESIGN.md, Checkpoint spacing.

| Row | Check | Expected | Result |
|---|---|---|---|
| C1 | Clear a floor, go up, come back down through its deeper exit (`ResetLevel`) | Same room, **fresh enemies**, loot spots rolled again; the deeper exit is still the one the waypoint marks | |
| C2 | Waystone destination with `reset-level` true | The checkpoint floor is fresh on arrival; its checkpoint stays listed at the waystone | |
| C3 | Climb back up to a cleared floor (no reset) | It is as you left it: cleared, opened chests stay open | |

## B: probe 5, `hw2cg_probe_bosses` (the boss ladder)

Each start level is one stock boss in a bare generated arena, the same builder the campaign uses: `npm run probe:bosses`, then `node probes/install.mjs hw2cg_probe_bosses`. No persistence, so make a fresh character. The Shock Widow (E1) is the control. **Test kit:** a new character becomes level 50 on creation (P2), and the armour statue left of the arrival point makes you invulnerable for 30 minutes and refills potions. The first kit used `ToggleImmortality`, which did nothing (B5): `Actor.SetImmortal` is empty for players, only enemies implement it. Now `DamageUnits{Damage 0, Buff}` gives you a buff the probe ships in `tweak/hw2cg_probe_bosses_testkit.sval`, the stock `potion_archibald` shape (damage taken ×0, the barrier effect) lasting 30 minutes (row B9). For each boss: step past the middle so it spawns, watch it fight for a bit, then use the angel statue right of the arrival point to kill it.

**Expected for every row:** it spawns, moves and uses its attacks, has a boss bar, the statue kills it, "<boss> defeated" shows, and a hole appears. Note anything odd: it stands still, can't be damaged, waits for an arena event, or is missing its adds. A ❌ marks the boss `broken` in `catalog/bosses.ts`, and the ladder skips it.

| Row | Boss | Official arena does | Result |
|---|---|---|---|
| B1 | Commodore Sinkage (1,200 HP) | Spawns him directly; answers his `summon_reinforcements` with six raiders (the generated arena does too); ship cannons | ✅ - his 6 raiders come. THey just surround me and can't take damage but I suppose its what they do. I don't see any cannons as we got no cannons but does it matter? |
| B2 | Barrington (6,000 HP) | Levers, an armchair intro, teleports | ✅ - he comes he fights and I kill him |
| B3 | Dace Arden (15,000 HP) | Bells, ghost shooters, skeleton spawn points | ✅ |
| B4 | Malgar (18,000 HP) | Duplicates, glyphs; he may be "defeated" by an event rather than killed | ✅ (2026-12-05, after the fix) - he works. First pass ⚠️: frozen and unhittable, no `malgar_wp` nodes. |
| B5 | Judge Supreme (35,000 HP) | Laser pillars, a throne, moving units | ✅ - he fights. First pass: no HP bar (fixed with `CreateBossBar`), and the old `ToggleImmortality` statue did nothing (B9). |
| B6 | Blight the Horrible (50,000 HP) | A Doombringer phase, meditation spheres, healing crystals | ✅ (2026-12-05, after the fix) - he works. First pass ⚠️: invincible, nothing triggered (no `event_intro`). |
| B7 | Doombringer (60,000 HP) | Lightning on buildings, death animations | ✅ (2026-12-05, after the fix) - he works. First pass ⚠️: a silhouette that never came down (no intro or side flags). |
| B8 | Archibald Steelwill (100,000 HP) | Formations (sentries, shield wall, spear wall, warlocks), a scripted yield | ✅ (2026-12-05) - the legion fight works; beaten through all four waves. First pass ❌: nothing to fight. |
| B9 | The test kit's armour statue (any boss) | — | ✅ (2026-12-05) |

**Fixes after the first pass (2026-12-04),** read from each boss's state machine and its `levels/boss_repeat/_boss_*_repeat.lvl`, with the AE generator's HW2 boss port as a guide (it hit the same stalls). Every 150–300 ms a boss takes the first state whose transitions pass, and a state with `state-charges 0` can be stayed in but not entered (`StateActorBehavior.as`). Replayed 2026-12-05: all work. Long fights weren't played to the end (low damage against the sponges); the kill statue ended them.
- **B4 Malgar:** once you come within 160 px he drops into `state_patrol`, untargetable, walking his arena's `malgar_wp` path nodes. There were none, so he stood frozen. The arena now lays a loop of twelve. Expected: he vanishes, runs the loop, and reappears to strike.
- **B5 Judge:** his unit has no `bossbar` block (the others do); his arena raises `CreateBossBar`. The arena now does too. Expected: a health bar.
- **B6 Blight:** `state_start` is immortal until `event_intro` re-arms the skill that ends his meditation; his arena sends it. The arena now sends it 1 s and 3 s after he spawns. His later sphere ends by itself: only his arena sets the flag `event_sphere` that holds it. Expected: he stops meditating and fights, and can be hurt.
- **B7 Doombringer:** `state_intro` (immortal, flying high) holds until the flag `doombringer_introduced`; every attack needs `west_side` or `east_side` (they fire into an arc facing in). He now spawns perched on the west wall with both flags set. Every 45–60 s he takes off: our arena answers with a short flight that lands him back on his perch (flags `flying`, `landing`; nodes `flying_transition_wp`, `landing_wp`). Expected: he fights from the west wall; stand east of him. Note whether he lands again after taking off.
- **B8 Archibald (legion):** his fight is the soldier formations his arena spawns until he yields (196 script nodes), and his yield state checks for the official level paths, so he can't yield in ours. The arena now runs his legion: he stands immortal at the back, four waves of his soldiers attack (6, 6, 8, 10: footmen, defenders, sentries, warlocks), each wave counted down by a `Variable`, a few seconds' breather between waves. When the last falls: "The legion is broken", he fades out, and the victory runs. The angel statue ends the legion at once. Expected: the waves come in turn, his soldiers fight (not stand in formation), and the victory fires after wave 4.

## A: the M2 campaign

`npm run gen -- --seed 42 --debug --install` (the debug statue sits in every arena). Four acts of three floors, apprentice to master; checkpoints at depths 4, 7 and 10.

| Row | Check | Expected | Result |
|---|---|---|---|
| A1 | Act boss → next act | After an act boss dies: "Act N cleared", two holes ("To town" and "Onward") with a marker on Onward. Onward leads to the next act's first floor. There, "Act N+1" finishes by itself and "Slay <next boss>" starts. | |
| A2 | Checkpoints | Depth 4's announcement says "Checkpoint!". Back in town, the waystone lists "Act 2: …, depth 1" and travel lands there. Depths 2, 3, 5 and 6 are never listed. | |
| A3 | Shop tiers | Before act 2, the Armorer and the stall sell apprentice stock. After reaching act 2, adept stock (and so on per act). | |
| A4 | Tiers and enemies | Each act's enemies are visibly tougher; the floor announcements say "Act N, depth M of 3." | |
| A5 | Final boss | Only the last act's boss opens the end popup; its arena has just the "To town" hole. | |
| A6 | Tier-ups (default on) | When the act 1 boss dies, the boss quest completes and every character becomes adept (the tier-up notice; adept gear can be equipped). Act 2's boss gives expert, act 3's master; the final boss gives none. With `--first-act-tier expert`, handing in "Find <town>" raises everyone to expert. | |
| A7 | Late joiner tier catch-up (needs a second player) | Player 2 joins while the party is in act 3 and creates a character there: they become expert (act 3's tier); nobody else changes. A character created in town or act 1 gets nothing extra. | |

## S: progression options (M2, planned)

The XP multiplier and the start kit (DESIGN.md, Progression options; discovery/progression.md, The start kit). Normal difficulty, Workshop mods off (they change XP and gold). Two builds of seed 42; each rebuild means fresh characters (P8):
- **XP build** (S1): `npm run gen -- --seed 42 --acts 1 --floors 1 --xp 10 --install`.
- **Kit build** (S2–S4): `npm run gen -- --seed 42 --acts 1 --floors 2 --start-level 15 --start-tier expert --start-gold 5000 --install`. S4 needs a second player.
- **Endgame build** (S5): `npm run gen -- --seed 42 --endgame --install`.

| Row | Check | Expected | Result |
|---|---|---|---|
| S1 | XP ×10 through the generated `Player.as` patch (P5's lever, now made by `--install` from your own file) | A new level-1 character: each road kill gives 10× its stock XP, so the bar fills about ten times faster than on a plain build (for a green beetle, 120 XP instead of 12). The "Find <town>" hand-in gives 5,000 XP, not 500 (quest XP is scaled by the generator). | |
| S2 | Start kit on a new character (event 10, then the hidden kit quest force-finished) | Right after creating the character: level 15 (196,000 XP), tier expert (expert gear can be equipped), 5,000 gold. Note whether a "Quest complete: Provisions from <town>" announcement shows, and that the kit quest is **not** listed in the quest log. "Find <town>" still starts. | |
| S3 | Once per character: the repeat-reward flag (`hw2cg_42_start_kit_given`, a character flag) | Save and quit, continue: no second kit (still 5,000 gold if nothing was spent). With persistence on, start a **new game** of the same build with the same character: no second kit either. Then create a second character in a new game: it gets the kit. | |
| S4 | A late joiner, in any level | Player 2 joins while the host is on a floor (not the start road) and creates a character: player 2 gets the kit; the host's level, tier and gold don't change. | |
| S5 | Endgame start (`--endgame`) | A new character is level 50, master, 100,000 gold, with eight epic master pieces in the inventory (S6). Act 1's enemies are master (the first act follows the start tier), so the stall sells master stock from the start. | |
| S6 | Start gear (`--start-gear rare --start-tier adept`) | A new character finds eight rare adept pieces in the inventory (main hand, off hand, head, chest, hands, feet, two accessories), rolled for their class, and can equip them. Once per character, like S3. `AddRewardEquipment` (the `GiveEquipment` effect) is used by stock quests but untested by us. | |

## O: probe 6, `hw2cg_probe_outdoor` (outdoor zones, M3)

One generated zone per biome, chained in a loop (probes/README.md, Probe 6; discovery/outdoor-levels.md). Built by the campaign's own builder: `npm run probe:outdoor`, then `node probes/install.mjs hw2cg_probe_outdoor`. No persistence. Fresh characters are fine; the enemies are apprentice beetles.

| Row | Check | Expected | Result |
|---|---|---|---|
| O1 | Solid `:Physics_Rectangle` fences (`sensor f`, shots through) | You can't walk off the land: not into the sea past the cliffs, not past the far end of a road. Arrows and spells fly over the fence. Enemies can't leave either. | ✅ (2026-12-14). The desert felt like an invisible wall, though you can't leave. <br>**Claude: changed, re-test.** The desert's low ground looked walkable sand; it is now strewn with basalt boulders and pebbles, as aridara's is (`lowScatter`). |
| O2 | Cliff rims (the AE anchors on HW2's pieces) | The land reads as raised ground with a cliff edge all round: lips line up with the ground's edge, south faces hang below it, corners join, no floating or doubled pieces. You stop at the lip, not a tile early or late. | ✅ (2026-12-14), though sometimes you seem to walk on water. <br>**Claude:** the water tiles draw their edge over the last strip of land (water is the higher layer), so standing at the edge looks like standing in the water. Left as is. |
| O3 | Tile layers per biome | Each zone has its own ground, with patches of a second ground and small patches over it. **The trail is clearly visible** all the way. Note any biome that looks wrong (especially desert and snow, which are new). | ✅ (2026-12-14) |
| O4 | The beach (Palm coast arrival) | Sand runs into the water with foam at the edge and no cliff; a fence stops you at the water's edge. Where the beach meets the cliffs, there's no gap to slip through. | ⚠️ (2026-12-14) You can't get off, but wading three rows out felt like walking on water. <br>**Claude: changed, re-test.** The beach's fence is now on the first water row. |
| O5 | Scatter | Trees, rocks and ground cover in clumps; dense but never across the trail. Solid props block you about where they're drawn. | ✅ (2026-12-14), but some trees drew as pink silhouettes (highlands). <br>**Claude: fixed, re-test.** It was `tree_oak_shadowed`, whose shadow sprite has no material; no stock level uses it. Dropped, with the other props no stock level or prefab places (`tree_oak_red`, `desert_peak`, `flower_sun`); a test now requires every scatter prop to be one stock places. |
| O6 | Cave mouths | In the Highlands and the Desert, the trail ends at a cave mouth in a small rock outcrop: walking into it changes level. Arriving in the Woods and the Snowfields, you stand just in front of a cave mouth. | ✅ (2026-12-14) The cave mouths work. |
| O7 | Envs and regions | Coast, highlands and desert: fixed day. Woods: fixed bright night, with lights along the way. Snowfields: day with snow falling. Note each zone's music and its name on the death screen. | |
| O8 | Minimap | On entry, the whole zone is revealed: land, cliffs and water are readable. | |
| O9 | Enemies | Three packs stand beside the trail in each zone. | |
| O10 | Town plaza and start road (any campaign build) | The cobbles now show: the town's plaza and the start road's middle are paved, not grass. | |

## Z: starts and act zones in the campaign (M3)

The outdoor zones wired into a real campaign (DESIGN.md, Start zone and Act). Three builds, each two short acts with the boss-kill statue, so the act-to-act way is quick:
- **Beach build** (Z1, Z4–Z7): `npm run gen -- --seed 61 --start beach --acts 2 --floors 1 --debug --install`
- **Escape build** (Z2): `npm run gen -- --seed 62 --start escape --acts 2 --floors 1 --debug --install`
- **Desert build** (Z3): `npm run gen -- --seed 63 --start desert --acts 2 --floors 1 --debug --install`

| Row | Check | Expected | Result |
|---|---|---|---|
| Z1 | Beach start | The lobby offers "Shipwrecked near <town>". "Shipwrecked!" shows; a rowboat and barrels, crates and planks lie on the sand by you. "Find <town>" is tracked. A trail leads to a road off the north edge, into the town. | ✅ (2026-12-14, hw2cg_61: "seems alright") |
| Z2 | Prison escape (**the floor's way up stays shut**: ASSUMED, the stock exits start disabled until a script enables them) | "Escape from the cells". You start in a small prison room; "Escape!" shows; the exits round the arrival point don't take you anywhere. The ping leads to the revealed deeper exit, which comes out of a cave mouth on the surface ("Free at Last"). That cave mouth leads back into the cells. A road north leads into town. | ✅ (2026-12-15, hw2cg_62: "seems fine on the prison"; then through act 1, the boss and on to the astral victory) |
| Z3 | Desert start | "Lost in the desert". "Lost in the Sands" shows; a trail between basalt cliffs, rocks on the sand beyond them; a road into town. | ✅ (2026-12-15, hw2cg_63: "seems fine") |
| Z4 | Act zone, the way in | The town's hole lands you in front of a cave mouth outdoors, in act 1's biome, with "<act name>" and "Find the cave mouth into <act>." The act quest finishes there. Four packs of the act's enemies line the trail; the cave mouth at the end leads to the first floor. | ✅ (2026-12-14, hw2cg_61: "seems alright") |
| Z5 | Act zone, the ways back | The cave mouth you came out of leads back to town. On the first floor, the exits round the arrival point lead up into the zone, in front of the cave mouth into the floor. | ✅ (2026-12-14, hw2cg_61: "seems alright") |
| Z6 | Into act 2 | Kill act 1's boss (the statue): its "Onward" hole leads into act 2's zone, in a different biome. | ✅ (2026-12-14, hw2cg_61: "seems alright") |
| Z7 | Fresh going down | Clear part of the zone, go back to town and down the hole again: the zone's packs are back. | ✅ (2026-12-14, hw2cg_61: "seems alright") |

**Fixes after the play notes (2026-12-15).** One build: `npm run gen -- --seed 67 --start road --acts 2 --floors 1 --debug --install` (act 1's zone is coast, act 2's snow).

| Row | Check | Expected | Result |
|---|---|---|---|
| Z8 | Coast zone art (hw2cg_62's "map art looks weird") | Act 1's zone: the cave mouth sits in a grey granite crag with rounded top corners and a palm or rock or two on top, in a wide stretch of sand (no thin ledge between it and the sea). The grass patches fade out through sparse grass into the sand; the trail is grey river stones, not orange cobbles. | ✅ (2026-12-15, hw2cg_67: "the rest are fine") |
| Z9 | Lit boss arenas (hw2cg_61's "dark and hard to see") | Both arenas are lit across the whole floor (a grid of 30 warm lights): the boss, its shots and the floor's edges are easy to see everywhere, while the room still looks like a dark hall. | ✅ (2026-12-15, hw2cg_67: "the rest are fine") |
| Z10 | The desert start's oasis: `npm run gen -- --seed 68 --start desert --acts 2 --floors 1 --debug --install` | Off the trail, a small pool of clear water with light foam at its edge, a ring of sparse grass, palms and reeds round it. You can wade into its first row (with the water step sound) but no further; shots fly over it. | ✅ (2026-12-15, hw2cg_68: "the rest are fine") |
| Z11 | The quest chain, and no XP farming at the giver. An overpowered build (level 50, legendary gear, apprentice enemies in act 1): `npm run gen -- --seed 70 --start road --acts 2 --floors 1 --debug --endgame --start-gear legendary --first-act-tier apprentice --install` | **(a) Talking to the giver:** "Find <town>" hands in and "Act 1" starts by itself, with nothing to accept. Entering act 1 completes it and starts "Slay <boss>"; the kill completes that and starts "Act 2". Back in town, the giver has no Accept and pays nothing. **(b) A new game, walking past the giver** into the hole: "Find <town>" and "Act 1" both complete on arrival and "Slay <boss>" starts. The game log has no `Couldn't find quest` and no `Null pointer access`. | ✅ (2026-12-19, hw2cg_70: "Quest work"; the game log shows (a): each quest starts the next, no `Couldn't find quest`. (b) isn't in the log) |
| Z12 | Act 2's enemies fight (hw2cg_70 filled it with friendly knights): the Z11 build with `--seed 71` | Every pack in act 2's zone and floor attacks you. | ✅ (2026-12-19, hw2cg_71: "At least enemies attack") |
| Z13 | The waystone always works (hw2cg_71: "Fast travel isn't working"; its list was empty, as 2 floors hold no checkpoint): `npm run gen -- --seed 72 --start road --acts 2 --floors 1 --debug --endgame --start-gear legendary --first-act-tier apprentice --install` | After entering act 1 and coming back, the waystone lists act 1. After act 1's boss dies it lists act 2 as well, **even if you take "To town" without setting foot in act 2**. Travel lands at that act's entrance. | ✅ (2026-12-19, hw2cg_72: "At least the fast travel works now") |
| Z14 | The town's hole leads to the furthest open act (hw2cg_71: "repeating the whole thing"; it always led to act 1), same build | Kill act 1's boss, take "To town", walk to the hole: its floating label names act 2, there is one exit prompt, and it leads into act 2. You never fight act 1's boss again unless you pick act 1 at the waystone. | ✅ (2026-12-19, hw2cg_81: "all is good"; the log goes act 1's boss → town → act 2, with no act 1 in between. It doesn't say whether by the hole or the waystone) |
| Z15 | The victory screen (hw2cg_71: none seen; the hole home opened 2.5 s before it). **ASSUMED: a scenario can ship its own `.gui`.** Same build | About 1.5 s after the last boss dies a "Victory!" window opens, with three lines of text and one **Continue** button. The hole home opens only after it. Continue (and Escape) close it, and you can move again. Back in town the giver congratulates you. The game log has no `Null pointer access`. | ✅ (2026-12-19, hw2cg_81: "all is good"; the log has no script error after the last boss, then the town and the giver's dialog) |
| Z16 | The Hookshot, given to the party in every level (hw2cg_72: stuck in a flooded prison room). Same build with `--seed 81 --theme prison` | A few seconds into a new game, "You have a Hookshot" shows, with the game's own Hookshot tutorial. It's under Skills in the skill wheel, and can be bound to a key there. On a prison floor with water (the game rolls the pieces, so not every time), aiming it at a hook point pulls you across and out of the water. You get only one, also after saving and continuing. | ✅ for receiving it (2026-12-19, hw2cg_81: it was in the skill bar, and the log sets its flag). Crossing water with it isn't confirmed |
| Z17 | Prison lever gates (hw2cg_81: "dead fucking end"). `theme_prison/x_512_2f.pfb` is a cell block with 8 levers; arriving from the east, both gates are shut and every lever is behind bars | Shooting a lever through the bars opens its gates: the bars are `shoot-through`, and the levers have a `UnitDamagedTrigger`. | ✅ (2026-12-19, hw2cg_81: got through after this advice, "Perfect all is good"). Nothing in the game tells the player, so it still reads as a dead end: fixed by opening the gates on arrival, row Z18 |
| Z18 | Prison lever gates open by themselves (the fix for Z17): `npm run gen -- --seed 94 --start road --acts 2 --floors 1 --theme prison --debug --endgame --start-gear legendary --first-act-tier apprentice --install` | About a second after you arrive on a prison floor every gate that belongs to a lever is unlocked (a gate near you makes the unlock sound) and opens when you walk into it. Doors that ask for a key stay locked. Pulling or shooting a lever does no harm. The game rolls the pieces, so not every floor has gates. The game log has no script error. | ☐ |
| Z19 | Townsfolk and random lines: `npm run gen -- --seed 96 --start road --acts 2 --floors 1 --theme prison --side-quests some --debug --endgame --start-gear legendary --first-act-tier apprentice --install` | Three townsfolk stand in town, a Hunter, a Warden and a Peddler, each lit and not in the way. With no job to offer (after taking or finishing it) they chat: talking again gives another line now and then, never an empty box. After act 1's boss the lines change and name the boss; after the last boss they change again. | ✅ in part (2026-12-23, hw2cg_96: "this works", dialogue is back). The lines after a boss and after the victory are not seen yet |
| Z20 | Kill job (the Hunter), same build | Accepting it shows "Kill N <race> in <act>" in the tracker, and kills in the act's zone and floor count. At N it finishes where you stand and pays gold and XP. Back in town the Hunter thanks you and doesn't offer it again. | ✅ (2026-12-23, hw2cg_96: started, solved and finished once in act 1, from the game log) |
| Z21 | Hunt job (the Warden), same build. **ASSUMED: `UnitDestroyedTrigger` on a script-spawned target, in a random room** | Once taken, the act's floor says "Your quarry is here" about 5 s after you arrive, and a marker leads to the leader, with a few guards. The marker can be reached. Killing the leader removes the marker, finishes the job and gives a rare piece of gear. Without the job there are only the guards. | ✅ (2026-12-23, hw2cg_96: started, solved and finished once in act 1, from the game log) |
| Z22 | Find job (the Peddler), same build | Once taken, a marker on the act's floor leads to the lost thing, lying where it can be reached. Using it makes it vanish, removes the marker, finishes the job and pays gold. | ✅ (2026-12-23, hw2cg_96: started, solved and finished once in act 1, from the game log) |
| Z23 | Side quests never block: same build | Both acts can be finished without taking a job. Act 2's jobs show up only after act 1's boss. An untaken act 1 job is still offered, after act 2's is done. | ☐ |
| Z24 | Save and Continue on a floor with a hunt under way, before killing the leader. **Changed 2026-12-23, ASSUMED:** the leader's own death trigger may be lost in the save, so once a saved `Variable` says he is already out, entering again also listens for any death of his kind (`GameEventTrigger` 11, as Archibald's stock arena counts his soldiers) | After Continue the marker is back, and killing the leader finishes the job, once. If one of the act's packs holds another leader of the same kind, that kill may count too. If nothing finishes it, entering the floor again from above resets it. | ☐ |
| Z25 | Who has a job (hw2cg_96: "it isn't clear"). Any build with side quests | In town a marker hangs over the head of every townsperson with a job on offer, and over the giver while they have the main quest. You see it from anywhere in town (at the screen's edge when they are off screen) and it stays when you stand next to them. Walking up shows "Has a job for you!". Accepting the job takes the marker down at once. After act 1's boss it is back for act 2's jobs. | ☐ |

**Notes from the hw2cg_61 play (2026-12-14):**
- The boss arenas are dark and hard to see. To do: light them (more lights, or a brighter env than the theme's `grotto.env`). ROADMAP M4. Fixed 2026-12-15, row Z9: our arenas used `boss_challange.env` (ambient 50/0/25) with four 260-px corner lights; the stock arenas light a dark env with 20–30 lights of about 300 px.
- Idea: port some of the stock towns now and then, so the town looks nicer than our hedge-and-cobble square. ROADMAP M4.
- hw2cg_62 (2026-12-15): act 1's zone (coast) "some map art looks weird". From the screenshot, the likely culprits: the cave-mouth outcrop is a hard 10×6 box of silt cliff with flat sand on top; the grass_1_default patches sit on the beach as big green blocks with stepped edges; a thin sand strip runs between the water and the cliff rim; the desert_cobble trail reads as an orange smear. ROADMAP M3. A render of the zone showed the thin strip: the arrival outcrop sat at the island's narrow south tip, and the box of land forced round it left one- to three-tile ledges rimmed by cliffs. Fixed 2026-12-15, row Z8.
- hw2cg_62: the full chain plays: prison, surface, town, act 1 zone, floor, boss, victory (the astral place).
- Idea: random dialogue for the NPCs. ROADMAP M4.
- Idea, later: bigger open-world maps; the zones feel a bit small. ROADMAP M3.
- hw2cg_68 (2026-12-15): after act 1's boss, the giver's "Act 1" prompt could be accepted over and over, each time paying its XP. **Cause (2026-12-19, from the game logs):** every quest was created before the quest it rewards, so `GiveQuest` held a null quest. Finishing "Act 1" paid the XP, then threw a null pointer access; the dialog never closed and "Slay <boss>" never started. See quests-dialogue-npcs.md. Row Z11.
- hw2cg_69 (2026-12-15): a first fix gave "Find <town>" a quest reward too, which put the same crash on the town hand-in: worse. Reverted the same day; redone on 2026-12-19 with the order fixed.
- hw2cg_95 (2026-12-19): no dialogue and no quests at all. **Cause (game log):** the kill job used `AddMissionKillEnemyUnits`, which the game's own helper mangles, so the quest file didn't compile and every quest and dialog was missing. Fixed the same day, with a test; rows Z19–Z24 moved to seed 96. See quests-dialogue-npcs.md.
- hw2cg_96 (2026-12-23): act 1's three jobs work. The run stopped before act 1's boss, so Z18, Z23, Z24 and act 2 are open. Two notes, **built on 2026-12-23** (row Z25), not played yet:
  - **It isn't clear which NPCs have a quest;** the user expects an exclamation mark or similar, as in the official campaign. By code (`DialogDef.as`, `NPCBehavior.as`) a townsperson with a job should already show the game's quest icon overhead, so first check whether it shows at all or is just easy to miss. ROADMAP M4.
  - **Side quests have no turn-in.** This is by design (`SetTurnIn(false)`: paid on the spot, no walk back), not a leftover of the earlier quest bugs. The user is fine with keeping it.
- hw2cg_206 (2026-12-24, default options): works so far through the first 2 floors, quests included. Not reached yet: floor 3, act 1's boss and everything after it. One note:
  - **The town is boring:** the user expected a proper town. No square at all, says the user. Changed the same day: the default is one of the official towns (`town: random`), and the square only comes when asked for. If a town fails F4–F7, take it out of the draw. ROADMAP M4.
- hw2cg_205 (2026-12-24): the forest camp works as a town, and the campaign was beaten: "perfect no problem". The game log shows no error either. Dying and coming back (F6), the houses (F7) and the extra loot (F27) were not mentioned by name, so those rows stay open.
  - **"Why do we still have blank boss arenas?"** They were bare rooms, built to prove each boss fights outside its official arena. Answered the same day with a look per boss (rows F28–F30); #201–#204 and #206 were repacked with the new rooms the same evening; #205 still has the bare ones.
- hw2cg_204 (2026-12-24): the town (Aventurine) works, and the allies fight alongside the party. The bosses' own war (F21, F22) and the frame rate (F23) are not reported yet. Two ideas from the user are in ROADMAP, "Ideas for later": a town overrun by monsters that you free first, and respec.
- **hw2cg_194, The Long Road (2026-12-31, with friends): played through to the end. "PERFECT BALANCE."** The user's words: XP ×6 was perfect as a default, the boss fights perfect, leveling and scaling "everything perfect". This is the balance to measure other campaigns against.
  - Settings (`demos/1-the-long-road.txt`): XP ×6, 4 acts of 3 floors, a start at level 1 with nothing, a checkpoint every 2 floors, medium zones, loot high, up to 3 side quests per act, trainer and quest shops on, one boss per arena (Sinkage, Shock Widow, Judge, Doombringer), Haart's Landing, beach start, victory slides.
  - The game log: about 3 h 15 min from the first save to the last, no crash, no script exception, no missing quest.
  - **"After beating the dragon, we got the pop up for how the campaign starts."** The story screens worked, but "How it began" was the first of the three at the end. Moved to the start level on 2026-12-31 (row F35); the end keeps the other two.
  - **The vendors opened only after the last boss.** Each townsperson's open job came before their shop, and every new act gave them a new job. Changed on 2026-12-31: one finished job opens the shop for good, and a job under way no longer hides it (row F14).
  - Not mentioned by name, so still open: the trainer (F12, F13), Haart's Landing (F4–F7), the medium zones (F1–F3).

## F: the finish-roadmap run (2026-12-23)

Everything here is an option that is off by default, except the official towns and the boss arenas' looks, which are the default since 2026-12-24. Seen in play so far: all of #205, and the town and the soldiers of #204.

Installed on 2026-12-23. All but the last start at level 50 with legendary gear, two acts of one floor, and a statue in each arena that kills the bosses.

| Build | Options | Rows |
|---|---|---|
| #201 (repacked 2026-12-24 with Haart's Landing as its town) | `--start road --theme prison --side-quests some --quest-shops --zone-size large` | Z18, Z19, Z23–Z25, F1–F3, F14, F15 |
| #202 | `--hub acts --town haarts --trainer --start-tier apprentice --victory-slides` | F4–F7 (Haart's Landing), F8–F12, F24 |
| #203 | `--bosses-per-arena 3 --town scalem --trainer --zone-size medium` | F4–F7 (Scalem), F13, F16–F18 |
| #204 | `--total-war --town aventurine` | F4–F7 (Aventurine), F19–F23 |
| #205 | `--town camp --loot high --day-night off --start road` | F4–F7 (the forest camp), F27. **Beaten with no problems (2026-12-24)** |
| #206 | none: a normal campaign (built when the square was still the default) | nothing old broke. Good so far: first 2 floors and quests (2026-12-24) |

Each of the first five is `npm run gen -- --seed N <options> --debug --endgame --start-gear legendary --first-act-tier apprentice --acts 2 --floors 1 --install`.

**Bigger outdoor zones.** Any build with `--zone-size large`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F1 | A large zone, start to end | Clearly bigger than before, with one wide trail that winds to the exit and narrower side trails. The way-forward marker shows the whole time, also from far away. You never have to take a side trail. The frame rate stays as good as in a small zone. | ☐ |
| F2 | The sites. **ASSUMED: our scattered chests and camps look right** | Side trails end at a camp (fire, log, crates), a shrine (a statue between two braziers, gravestones), a clearing (crates and barrels) and raised plateaus. Each has a chest of the act's tier that opens, and a pack guarding it. No prop floats, overlaps another or blocks its chest. | ☐ |
| F3 | Plateau stairs. **ASSUMED: `_stairs.unit` in a generated south face can be walked** | You can walk up the stairs in the middle of the plateau's front, open the chest on top and walk down again. You can't leave the top anywhere else, or get stuck. Enemies may follow you up. | ☐ |

**Stock towns** (discovery/towns.md). A default campaign has one of them. One build per town: `--town haarts`, `scalem`, `aventurine` or `camp`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F4 | The town loads. **ASSUMED: a level put together from an official one's scenery plus our scripts works** | The town looks like the official place, with houses, trees and ground, and a rough hedge closes it off. No black gaps inside the hedge or at the screen's edge. No official NPCs, quests or enemies, by day or by night. | ✅ in part (2026-12-24, hw2cg_205, the forest camp: "town is working"; hw2cg_204, Aventurine: "town works"). Haart's Landing and Scalem are open |
| F5 | Our services in it | The announcement says which way is down, and the marker leads there. The hole, waystone, stall with its shopkeeper, well, giver and townsfolk all stand on open ground and work as in the square town. | ☐ |
| F6 | Coming back | Dying and reviving, "To town" from an arena, and coming up from an act all land on open ground in the town. | ☐ |
| F7 | Houses | Doors open and you can walk in and out. You can't get stuck inside, or out past the hedge. | ☐ |

**A town per act** (hub model B). `--hub acts --acts 2 --floors 1`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F8 | "Onward" after act 1's boss | You arrive in a small town with its own name, two houses you can enter, a well, a waystone, a stall with a shopkeeper, the giver and the townsfolk. The marker leads to the hole between the houses. **ASSUMED: `house_stone_1_*` prefabs look right on every ground** (snow shows no white over their floors). | ☐ |
| F9 | Its shop | The stall and the shopkeeper sell the act's tier; the main town still sells act 1's. | ☐ |
| F10 | Dying in act 2 | The revive button shows the act town's name, and you wake up there. Going up from act 2's first level also leads there. | ☐ |
| F11 | The waystones | The act town's lists the main town and the checkpoints; the main town's lists the act town once act 1's boss is dead. Neither lists the town you are in. The main town's hole then leads to the act town, not back into act 1. | ☐ |

**Trainer and quest shops.** `--trainer --quest-shops --side-quests some`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F12 | The trainer, below master tier | At level 5 / 15 / 30 with 1,000 / 5,000 / 10,000 gold they offer the next tier; accepting takes the gold and raises only your tier. Without the level or gold they say what is missing. | ☐ |
| F13 | The trainer, unlearning | At master with 30,000 gold they offer to make you forget your skills. Accepting takes the gold and gives the skill points back. | ☐ |
| F14 | A townsperson after their job is done. **ASSUMED: a shop file of our own with the game's loot tables loads** | Talking to them opens a shop: the hunter sells weapons and healing, the warden armor and keys, the peddler trinkets and potions, of the newest open act's tier. A new job of theirs is offered first; once it is taken, the shop is there again. So every vendor with one job done sells before the next boss. | ⚠️ 2026-12-31, hw2cg_194: the shops open, but did so only after the last boss. Changed the same day, play again |
| F15 | Main path untouched | The campaign can be finished without ever talking to the trainer or doing a job; the Armory sells from the start. | ☐ |

- hw2cg_352, Lords of the Sands (2027-01-01, a rogue alone): ✗ the skeletons of act 1 are overwhelming at level 8. "I'd honestly expect to find thieves in the desert"; the level 8 start is fine. Cause: we gave a race the lowest tier of its units, and the horde's guard is its only adept one; all others are expert (350 to 600 health, against 200 to 320 for most thieves). Fixed 2027-01-01: the horde is expert, and the preset's adept enemies are thieves. The official route is left as it was. **To play: hw2cg_354**, thieves on the road and in act 1, a fair fight at level 8. ☐

**Several bosses per arena.** `--bosses-per-arena 3`, best with an overpowered start.

| Row | Check | Expected | Result |
|---|---|---|---|
| F16 | The fight starts. **ASSUMED: `TeamOverride` works on a boss** (stock levels use it on trolls and horde only) | Three bosses appear apart from each other, each with its own health bar, and attack the party, not each other. Creatures a companion summons by its own skills may still pick a fight with the others. | ☐ |
| F17 | Killing one, then two | The fight goes on, and no hole opens. | ☐ |
| F18 | Killing the last. On the final act, with Archibald: his legion counts as him | The victory text, the quest finished with all its kills ticked, and the holes. On the final act, the victory window. | ☐ |

**Total war.** `--total-war`, best with an overpowered start.

| Row | Check | Expected | Result |
|---|---|---|---|
| F19 | Coming near a pack in a zone or on a floor. **ASSUMED: the same spot can be filled a second time by another race** | A second race drops in and fights the first. At expert one kingdom soldier comes too, at master four, with "For the kingdom!"; before that there are none, and it says "They turn on each other!". It happens once per spot. | ☐ |
| F20 | The soldiers. **ASSUMED: `kingdom` units spawned by script fight for the party** | They attack enemies, never the party, and the party can't hurt them. Many die. | ✅ in part (2026-12-24, hw2cg_204, level 50: "allies fighting alongside"). Too strong early (2027-01-01: "they vaporized all my enemies before I get to kill them"): none at the packs before expert since then. Whether the party can hurt them is open |
| F21 | An arena. **ASSUMED: bosses of different teams fight each other** | Three bosses who go for each other as well as for you. Soldiers arrive in waves 20 seconds apart: a single one at a time in the early acts, up to 6 waves of 4 at master. | ☐ |
| F22 | The end of an arena, also when another boss or a soldier lands the last blow | The same victory as always. No more soldiers arrive. | ☐ |
| F23 | The frame rate | No worse than in a normal boss fight, also with the soldiers of several waves alive. | ☐ |

**The burning town.** `npm run demo -- fire`, or `--burning-town`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F31 | Arrive in town. **ASSUMED: our own `doodads/<id>/fire.unit` loads and draws** (Tranquility Shores ships doodads of its own at new paths; the flame effect is the one on the game's fire beacon). **ASSUMED: `_evening.env` is dark enough for the glow** | It is evening. Flames stand on the walls of the houses, a fire burns inside each, and some trees burn (in the forest camp: only trees). No door, path or service is blocked, and walking through flames does nothing. | ✅ in part (2027-01-01, hw2cg_636: the houses are on fire). Blocked doors and the other towns are open. Before: ✗ 2026-12-31, #221: "place isn't even on fire". Cause: `campfire.unit` lies unlit unless its start scene is `on`. Rebuilt 2027-01-01 |
| F32 | The raid. **ASSUMED: enemies spawned in a `WorldGameMode` town fight as they do elsewhere** | About 4 s after arriving, "The town is under attack!", then waves of 4, 5 and 6 climb out of the hole, 8 s apart, an elite with the last. You fight them; 6 s after the last wave one to three kingdom soldiers join. It is a real fight, but one you can win. | ✅ 2027-01-01, hw2cg_636: "a proper fight". Before: ◐ 2026-12-31, #221: the raid comes, but the guards win too easily ("wrecking the enemies pretty good"). Changed 2027-01-01 |
| F33 | The townsfolk in a raid. **ASSUMED: raiders leave NPCs alone, or can't kill them** | The giver, shopkeeper and townsfolk are still there afterwards and can be talked to. | ✅ in part (2027-01-01, hw2cg_636: the log shows the giver and all three townsfolk talking after the raid). The shopkeeper and the trainer are open |
| F34 | Coming back | No second raid after dying or going home. A new one, of the next act's enemies, the first time you come to town after an act's boss. | ✅ in part (2027-01-01, hw2cg_636: "coming back to town is fine", after dying). The new raid after an act's boss is open |

**Story screens.** `--victory-slides`.

| Row | Check | Expected | Result |
|---|---|---|---|
| F24 | After the final boss. **ASSUMED: popups opened on top of each other close one at a time** (by code they do; no stock level opens two at once) | Two black screens with a title, a short story text and a Next button, in order: the way down, what comes after. Next (or Escape) closes one at a time. Then the usual victory window, then the hole home. The game log shows no error. | ☐ |
| F35 | A new game, alone and with friends. **ASSUMED: `AllPlayersAreaTrigger` fires once every player's character is standing there, and a popup opens properly in a start level** (stock levels use the trigger for doors and the popup in an arena; by code both should work) | A second after the last player has made or picked a character, everybody sees one black screen, "How it begins", with a Begin button. Nobody gets it over their character window. It doesn't come back after Continue, or on walking back to the start. | ☐ |

**Tougher and more enemies.** `--enemy-health N`, `--enemy-count N`, or the preset The Hard Road (×1.5 each).

| Row | Check | Expected | Result |
|---|---|---|---|
| F36 | Hit an enemy and a boss. **ASSUMED: a patched `Misc.as` is used like the patched `Player.as` (P5)** | They take as many more hits as the multiplier says. The game log shows no script error. | ☐ |
| F37 | Look at the packs outdoors and on a floor. **ASSUMED: the same for `PlaceEnemies.as`** | Packs are clearly bigger by about the multiplier, and the game stays smooth. | ☐ |

**Floors of our own** (`catalog/floorLooks.ts`, `levels/floorLayout.ts`, `levels/builtFloor.ts`). `--theme new`, some of their names, or the preset The Winding Road.

| Row | Check | Expected | Result |
|---|---|---|---|
| F38 | Go down through a floor of each look: crypt, sewer, hideout, spiders' nest, thieves' tower, castle, corrupted castle, spire, pyramid, maze, troll mine. **ASSUMED: our mix of tiles, walls and props looks as good in the game as in the preview** | Rooms with a purpose (graves, a mess, a library…), no black holes in the floor, no wall without its face, light enough to see. Each level has its own music. | ✅ 2027-01-01, hw2cg_901: "happy with the act themes", marked as good by the user. Played: the hideout, the thieves' tower, the crypt and the maze. Not seen in play yet: the sewer, the spiders' nest, the troll mine, the spire, both castles and the pyramid |
| F39 | The doors, both ways. **ASSUMED: the wall set's own `_exit_s` and `_exit_n` work in a level of ours as in `crypt_1.lvl`** (placed the same way). The corrupted castle, the pyramid and the maze have no doors of their own and borrow another set's | You arrive in front of the south door. The way down is a door in a north wall, with the arrow on it. When everybody stands in it you go down; going back up puts you at the north door of the floor above. | ✅ in part (2027-01-01, hw2cg_901: down through the floors of acts 1 to 4, the maze with its borrowed doors included). Going back up is open |
| F40 | Enemies, loot and the tier. **ASSUMED: packs and chests that stand in the level from the start fill like those of a random room** (same prefabs and events) | Every floor has packs of the act's enemies, about as many as a cave floor of that size, and some chests. Nobody is stuck behind furniture. | ☐ |
| F41 | Break the cracked wall in the side of a room (not in the corrupted castle, the pyramid and the maze). **ASSUMED: our short form of the stock closet works** (the wall breaks, `GlobalEventRanged` calls `spawn_hidden_room_reward`; stock has more nodes round it) | A small closet with a treasure behind it. Small floors have up to one, the others up to two. | ☐ |
| F42 | The crypt's ghost walls. **ASSUMED: `ghost_wall_n.pfb` works on a wall of ours** | Now and then a ghost comes out of a north wall. Nothing else changes. | ☐ |
| F43 | The maze. **ASSUMED: the outdoor light (`outside.env`) works in a dungeon level** | It looks like a garden under the sky, and can be seen well enough at any hour. | ✅ in part (2027-01-01, hw2cg_901: act 4 played through, and its look is among those the user is happy with). Other hours of the day are open |
| F44 | The frame rate on a large floor of the castle or the corrupted castle (the most props) | As good as on the cave floors. | ☐ |

**The exile** (`--exile`; on in Town on Fire, hw2cg_636).

| Row | Check | Expected | Result |
|---|---|---|---|
| F45 | The prison and the way to town, at level 50 with only the starter weapon. **ASSUMED: that is enough against adept enemies with health ×1.5** | A fair fight: neither a walk-through nor a wall. No epic gear and no gold yet. | ✅ (2027-01-01, hw2cg_636, a rogue alone: through the prison and the way to town in about 8 minutes, no death; "feels fair") |
| F46 | Arrive in town. **ASSUMED: one quest can have several flag missions** (stock quests mix a flag with items; none has several flags) | The quest "What they took from you" lists weapons, armor, and gold and trinkets, and ticks each off. Three markers show from anywhere. The dialogues and the other quests still work. | ✅ in part (2027-01-01, hw2cg_636: the log shows the quest start in town and finish with the third piece, and the dialogues and other quests going on). The list and the markers are open |
| F47 | Pick up all three, with two players or more, and one who joins later | Everyone gets their own pieces and the gold, once, also when coming back to town or loading a save. The late joiner gets what was found. | ✅ in part (2027-01-01, hw2cg_636, alone: each of the three paid out once, in under a minute). With friends and a late joiner it is open |
| F48 | The last of the three | About a second later the first raid climbs out of the hole, not before. | ✅ 2027-01-01, hw2cg_636: the raid started after the last piece |

- hw2cg_636 (2027-01-01, a rogue alone): "EXCELLENT, I really like it". Act 1 down to its arena (Dace, Blight and the Judge together), where the player died after about 5 minutes with one of the three left. Acts 2 to 4 are not played. Two of the three townsfolk's jobs were finished. The rest of F33 and F34 stays open.
- The same log has one script exception, in the game's own `PlayerOwnedActor.as` (line 220), on coming back to town after that death. By code: a rogue's shadow clone (`shadow_rogue.unit`) that outlives its owner is saved without an owner and fails to load. The rest of that level's start is skipped (the quests are not hooked up), for that one visit: the clone is not saved again, and the next level loads normally. We patch none of these scripts.

**The official route** (`--route hw2`; the three HW2 Story presets). Its floors are all our own looks, so rows F38 to F44 count here too.

| Row | Check | Expected | Result |
|---|---|---|---|
| F49 | King Roland in Haart's Landing. **ASSUMED: his sprite works in our NPC file** (its sheets are as big as the other townsfolk's) | He looks like the king, idles, and after every boss talks about the next dungeon. | ✅ in part (2027-01-01, hw2cg_901: the king "looks fine", and talks). His words after each boss are open |
| F50 | Archibald in act 8, with an act after him. **ASSUMED: a campaign goes on after his legion as after any boss** (until now he only came last) | He yields, the hole to act 9 opens, and the quest moves on. The same for the Doombringer in act 7. | ☐ |
| F51 | The balance of each preset. **ASSUMED from a count of packs and XP** | Short and Boosted level about as fast as The Long Road, a little behind in act 1 and ahead at the end. Normal XP is slow and tough at first, but can be won. | ✅ in part (2027-01-01, hw2cg_901, Short: the first four bosses are beaten, alone, and "leveling felt good so far"). Acts 5 to 9 and the other two presets are open |
| F52 | The waystone late in a 9-act campaign | Every act and checkpoint can still be picked from the list. | ☐ |

- hw2cg_901 (2027-01-01, alone): act 1 played through, Sinkage and all three jobs included, and act 2's jobs taken. The game log shows no script exception and every quest moved on. The run stopped when the PC crashed; the user says that was hardware, not the game. Continued the same day through act 4 (Barrington, Dace and Malgar beaten) into the town of act 5, with every quest moving on and no script exception. Stopped there because the laptop got hot.

**Mixed enemies** (`--mixed-enemies`; on in Lords of the Sands, hw2cg_354).

| Row | Check | Expected | Result |
|---|---|---|---|
| F53 | Look at the packs of an act, outdoors and on its floors. **ASSUMED: a pack spot that is switched off is skipped** (by code it is; `crypt_1.lvl` switches nodes off with a range query the same way, but none of its pack spots) | Most packs are of the act's own race, some of one or two others. No spot holds two races on top of each other, and no floor is much fuller than before. | ☐ |
| F54 | Two races in sight of each other | They may fight when they meet, but not all over the place as in total war. | ☐ |
| F55 | The kill and hunt jobs of such an act | There are enough of the act's own race, and the quarry is alive when you find it. | ☐ |

**Open world** (`--open-world`).

| Row | Check | Expected | Result |
|---|---|---|---|
| F56 | Arrive in the zone before an act | The hint names a direction and a landmark. No marker, and the minimap is dark but for what you have walked past. | ☐ |
| F57 | Follow the hint to the cave mouth | It is where the hint said. About when it comes into view, the marker and the whole map appear, once. | ☐ (hw2cg_196, act 1: the way down was found in about 2 minutes by the log, before the marker's 2½; nothing said yet about the hint and the marker) |
| F58 | Don't look for it: wait 2 minutes (small), 2½ (medium) or 3 (large). **ASSUMED: a link waits that long** (the longest in the official levels is 2 minutes) | "The cave mouth is marked now.", and the marker shows from anywhere. | ☐ |
| F59 | Go in, come back out, or come back after a death in town | The way is marked at once, with no new search. The next act's zone has its own search. | ☐ |
| F60 | The land itself. **ASSUMED from a map of it** | Wide, with things to find, not empty and not a corridor. Packs can be walked round, and you can walk round every crag. The frame rate holds in a large one. | ✅ in part (2027-01-01, hw2cg_196, medium, act 1: "the open land feels good, I like"). The other sizes and biomes are open |

**Boss arena looks** (`catalog/arenas.ts`). In every campaign made since 2026-12-24.

| Row | Check | Expected | Result |
|---|---|---|---|
| F28 | Look round any arena; the boss probe (`hw2cg_probe_bosses`) has all nine, one per start. **ASSUMED: our mix of tiles, walls and props looks as good in the game as in the preview** | A room that fits its boss: Sinkage a pirates' cove, Barrington a thieves' hall, Shock Widow a spiders' nest, Dace Arden a crypt, Malgar a corrupted garden, the Judge an obsidian court, Blight a rotten tower hall, the Doombringer a dragon's roost, Archibald a throne room. Nothing floats, no black gaps in the floor, and it is light enough to fight in. | ☐ |
| F29 | The fight itself. **ASSUMED: bosses walk round the pillars and props** | The boss and its helpers come after you as before, also into the way in at the bottom. None gets stuck on a pillar, a brazier or the throne room's curtain. You can't get stuck either. | ✅ in part (2026-12-31, hw2cg_194: "boss fight perfect": Sinkage, Shock Widow, Judge, Doombringer). The other five are open |
| F30 | The frame rate | As good as in the bare arenas. | ☐ |

**The app** (`npm run dev`).

| Row | Check | Expected | Result |
|---|---|---|---|
| F25 | Change some options, Save parameters, Defaults, Load parameters | Everything comes back, with the seed. A file with a mistake in it says which line. | ☐ |
| F26 | Generate | The act chain shows the start, towns, zones, depths with checkpoints, bosses and victory. Changing an option asks for a new Generate before you can install. | ☐ |
| F27 | `--loot high`, `--day-night off` | More chests and secrets on the floors than usual; the town stays in daylight. | ☐ |
