import React, { useEffect, useMemo, useState } from 'react';
import { AutotileSetDef, AUTOTILE_SLOT_ORDER } from '../../../game/atlas';
import {
  AUTOTILE_MASK_FULL,
  computeAutotileMask,
  getAutotileTileDataUrl,
  resolveAutotileSet,
} from '../../../game/autotile';
import {
  CELL_SIZE,
  decodeCustomLayerTiles,
  MapData,
  MapEditorLayerSettings,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  EditorSnapshot,
  LayerKey,
} from '../types';
import { pickTerrainVariantSprite } from './tileOps';

interface TilesSvgLayerProps {
  baseMap: MapData;
  autotileSets: AutotileSetDef[];
  customSprites: Record<string, string>;
  layersVisible: Record<LayerKey, boolean>;
  debrisVisible: boolean;
  tileSpriteUrls: Record<string, string>;
  grassPreviewId: string;
  stonePreviewId: string;
  layerSettings: MapEditorLayerSettings;
  baseStoneCells: Array<{ col: number; row: number }>;
  snapshot: EditorSnapshot;
  paintedTileEntries: Array<[string, string]>;
  paintedDebrisEntries: Array<[string, string]>;
}

export const TilesSvgLayer: React.FC<TilesSvgLayerProps> = ({
  baseMap,
  autotileSets,
  customSprites,
  layersVisible,
  debrisVisible,
  tileSpriteUrls,
  grassPreviewId,
  stonePreviewId,
  layerSettings,
  baseStoneCells,
  snapshot,
  paintedTileEntries,
  paintedDebrisEntries,
}) => {
  const [customImages, setCustomImages] = useState<Map<string, HTMLImageElement>>(
    () => new Map()
  );

  const cellSize = baseMap.world?.cellSize || CELL_SIZE;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const worldWidth = worldTilesX * cellSize;
  const worldHeight = worldTilesY * cellSize;

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );

  const grassCfg = layerSettings.tiles.grass;
  const laneCfg = layerSettings.tiles.lane;
  const laneDeleted = Boolean(layerSettings.tiles.laneDeleted);
  const grassAuto = grassCfg.pattern === 'autotile';
  const laneAuto = !laneDeleted && laneCfg.pattern === 'autotile';
  const anyCustomAuto = customTileLayers.some(
    (layer) => layer.visible !== false && layer.pattern === 'autotile'
  );
  const grassAutoSet = useMemo(
    () =>
      grassAuto
        ? resolveAutotileSet(grassCfg.autotileSetId, autotileSets, 'grass_auto')
        : undefined,
    [grassAuto, grassCfg.autotileSetId, autotileSets]
  );
  const stoneAutoSet = useMemo(
    () =>
      laneAuto
        ? resolveAutotileSet(laneCfg.autotileSetId, autotileSets, 'stone_auto')
        : undefined,
    [laneAuto, laneCfg.autotileSetId, autotileSets]
  );

  useEffect(() => {
    if (!grassAuto && !laneAuto && !anyCustomAuto) return;
    const entries = Object.entries(customSprites);
    if (entries.length === 0) {
      setCustomImages(new Map());
      return;
    }
    let cancelled = false;
    const map = new Map<string, HTMLImageElement>();
    Promise.all(
      entries.map(
        ([k, url]) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              map.set(k, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
          })
      )
    ).then(() => {
      if (!cancelled) setCustomImages(map);
    });
    return () => {
      cancelled = true;
    };
  }, [grassAuto, laneAuto, anyCustomAuto, customSprites]);

  const customToken = useMemo(() => {
    if (!grassAutoSet && !stoneAutoSet && !anyCustomAuto) return '';
    const customLayerSetKeys = customTileLayers
      .filter((layer) => layer.visible !== false && layer.pattern === 'autotile')
      .flatMap((layer) => {
        const set = resolveAutotileSet(layer.autotileSetId, autotileSets, 'grass_auto');
        return set ? AUTOTILE_SLOT_ORDER.map((s) => set.slots[s]) : [];
      });
    const keys = [
      ...(grassAutoSet ? AUTOTILE_SLOT_ORDER.map((s) => grassAutoSet.slots[s]) : []),
      ...(stoneAutoSet ? AUTOTILE_SLOT_ORDER.map((s) => stoneAutoSet.slots[s]) : []),
      ...customLayerSetKeys,
    ];
    return keys
      .map((k) => {
        const url = customSprites[k];
        return url ? `${k}:${url.length}:${url.slice(-10)}` : k;
      })
      .join('|');
  }, [grassAutoSet, stoneAutoSet, anyCustomAuto, customTileLayers, autotileSets, customSprites]);

  const terrainCharAt = useMemo(() => {
    const painted = snapshot.paintedTiles;
    const terrainRows = baseMap.terrain;
    return (col: number, row: number): 'g' | 'l' => {
      if (col < 0 || row < 0 || col >= worldTilesX || row >= worldTilesY) return 'g';
      const override = painted[`${col},${row}`];
      if (override) return override.startsWith('stone') && !laneDeleted ? 'l' : 'g';
      return !laneDeleted && terrainRows[row]?.[col] === 'l' ? 'l' : 'g';
    };
  }, [baseMap.terrain, snapshot.paintedTiles, worldTilesX, worldTilesY, laneDeleted]);

  const grassEdgeTiles = useMemo(() => {
    if (!layersVisible.terrain || !grassAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isGrass = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= worldTilesX || r >= worldTilesY) return true;
      return terrainCharAt(c, r) === 'g';
    };
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'g') continue;
        const mask = computeAutotileMask(isGrass, c, r);
        if (mask === AUTOTILE_MASK_FULL) continue;
        const url = getAutotileTileDataUrl(grassAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [layersVisible.terrain, grassAutoSet, terrainCharAt, customImages, customToken, worldTilesX, worldTilesY]);

  const legendByChar = useMemo(
    () => new Map(baseMap.terrainLegend.map((entry) => [entry.character, entry] as const)),
    [baseMap.terrainLegend]
  );
  const hasGrassLegend = legendByChar.has('g');

  const grassVariantOverlays = useMemo(() => {
    if (
      !layersVisible.terrain ||
      !hasGrassLegend ||
      grassAutoSet ||
      !grassCfg.procedural ||
      grassCfg.sprites.length <= 1
    ) {
      return [];
    }
    const baseSprite = grassCfg.sprites[0];
    const items: Array<{ col: number; row: number; url: string }> = [];
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'g') continue;
        const spriteId = pickTerrainVariantSprite(
          grassCfg.sprites,
          grassCfg.procedural,
          grassCfg.pattern,
          c,
          r,
          grassPreviewId
        );
        if (spriteId === baseSprite) continue;
        const url = tileSpriteUrls[spriteId];
        if (url) items.push({ col: c, row: r, url });
      }
    }
    return items;
  }, [
    layersVisible.terrain,
    hasGrassLegend,
    grassAutoSet,
    grassCfg.procedural,
    grassCfg.sprites,
    grassCfg.pattern,
    grassPreviewId,
    terrainCharAt,
    tileSpriteUrls,
    worldTilesX,
    worldTilesY,
  ]);

  const laneAutotiles = useMemo(() => {
    if (laneDeleted || !layersVisible.terrainLane || !stoneAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isLane = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= worldTilesX || r >= worldTilesY) return false;
      return terrainCharAt(c, r) === 'l';
    };
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'l') continue;
        const mask = computeAutotileMask(isLane, c, r);
        const url = getAutotileTileDataUrl(stoneAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [laneDeleted, layersVisible.terrainLane, stoneAutoSet, terrainCharAt, customImages, customToken, worldTilesX, worldTilesY]);

  const renderedCustomLayers = useMemo(() => {
    return customTileLayers
      .filter((layer) => layer.visible !== false)
      .map((layer) => {
        const tiles = snapshot.customLayerTiles[layer.id] ?? decodeCustomLayerTiles(layer.tiles);
        const tileSet = new Set(tiles);
        const autoSet =
          layer.pattern === 'autotile'
            ? resolveAutotileSet(layer.autotileSetId, autotileSets, 'grass_auto')
            : undefined;
        const items: Array<{ col: number; row: number; url?: string; key: string }> = [];
        for (const key of tiles) {
          const [colStr, rowStr] = key.split(',');
          const col = Number(colStr);
          const row = Number(rowStr);
          if (!Number.isInteger(col) || !Number.isInteger(row)) continue;
          let url: string | undefined;
          if (autoSet) {
            const mask = computeAutotileMask((nc, nr) => tileSet.has(`${nc},${nr}`), col, row);
            url = getAutotileTileDataUrl(autoSet, mask, customImages, customToken) ?? undefined;
          } else if (layer.sprites.length > 0) {
            const spriteId = pickTerrainVariantSprite(
              layer.sprites,
              layer.procedural,
              layer.pattern,
              col,
              row,
              layer.sprites[0]
            );
            url = tileSpriteUrls[spriteId];
          }
          items.push({ col, row, url, key });
        }
        return { id: layer.id, items };
      });
  }, [
    customTileLayers,
    snapshot.customLayerTiles,
    autotileSets,
    customImages,
    customToken,
    tileSpriteUrls,
  ]);

  const customLegendCells = useMemo(() => {
    if (!layersVisible.terrain) return [];
    const list: Array<{ col: number; row: number; url: string; key: string }> = [];
    for (let r = 0; r < worldTilesY; r++) {
      const rowStr = baseMap.terrain[r];
      if (!rowStr) continue;
      for (let c = 0; c < worldTilesX; c++) {
        if (snapshot.paintedTiles[`${c},${r}`]) continue;
        const ch = rowStr[c];
        if (!ch || ch === 'g' || ch === 'l') continue;
        const legend = legendByChar.get(ch);
        if (!legend) continue;
        const variants = legend.id ? [legend.id, ...legend.variants] : [...legend.variants];
        if (variants.length === 0) continue;
        const spriteId = pickTerrainVariantSprite(
          variants,
          true,
          legend.pattern,
          c,
          r,
          variants[0]
        );
        const url = tileSpriteUrls[spriteId];
        if (url) {
          list.push({ col: c, row: r, url, key: `leg-${c}-${r}` });
        }
      }
    }
    return list;
  }, [
    layersVisible.terrain,
    baseMap.terrain,
    legendByChar,
    snapshot.paintedTiles,
    tileSpriteUrls,
    worldTilesX,
    worldTilesY,
  ]);

  const primaryGrassSprite = grassCfg.sprites[0];
  const firstLegendSprite = baseMap.terrainLegend[0]?.id;
  const grassBaseFill = useMemo(() => {
    if (!layersVisible.terrain) return '#1b2019';
    if (!hasGrassLegend && firstLegendSprite && tileSpriteUrls[firstLegendSprite]) {
      return `url(#editor-pattern-${firstLegendSprite})`;
    }
    if (grassAutoSet) {
      const centerKey = grassAutoSet.slots.c;
      if (tileSpriteUrls[centerKey]) {
        return 'url(#editor-pattern-grass-auto-c)';
      }
    }
    if (primaryGrassSprite && tileSpriteUrls[primaryGrassSprite]) {
      return `url(#editor-pattern-${primaryGrassSprite})`;
    }
    if (grassCfg.sprites.length > 0 && tileSpriteUrls[grassPreviewId]) {
      return `url(#editor-pattern-${grassPreviewId})`;
    }
    return '#4a6e25';
  }, [
    layersVisible.terrain,
    hasGrassLegend,
    firstLegendSprite,
    grassAutoSet,
    tileSpriteUrls,
    primaryGrassSprite,
    grassCfg.sprites.length,
    grassPreviewId,
  ]);

  return (
    <>
      <rect width={worldWidth} height={worldHeight} fill={grassBaseFill} />

      {grassVariantOverlays.map(({ col, row, url }) => (
        <image
          key={`gvar-${col}-${row}`}
          href={url}
          x={col * cellSize}
          y={row * cellSize}
          width={cellSize}
          height={cellSize}
          preserveAspectRatio="none"
        />
      ))}

      {grassEdgeTiles.map(({ col, row, url }) => (
        <image
          key={`gauto-${col}-${row}`}
          href={url}
          x={col * cellSize}
          y={row * cellSize}
          width={cellSize}
          height={cellSize}
          preserveAspectRatio="none"
        />
      ))}

      {customLegendCells.map(({ col, row, url, key }) => (
        <image
          key={key}
          href={url}
          x={col * cellSize}
          y={row * cellSize}
          width={cellSize}
          height={cellSize}
          preserveAspectRatio="none"
        />
      ))}

      {!laneDeleted &&
        layersVisible.terrainLane &&
        (stoneAutoSet ? (
          laneAutotiles.map(({ col, row, url }) => (
            <image
              key={`lauto-${col}-${row}`}
              href={url}
              x={col * cellSize}
              y={row * cellSize}
              width={cellSize}
              height={cellSize}
              preserveAspectRatio="none"
            />
          ))
        ) : (
          baseStoneCells.map(({ col, row }) => {
            if (snapshot.paintedTiles[`${col},${row}`]) return null;
            const spriteId = pickTerrainVariantSprite(
              laneCfg.sprites,
              laneCfg.procedural,
              laneCfg.pattern,
              col,
              row,
              stonePreviewId
            );
            const url = laneCfg.sprites.length > 0 ? tileSpriteUrls[spriteId] : undefined;
            if (url) {
              return (
                <image
                  key={`base-l-${col}-${row}`}
                  href={url}
                  x={col * cellSize}
                  y={row * cellSize}
                  width={cellSize}
                  height={cellSize}
                  preserveAspectRatio="none"
                />
              );
            }
            return (
              <rect
                key={`base-l-${col}-${row}`}
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
                fill="#7a6a4d"
              />
            );
          })
        ))}

      {paintedTileEntries.map(([key, itemId]) => {
        const [colStr, rowStr] = key.split(',');
        const col = Number(colStr);
        const row = Number(rowStr);
        const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
        const laneTile = itemId.startsWith('stone');
        if (laneTile && (laneDeleted || stoneAutoSet)) return null;
        if (!laneTile && grassAutoSet) return null;
        if (laneTile ? !layersVisible.terrainLane : !layersVisible.terrain) return null;
        const activeLayerCfg = laneTile ? laneCfg : grassCfg;
        const previewId = laneTile ? stonePreviewId : grassPreviewId;
        const variantId = pickTerrainVariantSprite(
          activeLayerCfg.sprites,
          activeLayerCfg.procedural,
          activeLayerCfg.pattern,
          col,
          row,
          previewId
        );
        const spriteUrl =
          activeLayerCfg.sprites.length > 0
            ? tileSpriteUrls[variantId] ?? tileSpriteUrls[itemId]
            : undefined;
        if (spriteUrl) {
          return (
            <image
              key={`tile-${key}`}
              href={spriteUrl}
              x={col * cellSize}
              y={row * cellSize}
              width={cellSize}
              height={cellSize}
              preserveAspectRatio="none"
            />
          );
        }
        return (
          <rect
            key={`tile-${key}`}
            x={col * cellSize}
            y={row * cellSize}
            width={cellSize}
            height={cellSize}
            fill={laneTile ? '#7a6a4d' : item?.previewColor ?? '#4a6e25'}
          />
        );
      })}

      {renderedCustomLayers.map((layer) => (
        <g key={`custom-tile-layer-${layer.id}`}>
          {layer.items.map(({ col, row, url, key }) =>
            url ? (
              <image
                key={`${layer.id}-${key}`}
                href={url}
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
                preserveAspectRatio="none"
              />
            ) : (
              <rect
                key={`${layer.id}-${key}`}
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
                fill="#4a6e25"
              />
            )
          )}
        </g>
      ))}

      {debrisVisible &&
        paintedDebrisEntries.map(([key, itemId]) => {
          const [colStr, rowStr] = key.split(',');
          const col = Number(colStr);
          const row = Number(rowStr);
          const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
          const spriteUrl = tileSpriteUrls[itemId];
          if (spriteUrl) {
            return (
              <image
                key={`debris-${key}`}
                href={spriteUrl}
                x={col * cellSize + 8}
                y={row * cellSize + 8}
                width={cellSize - 16}
                height={cellSize - 16}
              />
            );
          }
          return (
            <circle
              key={`debris-${key}`}
              cx={col * cellSize + cellSize / 2}
              cy={row * cellSize + cellSize / 2}
              r={10}
              fill={item?.previewColor ?? '#9f9482'}
            />
          );
        })}
    </>
  );
};
