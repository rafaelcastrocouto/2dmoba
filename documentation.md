# 2DMOBA Documentation

Complete technical reference covering **Game Content & Data Schemas** (JSON games, ASCII grids, Action rules, Custom Game Scripts, and UI flow definitions) separately from the **Game Engine & Editor Codebase**.

For a high-level architectural overview and the multi-genre **Games to Build** roadmap, see [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md). For mandatory build and workflow rules, see [`AGENTS.md`](AGENTS.md).

---

# Part I — Game Content & Data Architecture

Game content lives declaratively inside per-game folders (`games/empty/empty.json`, `games/moba/moba.json`, `games/rts/rts.json`, `games/td/td.json`, `games/chess/chess.json`, `games/tetro/tetro.json`, `games/life-sim/life-sim.json`, each paired with `<id>-sprite-collection.png/.json`), user-exported `*-map.json` files, and browser `localStorage` custom games. Global shell and Editor UI flow lives separately in `src/ui.json`. Editing or importing game JSON changes worlds, units, rules, UI flow, and custom game logic without modifying engine source code.

## 1. `MapData` Schema Overview (`games/<id>/<id>.json`)

| Field | Purpose | Format / Notes |
| :--- | :--- | :--- |
| `id`, `name`, `description`, `version`, `thumbSprite` | Map identity & menu card preview | `thumbSprite` references a sprite key in `atlasLayout`. |
| `world` | Grid dimensions | `{ cellSize, tilesX, tilesY }` (default `48px`, `68×50`). |
| `pathfinding` | Navigation defaults | `{ cellSize, laneBoundaryDistance, heroClearance, enforceLaneBoundary }`. |
| `settings` | Gameplay, camera, physics, fog & economy | `Partial<MapGameSettings>` (defaults merged via `getMapSettings`). |
| `terrain`, `terrainLegend` | Base tile grid + variant rules | ASCII `string[]` (`tilesY` rows × `tilesX` cols) + `random` / `chess` / `autotile`. |
| `fog` | Optional Fog of War grid | ASCII `string[]` using `F` (unexplored), `H` (explored/out of range), `N` (visible). |
| `props`, `propsLegend` | Grid-snapped props/obstacles | Compact ASCII grid + `{ character, id, radius, blocksPathfinding }`. |
| `debris`, `debrisLegend` | Decorative non-blocking floor detail | Compact ASCII grid + `{ character, id, size }`. |
| `buildings`, `camps`, `goldMine` | Structures & neutral camps | Fountains, forges, towers (`deleted?: boolean`), landmarks, `JungleCampDef[]`. |
| `lane`, `paths` | Waypoints, lanes & scatter regions | `MapPath[]` (`points`, `closed`, `visible`, `scatter`). |
| `proceduralObjects` | Placed heroes, minions & scattered objects | `{ id, itemId, x, y, blocksPathfinding? }[]`. |
| `unitOverrides`, `customUnits`, `removedPaletteUnitIds` | Per-map unit stats & custom unit types | Overrides `hp`, `ad`, `armor`, `attackRange`, `sightRange`, `moveSpeed`, `spriteKey`, etc. |
| `customSprites`, `atlasLayout`, `colorPalette` | Per-map visual assets | Base64 PNG overrides (`data:image/png;base64,...`), packed sprite rects, hex palette. |
| `actions` | Visual trigger-condition-action rules | `MapActionRule[]` evaluated during match lifecycle. |
| `scriptsZip` | **Custom Map Scripts (ZIP Base64)** | `"data:application/zip;base64,..."` bundling per-map JS scripts (e.g. `moba_rules.js`, `moba_heroes.js`, `moba_ai.js`), unpacked by `MapScriptRuntime` (legacy `scripts` map also supported). |
| `playerConfigs`, `shopItems`, `unitsTemplate` | Per-game roster, shop & unit templates | Genre/game-specific player stats (`playerConfigs`), store catalog (`shopItems`), and neutral/lane unit stats (`unitsTemplate: { creeps, minions }`) synced on load (`syncPlayerConfigsFromMapData`, `syncShopItemsFromMapData`). Legacy `heroConfigs`/`creepTemplates`/`minionTemplates` keys remain readable for import compatibility. All MOBA data lives exclusively in `games/moba/moba.json`. |
| `audioSamples` | Custom Audio Samples | `MapAudioSample[]` carrying `"data:audio/webm;base64,..."` payloads and multi-oscillator / filter / ADSR recipes edited in Sample Mode and playable via `sfx.playSample()`. |
| `soundtrack` | Custom MIDI / Sheet Soundtrack | `MapSoundtrack` storing stamp-based sheet-music songs (`MapMidiSong[]`), instrument sample links + sprite icons (`MapMidiInstrument[]`), note events, BPM, and auto-play flag edited in MIDI Mode and played by `sfx.startMusic()`. |
| `uiFlow` | Optional game-scoped UI flow override | Defines game-specific screens (`choose_hero`, `shop_drawer`, `buyback_banner`, `in_game`, `pause_modal`, `game_over_modal`, etc.) & signal links merged over `src/ui.json`. |

