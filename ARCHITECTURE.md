# Olympus Lane — Architecture & Implementation Guide

This document explains how **Olympus Lane** is structured and **why** key subsystems are implemented the way they are. It is written for human engineers and AI coding agents picking up the codebase.

---

## 1. Core Architectural Principles

1. **Single-File Portable Distribution (`src/` -> `index.html`)**
   - All editable source code lives under `src/` (and build scripts under `scripts/`).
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
├── ARCHITECTURE.md                  # This architectural & rationale guide
├── vite.config.ts                   # Single-file IIFE bundler + dev HTML middleware
├── scripts/
│   └── sprite-collection.ts         # Pure-TS PNG atlas exporter/importer (`sprites:export` / `sprites:update`)
└── src/
    ├── index.html                   # Vite dev/build HTML template
    ├── index.css                    # Tailwind import + pixel-art RPG CSS (9-slice borders, layout caps)
    ├── App.tsx                      # Game loop, input multiplexing, screen routing, save/load wiring
    ├── components/
    │   ├── StartMenu.tsx            # Title screen + Start / Load / Map Editor / Options
    │   ├── LoadMenu.tsx             # Saved matches list, Export All JSON, Import JSON + conflict modal
    │   ├── MapSelectMenu.tsx        # Battlefield selector + live SVG tactical preview from map.json
    │   ├── MapEditorMenu.tsx        # Raster/vector/point map editor with per-layer settings and playtest export
    │   ├── HeroSelectMenu.tsx       # Champion & difficulty picker
    │   ├── OptionsModal.tsx         # HUD, camera, FPS, audio, keyboard, and gamepad remapping/simulator
    │   ├── GameHud.tsx              # Desktop + mobile HUD, Shop drawer, Pause/Buyback/Game Over overlays
    │   └── GamepadSimulatorOverlay.tsx # Interactive on-screen gamepad tester/controller
    └── game/
        ├── types.ts                 # Shared TypeScript interfaces & save-file schema types
        ├── palette.ts               # Shared 16-bit dark-fantasy color palette (`PAL`)
        ├── map.json                 # Data-driven battlefield layout: terrain, lane, obstacles, buildings, camps
        ├── constants.ts             # Map bindings, hero stats, abilities, shop items, balance constants
        ├── camera.ts                # Area-normalized viewport scaling & screen-to-world math
        ├── pathfinding.ts           # Jump Point Search (JPS) + A* fallback + static Quadtree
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
- **`GAME_SPEED_MULTIPLIER = 0.8` (`src/game/constants.ts`):** After tuning the loop to 30 FPS and lightweight rendering, combat/unit movement felt overly frantic at `1.0`. Keeping `0.8` scales simulation `dt` cleanly without rewriting every hero's base speed or projectile velocity.
- **Two-tier loop cadence:** `gamepadUiNav.update(...)` and `pollGamepads(...)` button-edge detection run at the **top** of `requestAnimationFrame` *before* the FPS cap check (`frameInterval`). Pressed button edges are buffered in `pendingGamepadEdgeRef` until the next simulation step consumes them.
  - **Why:** At 30 FPS (~33ms per frame), quick tap presses on a gamepad could otherwise start and finish between simulation frames and be missed.

### B. Viewport Scaling & Pixel-Art Rendering (`camera.ts`, `renderer.ts`, `index.css`)
- **Area-normalized camera scale (`getMapScale`):** Uses `Math.sqrt((viewW * viewH) / (1280 * 720))` rather than fixed zoom or width-only scaling.
  - **Why:** Guarantees mobile screens, portrait/landscape aspect ratios, and 1080p/4K monitors all see an approximately equal tactical area of the lane around their hero.
- **Crisp pixel-art styling:** Canvas contexts set `imageSmoothingEnabled = false`, and HTML sprites use `.pixel-img`. CSS intentionally avoids heavy drop shadows, blur filters, and unnecessary gradients on panels/buttons so pixel edges stay sharp and browser compositing stays cheap. (HP/MP bars retain subtle gradients/opacity for readability and slower 10s smooth bar transitions.)
- **Bounded HUD containers:** Status/buff strips (such as `.hud-mobile-statuses`) and HUD boxes constrain their own widths/wrapping so dynamically appearing buffs/debuffs never push adjacent controls or resize the mobile control box.

