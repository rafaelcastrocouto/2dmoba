# Architecture & Implementation Guide

This document explains how **2DMOBA** is structured and **why** key subsystems are implemented the way they are. It is written for human engineers and AI coding agents picking up the codebase.

---

## 1. Core Architectural Principles

1. **Single-File Portable Distribution (`src/` -> `index.html`)**
   - All editable source code and tooling scripts live under `src/` (with exported assets in `assets/`).
   - `vite.config.ts` uses `singleFileBuildPlugin` + `format: 'iife'` to inline all bundled JS, CSS, and data-URL assets into a self-contained root `index.html` and `dist/index.html`.
   - **Why:** The game can be hosted on static pages (like GitHub Pages) or opened standalone without asset path issues or external runtime fetches.
   - **Rule:** Never hand-edit root `index.html`. Always edit files in `src/` and run `npm run build` to regenerate it.

2. **Decoupled Simulation vs. React UI (`MobaEngine` vs. `App.tsx`)**
   - The entire match state and combat simulation live inside `MobaEngine` (`src/game/engine.ts`), a plain TypeScript class that mutates entities in place and knows nothing about React.
   - `App.tsx` owns the `requestAnimationFrame` loop, bridges DOM/hardware inputs into `MobaEngine`, calls `renderGame` / `renderMinimap`, and periodically pushes an immutable `HudSnapshot` into React (`hudSyncAccum >= 0.08s`).
   - **Why:** Re-rendering React on every tick for particles, projectiles, and minion positions would tank frame times. Keeping `MobaEngine` plain TypeScript also makes full-match JSON serialization (`exportMatchState` / `restoreMatchState`) straightforward.

3. **Zero External Runtime Asset Dependencies**
   - Visual sprites and 9-slice RPG UI textures are generated procedurally onto offscreen canvases (`src/game/sprites.ts` and `sprite*.ts`), optionally overlaid by `src/game/generatedSprites.ts`.
   - Sound effects are synthesized in real time using the Web Audio API (`src/game/sound.ts`).
   - **Why:** Instant startup, deterministic pixel-art aesthetic, and single-file bundling without managing dozens of network requests.

4. **Iframe & Embedded Environment Safety**
   - Never call `window.alert`, `window.confirm`, or `window.open`. All confirmations (such as import save conflict prompts) use in-app React modals (`LoadMenu.tsx`), and context menus are suppressed globally so right-click movement works cleanly.

---

## 2. Directory & Module Map