## 2. ASCII Tile-Grid Data Convention

Whenever storing tile-aligned grid data (`terrain`, `props`, `debris`, custom tile layers, `fog` state), encode rows in compact **ASCII string-grid arrays** (`string[]` of `tilesY` rows × `tilesX` columns paired with compact legend arrays) rather than verbose cell coordinate arrays.
- Use `encodeCustomLayerTilesToAscii` / `decodeCustomLayerTiles` (`src/game/constants/gridEncoding.ts`).
- Reserve `{ x, y }` coordinate lists strictly for off-grid entities, landmarks, placed units, and path waypoints.

## 3. `MapSettingsModal` & Map Game Settings (`MapGameSettings`)

Map-level rules configurable in JSON or via `MapSettingsModal` (`general` | `gameplay` | `economy` tabs):
- **World & Visuals:** `name`, `description`, `thumbSprite`, `cellSize`, `tilesX`/`tilesY`, `lane.halfWidth`, `enforceLaneBoundary`, `heroClearance`, `mirrorAxis` (`diagonal_point`, `diagonal_tl_br`, `diagonal_tr_bl`, `horizontal`, `vertical`), `fogOfWar`, `fogAutotileSetId`.
- **Camera & Physics:** `cameraMode` (`moba` | `follow` | `side_scroller`), `allowMouseMove`, `allowWasdMove`, `physicsEnabled`, `gravityEnabled`, `gravityStrength`, `jumpImpulse`, `gameSpeedMultiplier`, `editGame`.
- **Economy & Rules:** `initialMatchTime`, `initialWaveTimer`, `initialHeroGold`, `passiveGoldAmount`, `passiveGoldInterval`, `recallDuration`, `goldMineCaptureTime`, `goldMineCooldown`, `goldMineBonusGold`, `goldMineBonusXp`.

## 4. Action Mode System (`MapData.actions`)

Maps execute declarative event-driven logic via `MapActionRule[]`:
1. Events call `engine.dispatchActionTrigger(triggerType, ctx)` with `ActionTriggerContext` (`{ unit?, killer?, team?, dt?, pathId? }`).
2. `map_start` runs at match start; `interval` & `tick` timers advance inside `update(dt)` (`actionTimerState`); `unit_spawned`, `unit_destroyed`, and `hero_respawn_ready` fire at entity lifecycle points.
3. All `conditions[]` on a matching enabled rule must pass (`every`) before `actions[]` execute sequentially.

- **Triggers (`MapTriggerType`):** `map_start`, `hero_respawn_ready`, `interval` (`initialDelay`, `seconds`), `unit_spawned` (`unitKind`, `targetRef`), `unit_destroyed` (`unitKind`, `targetRef`), `tick` (`seconds`).
- **Conditions (`MapConditionType`):** `always`, `team_is`, `unit_matches` (`unitKind`, `targetRef`), `mine_ready`, `entity_in_region` (polygon hit-test via `isPointInClosedPolygon` against a closed `MapPath`).
- **Actions (`MapActionType`):** `spawn_hero`, `spawn_minion_wave`, `follow_path`, `update_mine_conquest`, `destroy_unit`, `end_match`, `set_region_tiles` (updates `terrain` / `action_region_*` layer + `liveTileWalkability` + `rebuildMap()`), `show_message`, `grant_gold_xp`.

## 5. Custom Map Scripts (`MapData.scriptsZip`)

Maps bundle custom, non-shared genre JavaScript modules inside `MapData.scriptsZip` as a base64-encoded ZIP data URL (`"data:application/zip;base64,..."`, decoded synchronously via `src/game/mapScriptsZip.ts` and packed with `JSZip` DEFLATE in Editor). This keeps genre-specific code (MOBA rules/heroes/AI, RTS, Tower Defense, board/puzzle games, card games, etc.) strictly inside the proper game JSON rather than mixed into `src/`.

