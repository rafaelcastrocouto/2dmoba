import JSZip from 'jszip';
import { BUILT_IN_GAME_FILES } from '../../../app/constants/gameState';

const RAW_PROJECT_FILES = import.meta.glob<string>(
  [
    '/src/**/*.{ts,tsx,css,html,md,json}',
    '/assets/sprite-collection.json',
    '/assets/particle-sprites.json',
    '/games/*/*-sprite-collection.json',
    '/package.json',
    '/tsconfig.json',
    '/vite.config.ts',
    '/metadata.json',
    '/AGENTS.md',
    '/README.md',
    '/LICENSE',
  ],
  { eager: true, query: '?raw', import: 'default' }
);

const BINARY_ASSET_URLS = import.meta.glob<string>(
  [
    '/assets/*.{png,jpg,jpeg,webp,ico,svg}',
    '/games/*/*.{png,jpg,jpeg,webp,ico,svg}',
  ],
  { eager: true, import: 'default' }
);

export interface ScriptTreeFolderNode {
  kind: 'folder';
  name: string;
  path: string;
  children: ScriptTreeNode[];
}

export interface ScriptTreeFileNode {
  kind: 'file';
  name: string;
  path: string;
}

export type ScriptTreeNode = ScriptTreeFolderNode | ScriptTreeFileNode;

export function normalizeProjectPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
    .trim();
}

export function getFileExtension(path: string): string {
  const base = path.split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot === -1 ? '' : base.slice(dot + 1).toLowerCase();
}

export function getFileLanguageLabel(path: string): string {
  const ext = getFileExtension(path);
  switch (ext) {
    case 'ts':
      return 'TypeScript';
    case 'tsx':
      return 'TSX / React';
    case 'js':
    case 'mjs':
    case 'cjs':
      return 'JavaScript';
    case 'jsx':
      return 'JSX';
    case 'json':
      return 'JSON';
    case 'css':
      return 'CSS';
    case 'html':
    case 'htm':
      return 'HTML';
    case 'md':
      return 'Markdown';
    default:
      return 'Plain Text';
  }
}

export function buildProjectFileTree(paths: Iterable<string>): ScriptTreeNode[] {
  interface MutableFolder {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: ScriptTreeFileNode[];
  }

  const root: MutableFolder = {
    name: '',
    path: '',
    folders: new Map(),
    files: [],
  };

  for (const raw of paths) {
    const clean = normalizeProjectPath(raw);
    if (!clean) continue;
    const parts = clean.split('/').filter(Boolean);
    if (parts.length === 0) continue;

    let cursor = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      const folderPath = cursor.path ? `${cursor.path}/${seg}` : seg;
      let child = cursor.folders.get(seg);
      if (!child) {
        child = { name: seg, path: folderPath, folders: new Map(), files: [] };
        cursor.folders.set(seg, child);
      }
      cursor = child;
    }

    const fileName = parts[parts.length - 1];
    cursor.files.push({
      kind: 'file',
      name: fileName,
      path: clean,
    });
  }

  const sortTree = (folder: MutableFolder): ScriptTreeNode[] => {
    const folderNodes: ScriptTreeFolderNode[] = Array.from(folder.folders.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((sub) => ({
        kind: 'folder',
        name: sub.name,
        path: sub.path,
        children: sortTree(sub),
      }));
    const fileNodes = [...folder.files].sort((a, b) => a.name.localeCompare(b.name));
    return [...folderNodes, ...fileNodes];
  };

  return sortTree(root);
}

const BINARY_EXT_RE = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|mp3|ogg|wav|bin)$/i;
export const MAP_SCRIPTS_FOLDER_PREFIX = 'map-scripts/';

export class ProjectZipStore {
  public zip: JSZip;
  private textFiles: Map<string, string>;
  private baselineTexts: Map<string, string>;
  private binaryPaths: Set<string>;

  constructor() {
    this.zip = new JSZip();
    this.textFiles = new Map();
    this.baselineTexts = new Map();
    this.binaryPaths = new Set();

    for (const [globPath, content] of Object.entries(RAW_PROJECT_FILES)) {
      const clean = normalizeProjectPath(globPath);
      if (!clean || typeof content !== 'string') continue;
      this.zip.file(clean, content);
      this.textFiles.set(clean, content);
      this.baselineTexts.set(clean, content);
    }

    // Reuse already-imported built-in games instead of bundling a second ?raw copy of games/*/*.json
    for (const [gamePath, gameData] of Object.entries(BUILT_IN_GAME_FILES)) {
      const clean = normalizeProjectPath(gamePath);
      if (!clean) continue;
      const content = JSON.stringify(gameData, null, 2);
      this.zip.file(clean, content);
      this.textFiles.set(clean, content);
      this.baselineTexts.set(clean, content);
    }

    for (const globPath of Object.keys(BINARY_ASSET_URLS)) {
      const clean = normalizeProjectPath(globPath);
      if (clean) {
        this.binaryPaths.add(clean);
      }
    }
  }

  public getEditablePaths(): string[] {
    return Array.from(this.textFiles.keys()).sort((a, b) => a.localeCompare(b));
  }

  public getBinaryAssetPaths(): string[] {
    return Array.from(this.binaryPaths).sort((a, b) => a.localeCompare(b));
  }

  public hasFile(path: string): boolean {
    return this.textFiles.has(normalizeProjectPath(path));
  }

  public getFileContent(path: string): string {
    return this.textFiles.get(normalizeProjectPath(path)) ?? '';
  }

  public getBaselineContent(path: string): string | undefined {
    return this.baselineTexts.get(normalizeProjectPath(path));
  }