```text
├── AGENTS.md                        # Mandatory build & workflow rules for AI agents
├── vite.config.ts                   # Single-file IIFE bundler + dev HTML middleware
├── assets/                          # Exported sprite atlas (`sprite-collection.png/.json`) & `favicon.ico`
├── maps/                            # Built-in JSON battlefields (`map.json`, `emptyMap.json`)
└── src/
    ├── ARCHITECTURE.md              # This architectural & rationale guide
    ├── scripts/
    │   └── sprite-collection.ts     # Pure-TS PNG atlas exporter/importer (`sprites:export` / `sprites:update`)
    ├── index.html                   # Vite dev/build HTML template
    ├── index.css                    # Tailwind import + pixel-art RPG CSS (9-slice borders, layout caps)
    ├── App.tsx                      # Game loop, input multiplexing, screen routing, save/load wiring
    ├── components/
    │   ├── StartMenu.tsx            # Title screen + Start / Load / Map Editor / Options
    │   ├── LoadMenu.tsx             # Saved matches list, Export All JSON, Import JSON + conflict modal
    │   ├── MapSelectMenu.tsx        # Battlefield selector + live SVG tactical preview from map.json
    │   ├── mapEditor/
    │   │   └── MapEditorMenu.tsx    # Raster/vector/point map editor with per-layer settings and playtest export
    │   ├── HeroSelectMenu.tsx       # Champion & difficulty picker
    │   ├── OptionsModal.tsx         # HUD, camera, FPS, audio, keyboard, and gamepad remapping/simulator
    │   ├── GameHud.tsx              # Desktop + mobile HUD, Shop drawer, Pause/Buyback/Game Over overlays
    │   └── GamepadSimulatorOverlay.tsx # Interactive on-screen gamepad tester/controller
    └── game/
        ├── types.ts                 # Shared TypeScript interfaces & save-file schema types
        ├── palette.ts               # Shared 16-bit dark-fantasy color palette (`PAL`)
        ├── constants.ts             # Map bindings, hero stats, abilities, shop items, balance constants
        ├── camera.ts                # Area-normalized viewport scaling & screen-to-world math
        ├── pathfinding.ts           # Jump Point Search (JPS), lane Vector Flow Fields + cached static Quadtree
        ├── engine.ts                # Core MOBA simulation, AI logic, combat, shop, respawn, save/restore
        ├── renderer.ts              # 2D canvas world & minimap renderer (`imageSmoothingEnabled = false`)
        ├── sprites.ts               # Procedural sprite bootstrap, cache, generated overlay, CSS var injection
        ├── spriteBuildings.ts       # Fountains, forges, towers, gold mines, shrine/plaza art
        ├── spriteUnits.ts           # 4-frame idle/walk/attack hero, minion, and jungle creep sprites
        ├── spritePortraits.ts       # 64x64 hero portraits
        ├── spriteIcons.ts           # 32x32 ability & shop item icons
        ├── generatedSprites.ts      # Auto-generated base64 overrides produced by `npm run sprites:update`
        ├── sound.ts                 # Procedural Web Audio synthesizer (`sfx`)
        ├── keybindings.ts           # Keyboard/gamepad bindings & user option prefs (`localStorage` + migration)
        ├── gamepadInput.ts          # HTML5 Gamepad API polling, radial deadzone, menu navigation direction
        ├── gamepadSimulator.ts      # Virtual Gamepad API shim (`navigator.getGamepads` + events)
        ├── gamepadUiNav.ts          # Spatial focus & button-edge UI navigation across all menus/modals
        └── saveStorage.ts           # Save persistence, JSON export bundle, schema validation, conflict merge
```

---

## 3. Key Implementation Decisions ("Why It Works This Way")

### A. Game Loop, FPS Cap & Input Polling (`src/App.tsx`)
- **Default 30 FPS cap (`maxFps: 30`, `vsync: false`):** Intentionally lowers CPU/GPU usage and keeps pixel-art motion crisp and legible on lower-powered devices and mobile browsers. Users can adjust FPS or enable VSync in Options.
- **Two-tier loop cadence:** `gamepadUiNav.update(...)` and `pollGamepads(...)` button-edge detection run at the **top** of `requestAnimationFrame` *before* the FPS cap check (`frameInterval`). Pressed button edges are buffered in `pendingGamepadEdgeRef` until the next simulation step consumes them.
  - **Why:** At 30 FPS (~33ms per frame), quick tap presses on a gamepad could otherwise start and finish between simulation frames and be missed.

### B. Viewport Scaling & Pixel-Art Rendering (`camera.ts`, `renderer.ts`, `index.css`)
- **Area-normalized camera scale (`getMapScale`):** Uses `Math.sqrt((viewW * viewH) / (1280 * 720))` rather than fixed zoom or width-only scaling.
  - **Why:** Guarantees mobile screens, portrait/landscape aspect ratios, and 1080p/4K monitors all see an approximately equal tactical area of the lane around their hero.
- **Crisp pixel-art styling:** Canvas contexts set `imageSmoothingEnabled = false`, and HTML sprites use `.pixel-img`. CSS intentionally avoids heavy drop shadows, blur filters, and unnecessary gradients on panels/buttons so pixel edges stay sharp and browser compositing stays cheap.
- **Bounded HUD containers:** Status/buff strips (such as `.hud-mobile-statuses`) and HUD boxes constrain their own widths/wrapping so dynamically appearing buffs/debuffs never push adjacent controls or resize the mobile control box.

