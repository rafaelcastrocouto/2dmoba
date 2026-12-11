import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  CELL_SIZE,
  getCustomLayerTileSet,
  getMapSettings,
  GOLD_MINE_CAPTURE_RADIUS,
  GOLD_MINE_RING_RADIUS,
  JUNGLE_CAMPS,
  LANE_END,
  LANE_START,
  MAP_DATA,
  RECALL_DURATION,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from './constants';
import { MobaEngine } from './engine';
import { getMapScale } from './camera';
import {
  computeAutotileMask,
  getAutotileTileCanvas,
  resolveAutotileSet,
} from './autotile';
import type { AutotileSetDef } from './atlas';
import { dist, pointToSegmentDist } from './pathfinding';
import { getSpriteCanvas } from './sprites';

function terrainHash(c: number, r: number) {
  const value = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function worldToScreen(wx: number, wy: number, camX: number, camY: number, viewW: number, viewH: number) {
  return { x: wx - (camX - viewW / 2), y: wy - (camY - viewH / 2) };
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
  centered = true
) {
  const sp = getSpriteCanvas(key);
  if (!sp) return;
  if (centered) ctx.drawImage(sp, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  else ctx.drawImage(sp, Math.round(x), Math.round(y), w, h);
}

function getObstacleDrawSize(kind: string): { width: number; height: number } {
  return MAP_DATA.propDrawSizes[kind] || { width: 32, height: 32 };
}

const CREEP_DRAW_SIZE: Record<'wolf' | 'snake' | 'lion', [number, number]> = {
  wolf: [40, 32],
  snake: [36, 32],
  lion: [54, 44],
};

function drawFakeShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  castScale = 1.25,
  castOffsetX = 4,
  castOffsetY = 2
) {
  ctx.save();
  // Soft directional cast shadow (top-left light casting down-right)
  ctx.fillStyle = 'rgba(10, 8, 14, 0.24)';
  ctx.beginPath();
  ctx.ellipse(
    x + castOffsetX,
    y + castOffsetY,
    rx * castScale,
    ry * castScale,
    0.16,
    0,
    Math.PI * 2
  );
  ctx.fill();
  // Grounded contact shadow directly beneath base/feet
  ctx.fillStyle = 'rgba(8, 6, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.9, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTargetHudHighlight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  boxLeft: number,
  boxTop: number,
  boxW: number,
  boxH: number,
  ringYOffset: number,
  ringRx: number,
  ringRy: number,
  isHovered: boolean,
  isPredictedAttack: boolean,
  isEnemy: boolean,
  time: number
) {
  if (!isHovered && !isPredictedAttack) return;

  const pulse = 0.72 + 0.28 * Math.sin(time * 7);
  const color = isPredictedAttack
    ? isHovered
      ? '#fde047'
      : '#f87171'
    : isEnemy
      ? '#fde047'
      : '#7dd3fc';

  ctx.save();
  // Ground highlight ring
  ctx.strokeStyle = color;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = isPredictedAttack ? 2.5 : 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ringYOffset, ringRx, ringRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (isPredictedAttack) {
    ctx.globalAlpha = 0.18 * pulse;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ringYOffset, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4 pixel-art HUD corner brackets framing the unit
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = '#140e18';
  ctx.lineWidth = 4;
  const arm = Math.max(5, Math.min(9, Math.round(Math.min(boxW, boxH) * 0.22)));
  const x0 = Math.round(boxLeft);
  const y0 = Math.round(boxTop);
  const x1 = Math.round(boxLeft + boxW);
  const y1 = Math.round(boxTop + boxH);

  const traceCorners = () => {
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0, y0 + arm);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + arm, y0);
    // Top-right
    ctx.moveTo(x1 - arm, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + arm);
    // Bottom-left
    ctx.moveTo(x0, y1 - arm);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0 + arm, y1);
    // Bottom-right
    ctx.moveTo(x1 - arm, y1);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 - arm);
    ctx.stroke();
  };

  traceCorners();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  traceCorners();

  // Small downward target marker above the unit when it will be targeted by Attack
  if (isPredictedAttack) {
    const bob = Math.sin(time * 8) * 1.5;
    const tipY = y0 - 4 + bob;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#140e18';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, tipY + 5);
    ctx.lineTo(cx - 5, tipY - 2);
    ctx.lineTo(cx + 5, tipY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: MobaEngine,
  viewW: number,
  viewH: number
) {
  const mapScale = getMapScale(viewW, viewH);
  const fogEnabled = engine.isFogEnabled();
  const playerTeam = engine.getPlayer()?.team ?? 'blue';
  ctx.clearRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.scale(mapScale, mapScale);
  viewW /= mapScale;
  viewH /= mapScale;
  ctx.fillStyle = fogEnabled ? '#07050b' : '#4f7328';
  ctx.fillRect(0, 0, viewW, viewH);

  const left = engine.camX - viewW / 2;
  const top = engine.camY - viewH / 2;
  const c0 = Math.max(0, Math.floor(left / CELL_SIZE));
  const c1 = Math.min(WORLD_TILES_X - 1, Math.ceil((left + viewW) / CELL_SIZE));
  const r0 = Math.max(0, Math.floor(top / CELL_SIZE));
  const r1 = Math.min(WORLD_TILES_Y - 1, Math.ceil((top + viewH) / CELL_SIZE));
  const terrainTypesByCharacter = new Map(
    MAP_DATA.terrainLegend.map((terrain) => [terrain.character, terrain] as const)
  );

  const autotileSets = MAP_DATA.atlasLayout?.autotileSets;

  const laneDeleted = Boolean(MAP_DATA.editorLayers?.tiles?.laneDeleted);

  // Terrain tiles (skip tiles buried inside deep unexplored fog)
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (fogEnabled && engine.isDeepFogCell(c, r)) continue;
      const sp = worldToScreen(
        (c + 0.5) * CELL_SIZE,
        (r + 0.5) * CELL_SIZE,
        engine.camX,
        engine.camY,
        viewW,
        viewH
      );
      if (sp.x < -CELL_SIZE || sp.x > viewW + CELL_SIZE || sp.y < -CELL_SIZE || sp.y > viewH + CELL_SIZE) continue;
      const rawCharacter = MAP_DATA.terrain[r][c];
      const character = laneDeleted && rawCharacter === 'l' ? 'g' : rawCharacter;
      const terrainType = terrainTypesByCharacter.get(character);
      if (!terrainType) throw new Error(`Unknown terrain character "${character}" at (${c}, ${r})`);
      if (terrainType.pattern === 'autotile') {
        const autoSet = resolveAutotileSet(
          terrainType.autotileSetId,
          autotileSets,
          character === 'l' ? 'stone_auto' : 'grass_auto'
        );
        if (autoSet) {
          const mask = computeAutotileMask((nc, nr) => {
            if (nc < 0 || nr < 0 || nr >= MAP_DATA.terrain.length || nc >= (MAP_DATA.terrain[nr]?.length ?? 0)) {
              return true;
            }
            const ncRaw = MAP_DATA.terrain[nr][nc];
            const ncChar = laneDeleted && ncRaw === 'l' ? 'g' : ncRaw;
            return ncChar === character;
          }, c, r);
          const autoCanvas = getAutotileTileCanvas(autoSet, mask);
          if (autoCanvas) {
            ctx.drawImage(
              autoCanvas,
              Math.round(sp.x - CELL_SIZE / 2),
              Math.round(sp.y - CELL_SIZE / 2),
              CELL_SIZE,
              CELL_SIZE
            );
            continue;
          }
        }
      }
      const layerCfg =
        character === 'l'
          ? MAP_DATA.editorLayers?.tiles?.lane
          : MAP_DATA.editorLayers?.tiles?.grass;
      const variants =
        layerCfg && layerCfg.sprites.length > 0
          ? layerCfg.sprites
          : terrainType.id
            ? [terrainType.id, ...terrainType.variants]
            : [...terrainType.variants];
      if (variants.length > 0) {
        const procedural = layerCfg ? layerCfg.procedural : true;
        const pattern = layerCfg ? layerCfg.pattern : terrainType.pattern;
        const variantIndex = procedural
          ? pattern === 'chess'
            ? (c + r) % variants.length
            : Math.floor(terrainHash(c, r) * variants.length)
          : 0;
        const tileId = variants[variantIndex];
        drawSprite(ctx, tileId, sp.x, sp.y, CELL_SIZE, CELL_SIZE);
      }
    }
  }

  // Custom tile layers
  const customTileLayers = MAP_DATA.editorLayers?.tiles?.customLayers;
  if (customTileLayers && customTileLayers.length > 0) {
    for (const layer of customTileLayers) {
      if (layer.visible === false || layer.tiles.length === 0) continue;
      const tileSet = getCustomLayerTileSet(layer.tiles);
      const autoSet =
        layer.pattern === 'autotile'
          ? resolveAutotileSet(layer.autotileSetId, autotileSets, 'grass_auto')
          : undefined;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (fogEnabled && engine.isDeepFogCell(c, r)) continue;
          if (!tileSet.has(`${c},${r}`)) continue;
          const sp = worldToScreen(
            (c + 0.5) * CELL_SIZE,
            (r + 0.5) * CELL_SIZE,
            engine.camX,
            engine.camY,
            viewW,
            viewH
          );
          if (autoSet) {
            const mask = computeAutotileMask((nc, nr) => tileSet.has(`${nc},${nr}`), c, r);
            const autoCanvas = getAutotileTileCanvas(autoSet, mask);
            if (autoCanvas) {
              ctx.drawImage(
                autoCanvas,
                Math.round(sp.x - CELL_SIZE / 2),
                Math.round(sp.y - CELL_SIZE / 2),
                CELL_SIZE,
                CELL_SIZE
              );
              continue;
            }
          }
          if (layer.sprites.length > 0) {
            const variantIndex = layer.procedural
              ? layer.pattern === 'chess'
                ? (c + r) % layer.sprites.length
                : Math.floor(terrainHash(c, r) * layer.sprites.length)
              : 0;
            drawSprite(ctx, layer.sprites[variantIndex], sp.x, sp.y, CELL_SIZE, CELL_SIZE);
          }
        }
      }
    }
  }

  const pathLayer = MAP_DATA.editorLayers?.path;
  if (pathLayer && pathLayer.sprites.length > 0) {
    const isPathCell = (nc: number, nr: number) => {
      const nx = (nc + 0.5) * CELL_SIZE;
      const ny = (nr + 0.5) * CELL_SIZE;
      return (
        pointToSegmentDist(
          nx,
          ny,
          MAP_DATA.lane.start.x,
          MAP_DATA.lane.start.y,
          MAP_DATA.lane.end.x,
          MAP_DATA.lane.end.y
        ) <=
        pathLayer.width / 2
      );
    };
    const pathAutoSet =
      pathLayer.pattern === 'autotile'
        ? resolveAutotileSet(pathLayer.autotileSetId, autotileSets, 'stone_auto')
        : undefined;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (fogEnabled && engine.isDeepFogCell(c, r)) continue;
        if (!isPathCell(c, r)) continue;
        const x = (c + 0.5) * CELL_SIZE;
        const y = (r + 0.5) * CELL_SIZE;
        const sp = worldToScreen(x, y, engine.camX, engine.camY, viewW, viewH);
        if (pathAutoSet) {
          const mask = computeAutotileMask(isPathCell, c, r);
          const autoCanvas = getAutotileTileCanvas(pathAutoSet, mask);
          if (autoCanvas) {
            ctx.drawImage(
              autoCanvas,
              Math.round(sp.x - CELL_SIZE / 2),
              Math.round(sp.y - CELL_SIZE / 2),
              CELL_SIZE,
              CELL_SIZE
            );
            continue;
          }
        }
        const variantIndex = pathLayer.procedural
          ? pathLayer.pattern === 'chess'
            ? (c + r) % pathLayer.sprites.length
            : Math.floor(terrainHash(c, r) * pathLayer.sprites.length)
          : 0;
        drawSprite(ctx, pathLayer.sprites[variantIndex], sp.x, sp.y, CELL_SIZE, CELL_SIZE);
      }
    }
  }

  // Non-blocking forest floor debris (leaves, wildflowers, pebbles, amphora shards, cracks)
  for (const fd of engine.floorDebris) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(fd.x, fd.y)) continue;
    const enabledTileSprites = MAP_DATA.editorLayers?.tiles.sprites;
    if (enabledTileSprites && !enabledTileSprites.includes(fd.kind)) continue;
    const sp = worldToScreen(fd.x, fd.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -40 || sp.x > viewW + 40 || sp.y < -40 || sp.y > viewH + 40) continue;
    drawSprite(ctx, fd.kind, sp.x, sp.y, fd.size, fd.size);
  }

  // Jungle camp glade rings
  for (const camp of JUNGLE_CAMPS) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(camp.x, camp.y)) continue;
    const sp = worldToScreen(camp.x, camp.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -120 || sp.x > viewW + 120 || sp.y < -120 || sp.y > viewH + 120) continue;
    ctx.save();
    ctx.fillStyle = camp.kind === 'lion' ? 'rgba(217, 119, 6, 0.11)' : 'rgba(163, 180, 120, 0.1)';
    ctx.strokeStyle = camp.kind === 'lion' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(213, 196, 154, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, camp.kind === 'lion' ? 68 : 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Gold Mine conquest ground rings (glow clockwise as a hero conquers nearby)
  for (const mine of engine.goldMines) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(mine.x, mine.y)) continue;
    const mineVisible = !fogEnabled || engine.isWorldPosVisibleToPlayer(mine.x, mine.y);
    const sp = worldToScreen(mine.x, mine.y + 8, engine.camX, engine.camY, viewW, viewH);
    if (
      sp.x < -GOLD_MINE_CAPTURE_RADIUS - 40 ||
      sp.x > viewW + GOLD_MINE_CAPTURE_RADIUS + 40 ||
      sp.y < -GOLD_MINE_CAPTURE_RADIUS - 40 ||
      sp.y > viewH + GOLD_MINE_CAPTURE_RADIUS + 40
    ) {
      continue;
    }

    const r = GOLD_MINE_RING_RADIUS;
    const isCooldown = mineVisible && mine.cooldownTimer > 0;
    const isActive = mineVisible && mine.progress > 0 && !isCooldown;

    ctx.save();
    // Subtle outer capture zone perimeter
    ctx.strokeStyle = isCooldown
      ? 'rgba(148, 163, 184, 0.16)'
      : isActive
        ? 'rgba(253, 224, 71, 0.32)'
        : 'rgba(251, 191, 36, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, GOLD_MINE_CAPTURE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Base ring track
    ctx.fillStyle = isCooldown ? 'rgba(30, 41, 59, 0.10)' : 'rgba(251, 191, 36, 0.08)';
    ctx.strokeStyle = isCooldown
      ? 'rgba(148, 163, 184, 0.30)'
      : mine.contested
        ? 'rgba(248, 113, 113, 0.65)'
        : 'rgba(251, 191, 36, 0.40)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing clockwise conquest arc
    if (isActive) {
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + mine.progress * Math.PI * 2;
      const glowColor =
        mine.contested
          ? '#f87171'
          : mine.capturingTeam === 'red'
            ? '#fb923c'
            : '#fde047';

      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, startAngle, endAngle, false);
      ctx.stroke();

      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, startAngle, endAngle, false);
      ctx.stroke();

      // Leading glowing spark along clockwise tip
      const tipX = sp.x + Math.cos(endAngle) * r;
      const tipY = sp.y + Math.sin(endAngle) * r;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Status caption above the ring
    ctx.font = 'bold 10px Silkscreen, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let label = 'GOLD MINE';
    let labelColor = '#fde08a';
    if (isCooldown) {
      label = `MINE ${Math.ceil(mine.cooldownTimer)}s`;
      labelColor = '#cbd5e1';
    } else if (mine.contested) {
      label = 'CONTESTED!';
      labelColor = '#fca5a5';
    } else if (isActive) {
      label = `CONQUERING ${Math.round(mine.progress * 100)}%`;
      labelColor = '#fef08a';
    }
    ctx.fillStyle = '#120d16';
    ctx.fillText(label, sp.x + 1, sp.y - r - 11);
    ctx.fillStyle = labelColor;
    ctx.fillText(label, sp.x, sp.y - r - 12);
    ctx.restore();
  }

  // Dead creep respawn countdowns
  for (const c of engine.creeps) {
    if (c.hp > 0) continue;
    if (fogEnabled && !engine.isWorldPosVisibleToPlayer(c.homeX, c.homeY)) continue;
    const sp = worldToScreen(c.homeX, c.homeY, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -60 || sp.x > viewW + 60 || sp.y < -60 || sp.y > viewH + 60) continue;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 13, 22, 0.72)';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c7a76b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fde08a';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.max(1, Math.ceil(c.respawnTimer))}s`, sp.x, sp.y);
    ctx.restore();
  }

  // Lane curb subtle earth/stone border (replaces stark dashed line)
  if (!pathLayer || pathLayer.sprites.length > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 75, 72, 0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    const l1a = worldToScreen(LANE_START.x - 100, LANE_START.y - 30, engine.camX, engine.camY, viewW, viewH);
    const l1b = worldToScreen(LANE_END.x - 100, LANE_END.y - 30, engine.camX, engine.camY, viewW, viewH);
    ctx.beginPath();
    ctx.moveTo(l1a.x, l1a.y);
    ctx.lineTo(l1b.x, l1b.y);
    ctx.stroke();
    const l2a = worldToScreen(LANE_START.x + 100, LANE_START.y + 30, engine.camX, engine.camY, viewW, viewH);
    const l2b = worldToScreen(LANE_END.x + 100, LANE_END.y + 30, engine.camX, engine.camY, viewW, viewH);
    ctx.beginPath();
    ctx.moveTo(l2a.x, l2a.y);
    ctx.lineTo(l2b.x, l2b.y);
    ctx.stroke();
    ctx.restore();
  }

  // Fountains & Forges
  for (const f of [BLUE_FOUNTAIN, RED_FOUNTAIN]) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(f.x, f.y)) continue;
    const sp = worldToScreen(f.x, f.y, engine.camX, engine.camY, viewW, viewH);
    if (
      sp.x >= -f.radius && sp.x <= viewW + f.radius &&
      sp.y >= -f.radius && sp.y <= viewH + f.radius
    ) {
      ctx.save();
      const grd = ctx.createRadialGradient(sp.x, sp.y, 10, sp.x, sp.y, f.radius);
      grd.addColorStop(0, f === BLUE_FOUNTAIN ? 'rgba(96,165,250,0.25)' : 'rgba(248,113,113,0.25)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawFakeShadow(ctx, sp.x, sp.y + 8, 44, 26, 1.14, 7, 4);
      drawSprite(ctx, f === BLUE_FOUNTAIN ? 'fountainblue' : 'fountainred', sp.x, sp.y, 96, 96);
    }
  }

  // Traps
  for (const tr of engine.traps) {
    if (fogEnabled && tr.team !== playerTeam && !engine.isWorldPosVisibleToPlayer(tr.x, tr.y)) continue;
    const sp = worldToScreen(tr.x, tr.y, engine.camX, engine.camY, viewW, viewH);
    ctx.globalAlpha = tr.life < 2 ? tr.life / 2 : 1;
    drawSprite(ctx, 'trapGrove', sp.x, sp.y, 32, 32);
    ctx.globalAlpha = 1;
  }

  // Zones
  for (const z of engine.zones) {
    if (z.delay && z.delay > 0) continue;
    if (fogEnabled && z.team !== playerTeam && !engine.isWorldPosVisibleToPlayer(z.x, z.y)) continue;
    const sp = worldToScreen(z.x, z.y, engine.camX, engine.camY, viewW, viewH);
    ctx.save();
    ctx.globalAlpha = Math.min(1, z.life * 2);
    const colors: Record<string, string> = {
      volley: '#a3e4d7',
      underworld: '#bb8fce',
      miasma: '#bb8fce',
      poisontrail: '#e67e22',
      bacchanalia: '#d35400',
      chain: '#6c3483',
    };
    const col = colors[z.type] || '#f1c40f';
    if (z.type === 'chain' && z.dx !== undefined && z.dy !== undefined && z.len !== undefined) {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x + z.dx * z.len, sp.y + z.dy * z.len);
      ctx.stroke();
    } else {
      ctx.fillStyle = col + '44';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, z.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Y-sorted drawables: trees/debris obstacles, towers, jungle creeps, minions, heroes
  type DrawItem = { sortY: number; draw: () => void };
  const drawables: DrawItem[] = [];

  for (const forge of [BLUE_FORGE_POS, RED_FORGE_POS]) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(forge.x, forge.y)) continue;
    const fsp = worldToScreen(forge.x, forge.y, engine.camX, engine.camY, viewW, viewH);
    if (fsp.x < -60 || fsp.x > viewW + 60 || fsp.y < -60 || fsp.y > viewH + 60) continue;
    drawables.push({
      sortY: forge.y + 10,
      draw: () => {
        drawFakeShadow(ctx, fsp.x, fsp.y + 24, 26, 9, 1.32, 8, 3);
        drawSprite(ctx, forge === BLUE_FORGE_POS ? 'forgeblue' : 'forgered', fsp.x, fsp.y, 56, 68);
      },
    });
  }

  for (const obs of engine.obstacles) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(obs.x, obs.y)) continue;
    const sp = worldToScreen(obs.x, obs.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -120 || sp.x > viewW + 120 || sp.y < -120 || sp.y > viewH + 120) continue;
    const isForgeBuilding = obs.kind === 'forgeBuilding';
    const { width: w, height: h } = isForgeBuilding
      ? { width: 56, height: 68 }
      : getObstacleDrawSize(obs.kind);
    const spriteKey = isForgeBuilding
      ? obs.team === 'red'
        ? 'forgered'
        : 'forgeblue'
      : obs.kind;
    const isBuilding =
      isForgeBuilding ||
      obs.kind === 'goldMine' ||
      obs.kind === 'buildingWatchtower';
    drawables.push({
      sortY: isBuilding ? obs.y + 10 : obs.y,
      draw: () => {
        if (isForgeBuilding) {
          drawFakeShadow(ctx, sp.x, sp.y + 24, 26, 9, 1.32, 8, 3);
        } else if (isBuilding) {
          drawFakeShadow(ctx, sp.x, sp.y + h * 0.34, w * 0.4, 10, 1.35, 9, 3);
        } else {
          drawFakeShadow(ctx, sp.x, sp.y + h * 0.34, w * 0.36, 6, 1.25, 5, 2);
        }
        drawSprite(ctx, spriteKey, sp.x, sp.y, w, h);
        if (obs.kind === 'goldMine') {
          const pulse = 0.22 + 0.08 * Math.sin(engine.matchTime * 4.2);
          ctx.fillStyle = `rgba(250, 224, 140, ${pulse.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sp.x - 12, sp.y + 14, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }

  for (const t of engine.towers) {
    if (t.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(t)) continue;
    const sp = worldToScreen(t.x, t.y, engine.camX, engine.camY, viewW, viewH);
    drawables.push({
      sortY: t.y + 18,
      draw: () => {
        drawFakeShadow(ctx, sp.x, sp.y + 44, 32, 11, 1.38, 14, 4);
        const isHovered = engine.hoveredTargetId === t.id;
        const isPredicted = engine.predictedTargetId === t.id;
        const p = engine.getPlayer();
        const playerTeam = p?.team ?? 'blue';
        drawTargetHudHighlight(
          ctx,
          sp.x,
          sp.y,
          sp.x - 40,
          sp.y - 60,
          80,
          118,
          38,
          44,
          15,
          isHovered,
          isPredicted,
          t.team !== playerTeam,
          engine.matchTime
        );
        drawSprite(ctx, t.team === 'blue' ? 'towerblue' : 'towerred', sp.x, sp.y, 80, 120);
        const bw = 66;
        const bh = 8;
        ctx.fillStyle = '#1a1521';
        ctx.fillRect(sp.x - bw / 2, sp.y - 70, bw, bh + 2);
        const pct = t.hp / t.maxHp;
        ctx.fillStyle = t.team === 'blue' ? '#3b82f6' : '#ef4444';
        ctx.fillRect(sp.x - bw / 2 + 1, sp.y - 69, (bw - 2) * pct, bh);
        if (p && (!fogEnabled || engine.isWorldPosVisibleToPlayer(t.x, t.y)) && dist(p.x, p.y, t.x, t.y) < t.range + 80) {
          ctx.save();
          ctx.strokeStyle = t.team === playerTeam ? 'rgba(125,211,252,0.3)' : 'rgba(252,165,165,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, t.range, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      },
    });
  }

  for (const c of engine.creeps) {
    if (c.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(c)) continue;
    const sp = worldToScreen(c.x, c.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -80 || sp.x > viewW + 80 || sp.y < -80 || sp.y > viewH + 80) continue;
    drawables.push({
      sortY: c.y,
      draw: () => {
        const [w, h] = CREEP_DRAW_SIZE[c.kind];
        let creepKey = `creep_${c.kind}`;
        let lunge = 0;
        let bob = 0;

        if (c.attackAnimTimer > 0) {
          const progress = 1 - c.attackAnimTimer / 0.3;
          if (progress < 0.36) {
            creepKey += '_atk1';
            lunge = -3 * (progress / 0.36);
          } else {
            creepKey += '_atk2';
            lunge = Math.sin(((progress - 0.36) / 0.64) * Math.PI) * 8;
          }
        } else if (c.aggroTargetId || dist(c.x, c.y, c.homeX, c.homeY) > 10) {
          if (Math.floor(c.walkAnimTimer * 7) % 2 === 1) creepKey += '_idle2';
          bob = Math.round(Math.abs(Math.sin(c.walkAnimTimer * 10)) * 2);
        } else {
          if (Math.floor(c.idleAnimTimer * 2.2) % 2 === 1) creepKey += '_idle2';
        }

        const lx = Math.cos(c.attackAngle) * lunge;
        const ly = Math.sin(c.attackAngle) * lunge;

        // Ground fake shadow
        drawFakeShadow(ctx, sp.x, sp.y + h * 0.36, w * 0.36, 6, 1.24, 4, 2);

        if (c.aggroTargetId) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + h * 0.36, w * 0.4, 7, 0, 0, Math.PI * 2);
          ctx.stroke();

          const chX = sp.x + Math.cos(c.headingAngle) * (w * 0.43);
          const chY = sp.y + h * 0.36 + Math.sin(c.headingAngle) * 8;
          ctx.save();
          ctx.translate(chX, chY);
          ctx.rotate(c.headingAngle);
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#1a1218';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(5, 0);
          ctx.lineTo(-2, -3.5);
          ctx.lineTo(-2, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        const isHovered = engine.hoveredTargetId === c.id;
        const isPredicted = engine.predictedTargetId === c.id;
        drawTargetHudHighlight(
          ctx,
          sp.x,
          sp.y,
          sp.x - w / 2 - 2,
          sp.y - h / 2 - 2,
          w + 4,
          h + 4,
          h * 0.36,
          w * 0.46,
          9,
          isHovered,
          isPredicted,
          true,
          engine.matchTime
        );

        ctx.save();
        if (c.facing < 0) {
          ctx.translate(sp.x + lx, sp.y + ly - bob);
          ctx.scale(-1, 1);
          drawSprite(ctx, getSpriteCanvas(creepKey) ? creepKey : `creep_${c.kind}`, 0, 0, w, h);
        } else {
          drawSprite(
            ctx,
            getSpriteCanvas(creepKey) ? creepKey : `creep_${c.kind}`,
            sp.x + lx,
            sp.y + ly - bob,
            w,
            h
          );
        }
        ctx.restore();

        if (c.hitFlash > 0) {
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = '#fff';
          ctx.fillRect(sp.x - w / 2 + 2, sp.y - h / 2 + 2, w - 4, h - 4);
          ctx.globalAlpha = 1;
        }

        const bw = c.kind === 'lion' ? 52 : 34;
        const bh = c.kind === 'lion' ? 6 : 4;
        const barY = sp.y - h / 2 - 10;
        ctx.fillStyle = '#1a1521';
        ctx.fillRect(sp.x - bw / 2 - 1, barY - 1, bw + 2, bh + 2);
        ctx.fillStyle = c.kind === 'lion' ? '#f59e0b' : c.kind === 'snake' ? '#4ade80' : '#fbbf24';
        ctx.fillRect(sp.x - bw / 2, barY, bw * (c.hp / c.maxHp), bh);

        if (c.kind === 'lion') {
          ctx.fillStyle = '#fde08a';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('Nemean Lion', sp.x, barY - 4);
        }

        if (c.stunTimer > 0) {
          ctx.fillStyle = '#fde047';
          ctx.font = '11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('✶', sp.x, barY - 10);
        }
        if (c.poisonStacks > 0 && c.poisonTimer > 0) {
          ctx.fillStyle = '#a3e4d7';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('☠' + c.poisonStacks, sp.x + bw / 2 + 10, barY + 4);
        }
      },
    });
  }

  for (const m of engine.minions) {
    if (m.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(m)) continue;
    const sp = worldToScreen(m.x, m.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -60 || sp.x > viewW + 60 || sp.y < -60 || sp.y > viewH + 60) continue;
    drawables.push({
      sortY: m.y,
      draw: () => {
        const baseMinionKey = `minion_${m.kind}_${m.team}`;
        let minionKey = baseMinionKey;
        let lunge = 0;
        let bob = 0;

        if (m.attackAnimTimer > 0) {
          const progress = 1 - m.attackAnimTimer / 0.28;
          if (progress < 0.36) {
            minionKey += '_atk1';
            lunge = -2.5 * (progress / 0.36);
          } else {
            minionKey += '_atk2';
            lunge = Math.sin(((progress - 0.36) / 0.64) * Math.PI) * 6;
          }
        } else if (m.path.length > 0) {
          if (Math.floor(m.walkAnimTimer * 7) % 2 === 1) minionKey += '_idle2';
          bob = Math.round(Math.abs(Math.sin(m.walkAnimTimer * 10)) * 1.5);
        } else {
          if (Math.floor(m.idleAnimTimer * 2.4) % 2 === 1) minionKey += '_idle2';
        }

        const lx = Math.cos(m.attackAngle) * lunge;
        const ly = Math.sin(m.attackAngle) * lunge;
        const resolvedMinionKey = getSpriteCanvas(minionKey) ? minionKey : baseMinionKey;

        // Ground fake shadow for minions
        drawFakeShadow(ctx, sp.x, sp.y + 11, 11, 4, 1.24, 3, 1.5);

        const isHovered = engine.hoveredTargetId === m.id;
        const isPredicted = engine.predictedTargetId === m.id;
        const p = engine.getPlayer();
        drawTargetHudHighlight(
          ctx,
          sp.x,
          sp.y,
          sp.x - 15,
          sp.y - 16,
          30,
          32,
          12,
          18,
          7,
          isHovered,
          isPredicted,
          m.team !== (p?.team ?? 'blue'),
          engine.matchTime
        );
        ctx.save();
        if (m.isSummon) {
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + 12, 14, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.86;
        }
        if (m.facing < 0) {
          ctx.translate(sp.x + lx, sp.y + ly - bob);
          ctx.scale(-1, 1);
          drawSprite(ctx, resolvedMinionKey, 0, 0, 26, 30);
        } else {
          drawSprite(ctx, resolvedMinionKey, sp.x + lx, sp.y + ly - bob, 26, 30);
        }
        ctx.restore();
        if (m.hitFlash > 0) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = '#fff';
          ctx.fillRect(sp.x - 12, sp.y - 14, 24, 26);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#2b2a33';
        ctx.fillRect(sp.x - 12, sp.y - 18, 24, 4);
        ctx.fillStyle = m.isSummon ? '#c084fc' : m.team === 'blue' ? '#60a5fa' : '#f87171';
        ctx.fillRect(sp.x - 12, sp.y - 18, 24 * (m.hp / m.maxHp), 4);
      },
    });
  }

  for (const h of engine.heroes) {
    if (h.hp <= 0 && h.respawnTimer > 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(h)) continue;
    const sp = worldToScreen(h.x, h.y, engine.camX, engine.camY, viewW, viewH);
    drawables.push({
      sortY: h.y,
      draw: () => {
        const isPlayer = h.isPlayer;
        const km = isPlayer ? engine.keyboardMove : null;
        const tm = isPlayer ? engine.touchMove : null;
        const gm = isPlayer ? engine.gamepadMove : null;
        const isMoving =
          !h.dash &&
          (h.path.length > 0 ||
            Boolean(km && (km.up || km.down || km.left || km.right)) ||
            Boolean(tm && Math.hypot(tm.dx, tm.dy) > 0.08) ||
            Boolean(gm && Math.hypot(gm.dx, gm.dy) > 0.08));

        let frameSuffix = '_1';
        let lunge = 0;
        let walkBob = 0;

        if (h.attackAnimTimer > 0) {
          const progress = 1 - h.attackAnimTimer / 0.3;
          if (progress < 0.36) {
            frameSuffix = '_atk1';
            lunge = -3.5 * (progress / 0.36);
          } else {
            frameSuffix = '_atk2';
            lunge = Math.sin(((progress - 0.36) / 0.64) * Math.PI) * 8;
          }
        } else if (isMoving) {
          frameSuffix = Math.floor(h.walkAnimTimer * 7) % 2 === 1 ? '_idle2' : '_1';
          walkBob = Math.round(Math.abs(Math.sin(h.walkAnimTimer * 10)) * 2.5);
        } else {
          frameSuffix = Math.floor(h.idleAnimTimer * 2.2) % 2 === 1 ? '_idle2' : '_1';
        }

        const lx = Math.cos(h.attackAngle) * lunge;
        const ly = Math.sin(h.attackAngle) * lunge;

        drawFakeShadow(ctx, sp.x, sp.y + 28, 24, 8, 1.26, 5, 2);

        if (h.jungleBuffTimer > 0) {
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + 28, 29, 11, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        const ringColor = isPlayer ? '#fde047' : '#f87171';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 28, 25, 9, 0, 0, Math.PI * 2);
        ctx.stroke();

        // 360-degree turn-rotation facing pointer along selection ring
        const ptrX = sp.x + Math.cos(h.headingAngle) * 28;
        const ptrY = sp.y + 28 + Math.sin(h.headingAngle) * 11;
        ctx.save();
        ctx.translate(ptrX, ptrY);
        ctx.rotate(h.headingAngle);
        ctx.fillStyle = ringColor;
        ctx.strokeStyle = '#1a1218';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-3, -4);
        ctx.lineTo(-1.5, 0);
        ctx.lineTo(-3, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const isHovered = engine.hoveredTargetId === h.id;
        const isPredicted = engine.predictedTargetId === h.id;
        const player = engine.getPlayer();
        drawTargetHudHighlight(
          ctx,
          sp.x,
          sp.y,
          sp.x - 32,
          sp.y - 40,
          64,
          72,
          28,
          31,
          13,
          isHovered,
          isPredicted,
          h.team !== (player?.team ?? 'blue'),
          engine.matchTime
        );

        const baseHeroKey = `hero_${h.heroId}_${h.team}_1`;
        const spriteKey = `hero_${h.heroId}_${h.team}${frameSuffix}`;
        const sprite = getSpriteCanvas(spriteKey) || getSpriteCanvas(baseHeroKey);
        if (sprite) {
          ctx.save();
          if (h.facing < 0) {
            ctx.translate(sp.x + lx, sp.y + ly - walkBob);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, -32, -40, 64, 72);
          } else {
            ctx.drawImage(sprite, sp.x + lx - 32, sp.y + ly - walkBob - 40, 64, 72);
          }
          ctx.restore();
        }

        if (h.hitFlash > 0) {
          ctx.globalAlpha = 0.48;
          ctx.fillStyle = '#fff';
          ctx.fillRect(sp.x - 24, sp.y - 36, 48, 64);
          ctx.globalAlpha = 1;
        }

        const bw = 58;
        const bh = 6;
        const barFillW = Math.max(0, (bw - 2) * (h.hp / h.maxHp));
        ctx.fillStyle = '#1a1218';
        ctx.fillRect(sp.x - bw / 2, sp.y - 50, bw, bh + 2);
        ctx.fillStyle = isPlayer ? '#2a8251' : '#b5353a';
        ctx.fillRect(sp.x - bw / 2 + 1, sp.y - 49, barFillW, bh);
        if (barFillW > 2) {
          ctx.fillStyle = isPlayer ? '#a3e8b0' : '#f7a99c';
          ctx.fillRect(sp.x - bw / 2 + 1, sp.y - 49, barFillW, 2);
        }
        if (h.shield > 0) {
          ctx.fillStyle = '#e8b64c';
          ctx.fillRect(sp.x - bw / 2 + 1, sp.y - 49, (bw - 2) * Math.min(1, h.shield / h.maxHp), bh);
        }

        ctx.fillStyle = '#1a1220';
        ctx.fillRect(sp.x + bw / 2 - 2, sp.y - 50, 16, 14);
        ctx.strokeStyle = '#d5b470';
        ctx.lineWidth = 1;
        ctx.strokeRect(sp.x + bw / 2 - 2, sp.y - 50, 16, 14);
        ctx.fillStyle = '#fde08a';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(h.level), sp.x + bw / 2 + 6, sp.y - 39);

        if (h.stunTimer > 0) {
          ctx.fillStyle = '#fde047';
          ctx.font = '12px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('✶', sp.x, sp.y - 60);
        }
        if (h.rootTimer > 0) {
          ctx.strokeStyle = '#a3e4d7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y + 28, 22, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (h.poisonStacks > 0 && h.poisonTimer > 0) {
          ctx.fillStyle = '#a3e4d7';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('☠' + h.poisonStacks, sp.x, sp.y - 58);
        }
        if (h.recallTimer > 0) {
          ctx.strokeStyle = 'rgba(147,197,253,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 26 * (1 - h.recallTimer / RECALL_DURATION) + 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      },
    });
  }

  drawables.sort((a, b) => a.sortY - b.sortY);
  for (const d of drawables) d.draw();

  // Melee basic attack & cleave slash arcs
  for (const s of engine.slashes) {
    if (fogEnabled && !engine.isWorldPosVisibleToPlayer(s.x, s.y)) continue;
    const sp = worldToScreen(s.x, s.y, engine.camX, engine.camY, viewW, viewH);
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, s.radius * 0.72, s.angle - 0.85, s.angle + 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, s.radius * 0.72, s.angle - 0.65, s.angle + 0.65);
    ctx.stroke();
    ctx.restore();
  }

  // Projectiles (with directional rotation for arrows)
  for (const p of engine.projectiles) {
    if (fogEnabled && p.team !== playerTeam && !engine.isWorldPosVisibleToPlayer(p.x, p.y)) continue;
    const sp = worldToScreen(p.x, p.y, engine.camX, engine.camY, viewW, viewH);
    if (p.type === 'grape' || p.type === 'grape_auto') {
      ctx.fillStyle = '#8e44ad';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e67e22';
      ctx.beginPath();
      ctx.arc(sp.x - 2, sp.y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    let key = 'orbBlue';
    if (p.type === 'arrow') key = 'arrowSilver';
    else if (p.type === 'moonshot') key = 'arrowMoonshot';
    else if (p.type === 'orbBlue' || p.type === 'orbRed' || p.type === 'orbPurple') key = p.type;
    else if (p.type === 'soulbolt') key = 'orbPurple';

    const spSprite = getSpriteCanvas(key);
    if (spSprite) {
      const isArrow = p.type === 'arrow' || p.type === 'moonshot';
      const angle = isArrow && p.dx !== undefined && p.dy !== undefined ? Math.atan2(p.dy, p.dx) : 0;
      const w = p.type === 'moonshot' ? 26 : isArrow ? 20 : 18;
      const h = p.type === 'moonshot' ? 10 : isArrow ? 8 : 18;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      if (angle !== 0) ctx.rotate(angle);
      ctx.drawImage(spSprite, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = p.team === 'blue' ? '#60a5fa' : '#f87171';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Particles
  for (const p of engine.particles) {
    if (fogEnabled && !engine.isWorldPosVisibleToPlayer(p.x, p.y)) continue;
    const sp = worldToScreen(p.x, p.y, engine.camX, engine.camY, viewW, viewH);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(sp.x - p.size / 2, sp.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Floating texts
  ctx.textAlign = 'center';
  for (const ft of engine.floatingTexts) {
    if (fogEnabled && !engine.isWorldPosVisibleToPlayer(ft.x, ft.y)) continue;
    const sp = worldToScreen(ft.x, ft.y, engine.camX, engine.camY, viewW, viewH);
    ctx.globalAlpha = Math.min(1, ft.life * 2);
    ctx.font = `bold ${Math.round(12 * ft.scale)}px Silkscreen, monospace`;
    ctx.fillStyle = '#000';
    ctx.fillText(ft.text, sp.x + 1, sp.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, sp.x, sp.y);
  }
  ctx.globalAlpha = 1;

  // StarCraft-style Fog of War rendered above terrain, buildings, units, and effects
  if (fogEnabled) {
    renderFogOfWarLayer(ctx, engine, c0, c1, r0, r1, viewW, viewH, autotileSets);
  }

  // Move / attack click pulse
  if (engine.moveClickPulse) {
    engine.moveClickPulse.t += 0.016;
    const t = engine.moveClickPulse.t;
    if (t < 0.5) {
      const sp = worldToScreen(engine.moveClickPulse.x, engine.moveClickPulse.y, engine.camX, engine.camY, viewW, viewH);
      ctx.strokeStyle = `rgba(253,224,71,${1 - t * 2})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 8 + t * 40, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      engine.moveClickPulse = null;
    }
  }
  ctx.restore();
}

function renderFogOfWarLayer(
  ctx: CanvasRenderingContext2D,
  engine: MobaEngine,
  c0: number,
  c1: number,
  r0: number,
  r1: number,
  viewW: number,
  viewH: number,
  autotileSets: AutotileSetDef[] | undefined
) {
  const { cols, rows } = engine.getFogDimensions();
  if (cols <= 0 || rows <= 0) return;

  const settings = getMapSettings(MAP_DATA);
  const fogAutoSet = resolveAutotileSet(settings.fogAutotileSetId, autotileSets, 'fog_auto');
  const minC = Math.max(0, c0 - 1);
  const maxC = Math.min(cols - 1, c1 + 1);
  const minR = Math.max(0, r0 - 1);
  const maxR = Math.min(rows - 1, r1 + 1);

  // Pass 1: Explored half-opacity fog ('H' = 1) + edge shroud ('F' = 0 bordering 'H'/'N')
  // so 'F' -> 'H' feathered rims sit smoothly above half-fog instead of exposing daylight seams.
  ctx.save();
  ctx.globalAlpha = 0.54;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const code = engine.getFogCode(c, r);
      if (code === 2) continue;
      if (code === 0 && engine.isDeepFogCell(c, r)) continue;
      const sp = worldToScreen(
        c * CELL_SIZE,
        r * CELL_SIZE,
        engine.camX,
        engine.camY,
        viewW,
        viewH
      );
      const dx = Math.round(sp.x);
      const dy = Math.round(sp.y);
      if (fogAutoSet) {
        const mask = computeAutotileMask((nc, nr) => engine.getFogCode(nc, nr) !== 2, c, r);
        const tileCanvas = getAutotileTileCanvas(fogAutoSet, mask);
        if (tileCanvas) {
          ctx.drawImage(tileCanvas, dx, dy, CELL_SIZE, CELL_SIZE);
          continue;
        }
      }
      ctx.fillStyle = '#07050b';
      ctx.fillRect(dx, dy, CELL_SIZE, CELL_SIZE);
    }
  }

  // Pass 2: Full starting/unexplored fog ('F' = 0) at 100% opacity
  ctx.globalAlpha = 1;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      if (engine.getFogCode(c, r) !== 0) continue;
      const sp = worldToScreen(
        c * CELL_SIZE,
        r * CELL_SIZE,
        engine.camX,
        engine.camY,
        viewW,
        viewH
      );
      const dx = Math.round(sp.x);
      const dy = Math.round(sp.y);
      if (fogAutoSet) {
        const mask = computeAutotileMask((nc, nr) => engine.getFogCode(nc, nr) === 0, c, r);
        const tileCanvas = getAutotileTileCanvas(fogAutoSet, mask);
        if (tileCanvas) {
          ctx.drawImage(tileCanvas, dx, dy, CELL_SIZE, CELL_SIZE);
          continue;
        }
      }
      ctx.fillStyle = '#07050b';
      ctx.fillRect(dx, dy, CELL_SIZE, CELL_SIZE);
    }
  }
  ctx.restore();
}

export function renderMinimap(
  mmCtx: CanvasRenderingContext2D,
  engine: MobaEngine,
  viewW: number,
  viewH: number
) {
  const mapScale = getMapScale(viewW, viewH);
  const worldViewW = viewW / mapScale;
  const worldViewH = viewH / mapScale;
  const fogEnabled = engine.isFogEnabled();
  mmCtx.fillStyle = '#4f7328';
  mmCtx.fillRect(0, 0, 192, 141);
  const sx = 192 / WORLD_WIDTH;
  const sy = 141 / WORLD_HEIGHT;

  // Lane
  mmCtx.strokeStyle = '#8d928b';
  mmCtx.lineWidth = Math.max(4, MAP_DATA.lane.halfWidth * 2 * sx);
  mmCtx.beginPath();
  mmCtx.moveTo(LANE_START.x * sx, LANE_START.y * sy);
  mmCtx.lineTo(LANE_END.x * sx, LANE_END.y * sy);
  mmCtx.stroke();

  // Trees/debris & tactical building markers on minimap
  for (const obs of engine.obstacles) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(obs.x, obs.y)) continue;
    if (obs.kind === 'forgeBuilding') {
      mmCtx.fillStyle = obs.team === 'red' ? '#f87171' : '#60a5fa';
      mmCtx.fillRect(obs.x * sx - 2.5, obs.y * sy - 2.5, 5, 5);
    } else if (obs.kind === 'goldMine') {
      continue;
    } else if (obs.kind === 'buildingWatchtower') {
      mmCtx.fillStyle = '#bac0bc';
      mmCtx.fillRect(obs.x * sx - 2, obs.y * sy - 2, 4, 4);
    } else {
      mmCtx.fillStyle = '#243d18';
      mmCtx.fillRect(obs.x * sx - 1, obs.y * sy - 1, 2, 2);
    }
  }

  // Gold Mines on minimap
  for (const mine of engine.goldMines) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(mine.x, mine.y)) continue;
    const mineVisible = !fogEnabled || engine.isWorldPosVisibleToPlayer(mine.x, mine.y);
    const mx = mine.x * sx;
    const my = mine.y * sy;
    mmCtx.fillStyle = mineVisible && mine.cooldownTimer > 0 ? '#78716c' : '#fde047';
    mmCtx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    if (!mineVisible || mine.cooldownTimer <= 0) {
      mmCtx.strokeStyle = mineVisible && mine.progress > 0 ? '#ffffff' : 'rgba(253, 224, 71, 0.7)';
      mmCtx.lineWidth = 1;
      mmCtx.beginPath();
      mmCtx.arc(mx, my, 4.5, 0, Math.PI * 2);
      mmCtx.stroke();
    }
  }

  // Neutral Jungle Creeps
  for (const c of engine.creeps) {
    if (c.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(c)) continue;
    mmCtx.fillStyle = c.kind === 'lion' ? '#f59e0b' : c.kind === 'snake' ? '#4ade80' : '#cbd5e1';
    const r = c.kind === 'lion' ? 3 : 2;
    mmCtx.beginPath();
    mmCtx.arc(c.x * sx, c.y * sy, r, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // Fountains & Forges
  for (const f of [BLUE_FOUNTAIN, RED_FOUNTAIN]) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(f.x, f.y)) continue;
    mmCtx.fillStyle = f === BLUE_FOUNTAIN ? '#3b82f6' : '#ef4444';
    mmCtx.beginPath();
    mmCtx.arc(f.x * sx, f.y * sy, 5, 0, Math.PI * 2);
    mmCtx.fill();
  }
  for (const forge of [BLUE_FORGE_POS, RED_FORGE_POS]) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(forge.x, forge.y)) continue;
    mmCtx.fillStyle = forge === BLUE_FORGE_POS ? '#60a5fa' : '#f87171';
    mmCtx.fillRect(forge.x * sx - 2.5, forge.y * sy - 2.5, 5, 5);
  }

  // Towers
  for (const t of engine.towers) {
    if (t.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(t)) continue;
    mmCtx.fillStyle = t.team === 'blue' ? '#93c5fd' : '#fca5a5';
    mmCtx.fillRect(t.x * sx - 3, t.y * sy - 3, 6, 6);
  }

  // Heroes
  for (const h of engine.heroes) {
    if (h.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(h)) continue;
    mmCtx.fillStyle = h.isPlayer ? '#fde047' : h.team === 'blue' ? '#60a5fa' : '#ef4444';
    mmCtx.beginPath();
    mmCtx.arc(h.x * sx, h.y * sy, h.isPlayer ? 4 : 3, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.strokeStyle = '#000';
    mmCtx.lineWidth = 1;
    mmCtx.stroke();
  }

  // Minions
  for (const m of engine.minions) {
    if (m.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(m)) continue;
    mmCtx.fillStyle = m.team === 'blue' ? '#60a5fa' : '#f87171';
    mmCtx.fillRect(m.x * sx - 1, m.y * sy - 1, 2, 2);
  }

  // Minimap Fog of War overlay (batch adjacent same-state cells per row)
  if (fogEnabled) {
    const { cols, rows } = engine.getFogDimensions();
    const tileW = 192 / cols;
    const tileH = 141 / rows;
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        const code = engine.getFogCode(c, r);
        if (code === 2) {
          c++;
          continue;
        }
        let end = c + 1;
        while (end < cols && engine.getFogCode(end, r) === code) {
          end++;
        }
        mmCtx.fillStyle = code === 0 ? '#07050b' : 'rgba(7, 5, 11, 0.54)';
        mmCtx.fillRect(
          c * tileW,
          r * tileH,
          Math.ceil((end - c) * tileW + 0.3),
          Math.ceil(tileH + 0.3)
        );
        c = end;
      }
    }
  }

  // Camera rect
  mmCtx.strokeStyle = '#f3ead3';
  mmCtx.lineWidth = 1;
  const vl = (engine.camX - worldViewW / 2) * sx;
  const vt = (engine.camY - worldViewH / 2) * sy;
  mmCtx.strokeRect(vl, vt, worldViewW * sx, worldViewH * sy);
}
