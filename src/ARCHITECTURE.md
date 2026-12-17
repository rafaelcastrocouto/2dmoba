# 2DMOBA Architecture & Roadmap Guide

High-level architectural principles and the multi-genre roadmap for **2DMOBA**.
For full module inventories, JSON schemas, Custom Map Script API specs, Action Mode recipes, and serialization checklists, see [`documentation.md`](../documentation.md). For mandatory workflow and build rules, see [`AGENTS.md`](../AGENTS.md).

---

## 1. Core Architectural Principles

1. **Clear Separation: Map Content vs. Engine & Editor Code**
   - **Map Content (`maps/*.json`, `ui.JSON`, user custom maps):** Owns worlds, terrain/props/debris/fog ASCII grids, buildings, `heroConfigs`/`shopItems`/`creepTemplates`/`minionTemplates`, unit overrides & custom units, paths/regions, declarative `actions`, custom sprites/atlases, UI screen flow, and **per-map custom JavaScript bundled as base64 ZIP (`MapData.scriptsZip`: `"data:application/zip;base64,..."`)**.
   - **Game Engine & Editor Code (`src/`):** Provides reusable 2D simulation primitives (grid JPS pathfinding, vector flow fields, spatial Quadtree, Fog of War, collisions, projectiles, zones, traps, input/gamepad routing, Canvas 2D renderer, and the 8-mode visual + IDE editor). Genre-specific mechanics (including MOBA-only rules, heroes, buffs, armor shreds, and tower/fountain AI) live strictly inside each map's `scriptsZip` bundle rather than being hardcoded into core simulation loops or `src/`.
2. **Single-File Portable Build (`src/` -> `index.html`)**
   - Editable source lives under `src/`, static artwork in `assets/`, built-in maps in `maps/`, and UI flow in `ui.JSON`.
   - `vite.config.ts` bundles JS, CSS, and assets into root `index.html` via `npm run build`. Never hand-edit root `index.html`.
3. **Decoupled Simulation vs. React UI (`MobaEngine` vs. `App.tsx`)**
   - `MobaEngine` (`src/game/engine/`) owns mutable match state and ticks independently of React.
   - `App.tsx` drives the `requestAnimationFrame` loop, routes DOM/pointer/keyboard/gamepad inputs, executes `uiSignalBus` transitions from `ui.JSON`, renders via `src/game/renderer/`, and syncs throttled `HudSnapshot` slices (`src/app/hudSnapshot.ts`) to React.
4. **Iframe, Gamepad & Layout Safety**
   - Never use `window.alert`, `window.confirm`, or `window.open`; use in-app modals.
   - All menus/modals/drawers declare `data-gamepad-scope` (`data-gamepad-default` / `data-gamepad-back`) so spatial gamepad navigation works everywhere.
   - Keep HUD panels layout-bounded (`flex` / fixed caps).

---

## 2. High-Level Flow