### Module Format & Lifecycle Hooks
Scripts execute in `MapScriptRuntime` (`src/game/engine/scripts.ts`) with `export function` / `export default` syntax supported:

| Hook | Arguments | Return / Behavior |
| :--- | :--- | :--- |
| `onMapStart` | `(api)` | Runs at end of `startNewMatch()` and after `restoreMatchState()`. |
| `onRestoreMatch` | `(api)` | Runs after `restoreMatchState()` finishes restoring saved entities. |
| `onUpdate` | `(api, dt)` | Runs every simulation tick. Return `{ skipDefaultUpdate: true }` or `true` to bypass default hero/minion/creep/tower loops. |
| `onAfterUpdate` | `(api, dt)` | Runs after default simulation tick completes. |
| `onHeroUpdate` | `(api, hero, dt, stats)` | Per-hero update (e.g. MOBA fountain healing, recall channel). |
| `onCreepAttack` | `(api, creep, tgt)` | Runs when a neutral creep strikes a target (e.g. venom stacks). |
| `onTowerSelectTarget` | `(api, tower)` | Return target entity (or `null`) to override turret targeting priority. |
| `onTickAI` | `(api, dt)` | Runs every AI tick. Return `true` to handle AI decision-making via script. |
| `onPointUnsafeForAi` | `(api, hero, x, y)` | Return boolean indicating whether a coordinate is unsafe for AI pathing/leaping. |
| `onAutoAttack` | `(api, src, tgt, stats, isAttackInPlace)` | Custom auto-attack behavior. Return `true` to override default attack. |
| `onProjectileHit` | `(api, proj, tgt, srcEntity, impactPoint)` | Custom projectile impact behavior. Return `true` when handled. |
| `onCastAbility` | `(api, hero, key, wx, wy, stats)` | Custom Q/W/E/R skill implementations. Return `true` when handled. |
| `onFinishDash` | `(api, hero, dash, stats)` | Called when `hero.dash` completes. Return `true` when handled. |
| `onTryAutoCast` | `(api, hero, stats)` | Custom auto-cast logic (e.g. `E` toggle). Return `true` when handled. |
| `onGetEffectiveStats` | `(api, hero, stats)` | Mutate `stats` in place (e.g. passive stack bonuses). |
| `onModifyArmor` | `(api, tgt, baseArmor, damageType)` | Return modified armor value before mitigation (e.g. poison armor shred). |
| `onUnitDamaged` | `(api, src, tgt, amount, type, actualDmg)` | React to damage dealt on any unit. |
| `onUnitDeath` | `(api, unit, killer)` | Handle kill rewards, buffs, respawn formulas, or custom match progression (`{ handled, skipDefault }`). |
| `onGetBuybackCost` | `(api, hero)` | Return custom gold cost for buyback. |
| `onBuyback` | `(api, hero)` | Custom buyback validation/effect. Return `true` if succeeded, `false` if blocked. |
| `onGroundClick` | `(api, wx, wy, button, isAttackMove)` | Handle canvas clicks for board/puzzle/RTS commands. Return `true` to consume click. |
| `onPointerDown` / `onPointerMove` / `onPointerUp` | `(api, ev)` | Low-level world/screen pointer events (`ScriptPointerEvent`) for dragging, hover previews, or radial pickers. |
| `onMinimapClick` | `(api, wx, wy, button)` | Override minimap clicks/panning. Return `true` to consume click. |
| `onHudAction` | `(api, actionId, payload?)` | Handle actions emitted by `ScriptHudState` (`cornerBoxes`, `bottomControls`, `topActions`, `gameOverActions`, `modalPicker`, commands). Return `true` when handled. |
| `onCollectFogVision` | `(api, circles)` | Append custom `{ x, y, radius }` vision circles to the Fog of War pass. |
| `onKeyDown` | `(api, key, event)` | Handle keyboard presses in `PLAYING` phase. Return `true` to consume key. |
| `onGamepadButton` | `(api, action, buttonIndex)` | Handle raw/mapped gamepad button presses during `PLAYING`. Return `true` to consume input. |
| `onRenderWorld` | `(api, ctx, viewW, viewH)` | World-space Canvas 2D hook inside `renderGame` (after world tiles/entities, before fog/reticle). |
| `onRenderScreen` | `(api, ctx, canvasW, canvasH)` | Screen-space Canvas 2D hook above world/fog for board overlays, wells, callouts, etc. |
| `onRenderMinimap` | `(api, ctx, width, height)` | Custom Canvas 2D minimap draw hook. |

