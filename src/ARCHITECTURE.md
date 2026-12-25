# 2DMOBA Architecture & Roadmap Guide

High-level architectural principles and the multi-genre roadmap for **2DMOBA**.
This file is the **only** place in the repository that tracks external reference titles for the multi-genre roadmap; map JSONs, UI copy, scripts, and editor labels stay genre-neutral.
For full module inventories, JSON schemas, Custom Map Script API specs, Action Mode recipes, and serialization checklists, see [`documentation.md`](../documentation.md). For mandatory workflow and build rules, see [`AGENTS.md`](../AGENTS.md).

---

## 1. Core Architectural Principles

1. **Clear Separation: Game Content vs. Engine & Editor Code**
   - **Game Content (`games/<id>/<id>.json`, `games/<id>/*-sprite-collection.png/.json`, user custom games):** Owns worlds, terrain/props/debris/fog ASCII grids, buildings, `playerConfigs`/`shopItems`/`unitsTemplate` (creeps & minions), unit overrides & custom units, paths/regions, declarative `actions`, custom sprites/atlases, game-scoped UI screen flow, and **per-game custom JavaScript bundled as base64 ZIP (`MapData.scriptsZip`: `"data:application/zip;base64,..."`)**. All MOBA-specific data (`playerConfigs`, `shopItems`, `unitsTemplate`, scripts, and screens) lives exclusively inside `games/moba/moba.json`.
   - **Game Engine & Editor Code (`src/`, `src/ui.json`):** `src/ui.json` holds only global game-shell and Editor screens (`start_menu`, `choose_map`, `load_menu`, `save_conflict_modal`, `options_modal`, `gamepad_simulator`, `map_editor`, and editor modals). Engine code provides reusable 2D simulation primitives (grid JPS pathfinding, vector flow fields, spatial Quadtree, Fog of War, collisions, projectiles, zones, traps, input/gamepad routing, Canvas 2D renderer, and the 11-mode visual + IDE **Editor**, which defaults to **Empty Starter**).
2. **Single-File Portable Build (`src/` -> `index.html`)**
   - Editable source lives under `src/` (including `src/ui.json`), shared platform artwork in `assets/`, and built-in games with their dedicated sprite collections in `games/<id>/`.
   - `vite.config.ts` bundles JS, CSS, and assets (deduplicating identical built-in PNG atlases across `games/` and `assets/`) into root `index.html` via `npm run build`. Never hand-edit root `index.html`.
3. **Decoupled Simulation vs. React UI (`MobaEngine` vs. `App.tsx`)**
   - `MobaEngine` (`src/game/engine/`) owns mutable match state and ticks independently of React.
   - `App.tsx` drives the `requestAnimationFrame` loop, routes DOM/pointer/keyboard/gamepad inputs, executes `uiSignalBus` transitions from `src/ui.json` merged with active game `uiFlow`, renders via `src/game/renderer/`, and syncs throttled `HudSnapshot` slices (`src/app/hudSnapshot.ts`) to React.
4. **Iframe, Gamepad & Layout Safety**
   - Never use `window.alert`, `window.confirm`, or `window.open`; use in-app modals.
   - All menus/modals/drawers declare `data-gamepad-scope` (`data-gamepad-default` / `data-gamepad-back`) so spatial gamepad navigation works everywhere.
   - Keep HUD panels layout-bounded (`flex` / fixed caps).
   - Keep identical `border-width` and box-model sizing across dark and light UI themes (light mode renders crisp SVG `border-image` frames), and mark intentionally dark custom-themed panels with `data-dark-surface="true"`.
   - Anchor bottom HUD control boxes to their screen corners so Options scale (`bottomHudScale`: `0.2..3`, default `1`) and offset (`bottomHudOffset`: `-20..300px`, default `-2`) sliders resize uniformly without drifting from the corners.
