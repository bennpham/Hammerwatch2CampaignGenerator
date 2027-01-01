# Progression: XP, levels, tiers, start state

## The numbers [VERIFIED, `A/scripts/Data/Player.as`, namespace `Tweak`]

These are script constants, not tweak data:

```
%if CONSOLE_SWITCH  const float XPScale = 1.1f;
%else               const float XPScale = 1.0f;
%if DIFF_SERIOUS || DIFF_HARD  const float ExperienceScale = XPScale * 0.75f;
%else                          const float ExperienceScale = XPScale * 1.0f;
const int ExperiencePerLevel = 1000;  const float ExperienceExponent = 2.0f;
const int StatsPerLevel = 5;
const int AdeptLevel = 5; ExpertLevel = 15; MasterLevel = 30; MaxLevel = 50;
const int StartSkillPts = 0; ApprenticeSkillPts = 3; AdeptSkillPts = 4; ExpertSkillPts = 5; MasterSkillPts = 6;
```

**The curve** (`A/scripts/Behaviors/Actors/Player/PlayerRecord.as:1260`): `LevelExperience(L) = 1000 · L²`, cumulative.

| To reach level | Total XP |
|---|---|
| 2 | 1,000 |
| 5 | 16,000 |
| 15 | 196,000 |
| 30 | 841,000 |
| 50 | 2,401,000 |

- `GiveExperience()` (line 1296) loops level-ups until `MaxLevel`.
- The old tier level caps are commented out, so **tier does not cap level**.
- A level-up refills HP, mana and stamina and calls `Hooks::Call("LevelupCharacter", …)`.

**Kill XP multiplier chain** (`A/scripts/Behaviors/Actors/Player/Player.as:215`):

```
xpMul = currStats.ExperienceMul * buffs.ExperienceMul() * Tweak::ExperienceScale * g_mpExpScale;
xpMul *= modifiers.ExpMul(this, killed);
```

- **Enemy XP** is the unit param `experience-reward`, usually an `XP_*` constant from `A/actors/_actor_stats.inc`. Example: `XP_BEETLE_GREEN 12`, bosses 10,000–30,000.
- **Tier falloff:** `GetExperienceTierScale()` cuts XP when the player out-levels the enemy's tier. A level ≥30 player gets ×0.1 from apprentice enemies.
- **No multiplayer split:** `g_mpExpScale = 1.0` (`BaseGameMode.as:1867`).
- **Quest and script XP** (`AddRewardExperience`, the `GiveExperience` node, `experience_*` items) bypass the multiplier chain.

**Tiers:**
- Tier is 1 = apprentice by default. It is separate from level.
- Tier gates equipment (`EquippedItems.as:76`, `item.GetTier() > m_owner.tier`) and skills (`GUI/PlayerMenu/Skills.as:165`).
- **Official tier-ups** are trainer dialogs (`A/tweak/quests/quests_tiers.inc`, units `A/actors/npcs/trainers/npc_daralon|roman|caroline.unit`):

| Trainer | Requires | Grants |
|---|---|---|
| Daralon | level ≥ 5, 1,000 gold | adept |
| Roman | level ≥ 15, 5,000 gold | expert |
| Caroline | level ≥ 30, 10,000 gold | master |

Each step is `AddConditional("<s>lvl</s><s>ge</s><i>30</i>"); AddRewardGold(-10000); AddRewardTierUpgrade("master");`.

### Respec

The game has two, one for skill points and one for attribute points [VERIFIED in the files; ASSUMED in play]:

| What | Official source | Price | How |
|---|---|---|---|
| Skills | the three tier trainers, as a second offer | 1,500 (Daralon), 10,000 (Roman), 30,000 (Caroline) gold | `AddRewardRefundPickedSkills()` in `A/tweak/quests/quests_tiers.inc` |
| Attributes | the item `attribute_respec`, a potion you drink; sold by the potion shops `madeleine_shop`, `madeleine_shop2` and `robe_shop` (1 to 3 in stock), and in one dig site in Blackbarrow | 10,000 gold before the shop's own modifier | its use effect `RefundPickedStats` (`A/tweak/items/items_consumables_special.sval`) |

