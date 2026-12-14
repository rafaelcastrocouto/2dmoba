import { CELL_SIZE, MapData } from '../../../game/constants';
import {
  DEBRIS_ITEMS,
  EditorSnapshot,
  ObjectLayerKey,
  SelectedMapEntity,
} from '../types';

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
  hitPadding?: number;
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
    hitPadding = 0,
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
        ? Math.hypot(x - end.x, y - end.y) <= Math.max(20, cellSize * 0.45) + hitPadding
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
      ? Math.hypot(obstacle.x - end.x, obstacle.y - end.y) <=
        Math.max(24, obstacle.radius) + hitPadding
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
        ? Math.hypot(building.x - end.x, building.y - end.y) <=
          Math.max(24, building.radius) + hitPadding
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
        if (point.deleted || (snapshot.removedStructureIds ?? []).includes(id)) return;
        const r = point.radius ?? 42;
        const hit = isClick
          ? Math.hypot(point.x - end.x, point.y - end.y) <= Math.max(32, r) + hitPadding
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
        ? Math.hypot(camp.x - end.x, camp.y - end.y) <= 44 + hitPadding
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
      ? Math.hypot(placed.x - end.x, placed.y - end.y) <= Math.max(24, r) + hitPadding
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
