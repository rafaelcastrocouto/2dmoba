# Agent instructions

- Treat files under `src/` as the source of truth. The root `index.html` is a generated, self-contained single-file build.
- Read `src/ARCHITECTURE.md` before making structural changes—it explains the decoupled `MobaEngine` vs. React HUD loop, input/gamepad navigation scopes, save-state serialization, and sprite pipeline.
- **UI & Environment Invariants:**
  - Never use `window.alert`, `window.confirm`, or `window.open`; implement confirmations as in-app modals.
  - Any new menu, modal, or drawer must declare `data-gamepad-scope` (plus `data-gamepad-default` / `data-gamepad-back` where appropriate) so spatial joystick navigation works everywhere.
  - Keep HUD containers layout-bounded (fixed/wrapped flex bounds) so dynamic buffs or text never resize sibling panels.
  - Keep any persistent entity state JSON-serializable, or explicitly convert it in `MobaEngine.exportMatchState` / `MobaEngine.restoreMatchState` (`src/game/engine.ts`).
- Whenever a task changes application source, assets, build configuration, or other build inputs, run `npm run build` before finishing. This regenerates the root `index.html` with the latest bundled content; do not copy code into it manually.
- If the build cannot complete, report that the root `index.html` was not regenerated.
