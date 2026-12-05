# ⚔️ Olympus Lane

> **The gods have chosen their champions. The lane is yours to conquer.**

A 90s-inspired pixel-art, single-player MOBA set in Greek mythology. Choose a hero, battle an AI rival, capture gold mines, and push through the opposing defenses to destroy the enemy citadel.

<p align="center">
  <img src="public/assets/aistudio/new_sprite_collection_8949a8c2.png" alt="Olympus Lane pixel-art sprite collection, including the game UI and Mount Olympus diorama backdrop" width="100%">
</p>

The sprite sheet above contains the game's visual assets that are not defined in CSS, including characters, terrain, structures, icons, UI frames, and the diorama backdrop.

## 🎮 Play

**[Enter Olympus Lane](https://rafaelcastrocouto.github.io/2dmoba/)**

No installation is needed to play the hosted game. For the best experience, use a modern desktop or mobile browser.

## ✨ Features

- Four mythological champions, each with a distinct role, passive, and four abilities:
  - **Heracles** — frontline bruiser
  - **Artemis** — ranged marksman
  - **Hades** — master of the underworld
  - **Dionysus** — god of wine
- Three AI difficulty levels: Acolyte, Champion, and Titan.
- A single-lane battlefield with towers, jungle camps, and capturable gold mines.
- A tactical HUD with a minimap, hero stats, ability cooldowns, items, and status effects.
- Keyboard, mouse, and touch controls, with remappable keys and configurable options.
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

Use the Options menu to customize key bindings and gameplay settings. On touch devices, use the on-screen controls.

## 🚀 Build the singleton index.html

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

## 🏗️ Built with

- React and TypeScript
- Vite
- Tailwind CSS

## 📁 Project map

```text
src/
├── components/   Menus, options, and the in-game HUD
├── game/         Game engine, rendering, sprites, and game data
├── assets/       Project assets
├── App.tsx       Application state and game loop
└── index.html    Vite HTML entry point
```

The production build bundles the game into the root `index.html` for standalone hosting. Edit source files under `src/`; running `npm run build` regenerates the root HTML.

## 📜 License

No license is currently specified. Contact the repository owner before redistributing or reusing the game's code or assets.