```text
MapData JSON (terrain, fog, paths, objects, heroConfigs, shopItems, actions, scriptsZip, customSprites)
   │
   ├──► Map Editor (`src/components/mapEditor/`)
   │      8 Modes: Image | Atlas | Tiles | Paths | Objects | Actions | UI Flow (`ui.JSON`) | Script IDE (`ProjectZipStore`)
   │      └─► Edits live map content + `map-scripts/*.js` (packed into `scriptsZip` via JSZip) -> Test / Save / Export JSON / Export Zip / Export index.html
   │
   └──► Runtime (`MobaEngine` + `MapScriptRuntime` + `renderer/` + `App.tsx`)
          ├─► `MapScriptRuntime` unpacks `MapData.scriptsZip` and runs hooks (`onMapStart`, `onUpdate`, `onRenderWorld`, `onRenderScreen`, `onGroundClick`, `onKeyDown`, combat/armor/AI hooks)
          └─► Core engine handles generic JPS/flowfields, fog of war, collisions, projectiles, zones, and state serialization
```

---

## 3. Maps to Build (Multi-Genre Roadmap)

Each entry below is designed to be authored as **self-contained map content** (map JSON + sprites/tiles + paths/objects + `actions` + custom `scriptsZip` editable in **Script Mode**) on top of the shared engine:

1. **RTS — Warcraft 2**
   - Resource harvesting (`goldMine` / lumber props), worker/combat unit spawning via `customUnits`, fog of war exploration, group command & attack-move scripts, building construction, and tech upgrades.
2. **Tower Defense — Kingdom Rush**
   - Multi-waypoint enemy waves along `MapPaths` (`VectorFlowField`), tower build plots & upgrade trees via custom `scripts` + `onGroundClick`, gold bounties, and leaked-lives win/loss conditions.
3. **MOBA — Dota vs LoL Generic Heroes**
   - *Dire/Dota roster:* Yunero, Lina, Drow, Pudge, Earthshaker vs. *LoL roster:* Vi, Heimerdinger, Jinx, Braum, Ekko.
   - Implemented through custom hero definitions, ability/passive scripts (`onCastAbility`, `onAutoAttack`, `onUnitDeath`), fountain healing, jungle camps, minion waves, shop items, and lane tower/fountain AI.
4. **Space Ship — Comet Bursters, Asteroids**
   - `onUpdate` `{ skipDefaultUpdate: true }` inertia thrust, screen-wrap physics, destructible splitting asteroids, laser projectiles, wave progression, and custom score HUD via `onRenderScreen`.
5. **War Planes — Aero Fighters**
   - Vertical scrolling / follow-camera bullet-hell shmup script, enemy formation spawners, weapon power-ups, bomb charges, and boss patterns.
6. **Dungeon Crawler — Diablo 2**
   - Fog of war dungeon crawl (`fogOfWar: true`), room triggers (`entity_in_region`), loot drops, elite mob packs, shrines, and boss encounters.
7. **Mini Race — Super Off Road**
   - Top-down arcade drift/steering physics (`onKeyDown` / `onUpdate`), closed spline track `MapPath` checkpoints, lap counters, nitro pickups, and AI racers.
8. **Dating Sim — Doki Doki**
   - Dialogue state machine stored in `engine.scriptState`, branching choices (`onKeyDown` / `onGroundClick`), relationship meters, and portrait/text-box rendering via `onRenderScreen`.
9. **Side Scroller — Mega Man**
   - Built-in `cameraMode: 'side_scroller'` + `gravityEnabled: true` + `jumpImpulse`, platform tile collision layers (`blocksPathfinding`), ladder/hazard triggers, charged shots, and boss arenas.
10. **Action Puzzle — NES Tetris**
    - Pure board grid state inside `engine.scriptState`, `onKeyDown` rotation/drop/DAS input, line-clear scoring, level speed curves, and crisp `onRenderScreen` tetromino playfield & next-piece preview.
11. **Logic — Sudoku, Chess**
    - Turn-based board state in `engine.scriptState`, `onGroundClick` / `onKeyDown` move validation, Sudoku constraint/pencil-mark helpers, Chess legal move & AI opponent evaluation, rendered directly via `onRenderWorld` / `onRenderScreen`.
12. **Snake 2D (`.io` style with AI)**
    - Smooth gridless/segment trails, food orb spawns, boost mechanics, head-to-body collision elimination, and steering AI snakes (`onTickAI` / `onUpdate`).
13. **Turn-Based RPG — Chrono Trigger, Pokemon, HOMM2**
    - Exploration triggers transitioning into ATB/turn-based battle states in `engine.scriptState`, party/creature movesets, type effectiveness, XP leveling, and battle menu rendering.
14. **Fighter Game — Mortal Kombat vs Street Fighter**
    - Side-view dual-fighter physics (`gravityEnabled`), hitbox/hurtbox frame data, directional blocking, special move inputs, super meter, round timer, and KO banners.
15. **Farming Game — Stardew Valley**
    - Interactive tile mutations (`api.engine` / custom tile grids), day/night clock, crop growth stages, watering/harvesting tools, stamina, and shipping gold economy.
16. **Life Sim — Toca Life, Avatar World**
    - Interactive sandbox rooms, draggable props/characters (`onGroundClick`), emote/outfit states, and playful object interactions.
17. **Tycoon — Sim City**
    - Tile-based zoning (residential/commercial/industrial/roads), budget & tax simulation ticks, population growth, power/service coverage, and city HUD telemetry.
18. **Survival — Don't Starve, Terraria, 99 Nights in the Forest**
    - Day/night cycle with expanding/shrinking Fog of War (`fogOfWar`), campfire fuel/light radius, resource gathering, hunger/warmth meters, crafting, and nocturnal enemy raids.
19. **Card — Hearthstone**
    - Deck/hand/board state in `engine.scriptState`, mana crystal ramp, drag/click card play & minion combat targeting (`onGroundClick`), taunt/battlecry effects, and hero HP win condition.
20. **Rhythm — Guitar Hero, Friday Night Funkin**
    - Players hit timed inputs on beat with scrolling notes on screen.
21. **Pinball — Sonic Spinball, Pinball Fantasies**
    - Classic 2D arcade pinball with basic physics simulation, flippers and nudging.
22. **Artillery Strategy — Worms**
    - Destructible terrain using explosive weapons and mobility tools.
23. **Puzzle Platformer — Lemmings**
    - Guide groups of AI creatures from an entrance hatch to an exit before time runs out.
24. **Tactical Shooter — Desert Strike**
    - Pilot a helicopter in a open environment, in multi-directional scrolling levels viewed from an isometric perspective.
25. **Billiards, Golf — Lunar Pool**
    - Stages feature non-standard table shapes, angled pockets, and obstacles along with a a traditional rectangular pool table.
26. **Arcade Block — Arkanoid, Super Breakout**
    - Block-breaker game from Atari where you use a paddle to bounce a ball into rows of bricks and clear the screen.
27. **Puzzle Grid — Minesweeper**
    - Clear a grid of hidden tiles without detonating any mines.
28. **Click Puzzle — Six Cats Under, TSMI, The Dig Full Throttle**
    - Classic point-and-click puzzle solving where the player observes and manipulates the environment with interactions and inventory icon menu
29. **Idle Clicker — Soda dungeon, Clicker heroes**
    - Loop of automated combat, loot collection, upgrades and prestige resets
30. **Action Arcade — Pacman, Devil World**
    - Clear mazes, dodge enemies, and grab power-ups
31. **Bullet Hell — Vampire survivor, Warrior next**
    - Attacks automatically while you dodge waves of monsters, collect XP gems, evolve weapons, and buy permanent upgrades between runs

## 4. todo list

### particle fx support
 
add pixelart Firefly Dust particle sprite to sprite colletion.

map editor particle support in path mode, paths and points have an emit particle toggle and a particle configuration box for changing the relevant particle parameters for point and line emission and to choose particle sprite.

map editor particle support in object mode, objects have an emit particle toggle and a box for configurating the relevant particle parameters for object emission and choose particle sprite.

map editor particle support in action mode, allow to check particle emission on or off in conditions and toggle emission as action. 

map editor particle support in screen mode, screens and screen sub elements (like buttons or panels) will have particle toggle and a box for configurating the relevant particle parameters for screens and elements and choose particle sprite. 

for our pixel art special effects, add explosions electricity and other special effects from ansimuz.itch.io sprites to collection and at game end add a small timeout before ending to show the building destruction animation.

add floating Firefly Dust particle system to main menu screen.


### share panel 


add button before test button in map editor. shows list of commits, integration with git services for source control (github gitlab) guide for github pages, publishing sites (itchio codepen) with publish guides to make easy for the user to upload and get their games bundles public accessible online.