### C. Pathfinding & Collision (`src/game/pathfinding.ts`)
- **Jump Point Search (`JumpPointFinder`):** Modeled after `qiao/PathFinding.js` github repository Grid-based JPS with octile heuristic dramatically prunes open-set nodes on open lane terrain for heroes, followed by line-of-sight string-pulling smoothing so units walk natural diagonal lines rather than stair-stepping.
- **Lane Vector Flow Fields (`VectorFlowField`):** On map load/rebuild before match start, `buildLaneFlowFields` runs one backward BFS pass from each point of every lane path in `MAP_DATA` and caches a per-cell directional vector field (`dirX`, `dirY`). Lane minions steer in O(1) per frame from the cached field instead of computing per-minion paths to lane objectives.
- **Rectangular static grid collision & circular unit collision (`JumpPointFinder.resolveCircleCollision`, `MobaEngine.resolveUnitCollisions`):** Static props, landmarks, buildings, and lane boundaries are stamped directly as rectangular blocked tiles on `jps.grid`. `resolveWorldCollisions` resolves each moving circular unit against the rectangular blocked cells of `jps.grid` (separating flat tile faces before convex corners so units glide smoothly along multi-tile walls without seam snagging), while `resolveUnitCollisions` keeps circular collision exclusively for moving units (heroes, minions, creeps).

### D. Gamepad Support, Virtual Simulator & Spatial UI Navigation
- **Physical + Virtual Parity (`gamepadSimulator.ts`):** Modeled after `alvaromontoro/gamepad-simulator` github repository, the simulator wraps `navigator.getGamepads()` and dispatches real `gamepadconnected` / `gamepaddisconnected` events. The rest of the codebase simply reads `navigator.getGamepads()`.
- **D-pad Conflict Guard (`gamepadInput.ts`):** Left stick and D-pad both drive hero movement by default, *unless* a D-pad button (indices `12–15`) is explicitly bound to an action in `GamepadBindings` (`dpadBoundToAction`), preventing double-triggering.
- **DOM-Driven Spatial UI Navigation (`gamepadUiNav.ts`):** Every interactive menu, modal, drawer, and overlay declares `data-gamepad-scope="<name>"`.
  - Priority order (`SCOPE_ORDER`): `options` > `shop` > `modal` > `screen` > `buyback`. Only the highest-priority visible scope receives focus and button actions (`A`/0 = click focused element, `B`/1 = click `[data-gamepad-back="true"]`, `Start`/9 = click `[data-gamepad-start="true"]`).
  - Moving Left/Right on a focused `<input type="range">` steps its value via the native `HTMLInputElement` value setter and dispatches `input`/`change` events so React controlled sliders update properly.
  - Listening for a new key/button in `OptionsModal` sets `data-gamepad-listening="true"`, which pauses `gamepadUiNav` and adds a 220ms `suppressButtonsUntil` debounce afterward so the newly bound button doesn't immediately trigger a menu click.
  - Any floating overlay that should not steal menu focus (like `GamepadSimulatorOverlay`) marks itself with `data-gamepad-ignore="true"`.

### E. Save / Load & JSON Import Conflict Rules (`src/game/saveStorage.ts`, `src/components/LoadMenu.tsx`)
- **Snapshot Structure (`SavedMatchRecord`):** Stores lightweight summary `meta` (for fast rendering in `LoadMenu` without parsing full entity arrays) alongside full `SerializedMatchState` (`mapId`, `mapData`, difficulty, timers, `nextUid`, camera state, heroes, minions, creeps, towers, gold mines, projectiles, traps, zones, kill feed). Including `mapData` keeps edited/custom maps self-contained in exported saves, and restore applies it before rebuilding navigation.
- **Serialization Gotchas (`exportMatchState` / `restoreMatchState`):**
  - Piercing projectiles store hit entity IDs in a `Set<string>` (`hitIds`), which does not survive `JSON.stringify`. Export converts `Set` -> `string[]`, and restore rebuilds `new Set(hitIds)`.
  - `restoreMatchState` advances the engine's module-level `uid` counter past `snapshot.nextUid` and any existing minion ID suffixes so newly spawned units after loading never collide with restored IDs.
