# 2DMOBA Documentation

Complete technical reference covering **Map Content & Data Schemas** (JSON maps, ASCII grids, Action rules, Custom Map Scripts, and UI flow definitions) separately from the **Game Engine & Map Editor Codebase**.

For a high-level architectural overview and the multi-genre **Maps to Build** roadmap, see [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md). For mandatory build and workflow rules, see [`AGENTS.md`](AGENTS.md).

---

# Part I — Map Content & Data Architecture

Map content lives declaratively in JSON (`maps/mobaMap.json`, `maps/rtsMap.json`, `maps/emptyMap.json`, user-exported `*-map.json`, and browser `localStorage` custom maps) plus root `ui.JSON`. Editing or importing map JSON changes worlds, units, rules, UI flow, and custom game logic without modifying engine source code.

## 1. `MapData` Schema Overview (`maps/*.json`)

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
| `heroConfigs`, `shopItems`, `creepTemplates`, `minionTemplates` | Per-map roster, shop & unit templates | Genre/map-specific champion stats, items, neutral creeps, and lane minion stats synced on map load (`syncHeroConfigsFromMapData`, `syncShopItemsFromMapData`). |
| `audioSamples` | Custom Map Audio Samples | `MapAudioSample[]` carrying `"data:audio/webm;base64,..."` payloads and multi-oscillator / filter / ADSR recipes edited in Sample Mode and playable via `sfx.playSample()`. |
| `soundtrack` | Custom MIDI / Sheet Soundtrack | `MapSoundtrack` storing Mario Paint–style songs (`MapMidiSong[]`), instrument sample links + sprite icons (`MapMidiInstrument[]`), note events, BPM, and auto-play flag edited in MIDI Mode and played by `sfx.startMusic()`. |
| `uiFlow` | Optional map-scoped UI flow override | Mirrors `/ui.JSON` screen graph & signal links when customized per map. |

## 2. ASCII Tile-Grid Data Convention

Whenever storing tile-aligned grid data (`terrain`, `props`, `debris`, custom tile layers, `fog` state), encode rows in compact **ASCII string-grid arrays** (`string[]` of `tilesY` rows × `tilesX` columns paired with compact legend arrays) rather than verbose cell coordinate arrays.
- Use `encodeCustomLayerTilesToAscii` / `decodeCustomLayerTiles` (`src/game/constants/gridEncoding.ts`).
- Reserve `{ x, y }` coordinate lists strictly for off-grid entities, landmarks, placed units, and path waypoints.

## 3. `MapSettingsModal` & Map Game Settings (`MapGameSettings`)

Map-level rules configurable in JSON or via `MapSettingsModal` (`general` | `gameplay` | `economy` tabs):
- **World & Visuals:** `name`, `description`, `thumbSprite`, `cellSize`, `tilesX`/`tilesY`, `lane.halfWidth`, `enforceLaneBoundary`, `heroClearance`, `mirrorAxis` (`diagonal_point`, `diagonal_tl_br`, `diagonal_tr_bl`, `horizontal`, `vertical`), `fogOfWar`, `fogAutotileSetId`.
- **Camera & Physics:** `cameraMode` (`moba` | `follow` | `side_scroller`), `allowMouseMove`, `allowWasdMove`, `gravityEnabled`, `gravityStrength`, `jumpImpulse`, `gameSpeedMultiplier`.
- **Economy & Rules:** `initialMatchTime`, `initialWaveTimer`, `initialHeroGold`, `startingHeroLevel`, `passiveGoldAmount`, `passiveGoldInterval`, `shopInteractRange`, `maxHeroItems`, `recallDuration`, `respawnTimeScale`, `goldMineCaptureTime`, `goldMineCooldown`, `goldMineBonusGold`, `goldMineBonusXp`, `towerMaxHp`, `towerAd`, `towerArmor`, `towerAttackRange`.

## 4. Action Mode System (`MapData.actions`)

Maps execute declarative event-driven logic via `MapActionRule[]`:
1. Events call `engine.dispatchActionTrigger(triggerType, ctx)` with `ActionTriggerContext` (`{ unit?, killer?, team?, dt?, pathId? }`).
2. `map_start` runs at match start; `interval` & `tick` timers advance inside `update(dt)` (`actionTimerState`); `unit_spawned`, `unit_destroyed`, and `hero_respawn_ready` fire at entity lifecycle points.
3. All `conditions[]` on a matching enabled rule must pass (`every`) before `actions[]` execute sequentially.

