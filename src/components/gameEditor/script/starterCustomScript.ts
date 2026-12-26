export { cloneGameScripts } from '../../../app/gameScriptsZip';

export const STARTER_MAP_SCRIPT_TEMPLATE = `// Custom Game Script — Runs inside this game only!
// Return { skipDefaultUpdate: true } from onUpdate(api, dt) to run completely custom game genres (board games, puzzles, arcade shooters, etc.).

export function onMapStart(api) {
  api.state.score = 0;
}

export function onUpdate(api, dt) {
  // Per-frame logic
}

export function onGroundClick(api, wx, wy, button, isAttackMove) {
  // Return true to override default hero movement/attack click
  return false;
}

export function onKeyDown(api, key, event) {
  // Return true to override default key handling
  return false;
}

export function onRenderWorld(api, ctx, viewW, viewH) {
  // Draw custom board, grid, or entities in world coordinates (worldToScreen available on api)
}

export function onRenderScreen(api, ctx, canvasW, canvasH) {
  // Draw custom HUD/overlays in screen coordinates
}
`;
