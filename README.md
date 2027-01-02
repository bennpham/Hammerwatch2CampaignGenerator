# Hammerwatch 2 Campaign Generator

A generator for **full Hammerwatch 2 campaigns**. Each one has:
- a start: in town, washed up on a beach, escaping a cave or prison, or lost in the desert;
- a town;
- a chain of compact acts that get harder, each with a boss;
- a final boss at the bottom of the dungeon that wins the game.

It is built for co-op (8 players by default) and for players who want to always know where to go. There is no backtracking, nothing is locked by the time of day, and you choose your pace. You can raise the XP rate, or start at max level, buy your gear and head for the end.

## Status

**Playable from start to victory.** A campaign opens on a road, a wrecked beach, a prison escape or a desert, reaches a town (quest giver, shop, waystone, townsfolk with side quests), then runs through a chain of acts, each with an outdoor zone, random-cave floors and a boss. The town is one of the official campaign's, built from your own install; this is new and not played yet. The other newer options (a town per act, bigger zones, a trainer, quest shops, several bosses per arena, total war, victory slides) are built but not played yet, so they are off by default. What has been played and what hasn't is in [docs/VERIFICATION.md](docs/VERIFICATION.md); what comes next is in [docs/ROADMAP.md](docs/ROADMAP.md).

| Path | Content |
|---|---|
| [src/generator/](src/generator/index.ts) | The generator: pure TypeScript, deterministic per seed |
| [docs/DESIGN.md](docs/DESIGN.md) | What a generated campaign is, and its options |
| [docs/discovery/](docs/discovery/README.md) | Everything we've learned about HW2's scenario format and mechanics, each fact tagged VERIFIED / IN-GAME / ASSUMED |
| [docs/REFERENCE-CAMPAIGNS.md](docs/REFERENCE-CAMPAIGNS.md) | What we learned from the official campaign, Tranquility Shores, and HW1AE's Shaftlocke Tower and Temple of the Sun |
| [probes/](probes/README.md) | Four small test scenarios that check the riskiest mechanics in game before we build on them |
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | The in-game checklist: what was played, and what still has to be |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What gets built next |

## Why a new project

It replaces [Hammerwatch2RogueLikeDungeonGenerator](https://github.com/bennpham/Hammerwatch2RogueLikeDungeonGenerator), now archived. That one treated HW2 like Hammerwatch 1: a town and a chain of cave floors, with a hub that grew a new hole for every band of floors. HW2 is an action RPG with levels, tiers, shops and towns, and it deserves a campaign shape. The low-level pieces of that project carry over: the level writer, tiles, walls, asset scanner and packer ([docs/REUSE.md](docs/REUSE.md)).

## Generating a campaign

You need Hammerwatch 2 installed, its assets unpacked to `unpacked_assets_<n>`, Node 20+, and Steam running (PACKAGER needs it).

```sh
npm ci
npm run gen -- --seed 42 --install   # packs scenarios/hw2cg_42.hsc into the game
npm run dev                          # or use the app
```

Every option in the app also has a flag: see the top of [scripts/dev/gen.ts](scripts/dev/gen.ts), or [docs/DESIGN.md](docs/DESIGN.md) for what each one does. For example:

```sh
npm run gen -- --acts 2 --floors 1 --endgame --total-war --install
npm run gen -- --town haarts --hub acts --save-params parameters.txt --install
npm run gen -- --params parameters.txt --install   # the same campaign again
```

The app starts on a preset, The Long Road; "Load preset…" at the top has the others, and `--preset long-road` is the same one here. It loads and saves the same `parameters.txt`, and shows the chain of acts before you install.

Then pick "Hammerwatch 2 Campaign #42" in the scenario list. Turn off Workshop resource mods while testing.

## Trying the probes

```sh
node probes/install.mjs --all
```

Then pick a "HW2CG Probe" scenario in game and follow [probes/README.md](probes/README.md).
