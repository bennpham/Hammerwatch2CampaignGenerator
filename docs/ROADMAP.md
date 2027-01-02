# Roadmap

Each milestone ends with something that boots in game and with its rows ticked in [VERIFICATION.md](VERIFICATION.md).

## Now: play what the one big run built

Everything that was left was built in one run on 2026-12-23 (branch `finish-roadmap`). Played so far: the build with the forest camp, from start to victory, and the town and the soldiers of the total-war build. Every option is off by default until its rows in [VERIFICATION.md](VERIFICATION.md), section F, pass, except the official towns (item 3) and the arena looks (item 10).

1. The quest marker on NPCs with a job (M4), and the hunt that may not survive a save (row Z24). **Built 2026-12-23, awaiting play: rows Z24, Z25.**
2. Bigger outdoor zones (M3). **Built 2026-12-23, awaiting play: rows F1–F3.**
3. Nicer towns from the stock ones (M4). **Built 2026-12-23, awaiting play: rows F4–F7.**
4. Hub model B, a town per act (M2). **Built 2026-12-23, awaiting play: rows F8–F11.**
5. A trainer and quest-gated shops (M4). **Built 2026-12-23, awaiting play: rows F12–F15.**
6. Several bosses in one arena (M2). **Built 2026-12-23, awaiting play: rows F16–F18.**
7. The total-war campaign (M4). **Built 2026-12-23, awaiting play: rows F19–F23.**
8. A victory slideshow (M4). **Built 2026-12-23, awaiting play: row F24.**
9. The app: the missing DESIGN.md options, `parameters.txt`, a preview of the act chain (M6). **Built 2026-12-23; rows F25–F27.**
10. Boss arenas that look like something: one room per boss (user, 2026-12-24: "why do we still have blank boss arenas?"). **Built 2026-12-24, awaiting play: rows F28–F30.**
11. More kinds of floors (user, 2026-12-31: three looks get "very repetitive"). A floor builder of our own, in eleven official looks: crypt, sewer, hideout, spiders' nest, thieves' tower, castle, corrupted castle, spire, pyramid, maze, troll mine. `--theme new`, or the preset The Winding Road. **Built 2027-01-01, awaiting play: rows F38–F44.**

**The balance that works** (2026-12-31): The Long Road (`demos/1-the-long-road.txt`), played through with friends, was "perfect balance". Keep its numbers as the reference, and compare before changing XP, tiers, loot or boss strength.
- **It is the app's default** (2026-12-31; the user: "as a default, x6 XP was perfect"): the preset The Long Road, one of eight. An option left out of a `parameters.txt` or a command still means its old default, so old files and seeds keep their campaign.
- Tougher or more enemies are options of their own (`--enemy-health`, `--enemy-count`; rows F36, F37), so this balance doesn't move.