  public isModified(path: string): boolean {
    const clean = normalizeProjectPath(path);
    const current = this.textFiles.get(clean);
    if (current === undefined) return false;
    const baseline = this.baselineTexts.get(clean);
    return baseline === undefined || current !== baseline;
  }

  public getModifiedPaths(): string[] {
    return this.getEditablePaths().filter((p) => this.isModified(p));
  }

  public writeFile(path: string, content: string): string {
    const clean = normalizeProjectPath(path);
    if (!clean) return '';
    this.textFiles.set(clean, content);
    this.zip.file(clean, content);
    return clean;
  }

  public deleteFile(path: string): boolean {
    const clean = normalizeProjectPath(path);
    if (!clean) return false;
    const existed = this.textFiles.delete(clean);
    this.zip.remove(clean);
    return existed;
  }

  public renameFile(oldPath: string, newPath: string): string | null {
    const cleanOld = normalizeProjectPath(oldPath);
    const cleanNew = normalizeProjectPath(newPath);
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return null;
    if (!this.textFiles.has(cleanOld) || this.textFiles.has(cleanNew)) return null;
    const content = this.textFiles.get(cleanOld) ?? '';
    this.textFiles.delete(cleanOld);
    this.zip.remove(cleanOld);
    this.textFiles.set(cleanNew, content);
    this.zip.file(cleanNew, content);
    return cleanNew;
  }

  public resetFile(path: string): boolean {
    const clean = normalizeProjectPath(path);
    const baseline = this.baselineTexts.get(clean);
    if (baseline === undefined) return false;
    this.textFiles.set(clean, baseline);
    this.zip.file(clean, baseline);
    return true;
  }

  public resetAll(): void {
    this.zip = new JSZip();
    this.textFiles.clear();
    for (const [path, content] of this.baselineTexts.entries()) {
      this.textFiles.set(path, content);
      this.zip.file(path, content);
    }
  }

  public syncMapScripts(scripts?: Record<string, string>): void {
    for (const existing of Array.from(this.textFiles.keys())) {
      if (existing.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
        this.textFiles.delete(existing);
        this.baselineTexts.delete(existing);
        this.zip.remove(existing);
      }
    }
    if (!scripts) return;
    for (const [rawName, code] of Object.entries(scripts)) {
      if (typeof code !== 'string') continue;
      const cleanName = normalizeProjectPath(rawName);
      if (!cleanName) continue;
      const fullPath = cleanName.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)
        ? cleanName
        : `${MAP_SCRIPTS_FOLDER_PREFIX}${cleanName}`;
      this.textFiles.set(fullPath, code);
      this.baselineTexts.set(fullPath, code);
      this.zip.file(fullPath, code);
    }
  }

  public extractMapScripts(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const path of this.getEditablePaths()) {
      if (!path.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) continue;
      const key = path.slice(MAP_SCRIPTS_FOLDER_PREFIX.length);
      if (!key) continue;
      out[key] = this.textFiles.get(path) ?? '';
    }
    return out;
  }

  public async importFromZip(input: File | ArrayBuffer): Promise<{ loadedCount: number }> {
    const loadedZip = await JSZip.loadAsync(input);
    const nextTextFiles = new Map<string, string>();
    const nextZip = new JSZip();

    const entries = Object.values(loadedZip.files);
    for (const entry of entries) {
      if (entry.dir) continue;
      const clean = normalizeProjectPath(entry.name);
      if (!clean) continue;
      if (BINARY_EXT_RE.test(clean)) {
        const bytes = await entry.async('uint8array');
        nextZip.file(clean, bytes);
        this.binaryPaths.add(clean);
      } else {
        const text = await entry.async('string');
        nextTextFiles.set(clean, text);
        nextZip.file(clean, text);
      }
    }

    if (nextTextFiles.size === 0) {
      throw new Error('Zip archive did not contain any readable text or code files.');
    }

    this.zip = nextZip;
    this.textFiles = nextTextFiles;
    return { loadedCount: nextTextFiles.size };
  }

  public async exportProjectZipBlob(extraFiles?: Record<string, string>): Promise<Blob> {
    const outZip = new JSZip();

    // Sync all editable files from the authoritative JSZip instance
    for (const [entryPath, entry] of Object.entries(this.zip.files)) {
      if (entry.dir) continue;
      const data = await entry.async('uint8array');
      outZip.file(entryPath, data);
    }

    // Ensure binary project assets (sprites, backdrops, favicon) are included
    for (const [globPath, assetUrl] of Object.entries(BINARY_ASSET_URLS)) {
      const clean = normalizeProjectPath(globPath);
      if (!clean || outZip.file(clean) || !assetUrl) continue;
      try {
        const response = await fetch(assetUrl);
        if (response.ok) {
          const buf = await response.arrayBuffer();
          outZip.file(clean, buf);
        }
      } catch {
        // Ignore unreachable optional binary asset during offline preview
      }
    }

    if (extraFiles) {
      for (const [extraPath, content] of Object.entries(extraFiles)) {
        const clean = normalizeProjectPath(extraPath);
        if (clean) outZip.file(clean, content);
      }
    }

    return outZip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }
}

export function getDefaultOpenScriptPaths(store: ProjectZipStore): string[] {
  const mapScriptPaths = store
    .getEditablePaths()
    .filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX));
  if (mapScriptPaths.length === 0) return [];
  const prioritized = [
    'map-scripts/ui_screens.js',
    ...mapScriptPaths.filter((p) => p !== 'map-scripts/ui_screens.js'),
  ];
  return prioritized.filter((p) => store.hasFile(p)).slice(0, 4);
}