### `ScriptHudState` — Shared DOM HUD Extensions (`src/game/types.ts`)
Non-MOBA maps drive the shared React HUD (`GameHud.tsx`) declaratively via `engine.scriptHud` instead of drawing duplicate UI onto `<canvas>`:
- **`hudTheme` (`ScriptHudTheme`):** Custom panel/well/button/divider colors, border radii, shadows, and typography colors. Panels using `hudTheme` set `data-dark-surface="true"` so light mode does not override their custom surface palette.
- **`cornerBoxes` (`{ topLeft?, topRight? }`):** `ScriptHudCornerBox[]` panels supporting `stats`, `previews` (`ScriptHudMiniGrid` sprite/color cell grids), `buttons`, `emptyText`, and `headerActions`.
- **`bottomControls` (`{ left?, right? }`):** `ScriptHudControlBox` grids mounted in `.hud-corner-bottom-left` / `.hud-corner-bottom-right` so they honor the Options bottom HUD scale (`--hud-bottom-scale`, `0.2..3`, default `1`) and corner offset (`--hud-bottom-offset`, `-20..300px`, default `-2`) sliders and layout swap. Buttons marked `holdable: true` emit `control_down` / `control_up` with multi-touch pointer capture; others emit `control_tap`.
- **Additional Controls & Overlays:** `modeTitle`, `resources`, `resourceLabels`, `idleWorkers`, `selection`, `controlGroups`, `commands`, `summaryStats`, `topActions`, `gameOverActions`, `starsEarned`, `minimalHud`, `statusText`/`statusTone`, `hideMinimap`, `hideBottomHud`, and `modalPicker`.

### `api` Context & Persistence (`engine.scriptState`)
- `api.state`: Persistent JSON-serializable object (`engine.scriptState`), automatically saved/restored in `exportMatchState()` / `restoreMatchState()`.
- `api.map`: Live `MAP_DATA` reference; `api.settings`: resolved `MapGameSettings`.
- `api.engine`: Direct reference to `MobaEngine` (entities, `dealDamage`, `unitsInRadius`, `spawnBurst`, `addFloatingText`, `addKillFeed`, `endMatch`, `clampWalkable`, `setHeroPath`, `findById`, `findNearestEnemy`, `findLowestHpEnemy`, `applySlow`, `applyRoot`, `applyStun`, `knockback`, `rebuildMap`).
- `api.worldToScreen(wx, wy, viewW, viewH)`: Camera transform helper for custom rendering hooks.
- `api.playerConfigs` (with legacy `api.heroConfigs` alias): Active game's player/hero configs loaded from `MapData.playerConfigs`.
- `api.constants`: `{ CELL_SIZE, WORLD_WIDTH, WORLD_HEIGHT, HERO_CONFIGS, SHOP_ITEMS, BLUE_FOUNTAIN, RED_FOUNTAIN, BLUE_FORGE_POS, RED_FORGE_POS, BLUE_TOWER_POS, RED_TOWER_POS, RECALL_DURATION, HERO_RADIUS, MINION_RADIUS }`.
- `api.sfx` & `api.dist`: Sound effects helper (`sfx`) and distance utility (`dist`).

## 6. UI Flow Schema (`src/ui.json` & `MapData.uiFlow`)

`src/ui.json` defines **global shell and Editor screens only** (`start_menu`, `choose_map` "Choose Game", `load_menu`, `save_conflict_modal`, `options_modal`, `gamepad_simulator`, `map_editor` "Editor", `editor_open_save_modal`, `map_settings_modal`, `map_import_picker_modal`) with their directional event connections (`sourceId.signal -> targetId.method`, optional `condition`, `payloadJson`, `deferred`, `oneShot`).
- **Game-Scoped UI Flow:** Gameplay and setup screens (`choose_hero`, `shop_drawer`, `buyback_banner`, `choose_faction`, `choose_stage`, `choose_chess_mode`, `choose_map_mode`, `in_game`, `pause_modal`, `game_over_modal`) and per-game `in_game` HUD edits (`data.hudBoxes`) live strictly inside each game's `uiFlow` / `scriptsZip` (`ui_screens.js` parsed by `src/game/mapUiScripts.ts`). Blank starter game `games/empty/empty.json` ("Empty Starter") is the default Editor template and opens directly into `in_game` without a hero picker.
- **UI Mode Editor:** Renders flowchart and maximized per-screen WYSIWYG DOM previews (`resolveMapHudContext`) showing only the HUD defined for that game, with independent per-screen zoom (`uiDomZoomIndexByScreenId`). Executed at runtime by `uiSignalBus` + `uiDomRuntime.ts`.

