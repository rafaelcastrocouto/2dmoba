# 2DMOBA Architecture & Development Guide

Reference for engineers and AI agents modifying **2DMOBA**. Keep edits grounded in `src/` and run `npm run build` after changes to regenerate the self-contained root `index.html`.

---

## 1. Core Architectural Principles

1. **Single-File Portable Build (`src/` -> `index.html`)**
   - Editable source lives in `src/`, static sprite assets in `assets/`, and built-in maps in `maps/`.
   - `vite.config.ts` (`singleFileBuildPlugin`, `format: 'iife'`) bundles JS, CSS, and data-URL assets into root `index.html` and `dist/index.html`. Never hand-edit root `index.html`.
2. **Decoupled Simulation vs. React UI (`MobaEngine` vs. `App.tsx`)**
   - `MobaEngine` (`src/game/engine/`) owns all mutable match state and runs independent of React.
   - `App.tsx` drives `requestAnimationFrame`, feeds inputs into `MobaEngine`, invokes canvas `renderGame`/`renderMinimap`, and syncs immutable `HudSnapshot` slices (`src/app/hudSnapshot.ts`) to React (`hudSyncAccum >= 0.08s`).
3. **Static Bundled Assets (`assets/` & `sprites.ts`)**
   - Sprites load from bundled static artwork (`assets/sprite-collection.png` + `assets/sprite-collection.json`) via `ensureSpritesInitialized` / `subscribeSpritesUpdated` (`src/game/sprites.ts`), with optional map-level `MapData.customSprites` overrides and UI theme CSS variables.
   - Menu screens render the static `assets/background.jpg` artwork backdrop.
   - Audio is synthesized procedurally via Web Audio (`src/game/sound.ts`).
4. **Iframe, Input & Layout Safety**
   - Never use `window.alert`, `window.confirm`, or `window.open`; build in-app modals instead.
   - All menus/modals/drawers must declare `data-gamepad-scope` (plus `data-gamepad-default` / `data-gamepad-back`) so spatial gamepad navigation (`gamepadUiNav.ts`) works everywhere.
   - Keep HUD containers layout-bounded (`flex`/`fixed` caps) so dynamic buffs never shift sibling panels.

---

## 2. Directory & Module Map