### C. Pathfinding & Collision (`src/game/pathfinding.ts`)
- **Jump Point Search (`JumpPointFinder`) + A* fallback:** Grid-based JPS with octile heuristic dramatically prunes open-set nodes on open lane terrain, followed by line-of-sight string-pulling smoothing so units walk natural diagonal lines rather than stair-stepping. If JPS fails to reach an edge cell (e.g., unit pushed slightly inside clearance), `findPath` falls back to standard 8-direction A*.
- **Static `Quadtree<Obstacle>` + reusable buffer:** Static rocks, trees, and structures are indexed once in `MobaEngine`'s constructor. `resolveWorldCollisions` passes `this.obstacleQueryBuffer` into `quadtree.queryCircle(...)` and resets `.length = 0` each call to avoid allocating new arrays for every unit on every frame.

### D. Combat, Economy, Level-Up & Rebirth Rules (`src/game/engine.ts`)
- **Turn-rate commitment (`stepUnitWithTurn`):** Units steer toward their target heading at `turnRate` rad/s and pivot in place for sharp reversals (`> ~66°`) instead of snapping instantaneously, preventing jitter/orbiting around waypoints.
- **Tower Threat (`ad = 250`, 2x impact relative to early heroes):** Towers strongly punish unescorted dives; `MobaEngine.isPointUnsafeForAi` explicitly steers the AI hero out of untanked tower and enemy fountain ranges.
- **4-Item Cap & Shop While Dead:** Heroes are capped at `MAX_HERO_ITEMS = 4` items; clicking owned items at the bottom of the shop sells them for 50% gold. `canUseShop(hero)` returns true either near the team fountain/forge **or** while `hero.respawnTimer > 0`, letting fallen players plan builds during downtime.
- **Level-Up Healing (`levelUp`):** Instead of refilling HP to 100% (which creates unfair mid-fight health swings), leveling up multiplies `maxHp` by `1.05` and heals `10%` of the new `maxHp`, while still refilling `mana = maxMana`.
- **Unified Hero Rebirth (`respawnHeroAtFountain`):** Both natural respawn (when `respawnTimer <= 0`) and gold buyback (`buybackPlayer`) route through `respawnHeroAtFountain(h)`. It restores `hp = maxHp` **and** `mana = maxMana`, teleports to the team fountain, and clears `dash`, `recallTimer`, pathing, and all debuffs/shields so pre-death state cannot carry over. `onUnitDeath` also clears `unit.dash = null` immediately upon death so a hero killed mid-dash cannot resume dashing when revived.

### E. Gamepad Support, Virtual Simulator & Spatial UI Navigation
- **Physical + Virtual Parity (`gamepadSimulator.ts`):** Modeled after `alvaromontoro/gamepad-simulator`, the simulator wraps `navigator.getGamepads()` and dispatches real `gamepadconnected` / `gamepaddisconnected` events. The rest of the codebase simply reads `navigator.getGamepads()`.
- **D-pad Conflict Guard (`gamepadInput.ts`):** Left stick and D-pad both drive hero movement by default, *unless* a D-pad button (indices `12–15`) is explicitly bound to an action in `GamepadBindings` (`dpadBoundToAction`), preventing double-triggering.
- **DOM-Driven Spatial UI Navigation (`gamepadUiNav.ts`):** Every interactive menu, modal, drawer, and overlay declares `data-gamepad-scope="<name>"`.
  - Priority order (`SCOPE_ORDER`): `options` > `shop` > `modal` > `screen` > `buyback`. Only the highest-priority visible scope receives focus and button actions (`A`/0 = click focused element, `B`/1 = click `[data-gamepad-back="true"]`, `Start`/9 = click `[data-gamepad-start="true"]`).
  - Moving Left/Right on a focused `<input type="range">` steps its value via the native `HTMLInputElement` value setter and dispatches `input`/`change` events so React controlled sliders update properly.
  - Listening for a new key/button in `OptionsModal` sets `data-gamepad-listening="true"`, which pauses `gamepadUiNav` and adds a 220ms `suppressButtonsUntil` debounce afterward so the newly bound button doesn't immediately trigger a menu click.
  - Any floating overlay that should not steal menu focus (like `GamepadSimulatorOverlay`) marks itself with `data-gamepad-ignore="true"`.

