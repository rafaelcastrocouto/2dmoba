# Agent instructions

- Treat files under `src/` (and root `ui.JSON`, `maps/*.json`) as the source of truth. The root `index.html` is a generated, self-contained single-file build.
- Read [`documentation.md`](documentation.md) and [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md) before making structural changes—they document the separation between map content (`maps/*.json`, custom map scripts, `ui.JSON`) and the engine/editor codebase (`MobaEngine` vs. React HUD loop, input/gamepad navigation scopes, save-state serialization, and sprite pipeline).
- **UI & Environment Invariants:**
  - Never use `window.alert`, `window.confirm`, or `window.open`; implement confirmations as in-app modals.
  - Any new menu, modal, or drawer must declare `data-gamepad-scope` (plus `data-gamepad-default` / `data-gamepad-back` where appropriate) so spatial joystick navigation works everywhere.
  - Keep HUD containers layout-bounded (fixed/wrapped flex bounds) so dynamic buffs or text never resize sibling panels.
  - Keep any persistent entity or custom script state JSON-serializable, or explicitly convert it in `exportMatchState` / `restoreMatchState` (`src/game/engine/persistence.ts`).
- Whenever a task changes application source, assets, build configuration, or other build inputs, run `npm run build` before finishing. This regenerates the root `index.html` with the latest bundled content; do not copy code into it manually.
- Always run `npm run build` before deploying, publishing, or syncing/pushing to GitHub so the root `index.html` matches the latest source and assets.
- If the build cannot complete, report that the root `index.html` was not regenerated.