- **Triggers (`MapTriggerType`):** `map_start`, `hero_respawn_ready`, `interval` (`initialDelay`, `seconds`), `unit_spawned` (`unitKind`, `targetRef`), `unit_destroyed` (`unitKind`, `targetRef`), `tick` (`seconds`).
- **Conditions (`MapConditionType`):** `always`, `team_is`, `unit_matches` (`unitKind`, `targetRef`), `mine_ready`, `entity_in_region` (polygon hit-test via `isPointInClosedPolygon` against a closed `MapPath`).
- **Actions (`MapActionType`):** `spawn_hero`, `spawn_minion_wave`, `follow_path`, `update_mine_conquest`, `destroy_unit`, `end_match`, `set_region_tiles` (updates `terrain` / `action_region_*` layer + `liveTileWalkability` + `rebuildMap()`), `show_message`, `grant_gold_xp`.

## 5. Custom Map Scripts (`MapData.scriptsZip`)

Maps bundle custom, non-shared genre JavaScript modules inside `MapData.scriptsZip` as a base64-encoded ZIP data URL (`"data:application/zip;base64,..."`, decoded synchronously via `src/game/mapScriptsZip.ts` and packed with `JSZip` DEFLATE in Map Editor). This keeps genre-specific code (MOBA rules/heroes/AI, Chess, Sudoku, Tetris, RTS, Card games, etc.) strictly inside the proper map JSON rather than mixed into `src/`.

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
| `onKeyDown` | `(api, key, event)` | Handle keyboard presses in `PLAYING` phase. Return `true` to consume key. |
| `onRenderWorld` | `(api, ctx, viewW, viewH)` | World-space Canvas 2D hook inside `renderGame` (after world tiles/entities, before fog/reticle). |
| `onRenderScreen` | `(api, ctx, canvasW, canvasH)` | Screen-space Canvas 2D hook above world/fog for board overlays, scores, Tetris previews, etc. |

### `api` Context & Persistence (`engine.scriptState`)
- `api.state`: Persistent JSON-serializable object (`engine.scriptState`), automatically saved/restored in `exportMatchState()` / `restoreMatchState()`.
- `api.map`: Live `MAP_DATA` reference; `api.settings`: resolved `MapGameSettings`.
- `api.engine`: Direct reference to `MobaEngine` (entities, `dealDamage`, `unitsInRadius`, `spawnBurst`, `addFloatingText`, `addKillFeed`, `endMatch`, `clampWalkable`, `setHeroPath`, `findById`, `findNearestEnemy`, `findLowestHpEnemy`, `applySlow`, `applyRoot`, `applyStun`, `knockback`, `rebuildMap`).
- `api.worldToScreen(wx, wy, viewW, viewH)`: Camera transform helper for custom rendering hooks.
- `api.constants`: `{ CELL_SIZE, WORLD_WIDTH, WORLD_HEIGHT, HERO_CONFIGS, SHOP_ITEMS, BLUE_FOUNTAIN, RED_FOUNTAIN, BLUE_FORGE_POS, RED_FORGE_POS, BLUE_TOWER_POS, RED_TOWER_POS, RECALL_DURATION, HERO_RADIUS, MINION_RADIUS }`.
- `api.sfx` & `api.dist`: Sound effects helper (`sfx`) and distance utility (`dist`).

## 6. UI Flow Schema (`/ui.JSON` & `MapData.uiFlow`)

Root `ui.JSON` defines every menu, HUD, drawer, and modal as a node (`id`, `label`, `category`, `componentName`, `phase`, `visible`, `x`, `y`, `width`, `height`, `signals[]`, `methods[]`, `params{}`, optional `elements[]` WYSIWYG DOM tree) plus directional event connections (`sourceId.signal -> targetId.method`, optional `condition`, `payloadJson`, `deferred`, `oneShot`). Edited live in **UI Mode** (both flowchart and maximized per-screen WYSIWYG DOM editor) or `Script Mode`, and executed at runtime by `uiSignalBus` + `uiDomRuntime.ts`.

---

# Part II — Game Engine & Map Editor Codebase

## 7. Directory & Module Map

