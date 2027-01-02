# World-script catalogue

There are about 217 node classes under `A/scripts/WorldScript/`, and class names sometimes differ from file names. This page lists the ones the campaign generator expects to use, grouped by purpose. Params are each class's `[Editable]` fields; **re-read the `.as` before using a node you haven't used yet**. The node layout and UnitFeed shapes are in [levels-and-linking.md](levels-and-linking.md#script-nodes-verified).

## Enums [VERIFIED]

| Enum | Values |
|---|---|
| `GameEventTrigger.Event` | PlayerKilledActor 0, PlayerCollectedItem 1, PlayerLostItem 2, QuestStarted 3, QuestFinished 4, FlagSet 5, FlagDeleted 6, QuestMissionsCompleted 7, WeatherChanged 8, **LevelEntered 9**, **PlayerCreatedCharacter 10**, ActorDestroyed 11. Optional `ID` filter: a flag, a quest id, or for 0 and 11 a unit path (stock: Archibald's arena counts his soldiers with 11). |
| `SetFlag.State` (`FlagBank.as`) | Off 0 (clears), Level 1, **Run 2** (persists in the save), Town 3, TownAll 4, HostTown 5. Level flags are dropped on Continue (`BaseGameMode.as:1434`). |
| `UseTrigger.Icon` | None 0, Generic 1, Cross 2, Key 3, Shop 4, Speech 5, Exit 6, Question, Revive, Light, Lockpick, Button |
| `AreaTrigger.Event` / `.Filter` | OnEnter 1, OnExit. Filter is a bitmask, PlayerActor = 2 (the default). |
| `SetRespawnPoint.SpawnpointType` | Town 1, Safe 2, Unsafe 3 |
| `PotionRefill.State` | All 1, Inventory 2, Equipped 3 |
| `SetQuest.State` (`Quests::QuestState`) | Inactive 0, Active 1, Solved 2, Finished 3 |

## Level flow

| Node | Params | Notes |
|---|---|---|
| `LevelStart` | `StartID` | Empty = default start |
| `TeamLevelStart` | `StartID` | Multi-spawn variant (TS uses 13) |
| `AllPlayersLevelExit` | `Areas`, `Level`, `StartID`, `TimeTravelHours`, `TooFewPlayersMsg=".exit.notall"`, `ResetLevel` | IUsable; every living player must be inside |
| `LevelExit` | `Level`, `StartID`, `TimeTravelHours`, `ResetLevel` | Single player |
| `SetRespawnPoint` | `SpawnId`, `LevelOverride`, `SpawnpointType=2`, `Name` | Also autosaves |
| `AllPlayersTravel` / `PlayerTravel` | `TravelAgencyID`, `Areas`, `TooFewPlayersMsg` | Opens the travel window |
| `Teleport`, `UseTeleport`, `TeleportUnit` | — | In-level moves |
| `AllPlayersSleep` / `PlayerSleep` | `SpawnPointID`, `GoldCostBase`, `GoldCostPerHour` | Advances the clock |

## Triggers

| Node | Params |
|---|---|
| `GameEventTrigger` | `Event`, `ID` |
| `AreaTrigger` | `Event=1`, `Areas`, `Filter=2`; sources `AllInside`, `LastEntered`, `LastExited` |
| `AllPlayersAreaTrigger` | `OnAllEntered`, `OnCanceled` |
| `UseTrigger` | `Areas`, `Icon=1`, `IconDisabled`, `OnlyHost`, `Priority`; source `User` |
| `UseIfHasItemTrigger` | — (also TS's custom `UseIfHasEquippedItemTrigger`) |
| `GlobalEventTrigger` | `EventName` (`GlobalEventTriggerRanged` adds `Size`) |
| `UnitDestroyedTrigger` | `Units` (feed); source `Instigator`. Registers a callback on the units in the feed. Neither it nor `SpawnUnit` has a `Save`, so whether a link to a spawned unit survives Continue is unknown (→ Z24). `Variable` does save its value [VERIFIED by code]. |
| `UnitDamagedTrigger`, `UnitPickedUpTrigger`, `UnitEventTrigger`, `ActorHealthTrigger` | — |
| `TimerTrigger` | `Frequency=1000` ms |
| `GameTimeTrigger`, `GameTimerTrigger`, `GameTimedScriptLink`, `WorldTimeDelayedEvent` | Clock-based. **Not used by the generator.** |

## Logic, flags, variables

- **Flags:** `SetFlag{Flag, State}`, `CheckFlag{Flag, OnTrue, OnFalse}`, `SetCharacterFlag`, `CheckCharacterFlag`.
- **Checks:** `CheckConditional` (any conditional string), `CheckQuest`, `SetQuest{QuestID, State, ForceSet=true}`, `CheckPlayerItem`, `CheckPlayerCount`, `CheckDifficulty`, `CheckSwitch`, `CheckPersistentCharacters`, `CheckLevel`, `CheckDLC`.
  - `CheckTimeOfDay` exists too; **the generator does not use it.**
- **Counters and variables:** `Counter`, `ModifyCounter`, `Variable`, `GlobalVariable`, `ScalarVariable`, `ChangeVariables*`, `CheckVariables*`, `CompareMultiVariables`.
- **Randomness:** `RandomChance`, `RandomCount`, `MinMaxRandomCount`, `RandomPicker` / `PickedRandom`.
- **Wiring:** `ScriptLink`, `TimedScriptLink`, `ToggleScripts{State}`, `DestroyScripts`, `SetTriggerTimes`, `ClearDelayedTriggers`, `ExecuteScriptsGlobal{ScriptComment, Type}`, `ExecuteScriptsRanged`, `ExecuteScriptsRect`, `GlobalEvent{EventName, Chance=1, MaxAmountToTrigger}`, `GlobalEventRanged`.
- **Script queries:** `QueryWorldScriptsRange{Type, ScriptComment, RequireComment, IncludeDisabled}`, plus `SetScriptParamString` / `Int` / `Float` / `Bool{Param, Value, #Scripts}`.

## Units and spawning

| Node | Params |
|---|---|
| `SpawnUnit` (base `SpawnUnitBase`) | `UnitType`, `UnitProperties`, `SceneName`, `Layer`, `JitterX/Y`, `Delay`, `AggroEnemy`, `NoLootEnemy`, `NoExperienceEnemy`; sources `LastSpawned`, `AllSpawned` |
| `SpawnUnitFadein`, `SpawnUnitWithEffect`, `SpawnUnitAsLoot`, `SpawnDropUnit` | — |
| `SpawnPrefab{Prefab, Jitter, Delay}`, `PrefabPicker` / `PickedPrefab`, `SpawnPrefabAsLoot` | — |
| `PlaceEnemies{Race, Radius}`, `PlaceEnemiesByType`, `EnemyPlacement{Type}` | The random-cave enemy system. Not every race is hostile: `kingdom` units are on the `player` team (allies). IN-GAME 2026-12-19, hw2cg_70. It skips a spot that can't execute (disabled, or out of trigger times), and doesn't mark the ones it filled: a second one in reach fills them again [VERIFIED, `PlaceEnemies.as`]. `hideout.lvl` mixes races with one per area, `beetle` and `pirate` [VERIFIED] |
| `DamageUnits` | `Units`, `Damage=1000`, `FireDamage`, `IceDamage`, `LightningDamage`, `PoisonDamage`, `PureDamage`, `Buff`, `CanKill=true`, `TrueStrike` |
| `DestroyUnits`, `DestroyUnitsRange`, `HideUnit*`, `MoveUnitTo`, `SetUnitScene{State}`, `ToggleCollision`, `ToggleImmortality`, `HealUnits`, `FreezeActors` | `ToggleImmortality` does nothing on players: `Actor.SetImmortal` is empty, only `CompositeActorBehavior` (enemies) implements it [VERIFIED; IN-GAME B5]. For a player, `DamageUnits{Damage 0, Buff path:name}` applies a buff with no damage (`DamageUnits.as`). |

## Rewards and loot

| Node | Params |
|---|---|
| `GiveExperience` | `Amount=10`, `Scalar=0` (fraction of the current level span). Gives to every player record. |
| `GivePlayerItem` | `Item`, `Count=1`, `UserOnly=true`, `ForPlayer` |
| `GivePlayerLoot` | `Loot` |
| `RemovePlayerItem` | — |
| `SpawnItem`, `SpawnGold{Count, Shared}`, `SpawnEquipment`, `SpawnLoot`, `SpawnLootTableAsLoot` | — |
| `PotionRefill` | `State`, `#PlayerTarget`, `OnRefilled` |
| `SecretFound`, `SetStat`, `PlatformStat` | — |

## GUI and dialogue

| Node | Params |
|---|---|
| `AnnounceText` | `Title`, `Text`, `Style="hint_announce"`, `FinishTrigger`, `PlayerTarget`, `TimeOverride` |
| `ShowDialog` | `Text`, `AsQuestion`, `ShouldPauseGame`, `ForPlayer`, `OnYes`, `OnNo`, `OnOK` |
| `StartDialog` | `Dialog`, `Player`, `DisplayOnPlayer`, `DisplayTimer=-1`, `BreakDistance=32`, `DisplayOffsetX/Y`, `SkipVoice=true` |
| `ShowFloatingText`, `AddNotification`, `CountdownText`, `ShowTutorial` | — |
| `OpenPopupWindow` | `ForPlayer`, `Filename`, `Class` |
| `OpenSlideShow` | `Filename` (`<file>:<id>`) |
| `CreateBossBar` | `Actors` (feed), `StartHidden`, `Style`, `SortOrder`, `Portrait`, `Id` |
| `RemoveBossBar`, `SetBossBarVisibility`, `SetBossBarPortrait{Portrait, Id}` | — |
| `WaypointAdd` | `Sprite`, `AttachTo`, `FadeStart=500`, `FadeEnd=550`, `FadeNearStart=250`, `FadeNearEnd=200`, `ShowDistance`, `ShowDistanceFont` |
| `WaypointRemove` | `AddScripts` |
| `ExploreMinimap` | `Radius=100`, `Explore=true` |
| `ShopArea` | `Shop`, `Title`, `Description`, `#Player` |
| `CraftingArea` | `Crafter` |

## Scene

`RegionArea{Region}`, `SetEnvironment{Environment, FadeTime}`, `SetWeather`, `SetLight`, `PaintTileset*`, `FadeTilesetTo`, `PlayMusic`, `MusicArea`, `PlaySound*`, `SpawnEffect*`, `AddScreenShake`.