---

# Part II — Game Engine & Editor Codebase

## 7. Directory & Module Map

```text
├── AGENTS.md                         # Minimal workflow, UI, gamepad, and build invariants
├── documentation.md                  # Complete schema, scripting API & codebase docs (this file)
├── vite.config.ts                    # Single-file IIFE build + PNG atlas deduping + dev HTML middleware
├── assets/                           # Shared platform assets (`game-sprite-collection.png/.json`, `banner.jpg`, `favicon.ico`)
├── games/                            # Built-in game folders (`empty`, `moba`, `rts`, `td`, `chess`, `tetro`, `life-sim`)
│   └── <id>/                         # `<id>.json` + `<id>-sprite-collection.png/.json`
└── src/
    ├── ARCHITECTURE.md               # Concise architecture guide + Multi-Genre roadmap
    ├── ui.json                       # Authoritative global shell & Editor UI screen graph + signal links
    ├── index.html / index.css        # Vite entry + Tailwind + dark/light 9-slice RPG CSS (matched border widths)
    ├── App.tsx                       # Root router, rAF loop (30fps default), shared `openSetupPhase`, input bridge, save/playtest wiring
    ├── app/
    │   └── hudSnapshot.ts            # `syncAudioPrefs` & `buildHudSnapshot` React HUD serializer
    ├── scripts/sprite-collection/    # CLI sprite atlas tools (`pngCodec.ts`, `favicon.ts`, `softwareCanvas.ts`, `index.ts`)
    ├── components/
    │   ├── StartMenu.tsx             # Title screen & banner logo + light/dark toggle -> New Game / Random Game / Load / Editor / Options
    │   ├── MapSelectMenu.tsx         # Game browser + import/export JSON + play/clone to Editor
    │   ├── MapPreview.tsx            # Sprite-first map thumbnail renderer + explicit editor PNG capture helper
    │   ├── MapImportPickerModal.tsx  # Extract mapData from map JSON or save-bundle JSON
    │   ├── LoadMenu.tsx              # Saved matches list, JSON export/import, conflict resolution modal
    │   ├── OptionsModal.tsx          # Graphics, FPS/VSync, UI theme, bottom HUD scale/offset, audio, keyboard/gamepad bindings
    │   ├── GameHud.tsx               # Shared desktop/mobile HUD, script corner boxes/controls/themes, Shop, Pause/Buyback/Game Over
    │   ├── ScriptScreenHost.tsx      # Unified host for map-script setup screens (hero, faction, stage, chess, generic map setup)
    │   ├── CustomUiElements.tsx      # Renderer for UI-editor custom DOM elements
    │   ├── ScreenTransitionOverlay.tsx # Screen fade/wipe transition layer
    │   ├── GamepadSimulatorOverlay.tsx # Floating virtual controller (`data-gamepad-ignore="true"`)
    │   └── mapEditor/
    │       ├── MapEditorMenu.tsx     # Barrel re-exporting `./editor`
    │       ├── types.ts              # EditorMode (11 modes), EditorSnapshot, PaletteItem, mirror math, map serialize/hydrate
    │       ├── clipboard.ts          # Cut/Copy/Paste payloads across Image, Tiles, Paths, Objects
    │       ├── settingsModal.tsx     # MapSettingsModal: General/World/Thumb, Gameplay/Camera/Physics/Gravity, Fog, Economy
    │       ├── JsonValueEditor.tsx   # Shared inline JSON inspector/editor
    │       ├── shared/               # Reusable editor UI primitives
    │       ├── editor/               # Shell, header toolbar, viewport, sidebar & mode action hooks (`index.tsx`, `useMap*.ts`)
    │       ├── paint/                # Image mode: pixel canvas, brush/fill/eyedropper, palette, layer stack
    │       ├── atlas/                # Atlas mode: sprite packing, grid snap, categories, autotile slots
    │       ├── frame/                # Frame mode: sprite-sheet frame animation timeline & preview
    │       ├── tiles/                # Tiles mode: Grass/Lane/Custom ASCII layers, 3x3 autotiling, layer blocking
    │       ├── path/                 # Paths mode: waypoints, closed regions, vector flow preview, object scatter
    │       ├── object/               # Objects mode: palette placement, properties & unified unit/custom-unit editor
    │       ├── actions/              # Actions mode: trigger/condition/action rule builder + Open/Save modals
    │       ├── sample/               # Sample mode: multi-oscillator synth, spectrogram, mic recording & WebM base64 codec
    │       ├── midi/                 # MIDI mode: stamp-based sheet music editor, SNES '85 presets, Web MIDI & quantization
    │       ├── ui/                   # UI mode: screen flowchart canvas, map-scoped WYSIWYG DOM editor & per-screen zoom
    │       └── script/               # Script mode: CodeMirror IDE, file tree, map script sync, JSZip & standalone HTML
    └── game/
        ├── types.ts                  # Runtime entity interfaces, ability/item/ScriptHudState/save schemas
        ├── palette.ts                # Shared 16-bit dark fantasy color palette (`PAL`)
        ├── constants/                # `gameState.ts`, `playerConfigs.ts`, `unitsTemplate.ts`, `shopItems.ts`, ASCII tile codecs, types
        ├── mapScriptsZip.ts          # Synchronous/JSZip base64 ZIP codec (`scriptsZip`) & `resolveMapScripts`
        ├── mapUiScripts.ts           # Serialize/parse game-scoped `ui_screens.js` inside `scriptsZip`
        ├── mapOptionsStorage.ts      # Per-game persistent option values (`localStorage`)
        ├── mapActions.ts             # MapActionRule schema, trigger/condition/action factories, default rules
        ├── frameAnimations.ts        # Frame animation library normalization & cloning
        ├── screenTransition.ts       # Screen transition effects & presets
        ├── uiDomRuntime.ts           # Runtime resolver for custom/overridden UI DOM elements
        ├── uiFlow.ts                 # UI flowchart schema backed by `src/ui.json`, auto-layout, merge & `UiSignalBus`
        ├── mapStorage.ts             # Built-in + localStorage map registry, strict JSON validation & migration
        ├── saveStorage.ts            # Match save persistence, export bundles, conflict diffing
        ├── engine/                   # `MobaEngine` simulation (`abilities`, `actions`, `ai`, `combat`, `fog`, `index`, `math`, `paths`, `persistence`, `scripts`, `types`, `updates`)
        ├── pathfinding/              # `Quadtree`, `JumpPointFinder`, `VectorFlowField`, `navigationGrid`, `math`
        ├── autotile.ts               # 8-neighbor bitmask -> 47-tile (3x3) slot lookup & adjacency resolution
        ├── camera.ts                 # Area-normalized viewport scaling (`getMapScale`) & screen<->world math
        ├── renderer/                 # `worldPass`, `fogLayer`, `minimap`, `helpers`, `index`
        ├── atlas.ts                  # Sprite categories & atlas layout types/normalizers
        ├── sprites.ts                # Static sprite-collection sheet loader/slicer, cached data URLs, custom PNG overrides & CSS vars
        ├── sound.ts                  # `SoundFX` Web Audio synth singleton (`sfx`) + shared `dataUrlToArrayBuffer` decoder
        ├── keybindings.ts            # Keyboard/gamepad bindings & `UserOptionsPrefs` (`uiTheme`, `bottomHudScale`, `bottomHudOffset`)
        ├── gamepadInput.ts           # HTML5 Gamepad API polling, radial deadzone, D-pad action guard
        ├── gamepadSimulator.ts       # `GamepadSimulatorController` virtual Gamepad API shim
        └── gamepadUiNav.ts           # `GamepadUiNavigator` spatial DOM focus & button-edge router
```

