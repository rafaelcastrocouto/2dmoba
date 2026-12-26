import {
  extractGameUiFlow,
  isValidUiFlowGraph,
  UiFlowGraph,
  UiScreenNodeDef,
} from './uiFlow';

const MAP_SCRIPTS_FOLDER_PREFIX = 'map-scripts/';

export const MAP_UI_SCRIPT_FILENAME = 'ui_screens.js';
export const MAP_UI_SCRIPT_PATH = `${MAP_SCRIPTS_FOLDER_PREFIX}${MAP_UI_SCRIPT_FILENAME}`;

const FLOW_MARKER_START = '// @2dmoba-map-ui-flow:start';
const FLOW_MARKER_END = '// @2dmoba-map-ui-flow:end';

function materializeMapScreenWithDom(screen: UiScreenNodeDef): UiScreenNodeDef {
  const next: UiScreenNodeDef = {
    ...screen,
    scope: 'map',
  };
  if (Array.isArray(screen.elements) && screen.elements.length > 0) {
    next.elements = JSON.parse(JSON.stringify(screen.elements));
  } else if (Array.isArray(screen.elements)) {
    next.elements = [];
  } else {
    delete next.elements;
  }
  return next;
}

export function serializeGameUiFlowToScript(graph: UiFlowGraph): string {
  const mapOnly = extractGameUiFlow(graph);
  const normalized: UiFlowGraph = {
    screens: mapOnly.screens.map(materializeMapScreenWithDom),
    connections: mapOnly.connections.map((c) => ({ ...c })),
  };
  const jsonBlock = JSON.stringify(normalized, null, 2);

  return `// Map Gameplay UI Screens & Signal Handlers (${MAP_UI_SCRIPT_FILENAME})
// Auto-synced with UI Mode for map-specific gameplay screens:
//   - choose_hero, choose_faction, choose_stage, in_game, shop_drawer, buyback_banner, pause_modal, game_over_modal
// Edit classes, element order, text, or custom signal hooks below.

${FLOW_MARKER_START}
export const MAP_UI_FLOW = ${jsonBlock};
${FLOW_MARKER_END}

export function getGameUiScreens() {
  return MAP_UI_FLOW.screens;
}

export function getGameUiConnections() {
  return MAP_UI_FLOW.connections;
}

export function findGameUiScreen(screenId) {
  return MAP_UI_FLOW.screens.find((screen) => screen.id === screenId) ?? null;
}

export function onMapUiSignal(api, sourceId, signal, payload) {
  // Optional custom map script hook triggered when gameplay UI emits signals.
  if (!sourceId || !signal) return;
  if (signal === 'back_to_editor_pressed') {
    api?.log?.('Returning to Editor from ' + sourceId);
  }
}
`;
}

export function parseGameUiFlowFromScript(code: string): UiFlowGraph | null {
  if (!code || typeof code !== 'string') return null;

  const startIdx = code.indexOf(FLOW_MARKER_START);
  const endIdx = code.indexOf(FLOW_MARKER_END);
  const slice =
    startIdx >= 0 && endIdx > startIdx
      ? code.slice(startIdx + FLOW_MARKER_START.length, endIdx)
      : code;

  const assignMatch = /MAP_UI_FLOW\s*=\s*(\{[\s\S]*\})\s*;?/.exec(slice);
  if (!assignMatch) return null;

  try {
    const parsed = JSON.parse(assignMatch[1]) as unknown;
    if (!isValidUiFlowGraph(parsed)) return null;
    return extractGameUiFlow(parsed);
  } catch {
    return null;
  }
}

export function ensureMapUiScriptEntry(
  scripts: Record<string, string> | undefined,
  uiFlow: UiFlowGraph
): Record<string, string> {
  const next: Record<string, string> = { ...(scripts ?? {}) };
  if (!next[MAP_UI_SCRIPT_FILENAME]) {
    next[MAP_UI_SCRIPT_FILENAME] = serializeGameUiFlowToScript(uiFlow);
  }
  return next;
}
