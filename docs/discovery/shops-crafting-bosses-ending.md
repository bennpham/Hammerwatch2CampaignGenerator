# Shops, crafting, rest, bosses and the ending

## Shops [VERIFIED]

**Definitions:**
- `A/tweak/shop/shops.sval` (`<loader>GenericShopProvider::LoadMultiple</loader>`) includes about 40 `shop_<npc>.inc` files with ids `<npc>_shop`.
- **Fields:** `id`, `name`, `gold`, `restock-time`, `sell-price-modifier`, `buy-price-modifier`, `sell-whitelist`/`sell-blacklist`, `sell-equipment-to`, `sell-non-equipment-to`, `items` (e.g. `%block item tool_shovel 2`), `equipment`, `loot` (loot-table ids such as `shop_equipment_attack_adept`).
- **Our own shops** go in an additive file such as EX `tweak/shop/k_shop.sval`, which has its own `<loader>` line.

There are two ways to open a shop:

| Route | How | Status |
|---|---|---|
| `ShopArea{Shop="tweak/shop/shops.sval:<id>", Title, Description, #Player:[use, User]}` behind a `UseTrigger{Icon 4}` | A stall, no NPC | **IN-GAME:** the archived generator's stalls opened and buying worked (2026-10-16). |
| NPC dialog `AddShopPrompt("<file>:<id>")`, or `AddOptionsPrompt` + `AddShopAsOption` | How the official game does it | Stock store NPCs have time-gated `Dialog`/`Schedule` blocks, so use our own wrappers. |

**Our quest shops** (`src/generator/townServices.ts`) are such a file, `tweak/shop/<id>_shops.sval`. Its `loot` names the game's own tables: `shop_equipment_attack|noaccessory|accessory|any_<tier>` and `shop_general_<tier>` exist for all four tiers in `A/tweak/shop/shops_loot.sval` [VERIFIED]. In play: ASSUMED → **F14**.

**Tiered stock** (the Shaftlocke pattern): gate prompts or `ShopArea` variants by Run flags (`<id>_act<N>_reached`) so the shop offers better tiers as acts are reached. The archived generator did this with `CheckFlag` chains.

## Crafting, potions, rest [VERIFIED]

**Crafting:**
- `A/tweak/crafting/_crafting_ids.sval` defines `workbench`, `cook`, `apothecary`, `craft_weapons`, `craft_armor`, `craft_metal`, enchanting, ….
- It is opened by `CraftingArea{Crafter}` or the dialog `AddCraftPrompt` / `AddCraftAsOption`.
- Stock NPC roles:
  - barbas: blacksmith (shop + `craft_metal`);
  - peter: enchanter;
  - robe and tucker: potions;
  - joy: tailor;
  - isak: leather;
  - tyris: armour.

**Potions:** `PotionRefill{State 1=All|2=Inventory|3=Equipped, #PlayerTarget:[use, User], OnRefilled}` behind a `UseTrigger`.
- It is IN-GAME untested (archived checklist T3) → **L9**.
- Respawn, sleep and travel also refill potions.

**Sleep:** `PlayerSleep` / `AllPlayersSleep{SpawnPointID, GoldCostBase, GoldCostPerHour}`. It advances the clock, so we don't need it.

**Doodads:**
- `doodads/generic/well.unit`, `smith_anvil.unit`, `cauldron.unit`, `campfire.unit`, `tent_shaman.unit`, `counter_wood.unit`;
- `doodads/furniture/workbench.unit`, `bed_*`;
- `doodads/fallowfields/fountain.unit`.

**Prefabs:** `prefabs/misc/cooksite.pfb`, `worksite.pfb`, `tellertable.pfb`, `prefabs/houses/tavern_1..4.pfb`.

**Trainers:** see [progression.md](progression.md). For the generator: either a trainer NPC in town (level and gold gated, the official feel) or an automatic tier-up as an act reward (`AddRewardTierUpgrade` on the act-boss quest).

## Bosses [VERIFIED assets; in-game behaviour ASSUMED]

**Boss actors** live in `A/actors/bosses/<name>/`:

Ordered by kill XP (`XP_BOSS_*` in `A/actors/_actor_stats.inc`), which is a reasonable first guess at a difficulty ladder for act bosses.

| Folder | Unit(s) | XP | Notes |
|---|---|---|---|
| `commodore_sinkage` | `boss_sinkage.unit` | 1,000 | pirate captain |
| `barrington` | `boss_barrington.unit` | 4,000 | thieves' tower |
| `shock_widow` | `boss_shock_widow.unit` | 9,000 | giant spider |
| `dace_arden` | `boss_dace_arden.unit` | 10,000 | crypt |
| `malgar` | `boss_malgar.unit`, `boss_malgar_duplicate.unit` | 15,000 | ruins; the duplicate suggests a clone phase |
| `judge_supreme` | `boss_judge.unit` | 20,000 | spire |
| `doombringer` | `boss_doombringer.unit`, `boss_doombringer_blight.unit` | 25,000 | dragon |
| `blight_the_horrible` | `boss_blight.unit` | 30,000 | Castle Superbia |
| `archibald_steelwill` | `boss_brother.unit`, `boss_brother_yield.unit` | — | Castle Superbia; scripted yield |
- **Official arenas:** `S/levels/**/_boss_*.lvl`. Clean replay copies are in `A/levels/boss_repeat/_boss_*_repeat.lvl`, which use `boss_challange.env`.
- **Stock spawn shape** (`_boss_shock_widow.lvl`): `SpawnUnit{UnitType actors/bosses/shock_widow/boss_shock_widow.unit, JitterX/Y 20}` with comment `shock_widow`. Then `UnitDestroyedTrigger{#Units:[spawn, LastSpawned]…}` (triggerTimes 1).
- **Boss bar** (from `_boss_judge.lvl`):

```xml
<string>CreateBossBar</string> …
<dict>
	<string name="Portrait">gui/bossbar/portraits.sval:judge</string>
	<int name="SortOrder">-1</int>
	<string name="Style">gui/bossbar/default_boss_bar.gui</string>
	<array name="#Actors"><int>3134</int><string>LastSpawned</string></array>
</dict>
```

  Only `sinkage`, `judge` and `judge_naked` portraits exist (`A/gui/bossbar/portraits.sval`). Leave `Portrait` out for other bosses. Related nodes: `RemoveBossBar`, `SetBossBarVisibility`, `SetBossBarPortrait`.
- **Built-in boss bars** [VERIFIED]: stock boss units carry their own `bossbar` dict (`id`, `style`, `start-hidden`, `sort-order`, `portrait`), e.g. `boss_shock_widow.unit` line 27. `CompositeActorBehavior.LoadParams` adds it when the unit loads, so **`CreateBossBar` is only needed for non-boss units** (mini-bosses), **and for Judge Supreme and Archibald**, whose units have no `bossbar` block: Judge's arena raises `CreateBossBar{Portrait gui/bossbar/portraits.sval:judge, SortOrder -1, Style gui/bossbar/default_boss_bar.gui, #Actors}` [VERIFIED; IN-GAME: B5 showed no health without it].
- **Engine bug: bar lost on reload** [IN-GAME 2026-11-26, E2]. The bar is added only if the HUD already exists. The devs' own comment says: *"If the actor loads before the HUD exists then we won't add the bar."* A boss that is still alive when its level reloads (after a death) comes back without a bar. **Rule for generated arenas:**
  - spawn the boss by script when the fight starts (`AreaTrigger` on entering the arena → `SpawnUnit`);
  - enter the arena through an exit with `ResetLevel = true`;
  - set `AllowSave f` like the official boss levels;
  - keep no respawn point inside the arena, so a wipe sends players to town and the next attempt is a fresh fight.
- **Shock Widow in a bare arena** [IN-GAME 2026-11-26, E1, E3, E6]: it fights normally with no official arena scripts. `UnitDestroyedTrigger` on `[spawn, LastSpawned]` fires on death, and `DamageUnits` on `[spawn, AllSpawned]` makes a handy debug kill. Other bosses may still rely on arena scripting (phases, pillars, adds): survey each before use.
  - Before using a boss in the generator, survey its official arena for the world scripts it needs.
  - The AE generator's HW2 notes (`HammerwatchAERogueLikeDungeonGenerator/docs/plans/hammerwatch-2-bosses.md`) are a starting point.
