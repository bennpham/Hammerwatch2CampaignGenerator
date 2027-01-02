# Design: what a generated campaign is

Status: **built (2026-12-23).** Mechanics marked → **Xn** depend on a row in [VERIFICATION.md](VERIFICATION.md); options that no one has played yet are off by default.

## Why

Hammerwatch 2 is an action RPG: levels, tiers, gear, shops, towns. The official campaign has a lot of content, but it:
- doesn't tell you where to go;
- makes you **backtrack** across a huge, often empty world;
- locks quests and NPCs behind the **day/night clock**.

The archived rogue-like generator treated HW2 like Hammerwatch 1. It chained cave floors off a town that grew one hole per band of floors, with no story, no final boss and no ending.

**This generator makes full campaigns:** a varied start, a town, a chain of compact acts that get harder, an act boss each, and a final boss at the bottom that wins the game. It is clearly signposted and has no backtracking.

## Player-experience pillars

1. **Always know where to go.** One active main quest, tracked. An arrow to the way forward. An announcement when entering an area. A revealed minimap. (The option [open world](#open-world) holds the arrow and the map back for a while, never for good.)
2. **No backtracking, but no checkpoint rushing.** You never walk back through ground you've cleared to reach town or an earlier act. Checkpoints are spaced out, though (see [Checkpoint spacing](#checkpoint-spacing)): after a death you go back to the last checkpoint, which can be a few floors behind the front.
3. **No day/night locks.** Nothing is gated by the hour. NPCs are always there.
4. **Die → back to town.** You respawn at the latest town; the stock gold and time penalties stay.
5. **Dense, compact levels.** Small outdoor zones and floors full of fights and loot, not vast empty maps. Bigger zones are an option (`zoneSize`), and fill their extra ground with side trails to camps, shrines, clearings and plateaus.
6. **Your pace.** XP rate and start-state options, up to "start maxed, buy gear, go to the end".
7. **Co-op first.** 8 players by default.

## Campaign shape

```
Start zone ──► Town ──► Act 1 ──► Act 2 ──► … ──► Act N ──► Final descent ──► Final boss ──► Victory
                 ▲        │         │                │
                 └────────┴─ death / shortcut ───────┘
```

- **Start zone** (one is chosen per campaign, or randomly):

| Start | Feel | Build | Stock reference |
|---|---|---|---|
| **Road** (`road`) | Classic | A short walled road into the hub | Haart's Landing |
| **Shipwreck beach** (`beach`) | Washed up on a shore, as in many ARPG openings | Coast zone: a beached rowboat and flotsam, a trail inland, a road off the north edge into town | `summer_shore@boat` |
| **Prison escape** (`escape`) | Climbing out of the dark, like HW2's own Castle Hammerwatch start | A small prison floor with no way back up; its deeper exit leads out of a cave mouth into a surface zone (highlands, woods or snow), then a road into town | `prison_hw.lvl` |
| **Desert** (`desert`) | Lost in the sand, like HW1's desert | Desert zone, a trail between basalt mesas, an oasis off the trail, a road into town. | `aridara@lz` |

  Every start has an intro announcement, and with `victorySlides` one story screen once the whole party has its characters, a **single obvious trail** with an arrow, and a few easy fights. The first main quest starts automatically: "Find the town".
- **Town:** shops, potion refill, trainer or tier-up, the quest giver, and the shortcut device. A Town-type respawn point.
- **Act:** a themed band (biome + enemy races + tier):
  - an optional outdoor zone (`actZones`, on by default): the town's hole, or the arena above, leads out of a cave mouth into it; a trail and four packs lead to the cave mouth into the first floor. Its arrival mouth leads back to town; the first floor leads back up into it. Biomes are drawn with no immediate repeat;
  - 2–4 dungeon floors;
  - an **act boss**.

  Its first arrival sets `<id>_act<N>_reached` (a Run flag), which upgrades the town shops. Killing the boss finishes the act's main quest and sets `<id>_act<N>_cleared`, which opens the next act from town: the town's hole leads there from then on, and the waystone lists it (see [Checkpoint spacing](#checkpoint-spacing)).
- **Boss arenas:**
  - the boss spawns by script when players step in;
  - the arena is entered with `ResetLevel`;
  - there is no respawn point inside, so a wipe means back to town and a fresh fight. This works around the engine's lost-boss-bar-on-reload bug (E2);
  - each boss has a room of its own (`catalog/arenas.ts`), built from the tiles, walls and props of its official arena in our own layout: a pirates' cove for Sinkage, a throne room for Archibald, and so on. The cave rooms and the clutter differ by seed. With several bosses the room is the main one's;
  - the middle of the hall, the way in and the Doombringer's perch are always clear, the room is one piece for a body two tiles wide, and no prop closes off a pocket.
- **Final descent:** the last act's floors lead to the final boss arena.
- **Victory:** the final boss dies → "Victory" announcement → our own victory popup (one Continue button), and only then the hole home, so nobody leaves without seeing it (Z15). Back in town the giver congratulates the party. Optional (`victorySlides`, `--victory-slides`, off): two slides that tell the campaign's story come before the popup; how it began is told at the start. Each closes with a button or Escape, so nobody can get stuck.

### Hub model (a generator option)

| | **A. One hub + shortcuts** (default) | **B. A town per act** |
|---|---|---|
| Inspired by | HW1AE Shaftlocke (town elevators per act) and Sun Temple (desert hub) | Path of Exile acts |
| Towns | One | One small town at the start of each act |
| Shortcut | One **waystone** in town: a travel agency whose destinations are the acts opened so far and the checkpoint floors, each gated by its own Run flag (→ G6, G7). Fallback: a bounded portal plaza, laid out up front. | The act town *is* the shortcut. Each town has a waystone to the other towns opened so far and to every checkpoint floor. |
| Death | Respawn in the single town (Town respawn point) → waystone → **last checkpoint**, then fight down to the front | Respawn in the latest act town (it replaced the Town point) → its checkpoints |
| Shops | Stock tier rises with the acts reached | Each town stocks its act's tier |

**As built (B, 2026-12-23):** act 1 uses the main town; every later act starts in a small town of its own (`levels/actTown.ts`), on the act's biome's ground. The onward hole of the arena before it leads there. The same giver and townsfolk have gone ahead of the party, so every open job can be taken in any town. A town's hole leads down into its act, and once a later act is open, on to that act's town. Off by default until rows F8–F11 are played.

**Rule for both:** the town layout is fixed at generation time and never grows with the number of floors. This is the lesson of the archived generator's holes.

### Checkpoint spacing

User feedback (2026-11-26), after Grim Dawn: there you often go through 3–5 floors before you reach the next portal. A waystone on every floor or every act start makes it too easy to rush from checkpoint to checkpoint.

- **A checkpoint every N floors**, counted along the whole descent rather than restarting each act. The option is `checkpointEvery`, default **3** (range 1–6; 1 = every floor). An act's first floor is not automatically a checkpoint.
- **Every opened act is listed too (2026-12-19, changed after hw2cg_71).** With checkpoints alone, a campaign of 3 floors or fewer had an empty waystone, and since the town's hole always led to act 1, a trip to town meant playing the finished acts again, bosses included. So act 1 is listed once entered, each later act once the boss before it is dead, and the town's hole leads to the furthest of them. Floors **inside** an act keep the spacing above, so dying halfway still costs something.
- **Checkpoint floor:** its first arrival sets `<id>_cp<K>_reached` (Run), which lists it at the waystone. Its arrival announcement says "Waystone checkpoint reached".
- **Boss arenas are never checkpoints.** The checkpoint before a boss is the last one at or above the arena, so a wipe can cost a floor or two as well as the fight. An option can set "always a checkpoint on the floor before a boss" for players who want a gentler game.
- **Fresh floors (decided 2026-11-26, built in M2):** a cleared HW2 floor stays cleared in the save, so walking back down through it would cost nothing. So floors are **entered fresh**, which brings back their enemies and loot and gives a small, natural way to farm:
  - every **downward** exit (the deeper exit, the town's act entrance) sets `ResetLevel`;
  - every **waystone** destination sets `reset-level` (a per-destination field in the travel `.sval`, `TravelWindow.as:221`);
  - **upward** exits don't, so climbing back up lands on a floor as you left it;
  - the room stays the same, because the generator picks it, but `PlaceEnemies` and the loot spots roll again. Run flags (act reached, checkpoints) are save-wide, so a reset doesn't undo them.
- **Evidence:** the official campaign enters boss arenas, Thieves' Tower `floor_-2` and Spire `spire_5` with `ResetLevel`. Its own travel agency enters the random cave `fallowfields/cave_a.lvl` with `reset-level` true [VERIFIED, `A/tweak/travel.sval`]. `ChangeLevel` itself is native code, so "a reset re-runs the room and its enemies" stays ASSUMED until **C1**.
- **M1:** one destination at the act's first floor, which is too generous. M2 brings in the spacing and fresh floors.

## Guidance (every level)

- `LevelEntered` →
  - `AnnounceText{area name, the one goal}`;
  - `ExploreMinimap{whole level}` (G5);
  - `WaypointAdd{Sprite waypoint-player-ping}` on the way forward (G3).
- **Main quest:** one per act ("Reach the Ember Caverns", then "Defeat the Warden"). It is flag- or kill-based, auto-started (P1, G1, G2) and always tracked.
- **Announcements stay short:** Title ≤ 30, Text ≤ ~50 characters, because longer text runs off screen (G10). Details go in quest or dialog text.
- **NPCs** have one `<f>0</f>` Dialog and Schedule entry: always available (G9).
- **An NPC offers one thing at a time,** since a dialog shows only its first showable prompt (G1). A quest giver's quests are chained with `quest not finished` conditionals. The overhead icon then tells the player what's next: `q` available, `qo` in progress, `e` ready to hand in.
- **Optional content** (side cave, bonus room) is labelled "optional" and never blocks the main path.

## Quests

- **Main chain:** generated per campaign; see above.
- **Side quests** (`sideQuests`: `none | few | some`; `sideQuests.ts`). Three townsfolk each give one kind of job. `few` gives an act one job, never the same kind twice in a row; `some` gives it all three.

  | Giver | Job | Target | Pays (act n) |
  |---|---|---|---|
  | Hunter | Kill N of the act's race | any pack of the act; N = 8 per floor + 10 for the zone, at most 40 | 750n gold, 750n XP |
  | Warden | Hunt the race's leader | spawned on one of the act's floors, with a few guards | 750n gold, 750n XP, a rare piece of gear at the act's tier |
  | Peddler | Find a lost thing | lying on one of the act's floors | 1500n gold, 750n XP |

  - Targets stand on the room's own quest spots (`prefabs/loot/quest.pfb`), with a marker, and only while the job is active.
  - A job is offered once its act is open, the newest act's first. It pays where it is done (no walk back), once. **Never time-gated, never in the way.**
- **Shops that open through quests** (`questShops`, `--quest-shops`, off): once a job of theirs is done, each of the townsfolk sells goods of the newest open act's tier. A new job is offered before the shop, but one under way never hides it, so the shops are of use before every boss. The Armory is open from the start, so nothing is ever blocked.
- **A trainer** (`trainer`, `--trainer`, off): raises a tier early, or makes a character forget its skills, for the official trainers' prices.
- **Townsfolk chatter:** with nothing to offer, the townsfolk say a random line. The lines are drawn per seed, and change after each boss, after a job of theirs, and after the victory.

## Progression options

| Option | Default | Range | Mechanism (see [discovery/progression.md](discovery/progression.md)) |
|---|---|---|---|
| XP multiplier (`xpMultiplier`, `--xp N`) | 1 | 0.5–20, steps of 0.01 | Kill XP: the install-time `Player.as` `XPScale` patch (P5), made from the user's own file on install and export; none at ×1. The patch doesn't reach quest XP, so the generator scales its own quest XP rewards by N. Fallback if a game update breaks the patch: `_actor_stats.inc` `XP_*` scaling. Rows S1. |
| Enemy health (`enemyHealth`, `--enemy-health N`) | 1 | 0.5–5, steps of 0.01 | Health of every enemy, boss and allied soldier, on top of the game's own scaling by players and difficulty: an install-time patch of `Misc.as` (F36). |
| Enemies per pack (`enemyCount`, `--enemy-count N`) | 1 | 1–3, steps of 0.01 | Outdoors and on the floors alike, also total war's second race: an install-time patch of `PlaceEnemies.as` (F37). Bosses, raids and soldiers stay as many. |
| Start level (`startLevel`, `--start-level N`) | 1 | 1–50 | The **start kit**: once per character, at creation (event 10, P1), a hidden quest force-finished in every level, whose rewards sit behind a repeat-reward flag (a character flag). `AddRewardExperience(1000·(N-1)²)`, exact (quest XP ignores the multiplier). Not the `GiveExperience` node, which reaches every player (P2), nor quest start effects, which are once per save. Rows S2–S4. |
| Start tier (`startTier`, `--start-tier T`) | apprentice | apprentice … master | Start kit: `AddRewardTierUpgrade(tier)` (P3's effect) |
| Start gold (`startGold`, `--start-gold N`) | 0 | 0–1,000,000 | Start kit: `AddRewardGold(G)` (P4's effect) |
| Start gear (`startGear`, `--start-gear none\|Q`) | none | none, common, uncommon, rare, epic, legendary | Start kit: one `AddRewardEquipment(slot, quality, startTier)` per slot (main, offhand, head, chest, hands, feet, two accessories), into the inventory. Row S6. |
| Exile (`exile`, `--exile`) | off | on, off | The start gear and gold are hidden in town instead of given at creation. See [The exile](#the-exile) |
| First act's enemies (`firstActTier`, `--first-act-tier start\|T`) | start | start, apprentice … master | Enemy tier of the start road and act 1; later acts climb from it to master. `start` follows the start tier, so an Endgame start meets master enemies throughout. |
| Preset "Endgame start" (`--endgame`, a checkbox in the app) | off | — | Level 50 + master + 100,000 gold + epic gear. Go shopping, then go straight for the final boss. Row S5. |
| Persistent characters | on | on / off | Forced `PERSISTENT_CHARS`: a character carries over between saves and new games of this campaign. It does **not** bring in official-campaign characters (M1), nor characters from another campaign or another build of the same one (P8). Both are game limits. Every character is created in its own campaign, so start options apply once, at creation. |
| Tier-ups (`tierUps`, `--no-tier-ups`) | on | on / off | `AddRewardTierUpgrade` (the `GiveTier` effect, which only ever raises): the town quest gives act 1's tier, each act boss the next act's, and a hidden catch-up quest per act gives a character created inside it (a late joiner) the act's tier. The optional trainer sells the same step early. Rows A6, A7. |

## World options

| Option | Default | Notes |
|---|---|---|
| Max players | **8** | 1–16. L1 checks 8 in play. |
| Start zone (`start`, `--start`) | random | road / beach / escape / desert / random |
| Hub model (`hub`, `--hub`) | single (A) | single (A) / acts (B) |
| Story (`route`, `--route random\|hw2`) | random | random, hw2 | What the acts are: drawn from the seed, or the official campaign's dungeons and bosses in order. See [The official route](#the-official-route) |
| Acts | 4 | 1–9. Tier rises apprentice → adept → expert → master across the acts. |
| Floors per act | 3 | 1–5 |
| Checkpoint every | 3 floors | 1–6. Waystone checkpoints along the whole descent; see [Checkpoint spacing](#checkpoint-spacing) |
| Checkpoint before bosses | off | on: the floor before each boss arena is always a checkpoint |
| Fresh floors | on | Downward exits and waystone destinations reset the floor (see [Checkpoint spacing](#checkpoint-spacing)). Off: floors stay cleared. |
| Town look (`town`, `--town`) | random | random / haarts / scalem / aventurine / camp / square. `random` is one of the official towns; the plain `square` is a fallback and never drawn. All but `square` take an official town's scenery from the user's install when the campaign is installed; the services are ours. See [discovery/towns.md](discovery/towns.md). |
| Outdoor zone per act (`actZones`, `--no-act-zones`) | on | on / off |
| Outdoor biomes (`biomes`, `--biomes`) | all | Any of them, comma-separated. Drawn per act without immediate repeats. |
| Act looks (`themes`, `--theme`) | classic | classic (light cave, dark cave, prison: the game's random rooms) / new (eleven looks we build ourselves) / every / a list. See [Floors of our own](#floors-of-our-own) |
| Enemy races (`races`, `--races`) | all | An act draws from its own tier's; a tier with none of the chosen ones uses all of its own. A race's tier is that of most of its units, so a few tougher boars or wasps may mix in. The dead (`horde`) are expert; only the official route's crypt has them at adept. |
| Bosses (`bosses`, `--bosses`) | all | Spread over the acts by hit points, weakest first. The final boss is the strongest chosen. With more acts than bosses some come twice. |
| Bosses per arena (`bossesPerArena`, `--bosses-per-arena`) | 1 | 1–4. The act's boss plus others from the nearest rungs of the ladder, all on its side; the arena is won when all are dead. For strong starts. Never the Doombringer or Archibald as an extra: their fights need the arena to themselves. |
| Open world (`openWorld`, `--open-world`) | off | See [Open world](#open-world). Needs the outdoor zones. |
| Mixed enemies (`mixedEnemies`, `--mixed-enemies`) | off | See [Mixed enemies](#mixed-enemies) |
| Total war (`totalWar`, `--total-war`) | off | See [Total war](#total-war) |
| Burning town (`burningTown`, `--burning-town`) | off | See [The burning town](#the-burning-town) |
| Story screens, at the start and the end (`victorySlides`, `--victory-slides`) | off | on / off |
| Day/night (`dayNight`, `--day-night`) | cosmetic | cosmetic (`outside.env` in towns and on the start road) / off (`_day.env` there). The outdoor zones always have their biome's fixed light. Never gates anything. |
| Loot amount (`lootAmount`, `--loot`) | normal | low / normal / high: the chance that a floor's reward and secret spots hold something, 40% / 75% (stock) / 100%. An act's last floor always fills them. |
| Side quests | few | none / few / some |
| Seed | random | Deterministic: same parameters + seed give the same files |

**Presets** (`src/generator/config/presets.ts`; the button at the top of the app, `--preset ID`): one replaces every option, never the seed. The dialog's groups fold, and only the first, the HW2 story, starts open. They come in kinds (user, 2027-01-01): **clean runs** start at level 1 and work their way up; **the HW2 story** does too, along the official route; **scenarios** drop strong characters into a world already in trouble, mid-game (Lords of the Sands) or end-game and maxed (Town on Fire, Boss Rush). The app starts on **The Long Road**, the balance that was played and called perfect (hw2cg_194), with the start, the town and the bosses left to the seed. The defaults in the tables above are something else: what an option left out of a `parameters.txt` or a command means. They stay as they are, so old files and seeds keep their campaign.

**`parameters.txt`:** the app and `--params` / `--save-params` read and write every option as `option = value`, one per line, with the seed. What is left out keeps its default.

## Floors of our own

The game has random rooms for three looks only. For eleven more, from its own dungeons, the generator builds the floors itself: crypt, sewer, pirates' hideout, spiders' nest, thieves' tower, castle, corrupted castle, obsidian spire, sunken pyramid, cursed maze, troll mine.

- **A new layout every time.** Rooms on a coarse grid, a tree of ways between them and some ways round. The look decides the shape: halls, caves, big chambers, a maze of hedges.
- **Every room is something:** graves, a library, bunks, a mess, an egg chamber. Rooms side by side differ where they can.
- **It plays like a cave floor.** The same three sizes, as many packs and rewards, the same tiers, checkpoints and quests. In at a south door, out at a north door several rooms away.
- **Nobody gets stuck.** Everything is known before the level ships, so a prop that would cut off a player or a pack is left out. Tests walk the floors with the game's own collision shapes.
- **Hidden closets** behind a cracked wall, where the look has such a wall.
- A campaign uses each new look once before any twice.

## Open world

An option (`openWorld`, `--open-world`, off), the user's idea (2027-01-01): explore an open land and find the way down yourself, instead of following a trail. An act stays what it was: outdoor zone, cave mouth, floors, boss. Only the zone before each act changes; the start zones keep their road into town.

- **The land** is about as wide as it is high, with no trail. The arrival and the way down are at two of eight places round it, always on different sides, so the direction differs from act to act.
- **Landmarks:** camps, shrines, clearings and high rocks with a chest and a pack each, as in the bigger guided zones, in every size. One stands near the way down. Bare crags lie between them, and the packs are spread over the whole land, so the party picks its fights.
- **Guidance:** on arrival only a hint ("The cave mouth is north-west, near a shrine."), and a minimap that uncovers as you walk. The marker and the whole map come once a player gets near the cave mouth, or by themselves after 2, 2½ or 3 minutes by size. Once found, the way is marked at once on every later visit of the run.

## Mixed enemies

An option (`mixedEnemies`, `--mixed-enemies`, off; on in the preset Lords of the Sands), the user's idea (2027-01-01), after the official hideout with its pirates and beetles. By default a party fights one group per act.

- About a third of the packs in an act's outdoor zone and on its floors are of one or two other races, always of the act's own tier and ones that go together (`RACE_COMPANY` in `catalog/enemies.ts`). The road before town, raids and arenas keep one race.
- `races` narrows the company as it narrows the act's own race: where none of the chosen ones fits, any that fits may come.
- Races are mixed by area, never within a pack (`levels/mixed.ts`). Different races fight when they meet, which now and then they will. None stands near a hunt's quarry, or strangers could finish the job.
- Kill jobs count the act's own race only, and ask for a third less.

## Total war

An option (`totalWar`, `--total-war`, off): the depths of hell have risen, and everyone fights everyone. Every race and boss already has a team, and an actor attacks any other team it sees; the official levels just keep them apart. The `kingdom` race is on the party's team.

**What it is for** (user, 2027-01-01): a normal campaign is a clean run, from level 1 up. Total war is a scenario, like opening a city builder on a big city that is already on fire: characters at or near the top, against very strong enemies. So the preset Town on Fire starts at level 50 with epic gear and has master enemies throughout. The option still works from level 1, but the kingdom then stays mostly out of it.

- **Fronts** (zones, the start road, floors): when the party comes near a pack, a pack of a rival race drops into it. The rival is of the act's tier and drawn per act. Kingdom soldiers join by tier: none at apprentice and adept, 1 at expert, 4 at master. The game has them at master tier only, so earlier they would win every fight, and their kills pay the party nothing.
- **Arenas:** at least three bosses, each on its own side, who fight each other as well as the party. The kingdom sends soldiers in waves until the fight is won: 2 waves of 1 at apprentice, 3 of 1 at adept, 5 of 2 at expert, 6 of 4 at master. Before master, the first comes after 20 seconds.
- **Unit budget** (`levels/war.ts`), so the frame rate holds: a front fires once; at most 6 per zone and 2 per floor; an arena's waves are 20 seconds apart.
- Fallen allies pay nothing. Kills made by others give the party nothing either, but an arena is won however its bosses die.

## The official route

An option (`route: 'hw2'`, `--route hw2`, off; the user's wish, 2027-01-01: the official story path and its boss fights, without the backtracking, the gimmicks and the broken quests). The acts are the official campaign's nine dungeons, each with its own boss, look and enemies:

| Act | Dungeon | Boss | Enemies | Tier |
|---|---|---|---|---|
| 1 | The Pirate Hideout | Commodore Sinkage | pirates | apprentice |
| 2 | The Thieves' Tower | Barrington | thieves | adept |
| 3 | The Restless Crypt | Dace Arden | the horde | adept |
| 4 | The Cursed Maze | Malgar | the horde | expert |
| 5 | The Spider Cavern | Shock Widow | spiders | expert |
| 6 | The Blackbarrow Hollows | Judge Supreme | trolls | expert |
| 7 | The Obsidian Spire | Doombringer | archons | master |
| 8 | Castle Superbia | Archibald Steelwill | the empire | master |
| 9 | The Depths of Superbia | Blight the Horrible | the rotten | master |

- **What stays ours:** every level, layout and word. It is a straight chain like any campaign here: no overworld, no keys, pilots or opening hours, no errands across regions. Nothing is taken from the official levels but the town's scenery, as for every official town.
- **The story:** it starts in a prison, King Roland waits in Haart's Landing and sends the party to each dungeon (his word on the furthest open act, and the quest's text), and every boss leaves something that leads on.
- **The order** follows the region tiers and the main quests (REFERENCE-CAMPAIGNS.md). The official game leaves some of it open, so this is our pick.
- **Fewer acts** leave stages out, never the first and the last. `themes`, `races`, `biomes` and `bosses` have no say in the acts; a chosen start or town does.
- **Presets:** HW2 Story (3 floors per act, normal XP), Boosted (2 floors, XP ×4) and Short (1 floor, XP ×6). The XP is set from a count of the packs and the enemies' own XP against The Long Road, and has not been played. Rows F49 to F52. Code: `catalog/hw2Route.ts`.

## The exile

An option (`exile`, `--exile`, off; on in Town on Fire; the user's idea, 2027-01-01): the party was banished with nothing, and has to get its things back. It only does something with start gear or start gold.

- **The start:** level and tier come with the character, the gear and gold don't. Until the town, enemies are adept at most, whatever act 1 has: the party fights with its starter weapons.
- **The town:** the start gear and gold lie in up to three places (weapons, armor, trinkets and gold), each with a marker, and a quest counts them. Picking one up pays **everyone** in the party a set of their own, once per character; a late joiner gets what was found so far.
- **With the burning town,** the first raid waits for the last of the three.
- **No gate:** the hole and the waystone work all along, so a party that wants to go down without its gear can.

The places are fixed per town (`stash` in `catalog/stockTowns.ts`): free, dry and reachable, and the fires keep clear of them. Code: `exile.ts`, `levels/stash.ts`. Rows F45 to F48.

## The burning town

An option (`burningTown`, `--burning-town`, off): the war has reached the town. It goes with total war, but works without it.

- **Fires** (`levels/siege.ts`): flames on the walls of the 14 houses and taverns nearest the middle (`catalog/houseFires.ts` has each one's walls), a lit campfire inside each, and some burning trees: 4 or more, and up to 12 where there are no houses, as in the forest camp. Never within 40 px of a service. The flames are a unit of our own, `doodads/<id>/fire.unit` (`hw2/fireFiles.ts`), without collision or damage, because the game has no burning house. An official town's houses are known at install time only, so its fires are placed then. Apple trees become burned oaks. The light is a fixed evening, also with `dayNight` off.
- **Raids:** the first time the party comes to town with an act open, three waves of that act's enemies (4, 5 and 6, an elite leading the last) climb out of the hole. The fight is the party's: one to three kingdom soldiers come only 6 s after the last wave, because each has 1,300 HP or more. Once per act, remembered by a Run flag. With a town per act, each town has its own act's raid.
- **Nothing waits for a raid.** The hole, waystone and stall work throughout, and entering act 1 finishes "Find the town" without the giver, so the campaign goes on whatever happens to the townsfolk.

## What we deliberately don't do

- **Reuse the official overworld maps.** They are too big, too empty, and carry official flags and time-locked NPCs.
- **Gate anything by time of day.**
- **Make the player walk back.** Every return trip has a shortcut.
- **Grow the town per floor.**
- **Ship copies of game files.** Overrides are built at install time from the user's own install.