```text
├── AGENTS.md                         # Mandatory workflow, UI, gamepad, and build invariants
├── vite.config.ts                    # Single-file IIFE build + dev HTML middleware
├── assets/                           # sprite-collection.png/.json, background.jpg, banner & favicon
├── maps/                             # Built-in JSON maps (`map.json`, `emptyMap.json`)
└── src/
    ├── ARCHITECTURE.md               # This guide
    ├── index.html / index.css        # Vite entry + Tailwind + 9-slice pixel-art RPG CSS
    ├── App.tsx                       # Root router, rAF loop (30fps default), input bridge, save/playtest wiring
    ├── app/
    │   └── hudSnapshot.ts            # `syncAudioPrefs` & `buildHudSnapshot` React HUD serializer
    ├── scripts/sprite-collection/    # CLI sprite atlas tools (`pngCodec.ts`, `favicon.ts`, `softwareCanvas.ts`, `index.ts`)
    ├── components/
    │   ├── StartMenu.tsx             # Title screen & banner logo -> Start / Load / Map Editor / Options
    │   ├── MapSelectMenu.tsx         # Map browser + import/export JSON + play/clone to editor
    │   ├── MapPreviewSvg.tsx         # Pure SVG tactical map renderer (menu cards & thumbnails)
    │   ├── MapImportPickerModal.tsx  # Extract mapData from map JSON or save-bundle JSON
    │   ├── HeroSelectMenu.tsx        # Champion & AI difficulty selector
    │   ├── LoadMenu.tsx              # Saved matches list, JSON export/import, conflict resolution modal
    │   ├── OptionsModal.tsx          # Graphics, FPS/VSync, HUD scale, audio, keyboard/gamepad bindings
    │   ├── GameHud.tsx               # Desktop + mobile HUD, Shop drawer, Pause/Buyback/Game Over modals
    │   ├── GamepadSimulatorOverlay.tsx # Floating virtual controller (`data-gamepad-ignore="true"`)
    │   └── mapEditor/
    │       ├── MapEditorMenu.tsx     # Barrel re-exporting `./editor`
    │       ├── types.ts              # EditorMode, EditorSnapshot, PaletteItem, mirror math, map serialize/hydrate
    │       ├── clipboard.ts          # Cut/Copy/Paste payloads across Image, Tiles, Paths, Objects
    │       ├── settingsModal.tsx     # MapSettingsModal: General/World/Thumb, Gameplay/Camera/Gravity, Fog, Economy
    │       ├── editor/               # Shell, header toolbar, viewport, sidebar & mode action hooks (`index.tsx`, `useMap*.ts`)
    │       ├── paint/                # Image mode: pixel canvas, brush/fill/eyedropper, palette, layer stack
    │       ├── atlas/                # Atlas mode: sprite packing, grid snap, categories, autotile slots
    │       ├── tiles/                # Tiles mode: Grass/Lane/Custom ASCII layers, 3x3 autotiling, layer blocking
    │       ├── path/                 # Paths mode: waypoints, closed regions, vector flow preview, object scatter
    │       ├── object/               # Objects mode: palette placement, properties & unified unit/custom-unit editor
    │       ├── actions/              # Actions mode: trigger/condition/action rule builder + Open/Save modals
    │       ├── ui/                   # UI mode: screen flowchart canvas, event-driven signal/method links & `ui.JSON` sync
    │       └── script/               # Script mode: CodeMirror IDE, multi-tab file tree, JSZip export & standalone HTML
    └── game/
        ├── types.ts                  # Runtime entity interfaces, ability/item/HUD/save schemas
        ├── palette.ts                # Shared 16-bit dark fantasy color palette (`PAL`)
        ├── constants/                # MapData/MapGameSettings, ASCII tile codecs, HERO_CONFIGS, SHOP_ITEMS
        ├── mapActions.ts             # MapActionRule schema, trigger/condition/action factories, default 6 rules
        ├── uiFlow.ts                 # UI flowchart schema backed by root `/ui.JSON`, auto-layout & `UiSignalBus` (`uiSignalBus`)
        ├── mapStorage.ts             # Built-in + localStorage map registry, strict JSON validation & migration
        ├── saveStorage.ts            # Match save persistence, export bundles, conflict diffing
        ├── engine/                   # `MobaEngine` simulation (`fog.ts`, `paths.ts`, `combat.ts`, `abilities.ts`, `actions.ts`, `updates.ts`, `ai.ts`, `persistence.ts`, `math.ts`, `types.ts`)
        ├── pathfinding/              # `Quadtree`, `JumpPointFinder`, `VectorFlowField`, navigation grid builder
        ├── autotile.ts               # 8-neighbor bitmask -> 47-tile (3x3) slot lookup & adjacency resolution
        ├── camera.ts                 # Area-normalized viewport scaling (`getMapScale`) & screen<->world math
        ├── renderer/                 # 2D canvas world, tiles, entities, FOV fog pass & minimap renderer (`worldPass.ts`, `fogLayer.ts`, `minimap.ts`, `helpers.ts`)
        ├── atlas.ts                  # Sprite categories & atlas layout types/normalizers
        ├── sprites.ts                # Static sprite-collection sheet loader/slicer, custom PNG overrides & CSS vars
        ├── sound.ts                  # `SoundFX` Web Audio synth singleton (`sfx`)
        ├── keybindings.ts            # Keyboard/gamepad bindings & user prefs (`localStorage` + migration)
        ├── gamepadInput.ts           # HTML5 Gamepad API polling, radial deadzone, D-pad action guard
        ├── gamepadSimulator.ts       # `GamepadSimulatorController` virtual Gamepad API shim (`gamepadSimulator`)
        └── gamepadUiNav.ts           # `GamepadUiNavigator` spatial DOM focus & button-edge router (`gamepadUiNav`)
```

---

## 3. Component Connections & Data Flow

