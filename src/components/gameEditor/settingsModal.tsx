import React, { useState } from 'react';
import { Plus, RotateCcw, Sliders, Trash2, X } from 'lucide-react';
import SPRITE_COLLECTION from '../../../games/empty/empty-sprite-collection.json';
import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  DEFAULT_AUTOTILE_SETS,
  normalizeSpriteCategory,
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteSheetEntry,
} from '../../app/atlas';
import {
  cloneGameData,
  decodeCustomLayerTiles,
  DEFAULT_MAP_SETTINGS,
  encodeCustomLayerTilesToAscii,
  getGameSettings,
  MapCameraMode,
  MapData,
  MapGameSettings,
  MapMirrorAxis,
} from '../../app/constants';
import { getSpriteDataUrl } from '../../app/sprites';
import {
  generateGamePreviewDataUrl,
  getDefaultGameThumbSpriteKey,
  GamePreview,
} from '../GamePreview';
import {
  createDefaultJsonValue,
  detectJsonType,
  JsonValueEditor,
  JsonValueType,
} from './JsonValueEditor';
import { SpritePickerControl } from './shared/SpritePickerControl';

interface MapSettingsModalProps {
  open: boolean;
  baseMap: MapData;
  sprites?: SpriteSheetEntry[];
  customSprites?: Record<string, string>;
  onClose: () => void;
  onApplySettings: (updatedMap: MapData) => void;
}

const MIN_GRID_TILES = 4;
const MAX_GRID_TILES = 200;

/**
 * Root keys edited directly in dedicated Editor modes or the first two
 * Settings tabs, excluded from the generic "Game JSON Data" root property list.
 */
const EXCLUDED_ROOT_KEYS = new Set<string>([
  // Edited in Map & World / Camera, Input & Physics tabs
  'name',
  'description',
  'thumbSprite',
  'world',
  'pathfinding',
  'settings',
  // Tiles, props, debris, and layers mode
  'terrain',
  'terrainLegend',
  'props',
  'propsLegend',
  'debris',
  'debrisLegend',
  'fog',
  'editorLayers',
  'obstacles',
  'floorDebris',
  // Paths & regions mode
  'paths',
  'lane',
  'closedRegions',
  'closedRegionsCheck',
  // Objects & units mode
  'buildings',
  'structures',
  'camps',
  'proceduralObjects',
  'unitOverrides',
  'customUnits',
  'removedPaletteUnitIds',
  'playerConfigs',
  'heroConfigs',
  'unitsTemplate',
  'creepTemplates',
  'minionTemplates',
  'shopItems',
  'propDrawSizes',
  // Audio mode
  'audioSamples',
  'soundtrack',
  // Image / atlas mode
  'atlasLayout',
  'atlasImageDataUrl',
  'customSprites',
  'colorPalette',
  // Animation, scripts, UI, and actions modes
  'frameAnimations',
  'scriptsZip',
  'scripts',
  'uiFlow',
  'actions',
]);

const PROTECTED_ROOT_KEYS = new Set<string>(['id', 'version']);

interface RootPropEntry {
  key: string;
  value: unknown;
}

function cloneJsonValue<T>(raw: T): T {
  if (raw === undefined || raw === null || typeof raw !== 'object') return raw;
  return JSON.parse(JSON.stringify(raw)) as T;
}

function buildInitialRootEntries(baseMap: MapData): RootPropEntry[] {
  const entries: RootPropEntry[] = [];
  for (const [key, raw] of Object.entries(baseMap as unknown as Record<string, unknown>)) {
    if (EXCLUDED_ROOT_KEYS.has(key) || raw === undefined) continue;
    entries.push({ key, value: cloneJsonValue(raw) });
  }
  return entries;
}

function resizeGridRows(
  rows: string[],
  tilesX: number,
  tilesY: number,
  fillChar: string
): string[] {
  const out: string[] = [];
  for (let r = 0; r < tilesY; r++) {
    const existing = rows[r] ?? '';
    if (existing.length >= tilesX) {
      out.push(existing.slice(0, tilesX));
    } else {
      out.push(existing + fillChar.repeat(tilesX - existing.length));
    }
  }
  return out;
}

function clampCoord(val: number, max: number): number {
  return Math.max(0, Math.min(max, val));
}