## 8. Runtime Data Flow & Subsystems

### A. Match Loop (`App.tsx` <-> `MobaEngine` <-> React HUD)
```text
DOM / Pointer / Keyboard / Gamepad (pollGamepads + gamepadUiNav at top of rAF)
   │  inputs buffered in refs (pendingGamepadEdgeRef) before FPS cap check
   ▼
MobaEngine.update(dt)  ──► MapActionRules & MapScriptRuntime hooks (`onUpdate`, `onTickAI`, etc.)
   │                   ──► Generic Physics, Collisions (`resolveCircleCollision`), Movement, Projectiles, Zones, Fog
   ├──► renderer/: renderGame(ctx, engine) + renderMinimap(ctx, engine) + script render hooks
   └──► hudSyncAccum >= 0.08s ─► buildHudSnapshot(engine) ─► React (GameHud.tsx / OptionsModal.tsx)
```
- **Tab Visibility Auto-Pause:** `App.tsx` listens for `visibilitychange` / `blur` while playing and emits `in_game.pause_pressed`.
- **Map Agnosticism:** `src/game/engine/` provides reusable 2D simulation primitives (world grid, JPS/flowfields, fog of war, entities, projectiles, zones, action rules, custom script host) driven by `MAP_DATA`; MOBA-only mechanics live in editable map scripts.

