# Agent instructions

- Treat files under `src/` (including `src/ui.json`) and `games/<id>/` (`<id>.json` and `<id>-sprite-collection.png/.json`) as the source of truth. The root `index.html` is a generated, self-contained single-file build.
- Read [`documentation.md`](documentation.md) and [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md) before making structural changes—they document the separation between game content (`games/<id>/<id>.json`, custom game scripts, `src/ui.json`) and the engine/editor codebase (`Engine` vs. React HUD loop, input/gamepad navigation scopes, save-state serialization, and sprite pipeline).
- **UI & Environment Invariants:**
  - Never use `window.alert`, `window.confirm`, or `window.open`; implement confirmations as in-app modals.
  - Any new menu, modal, or drawer must declare `data-gamepad-scope` (plus `data-gamepad-default` / `data-gamepad-back` where appropriate) so spatial joystick navigation works everywhere.
  - Keep HUD containers layout-bounded (fixed/wrapped flex bounds) so dynamic buffs or text never resize sibling panels.
  - Keep any persistent entity or custom script state JSON-serializable, or explicitly convert it in `exportMatchState` / `restoreMatchState` (`src/app/engine/persistence.ts`).
- Whenever a task changes application source, assets, build configuration, or other build inputs, run `npm run build` before finishing. This regenerates the root `index.html` with the latest bundled content; do not copy code into it manually.
- Always run `npm run build` before deploying, publishing, or syncing/pushing to GitHub so the root `index.html` matches the latest source and assets.
- **Build Outputs & Naming:**
  - The root `index.html` is the **only** `index.html` in the repository (the generated, self-contained single-file build served by GitHub Pages and standalone downloads). Do not create other `index.html` files or edit root `index.html` directly.
  - `src/vite_template.html` is the Vite HTML source template used by both `npm run dev` and `npm run build`.
  - `npm run build` (`vite build`) runs `singleFileBuildPlugin` in `vite.config.ts`, inlines JS/CSS/assets (deduplicating identical `*-sprite-collection.png` files), writes the output to `build/build.html` (gitignored `build/` folder, never `dist/`) and updates the root `index.html`.
  - `npm run lint` (`tsc --noEmit`) only performs TypeScript type-checking; it does **not** compile or regenerate root `index.html`.
  - The dev server (`npm run dev` / `vite`) and platform compile checks serve `src/vite_template.html` dynamically without updating root `index.html`—so always run `npm run build` after each set of changes before committing or syncing to GitHub.
- **Semantic Versioning:**
  - `package.json` `"version"` is the single source of truth (`MAJOR.MINOR.PATCH`, injected at build time as `__APP_VERSION__` and `<meta name="app-version">`, and shown in the Start Menu).
  - Bump with `npm run version:patch`, `npm run version:minor`, or `npm run version:major` (or `node scripts/version.mjs <prerelease|x.y.z> [--no-build]`). Each bump updates `package.json` and runs `npm run build` to regenerate root `index.html`; record notable changes in `CHANGELOG.md`.
- If the build cannot complete, report that the root `index.html` was not regenerated.

## Game Creation Steps (Editor Pipeline)

Follow the game editor workflow when building a new game:
1. **Create Sprites** — Craft cohesive, outline-crisp sprites plus a dedicated game thumbnail (`thumbSprite`). **Avoid creating images with canvas draw functions**; reuse existing sprites from `assets/` / game collections or generate artwork with AI image generators first, and only use procedural script rasterizers (`scripts/game-generation/pixel-canvas.mjs`) as a last resort.
2. **Create Atlas** — Pack sprites into a dedicated `games/<id>/<id>-sprite-collection.png/.json` sheet and embed `atlasImageDataUrl` + `atlasLayout` inside `games/<id>/<id>.json`. Use `npm run sprites:update` to sync artist-updated sprite sheets into game JSONs and root `index.html` (or `--from-json` / `--export-sprites` to export Editor-edited images).
3. **Frames to Animate Sprites** — Define keyframe animation tracks (`frameAnimations`) for idle bounces, blinks, interactions, and FX.
4. **Use Tiles to Build World** — Author ground, walls, roads, and room floors using compact ASCII `terrain`/`props`/`debris` grids and `customLayers`.
5. **Place Objects (Draggable / Interactive)** — Register units/props in `customUnits` and place starting entities in `proceduralObjects` with touch-friendly hit targets and z-ordering.
6. **Actions for Rewards** — Wire declarative `MapData.actions` rules for coins, stars, hearts, unlocks, and feedback messages.
7. **Audio and Music** — Populate editable `audioSamples` (synth SFX) and looping `soundtrack` songs (MIDI mode) matching the game's mood.

## Art Direction

- **Classic 16-bit Retro Pixel Art:** Inspired by the golden era of the SNES and Sega Genesis.
- **16-Bit Nostalgia & Color Depth:** Minimalist pixel sprites with 32-bit-inspired richness, carefully curated color palettes, smooth shading, and subtle dithering typical of mid-1990s console games.
- **High Readability & Strong Silhouettes:** Characters, creatures, buildings, and interactive props must have crisp dark outlines (or strong contrast against backgrounds) and clear silhouettes so gameplay elements pop against detailed environments.
- **Multi-Layered Parallax Backgrounds:** Deep atmospheric depth—most environments feature layered parallax (distant skies, mountains/hills, mist/clouds, mid-ground structures, and foreground silhouettes).
- **Fluid Frame-by-Frame Animation:** Expressive, snappy keyframe animations with lively bounce and squash-and-stretch.
- **Vibrant Cartoony Vibe:** Cheerful, bouncy, and kawaii.
