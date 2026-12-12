import {
  CELL_SIZE,
  MapData,
  MapMirrorAxis,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  EditorSnapshot,
  mirrorGridCell,
  mirrorWorldPoint,
  ObjectOverride,
  PaletteItem,
  PlacedMapItem,
  SelectedMapEntity,
} from '../types';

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

  const removedStructs = next.removedStructureIds ?? [];
  next.removedStructureIds = removedStructs;
  for (const team of ['blue', 'red'] as const) {
    const teamLabel = team === 'blue' ? 'Blue' : 'Red';
    const coreCandidates = [
      {
        part: 'fountain' as const,
        id: `fountain-${team}`,
        title: `${teamLabel} Fountain`,
        point: baseMap.buildings.fountains[team],
      },
      {
        part: 'forge' as const,
        id: `forge-${team}`,
        title: `${teamLabel} Forge`,
        point: baseMap.buildings.forges[team],
      },
      {
        part: 'tower' as const,
        id: `tower-${team}`,
        title: `${teamLabel} Tower`,
        point: baseMap.buildings.towers[team],
      },
    ];
    for (const candidate of coreCandidates) {
      if (candidate.point.deleted || removedStructs.includes(candidate.id)) continue;
      if (Math.hypot(candidate.point.x - x, candidate.point.y - y) <= Math.max(32, candidate.point.radius ?? 42)) {
        removedStructs.push(candidate.id);
        let mirroredAdded = false;
        if (hasDistinctMirror) {
          const otherTeam = team === 'blue' ? 'red' : 'blue';
          const twinId = `${candidate.part}-${otherTeam}`;
          const twinPoint =
            candidate.part === 'fountain'
              ? baseMap.buildings.fountains[otherTeam]
              : candidate.part === 'forge'
                ? baseMap.buildings.forges[otherTeam]
                : baseMap.buildings.towers[otherTeam];
          if (!twinPoint.deleted && !removedStructs.includes(twinId)) {
            removedStructs.push(twinId);
            mirroredAdded = true;
          }
        }
        return {
          next,
          message: `Erased ${candidate.title}${mirroredAdded ? ' and its mirrored structure' : ''}.`,
        };
      }
    }
  }

  return { next: null, message: `Nothing erasable at tile (${col}, ${row}).` };
}
