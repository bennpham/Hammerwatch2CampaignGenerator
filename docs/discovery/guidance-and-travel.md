# Guidance and travel: showing the player where to go

The user's top complaint about HW2 is that it doesn't explain itself, and the player backtracks endlessly. This page lists every tool the game has for telling the player where to go and for getting them there.

## Quest tracker [VERIFIED by code]

- **The tracked quest's objective text** is drawn on the Tab overlay map (`A/scripts/QuestTracker.as`; `HUDOverlay.as:250 m_tracker.Draw`).
- **The player picks it** in the quest log (`A/scripts/GUI/PlayerMenu/QuestLog.as:486`; GUI `A/gui/playermenu/questlog.gui`).
- **What it shows** is the quest's `SetObjectiveDescription`, plus the mission descriptions.
- **NPC overhead icons** come from `SetIcon(...)` on the prompt (`quest-get`, `quest-return`, `talk`, `shop`, `tier`…).

Whether an auto-started quest becomes the tracked one is ASSUMED → **G2**.

## Waypoint arrows: `WaypointAdd` [VERIFIED by code; never used by the official campaign or TS]

Source: `A/scripts/WorldScript/Waypoints/WaypointAdd.as`.

| Param | Default | Meaning |
|---|---|---|
| `Sprite` | `"waypoint"` | **Pitfall:** no sprite named `waypoint` exists in `A/gui/hud.gui`. The only ones are `waypoint-player-icon`, `waypoint-player-dead`, `waypoint-player-circle`, `waypoint-player-ping`. Always pass one of those. The lookup is `hud.m_guiDef.GetSprite(sprite)`, and a null sprite may crash. |
| `AttachTo` | — | A UnitFeed. When empty, the waypoint sits at the **node's own position**, so place the node on the target. When given, one waypoint per unit follows the unit. |
| `FadeStart`, `FadeEnd` | 500, 550 | Fade distances. |
| `FadeNearStart`, `FadeNearEnd` | 250, 200 | Near fade distances. **With the defaults a waypoint is hidden within 200 px of the player and beyond 550 px** (`ScriptWaypoint.ShouldShow`). `FadeNearStart -1` turns the near fade off; a huge `FadeEnd` shows it from anywhere [VERIFIED by code; → Z25]. `alwaysShown()` in `levels/common.ts` sets both. |
| `ShowDistance`, `ShowDistanceFont` | false, `gui/fonts/hw8.fnt` | Show the distance as text. |

- **Off-screen targets** draw as an arrow at the screen edge (`A/scripts/GUI/HUD/Waypoints/Waypoint.as:60`, 40% of the screen from centre).
- **`WaypointRemove{AddScripts}`** removes the waypoints a given `WaypointAdd` created.
- **Waypoints are not saved,** so re-add them on `LevelEntered`. They are hidden with the `NO_HUD` modifier.
- **IN-GAME 2026-11-26:**
  - G3: `waypoint-player-ping` with `ShowDistance` shows as a **floating marker with "N m" distance** that slides along the screen edge toward the target. It is not a classic arrow, but it does the job.
  - G4: `AttachTo` follows the unit.
  - A dedicated arrow sprite would need our own HUD GUI. Not needed for now.

**Generator use:** on every level's `LevelEntered`, add one arrow to "the way forward" (next exit or boss arena), and optionally one to "the way back to town". Remove it when the objective changes.

## Minimap and map

- **`ExploreMinimap{Radius, Explore}`** reveals the minimap around the node; the prefab `A/prefabs/misc/minimap_activator.pfb` does the same. Revealing the whole of a compact level on entry is cheap. → **G5**
- **The world map tab** (`A/scripts/GUI/PlayerMenu/Map.as`) shows the game mode's `WorldMap`, plus any map with a `map_<id>` flag.
  - Only fixed images exist (`A/gui/playermenu/worldmap.gui`: `hammer_island, fallowfields, blackbarrow, lockdey, islands, …`).
  - **A generated campaign has no world map image.** We rely on the minimap, the Tab overlay and the arrows. A generated map image would mean shipping our own GUI and texture; maybe later.

