# 2DMOBA 

Template for open source in browser MOBA and RTS games.

A 90s-inspired pixel-art, single-player MOBA open source template. 
Choose a hero, battle an AI rival, capture gold mines, and push through the opposing defenses to destroy the enemy towers.

## 🎮 Play

**[Play 2dmoba!][1]**

No installation is needed to play the hosted game. For the best experience, use a modern desktop or mobile browser.

## 🎨 Artwork

![pixel-art sprite collection](assets/sprite-collection.png)

The sprite sheet above contains the game's visual assets that are not defined in CSS, including characters, terrain, structures, icons, and UI frames.

## ✨ Features

- Heroes with a distinct attributes, attacks and abilities:
- Three AI difficulty levels: Acolyte, Champion, and Titan.
- A single-lane battlefield with towers, jungle camps, and capturable gold mines.
- A tactical HUD with a minimap, hero stats, ability cooldowns, items, and status effects.
- Keyboard, mouse, touch, and gamepad controls (including a built-in virtual gamepad simulator), with remappable keys/buttons and configurable options.
- Match save/load persistence in `localStorage` with JSON export/import.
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

See [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md) for a deep dive into the engine, rendering, gamepad UI navigation, sprite pipeline, and save-state design, and [`AGENTS.md`](AGENTS.md) for mandatory build/workflow rules.

```text
index.html        Standalone root singleton (automatically generated)
assets/           Exported sprite atlas assets and favicon.ico
maps/             Built-in map JSON definitions (map.json and emptyMap.json)
src/
├── components/   Menus, options, save/load screen, map editor, and the in-game HUD
├── game/         Game engine, rendering, pathfinding, gamepad, saves, and sprites
├── scripts/      Sprite atlas export/update tooling
├── App.tsx       Application state, input routing, and game loop
└── index.html    Vite HTML entry point
```

The production build bundles the game into the root `index.html` for standalone hosting. Edit source files under `src/`; running `npm run build` regenerates the root HTML.

## 📜 License

No license is currently specified. Contact the repository owner before redistributing or reusing the game's code or assets.


[1]: https://rafaelcastrocouto.github.io/2dmoba
