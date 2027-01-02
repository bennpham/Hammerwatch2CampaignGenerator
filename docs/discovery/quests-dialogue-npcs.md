# Quests, dialogue and NPCs

## The pipeline [VERIFIED]

Quests and dialogs are **generated at load time** from AngelScript-like `.mas` files. They are not hand-written data.

1. A `.mas` file `%include`s `scripts/Quests/GenerationHelper.inc`, defines `void Execute()`, `%include`s `.inc` files full of API calls, and ends with `GenerateFiles(questPath, dialogPath)`.
2. The generator (`A/scripts/Quests/QuestDialogGeneration.inc`, via `Resources::AddGeneratedFile`) writes the two `.sval` files. Their loaders are `Quests::Quest::LoadMultiple` and `Dialog::DialogDef::LoadMultiple`.
3. NPC units and `StartDialog` nodes reference a dialog as `<dialogPath>:<dialogId>`.

There are two ways for a scenario to hook in:

| Way | Example | Notes |
|---|---|---|
| **Additive** (preferred) | EX `tweak/quests/k_world.mas`: `GenerateFiles("temp/k_quests.sval", "temp/k_dialog.sval")`; NPC `Dialog` → `temp/k_dialog.sval:npc_kelly` | Leaves the base `world.mas` alone, so it can't clash with the official content. **IN-GAME 2026-11-26** (G1, P3, P6, P7): the game discovers and runs a scenario's own `.mas`. |
| **Override** | TS ships `tweak/quests/world.mas` (a copy of the base one, plus `%include "tweak/quests/quests_custom.inc"`) | Pulls in all official quests too. We avoid it; it would also mean shipping a modified base file. |

Our `.mas`/`.inc` files live at `tweak/quests/<id>.mas` and `<id>.inc`, generating `temp/<id>_quests.sval` and `temp/<id>_dialog.sval`.

## API (from the header of `A/tweak/quests/world.mas`, and `QuestDialogGeneration.inc`)

**Dialogs and prompts.** A dialog is a list of prompts, but **only the first one whose conditionals pass is shown** [VERIFIED `A/scripts/Dialog/Dialog.as` ShowPrompt loop; IN-GAME 2026-11-26, G1]. A `QuestPrompt` has no state check of its own and stays "showable" in every quest state (offer, active, finished, after). So an NPC with two quest prompts only ever offers the first. To give one NPC several quests:
- chain them with conditionals, e.g. prompt 1 `AddConditional("<s>quest</s><s>not finished</s><s>q1</s>")`, then prompt 2;
- or use one NPC per quest;
- or use an `AddOptionsPrompt` menu.

`active` means "not Inactive", so it holds for a finished quest too; `not active` means never taken [VERIFIED: `Conditional.as`, and `quests.inc` uses both].

Quest conditional operators: `has`, `hasnt`, `solved`, `not solved`, `finished`, `not finished`, `active`, `not active` (`Conditional.as:1074`).

```
Dialog@ CreateDialog(dialogId, nameKey)
QuestPrompt@ AddQuestPrompt(questId, dialogId = "", btnAccept = "", btnDetails = "")
QueryPrompt@ AddQueryPrompt(dialogId = "")   // yes/no
TimedPrompt@ AddTimedPrompt(dialogId = "")   // a line of text
AddShopPrompt(shopRef)   AddCraftPrompt(...)   AddTailorPrompt(...)   AddPuzzlePrompt(...)
AddOptionsPrompt() + AddShopAsOption / AddCraftAsOption / AddTailorAsOption
```

- **Text:** `SetText`, `SetActiveText`, `SetFinishedText`, `SetAfterText`; `SetAcceptText(text, button?, sprite?)`, `SetDecline()`, `SetDeclineText`.
  - Rewards placed after `SetDecline()` apply to the decline branch, as in EX `npc_matt`.
