import React, { useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import SPRITE_COLLECTION from '../../../assets/moba-sprite-collection.json';
import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  DEFAULT_AUTOTILE_SETS,
  normalizeSpriteCategory,
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteSheetEntry,
} from '../../game/atlas';
import {
  cloneMapData,
  decodeCustomLayerTiles,
  DEFAULT_MAP_SETTINGS,
  encodeCustomLayerTilesToAscii,
  getMapSettings,
  MapCameraMode,
  MapData,
  MapGameSettings,
  MapMirrorAxis,
} from '../../game/constants';
import { getSpriteDataUrl } from '../../game/sprites';
import { MapPreviewSvg } from '../MapPreviewSvg';
import { SpritePickerControl } from './shared/SpritePickerControl';

interface MapSettingsModalProps {
  open: boolean;
  baseMap: MapData;
  sprites?: SpriteSheetEntry[];
  customSprites?: Record<string, string>;
  onClose: () => void;
  onApplySettings: (updatedMap: MapData) => void;
}

function resizeTerrainRows(terrain: string[], tilesX: number, tilesY: number): string[] {
  const rows: string[] = [];
  for (let r = 0; r < tilesY; r++) {
    const existing = terrain[r] ?? '';
    if (existing.length >= tilesX) {
      rows.push(existing.slice(0, tilesX));
    } else {
      rows.push(existing + 'g'.repeat(tilesX - existing.length));
    }
  }
  return rows;
}

function resizeFogRows(fog: string[] | undefined, tilesX: number, tilesY: number): string[] | undefined {
  if (!fog) return undefined;
  const rows: string[] = [];
  for (let r = 0; r < tilesY; r++) {
    const existing = fog[r] ?? '';
    if (existing.length >= tilesX) {
      rows.push(existing.slice(0, tilesX));
    } else {
      rows.push(existing + 'F'.repeat(tilesX - existing.length));
    }
  }
  return rows;
}