- **Import Merge Rules (`analyzeAndApplyImport`):**
  - **New `id`:** Added directly to `localStorage`.
  - **Matching `id` & newer `updatedAt`:** Automatically replaces the older local save.
  - **Matching `id` & older `updatedAt`:** Queued as an `ImportConflict`; `LoadMenu` prompts the user inside the app to choose **Keep Existing**, **Replace with Older**, or **Import as Copy**.

### F. Sprite Atlas Workflow (`src/scripts/sprite-collection.ts`)
- `npm run sprites:export` draws every procedural sprite into `assets/sprite-collection.png` + `assets/sprite-collection.json` (and `assets/favicon.ico`).
- After pixel-editing the PNG in an external editor, `npm run sprites:update` slices the PNG back out and writes base64 data URLs into `src/game/generatedSprites.ts`, which `ensureSpritesInitialized()` overlays onto the procedural cache at startup.
- The Map Editor Image Editor can save per-map sprite overrides as PNG data URLs in `MapData.customSprites`; the runtime renderer uses these overrides for that map, and the editor can export the complete sprite atlas.

### G. Map Editor Layer Model (`src/components/mapEditor/MapEditorMenu.tsx`, `maps/map.json`)
- Map data is ordered as pathfinding settings, fixed terrain tiles, the editable lane, obstacles, buildings, and jungle camps. Buildings hold core faction structures and landmark buildings separately from obstacle props.
- The editor has Image, Atlas, Tiles, Paths, Object, and Actions modes. Terrain is split into Grass and Lane layers plus custom layers; each terrain layer has independent procedural settings and tile variants, while Paths, Object, and Actions expose their corresponding editable layers, rules, and palettes.
- **ASCII Tile-Grid Data Convention:** Whenever possible, bundle map tile-aligned grid data (terrain, props, floor debris, and custom tile layers via `.`/`#` rows alongside legend mappings) in compact ASCII string-grid arrays (`string[]` of `tilesY` rows × `tilesX` columns) rather than verbose cell-by-cell coordinate lists. Reserve explicit `{ x, y }` coordinate objects only for entities and geometry that require arbitrary pixel/sub-tile coordinates (placed units, landmarks, path waypoints, and free-form objects).

---

## 4. Checklists When Modifying the Game

- **Adding a new Modal, Overlay, or Menu:**
  - Add `data-gamepad-scope="..."` (usually `modal` or `screen`), `data-gamepad-default="true"` on the primary control, and `data-gamepad-back="true"` on the Back/Close button so joystick navigation works out of the box.
  - Ensure `App.tsx` blocks in-world hero actions when the overlay is open (`uiHandled` handles any active scope automatically!).
- **Adding Hero or Combat State:**
  - If stored on `HeroEntity`, `MinionEntity`, etc., keep it JSON-serializable (no `Set`/`Map`/functions on entities unless converted in `exportMatchState` / `restoreMatchState`).
  - Update `respawnHeroAtFountain` and `onUnitDeath` if the field represents a temporary buff, debuff, or movement lock that must clear on death/rebirth.
- **Changing `maps/map.json`:**
  - Verify lane coordinates, tower/fountain radii, and obstacle `blocksPathfinding` flags align with `pathfinding.ts` clearance; both `MobaEngine` and `MapSelectMenu` SVG preview read directly from `MAP_DATA`.
- **Before Finishing Any Edit:**
  - Run `npm run lint` (`tsc --noEmit`) and `npm run build` so the standalone root `index.html` stays in sync with `src/`.