- A quest or dialog can refund attributes as well: `AddRewardRefundPickedStats()` (`QuestDialogGeneration.inc:1347`). No stock quest uses it, so it needs a VERIFICATION row before we build on it.
- Ours: the `--trainer` option sells the skill refund at the official prices (row F13). The town's Armory uses weapon and armor shops, which don't stock the potion.
- Players on the Steam forum describe the same two: the trainer's price going from 1,500 to 10,000, and the 10,000 gold potion.

**Start state:**
- `CreateCharacter()` (`PlayerRecord.as:186`) sets level 1, gold 0, tier apprentice.
- Starting items come from the class `starting-items` field (`A/players/classes.inc`), defined as loot tables in `A/players/starting_items.sval`.

**Late joiners** (only when `MOD_PERSISTENT_CHARS` is off; `PlayerRecord.as:235–255`) are caught up to the group:
`GiveExperience(otherExpSum·0.9/n); GiveTier(minTier); GiveGold(max(0, 750·(level-3)))`.

**Quest XP sizes:** `A/tweak/quests/experience_levels.inc` defines `%replace 1_low 250 … 4_high 100000`.

**There is no NG+ or "start at max" mechanic** in the game. The cheats in `A/scripts/Console/Cheats.as` (`cht_levelup`, `cht_give_experience`, `cht_give_tier`, `cht_give_gold`, `cht_plr_level_progress`) are flagged `Cheat` and unavailable to scenarios.

## Persistent characters

- `HW2GameMode.as:78`: `%if MOD_PERSISTENT_CHARS PersistentSaves::SetOverrideDataSource(1000000)`. `BaseGameMode.as:1737` loads players from that pool [VERIFIED by code]. The native `PersistentSaves` side is not readable.
- The official ARPG keeps characters in `saves/persistent/1000000*.hps`.
  - TS uses its own pool (599335218) through custom scripts.
  - Without the modifier, characters live inside the scenario save: a fresh character per save.
- **A custom scenario with `PERSISTENT_CHARS` forced does NOT get the official characters** (IN-GAME 2026-11-27, M1). The picker offers only characters made in that same campaign, and the user calls it a game limit. So for us, persistence means a character carries over between saves and new games **of one campaign**, not from the official campaign. This corrects the earlier reading of L3.
- **Two different scenarios never share characters** (user, tested earlier and confirmed by the developers). Each scenario's hash keeps its own characters.
- **The same scenario id is not enough** [VERIFIED from the save files, 2026-11-27]:
  - Each character is a file `saves/persistent/<unique-key>.hps` (with copies `_1`.. `_3`). Its header, `H2GS 01 01`, is followed by a 4-byte key that is identical in every copy, so it isn't a checksum: it binds the character to a scenario.
  - The two characters made in `hw2cg_42` carry different keys: `4f95db28` on the first build (played 2026-11-26 23:37) and `43c45063` on the `--debug` build (2026-11-27 08:34). Same id and `NameID`, two builds, two keys.
  - **It follows the build, not the name** [IN-GAME 2026-11-27, P8]. A new game on today's plain build of #42 offered no characters. Last night's character was made on a build with the **same name** ("Hammerwatch 2 Campaign #42") but older contents. So any rebuild that changes a file (a generator fix, an option, `--debug`) starts with fresh characters, and we accept that as a game limit.
  - The key is not the `.hsc` header hash (the lobby probe build is `44e6bd13`, its character `ffa9a39b`), not a common hash (FNV-1a, CRC-32, djb2) of the id or name, and not stored in the packed scenario. The engine computes it natively.
