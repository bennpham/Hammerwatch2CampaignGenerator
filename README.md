# Hammerwatch 2 Campaign Generator

A generator for **full Hammerwatch 2 campaigns**. Each one has:
- a start: in town, washed up on a beach, escaping a cave or prison, or lost in the desert;
- a town;
- a chain of compact acts that get harder, each with a boss;
- a final boss at the bottom of the dungeon that wins the game.

It is built for co-op (8 players by default) and for players who want to always know where to go. There is no backtracking, nothing is locked by the time of day, and you choose your pace. You can raise the XP rate, or start at max level, buy your gear and head for the end.

## Status

**Discovery and design.** No generator yet. Right now the repo holds:

| Path | Content |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | What a generated campaign is and the options it will have |
| [docs/discovery/](docs/discovery/README.md) | Everything we've learned about HW2's scenario format and mechanics, each fact tagged VERIFIED / IN-GAME / ASSUMED |
| [docs/REFERENCE-CAMPAIGNS.md](docs/REFERENCE-CAMPAIGNS.md) | What we learned from the official campaign, Tranquility Shores, and HW1AE's Shaftlocke Tower and Temple of the Sun |
| [probes/](probes/README.md) | Four small test scenarios that check the riskiest mechanics in game before we build on them |
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | The checklist those probes fill in |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What gets built next |

## Why a new project

It replaces [Hammerwatch2RogueLikeDungeonGenerator](https://github.com/bennpham/Hammerwatch2RogueLikeDungeonGenerator), now archived. That one treated HW2 like Hammerwatch 1: a town and a chain of cave floors, with a hub that grew a new hole for every band of floors. HW2 is an action RPG with levels, tiers, shops and towns, and it deserves a campaign shape. The low-level pieces of that project carry over: the level writer, tiles, walls, asset scanner and packer ([docs/REUSE.md](docs/REUSE.md)).

## Trying the probes

You need Hammerwatch 2 installed, its assets unpacked to `unpacked_assets_<n>`, Node 18+, and Steam running.

```sh
node probes/install.mjs --all
```

Then pick a "HW2CG Probe" scenario in game and follow [probes/README.md](probes/README.md).