```text
├── AGENTS.md                         # Mandatory workflow, UI, gamepad, and build invariants
├── documentation.md                  # Complete schema, scripting API & codebase docs (this file)
├── ui.JSON                           # Authoritative UI screen graph & signal connections
├── vite.config.ts                    # Single-file IIFE build + dev HTML middleware
├── assets/                           # moba/rts/game-sprite-collection.png/.json, background.jpg, banner & favicon
├── maps/                             # Built-in JSON maps (`mobaMap.json`, `rtsMap.json`, `emptyMap.json`)
└── src/
    ├── ARCHITECTURE.md               # Concise architecture guide + Multi-Genre Maps to Build roadmap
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
    │       ├── sample/               # Sample mode: multi-oscillator synth, spectrogram, mic/custom recording & WebM base64 codec
    │       ├── midi/                 # MIDI mode: Mario Paint sheet music editor, SNES '85 presets, sprite note icons, Web MIDI & quantization
    │       ├── ui/                   # UI mode: screen flowchart canvas, maximized WYSIWYG DOM editor & `ui.JSON` sync
    │       └── script/               # Script mode: CodeMirror IDE, file tree, map script sync, JSZip & standalone HTML
    └── game/
        ├── types.ts                  # Runtime entity interfaces, ability/item/HUD/save schemas
        ├── palette.ts                # Shared 16-bit dark fantasy color palette (`PAL`)
        ├── constants/                # MapData/MapGameSettings, ASCII tile codecs, HERO_CONFIGS, SHOP_ITEMS
        ├── mapScriptsZip.ts          # Synchronous/JSZip base64 ZIP codec (`scriptsZip`) & `resolveMapScripts`
        ├── mobaDefaultScripts.ts     # Generic `STARTER_MAP_SCRIPT_TEMPLATE` for new custom scripts
        ├── mapActions.ts             # MapActionRule schema, trigger/condition/action factories, default 6 rules
        ├── uiFlow.ts                 # UI flowchart schema backed by `/ui.JSON`, auto-layout & `UiSignalBus`
        ├── mapStorage.ts             # Built-in + localStorage map registry, strict JSON validation & migration
        ├── saveStorage.ts            # Match save persistence, export bundles, conflict diffing
        ├── engine/                   # `MobaEngine` simulation (`fog.ts`, `paths.ts`, `combat.ts`, `abilities.ts`, `actions.ts`, `scripts.ts`, `updates.ts`, `ai.ts`, `persistence.ts`, `math.ts`, `types.ts`)
        ├── pathfinding/              # `Quadtree`, `JumpPointFinder`, `VectorFlowField`, navigation grid builder
        ├── autotile.ts               # 8-neighbor bitmask -> 47-tile (3x3) slot lookup & adjacency resolution
        ├── camera.ts                 # Area-normalized viewport scaling (`getMapScale`) & screen<->world math
        ├── renderer/                 # 2D canvas world, tiles, entities, FOV fog pass & minimap renderer
        ├── atlas.ts                  # Sprite categories & atlas layout types/normalizers
        ├── sprites.ts                # Static sprite-collection sheet loader/slicer, cached data URLs, custom PNG overrides & CSS vars
        ├── sound.ts                  # `SoundFX` Web Audio synth singleton (`sfx`)
        ├── keybindings.ts            # Keyboard/gamepad bindings & user prefs (`localStorage` + migration)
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
- **10 Editor Modes:** `image` (`paint/`), `atlas` (`atlas/`), `tiles` (`tiles/`), `paths` (`path/`), `objects` (`object/`), `actions` (`actions/`), `sample` (`sample/`), `midi` (`midi/`), `ui` (`ui/`), `script` (`script/`).
- Each mode preserves its own zoom (up to `500%`) and scroll offset; middle-mouse pans everywhere; `mirrorSymmetry` mirrors along `mirrorAxis`.
- `Script Mode` mounts both workspace files and the active map's unpacked custom scripts (`map-scripts/*`) inside `ProjectZipStore`, packing/syncing edits back into `MapData.scriptsZip`, `maps/mobaMap.json`, `ui.JSON`, `.zip` exports, and standalone `index.html`.

## 9. Classes, Singletons & Entities Reference

| Class / Singleton | Location | Responsibilities & Key APIs |
| :--- | :--- | :--- |
| `MobaEngine` | `src/game/engine/` | Authoritative match simulation. Owns `jps`, `obstacles`, `floorDebris`, `laneFlowFields`, `actionTimerState`, `liveTileWalkability`, `fogGrid`, `scriptRuntime`, `scriptState`, and entity arrays. Methods: `rebuildMap()`, `update(dt)`, `dispatchActionTrigger()`, `getEffectiveStats()`, `castAbility()`, `buyItem()`, `setHeroPath()`, `exportMatchState()`, `restoreMatchState()`. |
| `MapScriptRuntime` | `src/game/engine/scripts.ts` | Unpacks `MAP_DATA.scriptsZip` (`resolveMapScripts`) and runs script hooks safely inside the match loop, exposing `api` helpers and isolating per-script exceptions. |
| `Quadtree<T>` | `src/game/pathfinding/` | Static spatial tree (`capacity=6`, `maxDepth=6`) for O(log n) radius obstacle queries. |
| `JumpPointFinder` | `src/game/pathfinding/` | Grid JPS pathfinder (`cols × rows`, `walkable: Uint8Array`) with LOS smoothing & `resolveCircleCollision()`. |
| `VectorFlowField` | `src/game/pathfinding/` | Multi-target backward-BFS vector grid per `MapPath` + `UnitLane` for O(1) unit steering. |
| `UiSignalBus` (`uiSignalBus`) | `src/game/uiFlow.ts` | Event-driven `signal`/`emit`/`connect` runtime binding `/ui.JSON` screen transitions and `App.tsx` handlers. |
| `SoundFX` (`sfx`) | `src/game/sound.ts` | Procedural Web Audio SFX (`melee`, `bow`, `spellBolt`, `skill`, `impact`, `tower`, `gold`, `levelUp`, `kill`, `victory`, `defeat`, `uiConfirm`). |
| `GamepadSimulatorController` | `src/game/gamepadSimulator.ts` | Virtual Gamepad API shim (`gamepadSimulator`). |
| `GamepadUiNavigator` | `src/game/gamepadUiNav.ts` | Priority-scoped spatial DOM focus (`options > shop > modal > screen > buyback`) (`gamepadUiNav`). |
| `SoftwareCanvas` | `src/scripts/sprite-collection/` | Zero-dependency TS software rasterizer used by `sprites:export` and `sprites:update`. |

### Entities (`src/game/types.ts`)
- **`HeroEntity`:** `id`, `heroId`, `team`, `isPlayer`, `level`, `xp`, `gold`, `kills`, `deaths`, `hp`/`maxHp`, `mana`/`maxMana`, `cooldowns`, `items[]`, `respawnTimer`, timed buffs/debuffs, `vx`/`vy`, `path`, `sightRange`. Default champion configs (`heracles`, `artemis`, `hades`, `dionysus`) live in `HERO_CONFIGS`.
- **`MinionEntity`:** `kind: 'melee' | 'ranged'`, `isSummon`, `lifeTimer`, `summonOwnerId`, `lane`, `lanePointIndex`, `laneForward`, `path`.
- **`JungleCreepEntity` & `JungleCampDef`:** Neutral units (`wolf`, `snake`, `lion`) with `homeX`/`homeY`, `aggroTargetId`, `respawnTimer`, `goldReward`, `xpReward`.
- **`TowerEntity`:** Faction structure (`team`, `lane`, `range`, `ad`, `hp`, `targetId`, `aggroHeroId`).
- **Structures & Ephemera:** `GoldMineState`, `MapBuildings`, `Obstacle`, `FloorDebris`, `Projectile`, `Trap`, `Zone`, `SlashEffect`, `Particle`, `FloatingText`, `KillFeedItem`.

## 10. Recipes for Extending the Engine & Editor

- **Add a Trigger, Condition, or Action (`MapActionRule`):** Extend types + defaults in `src/game/mapActions.ts` -> validate in `src/game/mapStorage.ts` -> add hook/handler in `src/game/engine/actions.ts` -> add fields in `src/components/mapEditor/actions/`.
- **Add a Map Setting (`MapGameSettings`):** Add field + default in `DEFAULT_MAP_SETTINGS` (`src/game/constants/mapState.ts`) -> read via `getMapSettings(MAP_DATA)` -> add control in `src/components/mapEditor/settingsModal.tsx`.
- **Add a Unit Stat or Palette Property:** Extend `MapUnitStats` (`src/game/constants/types.ts`) -> apply in `src/game/engine/combat.ts` -> expose field in `src/components/mapEditor/object/`.
- **Add a Tile Layer Option:** Extend `MapTerrainTileLayerSettings` / `CustomTileLayerDef` (`src/game/constants/types.ts`) -> validate in `mapStorage.ts` -> handle in `mapEditor/types.ts`, `tiles/`, `renderer/`, and `pathfinding/`.

## 11. Critical Checklists & Gotchas

- **Save Serialization (`exportMatchState` / `restoreMatchState`):** Never leave `Set`/`Map`/functions unserialized on entities (e.g., `Projectile.hitIds` converts `Set<string> <-> string[]`). Keep `actionTimerState`, `liveTileWalkability`, `scriptState`, `fog`, and `uid` synchronized.
- **Map Rebuild Trigger:** Any change to blocking obstacles, blocking tile layers, or paths must invoke `engine.rebuildMap()`.
- **Gamepad Navigation (`gamepadUiNav.ts`):** New modals require `data-gamepad-scope="modal"`, primary focus `[data-gamepad-default="true"]`, and cancel button `[data-gamepad-back="true"]`. Non-modal HUD overlays set `data-gamepad-ignore="true"`.
- **Pre-Finish Verification:** Run `npm run lint` and `npm run build` before concluding any edit so root `index.html` stays in sync with `src/`.
