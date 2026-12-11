import React, { useState } from 'react';
import { Check, Minus, Pencil, Plus, RotateCcw, Trees } from 'lucide-react';
import type { SpriteSheetEntry } from '../../game/atlas';
import {
  CELL_SIZE,
  MapData,
  MapMirrorAxis,
  MapUnitStats,
  ProceduralMapObject,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  DEBRIS_ITEMS,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  getDefaultUnitStats,
  mirrorGridCell,
  mirrorWorldPoint,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
  PlacedMapItem,
  SelectedMapEntity,
  UnitTab,
} from './types';

export function swapTeamItem(
  item: PaletteItem,
  paletteItems: PaletteItem[] = ALL_PALETTE_ITEMS
): PaletteItem {
  if (!item.team) return item;
  const targetTeam = item.team === 'blue' ? 'red' : 'blue';
  if (item.id.includes('blue') || item.id.includes('red')) {
    const swappedId = item.id.replace(item.team, targetTeam);
    return paletteItems.find((p) => p.id === swappedId) ?? item;
  }
  return item;
}

export function placeObjectSnapshot(params: {
  snapshot: EditorSnapshot;
  item: PaletteItem;
  x: number;
  y: number;
  mirrorSymmetry: boolean;
  mirrorAxis?: MapMirrorAxis;
  objectOverrides: Record<string, ObjectOverride>;
  paletteItems?: PaletteItem[];
  worldWidth?: number;
  worldHeight?: number;
}): { next: EditorSnapshot; placed: PlacedMapItem; entity: SelectedMapEntity } {
  const {
    snapshot,
    item,
    x,
    y,
    mirrorSymmetry,
    mirrorAxis = 'diagonal_point',
    objectOverrides,
    paletteItems,
    worldWidth = WORLD_WIDTH,
    worldHeight = WORLD_HEIGHT,
  } = params;
  const next = cloneSnapshot(snapshot);
  const override = objectOverrides[item.id];
  const resolvedTeam =
    override?.stats?.team === 'blue' || override?.stats?.team === 'red'
      ? override.stats.team
      : item.team;
  const resolvedBlocks =
    override?.stats?.blocksPathfinding ??
    (item.paletteKind === 'prop' || item.paletteKind === 'building');
  const placed: PlacedMapItem = {
    id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    itemId: item.id,
    label: override?.label ?? item.label,
    kindHint: item.kindHint,
    paletteKind: item.paletteKind as PlacedMapItem['paletteKind'],
    spriteKey: override?.spriteKey ?? item.spriteKey,
    x,
    y,
    radius: override?.radius ?? item.defaultRadius,
    drawSize: override?.drawSize ?? item.drawSize,
    color: item.previewColor,
    team: resolvedTeam,
    blocksPathfinding: resolvedBlocks,
  };
  next.placedItems.push(placed);

  if (mirrorSymmetry) {
    const mirroredItem = swapTeamItem(item, paletteItems);
    const mirrorOverride = objectOverrides[mirroredItem.id];
    const { x: mx, y: my } = mirrorWorldPoint(x, y, worldWidth, worldHeight, mirrorAxis);
    if (Math.hypot(mx - x, my - y) > 12) {
      next.placedItems.push({
        id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-m`,
        itemId: mirroredItem.id,
        label: mirrorOverride?.label ?? mirroredItem.label,
        kindHint: mirroredItem.kindHint,
        paletteKind: mirroredItem.paletteKind as PlacedMapItem['paletteKind'],
        spriteKey: mirrorOverride?.spriteKey ?? mirroredItem.spriteKey,
        x: mx,
        y: my,
        radius: mirrorOverride?.radius ?? mirroredItem.defaultRadius,
        drawSize: mirrorOverride?.drawSize ?? mirroredItem.drawSize,
        color: mirroredItem.previewColor,
        team: mirroredItem.team,
        blocksPathfinding:
          mirrorOverride?.stats?.blocksPathfinding ??
          (mirroredItem.paletteKind === 'prop' || mirroredItem.paletteKind === 'building'),
      });
    }
  }

  return {
    next,
    placed,
    entity: {
      id: placed.id,
      itemId: placed.itemId,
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
  mirrorAxis?: MapMirrorAxis;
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
    mirrorAxis = 'diagonal_point',
  } = params;
  const cellSize = baseMap.world?.cellSize || CELL_SIZE;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const worldWidth = worldTilesX * cellSize;
  const worldHeight = worldTilesY * cellSize;
  const next = cloneSnapshot(snapshot);
  const { x: mirroredX, y: mirroredY } = mirrorWorldPoint(
    x,
    y,
    worldWidth,
    worldHeight,
    mirrorAxis
  );
  const { col: mirroredCol, row: mirroredRow } = mirrorGridCell(
    col,
    row,
    worldTilesX,
    worldTilesY,
    mirrorAxis
  );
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
      const mirroredObs = mirrorWorldPoint(
        obstacle.x,
        obstacle.y,
        worldWidth,
        worldHeight,
        mirrorAxis
      );
      const mirroredIdx = baseObstacles.findIndex(
        (candidate, index) =>
          index !== obsIdx &&
          !next.removedObstacleIndices.includes(index) &&
          Math.hypot(candidate.x - mirroredObs.x, candidate.y - mirroredObs.y) <=
            Math.max(24, candidate.radius)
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
      const mirroredBldg = mirrorWorldPoint(
        building.x,
        building.y,
        worldWidth,
        worldHeight,
        mirrorAxis
      );
      const mirroredIdx = baseMap.buildings.landmarks.findIndex(
        (candidate, index) =>
          index !== buildingIdx &&
          !next.removedBuildingIndices.includes(index) &&
          Math.hypot(candidate.x - mirroredBldg.x, candidate.y - mirroredBldg.y) <=
            Math.max(24, candidate.radius)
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
      const mirroredCampPt = mirrorWorldPoint(
        campHit.x,
        campHit.y,
        worldWidth,
        worldHeight,
        mirrorAxis
      );
      const mirroredCamp = baseMap.camps.find(
        (candidate) =>
          candidate.id !== campHit.id &&
          !next.removedCampIds.includes(candidate.id) &&
          Math.hypot(candidate.x - mirroredCampPt.x, candidate.y - mirroredCampPt.y) <= 44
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
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  effectiveDebrisByTile?: Map<string, string>;
  end: { x: number; y: number };
  left: number;
  right: number;
  top: number;
  bottom: number;
  isClick: boolean;
}): SelectedMapEntity[] {
  const {
    baseMap,
    snapshot,
    objectLayersVisible,
    effectiveDebrisByTile,
    end,
    left,
    right,
    top,
    bottom,
    isClick,
  } = params;
  const intersectsSelection = (x: number, y: number, radius = 0) =>
    x + radius >= left && x - radius <= right && y + radius >= top && y - radius <= bottom;

  const selected: SelectedMapEntity[] = [];

  if (effectiveDebrisByTile && objectLayersVisible.debris) {
    const cellSize = baseMap.world?.cellSize || CELL_SIZE;
    effectiveDebrisByTile.forEach((debrisKind, key) => {
      const [colStr, rowStr] = key.split(',');
      const col = Number(colStr);
      const row = Number(rowStr);
      const x = Math.round(col * cellSize + cellSize / 2);
      const y = Math.round(row * cellSize + cellSize / 2);
      const hit = isClick
        ? Math.hypot(x - end.x, y - end.y) <= Math.max(20, cellSize * 0.45)
        : intersectsSelection(x, y, 14);
      if (!hit) return;
      const debrisDef = DEBRIS_ITEMS.find((item) => item.id === debrisKind);
      selected.push({
        id: key,
        itemId: debrisKind,
        source: 'debris',
        title: debrisDef?.label ?? debrisKind,
        kind: 'Floor Debris',
        behavior: 'Drag to move or press Delete to remove',
        x,
        y,
        radius: 14,
        blocksPathfinding: false,
        spriteKey: debrisKind,
      });
    });
  }

  (baseMap.obstacles ?? []).forEach((obstacle, index) => {
    if (snapshot.removedObstacleIndices.includes(index)) return;
    const isMine = obstacle.kind === 'goldMine';
    const isBuilding = obstacle.kind.startsWith('building') || obstacle.kind === 'forgeBuilding';
    const isVisible = isMine || isBuilding ? objectLayersVisible.buildings : objectLayersVisible.props;
    if (!isVisible) return;
    const hit = isClick
      ? Math.hypot(obstacle.x - end.x, obstacle.y - end.y) <= Math.max(24, obstacle.radius)
      : intersectsSelection(obstacle.x, obstacle.y, obstacle.radius);
    if (!hit) return;
    const spriteKey =
      obstacle.kind === 'forgeBuilding'
        ? obstacle.team === 'red'
          ? 'forgered'
          : 'forgeblue'
        : obstacle.kind;
    selected.push({
      id: String(index),
      itemId: spriteKey,
      source: 'obstacle',
      title: obstacle.kind,
      kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
      behavior: isBuilding ? 'Built-in map building' : 'Built-in map obstacle',
      x: Math.round(obstacle.x),
      y: Math.round(obstacle.y),
      radius: obstacle.radius,
      blocksPathfinding: obstacle.blocksPathfinding,
      spriteKey,
    });
  });

  if (objectLayersVisible.buildings) {
    baseMap.buildings.landmarks.forEach((building, index) => {
      if (snapshot.removedBuildingIndices.includes(index)) return;
      const hit = isClick
        ? Math.hypot(building.x - end.x, building.y - end.y) <= Math.max(24, building.radius)
        : intersectsSelection(building.x, building.y, building.radius);
      if (!hit) return;
      const isMine = building.kind === 'goldMine';
      const spriteKey =
        building.kind === 'forgeBuilding'
          ? building.team === 'red'
            ? 'forgered'
            : 'forgeblue'
          : building.kind;
      selected.push({
        id: String(index),
        itemId: spriteKey,
        source: 'building',
        title: building.kind,
        kind: isMine ? 'Gold Mine' : 'Landmark Building',
        behavior: 'Built-in map building',
        x: Math.round(building.x),
        y: Math.round(building.y),
        radius: building.radius,
        blocksPathfinding: building.blocksPathfinding,
        spriteKey,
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
          itemId: spriteKey,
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

  if (objectLayersVisible.neutrals) {
    baseMap.camps.forEach((camp) => {
      if (snapshot.removedCampIds.includes(camp.id)) return;
      const hit = isClick
        ? Math.hypot(camp.x - end.x, camp.y - end.y) <= 44
        : intersectsSelection(camp.x, camp.y, 44);
      if (!hit) return;
      selected.push({
        id: camp.id,
        itemId: `creep_${camp.kind}`,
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

  snapshot.placedItems.forEach((placed) => {
    const visible =
      placed.paletteKind === 'prop'
        ? objectLayersVisible.props
        : placed.paletteKind === 'hero'
          ? objectLayersVisible.heroes
          : placed.paletteKind === 'minion'
            ? objectLayersVisible.minions
            : placed.paletteKind === 'building'
              ? objectLayersVisible.buildings
              : objectLayersVisible.neutrals;
    if (!visible) return;
    const r = Math.max(placed.radius, placed.drawSize / 2);
    const hit = isClick
      ? Math.hypot(placed.x - end.x, placed.y - end.y) <= Math.max(24, r)
      : intersectsSelection(placed.x, placed.y, r);
    if (!hit) return;
    selected.push({
      id: placed.id,
      itemId: placed.itemId,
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

const NUMERIC_STAT_FIELDS: Array<{
  key: keyof MapUnitStats;
  label: string;
  min?: number;
  max?: number;
  step?: number;
}> = [
  { key: 'hp', label: 'Max HP', min: 1, max: 50000, step: 10 },
  { key: 'mana', label: 'Max Mana', min: 0, max: 10000, step: 10 },
  { key: 'manaPerLevel', label: 'Mana / Lvl', min: 0, max: 500, step: 1 },
  { key: 'ad', label: 'Attack Damage', min: 0, max: 5000, step: 1 },
  { key: 'adPerLevel', label: 'AD / Lvl', min: 0, max: 200, step: 0.5 },
  { key: 'armor', label: 'Armor', min: 0, max: 500, step: 1 },
  { key: 'attackRange', label: 'Attack Range', min: 0, max: 1200, step: 5 },
  { key: 'sightRange', label: 'Sight Range', min: 60, max: 2000, step: 10 },
  { key: 'attackSpeed', label: 'Attack Speed', min: 0, max: 10, step: 0.05 },
  { key: 'moveSpeed', label: 'Move Speed', min: 0, max: 800, step: 5 },
  { key: 'turnRate', label: 'Turn Rate', min: 0.5, max: 30, step: 0.2 },
  { key: 'respawnDuration', label: 'Respawn (s)', min: 0, max: 600, step: 1 },
  { key: 'goldReward', label: 'Gold Reward', min: 0, max: 5000, step: 5 },
  { key: 'xpReward', label: 'XP Reward', min: 0, max: 5000, step: 5 },
  { key: 'healingMultiplier', label: 'Heal Mult', min: 0, max: 20, step: 0.1 },
  { key: 'healRadius', label: 'Heal Radius', min: 0, max: 800, step: 10 },
];

interface ObjectEditorPanelProps {
  embedded?: boolean;
  objectEditorItem: PaletteItem;
  objectEditorItemId: string;
  propItems: PaletteItem[];
  debrisItems: PaletteItem[];
  unitItems: PaletteItem[];
  spriteEntries: SpriteSheetEntry[];
  objectOverrides: Record<string, ObjectOverride>;
  tileSpriteUrls: Record<string, string>;
  onSelectItemId: (id: string) => void;
  onUpdateOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  onResetItemOverride: (itemId: string) => void;
}

export const ObjectEditorPanel: React.FC<ObjectEditorPanelProps> = ({
  embedded = false,
  objectEditorItem,
  objectEditorItemId,
  propItems,
  debrisItems,
  unitItems,
  spriteEntries,
  objectOverrides,
  tileSpriteUrls,
  onSelectItemId,
  onUpdateOverrides,
  onResetItemOverride,
}) => {
  const currentOverride = objectOverrides[objectEditorItem.id];
  const defaultStats = getDefaultUnitStats(objectEditorItem);
  const effectiveStats: MapUnitStats = {
    ...defaultStats,
    ...(currentOverride?.stats ?? {}),
  };
  const effectiveSpriteKey = currentOverride?.spriteKey ?? objectEditorItem.spriteKey;
  const previewUrl = tileSpriteUrls[effectiveSpriteKey] ?? tileSpriteUrls[objectEditorItem.id];
  const visibleNumericFields = NUMERIC_STAT_FIELDS.filter(
    (field) => defaultStats[field.key] !== undefined || effectiveStats[field.key] !== undefined
  );

  const updateOverride = (
    updater: (prev: ObjectOverride) => ObjectOverride
  ) => {
    onUpdateOverrides((current) => {
      const existing: ObjectOverride = current[objectEditorItem.id] ?? {
        label: objectEditorItem.label,
        radius: objectEditorItem.defaultRadius,
        drawSize: objectEditorItem.drawSize,
        spriteKey: objectEditorItem.spriteKey,
        stats: { ...defaultStats },
      };
      return {
        ...current,
        [objectEditorItem.id]: updater(existing),
      };
    });
  };

  const updateStat = <K extends keyof MapUnitStats>(key: K, value: MapUnitStats[K]) => {
    updateOverride((prev) => ({
      ...prev,
      stats: {
        ...defaultStats,
        ...(prev.stats ?? {}),
        [key]: value,
      },
    }));
  };

  const innerContent = (
    <>
      {embedded && (
        <div className="flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
          <div className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] tracking-wider">
            <Trees size={11} className="shrink-0" />
            <span>OBJECT TEMPLATE</span>
          </div>
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-[8px] text-[#c7baaa] truncate">{objectEditorItem.kindHint}</span>
            {currentOverride && (
              <button
                type="button"
                onClick={() => onResetItemOverride(objectEditorItem.id)}
                title="Reset object properties to defaults"
                aria-label="Reset object properties"
                className="rpg-btn p-0.5 text-[8px] inline-flex items-center"
              >
                <RotateCcw size={10} />
              </button>
            )}
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
            {previewUrl && (
              <img
                src={previewUrl}
                alt={objectEditorItem.label}
                className="pixel-img max-w-8 max-h-8 object-contain"
              />
            )}
          </div>
          <label className="min-w-0 flex-1 text-[9px] text-[#d4c3a2] flex flex-col gap-1">
            <span>Object / unit</span>
            <select
              value={objectEditorItemId}
              onChange={(event) => onSelectItemId(event.target.value)}
              className="rpg-well w-full px-1.5 py-1 text-[9px] text-[#ffe9b3]"
            >
              <optgroup label="Props">
                {propItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {objectOverrides[item.id]?.label ?? item.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Debris">
                {debrisItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {objectOverrides[item.id]?.label ?? item.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Units and buildings">
                {unitItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {objectOverrides[item.id]?.label ?? item.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[#3b2d22] pt-1.5">
          <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5 col-span-2">
            <span>Display name</span>
            <input
              value={currentOverride?.label ?? objectEditorItem.label}
              onChange={(event) =>
                updateOverride((prev) => ({
                  ...prev,
                  label: event.target.value,
                }))
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            />
          </label>

          <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5">
            <span>Sprite</span>
            <select
              value={effectiveSpriteKey}
              onChange={(event) =>
                updateOverride((prev) => ({
                  ...prev,
                  spriteKey: event.target.value,
                }))
              }
              className="rpg-well w-full px-1 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              {spriteEntries.map((sprite) => (
                <option key={sprite.key} value={sprite.key}>
                  {sprite.key}
                </option>
              ))}
            </select>
          </label>

          <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5">
            <span>Sprite size</span>
            <input
              type="number"
              min="1"
              max="500"
              value={currentOverride?.drawSize ?? objectEditorItem.drawSize}
              onChange={(event) =>
                updateOverride((prev) => ({
                  ...prev,
                  drawSize: Math.max(1, Number(event.target.value) || 1),
                }))
              }
              className="rpg-well px-1.5 py-0.5 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
            />
          </label>
        </div>

        {(visibleNumericFields.length > 0 ||
          defaultStats.rangeType !== undefined ||
          defaultStats.team !== undefined ||
          defaultStats.blocksPathfinding !== undefined) && (
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
            <div className="text-[8px] uppercase tracking-wider text-[#b7d68b]">
              Unit Properties
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleNumericFields.map((field) => {
                const val = effectiveStats[field.key];
                return (
                  <label
                    key={field.key}
                    className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5"
                  >
                    <span className="truncate">{field.label}</span>
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      step={field.step ?? 1}
                      value={typeof val === 'number' ? val : 0}
                      onChange={(event) => {
                        const parsed = Number(event.target.value);
                        if (!Number.isFinite(parsed)) return;
                        const clamped = Math.max(
                          field.min ?? 0,
                          field.max !== undefined ? Math.min(field.max, parsed) : parsed
                        );
                        updateStat(field.key, clamped as never);
                      }}
                      className="rpg-well px-1 py-0.5 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
                    />
                  </label>
                );
              })}

              {defaultStats.rangeType !== undefined && (
                <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
                  <span>Range Type</span>
                  <select
                    value={effectiveStats.rangeType ?? defaultStats.rangeType}
                    onChange={(event) =>
                      updateStat(
                        'rangeType',
                        event.target.value as 'Melee' | 'Mid-Ranged' | 'Ranged'
                      )
                    }
                    className="rpg-well px-1 py-0.5 text-[9px] text-[#ffe9b3]"
                  >
                    <option value="Melee">Melee</option>
                    <option value="Mid-Ranged">Mid-Ranged</option>
                    <option value="Ranged">Ranged</option>
                  </select>
                </label>
              )}

              {defaultStats.team !== undefined && (
                <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
                  <span>Team</span>
                  <select
                    value={effectiveStats.team ?? defaultStats.team}
                    onChange={(event) =>
                      updateStat('team', event.target.value as 'blue' | 'red' | 'neutral')
                    }
                    className="rpg-well px-1 py-0.5 text-[9px] text-[#ffe9b3]"
                  >
                    <option value="blue">Blue</option>
                    <option value="red">Red</option>
                    <option value="neutral">Neutral</option>
                  </select>
                </label>
              )}
            </div>

            {defaultStats.blocksPathfinding !== undefined && (
              <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
                <span>Blocks pathfinding</span>
                <input
                  type="checkbox"
                  checked={Boolean(effectiveStats.blocksPathfinding)}
                  onChange={(event) => updateStat('blocksPathfinding', event.target.checked)}
                  className="rpg-checkbox"
                />
              </label>
            )}
          </div>
        )}
    </>
  );

  if (embedded) {
    return <div className="flex flex-col gap-2 text-[9px]">{innerContent}</div>;
  }

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          <Trees size={13} className="shrink-0" />
          <span>OBJECT EDITOR</span>
        </div>
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[8px] text-[#c7baaa] truncate">{objectEditorItem.kindHint}</span>
          {currentOverride && (
            <button
              type="button"
              onClick={() => onResetItemOverride(objectEditorItem.id)}
              title="Reset object properties to defaults"
              aria-label="Reset object properties"
              className="rpg-btn p-0.5 text-[8px] inline-flex items-center"
            >
              <RotateCcw size={10} />
            </button>
          )}
        </div>
      </div>
      <div className="rpg-well p-2 flex flex-col gap-2 text-[9px]">{innerContent}</div>
    </section>
  );
};

interface ObjectLayersBoxProps {
  activeUnitTab: UnitTab;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  layerLabels?: Partial<Record<ObjectLayerKey, string>>;
  counts: Record<ObjectLayerKey, number>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectObjectLayer: (key: ObjectLayerKey) => void;
  onToggleObjectLayer: (key: ObjectLayerKey) => void;
  onRenameObjectLayer: (key: ObjectLayerKey, name: string) => void;
}

const OBJECT_LAYER_DEFS: Array<{ key: ObjectLayerKey; label: string }> = [
  { key: 'props', label: 'Props' },
  { key: 'debris', label: 'Debris' },
  { key: 'heroes', label: 'Heroes' },
  { key: 'minions', label: 'Minions' },
  { key: 'neutrals', label: 'Neutrals' },
  { key: 'buildings', label: 'Buildings' },
];

export const ObjectLayersBox: React.FC<ObjectLayersBoxProps> = ({
  activeUnitTab,
  objectLayersVisible,
  layerLabels,
  counts,
  eyeIconUrl,
  layersIconUrl,
  onSelectObjectLayer,
  onToggleObjectLayer,
  onRenameObjectLayer,
}) => {
  const [editingKey, setEditingKey] = useState<ObjectLayerKey | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const commitRename = (key: ObjectLayerKey, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameObjectLayer(key, trimmed);
    }
    setEditingKey(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
        {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span>LAYERS</span>
      </div>
      <div className="flex flex-col gap-1">
        {OBJECT_LAYER_DEFS.map(({ key, label: defaultLabel }) => {
          const label = layerLabels?.[key]?.trim() || defaultLabel;
          const visible = objectLayersVisible[key];
          const active = activeUnitTab === key;
          const isEditing = editingKey === key;
          return (
            <div
              key={key}
              className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename(key, label);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={() => commitRename(key, label)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingKey(null);
                      }
                    }}
                    autoFocus
                    aria-label={`Rename ${label} layer`}
                    className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                  />
                  <button
                    type="submit"
                    aria-label="Confirm layer name"
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                  >
                    <Check size={10} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectObjectLayer(key)}
                  onDoubleClick={() => {
                    setEditingKey(key);
                    setEditDraft(label);
                  }}
                  aria-pressed={active}
                  title="Click to select, double-click to rename"
                  className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
                    visible ? '' : 'opacity-55'
                  } ${active ? 'rpg-btn-active' : ''}`}
                >
                  <span className="truncate">{label}</span>
                  <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
                    {counts[key]}
                  </span>
                </button>
              )}
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingKey(key);
                    setEditDraft(label);
                  }}
                  aria-label={`Rename ${label} layer`}
                  title={`Rename ${label}`}
                  className="rpg-btn w-6 h-7 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                >
                  <Pencil size={10} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleObjectLayer(key)}
                aria-label={`${visible ? 'Hide' : 'Show'} ${label} layer`}
                aria-pressed={visible}
                className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
              >
                {eyeIconUrl && (
                  <img
                    src={eyeIconUrl}
                    alt=""
                    className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface ObjectLayerOptionsProps {
  snapObjectsToGrid: boolean;
  onSnapObjectsToGridChange: (value: boolean) => void;
  showFlowArrows?: boolean;
  onShowFlowArrowsChange?: (value: boolean) => void;
}

export const ObjectLayerOptions: React.FC<ObjectLayerOptionsProps> = ({
  snapObjectsToGrid,
  onSnapObjectsToGridChange,
  showFlowArrows = false,
  onShowFlowArrowsChange,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={snapObjectsToGrid}
        onChange={(event) => onSnapObjectsToGridChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Snap objects to tile grid
    </label>
    {onShowFlowArrowsChange && (
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={showFlowArrows}
          onChange={(event) => onShowFlowArrowsChange(event.target.checked)}
          className="rpg-checkbox"
        />
        Show flow arrows
      </label>
    )}
    <p className="text-[8px] text-[#c7baaa] m-0">
      Drag selected objects or debris with the Select tool to reposition them.
    </p>
  </div>
);

interface ObjectPaletteControlsProps {
  unitTab: UnitTab;
  onSelectObjectTab: (tab: UnitTab) => void;
  visibleUnitItems: PaletteItem[];
  canRemoveSelectedUnit: boolean;
  hasRemovedBuiltInUnits: boolean;
  onAddPaletteUnit: () => void;
  onRemovePaletteUnit: () => void;
  onRestoreDefaultUnits: () => void;
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
}

export const ObjectPaletteControls: React.FC<ObjectPaletteControlsProps> = ({
  unitTab,
  onSelectObjectTab,
  visibleUnitItems,
  canRemoveSelectedUnit,
  hasRemovedBuiltInUnits,
  onAddPaletteUnit,
  onRemovePaletteUnit,
  onRestoreDefaultUnits,
  renderPaletteButton,
}) => {
  const isUnitTab =
    unitTab === 'heroes' ||
    unitTab === 'minions' ||
    unitTab === 'neutrals' ||
    unitTab === 'buildings';

  return (
    <>
      <div className="grid grid-cols-3 gap-1">
        {(['props', 'debris', 'heroes', 'minions', 'neutrals', 'buildings'] as const).map(
          (tab) => (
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
          )
        )}
      </div>

      {isUnitTab && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddPaletteUnit}
            title={`Add a new unit to ${unitTab}`}
            className="rpg-btn flex-1 px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
          >
            <Plus size={11} />
            <span>Add unit</span>
          </button>
          <button
            type="button"
            onClick={onRemovePaletteUnit}
            disabled={!canRemoveSelectedUnit}
            title="Remove selected unit from palette"
            className="rpg-btn flex-1 px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
          >
            <Minus size={11} />
            <span>Remove</span>
          </button>
          {hasRemovedBuiltInUnits && (
            <button
              type="button"
              onClick={onRestoreDefaultUnits}
              title="Restore removed built-in units"
              aria-label="Restore default units"
              className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center"
            >
              <RotateCcw size={11} />
            </button>
          )}
        </div>
      )}

      <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
        {visibleUnitItems.length > 0 ? (
          visibleUnitItems.map(renderPaletteButton)
        ) : (
          <div className="col-span-3 py-3 text-center text-[8px] text-[#c7baaa]">
            No items in this category. Click Add unit to create one.
          </div>
        )}
      </div>
    </>
  );
};

interface ObjectsSvgLayerProps {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  activeTool: EditorToolId;
  editorMode: EditorMode;
  selectedEntity: SelectedMapEntity;
  proceduralObjects: ProceduralMapObject[];
  allUnitItems: PaletteItem[];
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
  objectLayersVisible,
  activeTool,
  editorMode,
  selectedEntity,
  proceduralObjects,
  allUnitItems,
  tileSpriteUrls,
  getEditorSpriteDimensions,
  renderMapSprite,
  isBoxSelected,
  onSelectMapObject,
}) => {
  const dragCursorClass =
    editorMode === 'objects' && activeTool === 'select' ? 'cursor-move' : undefined;

  return (
    <>
      <g>
        {(baseMap.obstacles ?? []).map((obs, idx) => {
          if (snapshot.removedObstacleIndices.includes(idx)) return null;
          const isMine = obs.kind === 'goldMine';
          const isBuilding = obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
          const isVisible =
            isMine || isBuilding ? objectLayersVisible.buildings : objectLayersVisible.props;
          if (!isVisible) return null;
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
              className={obsSelectable ? dragCursorClass : undefined}
              pointerEvents={obsSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: String(idx),
                  itemId: spriteKey,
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

      {objectLayersVisible.neutrals && (
        <g>
          {baseMap.camps.map((camp) => {
            if (snapshot.removedCampIds.includes(camp.id)) return null;
            const spriteKey = `creep_${camp.kind}`;
            const dimensions = getEditorSpriteDimensions(spriteKey);
            const campSelectable = activeTool !== 'select' || editorMode === 'objects';
            return (
              <g
                key={camp.id}
                className={campSelectable ? dragCursorClass : undefined}
                pointerEvents={campSelectable ? undefined : 'none'}
                onClick={(e) =>
                  onSelectMapObject(e, {
                    id: camp.id,
                    itemId: spriteKey,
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

      {objectLayersVisible.buildings && (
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
                className={buildingSelectable ? dragCursorClass : undefined}
                pointerEvents={buildingSelectable ? undefined : 'none'}
                onClick={(e) =>
                  onSelectMapObject(e, {
                    id: String(index),
                    itemId: spriteKey,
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
                    className={structureSelectable ? dragCursorClass : undefined}
                    pointerEvents={structureSelectable ? undefined : 'none'}
                    onClick={(e) =>
                      onSelectMapObject(e, {
                        id,
                        itemId: spriteKey,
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
              ? objectLayersVisible.props
              : placed.paletteKind === 'hero'
                ? objectLayersVisible.heroes
                : placed.paletteKind === 'minion'
                  ? objectLayersVisible.minions
                  : placed.paletteKind === 'building'
                    ? objectLayersVisible.buildings
                    : objectLayersVisible.neutrals;
          if (!visible) return null;
          const placedSelectable = activeTool !== 'select' || editorMode === 'objects';
          const selected = selectedEntity.id === placed.id || isBoxSelected('placed', placed.id);
          return (
            <g
              key={placed.id}
              className={placedSelectable ? dragCursorClass : undefined}
              pointerEvents={placedSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: placed.id,
                  itemId: placed.itemId,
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

      {proceduralObjects.length > 0 && (
        <g pointerEvents="none">
          {proceduralObjects.map((placed) => {
            const item = allUnitItems.find((candidate) => candidate.id === placed.itemId);
            if (!item) return null;
            const visible =
              item.paletteKind === 'hero'
                ? objectLayersVisible.heroes
                : item.paletteKind === 'minion'
                  ? objectLayersVisible.minions
                  : item.paletteKind === 'building'
                    ? objectLayersVisible.buildings
                    : item.paletteKind === 'prop'
                      ? objectLayersVisible.props
                      : objectLayersVisible.neutrals;
            if (!visible) return null;
            const url = tileSpriteUrls[item.spriteKey] ?? tileSpriteUrls[item.id];
            return (
              <g key={placed.id}>
                {url &&
                  renderMapSprite(
                    item.spriteKey,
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
};