export const MapSettingsModal: React.FC<MapSettingsModalProps> = ({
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
  const [settings, setSettings] = useState<MapGameSettings>(() => getMapSettings(baseMap));
  const [activeTab, setActiveTab] = useState<'general' | 'gameplay' | 'economy'>('general');
  const [showThumbPicker, setShowThumbPicker] = useState(false);

  if (!open) return null;

  const allCandidateSprites = sprites ?? (SPRITE_COLLECTION.sprites as SpriteSheetEntry[]);
  const availableSprites = settings.editGame
    ? allCandidateSprites
    : allCandidateSprites.filter(
        (entry) => (entry as { collection?: string }).collection !== 'game'
      );
  const mergedCustomSprites = customSprites ?? baseMap.customSprites;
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const safeCell = Math.max(16, Math.min(128, Math.round(cellSize) || 48));
    const safeX = Math.max(16, Math.min(200, Math.round(tilesX) || 68));
    const safeY = Math.max(16, Math.min(200, Math.round(tilesY) || 50));
    const next = cloneMapData(baseMap);
    next.name = name.trim() || 'Custom Map';
    next.description = description.trim() || 'Custom arena.';
    if (trimmedThumb) {
      next.thumbSprite = trimmedThumb;
    } else {
      delete next.thumbSprite;
    }
    next.world = {
      cellSize: safeCell,
      tilesX: safeX,
      tilesY: safeY,
    };
    next.terrain = resizeTerrainRows(next.terrain, safeX, safeY);
    if (settings.fogOfWar) {
      next.fog = resizeFogRows(next.fog ?? [], safeX, safeY);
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
    next.lane.halfWidth = Math.max(40, Math.min(800, Math.round(laneHalfWidth) || 175));
    if (next.editorLayers?.path) {
      next.editorLayers.path.width = next.lane.halfWidth * 2;
    }
    next.pathfinding = {
      cellSize: safeCell,
      laneBoundaryDistance: Math.max(80, Math.round(laneBoundaryDistance) || 780),
      heroClearance: Math.max(8, Math.min(64, Math.round(heroClearance) || 20)),
      enforceLaneBoundary,
    };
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#08060b]/85 p-3">
      <section
        data-gamepad-scope="modal"
        className="rpg-window w-[720px] max-w-[95vw] max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#4d3c2b] px-4 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <Sliders size={15} className="text-[#e6b85f]" />
            <h2 className="font-rpg-title text-[12px] text-[#fff5db] m-0">
              MAP &amp; GAMEPLAY SETTINGS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-gamepad-back="true"
            aria-label="Close map settings"
            className="rpg-btn w-8 h-8 flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </header>

        <div className="flex items-center gap-1.5 border-b border-[#4d3c2b] px-4 py-2 shrink-0 bg-[#17111a]">
          {([
            ['general', 'Map & World'],
            ['gameplay', 'Camera, Input & Physics'],
            ['economy', 'Constants & Initial State'],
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
                    <span>Map Name</span>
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
                    <MapPreviewSvg
                      mapData={thumbPreviewMap}
                      className="rpg-well w-36 h-20 shrink-0 bg-[#4f7328]"
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <label className="flex flex-col gap-1 text-[9px] text-[#d4c3a2]">
                        <span>Thumbnail Sprite</span>
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Thumbnail Sprite"
                            value={thumbSprite}
                            onChange={(e) => setThumbSprite(e.target.value)}
                            className="rpg-well flex-1 min-w-0 px-2 py-1 text-[10px] text-[#ffe9b3]"
                          >
                            <option value="">Auto (Map Geometry Preview)</option>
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
                          {trimmedThumb && (
                            <button
                              type="button"
                              onClick={() => setThumbSprite('')}
                              className="rpg-btn px-2 py-1 text-[9px] shrink-0"
                            >
                              Auto
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowThumbPicker((v) => !v)}
                            className={`rpg-btn px-2 py-1 text-[9px] inline-flex items-center gap-1 shrink-0 ${
                              showThumbPicker ? 'rpg-btn-active' : ''
                            }`}
                          >
                            {trimmedThumb && getSpriteDataUrl(trimmedThumb) && (
                              <img
                                src={getSpriteDataUrl(trimmedThumb)}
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
                          emptyLabel="Auto"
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
                          ? 'Shown on Map Select and Hero Select cards. Pick any map or game sprite, or Auto for live geometry.'
                          : 'Shown on Map Select and Hero Select cards. Pick any map sprite, or Auto for live geometry.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    World Grid &amp; Pathfinding
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {numInput('Cell Size (px)', cellSize, setCellSize, { min: 16, max: 128 })}
                    {numInput('Grid Width (tiles)', tilesX, setTilesX, { min: 16, max: 200 })}
                    {numInput('Grid Height (tiles)', tilesY, setTilesY, { min: 16, max: 200 })}
                    {numInput('Lane Half Width', laneHalfWidth, setLaneHalfWidth, { min: 40, max: 800 })}
                    {numInput('Lane Boundary Dist', laneBoundaryDistance, setLaneBoundaryDistance, {
                      min: 80,
                      max: 10000,
                    })}
                    {numInput('Hero Clearance', heroClearance, setHeroClearance, { min: 8, max: 64 })}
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
                        Show core game scripts, game shell UI screens/links, and the Game sprite collection across Map Editor modes.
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

            {activeTab === 'economy' && (
              <>
                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Initial World &amp; Hero State
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                    {numInput(
                      'Initial Wave Delay (s)',
                      settings.initialWaveTimer,
                      (v) => updateSetting('initialWaveTimer', v),
                      { min: 0, max: 300, step: 0.5 }
                    )}
                    {numInput(
                      'Starting Hero Level',
                      settings.startingHeroLevel,
                      (v) => updateSetting('startingHeroLevel', v),
                      { min: 1, max: 18 }
                    )}
                    {numInput(
                      'Respawn Time Scale',
                      settings.respawnTimeScale,
                      (v) => updateSetting('respawnTimeScale', v),
                      { min: 0.1, max: 5, step: 0.1 }
                    )}
                  </div>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Shop &amp; Recall Constants
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {numInput(
                      'Shop Interact Range',
                      settings.shopInteractRange,
                      (v) => updateSetting('shopInteractRange', v),
                      { min: 60, max: 2000, step: 10 }
                    )}
                    {numInput(
                      'Max Hero Items',
                      settings.maxHeroItems,
                      (v) => updateSetting('maxHeroItems', v),
                      { min: 0, max: 6 }
                    )}
                    {numInput(
                      'Recall Duration (s)',
                      settings.recallDuration,
                      (v) => updateSetting('recallDuration', v),
                      { min: 0.2, max: 30, step: 0.1 }
                    )}
                  </div>
                  <p className="text-[8px] text-[#b7ab9a] m-0">
                    Starting gold, passive gold income, and gold mine rewards are configured in Action rules.
                  </p>
                </div>

                <div className="rpg-well p-2.5 flex flex-col gap-2">
                  <div className="text-[9px] uppercase tracking-wider text-[#b7d68b]">
                    Default Citadel Tower Constants
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {numInput(
                      'Tower Max HP',
                      settings.towerMaxHp,
                      (v) => updateSetting('towerMaxHp', v),
                      { min: 100, max: 50000, step: 50 }
                    )}
                    {numInput(
                      'Tower Attack Dmg',
                      settings.towerAd,
                      (v) => updateSetting('towerAd', v),
                      { min: 0, max: 5000, step: 10 }
                    )}
                    {numInput(
                      'Tower Armor',
                      settings.towerArmor,
                      (v) => updateSetting('towerArmor', v),
                      { min: 0, max: 500 }
                    )}
                    {numInput(
                      'Tower Range',
                      settings.towerAttackRange,
                      (v) => updateSetting('towerAttackRange', v),
                      { min: 60, max: 1200, step: 10 }
                    )}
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