### B. Editor Pipeline (`src/components/mapEditor/`)
- **11 Editor Modes:** `image` (`paint/`), `atlas` (`atlas/`), `frame` (`frame/`), `tiles` (`tiles/`), `paths` (`path/`), `objects` (`object/`), `actions` (`actions/`), `sample` (`sample/`), `midi` (`midi/`), `ui` (`ui/`), `script` (`script/`).
- Each mode preserves its own zoom (up to `500%`) and scroll offset (UI Mode also keeps independent DOM zoom per screen via `uiDomZoomIndexByScreenId`); middle-mouse pans everywhere; `mirrorSymmetry` mirrors along `mirrorAxis`.
- Testing a map from the editor launches its normal setup flow first (`choose_map` `map_load` signal) so editor tests match `New Game` / `Choose Map` / `Load Map`.
- `Script Mode` mounts both workspace files and the active game's unpacked custom scripts (`map-scripts/*`) inside `ProjectZipStore`, packing/syncing edits back into `MapData.scriptsZip`, built-in `games/<id>/<id>.json` files, `src/ui.json`, `.zip` exports, and standalone `index.html`.

## 9. Classes, Singletons & Entities Reference

| Class / Singleton | Location | Responsibilities & Key APIs |
| :--- | :--- | :--- |
| `MobaEngine` | `src/game/engine/` | Authoritative match simulation. Owns `jps`, `obstacles`, `floorDebris`, `laneFlowFields`, `actionTimerState`, `liveTileWalkability`, `fogGrid`, `scriptRuntime`, `scriptState`, and entity arrays. Methods: `rebuildMap()`, `update(dt)`, `dispatchActionTrigger()`, `getEffectiveStats()`, `castAbility()`, `buyItem()`, `setHeroPath()`, `exportMatchState()`, `restoreMatchState()`. |
| `MapScriptRuntime` | `src/game/engine/scripts.ts` | Unpacks `MAP_DATA.scriptsZip` (`resolveMapScripts`) and runs script hooks safely inside the match loop, exposing `api` helpers and isolating per-script exceptions. |
| `Quadtree<T>` | `src/game/pathfinding/` | Static spatial tree (`capacity=6`, `maxDepth=6`) for O(log n) radius obstacle queries. |
| `JumpPointFinder` | `src/game/pathfinding/` | Grid JPS pathfinder (`cols × rows`, `walkable: Uint8Array`) with LOS smoothing & `resolveCircleCollision()`. |
| `VectorFlowField` | `src/game/pathfinding/` | Multi-target backward-BFS vector grid per `MapPath` + `UnitLane` for O(1) unit steering. |
| `UiSignalBus` (`uiSignalBus`) | `src/game/uiFlow.ts` | Event-driven `signal`/`emit`/`connect` runtime binding `src/ui.json` (plus active game `uiFlow`) screen transitions and `App.tsx` handlers. |
| `SoundFX` (`sfx`) | `src/game/sound.ts` | Procedural Web Audio SFX (`melee`, `bow`, `spellBolt`, `skill`, `impact`, `tower`, `gold`, `levelUp`, `kill`, `victory`, `defeat`, `uiConfirm`). |
| `GamepadSimulatorController` | `src/game/gamepadSimulator.ts` | Virtual Gamepad API shim (`gamepadSimulator`). |
| `GamepadUiNavigator` | `src/game/gamepadUiNav.ts` | Priority-scoped spatial DOM focus (`options > shop > modal > screen > buyback`) (`gamepadUiNav`). |
| `game-generation` | `scripts/game-generation/` | Generic game-generation toolkit (`png`, `atlas`, `scripts-zip`, `game-builder`) and `npm run sprites:update` CLI for syncing artist sprite collections and exporting Editor-edited sprites. |

