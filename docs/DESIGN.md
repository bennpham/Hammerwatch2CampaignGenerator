# Design: what a generated campaign is

Status: **design draft (2026-11-26).** Nothing here is built yet. Mechanics marked → **Xn** depend on a row in [VERIFICATION.md](VERIFICATION.md).

## Why

Hammerwatch 2 is an action RPG: levels, tiers, gear, shops, towns. The official campaign has a lot of content, but it:
- doesn't tell you where to go;
- makes you **backtrack** across a huge, often empty world;
- locks quests and NPCs behind the **day/night clock**.

The archived rogue-like generator treated HW2 like Hammerwatch 1. It chained cave floors off a town that grew one hole per band of floors, with no story, no final boss and no ending.

**This generator makes full campaigns:** a varied start, a town, a chain of compact acts that get harder, an act boss each, and a final boss at the bottom that wins the game. It is clearly signposted and has no backtracking.

## Player-experience pillars

1. **Always know where to go.** One active main quest, tracked. An arrow to the way forward. An announcement when entering an area. A revealed minimap.
2. **No backtracking.** Every act's first arrival unlocks a shortcut. After death you go straight back to the front.
3. **No day/night locks.** Nothing is gated by the hour. NPCs are always there.
4. **Die → back to town.** You respawn at the latest town; the stock gold and time penalties stay.
5. **Dense, compact levels.** Small outdoor zones and floors full of fights and loot, not vast empty maps.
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
| **Town** | Classic | You start in the hub | Haart's Landing |
| **Shipwreck beach** | Washed up on a shore, as in many ARPG openings | Coast biome; wreckage; a trail to town | `summer_shore@boat` |
| **Cave or prison escape** | Climbing out of the dark, like HW2's own Castle Hammerwatch start | A short prison or cave floor, then a surface clearing, then a trail to town | `prison_hw.lvl` |
| **Desert** | Lost in the sand, like HW1's desert | Desert biome; an oasis; a trail to town | `aridara@lz` |

  Every start has an intro announcement (an optional slideshow later), a **single obvious trail** with an arrow, and a few easy fights. The first main quest starts automatically: "Find the town".
- **Town:** shops, potion refill, trainer or tier-up, the quest giver, and the shortcut device. A Town-type respawn point.
- **Act:** a themed band (biome + enemy races + tier):
  - an optional outdoor zone;
  - 2–4 dungeon floors;
  - an **act boss**.

  Its first arrival sets `<id>_act<N>_reached` (a Run flag), which unlocks the shortcut and upgrades the town shops. Killing the boss finishes the act's main quest and opens the way to the next act.
- **Boss arenas:**
  - the boss spawns by script when players step in;
  - the arena is entered with `ResetLevel`;
  - there is no respawn point inside, so a wipe means back to town and a fresh fight. This works around the engine's lost-boss-bar-on-reload bug (E2).
- **Final descent:** the last act's floors lead to the final boss arena.
- **Victory:** the final boss dies → "Victory" announcement → the end popup (Continue / Exit game) → E4. Continue leaves players in a reward room with a portal home.

### Hub model (a generator option)

| | **A. One hub + shortcuts** (default) | **B. A town per act** |
|---|---|---|
| Inspired by | HW1AE Shaftlocke (town elevators per act) and Sun Temple (desert hub) | Path of Exile acts |
| Towns | One | One small town at the start of each act |
| Shortcut | One **waystone** in town: a travel agency whose destinations are gated by `<id>_act<N>_reached` (→ G6, G7). Fallback: a bounded portal plaza, never more than the act count, laid out up front. | The act town *is* the shortcut. Each act town has a waystone back to earlier towns. |
| Death | Respawn in the single town (Town respawn point) → waystone → front | Respawn in the latest act town (it replaced the Town point) |
| Shops | Stock tier rises with the acts reached | Each town stocks its act's tier |

**Rule for both:** the town layout is fixed at generation time and never grows with the number of floors. This is the lesson of the archived generator's holes.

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
- **Side quests** (density option `none | few | some`). Simple, local and resolved in the same act:
  - "Kill N <race> on this floor" (`AddMissionKillEnemyUnit`/`Tag`);
  - "Bring back <item>" (`AddMissionCollectItem` with an item placed in a side room);
  - "Find the hidden room" (flag).

  Rewards are gold, XP and gear. **Never time-gated.** Never "go back to an earlier act".

## Progression options

| Option | Default | Range | Mechanism (see [discovery/progression.md](discovery/progression.md)) |
|---|---|---|---|
| XP multiplier | 1.0 | 0.5–20 | Install-time `Player.as` `XPScale` patch (P5); fallback `_actor_stats.inc` `XP_*` scaling. Quest and script XP are scaled by the generator. |
| Start level | 1 | 1–50 | `GiveExperience` on created character (P1, P2) |
| Start tier | apprentice | apprentice … master | A start NPC or forced dialog with `AddRewardTierUpgrade` (P3) |
| Start gold | 0 | 0–1,000,000 | Dialog `AddRewardGold` or `AddStartGold` (P4, P6) |
| Preset "Endgame start" | off | — | Level 50 + master + generous gold. Go shopping, then go straight for the final boss. |
| Persistent characters | on | on / off | Forced `PERSISTENT_CHARS` shares the official ARPG pool (L3). When on, start options become "raise to at least". |
| Tier-ups | trainer | trainer / act reward | Trainer NPC in town, or `AddRewardTierUpgrade` on act bosses |

## World options

| Option | Default | Notes |
|---|---|---|
| Max players | **8** | 1–16. L1 checks 8 in play. |
| Start zone | random | town / beach / escape / desert / random |
| Hub model | A | A / B |
| Acts | 4 | 1–8. Tier rises apprentice → adept → expert → master across the acts. |
| Floors per act | 3 | 1–5 |
| Outdoor zone per act | on | on / off |
| Biomes and themes | all | Per act, drawn without immediate repeats |
| Enemy races per tier | all | The same tier/race picker as the archived generator |
| Bosses | auto | Act bosses from the stock boss ladder (E1) or mini-boss encounters. The final boss is the strongest available. |
| Day/night | cosmetic | cosmetic (`outside.env`) / off (fixed outdoor env). Never gates anything. |
| Loot amount | normal | low / normal / high |
| Side quests | few | none / few / some |
| Seed | random | Deterministic: same parameters + seed give the same files |

## What we deliberately don't do

- **Reuse the official overworld maps.** They are too big, too empty, and carry official flags and time-locked NPCs.
- **Gate anything by time of day.**
- **Make the player walk back.** Every return trip has a shortcut.
- **Grow the town per floor.**
- **Ship copies of game files.** Overrides are built at install time from the user's own install.