### A. Match Loop (`App.tsx` <-> `MobaEngine` <-> React HUD)
```text
DOM / Pointer / Keyboard / Gamepad (pollGamepads + gamepadUiNav at top of rAF)
   │  inputs buffered in refs (pendingGamepadEdgeRef) before FPS cap check
   ▼
MobaEngine.update(dt)  ──► Action Rules (tick / interval / entity events)
   │                   ──► Hero AI & Player Input, Physics (camera/world bounds/gravity)
   │                   ──► Minion Flow-Field Steering, Combat, Projectiles, Zones
   │                   ──► JPS Collisions (`resolveCircleCollision`) & Unit Separation
   ├──► renderer/: renderGame(ctx, engine) + renderMinimap(ctx, engine) [smoothing=false]
   └──► hudSyncAccum >= 0.08s ─► buildHudSnapshot(engine) ─► React (GameHud.tsx / OptionsModal.tsx)
```
- **Tab Visibility Auto-Pause:** `App.tsx` listens for `visibilitychange` / `blur` while playing and calls `engine.setPaused(true)` when focus leaves the tab.
- **Map Agnosticism:** `src/game/engine/` pulls world dimensions, `settings`, terrain/props/debris, buildings, paths, unit overrides, custom units, and `actions` dynamically from `MAP_DATA` (`setActiveMapData`). Editing and re-importing `maps/map.json` drives the entire game without code changes.

### B. Menu & Map Editor Flow (`mapEditor/editor/` <-> Sub-Editors <-> Storage)
```text
MapData (maps/*.json or mapStorage)
  └─► hydrateEditorMapData() ─► EditorSnapshot (history stack: undo/redo + clipboard.ts)
        ├── paint/         (Image pixels -> MapData.customSprites PNG + custom colorPalette)
        ├── atlas/         (Atlas rects & categories -> MapData.atlasLayout)
        ├── tiles/         (Terrain/Lane/Custom ASCII tile layers -> terrain / editorLayers.tiles)
        ├── path/          (Waypoints, closed regions, scatter -> MapData.paths / flow preview)
        ├── object/        (Placed items, unit stats & custom defs -> props/debris/buildings/camps/unitOverrides)
        ├── actions/       (Action Rules -> MapData.actions)
        ├── ui/            (UI Screen Flowchart & Signal/Method Connections -> MapData.uiFlow / uiSignalBus)
        ├── script/        (CodeMirror IDE -> ProjectZipStore ZIP / Standalone index.html export)
        └── settingsModal  (World, Pathfinding, Mirror, Thumb, Fog, Camera/Gravity, Economy -> MapData.settings)
              └─► serializeEditedMapData() ─► mapStorage / JSON Export / Live Playtest in App.tsx
```

---

## 4. Classes & Singletons Reference

| Class / Singleton | File | Responsibilities & Key APIs |
| :--- | :--- | :--- |
| `MobaEngine` | `src/game/engine/` | Authoritative match simulation. Owns `jps`, `obstacles`, `floorDebris`, `laneFlowFields`, `actionTimerState`, `liveTileWalkability`, `fogGrid`, and all runtime entity arrays. Key methods: `rebuildMap()`, `update(dt)`, `dispatchActionTrigger(type, ctx)`, `getEffectiveStats(hero)`, `useAbility()`, `buyItem()`, `setHeroPath()`, `exportMatchState()`, `restoreMatchState()`. |
| `Quadtree<T>` | `src/game/pathfinding/` | Static spatial tree (`capacity=6`, `maxDepth=6`) storing `{ x, y, radius, ref }` for O(log n) radius obstacle queries (`insert`, `queryRadius`). |
| `JumpPointFinder` | `src/game/pathfinding/` | Grid JPS pathfinder (`cols × rows`, `walkable: Uint8Array`) with octile heuristic + internal `MinHeap`. `findPath()` returns LOS-smoothed waypoints; `resolveCircleCollision()` separates moving circles cleanly against rectangular grid walls. |
| `VectorFlowField` | `src/game/pathfinding/` | Multi-target backward-BFS vector grid per `MapPath` + `UnitLane` (`dirX`, `dirY`, `dist`). Built once via `buildLaneFlowFields()` for O(1) per-frame minion steering. |
| `SoundFX` (`sfx`) | `src/game/sound.ts` | Procedural Web Audio SFX (`melee`, `bow`, `spellBolt`, `skill`, `impact`, `tower`, `gold`, `levelUp`, `kill`, `victory`, `defeat`, `uiConfirm`). |
| `GamepadSimulatorController` (`gamepadSimulator`) | `src/game/gamepadSimulator.ts` | Virtual Gamepad API shim (`create`, `connect`, `disconnect`, `destroy`, `pressButton`, `moveStick`). |
| `GamepadUiNavigator` (`gamepadUiNav`) | `src/game/gamepadUiNav.ts` | Priority-scoped DOM focus manager (`options > shop > modal > screen > buyback`). Handles A/B/Start buttons, range sliders, and `[data-gamepad-listening]` debounce. |
| `UiSignalBus` (`uiSignalBus`) | `src/game/uiFlow.ts` | Event-driven `signal`/`emit`/`connect` runtime bus binding `/ui.JSON` (and optional `MapData.uiFlow` overrides) screen signals and condition evaluators to `App.tsx` handlers. |
| `SoftwareCanvas` / `SoftwareContext2D` | `src/scripts/sprite-collection/` | Zero-dependency TS software rasterizer (`fillRect`, `drawImage`, pixel buffer) used by CLI scripts `sprites:export` and `sprites:update`. |