### Entities (`src/game/types.ts`)
- **`HeroEntity`:** `id`, `heroId`, `team`, `isPlayer`, `level`, `xp`, `gold`, `kills`, `deaths`, `hp`/`maxHp`, `mana`/`maxMana`, `cooldowns`, `items[]`, `respawnTimer`, timed buffs/debuffs, `vx`/`vy`, `path`, `sightRange`. Player/champion configs are loaded from each game's `playerConfigs` JSON field (`games/moba/moba.json` for MOBA) into `PLAYER_CONFIGS` (`src/game/constants/playerConfigs.ts`).
- **`MinionEntity`:** `kind: 'melee' | 'ranged'`, `isSummon`, `lifeTimer`, `summonOwnerId`, `lane`, `lanePointIndex`, `laneForward`, `path` (defaults synced from `unitsTemplate.minions`).
- **`JungleCreepEntity` & `JungleCampDef`:** Neutral units with `homeX`/`homeY`, `aggroTargetId`, `respawnTimer`, `goldReward`, `xpReward` (defaults synced from `unitsTemplate.creeps`).
- **`TowerEntity`:** Faction structure (`team`, `lane`, `range`, `ad`, `hp`, `targetId`, `aggroHeroId`).
- **Structures & Ephemera:** `GoldMineState`, `MapBuildings`, `Obstacle`, `FloorDebris`, `Projectile`, `Trap`, `Zone`, `SlashEffect`, `Particle`, `FloatingText`, `KillFeedItem`.

## 10. Recipes for Extending the Engine & Editor

- **Add a Trigger, Condition, or Action (`MapActionRule`):** Extend types + defaults in `src/game/mapActions.ts` -> validate in `src/game/mapStorage.ts` -> add hook/handler in `src/game/engine/actions.ts` -> add fields in `src/components/mapEditor/actions/`.
- **Add a Game Setting (`MapGameSettings`):** Add field + default in `DEFAULT_MAP_SETTINGS` (`src/game/constants/gameState.ts`) -> read via `getMapSettings(GAME_DATA)` -> add control in `src/components/mapEditor/settingsModal.tsx`.
- **Add a Unit Stat or Palette Property:** Extend `MapUnitStats` (`src/game/constants/types.ts`) -> apply in `src/game/engine/combat.ts` -> expose field in `src/components/mapEditor/object/`.
- **Add a Tile Layer Option:** Extend `MapTerrainTileLayerSettings` / `CustomTileLayerDef` (`src/game/constants/types.ts`) -> validate in `mapStorage.ts` -> handle in `mapEditor/types.ts`, `tiles/`, `renderer/`, and `pathfinding/`.

## 11. Critical Checklists & Gotchas

- **Save Serialization (`exportMatchState` / `restoreMatchState`):** Never leave `Set`/`Map`/functions unserialized on entities (e.g., `Projectile.hitIds` converts `Set<string> <-> string[]`). Keep `actionTimerState`, `liveTileWalkability`, `scriptState`, `fog`, and `uid` synchronized.
- **Light/Dark Theme Parity (`src/index.css`):** Keep identical `border-width`, padding, and box dimensions between dark and light themes (light mode uses inline SVG `border-image` layers on `.rpg-window`, `.rpg-panel`, `.rpg-btn`, `.match-log-entry`, and `.hero-card`) so toggling `uiTheme` never shifts layout. Intentionally dark custom-themed panels set `data-dark-surface="true"`.
- **Map Rebuild Trigger:** Any change to blocking obstacles, blocking tile layers, or paths must invoke `engine.rebuildMap()`.
- **Gamepad Navigation (`gamepadUiNav.ts`):** New modals require `data-gamepad-scope="modal"`, primary focus `[data-gamepad-default="true"]`, and cancel button `[data-gamepad-back="true"]`. Non-modal HUD overlays set `data-gamepad-ignore="true"`.
- **Options Preferences (`UserOptionsPrefs`):** `uiTheme` (`system` | `light` | `dark`), `bottomHudScale` (`0.2..3`, default `1`), and `bottomHudOffset` (`-20..300px`, default `-2`) apply CSS vars (`--hud-bottom-scale`, `--hud-bottom-offset`) to corner-anchored bottom control boxes.
- **Pre-Finish Verification:** Run `npm run lint` and `npm run build` before concluding any edit so root `index.html` stays in sync with `src/`.
