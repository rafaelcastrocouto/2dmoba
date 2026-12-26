import React, { useEffect, useState } from 'react';
import {
  BUILT_IN_MAPS,
  CELL_SIZE,
  getGameObstacles,
  getGamePaths,
  MapData,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../app/constants';
import { getSpriteDataUrl } from '../app/sprites';

const BUILT_IN_MAP_IDS = new Set(BUILT_IN_MAPS.map((m) => m.id));
const ATLAS_THUMB_CACHE = new Map<string, string>();

export const MAP_PREVIEW_WIDTH = 330;
export const MAP_PREVIEW_HEIGHT = 186;

export function isBuiltInGameId(mapId: string): boolean {
  return BUILT_IN_MAP_IDS.has(mapId);
}

/**
 * Returns a sanitized sprite collection key for storing a map's thumbnail image.
 */
export function getDefaultGameThumbSpriteKey(mapId: string): string {
  const slug = mapId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `${slug}-thumb` : 'map-thumb';
}

/**
 * Explicit one-time editor helper: captures a static PNG preview of `mapData` so it
 * can be stored in the map's sprite collection (`customSprites` / atlas) rather than
 * regenerated on the fly during rendering.
 */
export function generateGamePreviewDataUrl(
  mapData: MapData,
  width: number = MAP_PREVIEW_WIDTH,
  height: number = MAP_PREVIEW_HEIGHT
): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cellSize = mapData.world?.cellSize || CELL_SIZE;
  const tilesX = mapData.world?.tilesX || mapData.terrain[0]?.length || WORLD_TILES_X;
  const tilesY = mapData.world?.tilesY || mapData.terrain.length || WORLD_TILES_Y;
  const worldWidth = Math.max(1, tilesX * cellSize);
  const worldHeight = Math.max(1, tilesY * cellSize);

  const scale = Math.min(width / worldWidth, height / worldHeight);
  const offsetX = (width - worldWidth * scale) / 2;
  const offsetY = (height - worldHeight * scale) / 2;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#263814';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#4f7328';
  ctx.fillRect(0, 0, worldWidth, worldHeight);

  // Terrain cells
  ctx.fillStyle = '#78694c';
  for (let r = 0; r < mapData.terrain.length; r++) {
    const row = mapData.terrain[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      if (row[c] === 'l') {
        ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
      }
    }
  }

  // Paths / lanes
  const mapPaths = getGamePaths(mapData);
  const showPaths =
    (mapData.editorLayers?.path.sprites.length ?? 1) > 0 || (mapData.paths?.length ?? 0) > 0;
  if (showPaths) {
    const strokeW = Math.max(24, (mapData.lane?.halfWidth ?? 70) * 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const path of mapPaths) {
      if (path.points.length < 2) continue;
      ctx.beginPath();
      path.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      if (path.closed) ctx.closePath();
      ctx.strokeStyle = '#78694c';
      ctx.lineWidth = strokeW;
      ctx.stroke();

      ctx.strokeStyle = '#b09a6b';
      ctx.lineWidth = 8;
      ctx.setLineDash([28, 18]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Obstacles / props
  const mapProps = getGameObstacles(mapData);
  for (const prop of mapProps) {
    ctx.beginPath();
    ctx.arc(prop.x, prop.y, Math.max(18, prop.radius), 0, Math.PI * 2);
    ctx.fillStyle =
      prop.kind === 'roBoulder' || prop.kind === 'roRuin' || prop.kind === 'roBrokenPillar'
        ? '#64748b'
        : '#2d4c1e';
    ctx.fill();
  }

  // Landmarks
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#1a1218';
  for (const landmark of mapData.buildings.landmarks) {
    ctx.fillStyle = landmark.kind === 'goldMine' ? '#fbbf24' : '#b8945e';
    ctx.fillRect(landmark.x - 28, landmark.y - 28, 56, 56);
    ctx.strokeRect(landmark.x - 28, landmark.y - 28, 56, 56);
  }

  // Jungle / creep camps
  const proceduralObjects = mapData.proceduralObjects ?? [];
  const proceduralCamps = proceduralObjects.flatMap((obj) => {
    const match = /^creep_(wolf|snake|lion)$/.exec(obj.itemId);
    if (!match) return [];
    return [{ kind: match[1], x: obj.x, y: obj.y }];
  });
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#f1d59a';
  for (const camp of [...mapData.camps, ...proceduralCamps]) {
    ctx.beginPath();
    ctx.arc(camp.x, camp.y, camp.kind === 'lion' ? 32 : 22, 0, Math.PI * 2);
    ctx.fillStyle = camp.kind === 'lion' ? '#d97706' : '#a3b478';
    ctx.fill();
    ctx.stroke();
  }

  // Towers
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#f7d889';
  for (const [team, tower] of Object.entries(mapData.buildings.towers)) {
    if (tower.deleted) continue;
    ctx.fillStyle = team === 'blue' ? '#4b88c9' : '#c94b4b';
    ctx.fillRect(tower.x - 34, tower.y - 34, 68, 68);
    ctx.strokeRect(tower.x - 34, tower.y - 34, 68, 68);
  }

  // Fountains
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fef08a';
  for (const [team, fountain] of Object.entries(mapData.buildings.fountains)) {
    if (fountain.deleted) continue;
    ctx.beginPath();
    ctx.arc(fountain.x, fountain.y, fountain.radius, 0, Math.PI * 2);
    ctx.fillStyle = team === 'blue' ? '#3b82f6' : '#ef4444';
    ctx.fill();
    ctx.stroke();
  }

  // Procedural units
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1a1218';
  for (const obj of proceduralObjects) {
    let team: 'blue' | 'red' | null = null;
    let r = 0;
    if (/^hero_(heracles|artemis|hades|dionysus)_(blue|red)_1$/.test(obj.itemId)) {
      team = obj.itemId.includes('_red_') ? 'red' : 'blue';
      r = 30;
    } else if (/^minion_(melee|ranged)_(blue|red)$/.test(obj.itemId)) {
      team = obj.itemId.endsWith('_red') ? 'red' : 'blue';
      r = 16;
    }
    if (!team) continue;
    ctx.beginPath();
    ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
    ctx.fillStyle = team === 'blue' ? '#93c5fd' : '#fca5a5';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Crisp subtle inner frame shadow
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, width, height);

  return canvas.toDataURL('image/png');
}

interface GamePreviewProps {
  mapData: MapData;
  className?: string;
}

/**
 * Renders a map's stored thumbnail sprite from its sprite collection (`customSprites`,
 * hydrated sprite registry, or cached slice of `atlasImageDataUrl`). Never generates
 * procedural SVG or canvas artwork on the fly during render.
 */
export const GamePreview: React.FC<GamePreviewProps> = ({ mapData, className = '' }) => {
  const thumbKey = mapData.thumbSprite?.trim() ?? '';
  const directThumbUrl = thumbKey
    ? (mapData.customSprites?.[thumbKey] ?? getSpriteDataUrl(thumbKey))
    : '';
  const atlasCacheKey =
    !directThumbUrl && thumbKey && mapData.atlasImageDataUrl
      ? `${mapData.id}:${thumbKey}:${mapData.atlasImageDataUrl.length}`
      : '';
  const [atlasThumbUrl, setAtlasThumbUrl] = useState<string>(() =>
    atlasCacheKey ? ATLAS_THUMB_CACHE.get(atlasCacheKey) ?? '' : ''
  );

  useEffect(() => {
    if (!atlasCacheKey || !thumbKey || !mapData.atlasImageDataUrl) {
      setAtlasThumbUrl('');
      return;
    }
    const cached = ATLAS_THUMB_CACHE.get(atlasCacheKey);
    if (cached) {
      setAtlasThumbUrl(cached);
      return;
    }
    const entry = mapData.atlasLayout?.sprites?.find((s) => s.key === thumbKey);
    if (!entry || typeof Image === 'undefined' || typeof document === 'undefined') {
      setAtlasThumbUrl('');
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const cv = document.createElement('canvas');
      cv.width = entry.w;
      cv.height = entry.h;
      const cx = cv.getContext('2d');
      if (!cx) return;
      cx.imageSmoothingEnabled = false;
      cx.drawImage(img, entry.x, entry.y, entry.w, entry.h, 0, 0, entry.w, entry.h);
      const url = cv.toDataURL();
      ATLAS_THUMB_CACHE.set(atlasCacheKey, url);
      setAtlasThumbUrl(url);
    };
    img.src = mapData.atlasImageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [atlasCacheKey, thumbKey, mapData.atlasImageDataUrl, mapData.atlasLayout]);

  const thumbUrl = directThumbUrl || atlasThumbUrl;

  if (thumbUrl) {
    return (
      <div
        role="img"
        aria-label={`${mapData.name} map preview`}
        className={`${className} overflow-hidden flex items-center justify-center`}
      >
        <img
          src={thumbUrl}
          alt={`${mapData.name} map preview`}
          className="pixel-img block w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${mapData.name} map preview unavailable`}
      className={`${className} overflow-hidden flex flex-col items-center justify-center gap-1 bg-[#344d1d] text-[#d4c3a2]`}
    >
      <span className="font-rpg-num text-[9px] uppercase tracking-wider opacity-85">
        No Preview
      </span>
      <span className="text-[8px] opacity-65 px-2 text-center truncate max-w-full">
        {mapData.name}
      </span>
    </div>
  );
};
