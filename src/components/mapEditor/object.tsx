import React from 'react';
import { Trees } from 'lucide-react';
import {
  MapData,
  MapEditorLayerSettings,
  ProceduralMapObject,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  LayerKey,
  ObjectOverride,
  PaletteItem,
  PlacedMapItem,
  PROP_ITEMS,
  SelectedMapEntity,
  UNIT_ITEMS,
  UnitTab,
} from './types';

export function swapTeamItem(item: PaletteItem): PaletteItem {
  if (!item.team) return item;
  const targetTeam = item.team === 'blue' ? 'red' : 'blue';
  if (item.id.includes('blue') || item.id.includes('red')) {
    const swappedId = item.id.replace(item.team, targetTeam);
    return ALL_PALETTE_ITEMS.find((p) => p.id === swappedId) ?? item;
  }
  return item;
}

export function placeObjectSnapshot(params: {
  snapshot: EditorSnapshot;
  item: PaletteItem;
  x: number;
  y: number;
  mirrorSymmetry: boolean;
  objectOverrides: Record<string, ObjectOverride>;
}): { next: EditorSnapshot; placed: PlacedMapItem; entity: SelectedMapEntity } {
  const { snapshot, item, x, y, mirrorSymmetry, objectOverrides } = params;
  const next = cloneSnapshot(snapshot);
  const placed: PlacedMapItem = {
    id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    itemId: item.id,
    label: objectOverrides[item.id]?.label ?? item.label,
    kindHint: item.kindHint,
    paletteKind: item.paletteKind as PlacedMapItem['paletteKind'],
    spriteKey: item.spriteKey,
    x,
    y,
    radius: objectOverrides[item.id]?.radius ?? item.defaultRadius,
    drawSize: objectOverrides[item.id]?.drawSize ?? item.drawSize,
    color: item.previewColor,
    team: item.team,
    blocksPathfinding: item.paletteKind === 'prop' || item.paletteKind === 'building',
  };
  next.placedItems.push(placed);

  if (mirrorSymmetry) {
    const mirroredItem = swapTeamItem(item);
    const mx = WORLD_WIDTH - x;
    const my = WORLD_HEIGHT - y;
    if (Math.hypot(mx - x, my - y) > 12) {
      next.placedItems.push({
        id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-m`,
        itemId: mirroredItem.id,
        label: mirroredItem.label,
        kindHint: mirroredItem.kindHint,
        paletteKind: mirroredItem.paletteKind as PlacedMapItem['paletteKind'],
        spriteKey: mirroredItem.spriteKey,
        x: mx,
        y: my,
        radius: objectOverrides[mirroredItem.id]?.radius ?? mirroredItem.defaultRadius,
        drawSize: objectOverrides[mirroredItem.id]?.drawSize ?? mirroredItem.drawSize,
        color: mirroredItem.previewColor,
        team: mirroredItem.team,
        blocksPathfinding:
          mirroredItem.paletteKind === 'prop' || mirroredItem.paletteKind === 'building',
      });
    }
  }

  return {
    next,
    placed,
    entity: {
      id: placed.id,
      source: 'placed',
      title: placed.label,
      kind: placed.kindHint,
      behavior: 'Placed object',
      x,
      y,
      radius: placed.radius,
      team: placed.team,
      blocksPathfinding: placed.blocksPathfinding,
      spriteKey: placed.spriteKey,
    },
  };
}

export function eraseAtPointSnapshot(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  effectiveDebrisByTile: Map<string, string>;
  baseDebrisByTile: Map<string, string>;
  x: number;
  y: number;
  col: number;
  row: number;
  mirrorSymmetry: boolean;
}): { next: EditorSnapshot | null; message: string } {
  const {
    baseMap,
    snapshot,
    effectiveDebrisByTile,
    baseDebrisByTile,
    x,
    y,
    col,
    row,
    mirrorSymmetry,
  } = params;
  const next = cloneSnapshot(snapshot);
  const mirroredX = WORLD_WIDTH - x;
  const mirroredY = WORLD_HEIGHT - y;
  const mirroredCol = WORLD_TILES_X - 1 - col;
  const mirroredRow = WORLD_TILES_Y - 1 - row;
  const hasDistinctMirror = mirrorSymmetry && Math.hypot(mirroredX - x, mirroredY - y) > 12;

  const hitPlacedIdx = [...next.placedItems]
    .reverse()
    .findIndex((p) => Math.hypot(p.x - x, p.y - y) <= Math.max(28, p.radius));
  if (hitPlacedIdx >= 0) {
    const realIdx = next.placedItems.length - 1 - hitPlacedIdx;
    const removed = next.placedItems[realIdx];
    next.placedItems.splice(realIdx, 1);
    if (hasDistinctMirror) {
      const mirroredIdx = next.placedItems.findIndex(
        (item) =>
          Math.hypot(item.x - mirroredX, item.y - mirroredY) <=
          Math.max(12, Math.min(32, removed.radius * 0.25))
      );
      if (mirroredIdx >= 0) next.placedItems.splice(mirroredIdx, 1);
    }
    return {
      next,
      message: `Erased placed ${removed.label} at (${removed.x}, ${removed.y})${
        hasDistinctMirror ? ' and its mirrored object' : ''
      }.`,
    };
  }

  const key = `${col},${row}`;
  const mirroredKey = `${mirroredCol},${mirroredRow}`;
  if (effectiveDebrisByTile.has(key) || (mirrorSymmetry && effectiveDebrisByTile.has(mirroredKey))) {
    if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
    else delete next.paintedDebris[key];
    if (mirrorSymmetry) {
      if (baseDebrisByTile.has(mirroredKey)) next.paintedDebris[mirroredKey] = '';
      else delete next.paintedDebris[mirroredKey];
    }
    return {
      next,
      message: `Erased floor debris at tile (${col}, ${row})${mirrorSymmetry ? ' + mirrored' : ''}.`,
    };
  }

  if (next.paintedTiles[key] || (mirrorSymmetry && next.paintedTiles[mirroredKey])) {
    delete next.paintedTiles[key];
    if (mirrorSymmetry) delete next.paintedTiles[mirroredKey];
    return {
      next,
      message: `Reset painted terrain tile (${col}, ${row}) to map default${
        mirrorSymmetry ? ' + mirrored' : ''
      }.`,
    };
  }

  const baseObstacles = baseMap.obstacles ?? [];
  const obsIdx = baseObstacles.findIndex(
    (obs, idx) =>
      !next.removedObstacleIndices.includes(idx) &&
      Math.hypot(obs.x - x, obs.y - y) <= Math.max(24, obs.radius)
  );
  if (obsIdx >= 0) {
    next.removedObstacleIndices.push(obsIdx);
    if (hasDistinctMirror) {
      const obstacle = baseObstacles[obsIdx];
      const mirroredIdx = baseObstacles.findIndex(
        (candidate, index) =>
          index !== obsIdx &&
          !next.removedObstacleIndices.includes(index) &&
          Math.hypot(
            candidate.x - (WORLD_WIDTH - obstacle.x),
            candidate.y - (WORLD_HEIGHT - obstacle.y)
          ) <= Math.max(24, candidate.radius)
      );
      if (mirroredIdx >= 0) next.removedObstacleIndices.push(mirroredIdx);
    }
    return {
      next,
      message: `Erased ${baseObstacles[obsIdx].kind} obstacle${
        hasDistinctMirror ? ' and its mirrored obstacle' : ''
      }.`,
    };
  }

  const buildingIdx = baseMap.buildings.landmarks.findIndex(
    (building, idx) =>
      !next.removedBuildingIndices.includes(idx) &&
      Math.hypot(building.x - x, building.y - y) <= Math.max(24, building.radius)
  );
  if (buildingIdx >= 0) {
    next.removedBuildingIndices.push(buildingIdx);
    if (hasDistinctMirror) {
      const building = baseMap.buildings.landmarks[buildingIdx];
      const mirroredIdx = baseMap.buildings.landmarks.findIndex(
        (candidate, index) =>
          index !== buildingIdx &&
          !next.removedBuildingIndices.includes(index) &&
          Math.hypot(
            candidate.x - (WORLD_WIDTH - building.x),
            candidate.y - (WORLD_HEIGHT - building.y)
          ) <= Math.max(24, candidate.radius)
      );
      if (mirroredIdx >= 0) next.removedBuildingIndices.push(mirroredIdx);
    }
    return {
      next,
      message: `Erased ${baseMap.buildings.landmarks[buildingIdx].kind} building${
        hasDistinctMirror ? ' and its mirrored building' : ''
      }.`,
    };
  }

  const campHit = baseMap.camps.find(
    (c) => !next.removedCampIds.includes(c.id) && Math.hypot(c.x - x, c.y - y) <= 44
  );
  if (campHit) {
    next.removedCampIds.push(campHit.id);
    if (hasDistinctMirror) {
      const mirroredCamp = baseMap.camps.find(
        (candidate) =>
          candidate.id !== campHit.id &&
          !next.removedCampIds.includes(candidate.id) &&
          Math.hypot(
            candidate.x - (WORLD_WIDTH - campHit.x),
            candidate.y - (WORLD_HEIGHT - campHit.y)
          ) <= 44
      );
      if (mirroredCamp) next.removedCampIds.push(mirroredCamp.id);
    }
    return {
      next,
      message: `Erased ${campHit.name} camp${hasDistinctMirror ? ' and its mirrored camp' : ''}.`,
    };
  }

  return { next: null, message: `Nothing erasable at tile (${col}, ${row}).` };
}

export function collectObjectsInSelection(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  layersVisible: Record<LayerKey, boolean>;
  end: { x: number; y: number };
  left: number;
  right: number;
  top: number;
  bottom: number;
  isClick: boolean;
}): SelectedMapEntity[] {
  const { baseMap, snapshot, layersVisible, end, left, right, top, bottom, isClick } = params;
  const intersectsSelection = (x: number, y: number, radius = 0) =>
    x + radius >= left && x - radius <= right && y + radius >= top && y - radius <= bottom;

  const selected: SelectedMapEntity[] = [];

  if (layersVisible.obstacles) {
    (baseMap.obstacles ?? []).forEach((obstacle, index) => {
      if (snapshot.removedObstacleIndices.includes(index)) return;
      const hit = isClick
        ? Math.hypot(obstacle.x - end.x, obstacle.y - end.y) <= Math.max(24, obstacle.radius)
        : intersectsSelection(obstacle.x, obstacle.y, obstacle.radius);
      if (!hit) return;
      const isMine = obstacle.kind === 'goldMine';
      const isBuilding = obstacle.kind.startsWith('building') || obstacle.kind === 'forgeBuilding';
      selected.push({
        id: String(index),
        source: 'obstacle',
        title: obstacle.kind,
        kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
        behavior: isBuilding ? 'Built-in map building' : 'Built-in map obstacle',
        x: Math.round(obstacle.x),
        y: Math.round(obstacle.y),
        radius: obstacle.radius,
        blocksPathfinding: obstacle.blocksPathfinding,
        spriteKey:
          obstacle.kind === 'forgeBuilding'
            ? obstacle.team === 'red'
              ? 'forgered'
              : 'forgeblue'
            : obstacle.kind,
      });
    });
  }

  if (layersVisible.buildings) {
    baseMap.buildings.landmarks.forEach((building, index) => {
      if (snapshot.removedBuildingIndices.includes(index)) return;
      const hit = isClick
        ? Math.hypot(building.x - end.x, building.y - end.y) <= Math.max(24, building.radius)
        : intersectsSelection(building.x, building.y, building.radius);
      if (!hit) return;
      const isMine = building.kind === 'goldMine';
      selected.push({
        id: String(index),
        source: 'building',
        title: building.kind,
        kind: isMine ? 'Gold Mine' : 'Landmark Building',
        behavior: 'Built-in map building',
        x: Math.round(building.x),
        y: Math.round(building.y),
        radius: building.radius,
        blocksPathfinding: building.blocksPathfinding,
        spriteKey:
          building.kind === 'forgeBuilding'
            ? building.team === 'red'
              ? 'forgered'
              : 'forgeblue'
            : building.kind,
      });
    });

    (['blue', 'red'] as const).forEach((team) => {
      const teamLabel = team === 'blue' ? 'Blue' : 'Red';
      const structures = [
        {
          id: `fountain-${team}`,
          title: `${teamLabel} Fountain`,
          kind: 'Citadel Spawn',
          point: baseMap.buildings.fountains[team],
          spriteKey: `fountain${team}`,
        },
        {
          id: `forge-${team}`,
          title: `${teamLabel} Forge`,
          kind: 'Item Shop',
          point: baseMap.buildings.forges[team],
          spriteKey: `forge${team}`,
        },
        {
          id: `tower-${team}`,
          title: `${teamLabel} Tower`,
          kind: 'Defense Turret',
          point: baseMap.buildings.towers[team],
          spriteKey: `tower${team}`,
        },
      ];
      structures.forEach(({ id, title, kind, point, spriteKey }) => {
        const r = point.radius ?? 42;
        const hit = isClick
          ? Math.hypot(point.x - end.x, point.y - end.y) <= Math.max(32, r)
          : intersectsSelection(point.x, point.y, r);
        if (!hit) return;
        selected.push({
          id,
          source: 'structure',
          title,
          kind,
          behavior: 'Core map structure',
          x: point.x,
          y: point.y,
          radius: r,
          team,
          spriteKey,
        });
      });
    });
  }

  if (layersVisible.camps) {
    baseMap.camps.forEach((camp) => {
      if (snapshot.removedCampIds.includes(camp.id)) return;
      const hit = isClick
        ? Math.hypot(camp.x - end.x, camp.y - end.y) <= 44
        : intersectsSelection(camp.x, camp.y, 44);
      if (!hit) return;
      selected.push({
        id: camp.id,
        source: 'camp',
        title: camp.name,
        kind: `Jungle Camp (${camp.count}× ${camp.kind})`,
        behavior: 'Built-in neutral camp',
        x: camp.x,
        y: camp.y,
        radius: camp.kind === 'lion' ? 36 : 24,
        spriteKey: `creep_${camp.kind}`,
      });
    });
  }

  if (
    (layersVisible.buildings || layersVisible.lane) &&
    (isClick
      ? Math.hypot(
          baseMap.buildings.centerPlaza.x - end.x,
          baseMap.buildings.centerPlaza.y - end.y
        ) <= 28
      : intersectsSelection(baseMap.buildings.centerPlaza.x, baseMap.buildings.centerPlaza.y, 190))
  ) {
    selected.push({
      source: 'structure',
      title: 'Center Plaza',
      kind: 'Lane Objective Hub',
      behavior: 'Built-in map landmark',
      x: baseMap.buildings.centerPlaza.x,
      y: baseMap.buildings.centerPlaza.y,
      radius: 190,
      spriteKey: 'stone0',
    });
  }

  snapshot.placedItems.forEach((placed) => {
    const visible =
      placed.paletteKind === 'prop'
        ? layersVisible.obstacles
        : placed.paletteKind === 'building'
          ? layersVisible.buildings
          : layersVisible.camps;
    if (!visible) return;
    const r = Math.max(placed.radius, placed.drawSize / 2);
    const hit = isClick
      ? Math.hypot(placed.x - end.x, placed.y - end.y) <= Math.max(24, r)
      : intersectsSelection(placed.x, placed.y, r);
    if (!hit) return;
    selected.push({
      id: placed.id,
      source: 'placed',
      title: placed.label,
      kind: placed.kindHint,
      behavior: 'Placed on map',
      x: placed.x,
      y: placed.y,
      radius: placed.radius,
      team: placed.team,
      blocksPathfinding: placed.blocksPathfinding,
      spriteKey: placed.spriteKey,
    });
  });

  return isClick && selected.length > 1 ? [selected[selected.length - 1]] : selected;
}

interface ObjectEditorPanelProps {
  objectEditorItem: PaletteItem;
  objectEditorItemId: string;
  objectOverrides: Record<string, ObjectOverride>;
  tileSpriteUrls: Record<string, string>;
  onSelectItemId: (id: string) => void;
  onUpdateOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
}

export const ObjectEditorPanel: React.FC<ObjectEditorPanelProps> = ({
  objectEditorItem,
  objectEditorItemId,
  objectOverrides,
  tileSpriteUrls,
  onSelectItemId,
  onUpdateOverrides,
}) => (
  <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
        <Trees size={13} className="shrink-0" />
        <span>OBJECT EDITOR</span>
      </div>
      <span className="text-[8px] text-[#c7baaa] truncate">{objectEditorItem.kindHint}</span>
    </div>
    <div className="rpg-well p-2 flex flex-col gap-2 text-[9px]">
      <div className="flex items-center gap-2">
        <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
          <img
            src={tileSpriteUrls[objectEditorItem.id]}
            alt={objectEditorItem.label}
            className="pixel-img max-w-8 max-h-8 object-contain"
          />
        </div>
        <label className="min-w-0 flex-1 text-[9px] text-[#d4c3a2] flex flex-col gap-1">
          <span>Object / unit</span>
          <select
            value={objectEditorItemId}
            onChange={(event) => onSelectItemId(event.target.value)}
            className="rpg-well w-full px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          >
            <optgroup label="Props">
              {PROP_ITEMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Units and buildings">
              {UNIT_ITEMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>
      <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
        <span>Display name</span>
        <input
          value={objectOverrides[objectEditorItem.id]?.label ?? objectEditorItem.label}
          onChange={(event) =>
            onUpdateOverrides((current) => ({
              ...current,
              [objectEditorItem.id]: {
                label: event.target.value,
                radius:
                  current[objectEditorItem.id]?.radius ?? objectEditorItem.defaultRadius,
                drawSize: current[objectEditorItem.id]?.drawSize ?? objectEditorItem.drawSize,
              },
            }))
          }
          className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['Collision radius', 'radius', objectEditorItem.defaultRadius],
            ['Sprite size', 'drawSize', objectEditorItem.drawSize],
          ] as const
        ).map(([label, property, defaultValue]) => (
          <label key={property} className="text-[9px] text-[#d4c3a2] flex flex-col gap-1">
            <span>{label}</span>
            <input
              type="number"
              min="1"
              max="500"
              value={objectOverrides[objectEditorItem.id]?.[property] ?? defaultValue}
              onChange={(event) =>
                onUpdateOverrides((current) => ({
                  ...current,
                  [objectEditorItem.id]: {
                    label: current[objectEditorItem.id]?.label ?? objectEditorItem.label,
                    radius:
                      property === 'radius'
                        ? Math.max(1, Number(event.target.value) || 1)
                        : current[objectEditorItem.id]?.radius ?? objectEditorItem.defaultRadius,
                    drawSize:
                      property === 'drawSize'
                        ? Math.max(1, Number(event.target.value) || 1)
                        : current[objectEditorItem.id]?.drawSize ?? objectEditorItem.drawSize,
                  },
                }))
              }
              className="rpg-well px-1.5 py-1 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
            />
          </label>
        ))}
      </div>
      <p className="text-[8px] text-[#c7baaa] m-0">
        Applied to new placements in this editor session.
      </p>
    </div>
  </section>
);

interface ObjectLayerOptionsProps {
  layerSettings: MapEditorLayerSettings;
  onUpdateObjectsSettings: (
    updater: (current: MapEditorLayerSettings['objects']) => MapEditorLayerSettings['objects']
  ) => void;
  onToggleProceduralUnitType: (itemId: string) => void;
}

export const ObjectLayerOptions: React.FC<ObjectLayerOptionsProps> = ({
  layerSettings,
  onUpdateObjectsSettings,
  onToggleProceduralUnitType,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={layerSettings.objects.procedural}
        onChange={(event) =>
          onUpdateObjectsSettings((current) => ({
            ...current,
            procedural: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Procedural object spread
    </label>
    <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
      <span>Units to spread</span>
      <input
        type="number"
        min="0"
        max="100"
        value={layerSettings.objects.spreadCount}
        disabled={!layerSettings.objects.procedural}
        onChange={(event) =>
          onUpdateObjectsSettings((current) => ({
            ...current,
            spreadCount: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
          }))
        }
        className="rpg-well w-14 px-1 py-0.5 text-right text-[9px] disabled:opacity-45"
      />
    </label>
    <div className="grid grid-cols-2 gap-1">
      {(['random', 'chess'] as const).map((pattern) => (
        <button
          key={pattern}
          type="button"
          disabled={!layerSettings.objects.procedural}
          onClick={() =>
            onUpdateObjectsSettings((current) => ({
              ...current,
              pattern,
            }))
          }
          aria-pressed={layerSettings.objects.pattern === pattern}
          className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
            layerSettings.objects.pattern === pattern ? 'rpg-btn-active' : ''
          }`}
        >
          {pattern}
        </button>
      ))}
    </div>
    <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
      {(['heroes', 'minions', 'neutrals', 'buildings'] as UnitTab[]).map((tab) => (
        <div key={tab}>
          <div className="text-[8px] uppercase text-[#b7d68b]">{tab}</div>
          {UNIT_ITEMS.filter((item) => item.unitTab === tab).map((item) => (
            <label key={item.id} className="flex items-center gap-1 text-[8px] text-[#d4c3a2]">
              <input
                type="checkbox"
                checked={layerSettings.objects.unitTypes.includes(item.id)}
                disabled={!layerSettings.objects.procedural}
                onChange={() => onToggleProceduralUnitType(item.id)}
                className="rpg-checkbox"
              />
              <span className="truncate">{item.label}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  </div>
);

interface ObjectPaletteControlsProps {
  unitTab: UnitTab;
  onSelectObjectTab: (tab: UnitTab) => void;
  visibleUnitItems: PaletteItem[];
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
}

export const ObjectPaletteControls: React.FC<ObjectPaletteControlsProps> = ({
  unitTab,
  onSelectObjectTab,
  visibleUnitItems,
  renderPaletteButton,
}) => (
  <>
    <div className="grid grid-cols-3 gap-1">
      {(['props', 'heroes', 'minions', 'neutrals', 'buildings'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          onClick={() => onSelectObjectTab(tab)}
          aria-pressed={unitTab === tab}
          className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
            unitTab === tab ? 'rpg-btn-active' : ''
          }`}
        >
          {tab}
        </button>
      ))}
    </div>

    <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
      {visibleUnitItems.map(renderPaletteButton)}
    </div>
  </>
);

interface ObjectsSvgLayerProps {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  layersVisible: Record<LayerKey, boolean>;
  activeTool: EditorToolId;
  editorMode: EditorMode;
  selectedEntity: SelectedMapEntity;
  proceduralObjects: ProceduralMapObject[];
  tileSpriteUrls: Record<string, string>;
  getEditorSpriteDimensions: (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => { width: number; height: number };
  renderMapSprite: (
    spriteKey: string,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pointerEvents?: React.SVGProps<SVGImageElement>['pointerEvents']
  ) => React.ReactNode;
  isBoxSelected: (source: SelectedMapEntity['source'], id: string | undefined) => boolean;
  onSelectMapObject: (e: React.MouseEvent, entity: SelectedMapEntity) => void;
}

export const ObjectsSvgLayer: React.FC<ObjectsSvgLayerProps> = ({
  baseMap,
  snapshot,
  layersVisible,
  activeTool,
  editorMode,
  selectedEntity,
  proceduralObjects,
  tileSpriteUrls,
  getEditorSpriteDimensions,
  renderMapSprite,
  isBoxSelected,
  onSelectMapObject,
}) => (
  <>
    {layersVisible.obstacles && (
      <g>
        {(baseMap.obstacles ?? []).map((obs, idx) => {
          if (snapshot.removedObstacleIndices.includes(idx)) return null;
          const isMine = obs.kind === 'goldMine';
          const isBuilding = obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
          const obsSelectable = activeTool !== 'select' || editorMode === 'objects';
          const spriteKey =
            obs.kind === 'forgeBuilding'
              ? obs.team === 'red'
                ? 'forgered'
                : 'forgeblue'
              : obs.kind;
          const dimensions = getEditorSpriteDimensions(
            spriteKey,
            obs.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
          );
          return (
            <g
              key={`${obs.kind}-${idx}`}
              pointerEvents={obsSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: String(idx),
                  source: 'obstacle',
                  title: obs.kind,
                  kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
                  behavior: 'Built-in map obstacle',
                  x: Math.round(obs.x),
                  y: Math.round(obs.y),
                  radius: obs.radius,
                  blocksPathfinding: obs.blocksPathfinding,
                  spriteKey,
                })
              }
            >
              {renderMapSprite(
                spriteKey,
                `obstacle-${obs.kind}-${idx}`,
                obs.x,
                obs.y,
                dimensions.width,
                dimensions.height,
                obsSelectable ? 'all' : 'none'
              )}
            </g>
          );
        })}
      </g>
    )}

    {layersVisible.camps && (
      <g>
        {baseMap.camps.map((camp) => {
          if (snapshot.removedCampIds.includes(camp.id)) return null;
          const spriteKey = `creep_${camp.kind}`;
          const dimensions = getEditorSpriteDimensions(spriteKey);
          const campSelectable = activeTool !== 'select' || editorMode === 'objects';
          return (
            <g
              key={camp.id}
              pointerEvents={campSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: camp.id,
                  source: 'camp',
                  title: camp.name,
                  kind: `Jungle Camp (${camp.count}× ${camp.kind})`,
                  behavior: 'Built-in neutral camp',
                  x: camp.x,
                  y: camp.y,
                  radius: camp.kind === 'lion' ? 36 : 24,
                  spriteKey,
                })
              }
            >
              {renderMapSprite(
                spriteKey,
                `camp-${camp.id}`,
                camp.x,
                camp.y,
                dimensions.width,
                dimensions.height,
                campSelectable ? 'all' : 'none'
              )}
            </g>
          );
        })}
      </g>
    )}

    {layersVisible.buildings && (
      <g>
        {baseMap.buildings.landmarks.map((building, index) => {
          if (snapshot.removedBuildingIndices.includes(index)) return null;
          const isMine = building.kind === 'goldMine';
          const buildingSelectable = activeTool !== 'select' || editorMode === 'objects';
          const spriteKey =
            building.kind === 'forgeBuilding'
              ? building.team === 'red'
                ? 'forgered'
                : 'forgeblue'
              : building.kind;
          const dimensions = getEditorSpriteDimensions(
            spriteKey,
            building.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
          );
          return (
            <g
              key={`landmark-${building.kind}-${index}`}
              pointerEvents={buildingSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: String(index),
                  source: 'building',
                  title: building.kind,
                  kind: isMine ? 'Gold Mine' : 'Landmark Building',
                  behavior: 'Built-in map building',
                  x: building.x,
                  y: building.y,
                  radius: building.radius,
                  blocksPathfinding: building.blocksPathfinding,
                  spriteKey,
                })
              }
            >
              {renderMapSprite(
                spriteKey,
                `landmark-${building.kind}-${index}`,
                building.x,
                building.y,
                dimensions.width,
                dimensions.height,
                buildingSelectable ? 'all' : 'none'
              )}
            </g>
          );
        })}
        {(['blue', 'red'] as const).map((team) => {
          const fountain = baseMap.buildings.fountains[team];
          const forge = baseMap.buildings.forges[team];
          const tower = baseMap.buildings.towers[team];
          const structureSelectable = activeTool !== 'select' || editorMode === 'objects';
          const structures = [
            {
              id: `fountain-${team}`,
              title: `${team === 'blue' ? 'Blue' : 'Red'} Fountain`,
              kind: 'Citadel Spawn',
              point: fountain,
              spriteKey: `fountain${team}`,
              dimensions: { width: 96, height: 96 },
            },
            {
              id: `forge-${team}`,
              title: `${team === 'blue' ? 'Blue' : 'Red'} Forge`,
              kind: 'Item Shop',
              point: forge,
              spriteKey: `forge${team}`,
              dimensions: { width: 56, height: 68 },
            },
            {
              id: `tower-${team}`,
              title: `${team === 'blue' ? 'Blue' : 'Red'} Tower`,
              kind: 'Defense Turret',
              point: tower,
              spriteKey: `tower${team}`,
              dimensions: { width: 80, height: 120 },
            },
          ];
          return (
            <g key={team}>
              {structures.map(({ id, title, kind, point, spriteKey, dimensions }) => (
                <g
                  key={`${spriteKey}-${team}`}
                  pointerEvents={structureSelectable ? undefined : 'none'}
                  onClick={(e) =>
                    onSelectMapObject(e, {
                      id,
                      source: 'structure',
                      title,
                      kind,
                      behavior: 'Core base structure',
                      x: point.x,
                      y: point.y,
                      radius: point.radius,
                      team,
                      spriteKey,
                    })
                  }
                >
                  {renderMapSprite(
                    spriteKey,
                    `${spriteKey}-${team}`,
                    point.x,
                    point.y,
                    dimensions.width,
                    dimensions.height,
                    structureSelectable ? 'all' : 'none'
                  )}
                </g>
              ))}
            </g>
          );
        })}
      </g>
    )}

    <g>
      {snapshot.placedItems.map((placed) => {
        const visible =
          placed.paletteKind === 'prop'
            ? layersVisible.obstacles
            : placed.paletteKind === 'building'
              ? layersVisible.buildings
              : layersVisible.camps;
        if (!visible) return null;
        const placedSelectable = activeTool !== 'select' || editorMode === 'objects';
        const selected = selectedEntity.id === placed.id || isBoxSelected('placed', placed.id);
        return (
          <g
            key={placed.id}
            pointerEvents={placedSelectable ? undefined : 'none'}
            onClick={(e) =>
              onSelectMapObject(e, {
                id: placed.id,
                source: 'placed',
                title: placed.label,
                kind: placed.kindHint,
                behavior: 'Placed on map',
                x: placed.x,
                y: placed.y,
                radius: placed.radius,
                team: placed.team,
                blocksPathfinding: placed.blocksPathfinding,
                spriteKey: placed.spriteKey,
              })
            }
          >
            {selected && (
              <circle
                cx={placed.x}
                cy={placed.y}
                r={Math.max(20, placed.radius)}
                fill="none"
                stroke="#fde047"
                strokeWidth={7}
                pointerEvents="none"
              />
            )}
            {renderMapSprite(
              placed.spriteKey,
              `placed-${placed.id}`,
              placed.x,
              placed.y,
              placed.drawSize,
              placed.drawSize,
              placedSelectable ? 'all' : 'none'
            )}
          </g>
        );
      })}
    </g>

    {layersVisible.camps && proceduralObjects.length > 0 && (
      <g pointerEvents="none">
        {proceduralObjects.map((placed) => {
          const item = UNIT_ITEMS.find((candidate) => candidate.id === placed.itemId);
          if (!item) return null;
          const url = tileSpriteUrls[item.id];
          return (
            <g key={placed.id}>
              {url &&
                renderMapSprite(
                  item.id,
                  `procedural-${placed.id}`,
                  placed.x,
                  placed.y,
                  item.drawSize,
                  item.drawSize
                )}
            </g>
          );
        })}
      </g>
    )}
  </>
);
