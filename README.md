# 🎮 [2DMOBA][1]

[![pixel-art sprite collection](assets/banner.jpg)][1]

A 90s-inspired pixel-art, open source game editor. 

Support for editing sprites, atlas, tiles, paths, units and all kinds of game mechanics, allowing the user to build MOBA, RTS, RPG, dungeon crawler, beat em up, side scroller, car racer, space ship battle, survival, farming, tycoon, cards, dating simulator or any kind of 2D game they might imagine.

No installation is needed to play the hosted game. For the best experience, use a modern desktop or mobile browser.

## ✨ Features

- Seven built-in games under `games/`: **Empty Starter** (default Editor template), **Mythic Arena MOBA**, **Crown & Crypt RTS**, **Sunlit Kingdom Pass** (Tower Defense), **Carved Oak Chess**, **Tetro** (action puzzle), and **Sunny Life** (isometric town & 6 draggable rooms).
- Built-in 11-mode **Editor** covering Image, Atlas, Frame animation, Tiles, Paths, Objects, Actions, Sample synth, MIDI sheet music, UI Flow/DOM layout, and a CodeMirror Script IDE.
- Units with customizable attributes, attacks, abilities, and per-map script-driven HUD themes, corner boxes, and holdable touch/arcade controls.
- AI difficulty levels, lane control for MOBAs and TDs, towers, minions, neutrals, and capturable gold mines.
- Keyboard, mouse, touch, and gamepad controls (including a built-in virtual gamepad simulator), with remappable keys/buttons, light/dark UI theme modes, and configurable bottom HUD scale and corner offset sliders.
- Match save/load persistence in `localStorage` with JSON export/import and standalone single-file HTML export.
- Responsive layouts for both desktop and mobile screens.

## 🕹️ Controls

| Action | Default |
| --- | --- |
| Move | Arrow keys |
| Attack / attack-move | Space |
| Abilities | Q, W, E, R |
| Base teleport | B |
| Open shop | I |
| Pause / resume | Esc |

Use the Options menu to customize key bindings, gamepad bindings, and gameplay settings. On touch devices, use the on-screen controls. **Crown & Crypt RTS** and **Sunny Life** support a joystick-controlled cursor driven by physical gamepads, the built-in virtual gamepad simulator, D-pad, or the on-screen touch joystick. From the start menu, **Random Game** jumps straight into a random playable game (excluding the **Empty Starter** editor template).

## 🚀 How to build the singleton index.html

### Requirements

- Node.js and npm

### Install and start

```bash
npm install
npm run dev
```

Vite prints the local development URL in the terminal.

## 🧰 Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server on port 3000. |
| `npm run lint` | Run the TypeScript check. |
| `npm run build` | Build the game and generate the standalone root `index.html`. |
| `npm run preview` | Preview the production build. |
| `npm run sprites:update` | Sync artist sprite collections into `games/<id>/<id>.json` and rebuild root `index.html` (supports `--from-json`, `--export-sprites`, `--no-build`). |
| `npm run version:patch` / `minor` / `major` | Bump SemVer version in `package.json` and rebuild root `index.html` (supports `node scripts/version.mjs <prerelease|x.y.z> [--no-build]`). |

## 📁 Project map

See [`documentation.md`](documentation.md) for full map-content schemas, custom scripting APIs, and codebase docs, [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md) for core architectural principles and the multi-genre roadmap, and [`AGENTS.md`](AGENTS.md) for mandatory build/workflow rules.

```text
index.html        Standalone root singleton (automatically generated)
assets/           Shared platform sprite collection (`sprite-collection`), banner, and favicon.ico
games/            Per-game folders (`empty`, `moba`, `rts`, `td`, `chess`, `tetro`, `life-sim`)
                  each containing `<id>.json` and `<id>-sprite-collection.png/.json`
scripts/game-generation/  Generic game-generation helpers & `sprites:update` CLI
src/
├── ui.json       Global shell & Editor UI screen graph and signal connections
├── components/   Menus, options, save/load, script-driven screens, 11-mode Editor, and HUD
├── app/          Engine, rendering, pathfinding, audio, gamepad, saves, UI runtime, sprites, and HUD snapshot
├── App.tsx       Application state, input routing, and game loop
└── vite_template.html  Vite HTML source template
```

The production build bundles the game into the root `index.html` for standalone hosting. Edit source files under `src/`; running `npm run build` regenerates the root HTML.

## 🎨 Artwork

![pixel-art sprite collection](games/moba/moba-sprite-collection.png)

Each game stores its own sprite sheet inside `games/<id>/<id>-sprite-collection.png/.json` for characters, terrain, structures, icons, and UI props not defined in CSS.

Sprite sheets are generated automatically in the Editor and can be edited with any external image editor or directly inside our built-in pixel-art image editor.


[1]: https://rafaelcastrocouto.github.io/2dmoba


