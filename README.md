# 🎮 [2DMOBA][1]

[![pixel-art sprite collection](assets/banner.jpg)][1]

A 90s-inspired pixel-art, open source game editor. 

Support for editing sprites, atlas, tiles, paths, units and all kinds of game mechanics, allowing the user to build MOBA, RTS, RPG, dungeon crawler, beat em up, side scroller, car racer, space ship battle, survival, farming, tycoon, cards, dating simulator or any kind of 2D game they might imagine.

No installation is needed to play the hosted game. For the best experience, use a modern desktop or mobile browser.

## ✨ Features

- Seven built-in maps spanning MOBA, RTS, Tower Defense, Chess, Tetro (action puzzle), Life Sim (isometric town & 6 draggable rooms), and a clean blank starter template (`emptyMap.json`).
- Built-in 11-mode Map Editor covering Image, Atlas, Frame animation, Tiles, Paths, Objects, Actions, Sample synth, MIDI sheet music, UI Flow/DOM layout, and a CodeMirror Script IDE.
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

Use the Options menu to customize key bindings, gamepad bindings, and gameplay settings. On touch devices, use the on-screen controls.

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
| `npm run sprites:export` | Export the sprite collection. |
| `npm run sprites:update` | Update the sprite collection. |

## 📁 Project map

See [`documentation.md`](documentation.md) for full map-content schemas, custom scripting APIs, and codebase docs, [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md) for core architectural principles and the multi-genre roadmap, and [`AGENTS.md`](AGENTS.md) for mandatory build/workflow rules.

```text
index.html        Standalone root singleton (automatically generated)
ui.JSON           Global UI screen graph and signal connections
assets/           Exported sprite collections, banner, and favicon.ico
maps/             Built-in map JSONs (mobaMap, rtsMap, tdMap, chessMap, tetroMap, lifeSimMap, emptyMap)
src/
├── components/   Menus, options, save/load, script-driven screens, 11-mode editor, and HUD
├── game/         Engine, rendering, pathfinding, audio, gamepad, saves, UI runtime, and sprites
├── scripts/      Sprite atlas export/update tooling
├── App.tsx       Application state, input routing, and game loop
└── index.html    Vite HTML entry point
```

The production build bundles the game into the root `index.html` for standalone hosting. Edit source files under `src/`; running `npm run build` regenerates the root HTML.

## 🎨 Artwork

![pixel-art sprite collection](assets/moba-sprite-collection.png)

The sprite sheet above contains the game's visual assets for the map that are not defined in CSS, including characters, terrain, structures, icons, and UI frames.

It was generated automatically in the map editor and you can edit with your favorite image editor or with our own pixel art image editor.


[1]: https://rafaelcastrocouto.github.io/2dmoba