---

## 5. Entities, Units & Schema Reference

### A. Combat Entities (`src/game/types.ts`)
- **`HeroEntity`** (`isHero`): `id`, `heroId`, `team` (`'blue' | 'red'`), `isPlayer`, `level`, `xp`, `xpToNext`, `gold`, `totalGold`, `kills`, `deaths`, `assists`, `lane` (`UnitLane`), `hp`/`maxHp`, `mana`/`maxMana`, `cooldowns: [4]`, `items: string[]` (up to 6 from 8 `SHOP_ITEMS`), `respawnTimer`, timed buffs (`lionHideTimer`, `wrathTimer`, `huntStacks`, `bacchanaliaTimer`, `intoxicationTimer`, `intoxicationStacks`, `nemeanMightTimer`, `recallTimer`), debuffs (`stunTimer`, `slowTimer`, `slowAmount`, `burnTimer`, `burnDps`, `poisonTimer`, `poisonDps`, `madnessTimer`), movement (`vx`, `vy`, `vz` for gravity/jump, `path`, `lastPathGoal`), AI state (`aiState`: `'lane' | 'retreat' | 'chase' | 'farm'`).
  - Computed stats via `engine.getEffectiveStats(hero)` -> `EffectiveStats` (`ad`, `attackSpeed`, `moveSpeed`, `armor`, `attackRange`, `cdr`, `manaRegen`, `hpRegen`).
  - **4 Playable Heroes (`HERO_CONFIGS` in `constants.ts`):**
    1. `heracles` (Warrior · Melee, range 76): Passive *Twelve Labors*; Q *Hydra Cleave*, W *Nemean Slam* (stun), E *Lion's Hide* (shield), R *Wrath of Olympus*.
    2. `artemis` (Hunter · Ranged, range 270): Passive *Hunt Momentum*; Q *Piercing Moonshot*, W *Stag's Dash*, E *Snare of the Grove* (`Trap`), R *Rain of Silver* (`Zone` volley).
    3. `hades` (Necromage · Ranged, range 240): Passive *Soul Harvest*; Q *Soul Flay*, W *Wraith Step* (blink), E *Underworld Shades* (summons timed `MinionEntity` shades), R *Dawn of the Dead* (`Zone` underworld).
    4. `dionysus` (Offlaner · Mid-Ranged, range 200): Passive *Intoxication*; Q *Grape Toss*, W *Reveler's Charge*, E *Wine of Madness*, R *Bacchanalia*.
- **`MinionEntity`** (`isMinion`): `kind: 'melee' | 'ranged'`, `isSummon`, `lifeTimer`, `summonOwnerId`, `lane: UnitLane`, `lanePointIndex`, `laneForward`, `targetId`, `attackTimer`. Moves along cached `VectorFlowField` waypoints (`getMinionWaypoint`).
- **`JungleCreepEntity` + `JungleCampDef`** (`isCreep`): Neutral creeps (`team: 'neutral'`) `creep_wolf`, `creep_snake`, `creep_lion` (Boss; killing grants Nemean Might buff). Uses `leashing` + `spawnX/spawnY` tether. Base stats resolved through `getCreepTemplate(kind)` + `MAP_DATA.unitOverrides`.
- **`TowerEntity`** (`isTower`): Faction citadel/turret (`team`, `lane`, `tier`, `attackRange`, `attackDamage`, `hp`, `maxHp`).