- **"Mini-boss" alternative** (the TS approach):
  - strong regular units with large `experience-reward` (e.g. `wolf_worg_elder` 3000);
  - wave scripting with `UnitDestroyedTrigger`, `SpawnUnit`, `ProjectileShooter`;
  - then `GiveExperience` on completion.

### Teams, and who fights whom

- Every unit has a `team` (`A/tweak/actor_teams.sval`); an actor targets every other team unless a relationship there sets `target-scale` 0 (`CompositeActorBehavior.SearchForTarget`, `ActorTeam.as`) [VERIFIED]. `rotten` leaves the `horde` alone, but not the other way round.
- Bosses: Sinkage `pirates`, Barrington `thieves`, Shock Widow `spiders`, Dace and Malgar `horde`, Judge `archons`, Blight `rotten`, Doombringer `dragon`, Archibald `empire` [VERIFIED, and tested against the install]. So two bosses in one arena are enemies by default. In play: ASSUMED → **F21**.
- `SpawnUnit{UnitProperties "TeamOverride=<team>"}` puts a unit on another team. The property is the base class's (`CompositeActorBehavior.TeamOverride`), which bosses share; stock levels use it on trolls and horde troops only. On a boss: ASSUMED → **F16**.
- The `kingdom` race is on the `player` team [VERIFIED]. Its units are of master tier (a footman has 1400 HP, a pirate raider 60). Fighting beside the party: ASSUMED → **F20**.
- Boss bars stack: the HUD sorts them by `sort-order` (`HUD.as`) [VERIFIED].

## Ending a campaign

- **`EndOfCampaign` is unusable:** its `[WorldScript]` attribute is commented out [VERIFIED].
- **The official ending:**
  - the final dialog runs `AddRewardGlobalEvent("endwindow")`;
  - in the throne room, `GlobalEventTrigger "endwindow"` → `OpenSlideShow{Filename gui/slideshow/slideshows.sval:outro}`;
  - the `outro` slideshow ends with `end-popup gui/slideshow/popup_end.gui` (class `EndPopupWindow`), which offers **Continue** and **Exit game**.
  - The outro text is the official story, so it's wrong for us.
- **What we can use:**
  - `OpenPopupWindow{Filename gui/slideshow/popup_end.gui, Class EndPopupWindow}` straight after the final boss dies. Stock usage: `_boss_barrington.lvl`. **IN-GAME 2026-11-26 (E4):** it shows Continue / Exit game, and Continue closes it. **But its buttons throw `Null pointer access`** (game log, hw2cg_70): `EndPopupWindow.OnFunc` calls its parent window, and a script-opened popup has none. Only a slideshow gives it one.
  - **Ours:** `OpenPopupWindow{Filename gui/<id>_victory.gui}` with no `Class`. The plain `PopupWindow` handles the func `close` without a parent [VERIFIED by code]. That a scenario can ship its own `.gui` is ASSUMED (Z15).
  - `OpenSlideShow` unlocks the player's Steam victory achievements (`ach_victory_<class>`) [VERIFIED by code], so a generated campaign must not use it.
  - **Our slideshow** (`victorySlides`): popups of the same kind, opened last slide first. By code each new one is added on top (`AddWidgetRoot`), only the top one takes input (`BlocksLower`), and closing it shows the one below. No stock level opens two at once: ASSUMED → **F24**.
  - **Our opening screen** is one such popup in the start level. It opens on every machine, over whatever is there, so it must not come with `LevelEntered` or the first `PlayerCreatedCharacter`: others are still making their characters then. It waits for `AllPlayersAreaTrigger` (no entry for a player without a body) and a flag makes it once per campaign: ASSUMED → **F35**.
  - **Don't use the stock outro:** it is about 4 minutes of HW2's own story credits, and the playtester got stuck in it (E5).
  - Plus `AnnounceText` "Victory!", a reward chest, and a portal home.