## Announcements and in-world text

| Node | Use |
|---|---|
| `AnnounceText{Title, Text, Style="hint_announce", TimeOverride, PlayerTarget, FinishTrigger}` | Big centred text. Good for "Act 2: The Sunken Halls" and "Defeat the Warden". IN-GAME: long text (100+ characters) runs off the screen, so **keep Title ≤ 30 and Text ≤ ~50 characters on one line** (G10). Put longer explanations in quest or NPC dialog text. |
| `ShowFloatingText` | Floating text over a spot. Stock cave entrances use FloatingType 10. |
| `ShowDialog{Text, AsQuestion, OnYes/OnNo/OnOK}` | A modal box. |
| `StartDialog{Dialog, Player, DisplayOnPlayer}` | Shows a dialog from the quest pipeline. Used for signs: `CreateDialog("crystal","") + AddTimedPrompt` (TS `dialogue_signs.inc`). |
| `ShowTutorial` | Tutorial popups. |

## Travel

**Travel agencies** [VERIFIED]:
- `A/tweak/travel.sval` has `<loader>TravelAgency::LoadMultiple</loader>` and an array of `{id, title, destinations[{name, level, spawn_id, price, time, conditional?}]}`.
- `conditional` uses the same syntax as dialogs: `<s>flag</s><s>is</s><s>fast_travel_mistdeep</s>`.
- The window (`A/scripts/GUI/TravelWindow.as`) checks it per destination (`CheckConditionals`).
- It is opened by `AllPlayersTravel{TravelAgencyID, Areas, TooFewPlayersMsg}` (an IUsable; everyone must be inside) or `PlayerTravel`.
- Travel restores players and advances the clock by `time`.

**Generator use, hub model A (one hub + shortcuts):**
- One waystone in town = one `AllPlayersTravel` whose agency lists every open act's entrance and every checkpoint floor reached.
- Act 1's entrance is gated by `<id>_act1_reached`, a later act's by `<id>_act<N-1>_cleared`, set when the boss before it dies.
- **An empty agency shows the same notice as a locked one** (`.announce.travel.empty`), so a destination list must never be empty.
- The town's hole holds one `AllPlayersLevelExit` per act on a shared sensor, and only one is enabled: `Player.GetTopUsable` skips a usable whose `CanUse` is false [VERIFIED by code].
- **The town never grows:** one object, N destinations.

**IN-GAME 2026-11-26** (G6, G7):
- An additive `tweak/<id>_travel.sval` with its own `<loader>` line **loads**.
- Flag-gated destinations appear once their flag is set.
- With none unlocked, using the waystone shows a "nowhere to travel" notice.

The waystone design for hub model A is confirmed.

**Names are looked up as `.lang` keys** [VERIFIED by code]: `TravelWindow.as` shows `Resources::GetString(title)` for the agency and `GetString(name)` per destination. The generator writes both as keys from its `<id>.lang`.

**Also available:**
- `Teleport` (169 uses in the official campaign);
- `UseTeleport` (TS, inside dungeons);
- `TeleportUnit`;
- pilot NPCs (`A/actors/npcs/pilots/*.unit`, `quests_pilots.inc`). Their dialogs are time-gated, so we avoid them.

## Guidance rules for the generator

1. **Every level announces itself** on entry: AnnounceText with the area name and its single goal.
2. **Every level reveals its minimap** on entry, because our levels are small.
3. **Every level adds an arrow** to the way forward.
4. **The main quest is always active and tracked.** The objective text names the next place, e.g. "Descend to the Ember Caverns (Act 2)".
5. **Checkpoints are spaced out:** a waystone destination per open act and every N floors (default 3) in model A, or the act town plus its checkpoints in model B. See DESIGN.md, Checkpoint spacing.
6. **There is one way forward per level.** Optional side areas are clearly marked as optional (floating text "Side cave (optional)").