5. **Sprite-First Assets & Cached Previews**
   - Avoid creating images on the fly at runtime. Store and cache reusable images, icons, backgrounds, and map thumbnails in `assets/` (sprite collections) or inside each map's sprite collection (`customSprites` / atlas).
   - Avoid generating static artwork or previews with `<canvas>` or `<svg>` during render; prefer stored sprites unless there is a specific use case (such as live gameplay rendering, interactive minimaps, or an explicit one-time editor capture/export that writes the resulting image back into the map's sprite collection).

---

## 2. High-Level Flow

```text
Game JSON (`games/<id>/<id>.json`: terrain, fog, paths, objects, playerConfigs, shopItems, unitsTemplate, actions, scriptsZip, customSprites)
   │
   ├──► Editor (`src/components/mapEditor/`, defaults to `games/empty/empty.json`)
   │      11 Modes: Image | Atlas | Frame | Tiles | Paths | Objects | Actions | Sample | MIDI | UI Flow (`src/ui.json` + game `uiFlow`) | Script IDE (`ProjectZipStore`)
   │      └─► Edits live map content + `map-scripts/*.js` (packed into `scriptsZip` via JSZip) -> Test / Save / Export JSON / Export Zip / Export index.html
   │
   └──► Runtime (`MobaEngine` + `MapScriptRuntime` + `renderer/` + `App.tsx`)
          ├─► `MapScriptRuntime` unpacks `MapData.scriptsZip` and runs hooks (`onMapStart`, `onUpdate`, `onRenderWorld`, `onRenderScreen`, `onRenderMinimap`, `onGroundClick`, `onPointerMove`, `onHudAction`, `onKeyDown`, combat/armor/AI hooks)
          └─► Core engine handles generic JPS/flowfields, fog of war, collisions, projectiles, zones, and state serialization
```

---

## 3. Maps to Build (Multi-Genre Roadmap, Progress & Implementation Analysis)

**Overall Progress:** **6 / 31** genres playable as built-in games (**5 complete**, **1 playable baseline with planned expansion**, **25 planned**), plus the clean blank starter template (`games/empty/empty.json`, **"Empty Starter"**, default game in **Editor**, launching directly into `in_game` with no hero picker, shop drawer, or buyback banner).

**Status Legend:**
- **Implemented** — Built-in game ships with its own folder (`games/<id>/`), sprite collection, UI flow, and playable `scriptsZip` loop.
- **In Progress** — Playable built-in game exists, with further roster/content expansion planned.
- **Planned** — Not yet authored as a built-in game; analysis below evaluates fit against current engine primitives and gaps.

1. **RTS — Warcraft 2** — **Status: Implemented (`games/rts/rts.json`, "Crown & Crypt RTS")** · *Complexity: High*
    - *Joystick Cursor:* Supports smooth cursor aiming via gamepad left stick, virtual gamepad simulator, D-pad stepping, and the on-screen HUD touch joystick (`api.touchMove`), rendered as a crisp color-coded screen-space pointer + reticle across select, move, build-placement, and attack-move modes.
   - *Progress:* 68×50 world (`cellSize: 64`), `fogOfWar: true`, dedicated RTS sprite collection (`games/rts/rts-sprite-collection.png/.json`) & map thumbnail, `8` custom units, `unitsTemplate`, custom `choose_faction` screen (hosted via `ScriptScreenHost.tsx`), and 5 modular scripts (`01_rts_config.js`–`05_rts_ai.js`) powering gold/lumber harvesting, base building, training queues, combat, Fog of War, and skirmish AI.
   - *Analysis:* Proves the engine can host full script-driven non-hero RTS matches via `onUpdate { skipDefaultUpdate: true }`, script HUD strips/command cards, interactive minimap panning, and selection/control-group input. Remaining polish areas are deeper multi-building pathfinding around dynamic footprints, richer formation steering, and optional multi-map RTS campaigns.

2. **Tower Defense — Kingdom Rush** — **Status: Implemented (`games/td/td.json`, "Sunlit Kingdom Pass")** · *Complexity: Medium*
   - *Progress:* 40×24 sunlit valley world (`cellSize: 40`, `1600×960` with full camera pan margins), dedicated TD sprite collection (`games/td/td-sprite-collection.png/.json`) & map thumbnail, 5-stage `choose_stage` overland map screen (hosted via `ScriptScreenHost.tsx` with responsive mobile layout and `localStorage` star progress), and 4 scripts (`01_td_data.js`–`04_td_render.js`) implementing 3 converging lanes, 5 escalating creep types (including bosses), 16 concrete build pads, 4 upgradable towers (Arrow, Cannon, Ice Mage, Barracks) with branching Tier 4 specialties, radial build/upgrade/sell picker on pads, Barracks rally points, target-priority cycling, early wave calling, 2× speed toggle, and interactive minimap.
   - *Analysis:* Cleanly decouples wave progression, radial pad interaction, and custom rendering inside `scriptsZip`, proving that `onPointerMove`, `onGroundClick`, `onHudAction`, `worldToScreen`, and `onRenderMinimap` cover mouse and touch TD loops without engine hacks. Future enhancements could add hero units on the lane, active spell cooldowns (reinforcements/meteor), and custom TD audio samples.

3. **MOBA — Dota vs LoL Generic Heroes** — **Status: In Progress (`games/moba/moba.json`, "Mythic Arena MOBA" — baseline complete)** · *Complexity: High*
   - *Progress:* Flagship 68×50 single-lane arena (`cellSize: 48`, `fogOfWar: true`), dedicated MOBA sprite collection (`games/moba/moba-sprite-collection.png/.json`), `4` mythic heroes (`playerConfigs`), `8` `shopItems`, `unitsTemplate` (`creeps` & `minions`), `6` declarative Action Mode rules, full game-scoped `choose_hero` / `shop_drawer` / `buyback_banner` / `in_game` UI flow, and 4 scripts (`moba_ai.js`, `moba_heroes.js`, `moba_rules.js`, `ui_screens.js`).
   - *Analysis:* The core MOBA loop is production-ready and serves as the reference implementation for ability casting, buffs, armor shred, turret targeting, jungle camps, buyback, and AI bots. The roadmap's expanded 10-hero roster (*Yunero, Lina, Drow, Pudge, Earthshaker* vs. *Vi, Heimerdinger, Jinx, Braum, Ekko*) has **not** yet been built; adding it requires per-hero sprite sheets, custom `onCastAbility`/`onAutoAttack`/`onUnitDeath` scripts, and multi-lane/3v3 map balancing rather than engine changes.

4. **Space Ship — Comet Bursters, Asteroids** — **Status: Planned** · *Complexity: Low*
   - *Analysis:* Ideal early custom-script map. `onUpdate { skipDefaultUpdate: true }` replaces unit movement with velocity/angular inertia and screen-wrap math; `onRenderScreen` draws crisp vector or sprite ships, splitting asteroids, lasers, and score/lives counters. `onKeyDown` handles rotate/thrust/fire cleanly; touch controls need an optional virtual D-pad/fire trigger mapping.

5. **War Planes — Aero Fighters** — **Status: Planned** · *Complexity: Medium*
   - *Analysis:* Straightforward scrolling shmup using `onUpdate { skipDefaultUpdate: true }` with fixed vertical scroll coordinates, parametric enemy wave formations, bullet arrays, power-up drops, bomb charges, and boss patterns. The renderer handles hundreds of simple projectiles easily; adding a lightweight script-side bullet pool avoids GC spikes at high wave density.

6. **Dungeon Crawler — Diablo 2** — **Status: Planned** · *Complexity: High*
   - *Analysis:* Strong fit for existing engine strengths: `fogOfWar: true`, JPS click-to-move, closed-polygon `entity_in_region` triggers, `spawnBurst`, floating damage numbers, and `playerConfigs`/`shopItems`. Main new work lives in game scripts: procedural or multi-room dungeon layout, loot rarity/affix drops, inventory/equipment drawer overrides via `uiFlow`, and boss phase AI.

7. **Mini Race — Super Off Road** — **Status: Planned** · *Complexity: Medium*
   - *Analysis:* Good fit for `MapPath` splines (closed track + ordered checkpoints) paired with arcade drift/traction physics in `onUpdate { skipDefaultUpdate: true }`. Core gaps are tire-friction/wall-bounce response against off-track tile masks and waypoint-following AI racers with rubber-banding.

8. **Dating Sim — Doki Doki** — **Status: Planned** · *Complexity: Low–Medium*
   - *Analysis:* Very lightweight simulation: dialogue graph, flags, and affection counters live cleanly in JSON-serializable `api.state`, with portrait framing and choice boxes rendered via `onRenderScreen` or custom `uiFlow` screens. Biggest effort is authoring branching story scripts, character expressions, and mood audio (`soundtrack` / MIDI presets).

9. **Side Scroller — Mega Man** — **Status: Planned** · *Complexity: Medium*
   - *Analysis:* Engine already ships `cameraMode: 'side_scroller'`, `gravityEnabled: true`, and `jumpImpulse`, plus `blocksPathfinding` tile layers. Map scripts still need tight platformer feel (coyote time, jump buffering, ladder climbing, knockback invulnerability frames, charged shots) and multi-room boss doors/health bars.

10. **Action Puzzle — NES Tetris** — **Status: Implemented (`games/tetro/tetro.json`, "Tetro")** · *Complexity: Low*
    - *Analysis:* Implemented as an editor-native `24×24` (`cellSize: 32`) matte 8-bit console game framing a `10×20` active well (`settings.physicsEnabled: false`), with a dedicated baked sprite collection (`games/tetro/tetro-sprite-collection.png` + `.json`) including `tetro-thumb`, 8 selectable block units (`customUnits`), 23 pre-placed Object Mode blocks powering Puzzle Stage 1, 14 synth `audioSamples`, and a looping 4-bar chiptune `soundtrack` editable in Sample/MIDI modes. Uses the genre-neutral `MAP_SETUP` / `choose_map_mode` setup screen supporting **Marathon**, **Sprint 40**, and **8 Puzzle stages** across selectable **Classic** and **Modern** (SRS wall kicks, 7-bag, Hold, Ghost, Hard Drop, lock delay) rulesets. The 5-module script suite (`01_tetro_config.js`–`05_tetro_setup.js`) renders gameplay blocks on canvas while driving the entire HUD through the shared DOM `GameHud.tsx` (`hudTheme` matching the setup palette, `cornerBoxes` with `INFO`/`HOLD` top-left and `BGM`/`RETRY` utility controls above `NEXT` top-right, holdable `bottomControls` responding to Options scale/offset sliders, top `Back` button, and shared Pause/Game Over modals), with DAS/ARR keyboard + gamepad + multi-touch controls, JSON-serializable save/restore, and local high-score persistence.

11. **Logic — Sudoku, Chess** — **Status: Chess Implemented (`games/chess/chess.json`) · Sudoku Planned** · *Complexity: Low (Sudoku) / Medium (Chess)*
    - *Analysis:* **Chess ("Carved Oak Chess")** is implemented as a built-in tabletop game (`12×10`, `cellSize: 64`) with `settings.physicsEnabled: false`, a dedicated carved oak & ivory sprite collection (`games/chess/chess-sprite-collection.png` + `.json`), embedded `chess-thumb` art, and a custom `choose_chess_mode` setup screen supporting **Player vs AI (Novice / Club / Master)** and **Local 2-Player**. All 12 piece types render as real `minions` with `hideHpBar: true`, smooth `190ms` cubic slide interpolation (including knight lift arcs and castling rook slides), legal move dots vs. capture corner brackets, check rings, brass coordinates, and wood-tap procedural SFX. The 4-module script suite enforces full standard rules (castling, en passant pin safety, pawn promotion picker modal, check/checkmate/stalemate, 50-move, threefold repetition, and insufficient material draws), exposes HUD `Undo` and `Back` actions, JSON-serializable save/restore, and a depth-limited alpha-beta AI (quiescence search on Master). **Sudoku** remains planned and can reuse the same board coordinate, minimal HUD, and `onGroundClick`/`onKeyDown` interaction pattern.

12. **Snake 2D (`.io` style with AI)** — **Status: Planned** · *Complexity: Low*
    - *Analysis:* Smooth polyline segment trails, orb food spawning, speed-boost length drain, and head-to-body collision checks run cleanly in `onUpdate { skipDefaultUpdate: true }` with `onRenderWorld`. AI steering snakes only need obstacle-avoidance rays and orb-seeking heuristics; spatial grid bucketing keeps collision checks fast when many snakes are active.

13. **Turn-Based RPG — Chrono Trigger, Pokemon, HOMM2** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Combines two distinct modes inside one `scriptsZip`: overworld exploration (reusing JPS/WASD movement and `entity_in_region` encounter triggers) and a scripted battle state machine (`api.state.mode = 'battle'`) rendered via `onRenderScreen` or custom `uiFlow` overlays. Party/creature data tables, status effects, elemental multipliers, and save-safe nested menus make content authoring the primary effort.

14. **Fighter Game — Mortal Kombat vs Street Fighter** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Uses `gravityEnabled` in a side-view locked arena, but requires custom frame-accurate hitbox/hurtbox collision, pushboxes, input motion buffers (quarter-circle/charge detection), blocking/chip damage, hitstop, and sprite frame animations (`frame` mode). Viable at 60 FPS with a dedicated `onUpdate` fighter state machine and custom input history ring buffer.

15. **Farming Game — Stardew Valley** — **Status: Planned** · *Complexity: Medium–High*
    - *Analysis:* Fits the ASCII tile engine well by maintaining mutable crop/soil/watered state maps in `api.state` and rendering stage sprites in `onRenderWorld`, paired with a day/season clock, stamina meter, tool hotbar (`onHudAction`), NPC schedules, and shipping-bin economy. Persistent JSON serialization (`exportMatchState`) makes multi-day saves reliable out of the box.

16. **Life Sim — Toca Life, Avatar World** — **Status: Implemented (`games/life-sim/life-sim.json`, "Sunny Life")** · *Complexity: Medium*
    - *Analysis:* Built natively with the 7-step editor pipeline (`scripts/generate-life-sim.mjs`) in classic 16-bit SNES/Genesis pixel art: dedicated baked sprite collection (`games/life-sim/life-sprite-collection.png/.json`, `132` crisp dark-outlined sprites including `life_thumb`), `8` Frame Mode keyframe animations, ASCII tile worlds, `16` registered `customUnits` + starting `proceduralObjects`, `6` Action Mode reward rules, `14` synth `audioSamples`, and a looping `118 BPM` SNES soundtrack (`Sunny Town Stroll`). Launches directly onto a parallax isometric town hub with **3 clickable buildings** and decorative mini-buildings/fountain/trees entering **6 draggable 2D interior rooms** — **House** (`Living Room`, `Bedroom`, `Bathroom`), **Bakery** (`Display Counter`, `Kitchen`), and **Pet Shop** (`Pet Spa Room` with dirty → soapy → rinsed → clean grooming loop) — with horizontal drag-to-slide room transitions (plus doorway edge-carry of items/characters), layered avatar outfits/hats/accessories, character item holding/using/sharing, oven baking timers, customer serving, touch-friendly z-ordered dragging, particle bursts, Wardrobe & Friends picker modals, shared cozy DOM HUD controls, and a full **joystick-controlled cursor** (`api.gamepadStick` / `api.gamepadMove` / `api.touchMove`) supporting building clicks, room arrows, and A-button grab/drop dragging.

17. **Tycoon — Sim City** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Tile-based zoning (R/C/I/road/power/water) maps cleanly onto ASCII/grid arrays in `api.state`, using BFS flood-fill for utility connectivity and periodic economic simulation ticks (taxes, upkeep, demand, happiness). Needs an intuitive toolbar/overlay mode in the script HUD strip (`onHudAction`) and multi-layer heatmaps rendered in `onRenderWorld`.

18. **Survival — Don't Starve, Terraria, 99 Nights in the Forest** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Leverages `fogOfWar: true` dynamically for day/night cycles and campfire light radii, plus gatherable prop tiles, crafting recipes, hunger/sanity/warmth meters, and nocturnal raids. Requires a script-managed inventory/crafting panel and world-chunk regrowth timers; high art and balancing scope.

19. **Card — Hearthstone** — **Status: Planned** · *Complexity: Medium–High*
    - *Analysis:* Completely decoupled from world physics—`api.state` holds deck, hand, board, mana crystals, and combat stack, while `onRenderScreen` (or custom `uiFlow`) renders cards, hover zooms, targeting arrows, and battlecry animations. Writing a clean effect-resolution queue and a competent heuristic AI opponent are the main technical challenges.

20. **Rhythm — Guitar Hero, Friday Night Funkin** — **Status: Planned** · *Complexity: Medium*
    - *Analysis:* Depends heavily on the existing MIDI/Sample stack (`soundtrack` songs + `sfx.startMusic()`), driving note charts from `AudioContext.currentTime` rather than raw frame `dt` so timing stays drift-free. Input judgment windows (`onKeyDown` + touch lanes), combo multipliers, and hold notes are straightforward; audio-visual latency calibration UI is the key polish item.

21. **Pinball — Sonic Spinball, Pinball Fantasies** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Current engine lacks a continuous rigid-body physics solver. Implementing believable flippers, bumpers, ramps, sloped gravity, and fast-ball anti-tunneling requires substepped circle-vs-capsule/segment collision math inside `onUpdate { skipDefaultUpdate: true }` plus tilt/nudge handling.

22. **Artillery Strategy — Worms** — **Status: Planned** · *Complexity: High*
    - *Analysis:* Signature feature is pixel-level destructible terrain—not native to the ASCII tile grid. Best implemented via a script-owned offscreen `HTMLCanvasElement` collision/visual bitmap (carving circles on explosion via `destination-out`), paired with turn timers, wind-affected ballistic arcs, and rope/jetpack mobility.

23. **Puzzle Platformer — Lemmings** — **Status: Planned** · *Complexity: Medium*
    - *Analysis:* Combines a destructible/mutable pixel-or-subtile mask with simple finite-state walkers (walk, fall, dig, bash, build stairs, block, explode) assigned via `onGroundClick` and a command-card skill bar (`onHudAction`). Existing `onRenderMinimap` and spawn/exit timers map nicely to classic level-goal counters.

24. **Tactical Shooter — Desert Strike** — **Status: Planned** · *Complexity: Medium–High*
    - *Analysis:* Multi-directional scrolling world fits `MobaEngine`'s camera panning and `fogOfWar` / minimap well, with a helicopter entity using inertia-damped movement, limited fuel/ammo, hostage winches, and destructible enemy installations. Requires custom mission-objective tracking and layered altitude shadows in `onRenderWorld`.

25. **Billiards, Golf — Lunar Pool** — **Status: Planned** · *Complexity: Medium*
    - *Analysis:* Uses a 2D elastic-collision + friction solver with substepping inside `onUpdate { skipDefaultUpdate: true }`, aim-line drag controls via `onPointerMove`/`onGroundClick`, and polygon table boundaries stored per stage in `api.state`. Adding non-rectangular tables and bumpers only requires line-segment reflection math.

26. **Arcade Block — Arkanoid, Super Breakout** — **Status: Planned** · *Complexity: Low*
    - *Analysis:* Very quick build: paddle tracking (`onPointerMove` / `onKeyDown` / touch), ball-vs-brick AABB bounces with angle control based on hit offset, falling power-ups (multiball, wide paddle, laser), and stage grid definitions inside `api.state`. Can reuse `spawnBurst` and `audioSamples` for crisp arcade feedback.

27. **Puzzle Grid — Minesweeper** — **Status: Planned** · *Complexity: Low*
    - *Analysis:* Pure grid state in `api.state` with first-click safe mine generation, BFS zero-tile flood-reveal, right-click/long-press flagging, chord-reveal, and timer/mine counters rendered in `onRenderScreen`. Great minimal benchmark for touch + mouse + gamepad grid cursor usability.

28. **Click Puzzle — Six Cats Under, TSMI, The Dig Full Throttle** — **Status: Planned** · *Complexity: Medium*
    - *Analysis:* Fits `onGroundClick` + `onPointerMove` hotspot inspection, multi-room scene backgrounds, inventory item combination logic (`onHudAction`), and branching dialog/flag state in `api.state`. Technical complexity is modest; effort goes primarily into handcrafted scene art, clear affordances, and puzzle writing.

29. **Idle Clicker — Soda dungeon, Clicker heroes** — **Status: Planned** · *Complexity: Low*
    - *Analysis:* Simple loop driven by `onUpdate` DPS ticks, tap bonuses (`onGroundClick`), upgrade cost scaling curves, enemy waves, and prestige reset multipliers persisted via `api.state` + `localStorage`. Big-number formatting and snappy `addFloatingText`/`spawnBurst` juice carry the experience.

30. **Action Arcade — Pacman, Devil World** — **Status: Planned** · *Complexity: Low–Medium*
    - *Analysis:* Maps cleanly onto an ASCII maze grid (`terrain` + wall walkability), buffered corner-turning input (`onKeyDown`), pellet/power-pellet counters, wrap-around side tunnels, and classic target-tile enemy personalities (chase, ambush, flank, random). `onRenderWorld` draws smooth interpolated movement along grid corridors.

31. **Bullet Hell — Vampire survivor, Warrior next** — **Status: Planned** · *Complexity: Medium*
    - *Analysis:* Strong match for the existing engine: infinite/large scrolling map, WASD/joystick movement, auto-firing weapon timers, XP gem drops with magnet pickup, level-up choice modal (`uiFlow` or `onRenderScreen`), and persistent meta-upgrades in `localStorage`. Needs a lightweight spatial hash grid and pooled enemy/gem arrays to sustain 200+ active enemies smoothly.

---

## 4. Engine & Editor Todo List

### Particle FX Support
- Add pixel-art Firefly Dust particle sprite to the sprite collection.
- Map editor particle support in Path mode: paths and points get an emit-particle toggle, particle parameter configuration for point/line emission, and sprite picker.
- Map editor particle support in Object mode: objects get an emit-particle toggle, parameter configuration, and sprite picker.
- Map editor particle support in Action mode: check particle emission on/off in conditions and toggle emission as an action.
- Map editor particle support in UI/Screen mode: screens and sub-elements (buttons, panels) get a particle toggle, parameter configuration, and sprite picker.
- Add explosion, electricity, and impact pixel-art VFX sprites to the collection, with a brief destruction delay before match end.
- Add a floating Firefly Dust particle system to the main menu screen.

### Share Panel
- Add a Share button before the Test button in the Editor showing commit history, source-control integration guides (GitHub/GitLab), and publishing guides for static hosts and web game portals so users can easily publish bundled games online.
