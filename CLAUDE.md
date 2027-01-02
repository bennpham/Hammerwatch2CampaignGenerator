# Hammerwatch 2 Campaign Generator

This project generates **full Hammerwatch 2 campaigns**:
- a varied start (town, shipwreck beach, cave or prison escape, desert);
- a town;
- a chain of compact acts, each with an act boss;
- a final boss that wins the game.

The output is an HW2 scenario packed into a `.hsc` with the game's own `PACKAGER.exe`.

**Status: M1–M6 built.** M1–M3 are largely played; the options from the finish-roadmap run (section F of VERIFICATION) are not, and are off by default, except the official towns and the arena looks (the user's choice, 2026-12-24). The generator makes a full campaign: a varied start, the town with its quest giver and townsfolk, a chain of acts (an outdoor zone, random-cave floors, a boss arena) and victory. What is left is in [docs/ROADMAP.md](docs/ROADMAP.md), unplayed rows in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Code map

| Path | Content |
|---|---|
| `src/generator/index.ts` | `generateCampaign(params, seed)`: builds every file, runs the checks, refuses to ship a problem |
| `src/generator/campaign.ts` | The plan: names, rooms, quest ids, flags, paths. All randomness, in one `Rand` |
| `src/generator/sideQuests.ts` | The townsfolk, their side quests and chatter (the words are in `catalog/townsfolk.ts` and `enemies.ts`) |
| `src/generator/exile.ts`, `levels/stash.ts` | The exile: the start gear and gold, hidden in town |
| `src/generator/townServices.ts` | The optional trainer, and the shops that open through side quests |
| `src/generator/levels/` | `startZone`, `town`, `actTown` (hub model B), `caveFloor`, `builtFloor` (a floor of our own, on a ground plan from `floorLayout`), `sideQuests` (targets on floors), `bossArena`, `outdoorZone`, `mixed` (other races among an act's packs), `war` (total war: fronts and reinforcements), `siege` (the burning town: fires, on the walls listed in `catalog/houseFires.ts`, and raids), and `common` (guidance, lights, walled areas) |
| `src/generator/outdoor/` | The outdoor builder ported from AE `world/`: land mask, cliff rim and fence, trails, scatter, biomes; `open` is the layout of the open world's zones |
| `src/generator/hw2/` | SVAL, level model/writer/reader, tiles, walls, logo, `info.xml`, the text files (`.lang`, quests, NPC, travel) |
| `src/generator/catalog/stockTowns.ts`, `hw2/townImport.ts` | Official towns as our town: the service spots, and the install-time scenery import |
| `src/generator/catalog/arenas.ts`, `levels/arenaDressing.ts` | How each boss's arena looks, and the builder that keeps the fight's space clear |
| `src/generator/catalog/hw2Route.ts` | The official campaign's dungeons and bosses as a chain of acts, and its words (`route: 'hw2'`) |
| `src/generator/catalog/floorLooks.ts` | The eleven looks of our own floors: shape, tiles, walls, what each kind of room holds |
| `src/generator/check.ts` | The scenario checks behind the invariants below |
| `src/generator/catalog/` | The asset snapshot (`npm run scan`), random-cave rooms, act themes |
| `src/generator/config/` | `parameters` (every option, its default and check), `choices` (what the list options can hold), `parametersFile` (`parameters.txt`) |
| `src/generator/config/presets.ts` | The app's presets, and its default (The Long Road: the balance that was played; don't change its numbers without asking) |
| `src/cli/flags.ts` | One flag per option, for `npm run gen` |
| `src/main/`, `src/renderer/` | The Electron app (`ParameterSheet`, `ActChain`); `src/main/packer.ts` installs with PACKAGER |

A new option needs: a field in `parameters.ts`, a note in `parametersFile.ts`, a flag in `flags.ts`, a control in `ParameterSheet.tsx`. The types or a test fail for each one left out.

## Pillars (see [docs/DESIGN.md](docs/DESIGN.md))

- Always tell the player where to go: tracked main quest, arrows, announcements, revealed minimap.
- No backtracking, but no checkpoint rushing: waystone checkpoints every few floors, a finished act is never in the way again, floors re-fill when entered going down, and death returns you to town.
- Nothing is gated by time of day.
- Dense, compact levels of our own, not the official overworld maps.
- Progression options: XP rate, start level/tier/gold, up to "start maxed".
- 8 players by default.

## Docs map

| Path | Content |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | Campaign shape, hub models, guidance, quests, the option sheet |
| [docs/discovery/](docs/discovery/README.md) | The HW2 fact base. Read the relevant page before emitting anything. |
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | In-game check rows (K/L/P/G/E/M/C/B/A/S/O/Z/F) and their results |
| [docs/REFERENCE-CAMPAIGNS.md](docs/REFERENCE-CAMPAIGNS.md) | Official HW2, Tranquility Shores, example_scenario, HW1AE Shaftlocke and Sun Temple |
| [docs/REUSE.md](docs/REUSE.md) | What to port from the sibling generators, and what not to |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Milestones M0–M6 |
| [probes/README.md](probes/README.md) | The probe scenarios and how to install them |
| [.claude/skills/hammerwatch2-modding/](.claude/skills/hammerwatch2-modding/SKILL.md) | Modding rules of thumb, plus the archived discovery log |

## Fact tags

Every HW2 fact in the docs is tagged:
- **VERIFIED**: read in game files or produced by game tools;
- **IN-GAME**: seen while playing, with a VERIFICATION row;
- **ASSUMED**: not seen in play yet. **Don't build on an ASSUMED fact without a VERIFICATION row.**

## Invariants (carried over from the archived generator)

1. **Deterministic:** the same parameters and seed give byte-identical files. All randomness goes through one seeded RNG.
2. **Bounded loops:** every retry loop has a cap.
3. **Validate, don't crash:** bad parameters return `{ok:false, errors}`.
4. **Every exit lands somewhere:** every exit's `Level` + `StartID` has a matching `LevelStart`, and every start level has a default LevelStart.
5. **Every emitted asset path exists** in the scanned snapshot of the user's `unpacked_assets_<n>`.
6. **One id counter per level**, shared by units and scripts.
7. **Never write `info.sval`.** PACKAGER compiles it from `info.xml`.
8. **Never copy game files into the repo.** Overrides (e.g. a patched `scripts/Data/Player.as`) are produced from the user's install at install time.
9. **Namespace everything** by scenario id: `levels/<id>/…`, `tweak/quests/<id>.mas`, flags `<id>_…`. Scenario ids and paths are global.
10. **Nothing depends on time of day,** and the town layout never grows with floor count.

## Local paths

- **Hammerwatch 2:** `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch 2\`. Base assets are in `unpacked_assets_137/`, official levels in `scenarios/hammerwatch2/levels/`.
- **HW1 Anniversary Edition** (ideas only): `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch Anniversary Edition\scenarios\`.
- **Sibling repos**, in `d:\Users\benng\Documents\GitHub\`:
  - `Hammerwatch2RogueLikeDungeonGenerator`: archived; the code to port.
  - `HammerwatchAERogueLikeDungeonGenerator`: world, map, lobby and boss algorithms, and HW2 biomes.

## Commands

- `npm run typecheck && npm test`: the gate before every commit. Tests that need the game skip without it.
- `npm run gen -- --seed N [--install]`: generate headless into `out-scenarios/<id>/`, or install and pack into the game. Also `--route random|hw2` (`hw2`: the official campaign's nine dungeons and bosses in order), `--acts N`, `--floors N`, `--checkpoint-every N`, `--checkpoint-before-boss`, `--no-fresh-floors`, `--theme classic|new|every` or a list (`classic`: cave_light, cave_dark, prison; `new`: the floors we build ourselves), `--biomes`, `--races`, `--bosses` (comma-separated lists, or `all`), `--loot low|normal|high`, `--day-night cosmetic|off`, `--name`, `--params FILE` / `--save-params FILE` (a `parameters.txt`), `--players N`, `--no-persist`, `--debug` (a boss-kill statue in every arena), `--no-tier-ups` (no tier rewards from the town and act bosses), `--start road|beach|escape|desert|random` (default random), `--no-act-zones` (no outdoor zone before each act), `--zone-size small|medium|large` (outdoor zones; default small), `--open-world` (the act zones are open land: a hint, and a marker once the way down is found or after a while), `--town random|haarts|scalem|aventurine|camp|square` (default random: one of the official towns, their scenery taken from the install; `square` is our plain fallback and is never drawn), `--hub single|acts` (default single; `acts` gives each later act a small town of its own), `--trainer` (tiers and forgetting skills, for gold), `--quest-shops` (the townsfolk sell once one job of theirs is done), `--bosses-per-arena N` (1–4, default 1), `--mixed-enemies` (one or two other races of the tier among each act's packs), `--total-war` (rival races, allies and warring bosses), `--burning-town` (houses on fire, and a raid on the town per act), `--victory-slides` (story screens: one at the start, two before the victory window), `--side-quests none|few|some` (default few), `--keep-source`. `--preset ID` (start from one of the app's presets: `long-road`, `hard-road`, `winding-road`, `hw2-story`, `hw2-story-boosted`, `hw2-story-short`, `lords-of-the-sands`, `town-on-fire`, `boss-rush`, `short-trip`, `bare-bones`). Enemies: `--enemy-health N` and `--enemy-count N` (install-time script patches, like the XP). Progression: `--xp N` (kill XP ×N via an install-time `Player.as` patch, quest XP scaled too), `--start-level N`, `--start-tier apprentice|adept|expert|master`, `--start-gold N`, `--start-gear none|common|…|legendary`, `--exile` (the start gear and gold are hidden in town, to be found first), `--endgame` (level 50, master, 100,000 gold, epic gear; `--start-*` flags still apply beside it), `--first-act-tier start|apprentice|…` (act 1's enemy tier; `start` follows the start tier).
- `npm run demo -- [name] [--debug] [--dry-run]`: install the ready-made campaigns in `demos/` (one `parameters.txt` each). `npm run demo:zip` packs them with their installer into `out-scenarios/hw2-campaigns.zip`, for a PC without a checkout.
- `npm run probe:bosses`: regenerate the boss probe `probes/hw2cg_probe_bosses/` (one bare arena per stock boss).
- `npm run probe:outdoor [seed]`: regenerate the outdoor probe `probes/hw2cg_probe_outdoor/` (one zone per biome, chained).
- `npm run dev`: the app.
- `npm run scan`: refresh the asset snapshot from `unpacked_assets_<n>` (a test fails when it is stale).
- `node probes/install.mjs --check | --all | <id> | --remove <id>`: static checks, or install and pack the probes. Steam must be running for packing.

## Git

- Work on `main`, one commit per feature.
- Commit only when asked.