- **Random lines:** `AddText(chance, textKey)`, several per prompt. The dialog rolls `randi(1000)` at every talk, subtracts each chance in turn and shows the first text that goes below 0. **The chances must add up to 1000,** or some talks show an empty text (stock's 3×333 can). [VERIFIED by code; → Z19]
- **Presentation:** `SetIcon("quest-get|quest-wait|quest-return|talk|shop|craft|important|tier")`, `SetIconDistLimit`, `SetStyle`, `SetSound`.
- **Conditions** (several on one prompt combine with AND): `AddConditional("<s>flag</s><s>is</s><s>x</s>")`. Keywords (`A/scripts/Utils/Conditional.as`):
  - `hp mana stamina players flag scalar state tag level buff affliction charging quest time item item-count summons-count dlc poi gold lvl tier true false`.
  - Examples: `<s>quest</s><s>finished</s><s>id</s>`, `<s>lvl</s><s>ge</s><i>5</i>`, `<s>tier</s><s>eq</s><s>apprentice</s>`, `<s>time</s><f>20</f><f>03</f>`. **The generator never emits `time`.**

**Quests:**

```
Quest@ CreateQuest(questId, nameKey, descKey)
SetObjectiveDescription(key)
```

| Group | Calls |
|---|---|
| Missions | `AddMissionCollectItem(item, count, remove, hidden?)`, `AddMissionCollectGold`, `AddMissionFlag(flag, desc?)`, `AddMissionKillEnemyUnit(unitPath, count)` (also `…Units`, `…Tag`, `…Tags`), `AddMissionCheckQuestState(quest, state)` |
| Kill missions | For several kinds of unit: `gen.m_activeQuest.AddMissionKillEnemy(array<string> units, count, array<string> tags, description, descriptionQuestLog)`. **Never `AddMissionKillEnemyUnits` or `…Tags`:** `GenerationHelper.inc` swaps its names as plain text, so the rule for `…Unit` hits `…Units` too, and the script no longer compiles (`'gen' is not a member of 'Quest'`). **One bad line loses every quest and dialog of the scenario** [IN-GAME, hw2cg_95's log]. No stock quest uses them. A test runs the helper's swaps over our whole script. The tracker shows the quest's objective description if it has one, else the mission's. The quest log shows its own "<names> n / N" only when `descriptionQuestLog` is empty. [VERIFIED by code; → Z20] |
| Flag missions | Solved whenever the flag is set, also when it was set before the quest started. [VERIFIED by code] |
| Rewards | `AddRewardItem`, `AddRewardGold` (negative = cost), `AddRewardExperience`, `AddRewardEquipment(slot, quality, tier)`, `AddRewardLoot`, `AddRewardFlag(flag, value, persistent=true)`, `AddRewardGlobalEvent(name)`, `AddRewardDelayedEvent`, `AddRewardQuest`, `AddRewardChangeQuestState`, `AddRewardTierUpgrade(tier)`, `AddRewardRefundPickedSkills/Stats` |
| Start effects (run when the quest is accepted) | `AddStartItem`, `AddStartEquipment`, `AddStartGold`, `AddStartExperience`, `AddStartFlag`, `AddStartGlobalEvent`, `AddStartDelayedEvent`, `AddStartChangeQuestState`, `AddStartRemoveItem` |
| Other | `SetSuppressNotification("Updated")`, hidden quests, turn-in |
| Once per character | `SetRepeatRewardFlag(flag)`: the rewards before it are given once per **character** (a character flag, checked and set on each machine's own character when the quest finishes); the rewards after it are the repeat rewards. Stock: Isra's potion quest. The generator's start kit relies on it ([progression.md](progression.md), The start kit). [VERIFIED by code, `Quest.as:243`] |

**Runtime** (`A/scripts/Quests/Quest.as`):
- States are `Inactive, Active, Solved, Finished`.
- Mission classes (`Quests/Missions/`): `CheckFlag`, `CheckQuestState`, `CollectGold`, `CollectItem`, `KillEnemy`.
- Level nodes `SetQuest{QuestID, State, ForceSet}` and `CheckQuest`.
- Quest state is shared by the whole session, and effects apply on each machine to its own character: `SetQuest` syncs the state to every machine, and each applies start effects and rewards to its local player records (`IEffect.as:372`). So a quest's start effects reach whoever is present when it starts, once per save, not once per character [VERIFIED by code].
- `SetQuest{State Finished, ForceSet true}` gives the rewards even to a quest that never started (`if (forceSwitch || m_started)`) [VERIFIED by code; in play: S2].
- `GameEventTrigger` events 3 (QuestStarted), 7 (QuestMissionsCompleted) and 4 (QuestFinished) let levels react to quests.
- `GlobalEventTrigger{EventName}` reacts to `AddRewardGlobalEvent` (TS: `open_portal`).

## NPC units [VERIFIED]

An NPC is a thin wrapper over `A/actors/npcs/_npc_base2.inc` (EX `npc_kelly.unit`, TS `actors/npcs/quest/*.unit`):

```
%include "actors/npcs/_npc_sounds.inc"
<unit slot="actor" netsync="position">
%replace NPCNAME "Kelly"
%defblock Dialog
	<f>0</f><s>temp/k_dialog.sval:npc_kelly</s>
%endblock
%defblock Schedule
	<f>0</f><s>none</s>
%endblock
%replace TEXTUREIDLE _cult_woman_idle.png
%replace TEXTUREMOVE _cult_woman_move.png
%include "actors/npcs/_npc_base2.inc"
</unit>
```

- **Textures** resolve under `actors/npcs/`. Body sheets: `_cult_*`, `_farmer_*`, `_coach_*`, `_hunter_*`, `_kid_*`, …
- **`Dialog`** maps hour → dialog. **`Schedule`** maps hour → a place name (`none` = stay put).
  - Stock NPCs use several hours. **We use a single `<f>0</f>` entry**: always talkable, never moves.
  - VERIFIED by code: `NPCBehavior.GetDialog` picks the last entry whose hour ≤ the time of day, so a lone hour-0 entry applies around the clock (G9).
- **Overhead icon** (`NPCBehavior.as` ~100, `DialogDef.GetPromptIcon`): taken from the first showable prompt. For a quest prompt it follows the quest state:

| Quest state | Icon scene |
|---|---|
| Not taken | `q` (quest available): a green "?", only 13×19 px (`special/questicon.inc`) |
| Active | `qo` (in progress) |
| Solved | `e` (ready to hand in): the "!" |
| Finished | `s` (speech "…") |

  The icon shows within 400 px (`NPCUpdate`) unless the player turned `ui_show_npc_dialog_icons` off. It was too easy to miss (hw2cg_96), so townsfolk with a job on offer get a marker as well (`addJobMarker` in `levels/town.ts`), which runs the same checks as the dialog and comes down on `GameEventTrigger{QuestStarted, ID}` (149 stock uses of events 3–5 with an ID).

  Other prompts use `SetIcon` (`talk` = "…", `shop`, `craft`, `tier`, `important`…). A chained next quest after a finished one therefore shows `q` again. The user wants a clear "come back" marker (G8): the `e` icon on Solved is that marker. Make sure missions actually reach Solved.
- **Placing an NPC:** put the unit in the level's `units` dict like any doodad.
- **Stock NPCs** (`A/actors/npcs/stores|trainers|pilots|quest/`) carry schedules and dialogs tied to the official quests. Use our own wrappers instead, with stock textures.

## Patterns worth copying

| Pattern | Source |
|---|---|
| Quest gates a shop | EX Kelly: `AddShopPrompt` behind `quest finished`, else `AddQuestPrompt` |
| Yes/no drives a level object | EX Khosa: `AddQueryPrompt` → `AddRewardGlobalEvent("khosa_drawbridge_open")` → level `GlobalEventTrigger` → `SetUnitScene` |
| Collect quest opens a portal | TS Mira: `AddMissionCollectItem("controlcube", 3)` → `AddRewardGlobalEvent("open_portal")` |
| Flag chain set by level scripts | TS heists: `quest-heist_1/2/3` gated by flags set in levels |
| Tier trainer | `quests_tiers.inc`, see [progression.md](progression.md) |
| Start a quest when a new character is created | TS `GameEventTrigger{Event 10}` → `SetQuest{quest-talktomira, State 1}`. Good for "the main quest starts on its own". |

## Quest-state tools the generator uses [VERIFIED by code]

- **`SetTurnIn(false)`** on a quest: once its missions are solved it goes straight to Finished and pays out, with no hand-in (`Quest.as` SwitchState: Solved → Finished when `!m_turnIn`). The default is `true`: hand in at an NPC.
- **`AddRewardQuest(id)`** starts another quest when this one finishes (the `GiveQuest` effect calls `Quest.Start()`, which also checks its missions at once).
- **The rewarded quest must be created first** (higher up in the file). `GiveQuest` looks it up while the quest file loads; `world.mas` says "Must be ABOVE the quest that gives it", and the same goes for `Add…ChangeQuestState`. [IN-GAME, game logs 2026-12-15]
  - Out of order, the log warns `(GiveQuest -> GiveQuest) Couldn't find quest with ID "…"` at every level load, and finishing the giving quest throws `Null pointer access` in `GiveQuest.as`.
  - The exception cuts `Quest.SwitchState` short after the rewards before it are paid. The next quest never starts, the giving quest keeps `m_started`, and a dialog that was accepting it never closes, so every further Accept pays again.
  - So we emit quests last to first, and `questOrderProblems` (`check.ts`) refuses a file that breaks the rule.
- **Game logs:** `<game>/logs/HW2.exe_<date>.log` records every quest start, solve and finish, and every script exception. Read them first when a quest misbehaves.
- **`CheckQuest{QuestID, State, OnTrue, OnFalse}`** branches on one quest's state. `State 0` (Inactive) means "not started yet".
- **`SetQuest{State}`** does nothing when the quest is already in that state, so firing it twice is harmless.
- **Event 10 and persistent characters** [ASSUMED → M2]: `PlayerCreatedCharacter` fires only when a character is created, so an existing persistent character never fires it. The generator also starts the first quest on entering the start level.

## What the generator does (M1)

- **One additive `<id>.mas` + `.inc`** per campaign (`hw2/textFiles.ts`, `index.ts`).
- **The main quest chain** sits at one quest giver in town, chained with `quest not finished`, one prompt at a time:
  1. "Find <town>". `CheckQuest{Inactive}` → `SetQuest{Active}` starts it, on event 10 and on entering the start level. Its flag mission is set on entering town. It is handed in at the giver, so the giver's icon switches to "hand in" (→ M3).
  2. "Act 1: <name>". Started by quest 1's reward (taken from the giver until 2026-12-19). Act 1's way in finishes quest 1 for a party that walked past the giver. Its flag mission is set on entering the act. `SetTurnIn(false)`, so there is no walk back; its reward starts quest 3.
  3. "Slay the <boss>". A kill mission with `SetTurnIn(false)`. The arena also sets it Finished on the kill.
  4. Then a plain talk line.
- **A waypoint marker on the quest giver** (`WaypointAdd{AttachTo}`) while quest 2 is still Inactive, on top of the overhead icon (G8).
- **NPCs** are our own wrappers with a single `<f>0</f>` dialog and schedule.
- **Strings** go in one `<id>.lang` at the scenario root. Every `.<id>.…` key a generated file uses is checked against it.
