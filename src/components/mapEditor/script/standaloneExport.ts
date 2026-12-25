import { DEFAULT_MAP_DATA, EMPTY_MAP_DATA, MapData } from '../../../game/constants';
import {
  DEFAULT_UI_FLOW_DATA,
  isValidUiFlowGraph,
  UiFlowGraph,
} from '../../../game/uiFlow';
import { ProjectZipStore } from './projectZipStore';

function isRunningBundledSingleFile(): boolean {
  if (typeof document === 'undefined') return false;
  const hasDevModuleEntry = Boolean(
    document.querySelector('script[type="module"][src*="/src/"]')
  );
  if (hasDevModuleEntry) return false;
  const scripts = Array.from(document.querySelectorAll('script:not([src])'));
  return scripts.some((s) => (s.textContent?.length ?? 0) > 50_000);
}

function buildCleanDocumentHtmlFromCurrentDom(): string {
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const rootEl = clone.querySelector('#root');
  if (rootEl) {
    rootEl.innerHTML = '';
  }

  clone.querySelectorAll('link[rel="manifest"]').forEach((el) => {
    const href = el.getAttribute('href') ?? '';
    if (href.startsWith('blob:')) {
      el.remove();
    }
  });

  clone.querySelectorAll('script[data-standalone-override="true"]').forEach((el) => el.remove());
  clone.querySelectorAll('style[data-standalone-override="true"]').forEach((el) => el.remove());

  return `<!doctype html>\n${clone.outerHTML}`;
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function extractTitleFromHtml(htmlText: string): string | null {
  const m = /<title>([\s\S]*?)<\/title>/i.exec(htmlText);
  return m ? m[1].trim() : null;
}

function extractMetaDescription(htmlText: string): string | null {
  const m =
    /<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(htmlText) ??
    /<meta\s+[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(htmlText);
  return m ? m[1] : null;
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildOverrideCss(editedCss: string, originalCss?: string): string {
  if (!editedCss || editedCss === originalCss) return '';
  // Strip Tailwind @import / @theme directives that browsers cannot parse raw at runtime
  const lines = editedCss.split('\n');
  const filtered: string[] = [];
  let skipAtBlock = false;
  let braceDepth = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!skipAtBlock && (trimmed.startsWith('@import ') || trimmed.startsWith('@source '))) {
      continue;
    }
    if (!skipAtBlock && (trimmed.startsWith('@theme ') || trimmed.startsWith('@theme{'))) {
      skipAtBlock = true;
      braceDepth = (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
      if (braceDepth <= 0) skipAtBlock = false;
      continue;
    }
    if (skipAtBlock) {
      braceDepth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
      if (braceDepth <= 0) skipAtBlock = false;
      continue;
    }
    filtered.push(line);
  }
  return filtered.join('\n').trim();
}

export interface StandaloneExportResult {
  html: string;
  source: 'running-bundle' | 'dev-prebuilt' | 'fallback-shell';
  appliedOverrides: string[];
}

export async function generateStandaloneIndexHtml(
  store: ProjectZipStore,
  activeEditedMap?: MapData,
  activeUiFlow?: UiFlowGraph
): Promise<StandaloneExportResult> {
  let baseHtml = '';
  let source: StandaloneExportResult['source'] = 'fallback-shell';

  if (isRunningBundledSingleFile()) {
    baseHtml = buildCleanDocumentHtmlFromCurrentDom();
    source = 'running-bundle';
  } else {
    try {
      const res = await fetch('./__standalone_index.html');
      if (res.ok) {
        const text = await res.text();
        if (text.includes('<div id="root">') && text.length > 50_000) {
          baseHtml = text;
          source = 'dev-prebuilt';
        }
      }
    } catch {
      // Fall back cleanly if dev helper endpoint is unavailable
    }

    if (!baseHtml) {
      baseHtml = buildCleanDocumentHtmlFromCurrentDom();
      source = 'fallback-shell';
    }
  }

  const appliedOverrides: string[] = [];

  // 1. Apply edited src/index.html title & description if changed
  if (store.isModified('src/index.html')) {
    const htmlSource = store.getFileContent('src/index.html');
    const customTitle = extractTitleFromHtml(htmlSource);
    const customDesc = extractMetaDescription(htmlSource);
    if (customTitle) {
      baseHtml = baseHtml.replace(
        /<title>[\s\S]*?<\/title>/i,
        `<title>${escapeHtmlText(customTitle)}</title>`
      );
      appliedOverrides.push('title');
    }
    if (customDesc !== null) {
      baseHtml = baseHtml.replace(
        /(<meta\s+[^>]*name=["']description["'][^>]*content=)["'][^"']*["']/i,
        `$1"${escapeHtmlAttribute(customDesc)}"`
      );
      appliedOverrides.push('description');
    }
  }

  // 2. Apply edited src/index.css runtime style overrides if changed
  if (store.isModified('src/index.css')) {
    const customCss = buildOverrideCss(
      store.getFileContent('src/index.css'),
      store.getBaselineContent('src/index.css')
    );
    if (customCss) {
      const safeCss = customCss.replace(/<\/(style)/gi, '<\\/$1');
      baseHtml = baseHtml.replace(
        '</head>',
        () => `  <style data-standalone-override="true">\n${safeCss}\n  </style>\n</head>`
      );
      appliedOverrides.push('src/index.css');
    }
  }

  // 3. Apply edited games/moba/moba.json, games/empty/empty.json, or active editor game override
  const mapOverrides: { defaultMap?: MapData; emptyMap?: MapData } = {};
  if (store.isModified('games/moba/moba.json')) {
    const parsed = parseJsonSafe<MapData>(store.getFileContent('games/moba/moba.json'));
    if (parsed) {
      mapOverrides.defaultMap = parsed;
      appliedOverrides.push('games/moba/moba.json');
    }
  } else if (activeEditedMap && activeEditedMap.id === DEFAULT_MAP_DATA.id) {
    mapOverrides.defaultMap = activeEditedMap;
    appliedOverrides.push('active game');
  }

  if (store.isModified('games/empty/empty.json')) {
    const parsed = parseJsonSafe<MapData>(store.getFileContent('games/empty/empty.json'));
    if (parsed) {
      mapOverrides.emptyMap = parsed;
      appliedOverrides.push('games/empty/empty.json');
    }
  } else if (activeEditedMap && activeEditedMap.id === EMPTY_MAP_DATA.id) {
    mapOverrides.emptyMap = activeEditedMap;
    appliedOverrides.push('active empty game');
  }

  let uiOverride: UiFlowGraph | null = null;
  if (store.isModified('src/ui.json')) {
    const parsedUi = parseJsonSafe<unknown>(store.getFileContent('src/ui.json'));
    if (isValidUiFlowGraph(parsedUi)) {
      uiOverride = parsedUi;
      appliedOverrides.push('src/ui.json');
    }
  } else if (
    activeUiFlow &&
    JSON.stringify(activeUiFlow) !== JSON.stringify(DEFAULT_UI_FLOW_DATA)
  ) {
    uiOverride = activeUiFlow;
    appliedOverrides.push('active src/ui.json');
  }

  const bootstrapScripts: string[] = [];
  if (mapOverrides.defaultMap || mapOverrides.emptyMap) {
    const safeJson = JSON.stringify(mapOverrides).replace(/<\/(script)/gi, '<\\/$1');
    bootstrapScripts.push(
      `<script data-standalone-override="true">window.__2DMOBA_STANDALONE_MAPS__=${safeJson};</script>`
    );
  }
  if (uiOverride) {
    const safeUiJson = JSON.stringify(uiOverride).replace(/<\/(script)/gi, '<\\/$1');
    bootstrapScripts.push(
      `<script data-standalone-override="true">window.__2DMOBA_STANDALONE_UI__=${safeUiJson};</script>`
    );
  }

  if (bootstrapScripts.length > 0) {
    const combinedBootstrap = bootstrapScripts.join('\n    ');
    if (baseHtml.includes('<div id="root">')) {
      baseHtml = baseHtml.replace('<div id="root">', () => `${combinedBootstrap}\n    <div id="root">`);
    } else {
      baseHtml = baseHtml.replace('</head>', () => `  ${combinedBootstrap}\n</head>`);
    }
  }

  return {
    html: baseHtml,
    source,
    appliedOverrides,
  };
}