### F. Save / Load & JSON Import Conflict Rules (`src/game/saveStorage.ts`, `src/components/LoadMenu.tsx`)
- **Snapshot Structure (`SavedMatchRecord`):** Stores lightweight summary `meta` (for fast rendering in `LoadMenu` without parsing full entity arrays) alongside full `SerializedMatchState` (`mapId`, `mapData`, difficulty, timers, `nextUid`, camera state, heroes, minions, creeps, towers, gold mines, projectiles, traps, zones, kill feed). Including `mapData` keeps edited/custom maps self-contained in exported saves, and restore applies it before rebuilding navigation.
- **Serialization Gotchas (`exportMatchState` / `restoreMatchState`):**
  - Piercing projectiles store hit entity IDs in a `Set<string>` (`hitIds`), which does not survive `JSON.stringify`. Export converts `Set` -> `string[]`, and restore rebuilds `new Set(hitIds)`.
  - `restoreMatchState` advances the engine's module-level `uid` counter past `snapshot.nextUid` and any existing minion ID suffixes so newly spawned units after loading never collide with restored IDs.
- **Import Merge Rules (`analyzeAndApplyImport`):**
  - **New `id`:** Added directly to `localStorage`.
  - **Matching `id` & newer `updatedAt`:** Automatically replaces the older local save.
  - **Matching `id` & older `updatedAt`:** Queued as an `ImportConflict`; `LoadMenu` prompts the user inside the app to choose **Keep Existing**, **Replace with Older**, or **Import as Copy**.

### G. Sprite Atlas Workflow (`scripts/sprite-collection.ts`)
- `npm run sprites:export` draws every procedural sprite into `src/assets/sprite-collection.png` + `sprite-collection.json`.
- After pixel-editing the PNG in an external editor, `npm run sprites:update` slices the PNG back out and writes base64 data URLs into `src/game/generatedSprites.ts`, which `ensureSpritesInitialized()` overlays onto the procedural cache at startup.

### H. Map Editor Layer Model (`src/components/MapEditorMenu.tsx`, `src/game/map.json`)
- Map data is ordered as pathfinding settings, fixed terrain tiles, the editable lane, obstacles, buildings, and jungle camps. Buildings hold core faction structures and landmark buildings separately from obstacle props.
- The editor selects a layer within its Tiles, Path, or Objects mode. Terrain exposes grass/stone tiles; the lane exposes path paint settings and procedural unit scatter; obstacle, building, and camp layers expose their corresponding object palette.
- Imported legacy maps using `structures` and building-like obstacle entries are normalized to the current `buildings` and `buildings.landmarks` fields before editing.

---

## 4. Checklists When Modifying the Game

- **Adding a new Modal, Overlay, or Menu:**
  - Add `data-gamepad-scope="..."` (usually `modal` or `screen`), `data-gamepad-default="true"` on the primary control, and `data-gamepad-back="true"` on the Back/Close button so joystick navigation works out of the box.
  - Ensure `App.tsx` blocks in-world hero actions when the overlay is open (`uiHandled` handles any active scope automatically!).
- **Adding Hero or Combat State:**
  - If stored on `HeroEntity`, `MinionEntity`, etc., keep it JSON-serializable (no `Set`/`Map`/functions on entities unless converted in `exportMatchState` / `restoreMatchState`).
  - Update `respawnHeroAtFountain` and `onUnitDeath` if the field represents a temporary buff, debuff, or movement lock that must clear on death/rebirth.
- **Changing `src/game/map.json`:**
  - Verify lane coordinates, tower/fountain radii, and obstacle `blocksPathfinding` flags align with `pathfinding.ts` clearance; both `MobaEngine` and `MapSelectMenu` SVG preview read directly from `MAP_DATA`.
- **Before Finishing Any Edit:**
  - Run `npm run lint` (`tsc --noEmit`) and `npm run build` so the standalone root `index.html` stays in sync with `src/`.
