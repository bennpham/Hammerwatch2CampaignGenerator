# Roadmap

Each milestone ends with something that boots in game and with its rows ticked in [VERIFICATION.md](VERIFICATION.md).

## M0: discovery and probes (this phase)

- [x] Discovery docs ([discovery/](discovery/README.md)), design ([DESIGN.md](DESIGN.md)), references, reuse plan
- [x] Four probe scenarios + `probes/install.mjs`; packed (K1)
- [x] **Play the probes and fill in VERIFICATION** (L, P, G, E rows), 2026-11-26
- [x] Update the discovery tags and DESIGN where probes disagree. XP-rate lever: the `Player.as` `XPScale` patch (P5 ✅). Shortcut device: the waystone travel agency (G6/G7 ✅).

## M1: core port and the thinnest end-to-end campaign

- Scaffold Electron + React + TS + Vitest, as in the archived repo.
- Port the core modules ([REUSE.md](REUSE.md)): SVAL, model, writer/reader, tiles, walls, rand, check, catalog + scanner, packer.
- Generate **start zone (town) → town → 1 act (2 random-cave floors) → boss arena → victory popup**:
  - one main quest;
  - arrows and announcements;
  - a Town respawn point.
- Headless CLI `npm run gen -- --seed 42 --install`.
- **In-game checks carried over from M0:**
  - G5: the minimap reveal on a real-size level;
  - G8: the quest giver's icon switches to "hand in" once the mission is solved;
  - L4: the revive button shows the town's `.lang` name.

## M2: acts and hub models

- N acts with tier progression, act flags, and floors per act.
- Hub model A: a waystone with flag-gated destinations, and shop tiers by act.
- Hub model B: act towns, each with its own Town respawn point.
- Boss ladder per act and a final boss.

## M3: start zones and outdoor levels

- Port the AE `world/` builder to HW2 output.
- Biomes: coast, desert, highlands, woods, snow.
- Starts: beach, escape (prison/cave → surface), desert, town.
- An optional outdoor zone per act.

## M4: quests and guidance polish

- Side quests (kill, collect, find) with a density option.
- Quest-gated shops, a trainer, and the tier-up option.
- An optional custom victory slideshow.

## M5: progression options

- XP multiplier (the lever chosen in M0).
- Start level, tier and gold; the "Endgame start" preset.
- Persistence interplay ("raise to at least").

## M6: GUI and parameters

- A new parameter sheet with the [DESIGN.md](DESIGN.md) options; **max players defaults to 8**.
- `parameters.txt` load/save; install, export folder, export zip.
- A map or flow preview of the act chain.