### B. Structures, Props & Ephemera
- **`GoldMineState`**: Dynamic capture point (`x`, `y`, `radius`, `owner: Team | 'neutral'`, `capturingTeam`, `progress`, `cooldownTimer`). Controlled by `update_mine_conquest` action or default engine update.
- **`MapBuildings`**: Fixed `fountains` (heal + mana zone), `forges` (shop range), `towers` (`blue`/`red`), plus variable `landmarks: Obstacle[]` (`goldMine`, `forgeBuilding`, `buildingWatchtower`).
- **`Obstacle` (Props)** & **`FloorDebris`**: Props (`roTree`, `roCypress`, `roPine`, `roBoulder`, `roRuin`, `roBrokenPillar`, `roStump`, `roBush`) stamp circular/grid collision when `blocksPathfinding` is true; debris (`debrisLeaves`, `debrisStones`, `debrisFlowers`) render below units without blocking.
- **Transient Combat Objects:** `Projectile` (`hitIds: Set<string>` for piercing shots), `Trap`, `Zone`, `SlashEffect`, `Particle`, `FloatingText`, `KillFeedItem`.
- **Per-Map Unit Customization (`MapData`):** `unitOverrides?: Record<string, MapUnitOverride>` modifies `label`, `spriteKey`, `radius`, `drawSize`, and `stats: MapUnitStats` (`maxHp`, `maxMana`, `ad`, `attackSpeed`, `moveSpeed`, `armor`, `attackRange`, `cdr`, `manaRegen`, `hpRegen`, `team`, `blocksPathfinding`, `respawnTime`) for any unit/building ID. `customUnits?: MapCustomUnitDef[]` defines brand-new map-specific units inheriting `kindHint` AI/behavior.

---

## 6. Action Mode System (`src/game/mapActions.ts`, `src/game/engine/`, `src/components/mapEditor/actions/`)

Maps execute event-driven game logic via `MapData.actions: MapActionRule[]`. When `MAP_DATA.actions` is omitted, `MobaEngine` uses default MOBA behavior (or `createDefaultMapActionRules()`, which ships 6 built-in rules: Hero Spawn & Respawn, Minion Wave Spawn, Minion Lane Follow, Gold Mine Conquest, Passive Gold Income, Citadel Win Condition).

### Rule Evaluation Pipeline
1. Events call `engine.dispatchActionTrigger(triggerType, ctx)` with `ActionTriggerContext` (`{ unit?, killer?, team?, dt?, pathId? }`).
2. `map_start` runs on match start; `interval` & `tick` timers advance inside `update(dt)` (`actionTimerState`); `unit_spawned`, `unit_destroyed`, and `hero_respawn_ready` fire at entity lifecycle points.
3. For each enabled `MapActionRule` matching the trigger, all `conditions[]` must pass (`every`) before `actions[]` execute sequentially.

### Supported Triggers, Conditions & Actions
- **Triggers (`MapTriggerType`):** `map_start`, `hero_respawn_ready`, `interval` (`initialDelay`, `seconds`), `unit_spawned` (`unitKind`, `targetRef`), `unit_destroyed` (`unitKind`, `targetRef`), `tick` (`seconds`).
- **Conditions (`MapConditionType`):** `always`, `team_is`, `unit_matches` (`unitKind`, `targetRef`), `mine_ready`, `entity_in_region` (polygon hit-test via `isPointInClosedPolygon` against a closed `MapPath`).
- **Actions (`MapActionType`):**
  - `spawn_hero`: Respawns triggering hero or spawns missing team heroes at `fountain`, `path_point`, or `coords`.
  - `spawn_minion_wave`: Spawns `meleeCount`/`rangedCount` waves on a `pathId` (or default lanes).
  - `follow_path`: Reassigns `triggering_unit` or `all_minions` onto `pathId`/`pointIndex` (`VectorFlowField`).
  - `update_mine_conquest`: Ticks gold mine capture/cooldown/gold/XP payouts.
  - `destroy_unit`: Kills matching runtime units (`targetRef`/`unitKind`/coords) OR removes static landmarks/mines/obstacles and triggers `rebuildMap()`.
  - `end_match`: Sets `winner` (`blue`, `red`, or `enemy_of_triggering`) and enters `GAME_OVER`.
  - `set_region_tiles`: Fills cells inside closed `regionPathId` with `tileId` (updates `terrain` or creates/merges a runtime `action_region_*` layer in `editorLayers.tiles.customLayers`), updates `liveTileWalkability[col,row]` (`walkable` | `blocked`), calls `rebuildMap()`, and repaths active heroes.
  - `show_message` / `grant_gold_xp`: Pushes kill-feed + floating banner or awards gold/XP to target teams.

