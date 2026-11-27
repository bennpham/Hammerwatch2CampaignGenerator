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

**Start state:**
- `CreateCharacter()` (`PlayerRecord.as:186`) sets level 1, gold 0, tier apprentice.
- Starting items come from the class `starting-items` field (`A/players/classes.inc`), defined as loot tables in `A/players/starting_items.sval`.

**Late joiners** (only when `MOD_PERSISTENT_CHARS` is off; `PlayerRecord.as:235–255`) are caught up to the group:
`GiveExperience(otherExpSum·0.9/n); GiveTier(minTier); GiveGold(max(0, 750·(level-3)))`.

**Quest XP sizes:** `A/tweak/quests/experience_levels.inc` defines `%replace 1_low 250 … 4_high 100000`.

**There is no NG+ or "start at max" mechanic** in the game. The cheats in `A/scripts/Console/Cheats.as` (`cht_levelup`, `cht_give_experience`, `cht_give_tier`, `cht_give_gold`, `cht_plr_level_progress`) are flagged `Cheat` and unavailable to scenarios.

## Persistent characters

- `HW2GameMode.as:78`: `%if MOD_PERSISTENT_CHARS PersistentSaves::SetOverrideDataSource(1000000)`. `BaseGameMode.as:1737` loads players from that shared pool [VERIFIED].
- The official ARPG keeps characters in `saves/persistent/1000000*.hps`.
  - TS uses its own pool (599335218) through custom scripts.
  - Without the modifier, characters live inside the scenario save: a fresh character per save.
- A stock-script scenario with `PERSISTENT_CHARS` forced **shares the official ARPG character pool** (IN-GAME 2026-11-26, L3).
- **Interaction with start bonuses:**
  - With persistence on, players arrive with their own level and tier, so start bonuses should be off or top-up only ("raise to at least level N").
  - With persistence off, every save starts at level 1 and the generator's start options apply.

## Levers for the generator options

### "XP rate ×N" (ranked)

1. **Override `scripts/Data/Player.as` with a patched `XPScale`.** ← **chosen lever.**
   - It scales all kill XP and leaves quest XP alone.
   - It must be patched at install time from the user's own file; never commit a copy.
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

### Script hooks (for later)

- `Hooks::Call` points: `CreateCharacter`, `PickedCharacter`, `LevelupCharacter`, `GameModeStart`, `GameModePostStart`, `GameModeSpawnPlayer`, `PlayerRecordLoad/Save`, and more.
- No stock or community asset registers a handler, so the syntax is unknown.
- A `Modules::Module` subclass is auto-instantiated by reflection (`A/scripts/Modules/Module.as`).

Both need scenario script loading, which is the same question as **P5**. Keep these in reserve.