export const GameSettingsModal: React.FC<MapSettingsModalProps> = ({
  open,
  baseMap,
  sprites,
  customSprites,
  onClose,
  onApplySettings,
}) => {
  const [name, setName] = useState(baseMap.name);
  const [description, setDescription] = useState(baseMap.description);
  const [thumbSprite, setThumbSprite] = useState(baseMap.thumbSprite ?? '');
  const [cellSize, setCellSize] = useState(baseMap.world.cellSize);
  const [tilesX, setTilesX] = useState(baseMap.world.tilesX);
  const [tilesY, setTilesY] = useState(baseMap.world.tilesY);
  const [laneHalfWidth, setLaneHalfWidth] = useState(baseMap.lane.halfWidth);
  const [enforceLaneBoundary, setEnforceLaneBoundary] = useState(
    baseMap.pathfinding.enforceLaneBoundary === true
  );
  const [laneBoundaryDistance, setLaneBoundaryDistance] = useState(
    baseMap.pathfinding.laneBoundaryDistance
  );
  const [heroClearance, setHeroClearance] = useState(baseMap.pathfinding.heroClearance);
  const [settings, setSettings] = useState<MapGameSettings>(() => getGameSettings(baseMap));
  const [rootEntries, setRootEntries] = useState<RootPropEntry[]>(() =>
    buildInitialRootEntries(baseMap)
  );
  const [removedRootKeys, setRemovedRootKeys] = useState<string[]>([]);
  const [newPropKey, setNewPropKey] = useState('');
  const [newPropType, setNewPropType] = useState<JsonValueType>('string');
  const [rootError, setRootError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'gameplay' | 'data'>('general');
  const [showThumbPicker, setShowThumbPicker] = useState(false);
  const [generatedThumbSprites, setGeneratedThumbSprites] = useState<Record<string, string>>({});

  if (!open) return null;

  const previewCell = Math.max(16, Math.min(128, Math.round(cellSize) || 48));
  const previewX = Math.max(MIN_GRID_TILES, Math.min(MAX_GRID_TILES, Math.round(tilesX) || 16));
  const previewY = Math.max(MIN_GRID_TILES, Math.min(MAX_GRID_TILES, Math.round(tilesY) || 16));
  const previewWorldW = previewX * previewCell;
  const previewWorldH = previewY * previewCell;
  const previewMinDim = Math.min(previewWorldW, previewWorldH);
  const maxLaneHalfWidth = Math.max(20, Math.min(800, Math.floor(previewMinDim / 2)));
  const maxLaneBoundary = Math.max(80, Math.ceil(Math.hypot(previewWorldW, previewWorldH)));
  const maxHeroClearance = Math.max(8, Math.min(64, Math.floor(previewCell * 0.5)));

  const allCandidateSprites = sprites ?? (SPRITE_COLLECTION.sprites as SpriteSheetEntry[]);
  const availableSprites = settings.editGame
    ? allCandidateSprites
    : allCandidateSprites.filter(
        (entry) => (entry as { collection?: string }).collection !== 'game'
      );
  const baseCustomSprites = customSprites ?? baseMap.customSprites;
  const mergedCustomSprites =
    Object.keys(generatedThumbSprites).length > 0
      ? { ...(baseCustomSprites ?? {}), ...generatedThumbSprites }
      : baseCustomSprites;
  const groupedSprites = new Map<SpriteCategory, Array<{ key: string; label: string }>>();
  for (const cat of SPRITE_CATEGORIES) groupedSprites.set(cat, []);
  const seenKeys = new Set<string>();
  for (const entry of availableSprites) {
    seenKeys.add(entry.key);
    const cat = normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    );
    groupedSprites.get(cat)?.push({
      key: entry.key,
      label: `${entry.key} (${entry.w}×${entry.h})`,
    });
  }
  if (mergedCustomSprites) {
    for (const key of Object.keys(mergedCustomSprites)) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const cat = normalizeSpriteCategory(undefined, key);
        groupedSprites.get(cat)?.push({
          key,
          label: `${key} (custom)`,
        });
      }
    }
  }
  const orderedThumbCategories: SpriteCategory[] = [
    'ui',
    ...SPRITE_CATEGORIES.filter((cat) => cat !== 'ui'),
  ];
  const trimmedThumb = thumbSprite.trim();
  const hasMissingThumbKey = Boolean(trimmedThumb && !seenKeys.has(trimmedThumb));
  const availableAutotileSets: AutotileSetDef[] = (() => {
    const manifestSets = (SPRITE_COLLECTION.autotileSets ?? []) as AutotileSetDef[];
    const mapSets = baseMap.atlasLayout?.autotileSets ?? [];
    const merged = new Map<string, AutotileSetDef>();
    for (const s of DEFAULT_AUTOTILE_SETS) merged.set(s.id, s);
    for (const s of manifestSets) merged.set(s.id, s);
    for (const s of mapSets) merged.set(s.id, s);
    return Array.from(merged.values()).filter((set) =>
      AUTOTILE_SLOT_ORDER.some((slot) => Boolean(set.slots[slot]))
    );
  })();
  const thumbPreviewMap: MapData = {
    ...baseMap,
    name: name.trim() || baseMap.name,
    thumbSprite: trimmedThumb || undefined,
    customSprites: mergedCustomSprites,
  };

  const updateSetting = <K extends keyof MapGameSettings>(key: K, value: MapGameSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const applyGenrePreset = (preset: MapCameraMode) => {
    if (preset === 'side_scroller') {
      setEnforceLaneBoundary(false);
      setSettings((prev) => ({
        ...prev,
        cameraMode: 'side_scroller',
        allowMouseMove: false,
        allowWasdMove: true,
        gravityEnabled: true,
      }));
    } else if (preset === 'follow') {
      setEnforceLaneBoundary(false);
      setSettings((prev) => ({
        ...prev,
        cameraMode: 'follow',
        allowMouseMove: true,
        allowWasdMove: true,
        gravityEnabled: false,
      }));
    } else {
      setEnforceLaneBoundary(false);
      setSettings((prev) => ({
        ...prev,
        cameraMode: 'moba',
        allowMouseMove: true,
        allowWasdMove: true,
        gravityEnabled: false,
      }));
    }
  };

  const updateRootEntryValue = (key: string, value: unknown) => {
    setRootError(null);
    setRootEntries((prev) =>
      prev.map((entry) => (entry.key === key ? { ...entry, value } : entry))
    );
  };

  const handleAddRootProp = () => {
    const key = newPropKey.trim();
    if (!key) {
      setRootError('Enter a property key name.');
      return;
    }
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
      setRootError('Key must be a valid identifier (letters, digits, _ or $).');
      return;
    }
    if (EXCLUDED_ROOT_KEYS.has(key)) {
      setRootError(`"${key}" is managed by its dedicated editor mode or settings tab.`);
      return;
    }
    if (rootEntries.some((entry) => entry.key === key)) {
      setRootError(`Property "${key}" already exists.`);
      return;
    }
    setRootEntries((prev) => [
      ...prev,
      { key, value: createDefaultJsonValue(newPropType) },
    ]);
    setRemovedRootKeys((prev) => prev.filter((k) => k !== key));
    setNewPropKey('');
    setRootError(null);
  };

  const handleRemoveRootProp = (key: string) => {
    if (PROTECTED_ROOT_KEYS.has(key)) return;
    setRootEntries((prev) => prev.filter((entry) => entry.key !== key));
    setRemovedRootKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setRootError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedRootUpdates: Array<[string, unknown]> = rootEntries.map((entry) => [
      entry.key,
      cloneJsonValue(entry.value),
    ]);

    const safeCell = Math.max(16, Math.min(128, Math.round(cellSize) || 48));
    const safeX = Math.max(MIN_GRID_TILES, Math.min(MAX_GRID_TILES, Math.round(tilesX) || 68));
    const safeY = Math.max(MIN_GRID_TILES, Math.min(MAX_GRID_TILES, Math.round(tilesY) || 50));
    const worldW = safeX * safeCell;
    const worldH = safeY * safeCell;
    const minWorldDim = Math.min(worldW, worldH);
    const maxWorldLaneHalf = Math.max(20, Math.min(800, Math.floor(minWorldDim / 2)));
    const maxWorldLaneBoundary = Math.max(80, Math.ceil(Math.hypot(worldW, worldH)));
    const maxWorldHeroClearance = Math.max(8, Math.min(64, Math.floor(safeCell * 0.5)));

    const next = cloneGameData(baseMap);
    const nextRecord = next as unknown as Record<string, unknown>;
    for (const key of removedRootKeys) {
      if (!PROTECTED_ROOT_KEYS.has(key) && !EXCLUDED_ROOT_KEYS.has(key)) {
        delete nextRecord[key];
      }
    }
    for (const [key, val] of parsedRootUpdates) {
      nextRecord[key] = val;
    }

    next.name = name.trim() || 'Custom Game';
    next.description = description.trim() || 'Custom arena.';
    if (trimmedThumb) {
      next.thumbSprite = trimmedThumb;
    } else {
      delete next.thumbSprite;
    }
    if (Object.keys(generatedThumbSprites).length > 0) {
      next.customSprites = {
        ...(next.customSprites ?? {}),
        ...generatedThumbSprites,
      };
    }

    const hadWorldDims =
      'width' in (baseMap.world as unknown as Record<string, unknown>) ||
      'height' in (baseMap.world as unknown as Record<string, unknown>);
    next.world = {
      cellSize: safeCell,
      tilesX: safeX,
      tilesY: safeY,
      ...(hadWorldDims ? { width: worldW, height: worldH } : {}),
    } as MapData['world'];

    const fillTerrainChar = next.terrainLegend[0]?.character || 'g';
    next.terrain = resizeGridRows(next.terrain, safeX, safeY, fillTerrainChar);
    if (next.props) next.props = resizeGridRows(next.props, safeX, safeY, '.');
    if (next.debris) next.debris = resizeGridRows(next.debris, safeX, safeY, '.');
    if (settings.fogOfWar) {
      next.fog = resizeGridRows(next.fog ?? [], safeX, safeY, 'F');
    } else {
      delete next.fog;
    }

    if (next.editorLayers?.tiles?.customLayers) {
      next.editorLayers.tiles.customLayers = next.editorLayers.tiles.customLayers.map((layer) => {
        const filtered = decodeCustomLayerTiles(layer.tiles).filter((k) => {
          const [cStr, rStr] = k.split(',');
          const c = Number(cStr);
          const r = Number(rStr);
          return Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < safeX && r < safeY;
        });
        return {
          ...layer,
          tiles: encodeCustomLayerTilesToAscii(filtered, safeX, safeY),
        };
      });
    }

    // Clamp grid-dependent geometry & pathfinding parameters
    next.lane.start = {
      x: clampCoord(next.lane.start.x, worldW),
      y: clampCoord(next.lane.start.y, worldH),
    };
    next.lane.end = {
      x: clampCoord(next.lane.end.x, worldW),
      y: clampCoord(next.lane.end.y, worldH),
    };
    next.lane.halfWidth = Math.max(
      Math.min(40, maxWorldLaneHalf),
      Math.min(maxWorldLaneHalf, Math.round(laneHalfWidth) || Math.min(175, maxWorldLaneHalf))
    );
    if (next.editorLayers?.path) {
      next.editorLayers.path.width = next.lane.halfWidth * 2;
    }
    next.pathfinding = {
      cellSize: safeCell,
      laneBoundaryDistance: Math.max(
        80,
        Math.min(maxWorldLaneBoundary, Math.round(laneBoundaryDistance) || Math.min(780, maxWorldLaneBoundary))
      ),
      heroClearance: Math.max(
        8,
        Math.min(maxWorldHeroClearance, Math.round(heroClearance) || Math.min(20, maxWorldHeroClearance))
      ),
      enforceLaneBoundary,
    };

    // Keep placed buildings, camps, paths, and props within the new world bounds
    for (const team of ['blue', 'red'] as const) {
      const f = next.buildings.fountains[team];
      f.x = clampCoord(f.x, worldW);
      f.y = clampCoord(f.y, worldH);
      const fg = next.buildings.forges[team];
      fg.x = clampCoord(fg.x, worldW);
      fg.y = clampCoord(fg.y, worldH);
      const tw = next.buildings.towers[team];
      tw.x = clampCoord(tw.x, worldW);
      tw.y = clampCoord(tw.y, worldH);
    }
    next.buildings.landmarks = next.buildings.landmarks.map((lm) => ({
      ...lm,
      x: clampCoord(lm.x, worldW),
      y: clampCoord(lm.y, worldH),
    }));
    if (next.obstacles) {
      next.obstacles = next.obstacles.map((obs) => ({
        ...obs,
        x: clampCoord(obs.x, worldW),
        y: clampCoord(obs.y, worldH),
      }));
    }
    if (next.floorDebris) {
      next.floorDebris = next.floorDebris.map((d) => ({
        ...d,
        x: clampCoord(d.x, worldW),
        y: clampCoord(d.y, worldH),
      }));
    }
    if (next.proceduralObjects) {
      next.proceduralObjects = next.proceduralObjects.map((obj) => ({
        ...obj,
        x: clampCoord(obj.x, worldW),
        y: clampCoord(obj.y, worldH),
      }));
    }
    if (Array.isArray(next.camps)) {
      next.camps = next.camps.map((camp) => ({
        ...camp,
        x: clampCoord(camp.x, worldW),
        y: clampCoord(camp.y, worldH),
      }));
    }
    if (Array.isArray(next.paths)) {
      next.paths = next.paths.map((p) => ({
        ...p,
        points: p.points.map((pt) => ({
          x: clampCoord(pt.x, worldW),
          y: clampCoord(pt.y, worldH),
        })),
      }));
    }

    next.settings = { ...settings };
    onApplySettings(next);
    onClose();
  };

  const numInput = (
    label: string,
    value: number,
    onChange: (val: number) => void,
    opts?: { min?: number; max?: number; step?: number }
  ) => (
    <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
      <span>{label}</span>
      <input
        type="number"
        min={opts?.min}
        max={opts?.max}
        step={opts?.step ?? 1}
        value={value}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className="rpg-well font-rpg-num px-2 py-1 text-[10px] text-[#ffe9b3]"
      />
    </label>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#08060b]/85 p-2.5 sm:p-3 overflow-y-auto">
      <section
        data-gamepad-scope="modal"
        className="rpg-window w-[720px] max-w-[95vw] max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden my-auto"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#4d3c2b] px-4 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <Sliders size={15} className="text-[#e6b85f]" />
            <h2 className="font-rpg-title text-[12px] text-[#fff5db] m-0">
              GAME SETTINGS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-gamepad-back="true"
            aria-label="Close game settings"
            className="rpg-btn w-8 h-8 flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </header>

        <div className="flex items-center gap-1.5 border-b border-[#4d3c2b] px-4 py-2 shrink-0 bg-[#17111a]">
          {([
            ['general', 'Game & World'],
            ['gameplay', 'Camera, Input & Physics'],
            ['data', 'Game JSON Data'],
          ] as const).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              aria-pressed={activeTab === tabId}
              className={`rpg-btn px-3 py-1 text-[9px] ${
                activeTab === tabId ? 'rpg-btn-active' : ''
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
            {activeTab === 'general' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                    <span>Game Name</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      data-gamepad-default="true"
                      className="rpg-well px-2.5 py-1.5 text-[11px] text-[#fff5db]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                    <span>Description</span>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="rpg-well px-2.5 py-1.5 text-[11px] text-[#fff5db]"
                    />
                  </label>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Map Thumbnail Sprite
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                    <GamePreview
                      mapData={thumbPreviewMap}
                      className="rpg-well w-36 h-20 shrink-0 bg-[#4f7328]"
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                        <span>Thumbnail Sprite</span>
                        <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                          <select
                            aria-label="Thumbnail Sprite"
                            value={thumbSprite}
                            onChange={(e) => setThumbSprite(e.target.value)}
                            className="rpg-well flex-1 min-w-0 px-2 py-1 text-[10px] text-[#ffe9b3]"
                          >
                            <option value="">None (No Preview Sprite)</option>
                            {hasMissingThumbKey && (
                              <option value={trimmedThumb}>{trimmedThumb}</option>
                            )}
                            {orderedThumbCategories.map((cat) => {
                              const items = groupedSprites.get(cat) ?? [];
                              if (items.length === 0) return null;
                              return (
                                <optgroup key={cat} label={cat}>
                                  {items.map((item) => (
                                    <option key={item.key} value={item.key}>
                                      {item.label}
                                    </option>
                                  ))}
                                </optgroup>
                              );
                            })}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const targetKey = getDefaultGameThumbSpriteKey(baseMap.id);
                              const dataUrl = generateGamePreviewDataUrl({
                                ...thumbPreviewMap,
                                world: {
                                  cellSize: previewCell,
                                  tilesX: previewX,
                                  tilesY: previewY,
                                },
                              });
                              if (!dataUrl) return;
                              setGeneratedThumbSprites((prev) => ({
                                ...prev,
                                [targetKey]: dataUrl,
                              }));
                              setThumbSprite(targetKey);
                            }}
                            title="Capture a static PNG preview and store it in this map's sprite collection"
                            className="rpg-btn px-2 py-1 text-[9px] shrink-0"
                          >
                            Generate
                          </button>
                          {trimmedThumb && (
                            <button
                              type="button"
                              onClick={() => setThumbSprite('')}
                              className="rpg-btn px-2 py-1 text-[9px] shrink-0"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowThumbPicker((v) => !v)}
                            className={`rpg-btn px-2 py-1 text-[9px] inline-flex items-center gap-1 shrink-0 ${
                              showThumbPicker ? 'rpg-btn-active' : ''
                            }`}
                          >
                            {trimmedThumb &&
                              (mergedCustomSprites?.[trimmedThumb] ?? getSpriteDataUrl(trimmedThumb)) && (
                                <img
                                  src={
                                    mergedCustomSprites?.[trimmedThumb] ??
                                    getSpriteDataUrl(trimmedThumb)
                                  }
                                  alt=""
                                  className="pixel-img w-3.5 h-3.5 object-contain"
                                />
                              )}
                            <span>{showThumbPicker ? 'Hide' : 'Pick'}</span>
                          </button>
                        </div>
                      </label>
                      {showThumbPicker && (
                        <SpritePickerControl
                          sprites={availableSprites}
                          customSprites={mergedCustomSprites}
                          selectedKey={thumbSprite}
                          editGame={Boolean(settings.editGame)}
                          allowEmpty
                          emptyLabel="None"
                          onSelectSingle={(key) => {
                            setThumbSprite(key);
                            setShowThumbPicker(false);
                          }}
                          columns={6}
                          maxHeightClass="max-h-36"
                        />
                      )}
                      <p className="text-[8px] text-[#b7ab9a] m-0">
                        {settings.editGame
                          ? 'Shown on Map Select and setup cards. Pick a stored map or game sprite, or click Generate to bake a preview into this map.'
                          : 'Shown on Map Select and setup cards. Pick a stored map sprite, or click Generate to bake a preview into this map.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                      World Grid &amp; Pathfinding
                    </span>
                    <span className="font-rpg-num text-[8px] text-[#b7ab9a]">
                      {previewWorldW}×{previewWorldH} px
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {numInput('Cell Size (px)', cellSize, setCellSize, { min: 16, max: 128 })}
                    {numInput('Grid Width (tiles)', tilesX, setTilesX, {
                      min: MIN_GRID_TILES,
                      max: MAX_GRID_TILES,
                    })}
                    {numInput('Grid Height (tiles)', tilesY, setTilesY, {
                      min: MIN_GRID_TILES,
                      max: MAX_GRID_TILES,
                    })}
                    {numInput('Lane Half Width', laneHalfWidth, setLaneHalfWidth, {
                      min: Math.min(40, maxLaneHalfWidth),
                      max: maxLaneHalfWidth,
                    })}
                    {numInput('Lane Boundary Dist', laneBoundaryDistance, setLaneBoundaryDistance, {
                      min: 80,
                      max: maxLaneBoundary,
                    })}
                    {numInput('Hero Clearance', heroClearance, setHeroClearance, {
                      min: 8,
                      max: maxHeroClearance,
                    })}
                  </div>
                  <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3] pt-1">
                    <input
                      type="checkbox"
                      checked={enforceLaneBoundary}
                      onChange={(e) => setEnforceLaneBoundary(e.target.checked)}
                      className="rpg-checkbox"
                    />
                    Restrict walkability to lane boundary corridor (uncheck for open-world / platformer maps)
                  </label>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Editor Symmetry
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                      <span>Mirror Symmetry Axis</span>
                      <select
                        value={settings.mirrorAxis}
                        onChange={(e) =>
                          updateSetting('mirrorAxis', e.target.value as MapMirrorAxis)
                        }
                        className="rpg-well px-2 py-1 text-[10px] text-[#ffe9b3]"
                      >
                        <option value="diagonal_point">Diagonal 180° (Point / MOBA)</option>
                        <option value="diagonal_tl_br">Diagonal \ (Top-Left to Bottom-Right)</option>
                        <option value="diagonal_tr_bl">Diagonal / (Top-Right to Bottom-Left)</option>
                        <option value="horizontal">Horizontal (Top ↔ Bottom)</option>
                        <option value="vertical">Vertical (Left ↔ Right)</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-1.5">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Editor Scope
                  </div>
                  <label className="flex items-start gap-2 text-[9px] text-[#ffe9b3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.editGame)}
                      onChange={(e) => updateSetting('editGame', e.target.checked)}
                      className="rpg-checkbox mt-0.5"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span>Edit Game</span>
                      <span className="text-[8px] text-[#b7ab9a] font-normal">
                        Show core game scripts, game shell UI screens/links, and the Game sprite collection across Editor modes.
                      </span>
                    </span>
                  </label>
                </div>
              </>
            )}

            {activeTab === 'gameplay' && (
              <>
                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Quick Genre Presets
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyGenrePreset('moba')}
                      className={`rpg-btn py-1.5 px-2 text-[9px] ${
                        settings.cameraMode === 'moba' && !settings.gravityEnabled
                          ? 'rpg-btn-active'
                          : ''
                      }`}
                    >
                      MOBA Arena
                    </button>
                    <button
                      type="button"
                      onClick={() => applyGenrePreset('follow')}
                      className={`rpg-btn py-1.5 px-2 text-[9px] ${
                        settings.cameraMode === 'follow' && !settings.gravityEnabled
                          ? 'rpg-btn-active'
                          : ''
                      }`}
                    >
                      Top-Down Action
                    </button>
                    <button
                      type="button"
                      onClick={() => applyGenrePreset('side_scroller')}
                      className={`rpg-btn py-1.5 px-2 text-[9px] ${
                        settings.cameraMode === 'side_scroller' ? 'rpg-btn-active' : ''
                      }`}
                    >
                      2D Side-Scroller
                    </button>
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Time &amp; Clock
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {numInput(
                      'Game Speed Multiplier',
                      settings.gameSpeedMultiplier,
                      (v) => updateSetting('gameSpeedMultiplier', v),
                      { min: 0.1, max: 4, step: 0.05 }
                    )}
                    {numInput(
                      'Initial Match Clock (s)',
                      settings.initialMatchTime,
                      (v) => updateSetting('initialMatchTime', v),
                      { min: 0, max: 3600 }
                    )}
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                    <span>Camera Mode</span>
                    <select
                      value={settings.cameraMode}
                      onChange={(e) =>
                        updateSetting('cameraMode', e.target.value as MapCameraMode)
                      }
                      className="rpg-well px-2 py-1.5 text-[10px] text-[#ffe9b3]"
                    >
                      <option value="moba">MOBA Look Pan (cursor/touch look offset)</option>
                      <option value="follow">Locked Top-Down Follow</option>
                      <option value="side_scroller">2D Side-Scroller Lead Camera</option>
                    </select>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={settings.allowMouseMove}
                        onChange={(e) => updateSetting('allowMouseMove', e.target.checked)}
                        className="rpg-checkbox"
                      />
                      Allow click-to-move pathfinding
                    </label>
                    <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={settings.allowWasdMove}
                        onChange={(e) => updateSetting('allowWasdMove', e.target.checked)}
                        className="rpg-checkbox"
                      />
                      Allow keyboard WASD / Arrow move
                    </label>
                  </div>

                  <div className="border-t border-[#3b2d22] pt-2 flex flex-col gap-2">
                    <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={settings.physicsEnabled}
                        onChange={(e) => updateSetting('physicsEnabled', e.target.checked)}
                        className="rpg-checkbox"
                      />
                      Enable Physics (unit collisions, world walls &amp; gravity)
                    </label>
                    <div
                      className={
                        settings.physicsEnabled
                          ? 'flex flex-col gap-2'
                          : 'flex flex-col gap-2 opacity-45 pointer-events-none'
                      }
                    >
                      <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3]">
                        <input
                          type="checkbox"
                          checked={settings.gravityEnabled}
                          disabled={!settings.physicsEnabled}
                          onChange={(e) => updateSetting('gravityEnabled', e.target.checked)}
                          className="rpg-checkbox"
                        />
                        Enable 2D Platformer Gravity &amp; Jump (W / Up jumps off solid tile floors)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {numInput(
                          'Gravity Strength (px/s²)',
                          settings.gravityStrength,
                          (v) => updateSetting('gravityStrength', v),
                          { min: 50, max: 4000, step: 20 }
                        )}
                        {numInput(
                          'Jump Impulse (px/s)',
                          settings.jumpImpulse,
                          (v) => updateSetting('jumpImpulse', v),
                          { min: 50, max: 2000, step: 10 }
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Fog of War &amp; Vision
                  </div>
                  <label className="flex items-center gap-2 text-[9px] text-[#ffe9b3]">
                    <input
                      type="checkbox"
                      checked={settings.fogOfWar}
                      onChange={(e) => updateSetting('fogOfWar', e.target.checked)}
                      className="rpg-checkbox"
                    />
                    Enable Fog of War (unexplored shroud &amp; explored half-fog hiding enemy units)
                  </label>
                  <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                    <span>Fog 3×3 Sprite Set</span>
                    <select
                      aria-label="Fog 3x3 Sprite Set"
                      value={settings.fogAutotileSetId ?? 'fog_auto'}
                      onChange={(e) => updateSetting('fogAutotileSetId', e.target.value)}
                      className="rpg-well px-2 py-1 text-[10px] text-[#ffe9b3]"
                    >
                      {availableAutotileSets.map((set) => (
                        <option key={set.id} value={set.id}>
                          {set.name} ({set.id})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </>
            )}

            {activeTab === 'data' && (
              <>
                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                      Root Game JSON Properties
                    </span>
                    <span className="text-[8px] text-[#b7ab9a]">
                      {rootEntries.length} {rootEntries.length === 1 ? 'property' : 'properties'}
                    </span>
                  </div>
                  <p className="text-[8px] text-[#b7ab9a] m-0">
                    Edit root-level map properties not covered by dedicated modes (tiles, paths, objects, audio, sprites, scripts, UI, actions). Tower, shop range, and hero settings live on their buildings and hero units.
                  </p>
                  {rootError && (
                    <div className="rounded border border-[#b91c1c] bg-[#3f1111]/70 px-2.5 py-1.5 text-[9px] text-[#fecaca]">
                      {rootError}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {rootEntries.map((entry) => {
                      const isProtected = PROTECTED_ROOT_KEYS.has(entry.key);
                      const entryType = detectJsonType(entry.value);
                      return (
                        <div
                          key={entry.key}
                          className="rounded border border-[#4d3c2b] bg-[#140e16]/75 p-2 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[10px] text-[#ffe9b3] truncate">
                                {entry.key}
                              </span>
                              <span className="text-[8px] uppercase tracking-wider text-[#9b8b77] shrink-0">
                                {entryType}
                              </span>
                            </div>
                            {!isProtected && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRootProp(entry.key)}
                                aria-label={`Remove ${entry.key}`}
                                className="rpg-btn w-6 h-6 flex items-center justify-center text-[#fca5a5] shrink-0"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                          <JsonValueEditor
                            value={entry.value}
                            depth={0}
                            label={entry.key}
                            onChange={(nextVal) => updateRootEntryValue(entry.key, nextVal)}
                          />
                        </div>
                      );
                    })}
                    {rootEntries.length === 0 && (
                      <div className="text-[9px] text-[#9b8b77] italic py-2 text-center">
                        No editable root properties on this map.
                      </div>
                    )}
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Add Root Property
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="propertyName"
                      value={newPropKey}
                      onChange={(e) => {
                        setNewPropKey(e.target.value);
                        setRootError(null);
                      }}
                      className="rpg-well flex-1 min-w-[140px] px-2 py-1 text-[10px] text-[#fff5db] font-mono"
                    />
                    <select
                      aria-label="New property type"
                      value={newPropType}
                      onChange={(e) => setNewPropType(e.target.value as JsonValueType)}
                      className="rpg-well px-2 py-1 text-[10px] text-[#ffe9b3]"
                    >
                      <option value="string">string</option>
                      <option value="number">number</option>
                      <option value="boolean">boolean</option>
                      <option value="object">object</option>
                      <option value="array">array</option>
                      <option value="null">null</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddRootProp}
                      className="rpg-btn px-2.5 py-1 text-[9px] inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus size={11} />
                      Add
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <footer className="flex items-center justify-between gap-2 border-t border-[#4d3c2b] px-4 py-3 shrink-0 bg-[#17111a]">
            <button
              type="button"
              onClick={() => setSettings({ ...DEFAULT_MAP_SETTINGS })}
              className="rpg-btn px-3 py-1.5 text-[9px] inline-flex items-center gap-1"
            >
              <RotateCcw size={12} />
              Reset defaults
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="rpg-btn px-3 py-1.5 text-[10px]">
                Cancel
              </button>
              <button
                type="submit"
                className="rpg-btn-gold px-4 py-1.5 text-[10px] text-[#fff5db]"
              >
                Apply Settings
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
};