**Fixed 2027-01-01, from play** (2026-12-31, Town on Fire #221), to be played again:
- **The burning town showed no fire** (row F31). Campfires lie unlit unless told otherwise, and two per house would not have been a burning town anyway. Houses now burn along their walls, and trees burn too.
- **The guards beat the raid too easily** (row F32). A kingdom soldier has 1,300 HP or more, act 1's raiders about 20. Now the soldiers come only after the last wave, one to three of them, and the waves grow.
- **The soldiers of total war won the early acts alone** (row F20), and their kills pay no XP. Now they come by tier: none at the packs before expert. And total war is for maxed characters (DESIGN.md): the preset Town on Fire starts at level 50, with master enemies throughout, and its ready-made campaign is now #636.
- **The exile** (rows F45 to F48, the user's idea): in Town on Fire the epic gear and the gold now come after the prison escape. They are hidden in three places in the burning town, and the last one brings the first raid.
- **The official route** (rows F49 to F52, the user's wish): three presets follow the HW2 story path and its nine bosses as a straight chain of acts.

**Ideas for later** (from play, not planned yet):
- **A town to save first** (user, 2026-12-24). You arrive and monsters have taken the town over. Free it and its people first; only then do the shops, the giver and the jobs open. To settle: the way on must still be clear if the party dies there (they revive in town), nobody may be locked out of a town that is never freed, and an official town needs its enemy spots chosen by hand. Pieces we have: the shops that open by a flag (`--quest-shops`), the fronts and soldiers of `--total-war`.
- **Respec** (user, 2026-12-24). The game has both kinds; see [discovery/progression.md](discovery/progression.md#respec). Skills: our `--trainer` already sells it (row F13, not played). Attributes: not in our towns yet. Smallest step: let the trainer refund attributes too, for the potion's 10,000 gold.

**Unproven in game** (the ASSUMED rows): a level put together from an official town's scenery (F4: the forest camp and Aventurine work, two towns are open), generated plateau stairs (F3), our own shop files (F14), `TeamOverride` on a boss (F16), filling an enemy spot a second time (F19), kingdom soldiers beside the party (F20), bosses fighting each other (F21), stacked popups (F24), and a hunt after a save (Z24). Still open from before: Z18, Z19 (the lines after a boss and the victory), Z23, Z25.

**Left out, and why:**
- Archibald and the Doombringer as extra bosses in another's arena: their fights need the arena to themselves.
- The bosses' own formations, pillars and levers from their official arenas (as before).
- Mini-boss encounters instead of act bosses: the ladder has enough bosses for 8 acts.
- Pictures in the victory slides: the stock ones tell the official story, and the repo ships no game files.
- A side-quest turn-in: the user is fine with being paid on the spot.
- A changing light in the outdoor zones: each biome keeps its fixed one, which the art was picked for.

## Ideas for later (user, 2027-01-01)

- **An advanced tab** in the app for finer control, so the main sheet stays simple. A first use: which enemy groups share an act, and how many packs they get (mixed enemies, rows F53 to F55, draws them itself).
- **Warring factions** for total war and a devastated town: three or more sides at once, in the fronts and in the raids. Today a front has two races and the kingdom, and a raid has one race.
- **Outdoor acts**: the floors of an act are open lands too, chained by cave mouths, and only the arena (and maybe a cave here and there) is indoors. After hw2cg_196: the open land "feels good", but it was about 2 of the first 15 minutes, and the rest was tunnels again. The layout and the guidance are there (`outdoor/open.ts`, `addSearch`). To settle: a campaign's floors also carry checkpoints, side quests, loot and the way back up.
- **Bosses in the open land**: the boss waits out there for you to find, as in the AE generator's worlds (its preset Manhunt: islands with no buttons and no trails, one boss at its site on each). Goes well with outdoor acts. To settle: whether the HW2 bosses fight well on open ground with crags (several lean on their arena's helpers and triggers; the Doombringer and Archibald need their arenas), what keeps the boss at its place, and how its death opens the way on.

## M0: discovery and probes (this phase)

- [x] Discovery docs ([discovery/](discovery/README.md)), design ([DESIGN.md](DESIGN.md)), references, reuse plan
- [x] Four probe scenarios + `probes/install.mjs`; packed (K1)
- [x] **Play the probes and fill in VERIFICATION** (L, P, G, E rows), 2026-11-26
- [x] Update the discovery tags and DESIGN where probes disagree. XP-rate lever: the `Player.as` `XPScale` patch (P5 ✅). Shortcut device: the waystone travel agency (G6/G7 ✅).

## M1: core port and the thinnest end-to-end campaign

**Done.** Built 2026-11-26, played through 2026-11-27: rows M1–M12 pass ([VERIFICATION.md](VERIFICATION.md#m-the-m1-campaign-hw2cg_42)).

- [x] Scaffold Electron + React + TS + Vitest, as in the archived repo.
- [x] Port the core modules ([REUSE.md](REUSE.md)): SVAL, model, writer/reader, tiles, walls, rand, check, catalog + scanner, packer.
- [x] Generate **start zone (town) → town → 1 act (2 random-cave floors) → boss arena → victory popup**:
  - the main quest chain at one quest giver (find the town → reach the act → slay the boss);
  - arrows and announcements on every level, and a full minimap reveal;
  - a Town respawn point named by a `.lang` key, a well, a shop stall, a waystone.
- [x] Headless CLI `npm run gen -- --seed 42 --install`; packed with PACKAGER.
- [x] **In-game checks** (rows M1–M12; M2, M5 and M11 after fixes), including the ones carried over from M0:
  - G5: the minimap reveal on a real-size level (M6);
  - G8: the quest giver's icon switches to "hand in" once the mission is solved (M3);
  - L4: the revive button shows the town's `.lang` name (M8).

## M2: acts and hub models

**In progress (2026-11-27).** Boss rows B1–B9 pass (2026-12-05). Built, awaiting play: rows A1–A5, C1–C3, S1–S6.

- [x] N acts with tier progression, act flags, and floors per act.
- [x] Hub model A: a waystone with flag-gated destinations, and shop tiers by act.
- [x] Checkpoint spacing: a waystone checkpoint every N floors across the descent (default 3), never in a boss arena.
- [x] Fresh floors: downward exits and waystone destinations enter floors with `ResetLevel` / `reset-level`; upward exits don't (rows C1–C3).
- [x] Tier-ups (found missing 2026-12-05: a character stayed apprentice all game): the town gives act 1's tier, each act boss the next act's, a late joiner its act's (`tierUps`, rows A6, A7).
- [x] Hub model B: act towns, each with its own Town respawn point. **Built 2026-12-23 as an option (`--hub acts`), awaiting play: rows F8–F11.**
- [x] Boss ladder per act and a final boss (`catalog/bosses.ts`, spread by HP; the boss probe `hw2cg_probe_bosses` checks each stock boss in a bare arena, rows B1–B9, all ✅ 2026-12-05). The first act's boss must suit an apprentice party: in the M1 playtest (M11) the Shock Widow was too strong. Survey each boss's official arena before using it. Sinkage, Barrington, Dace and Judge fought as they were; Malgar, Blight, Doombringer and Judge's bar needed the minimum of their arena (`BossDef.setup`: path nodes, a start event, perch flags, a boss bar); Archibald fights as a legion (waves of his soldiers, then he yields).
  - [x] Several bosses in one arena, for strong starts (user idea, 2026-12-04). **Built 2026-12-23 as an option (`--bosses-per-arena N`), awaiting play: rows F16–F18.** The companions take the main boss's team, or they would fight each other.
- [x] **Progression options (moved up from M5, 2026-11-27).** Characters never carry over from the official campaign, other campaigns or other builds (M1, P8), so every campaign starts from level 1. Leniency must come from the generator:
  - XP multiplier: the install-time `Player.as` `XPScale` patch (P5), with quest and script XP scaled by the generator;
  - start level, tier and gold, and the "Endgame start" preset (level 50, master, generous gold);
  - given once per character, when it is created (event 10, P1). `GiveExperience` reaches every player in the session (P2), so per-character grants go through a quest's start effects (`AddStartExperience`/`AddStartGold`, P6) or a dialog, or a late joiner would boost everyone. Needs a VERIFICATION row.
  - **Built (2026-12-04), awaiting play: rows S1–S6** (S6: start gear). Quest start effects turned out to be once per save, not per character, so the start kit is a hidden quest force-finished on every created character, its rewards behind a repeat-reward flag (a character flag). Quest XP is scaled by the generator, because the `XPScale` patch reaches kill XP only. See progression.md, The start kit.

## M3: start zones and outdoor levels

- [x] **Discovery** (2026-12-06): [discovery/outdoor-levels.md](discovery/outdoor-levels.md).
- [x] Port the AE `world/` builder to HW2 output: `src/generator/outdoor/` (mask, cliffs, fence, trail, scatter) and `levels/outdoorZone.ts`.
- [x] Biomes: coast, desert, highlands, woods, snow.
- [x] Probe 6 (2026-12-14): O1–O3 and O6 pass; O4, O5 and the desert re-test after fixes.
- [x] **Wired into the campaign (2026-12-14), awaiting play: rows Z1–Z7.**
  - starts (`start`, default random): road, beach (a wreck), escape (a prison floor, then a surface zone), desert;
  - an outdoor zone before each act (`actZones`, default on), in and out by cave mouths.
- [x] The desert start's oasis. **Built 2026-12-15, awaiting play: row Z10.** A pool off the trail, ringed with grass, palms and reeds, fenced past its first row.
- [x] **Coast zone art** (play note, 2026-12-15, hw2cg_62): "some map art looks weird". **Built 2026-12-15, awaiting play: row Z8.** A rounded outcrop with props on top, in an ellipse of land; the stock coasts' palette (grass edged with `grass_1_sparse`, `stones_river` paths, granite cliffs).
- [x] **Bigger open-world zones** (user wish, 2026-12-15). **Built 2026-12-23 as an option, awaiting play: rows F1–F3.** `zoneSize` (`--zone-size small|medium|large`, default small). Medium has 3 sites and large 6, each at the end of a side trail: plateaus with stairs, camps, shrines and clearings, with a chest and a pack. The main trail is the wider one, and its marker shows from anywhere.
- [x] **Open-world zones** (user idea, 2027-01-01). **Built 2027-01-01 as an option (`--open-world`, off), awaiting play: rows F56–F60.** Wide land before each act with no trail: a hint, landmarks, and a marker once the cave mouth is found or the search takes long. See DESIGN.md, Open world. The floors themselves are unchanged; opening those up would be a job of its own.

## M4: quests and guidance polish

- [x] **Brighter boss arenas** (play note, 2026-12-14): they are dark and hard to see. **Built 2026-12-15, awaiting play: row Z9.** A grid of 30 lights of 320 px, as the stock arenas light theirs.
- [x] **Nicer towns** (user idea, 2026-12-14). **Built 2026-12-23 as an option, awaiting play: rows F4–F7.** `town` (`--town random|haarts|scalem|aventurine|camp|square`, default random): the installer takes the scenery from the user's own official campaign and puts our services in it. See [discovery/towns.md](discovery/towns.md).
  - **No boring square (user, 2026-12-24, hw2cg_206):** the default is now `random`, one of the four official towns, also before F4–F7 are played. The square only comes when asked for.
- [x] **The victory screen and the way back from town** (hw2cg_70 and 71, 2026-12-19). **Built 2026-12-19, played: rows Z13–Z15.**
  - The stock popup's buttons throw `Null pointer access` when a script opens it, and the hole home opened before it did. Now a popup of our own, with the hole after it.
  - The waystone lists every open act as well as the checkpoints, and the town's hole leads to the furthest one. A boss's death opens the next act.
- [x] **The Hookshot for everyone** (hw2cg_72, 2026-12-19): 5 of the game's random prison pieces are flooded or split and need it to cross, and it was never handed out. **Built 2026-12-19, played: row Z16.**
- **Prison lever gates** (hw2cg_81, 2026-12-19): a cell block could leave the party facing only shut gates, with levers that must be shot through the bars (row Z17). Built: every prison floor opens its lever gates on arrival; key doors stay locked. To confirm in play: row Z18.
- [x] **A total-war campaign** (user idea, 2026-12-19). **Built 2026-12-23 as an option (`--total-war`), awaiting play: rows F19–F23.** The idea: the depths of hell overrun the earth and everyone fights everyone. Total carnage: a bunch of bosses at once, with allies fighting around the party and getting slaughtered. The `kingdom` race is on the `player` team, so its knights could be the party's allies against the invaders.
- [x] **Random NPC dialogue** (user idea, 2026-12-15) and **side quests** with a density option (`--side-quests none|few|some`, default few). **Built 2026-12-19; act 1's jobs played 2026-12-23, the rest awaiting play: rows Z19–Z24.** Three townsfolk in every town, one per kind of job (kill, hunt, find), who chat when they have nothing to offer. See DESIGN.md, Quests.
- [x] **Show who has a quest** (play note, 2026-12-23, hw2cg_96). **Built 2026-12-23, awaiting play: row Z25.** The game's own icon does show by its code, but it is a 13×19 px green "?", and the giver's marker went out within 200 px of the player (a `WaypointAdd` default). Now a marker over the head of everyone with a job on offer, visible across town and up close, plus "Has a job for you!" when you walk up. Taking the job takes both down.
- [x] Quest-gated shops, a trainer, and the tier-up option. **Built 2026-12-23 as options (`--quest-shops`, `--trainer`), awaiting play: rows F12–F15.** The tier-up option was built in M2 (`--no-tier-ups`).
- [x] An optional custom victory slideshow. **Built 2026-12-23 (`--victory-slides`, off), awaiting play: row F24.** Two story slides as popups of our own, stacked on the victory window, and since 2026-12-31 an opening one in the start level (row F35): not `OpenSlideShow`, which unlocks Steam achievements.

- **The burning town** (user idea, 2026-12-25). Built, awaiting play: rows F31–F34. `demos/` holds three ready-made campaigns to play with friends.

## M5: progression options

Moved into M2 (2026-11-27). "Raise to at least" for persistent characters is no longer needed: every character is created in its own campaign, so start bonuses apply once at creation.

## M6: GUI and parameters

**Built 2026-12-23, awaiting play: rows F25–F27.** The app was started and driven by script (the sheet and the preview were looked at); its file dialogs were not.

- [x] A parameter sheet with every [DESIGN.md](DESIGN.md) option (a test fails when one is missing); **max players defaults to 8**.
- [x] `parameters.txt` load/save, by hand-editable `option = value` lines; install, export folder, export zip.
- [x] A flow preview of the act chain after Generate.
- [x] A CLI flag for every option (`src/cli/flags.ts`), and `--params` / `--save-params`.
