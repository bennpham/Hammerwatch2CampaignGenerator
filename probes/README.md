# Probe scenarios

Four tiny hand-written HW2 scenarios. Each checks a group of mechanics the design relies on before we build the generator. Results go in [../docs/VERIFICATION.md](../docs/VERIFICATION.md).

The levels are deliberately bare: flat tiles, no walls, a few doodads and scripts. You can walk off the edge into the dark; that's expected.

## Install

Steam must be running, because PACKAGER needs it.

```sh
node probes/install.mjs --check            # static checks only (asset paths exist, exits land on LevelStarts)
node probes/install.mjs --all              # check, copy, patch, pack all four into HW2/scenarios/*.hsc
node probes/install.mjs hw2cg_probe_lobby  # just one
node probes/install.mjs --remove <id>      # uninstall
```

- `HW2_ROOT=<path>` overrides the install folder.
- The installer:
  1. copies the probe to `HW2/scenarios/<id>/`;
  2. adds a plain `logos.png`;
  3. applies install-time patches made from **your own** `unpacked_assets_<n>` (only the progression probe has one);
  4. runs `PACKAGER.exe -l <id>`;
  5. checks the `.hsc` starts with `HW2S`;
  6. deletes the loose folder so the scenario is listed once. Add `--keep-source` to keep a copy in `HW2/generated_sources/<id>/`.
- **Turn off Workshop resource mods** while testing (`no_gold_loss_on_death`, `fasttravel`, `better_shops`, …).

## Probe 1: `hw2cg_probe_lobby` (rows L1–L9)

Persistent characters are forced. Note (M1, 2026-11-27): the picker offers only characters made in this scenario, not official ones.

1. **Lobby:** check the player limit shows 8 (L1) and that three start levels are offered (L2). Check the character picker (L3).
2. **Town (`outside.env`):**
   - the left hole goes to the dungeon;
   - the right hole goes to the static-sky level;
   - the well refills potions (L9).
3. **Dungeon:** step onto the square by the sign to die. Revive and confirm you appear in Probe Town (L4), roughly 8 hours later (L5).
4. **Static sky:** stay 5+ minutes and confirm the sky never changes (L6). Compare with the Town, which should cycle (L7).
5. No exit should jump the clock (L8).

## Probe 2: `hw2cg_probe_progression` (rows P1–P7)

No persistence, so start a **new character**.

1. On arrival, "Created-character event fired" should show and you should be level 2 (P1).
2. Kill one green beetle (east) and note the XP: **120 means the `Player.as` override works**, 12 means it is ignored (P5).
3. Quartermaster: accept the quest. You should get +5,000 gold and +1,000 XP at once (P6). Kill 3 beetles and hand it in (P7).
4. Angel statue: use it. You should be level 50 (P2). Have a second player check theirs too.
5. Trainer: accept. You should be master tier and have +100,000 gold (P3, P4).

## Probe 3: `hw2cg_probe_guidance` (rows G1–G10)

1. Camp:
   - the announcement shows (G10);
   - the minimap is revealed (G5);
   - an arrow points north-east to the cave hole (G3);
   - a marker sits on the Guide (G4).
2. Talk to the Guide: two quests are offered (G1). Accept both and track "find the cave". Check the Tab overlay (G2).
3. Before entering the cave, use the **obelisk** (south-west). The travel window opens (G6). Note whether the two destinations are hidden or greyed (G7).
4. Enter the cave. The flag mission completes (G8), and the arrow points to the way back. Kill 4 beetles for the side quest.
5. Back in camp, the obelisk now lists the cave and travel works (G7). Hand in both quests.
6. Wait until night (about 25 real minutes from midday, or die to jump the clock) and talk to the Guide again (G9).

## Probe 4: `hw2cg_probe_ending` (rows E1–E6)

1. Left statue (armour): the Shock Widow spawns (E1) and the boss bar appears (E2).
2. Fight it for a bit to see its behaviour, then use the middle statue (angel) to kill it at once (E6).
3. "Boss defeated" shows (E3), and 4 s later the end popup shows (E4). Try **Continue**.
4. Right sign: plays the stock outro slideshow (E5). Note what happens when it ends.

## Files

| Probe | Files |
|---|---|
| `hw2cg_probe_lobby/` | `info.xml` + `levels/hw2cg_probe_lobby/{town,dungeon,static_day}.lvl` |
| `hw2cg_probe_progression/` | `info.xml`, `field.lvl`, `tweak/quests/hw2cg_probe_progression.{mas,inc}`, two NPC wrappers, `.lang`. `scripts/Data/Player.as` is **not** in the repo; the installer generates it from your install. |
| `hw2cg_probe_guidance/` | `info.xml`, `camp.lvl`, `cave.lvl`, the quest `.mas`/`.inc`, the Guide NPC, `.lang`, `tweak/hw2cg_probe_guidance_travel.sval` |
| `hw2cg_probe_ending/` | `info.xml` + `arena.lvl` |

## Probe 5: `hw2cg_probe_bosses` (rows B1–B9)

Generated, not hand-written: `npm run probe:bosses` writes it with the campaign's own arena builder. Then `node probes/install.mjs hw2cg_probe_bosses`.

1. Start a new game and pick a boss with the arrows beside the start name. A new character arrives at level 50.
2. Use the armour statue (left of the arrival point): invulnerable for 30 minutes (a barrier effect shows), potions full.
3. Step past the middle of the arena: the boss spawns.
4. Watch it fight for a bit, then use the angel statue (right of the arrival point) to kill it.
5. Note the result in its B row, then start a new game for the next boss.

## Probe 6: `hw2cg_probe_outdoor` (rows O1–O9)

Generated: `npm run probe:outdoor` writes it with the campaign's own outdoor-zone builder (`src/generator/levels/outdoorZone.ts`). Then `node probes/install.mjs hw2cg_probe_outdoor`.

Five zones, one per biome. Each is its own start, and they're chained in a loop, so walking the trail from the coast visits every one:

| Zone | Arrives by | Leaves by |
|---|---|---|
| Palm coast | a beach | a road north |
| Highlands | a road from the south | a cave mouth |
| Night woods | a cave mouth | a road north |
| Desert | a road from the south | a cave mouth |
| Snowfields | a cave mouth | a road north (back to the coast) |

1. Start a new game at the Palm coast. Look round the beach first: walk into the water, along the cliffs, into the trees.
2. Follow the ping marker along the trail. Fight the three packs on the way.
3. Leave by the road or the cave. Repeat in each zone, and note anything odd in the O rows.