- **The `.hsc` header hash follows the contents** [VERIFIED]: identical rebuilds of seed 42 gave `a2f87310` twice, and the `--debug` build gave `227ba042`. Determinism (invariant 1) therefore makes an unchanged rebuild byte-identical.
- **What this means for us:** players can't bring a levelled character in, so **leniency has to come from the generator** (user, 2026-11-27): the XP multiplier and the start options (level, tier, gold, "Endgame start") in DESIGN.md. Every character in a generated campaign is created in it, so the created-character event (P1) fires once per character. That is a natural place for start bonuses. Beware that `GiveExperience` gives to every player in the session (P2), so a late joiner's creation would also boost everyone else. Quest start effects are no better (see The start kit below); the generator uses a quest's repeat-reward flag instead.
- **Interaction with start bonuses:**
  - With persistence on, a character still starts in this campaign (no import is possible), so start bonuses apply once at creation and are kept across its saves.
  - With persistence off, every save starts at level 1 and the generator's start options apply.

## Levers for the generator options

### Tougher or more enemies

- **The game scales by players already:** `GetMaxHp` (`CompositeActorBehavior.as:323`) = base × (1 + `g_mpEnemyHealthScale` × the unit's `mp-scale-fact`) × `Tweak::EnemyHealthMul`. The scale is 0 alone, 0.78 for two, 1.66 for three and 2.45 for four players (`BaseGameMode.as:1866`) [VERIFIED by code]. Numbers and damage don't change with players.
- `EnemyHealthMul` is the difficulty (0.66 / 1 / 1.25 / 1.5) × `EnemyHPMul` (`scripts/Data/Misc.as`): `enemyHealth` patches that one. ASSUMED → **F36**.
- A pack's size is rolled in `PlaceEnemies.as` from the scheme's `amount`. `EnemyPlacementAmountMaxMul` only moves the limits per kind of enemy, so `enemyCount` patches both. ASSUMED → **F37**.

### "XP rate ×N" (ranked)

1. **Override `scripts/Data/Player.as` with a patched `XPScale`.** ← **chosen lever, built (M2).**
   - It scales all kill XP and **leaves quest and script XP alone** [VERIFIED by code: `XPScale` only feeds `Tweak::ExperienceScale`, which only the kill path `Player.as:215` multiplies in; quest rewards and the start kit go through the `GiveExperience` effect, which calls `PlayerRecord.GiveExperience(amount)` unscaled]. So the generator scales its own quest XP rewards (`AddRewardExperience`) by the same factor, and never the start kit's XP, which must land on an exact level.
   - It must be patched at install time from the user's own file; never commit a copy.
   - **How the generator does it:** `generateCampaign` returns `patches` (`src/generator/hw2/progression.ts`: replace `const float XPScale = 1.0f;`, the non-Switch line, which occurs once in build 137 [VERIFIED; a test checks the local install]). `applyInstallPatches` (`src/main/packer.ts`) reads the newest `unpacked_assets_<n>/scripts/Data/Player.as`, replaces that one line, and writes it into the scenario next to the generated files, on install and on export. It refuses when the line isn't there exactly once, rather than ship a silent ×1. At ×1 there is no patch and no override. The same approach as the P5 probe (`probes/install.mjs`).
   - Difficulty still applies on top: Hard and Serious multiply by 0.75.
   - **IN-GAME 2026-11-26 (P5):** with XPScale 10, six green beetles took a level-2 character to 24% of the way to level 3, i.e. 720 of 3,000 XP, or 120 XP each.
   - It works alongside custom-class Workshop mods.
   - This also proves **scenario script overrides are honoured**, which opens the hook/module route below.
2. **Override `actors/_actor_stats.inc` with every `XP_*` constant multiplied.**
   - It is data, not code, and TS already overrides this file.
   - It is install-time patched as well. Units with literal `experience-reward` values are missed.
3. **A permanent buff or equipment modifier** `Modifiers::Experience{mul}`, the class used by the stock meal buff (`A/tweak/buffs/buffs_consumables.sval` ~158, `mul 1.2`).
   - It is per player and needs a delivery mechanism (start item, or a buff that never expires).
   - Fallback only.
4. **Scale quest and script XP** inside the generator: the `AddRewardExperience` amounts and `GiveExperience` nodes. This is always possible, and stacks with any of the above.

### "Start at level N / tier T / gold G" ("start maxed")

The levers below are what the probes proved. What the generator actually emits is the start kit, in the next section.

| What | How | Status |
|---|---|---|
| Level | `GiveExperience{Amount = 1000·(N-1)²}` on `GameEventTrigger{Event 10}` (created character), or on a "start" use-trigger. It gives XP to every player record. | **IN-GAME** (P1 event 10 fires; P2 2,401,000 XP → level 50) |
| Tier | Dialog `AddRewardTierUpgrade("master")` from a start NPC or a forced first dialog. | **IN-GAME** (P3: apprentice → master in one step) |
| Tier, alternative | An item with a `GiveTier` use-effect handed over with `GivePlayerItem`. Not probed. | ASSUMED |
| Gold | Dialog `AddRewardGold(G)`, or quest start effect `AddStartGold(G)`. | **IN-GAME** (P4, P6) |
| Items and gear | `AddRewardItem`, `AddRewardEquipment(slot, quality, tier)`, `GivePlayerItem`, `GivePlayerLoot`. | ASSUMED |

**Multiplayer:**
- Dialog rewards are per player (each player talks to the NPC).
- `GiveExperience` hits everyone present.
- Players who join later are caught up by the late-joiner rule above.

### Tier-ups along the way (built, M2)

`AddRewardTierUpgrade(tier)` is the `GiveTier` effect: on each machine it calls `PlayerRecord.GiveTier` for the local character, which **only ever raises** (`if (int(newTier) <= tier) return;`, `PlayerRecord.as:1274`) [VERIFIED by code; the effect itself IN-GAME, P3]. So tier rewards can be generous: a stronger character is never lowered.
- The town quest gives act 1's tier (above apprentice only, e.g. `--first-act-tier expert`).
- Each act boss quest gives the next act's tier when it differs.
- A hidden `<id>_tier_act<n>` quest per act above apprentice, cycled like the start kit (event 10 → Inactive → Finished) in that act's floors and arena, catches a late joiner up. Force-finishing it rewards every machine's own character, which is harmless: they already have the act's tier.
- Status: ASSUMED in play (rows A6, A7).

### The start kit (built, M2)

What the generator emits for start level, tier and gold. It is granted **once per character**, automatically, when the character is created.

**Why not quest start effects** [VERIFIED by code]:
- Quest state is shared by the session, not per character. `SetQuest` calls `quest.SwitchState(null, …)` (`WorldScript/SetQuest.as`), which syncs the state to every machine (`QuestStateSync`, `GameModeHandler.as:76`).
- On each machine, start effects and rewards go through `ApplyPlayerEffects(instigator, list)` (`IEffect.as:372`), and `GiveExperience`, `GiveGold` and `GiveTier` apply only to `records[i].local`. So each machine's own character gets them, every time the quest starts.
- A quest starts once per save. Start effects would therefore miss a late joiner, and they would hit a persistent character again in each new game. There is also no `AddStartTierUpgrade`.

**The repeat-reward flag** [VERIFIED by code]:
- `SetRepeatRewardFlag(flag)` (stock: Isra's potion quest, `tweak/quests/quests_stores.inc`) names a **character flag**.
- When the quest finishes, each machine checks its own character (`Quest.as:243`). Without the flag, the character gets the normal rewards and the flag; with it, the repeat rewards.
- Rewards written after `SetRepeatRewardFlag` are the repeat rewards. Having none means "once per character".

**What is emitted** (only when a start option is above level 1, apprentice, 0 gold):
- A hidden quest `<id>_start_kit` (`SetHidden`: kept out of the quest log; `SetTurnIn(false)`; no missions, like the stock `*_failed` quests).
- Its rewards: `AddRewardExperience(1000·(N-1)²)`, `AddRewardTierUpgrade(tier)`, `AddRewardGold(G)`, and with start gear one `AddRewardEquipment(slot, quality, tier)` per slot (`main`, `offhand`, `head`, `chest`, `hands`, `feet`, `accessory` ×2: the `Equipment::ParseItemSlot` names; qualities from `Item::ParseQuality`). Its `GiveEquipment` effect rolls an item for the character's class and adds it to the inventory (`GiveEquipment.as`) [VERIFIED by code; ASSUMED in play, row S6]. Then `SetRepeatRewardFlag("<id>_start_kit_given")`.
- In **every level**: `GameEventTrigger{Event 10}` → `SetQuest{kit, Inactive, ForceSet}` → 100 ms → `SetQuest{kit, Finished, ForceSet}`. Force-finishing applies the rewards even though the quest never started (`if (forceSwitch || m_started)`). Every created character re-runs the cycle, and only characters without the flag gain anything.
- Event 10 also fires when a persistent character is **picked** (`PickCharacterWindow.as` → `PlayerRecord.PickedCharacter()` raises `PlayerCreatedCharacter`) [VERIFIED by code]. That is harmless here, because the flag stops a second kit. It also means the comment in `startZone.ts` ("an existing character never fires event 10") is likely wrong; the entry trigger there stays as a fallback.
- Levels: `xpToReachLevel` in `src/generator/hw2/progression.ts`; the reward is exact because quest XP ignores the multiplier.

**Status:** ASSUMED in play (rows S2–S5). The pieces are VERIFIED by code, and the effects are IN-GAME individually (P2 XP to level 50, P3 tier to master, P4/P6 gold). Still to see in game:
- the cycle (Inactive, then force-Finished) and the repeat-reward flag;
- event 10 in levels other than the start road (a late joiner);
- the "Quest complete" announcement it likely shows, which every player may see again whenever someone creates or picks a character.

**Known overlap:** with persistence off, a late joiner is first caught up by the stock rule (0.9 × the average XP, the lowest tier, gold), then gets the kit on top.

### Script hooks (for later)

- `Hooks::Call` points: `CreateCharacter`, `PickedCharacter`, `LevelupCharacter`, `GameModeStart`, `GameModePostStart`, `GameModeSpawnPlayer`, `PlayerRecordLoad/Save`, and more.
- No stock or community asset registers a handler, so the syntax is unknown.
- A `Modules::Module` subclass is auto-instantiated by reflection (`A/scripts/Modules/Module.as`).

Both need scenario script loading, which is the same question as **P5**. Keep these in reserve.

## The Hookshot (checked 2026-12-19)

- **What needs it:** `doodads/generic/hookpoint.unit`. In the random-cave pieces our themes use, only prison has it: `theme_prison/{lane_h_256_3a, x_512_1c, x_512_1d, x_512_1f, x_512_2e}.pfb`. The game rolls pieces at run time (`PrefabPicker`), so the generator can't tell whether a prison floor will have one. **IN-GAME (hw2cg_72):** without the item, a player got into the water of one of these rooms and couldn't get out. [VERIFIED files]
- **The item:** `hookpoint` in `tweak/items/items_quest.sval` (skill `hook_shot`). `hookpoint_dummy` is only for selling. In the official campaign it comes from the Thieves' Tower.
- **Shared:** it is a quest item, and quest items live in one inventory for the whole party, saved with the game (`HW2GameMode.m_questInventory`). [VERIFIED by code]
- **Giving it:** `CheckPlayerItem{Item, UserOnly f, OnFalse}` → `GivePlayerItem{Item, UserOnly f}`. ASSUMED in play: row Z16.
- **No default key:** the player uses it, or binds it, from the skill wheel (`RadialMenu.as`).
