# What to reuse from the sibling projects

All the siblings live next to this repo in `d:\Users\benng\Documents\GitHub\`.

## Hammerwatch2RogueLikeDungeonGenerator (archived)

An Electron + React + TypeScript app for HW2 (build 137).

**Why it was archived:**
- It's an HW1-style rogue-like: a town plus a chain of random caves.
- The town grew one exit hole per band of floors, which overflowed the plaza (IN-GAME 2026-10-16). It was fixed by growing the town, a fix that never got verified.
- There is no final boss and no ending; the last floor just returns to town.
- Only one in-game checklist row was ever confirmed (shop stalls work).

### Take as is (pure, deterministic, tested)

| Module | What it gives us |
|---|---|
| `src/generator/hw2/sval.ts` | SVAL parse + `SvalWriter` |
| `src/generator/hw2/model.ts` | `Hw2Level`, units/scripts/prefabs/sensors, `P.*` param helpers, one id counter |
| `src/generator/hw2/levelWriter.ts`, `levelReader.ts` | `.lvl` render and parse (also for reading stock levels as templates) |
| `src/generator/hw2/tiles.ts` | Tile RLE encode/decode, `TileLayers` |
| `src/generator/hw2/walls.ts` | `placeWalls` (wall-piece resolution by connectivity) |
| `src/generator/hw2/logo.ts` | Generated `logos.png` |
| `src/generator/core/rand.ts` | java.util.Random-compatible RNG |
| `src/generator/check.ts` | Ids unique, references resolve, assets exist, every exit lands on a LevelStart |
| `src/generator/catalog/assets.ts` + `scripts/scan-hw2-assets.mjs` | Asset snapshot from the user's `unpacked_assets_<n>`: units, lights, tilesets + sizes, envs, prefabs, enemy races by tier, random rooms, shops, regions |
| `src/main/packer.ts` | Find the install (Steam libraries), write `scenarios/<id>/`, run `PACKAGER -l`, judge by `HW2S`, keep or remove the source |

### Adapt

| Module | Change |
|---|---|
| `hw2/scenario.ts` (`renderInfoXml`) | Drop the hardcoded `<tag>Rogue-like</tag>`, add `<includes>` support, `DEFAULT_MAX_PLAYERS = 8`, several start levels |
| `floors/randomCaveFloor.ts` | The random-cave floor builder. Keep it for dungeon floors; replace "band returns to town" wiring with act wiring |
| `catalog/depth.ts` | Tier/race/theme per floor. Tiers become per act, not per band of 3 |
| `catalog/townShops.ts`, `town/buildTown.ts` | Shop stalls and the `CheckFlag` tier chain are useful. **The layout is not:** it grew per band |
| `config/configFile.ts` | The `parameters.txt` IO pattern |
| `src/main/*`, `src/renderer/*` | The Electron shell. The renderer gets a new parameter sheet |

### Don't carry over

- The per-band portal holes in town.
- "The final floor returns to town".
- The `EndOfCampaign` expectation (the node is unusable).

Its docs are worth keeping as history: `docs/BOOT-CHECKLIST.md`, `docs/NEW-MECHANICS.md`, `.claude/skills/hammerwatch2-modding/references/DISCOVERY-LOG.md`. The last one is ported into this repo's skill.

## HammerwatchAERogueLikeDungeonGenerator (active, AE)

This is the most developed sibling. It writes AE levels, but **the engine is the same family** (SVAL, tile RLE, world scripts, PACKAGER), and it already experiments with HW2 content. Reuse the **algorithms**, not the AE-specific output.

| Path | What it gives us |
|---|---|
| `src/generator/world/*` | **The compact outdoor-level builder** (`docs/plans/world-mode.md`): island mask, hub camp at the start, objective sites, trails, packs and ambushes, scatter, plateaus, a reachability flood, coast cliffs. This is the reference for our start zones and act outdoor zones. |
| `src/generator/custom/hw2/biomes.ts` | Three HW2 biomes already defined with tileset layers (highlands, coast, night woods). Paths there carry an `hw2/` prefix for AE; drop it for HW2. |
| `src/generator/map/*` | Rooms, passages, walls (`aeWalls.ts`), reachability, seal checks: hand-built dungeon layouts |
| `src/generator/lobby/*` | Town/lobby layouts, shops, presets |
| `src/generator/boss/*` | Arena geometry, waves, spawn points, pickups. For act and final boss arenas. |
| `src/generator/campaign.ts` | Campaign wiring between floors, worlds and lobbies |
| `docs/discovery/hammerwatch-2-spikes.md`, `hammerwatch-2-assets.md` | HW2 asset notes from that project |
| `docs/plans/hammerwatch-2-bosses.md`, `hammerwatch-2-content.md`, `campaign-mode.md` | Plans touching HW2 bosses and content |

**Watch out:** AE doodads such as `outlook_fountain` and `deco_vendor_cart` don't exist in HW2. Every path must come from the HW2 snapshot.

## HammerwatchRogueLikeDungeonGeneratorRemake (HW1) and SeriousSamBDRogueLikeDungeonGenerator (SSBD)

These are older and sideways relatives. Only consult them for ideas already ported into the AE generator: house, castle bridge, sky shop, sun bazaar.