### Recipe: Adding a New Trigger, Condition, or Action
1. **Schema & Factory (`src/game/mapActions.ts`):** Extend `MapTriggerType` / `MapConditionType` / `MapActionType`, add fields on the `Def` interface, and add defaults in `createDefault*()`.
2. **Validation (`src/game/mapStorage.ts`):** Update `isValidMapActionRuleArray` or map normalization if new nested structures are required.
3. **Execution (`src/game/engine/`):**
   - Trigger: Call `this.dispatchActionTrigger('your_trigger', ctx)` at the simulation hook (add timer state in `updates.ts` + `persistence.ts` if stateful).
   - Condition: Add `case 'your_cond':` in `actions.ts` (`evaluateCondition`).
   - Action: Add `case 'your_action':` in `actions.ts` (`executeAction`).
4. **Editor UI (`src/components/mapEditor/actions/`):** Add the option and parameter fields (including canvas `ActionPickTarget` pickers if picking paths/units/coords) inside `ActionRuleEditorBox`.

---

## 7. Map Editor Architecture & Customization Guide

### A. Editor Modes & Shared Services (`src/components/mapEditor/`)
- **Viewport & Navigation:** Each of the 8 `EditorMode`s preserves its own `zoom` (up to `500%`) and `scroll/pan` offset. Middle-mouse drags pan in all modes without painting; optional `mirrorSymmetry` mirrors along `mirrorAxis` (`diagonal_point`, `diagonal_tl_br`, `diagonal_tr_bl`, `vertical`, `horizontal`).
- **History & Clipboard:** `EditorSnapshot` snapshots edits cleanly for Ctrl+Z/Ctrl+Y undo/redo across all modes (including Atlas and UI Flow). `clipboard.ts` implements mode-aware Cut/Copy/Paste (image rects, tile rects/layers, path selections with index-order reconnection, and unit/object selections).
- **Modes:**
  1. `image` (`paint/`): Pixel editor (up to `512×512`) with Brush, Fill, Eyedropper (+ right-click pick), Eraser, Select rect, layered paint stack, and persistent map `colorPalette`. Saves PNGs to `MapData.customSprites`.
  2. `atlas` (`atlas/`): Visual sprite-sheet layout editor (`MapData.atlasLayout`) with grid snap, undo/redo, sprite category assignment (`tiles`, `auto-tiles`, `debris`, `props`, `heroes`, `minions`, `neutrals`, `buildings`, `portraits`, `icons`, `ui`), and 3x3 autotile slot tagging.
  3. `tiles` (`tiles/`): Manages Grass, Lane (deletable), and stacked Custom Tile Layers (`CustomTileLayerDef`). Supports random/chess/3x3 `autotile` patterns (`src/game/autotile.ts`), per-layer `blocksPathfinding` toggles (propagated immediately to collision/flow preview), and custom layer renaming/reordering.
  4. `paths` (`path/`): Edits `MapData.paths` waypoints (grid-snap default), closed polygonal regions (selectable by interior click), live flow-field arrow overlay (`buildFlowFieldArrowPaths`, refreshed on blocking edits), and **Object Scatter** inside closed regions (`scatterObjectsAlongPath` for props/debris/buildings, mirror-aware + grid-align toggle).
  5. `objects` (`object/`): Unified palette placement + merged Properties/Object Editor (`ObjectEditorPanel`). Supports overriding any unit/building sprite, radius, draw size, team, blocking flag, and `MapUnitStats`, or defining new `MapCustomUnitDef` entries.
  6. `actions` (`actions/`): Visual rule composer for `MapData.actions` with canvas picking (`pathPoint`, `unit`, `closedPath`).
  7. `ui` (`ui/`): Screen/DOM flowchart editor backed by `/ui.JSON` (and optional `MapData.uiFlow`), displaying menus, HUD, panels, and modals as draggable screen layers linked by directional event `signal -> method` connection arrows, with toolbox (`Select & Move`, `New Connection`, `Delete`), parameter/signal/method inspection, live `uiSignalBus` emit log, and automatic `ui.JSON` sync.
  8. `script` (`script/`): Embedded CodeMirror 6 IDE with project file tree (`ProjectZipStore`), multi-tab editing, `maps/map.json` & `ui.JSON` live sync, `.zip` archive import/export, and standalone single-file `index.html` export.

