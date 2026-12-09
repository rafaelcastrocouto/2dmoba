import type { SpriteSheetEntry } from '../../game/atlas';
import {
  CELL_SIZE,
  cloneMapData,
  getMapPaths,
  MapData,
  MapPath,
  MapPathScatterSettings,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../game/constants';
import { cloneMapActionRules, MapActionRule } from '../../game/mapActions';
import type { ImageBox } from './paint';
import { getDefaultTileKindFromMap, TileArea } from './tiles';
import {
  cloneSnapshot,
  DEBRIS_ITEMS,
  EditorMode,
  EditorSnapshot,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
  PlacedMapItem,
  PROP_ITEMS,
  SelectedMapEntity,
} from './types';

export interface ClipboardTileCell {
  dc: number;
  dr: number;
  kind: 'grass' | 'lane' | 'custom';
  tileId: string;
}

export interface ClipboardObjectEntry {
  entityKind: 'placed' | 'debris';
  itemId: string;
  label: string;
  kindHint: string;
  paletteKind: PlacedMapItem['paletteKind'] | 'debris';
  spriteKey: string;
  x: number;
  y: number;
  radius: number;
  drawSize: number;
  color: string;
  team?: 'blue' | 'red';
  blocksPathfinding: boolean;
}

export type EditorClipboardData =
  | {
      mode: 'image';
      dataUrl: string;
      w: number;
      h: number;
      originX: number;
      originY: number;
      isPartial: boolean;
      sourceSpriteKey: string;
    }
  | {
      mode: 'atlas';
      entry: SpriteSheetEntry;
      dataUrl: string;
    }
  | {
      mode: 'tiles';
      sourceLayerId: string;
      originCol: number;
      originRow: number;
      width: number;
      height: number;
      isRegion: boolean;
      cells: ClipboardTileCell[];
      pasteCount: number;
    }
  | {
      mode: 'paths';
      name: string;
      closed: boolean;
      points: Array<{ x: number; y: number }>;
      scatter?: MapPathScatterSettings;
      isPartialPoints: boolean;
      pasteCount: number;
    }
  | {
      mode: 'objects';
      sourceLayer: ObjectLayerKey;
      items: ClipboardObjectEntry[];
      pasteCount: number;
    }
  | {
      mode: 'actions';
      rule: MapActionRule;
    };

export function isClipboardCompatibleWithMode(
  clipboard: EditorClipboardData | null,
  mode: EditorMode
): boolean {
  return Boolean(clipboard && clipboard.mode === mode);
}

export function snapCoordToTileCenter(
  coord: number,
  axis: 'x' | 'y',
  world?: { cellSize?: number; tilesX?: number; tilesY?: number }
): number {
  const cellSize = world?.cellSize || CELL_SIZE;
  const tilesX = world?.tilesX || WORLD_TILES_X;
  const tilesY = world?.tilesY || WORLD_TILES_Y;
  const maxCoord = axis === 'x' ? tilesX * cellSize : tilesY * cellSize;
  const maxTiles = axis === 'x' ? tilesX : tilesY;
  const bounded = Math.max(0, Math.min(maxCoord, coord));
  const cell = Math.max(0, Math.min(maxTiles - 1, Math.floor(bounded / cellSize)));
  return Math.round(cell * cellSize + cellSize / 2);
}

export function getObjectLayerForEntity(
  entity: SelectedMapEntity,
  allPaletteItems: PaletteItem[]
): ObjectLayerKey | null {
  if (entity.source === 'debris') return 'debris';
  if (entity.source === 'camp') return 'neutrals';
  if (entity.source === 'building' || entity.source === 'structure') return 'buildings';
  if (entity.source === 'obstacle') {
    const id = entity.itemId ?? '';
    return id === 'goldMine' || id.startsWith('building') || id.startsWith('forge')
      ? 'buildings'
      : 'props';
  }
  if (entity.source === 'placed') {
    const match = allPaletteItems.find((item) => item.id === entity.itemId);
    if (match?.paletteKind === 'prop') return 'props';
    if (match?.paletteKind === 'hero') return 'heroes';
    if (match?.paletteKind === 'minion') return 'minions';
    if (match?.paletteKind === 'neutral') return 'neutrals';
    if (match?.paletteKind === 'building') return 'buildings';
  }
  return null;
}

export function collectAllEntitiesInObjectLayer(params: {
  layer: ObjectLayerKey;
  baseMap: MapData;
  snapshot: EditorSnapshot;
  effectiveDebrisByTile: Map<string, string>;
  objectOverrides: Record<string, ObjectOverride>;
  allPaletteItems: PaletteItem[];
}): SelectedMapEntity[] {
  const { layer, baseMap, snapshot, effectiveDebrisByTile, allPaletteItems } = params;
  const result: SelectedMapEntity[] = [];

  if (layer === 'debris') {
    effectiveDebrisByTile.forEach((debrisKind, key) => {
      const [colStr, rowStr] = key.split(',');
      const col = Number(colStr);
      const row = Number(rowStr);
      const x = Math.round(col * CELL_SIZE + CELL_SIZE / 2);
      const y = Math.round(row * CELL_SIZE + CELL_SIZE / 2);
      const debrisDef = DEBRIS_ITEMS.find((item) => item.id === debrisKind);
      result.push({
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
    return result;
  }

  if (layer === 'props' || layer === 'buildings') {
    (baseMap.obstacles ?? []).forEach((obs, index) => {
      if (snapshot.removedObstacleIndices.includes(index)) return;
      const isMine = obs.kind === 'goldMine';
      const isBuilding = obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
      const belongsToLayer = layer === 'buildings' ? isMine || isBuilding : !isMine && !isBuilding;
      if (!belongsToLayer) return;
      const spriteKey =
        obs.kind === 'forgeBuilding' ? (obs.team === 'red' ? 'forgered' : 'forgeblue') : obs.kind;
      result.push({
        id: String(index),
        itemId: spriteKey,
        source: 'obstacle',
        title: obs.kind,
        kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
        behavior: isBuilding ? 'Built-in map building' : 'Built-in map obstacle',
        x: Math.round(obs.x),
        y: Math.round(obs.y),
        radius: obs.radius,
        blocksPathfinding: obs.blocksPathfinding,
        spriteKey,
      });
    });
  }

  if (layer === 'buildings') {
    baseMap.buildings.landmarks.forEach((building, index) => {
      if (snapshot.removedBuildingIndices.includes(index)) return;
      const isMine = building.kind === 'goldMine';
      const spriteKey =
        building.kind === 'forgeBuilding'
          ? building.team === 'red'
            ? 'forgered'
            : 'forgeblue'
          : building.kind;
      result.push({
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
        result.push({
          id,
          itemId: spriteKey,
          source: 'structure',
          title,
          kind,
          behavior: 'Core map structure',
          x: point.x,
          y: point.y,
          radius: point.radius ?? 42,
          team,
          spriteKey,
        });
      });
    });
  }

  if (layer === 'neutrals') {
    baseMap.camps.forEach((camp) => {
      if (snapshot.removedCampIds.includes(camp.id)) return;
      result.push({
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
    const matches =
      (layer === 'props' && placed.paletteKind === 'prop') ||
      (layer === 'heroes' && placed.paletteKind === 'hero') ||
      (layer === 'minions' && placed.paletteKind === 'minion') ||
      (layer === 'neutrals' && placed.paletteKind === 'neutral') ||
      (layer === 'buildings' && placed.paletteKind === 'building');
    if (!matches) return;
    result.push({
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

  void allPaletteItems;
  return result;
}

export function serializeEntitiesToClipboardItems(params: {
  entities: SelectedMapEntity[];
  snapshot: EditorSnapshot;
  objectOverrides: Record<string, ObjectOverride>;
  allPaletteItems: PaletteItem[];
}): ClipboardObjectEntry[] {
  const { entities, snapshot, objectOverrides, allPaletteItems } = params;
  const items: ClipboardObjectEntry[] = [];

  for (const ent of entities) {
    if (ent.source === 'debris') {
      const debrisId = ent.itemId ?? ent.spriteKey ?? 'debrisLeaves';
      const debrisDef = DEBRIS_ITEMS.find((d) => d.id === debrisId) ?? DEBRIS_ITEMS[0];
      items.push({
        entityKind: 'debris',
        itemId: debrisDef.id,
        label: ent.title || debrisDef.label,
        kindHint: 'Floor Debris',
        paletteKind: 'debris',
        spriteKey: debrisDef.spriteKey,
        x: ent.x,
        y: ent.y,
        radius: 14,
        drawSize: objectOverrides[debrisDef.id]?.drawSize ?? debrisDef.drawSize,
        color: debrisDef.previewColor,
        blocksPathfinding: false,
      });
      continue;
    }

    if (ent.source === 'placed' && ent.id) {
      const placed = snapshot.placedItems.find((p) => p.id === ent.id);
      if (placed) {
        items.push({
          entityKind: 'placed',
          itemId: placed.itemId,
          label: placed.label,
          kindHint: placed.kindHint,
          paletteKind: placed.paletteKind,
          spriteKey: placed.spriteKey,
          x: placed.x,
          y: placed.y,
          radius: placed.radius,
          drawSize: placed.drawSize,
          color: placed.color,
          team: placed.team,
          blocksPathfinding: placed.blocksPathfinding,
        });
        continue;
      }
    }

    const itemId = ent.itemId ?? ent.spriteKey ?? 'roTree';
    const def =
      allPaletteItems.find((item) => item.id === itemId) ??
      allPaletteItems.find((item) => item.spriteKey === ent.spriteKey) ??
      PROP_ITEMS[0];
    const override = objectOverrides[def.id];
    const paletteKind: PlacedMapItem['paletteKind'] =
      ent.source === 'camp'
        ? 'neutral'
        : ent.source === 'building' || ent.source === 'structure'
          ? 'building'
          : def.paletteKind === 'terrain' || def.paletteKind === 'debris'
            ? 'prop'
            : def.paletteKind;

    items.push({
      entityKind: 'placed',
      itemId: def.id,
      label: override?.label ?? ent.title ?? def.label,
      kindHint: def.kindHint,
      paletteKind,
      spriteKey: override?.spriteKey ?? ent.spriteKey ?? def.spriteKey,
      x: ent.x,
      y: ent.y,
      radius: override?.radius ?? ent.radius ?? def.defaultRadius,
      drawSize: override?.drawSize ?? def.drawSize,
      color: def.previewColor,
      team:
        ent.team === 'blue' || ent.team === 'red'
          ? ent.team
          : def.team,
      blocksPathfinding:
        ent.blocksPathfinding ??
        (paletteKind === 'prop' || paletteKind === 'building'),
    });
  }

  return items;
}

export function copyTilesFromMap(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  selectedTileLayerId: string;
  selectedTileArea: TileArea | null;
}): Extract<EditorClipboardData, { mode: 'tiles' }> | null {
  const { baseMap, snapshot, selectedTileLayerId, selectedTileArea } = params;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const isCustomLayer =
    selectedTileLayerId !== 'grass' && selectedTileLayerId !== 'lane';

  if (selectedTileArea) {
    const col1 = Math.min(selectedTileArea.col1, selectedTileArea.col2);
    const col2 = Math.max(selectedTileArea.col1, selectedTileArea.col2);
    const row1 = Math.min(selectedTileArea.row1, selectedTileArea.row2);
    const row2 = Math.max(selectedTileArea.row1, selectedTileArea.row2);
    const cells: ClipboardTileCell[] = [];

    if (isCustomLayer) {
      const layerSet = new Set(snapshot.customLayerTiles[selectedTileLayerId] ?? []);
      for (let r = row1; r <= row2; r++) {
        for (let c = col1; c <= col2; c++) {
          if (layerSet.has(`${c},${r}`)) {
            cells.push({
              dc: c - col1,
              dr: r - row1,
              kind: 'custom',
              tileId: selectedTileLayerId,
            });
          }
        }
      }
    } else {
      for (let r = row1; r <= row2; r++) {
        for (let c = col1; c <= col2; c++) {
          const key = `${c},${r}`;
          const tileId =
            snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, c, r);
          const isLane = tileId.startsWith('stone');
          cells.push({
            dc: c - col1,
            dr: r - row1,
            kind: isLane ? 'lane' : 'grass',
            tileId: isLane ? 'stone0' : 'grass0',
          });
        }
      }
    }

    if (cells.length === 0) return null;
    return {
      mode: 'tiles',
      sourceLayerId: selectedTileLayerId,
      originCol: col1,
      originRow: row1,
      width: col2 - col1 + 1,
      height: row2 - row1 + 1,
      isRegion: true,
      cells,
      pasteCount: 0,
    };
  }

  // Whole-layer copy (only tiles belonging to the selected layer)
  const rawCoords: Array<{ col: number; row: number; kind: 'grass' | 'lane' | 'custom'; tileId: string }> =
    [];

  if (isCustomLayer) {
    const keys = snapshot.customLayerTiles[selectedTileLayerId] ?? [];
    for (const key of keys) {
      const [colStr, rowStr] = key.split(',');
      const col = Number(colStr);
      const row = Number(rowStr);
      if (Number.isInteger(col) && Number.isInteger(row)) {
        rawCoords.push({ col, row, kind: 'custom', tileId: selectedTileLayerId });
      }
    }
  } else {
    const wantLane = selectedTileLayerId === 'lane';
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        const key = `${c},${r}`;
        const tileId =
          snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, c, r);
        const isLane = tileId.startsWith('stone');
        if (isLane === wantLane) {
          rawCoords.push({
            col: c,
            row: r,
            kind: wantLane ? 'lane' : 'grass',
            tileId: wantLane ? 'stone0' : 'grass0',
          });
        }
      }
    }
  }

  if (rawCoords.length === 0) return null;
  let minCol = worldTilesX;
  let maxCol = 0;
  let minRow = worldTilesY;
  let maxRow = 0;
  for (const pt of rawCoords) {
    if (pt.col < minCol) minCol = pt.col;
    if (pt.col > maxCol) maxCol = pt.col;
    if (pt.row < minRow) minRow = pt.row;
    if (pt.row > maxRow) maxRow = pt.row;
  }

  return {
    mode: 'tiles',
    sourceLayerId: selectedTileLayerId,
    originCol: minCol,
    originRow: minRow,
    width: maxCol - minCol + 1,
    height: maxRow - minRow + 1,
    isRegion: false,
    cells: rawCoords.map((pt) => ({
      dc: pt.col - minCol,
      dr: pt.row - minRow,
      kind: pt.kind,
      tileId: pt.tileId,
    })),
    pasteCount: 0,
  };
}

export function cutTilesFromSnapshot(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  selectedTileLayerId: string;
  selectedTileArea: TileArea | null;
}): { next: EditorSnapshot; removedCount: number } {
  const { baseMap, snapshot, selectedTileLayerId, selectedTileArea } = params;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const next = cloneSnapshot(snapshot);
  const isCustomLayer =
    selectedTileLayerId !== 'grass' && selectedTileLayerId !== 'lane';
  let removedCount = 0;

  if (isCustomLayer) {
    const existing = next.customLayerTiles[selectedTileLayerId] ?? [];
    if (selectedTileArea) {
      const col1 = Math.min(selectedTileArea.col1, selectedTileArea.col2);
      const col2 = Math.max(selectedTileArea.col1, selectedTileArea.col2);
      const row1 = Math.min(selectedTileArea.row1, selectedTileArea.row2);
      const row2 = Math.max(selectedTileArea.row1, selectedTileArea.row2);
      const kept = existing.filter((key) => {
        const [c, r] = key.split(',').map(Number);
        const inside = c >= col1 && c <= col2 && r >= row1 && r <= row2;
        if (inside) removedCount++;
        return !inside;
      });
      next.customLayerTiles[selectedTileLayerId] = kept;
    } else {
      removedCount = existing.length;
      next.customLayerTiles[selectedTileLayerId] = [];
    }
    return { next, removedCount };
  }

  const col1 = selectedTileArea ? Math.min(selectedTileArea.col1, selectedTileArea.col2) : 0;
  const col2 = selectedTileArea
    ? Math.max(selectedTileArea.col1, selectedTileArea.col2)
    : worldTilesX - 1;
  const row1 = selectedTileArea ? Math.min(selectedTileArea.row1, selectedTileArea.row2) : 0;
  const row2 = selectedTileArea
    ? Math.max(selectedTileArea.row1, selectedTileArea.row2)
    : worldTilesY - 1;

  for (let r = row1; r <= row2; r++) {
    for (let c = col1; c <= col2; c++) {
      const key = `${c},${r}`;
      const current = next.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, c, r);
      const isLane = current.startsWith('stone');
      if (selectedTileLayerId === 'lane') {
        if (isLane) {
          next.paintedTiles[key] = 'grass0';
          removedCount++;
        }
      } else if (selectedTileArea) {
        if (next.paintedTiles[key] && !isLane) {
          delete next.paintedTiles[key];
          removedCount++;
        }
      } else if (!isLane && next.paintedTiles[key]) {
        delete next.paintedTiles[key];
        removedCount++;
      }
    }
  }

  return { next, removedCount };
}

export function pasteTilesToSnapshot(params: {
  snapshot: EditorSnapshot;
  clipboard: Extract<EditorClipboardData, { mode: 'tiles' }>;
  targetTileLayerId: string;
  anchorCol: number;
  anchorRow: number;
  worldTilesX?: number;
  worldTilesY?: number;
}): { next: EditorSnapshot; appliedCount: number; pastedArea: TileArea } {
  const {
    snapshot,
    clipboard,
    targetTileLayerId,
    anchorCol,
    anchorRow,
    worldTilesX = WORLD_TILES_X,
    worldTilesY = WORLD_TILES_Y,
  } = params;
  const next = cloneSnapshot(snapshot);
  const isTargetCustom =
    targetTileLayerId !== 'grass' && targetTileLayerId !== 'lane';
  const customSet = isTargetCustom
    ? new Set(next.customLayerTiles[targetTileLayerId] ?? [])
    : null;

  let appliedCount = 0;
  let minC = worldTilesX;
  let maxC = 0;
  let minR = worldTilesY;
  let maxR = 0;

  for (const cell of clipboard.cells) {
    const col = anchorCol + cell.dc;
    const row = anchorRow + cell.dr;
    if (col < 0 || col >= worldTilesX || row < 0 || row >= worldTilesY) continue;
    const key = `${col},${row}`;
    if (customSet) {
      customSet.add(key);
    } else if (targetTileLayerId === 'lane') {
      if (clipboard.isRegion && clipboard.sourceLayerId !== 'lane') {
        next.paintedTiles[key] = cell.tileId;
      } else {
        next.paintedTiles[key] = 'stone0';
      }
    } else {
      if (clipboard.isRegion && (clipboard.sourceLayerId === 'grass' || clipboard.sourceLayerId === 'lane')) {
        next.paintedTiles[key] = cell.tileId;
      } else {
        next.paintedTiles[key] = 'grass0';
      }
    }
    if (col < minC) minC = col;
    if (col > maxC) maxC = col;
    if (row < minR) minR = row;
    if (row > maxR) maxR = row;
    appliedCount++;
  }

  if (customSet) {
    next.customLayerTiles[targetTileLayerId] = Array.from(customSet);
  }

  const pastedArea: TileArea =
    appliedCount > 0
      ? { col1: minC, row1: minR, col2: maxC, row2: maxR }
      : { col1: anchorCol, row1: anchorRow, col2: anchorCol, row2: anchorRow };

  return { next, appliedCount, pastedArea };
}

export function copyPathsFromSelection(params: {
  mapPaths: MapPath[];
  selectedPathId: string | null;
  selectedEntity: SelectedMapEntity;
  boxSelectedEntities: SelectedMapEntity[];
}): {
  clipboard: Extract<EditorClipboardData, { mode: 'paths' }> | null;
  pointRefsToCut: Array<{ pathId: string; pointIndex: number }>;
  wholePathIdToCut: string | null;
} {
  const { mapPaths, selectedPathId, selectedEntity, boxSelectedEntities } = params;

  const pointEntities = boxSelectedEntities.filter(
    (e) => e.source === 'pathPoint' && e.id
  );
  const singlePoint =
    pointEntities.length === 0 &&
    selectedEntity.source === 'pathPoint' &&
    selectedEntity.id
      ? [selectedEntity]
      : pointEntities;

  if (singlePoint.length > 0) {
    const picked: Array<{
      pathOrder: number;
      pathId: string;
      pointIndex: number;
      x: number;
      y: number;
    }> = [];
    const seen = new Set<string>();
    const pathIndexMap = new Map(mapPaths.map((p, idx) => [p.id, idx]));

    for (const ent of singlePoint) {
      if (!ent.id) continue;
      const sep = ent.id.lastIndexOf(':');
      if (sep <= 0) continue;
      const pathId = ent.id.slice(0, sep);
      const ptIdx = Number(ent.id.slice(sep + 1));
      if (!Number.isInteger(ptIdx) || ptIdx < 0) continue;
      const dedupeKey = `${pathId}:${ptIdx}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const pathObj = mapPaths.find((p) => p.id === pathId);
      const pt = pathObj?.points[ptIdx];
      if (!pathObj || !pt) continue;
      picked.push({
        pathOrder: pathIndexMap.get(pathId) ?? 0,
        pathId,
        pointIndex: ptIdx,
        x: pt.x,
        y: pt.y,
      });
    }

    if (picked.length > 0) {
      // Reconnect points using path order and ascending original point index order
      picked.sort((a, b) =>
        a.pathOrder !== b.pathOrder ? a.pathOrder - b.pathOrder : a.pointIndex - b.pointIndex
      );
      const distinctPathIds = new Set(picked.map((p) => p.pathId));
      const onlyPath =
        distinctPathIds.size === 1
          ? mapPaths.find((p) => p.id === picked[0].pathId)
          : undefined;
      const copiedWholePath =
        Boolean(onlyPath) && picked.length === onlyPath!.points.length;

      return {
        clipboard: {
          mode: 'paths',
          name: onlyPath ? `${onlyPath.name} Copy` : 'Path Selection Copy',
          closed: copiedWholePath ? Boolean(onlyPath?.closed) : false,
          points: picked.map((p) => ({ x: p.x, y: p.y })),
          scatter:
            copiedWholePath && onlyPath?.scatter
              ? {
                  ...onlyPath.scatter,
                  unitTypes: [...onlyPath.scatter.unitTypes],
                }
              : undefined,
          isPartialPoints: !copiedWholePath,
          pasteCount: 0,
        },
        pointRefsToCut: picked.map((p) => ({ pathId: p.pathId, pointIndex: p.pointIndex })),
        wholePathIdToCut: null,
      };
    }
  }

  const targetPath =
    (selectedPathId ? mapPaths.find((p) => p.id === selectedPathId) : undefined) ??
    (selectedEntity.source === 'path' && selectedEntity.id
      ? mapPaths.find((p) => p.id === selectedEntity.id)
      : undefined);

  if (targetPath) {
    return {
      clipboard: {
        mode: 'paths',
        name: `${targetPath.name} Copy`,
        closed: Boolean(targetPath.closed),
        points: targetPath.points.map((pt) => ({ x: pt.x, y: pt.y })),
        scatter: targetPath.scatter
          ? {
              ...targetPath.scatter,
              unitTypes: [...targetPath.scatter.unitTypes],
            }
          : undefined,
        isPartialPoints: false,
        pasteCount: 0,
      },
      pointRefsToCut: [],
      wholePathIdToCut: targetPath.id,
    };
  }

  return { clipboard: null, pointRefsToCut: [], wholePathIdToCut: null };
}

export function pastePathFromClipboard(params: {
  clipboard: Extract<EditorClipboardData, { mode: 'paths' }>;
  existingPaths: MapPath[];
  snapPathsToGrid: boolean;
  world?: { cellSize?: number; tilesX?: number; tilesY?: number };
}): MapPath {
  const { clipboard, existingPaths, snapPathsToGrid, world } = params;
  const cellSize = world?.cellSize || CELL_SIZE;
  const tilesX = world?.tilesX || WORLD_TILES_X;
  const tilesY = world?.tilesY || WORLD_TILES_Y;
  const worldWidth = tilesX * cellSize;
  const worldHeight = tilesY * cellSize;
  const step = clipboard.pasteCount + 1;
  const offset = step * cellSize;

  const points = clipboard.points.map((pt) => {
    const rawX = Math.max(0, Math.min(worldWidth, Math.round(pt.x + offset)));
    const rawY = Math.max(0, Math.min(worldHeight, Math.round(pt.y + offset)));
    return snapPathsToGrid
      ? {
          x: snapCoordToTileCenter(rawX, 'x', { cellSize, tilesX, tilesY }),
          y: snapCoordToTileCenter(rawY, 'y', { cellSize, tilesX, tilesY }),
        }
      : { x: rawX, y: rawY };
  });

  const existingNames = new Set(existingPaths.map((p) => p.name));
  const baseName = clipboard.name.replace(/\s+Copy(\s+\d+)?$/, '') + ' Copy';
  let finalName = baseName;
  let suffix = 2;
  while (existingNames.has(finalName)) {
    finalName = `${baseName} ${suffix++}`;
  }

  return {
    id: `path-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: finalName,
    points,
    closed: clipboard.closed,
    visible: true,
    scatter: clipboard.scatter
      ? {
          ...clipboard.scatter,
          unitTypes: [...clipboard.scatter.unitTypes],
        }
      : undefined,
  };
}

export function cloneRuleForClipboard(rule: MapActionRule): MapActionRule {
  return cloneMapActionRules([rule])[0];
}

export function computeImageRegionFromBox(box: ImageBox): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const x = Math.min(box.x1, box.x2);
  const y = Math.min(box.y1, box.y2);
  const w = Math.abs(box.x2 - box.x1) + 1;
  const h = Math.abs(box.y2 - box.y1) + 1;
  return { x, y, w, h };
}

export function applyCutPathFromBaseMap(params: {
  baseMap: MapData;
  pointRefsToCut: Array<{ pathId: string; pointIndex: number }>;
  wholePathIdToCut: string | null;
}): { nextBaseMap: MapData; cutCount: number } {
  const { baseMap, pointRefsToCut, wholePathIdToCut } = params;
  const next = cloneMapData(baseMap);
  const currentPaths = getMapPaths(next);

  if (wholePathIdToCut) {
    const filtered = currentPaths.filter((p) => p.id !== wholePathIdToCut);
    const removed = filtered.length !== currentPaths.length ? 1 : 0;
    next.paths = filtered;
    if (filtered.length > 0 && filtered[0].points.length > 0) {
      next.lane.start = { ...filtered[0].points[0] };
      next.lane.end = { ...filtered[0].points[filtered[0].points.length - 1] };
    }
    return { nextBaseMap: next, cutCount: removed };
  }

  const removalsByPath = new Map<string, Set<number>>();
  for (const ref of pointRefsToCut) {
    if (!removalsByPath.has(ref.pathId)) removalsByPath.set(ref.pathId, new Set());
    removalsByPath.get(ref.pathId)!.add(ref.pointIndex);
  }
  const updatedPaths = currentPaths
    .map((path) => {
      const toRemove = removalsByPath.get(path.id);
      if (!toRemove) return path;
      return {
        ...path,
        points: path.points.filter((_, idx) => !toRemove.has(idx)),
      };
    })
    .filter((path) => path.points.length > 0);
  next.paths = updatedPaths;
  if (updatedPaths.length > 0 && updatedPaths[0].points.length > 0) {
    next.lane.start = { ...updatedPaths[0].points[0] };
    next.lane.end = { ...updatedPaths[0].points[updatedPaths[0].points.length - 1] };
  }
  return { nextBaseMap: next, cutCount: pointRefsToCut.length };
}