### B. ASCII Tile-Grid Data Convention (Required for Tile-Aligned Data)
- **Rule:** Whenever storing tile-aligned grid data (`terrain`, `props`, `debris`, custom tile layers, `fog` state), encode rows in compact **ASCII string-grid arrays** (`string[]` of `tilesY` rows × `tilesX` columns paired with compact legend arrays) rather than verbose cell coordinate arrays. Use `encodeCustomLayerTilesToAscii` / `decodeCustomLayerTiles` (`src/game/constants/`). Reserve `{ x, y }` coordinate lists strictly for off-grid entities, landmarks, placed units, and path waypoints.

### C. `MapSettingsModal` & Game Constants (`src/game/constants/`, `settingsModal.tsx`)
- Clicking the map name opens `MapSettingsModal` (`general` | `gameplay` | `economy` tabs), editing `MapData` + `MapGameSettings`:
  - **World & Visuals:** Name, description, `thumbSprite` (shown on `MapPreviewSvg` cards), `cellSize`, `tilesX`/`tilesY`, `lane.halfWidth`, `enforceLaneBoundary` (default off), `heroClearance`, `mirrorAxis`, `fogEnabled` / `fogSpriteId`.
  - **Camera & Physics:** `cameraMode` (`follow` | `free`), `edgeScrollEnabled`, `clickToMoveEnabled`, `wasdMoveEnabled`, `gravity` (z-axis jump/knockup physics), `gameSpeedMultiplier`.
  - **Economy & Rules:** `startingGold`, `passiveGoldAmount`/`Interval`, `heroStartingLevel`, `heroBaseRespawn`/`PerLevel`, `creepSpawnDelay`/`Respawn`, `minionWaveInterval`, `fountainHealPct`/`ManaPct`.

### D. Recipes for Extending Customization
- **Add a New Map Setting (`MapGameSettings`):** Add optional field + default in `DEFAULT_MAP_SETTINGS` (`src/game/constants/`) -> consume via `getMapSettings(MAP_DATA)` in `src/game/engine/` / `App.tsx` -> add UI control in `settingsModal.tsx` (`normalizeMapDataFromJson` in `mapStorage.ts` preserves `settings` automatically).
- **Add a New Unit Stat or Palette Property:** Extend `MapUnitStats` (`src/game/constants/`) -> apply in `getEffectiveStats()` / `createHero()` / `spawnCreep()` / `spawnMinion()` (`src/game/engine/`) -> expose field in `ObjectEditorPanel` (`src/components/mapEditor/object/`).
- **Add a New Tile Layer Option:** Extend `MapTerrainTileLayerSettings` & `CustomTileLayerDef` (`src/game/constants/`) -> validate in `validTileSettings`/`validCustomTileLayers` (`mapStorage.ts`) -> handle in `serializeEditedMapData`/`hydrateEditorMapData` (`mapEditor/types.ts`), `tiles/`, and `renderer/` / `pathfinding/`.

---

## 8. Critical Checklists & Gotchas

- **Save Serialization (`exportMatchState` / `restoreMatchState`):** Never leave `Set`/`Map`/functions unserialized on entities (e.g., `Projectile.hitIds` converts `Set<string> <-> string[]`). Keep `actionTimerState`, `liveTileWalkability`, and `uid` counters synchronized on restore.
- **Map Rebuild Trigger:** Any runtime or editor change to blocking obstacles, blocking tile layers, or lane paths must invoke `engine.rebuildMap()` (which rebuilds `JumpPointFinder`, static `Quadtree`, and `VectorFlowField`s).
- **Gamepad Navigation (`gamepadUiNav.ts`):** New modals need `data-gamepad-scope="modal"`, primary focus `[data-gamepad-default="true"]`, and cancel button `[data-gamepad-back="true"]`. Non-modal overlays (e.g., HUD hints/simulators) must set `data-gamepad-ignore="true"`.
- **Pre-Finish Verification:** Run `npm run lint` (`tsc --noEmit`) and `npm run build` before concluding any edit so root `index.html` matches `src/`.
