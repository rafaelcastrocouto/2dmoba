import { computeAutotileMask, getAutotileTileCanvas, resolveAutotileSet } from '../autotile';
import { getGameScale } from '../camera';
import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  CELL_SIZE,
  getCustomLayerTileSet,
  GOLD_MINE_CAPTURE_RADIUS,
  GOLD_MINE_RING_RADIUS,
  JUNGLE_CAMPS,
  LANE_END,
  LANE_START,
  MAP_DATA,
  RECALL_DURATION,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../constants';
import type { Engine } from '../engine';
import type { MapFrameAnimation } from '../constants';
import { evaluateFrameAnimationPose } from '../frameAnimations';
import { getCachedOptionsPrefs } from '../keybindings';
import { dist, pointToSegmentDist } from '../pathfinding';
import { getSpriteCanvas } from '../sprites';
import { renderFogOfWarLayer } from './fogLayer';
import {
  CREEP_DRAW_SIZE,
  drawFakeShadow,
  drawSprite,
  drawTargetHudHighlight,
  getObstacleDrawSize,
  terrainHash,
  worldToScreen,
} from './helpers';

function findMapUnitFrameAnimation(
  unitIds: string[],
  kind: 'idle' | 'move' | 'attack'
): MapFrameAnimation | null {
  const anims = MAP_DATA.frameAnimations?.animations;
  if (!anims || anims.length === 0) return null;
  for (const uid of unitIds) {
    const match = anims.find((a) => {
      if (a.unitId !== uid) return false;
      const lower = a.name.toLowerCase();
      if (kind === 'attack') return lower.includes('attack') || lower.includes('atk');
      if (kind === 'move') return lower.includes('move') || lower.includes('walk') || lower.includes('run');
      return lower.includes('idle');
    });
    if (match) return match;
  }
  return null;
}

let cachedLegendSig = '';
let cachedTerrainByChar = new Map<string, (typeof MAP_DATA.terrainLegend)[number]>();

function getTerrainTypesByChar() {
  const sig =
    `${MAP_DATA.id}:` +
    MAP_DATA.terrainLegend
      .map((t) => `${t.character}=${t.id}:${t.pattern ?? ''}`)
      .join('|');
  if (sig !== cachedLegendSig) {
    cachedLegendSig = sig;
    cachedTerrainByChar = new Map(
      MAP_DATA.terrainLegend.map((terrain) => [terrain.character, terrain] as const)
    );
  }
  return cachedTerrainByChar;
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: Engine,
  viewW: number,
  viewH: number
) {
  const mapScale = getGameScale(viewW, viewH);
  const fogEnabled = engine.isFogEnabled();
  const playerTeam = engine.getPlayer()?.team ?? 'blue';
  ctx.clearRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.scale(mapScale, mapScale);
  viewW /= mapScale;
  viewH /= mapScale;
  const backdropColor =
    typeof MAP_DATA.data?.backdropColor === 'string' && MAP_DATA.data.backdropColor
      ? MAP_DATA.data.backdropColor
      : '#4f7328';
  ctx.fillStyle = fogEnabled ? '#07050b' : backdropColor;
  ctx.fillRect(0, 0, viewW, viewH);

  const left = engine.camX - viewW / 2;
  const top = engine.camY - viewH / 2;
  const c0 = Math.max(0, Math.floor(left / CELL_SIZE));
  const c1 = Math.min(WORLD_TILES_X - 1, Math.ceil((left + viewW) / CELL_SIZE));
  const r0 = Math.max(0, Math.floor(top / CELL_SIZE));
  const r1 = Math.min(WORLD_TILES_Y - 1, Math.ceil((top + viewH) / CELL_SIZE));
  const terrainTypesByCharacter = getTerrainTypesByChar();

  const autotileSets = MAP_DATA.atlasLayout?.autotileSets;
  const laneDeleted = Boolean(MAP_DATA.editorLayers?.tiles?.laneDeleted);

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
          : character === 'g'
            ? MAP_DATA.editorLayers?.tiles?.grass
            : undefined;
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

  for (const fd of engine.floorDebris) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(fd.x, fd.y)) continue;
    const enabledTileSprites = MAP_DATA.editorLayers?.tiles.sprites;
    if (enabledTileSprites && !enabledTileSprites.includes(fd.kind)) continue;
    const sp = worldToScreen(fd.x, fd.y, engine.camX, engine.camY, viewW, viewH);
    if (sp.x < -40 || sp.x > viewW + 40 || sp.y < -40 || sp.y > viewH + 40) continue;
    drawSprite(ctx, fd.kind, sp.x, sp.y, fd.size, fd.size);
  }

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

  if (GOLD_MINE_CAPTURE_RADIUS > 0 || GOLD_MINE_RING_RADIUS > 0) {
  for (const mine of engine.goldMines) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(mine.x, mine.y)) continue;
    const mineVisible = !fogEnabled || engine.isWorldPosVisibleToPlayer(mine.x, mine.y);
    const sp = worldToScreen(mine.x, mine.y + 8, engine.camX, engine.camY, viewW, viewH);
    const maxMineR = Math.max(GOLD_MINE_CAPTURE_RADIUS, GOLD_MINE_RING_RADIUS);
    if (
      sp.x < -maxMineR - 40 ||
      sp.x > viewW + maxMineR + 40 ||
      sp.y < -maxMineR - 40 ||
      sp.y > viewH + maxMineR + 40
    ) {
      continue;
    }

    const r = GOLD_MINE_RING_RADIUS;
    const isCooldown = mineVisible && mine.cooldownTimer > 0;
    const isActive = mineVisible && mine.progress > 0 && !isCooldown;

    ctx.save();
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

      const tipX = sp.x + Math.cos(endAngle) * r;
      const tipY = sp.y + Math.sin(endAngle) * r;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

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
  }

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

  const hasVisibleLane =
    !MAP_DATA.editorLayers?.tiles?.laneDeleted ||
    (Array.isArray(MAP_DATA.paths) && MAP_DATA.paths.length > 0);
  if (hasVisibleLane && (!pathLayer || pathLayer.sprites.length > 0)) {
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

  for (const f of [BLUE_FOUNTAIN, RED_FOUNTAIN]) {
    if (f.deleted) continue;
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

  for (const tr of engine.traps) {
    if (fogEnabled && tr.team !== playerTeam && !engine.isWorldPosVisibleToPlayer(tr.x, tr.y)) continue;
    const sp = worldToScreen(tr.x, tr.y, engine.camX, engine.camY, viewW, viewH);
    ctx.globalAlpha = tr.life < 2 ? tr.life / 2 : 1;
    drawSprite(ctx, 'trapGrove', sp.x, sp.y, 32, 32);
    ctx.globalAlpha = 1;
  }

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

  type DrawItem = { sortY: number; draw: () => void };
  const drawables: DrawItem[] = [];

  for (const forge of [BLUE_FORGE_POS, RED_FORGE_POS]) {
    if (forge.deleted) continue;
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
    const tw = t.drawWidth ?? 80;
    const th = t.drawHeight ?? 120;
    const spriteKey = t.spriteKey || (t.team === 'blue' ? 'towerblue' : 'towerred');
    const underConstruction = typeof t.progress === 'number' && t.progress < 1;
    drawables.push({
      sortY: t.y + th * 0.15,
      draw: () => {
        drawFakeShadow(ctx, sp.x, sp.y + th * 0.36, tw * 0.4, Math.max(7, tw * 0.14), 1.38, 12, 4);
        const isHovered = engine.hoveredTargetId === t.id;
        const isPredicted = engine.predictedTargetId === t.id;
        const p = engine.getPlayer();
        const pTeam = p?.team ?? 'blue';
        drawTargetHudHighlight(
          ctx,
          sp.x,
          sp.y,
          sp.x - tw / 2,
          sp.y - th / 2,
          tw,
          th,
          tw * 0.46,
          th * 0.37,
          14,
          isHovered,
          isPredicted,
          t.team !== pTeam,
          engine.matchTime
        );
        if (underConstruction) {
          ctx.save();
          ctx.globalAlpha = 0.58 + 0.35 * (t.progress ?? 0);
          drawSprite(ctx, spriteKey, sp.x, sp.y, tw, th);
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = t.team === 'blue' ? '#eab308' : '#a855f7';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(sp.x - tw * 0.42, sp.y - th * 0.34, tw * 0.84, th * 0.72);
          ctx.restore();
        } else {
          drawSprite(ctx, spriteKey, sp.x, sp.y, tw, th);
        }
        const bw = Math.max(44, Math.min(72, Math.round(tw * 0.8)));
        const bh = 7;
        const barY = sp.y - th * 0.55 - 4;
        ctx.fillStyle = '#1a1521';
        ctx.fillRect(sp.x - bw / 2, barY, bw, bh + 2);
        const pct = Math.max(0, Math.min(1, t.hp / t.maxHp));
        ctx.fillStyle = t.team === 'blue' ? '#3b82f6' : '#ef4444';
        ctx.fillRect(sp.x - bw / 2 + 1, barY + 1, (bw - 2) * pct, bh);
        if (underConstruction) {
          ctx.fillStyle = '#1a1521';
          ctx.fillRect(sp.x - bw / 2, barY + bh + 3, bw, 5);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(sp.x - bw / 2 + 1, barY + bh + 4, (bw - 2) * Math.max(0, t.progress ?? 0), 3);
        }
        if (
          t.range > 0 &&
          p &&
          (!fogEnabled || engine.isWorldPosVisibleToPlayer(t.x, t.y)) &&
          dist(p.x, p.y, t.x, t.y) < t.range + 80
        ) {
          ctx.save();
          ctx.strokeStyle = t.team === pTeam ? 'rgba(125,211,252,0.3)' : 'rgba(252,165,165,0.35)';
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

        let scaleX = 1;
        let scaleY = 1;
        let rotRad = 0;
        let opacity = 1;
        let extraOffsetY = 0;
        const customCreepAnim =
          c.attackAnimTimer > 0
            ? findMapUnitFrameAnimation([`creep_${c.kind}`], 'attack')
            : !c.aggroTargetId && dist(c.x, c.y, c.homeX, c.homeY) <= 10
              ? findMapUnitFrameAnimation([`creep_${c.kind}`], 'idle')
              : null;

        if (customCreepAnim) {
          const t =
            c.attackAnimTimer > 0
              ? Math.max(0, 1 - c.attackAnimTimer / 0.3) * customCreepAnim.duration
              : c.idleAnimTimer;
          const pose = evaluateFrameAnimationPose(customCreepAnim, t, `creep_${c.kind}`);
          if (pose.spriteKey) creepKey = pose.spriteKey;
          lunge = pose.offsetX;
          extraOffsetY = pose.offsetY;
          scaleX = pose.scaleX;
          scaleY = pose.scaleY;
          rotRad = (pose.rotation * Math.PI) / 180;
          opacity = pose.opacity;
        } else if (c.attackAnimTimer > 0) {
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
        ctx.globalAlpha = opacity;
        ctx.translate(sp.x + lx, sp.y + ly - bob + extraOffsetY);
        if (c.facing < 0) ctx.scale(-1, 1);
        if (rotRad !== 0) ctx.rotate(rotRad);
        if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
        drawSprite(ctx, getSpriteCanvas(creepKey) ? creepKey : `creep_${c.kind}`, 0, 0, w, h);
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
    if (m.hp <= 0 || m.hidden) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(m)) continue;
    const sp = worldToScreen(m.x, m.y, engine.camX, engine.camY, viewW, viewH);
    const mw = m.drawWidth ?? 26;
    const mh = m.drawHeight ?? 30;
    if (sp.x < -mw - 34 || sp.x > viewW + mw + 34 || sp.y < -mh - 34 || sp.y > viewH + mh + 34) continue;
    drawables.push({
      sortY: m.y,
      draw: () => {
        const baseMinionKey = m.spriteKey || `minion_${m.kind}_${m.team}`;
        let minionKey = baseMinionKey;
        let lunge = 0;
        let bob = 0;

        let mScaleX = 1;
        let mScaleY = 1;
        let mRotRad = 0;
        let mOpacity = 1;
        let mExtraY = 0;
        const customMinionAnim =
          m.attackAnimTimer > 0
            ? findMapUnitFrameAnimation([baseMinionKey, `minion_${m.kind}_blue`], 'attack')
            : m.path.length === 0
              ? findMapUnitFrameAnimation([baseMinionKey, `minion_${m.kind}_blue`], 'idle')
              : null;

        if (customMinionAnim) {
          const t =
            m.attackAnimTimer > 0
              ? Math.max(0, 1 - m.attackAnimTimer / 0.28) * customMinionAnim.duration
              : m.idleAnimTimer;
          const pose = evaluateFrameAnimationPose(customMinionAnim, t, baseMinionKey);
          if (pose.spriteKey) {
            minionKey = m.team === 'red' ? pose.spriteKey.replace('_blue', '_red') : pose.spriteKey;
          }
          lunge = pose.offsetX;
          mExtraY = pose.offsetY;
          mScaleX = pose.scaleX;
          mScaleY = pose.scaleY;
          mRotRad = (pose.rotation * Math.PI) / 180;
          mOpacity = pose.opacity;
        } else if (m.attackAnimTimer > 0) {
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

        drawFakeShadow(ctx, sp.x, sp.y + mh * 0.36, mw * 0.42, Math.max(4, mh * 0.13), 1.24, 3, 1.5);

        const isHovered = engine.hoveredTargetId === m.id;
        const isPredicted = engine.predictedTargetId === m.id;
        const p = engine.getPlayer();
        if (!m.hideHpBar) {
          drawTargetHudHighlight(
            ctx,
            sp.x,
            sp.y,
            sp.x - mw / 2 - 2,
            sp.y - mh / 2 - 1,
            mw + 4,
            mh + 2,
            mh * 0.4,
            mw * 0.68,
            7,
            isHovered,
            isPredicted,
            m.team !== (p?.team ?? 'blue'),
            engine.matchTime
          );
        }
        ctx.save();
        if (m.isSummon) {
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + mh * 0.4, mw * 0.54, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.86 * mOpacity;
        } else {
          ctx.globalAlpha = mOpacity;
        }
        ctx.translate(sp.x + lx, sp.y + ly - bob + mExtraY);
        if (m.facing < 0) ctx.scale(-1, 1);
        if (mRotRad !== 0) ctx.rotate(mRotRad);
        if (mScaleX !== 1 || mScaleY !== 1) ctx.scale(mScaleX, mScaleY);
        drawSprite(ctx, resolvedMinionKey, 0, 0, mw, mh);
        ctx.restore();
        if (m.hitFlash > 0) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = '#fff';
          ctx.fillRect(sp.x - mw * 0.45, sp.y - mh * 0.45, mw * 0.9, mh * 0.86);
          ctx.globalAlpha = 1;
        }
        if (!m.hideHpBar) {
          const bw = Math.max(24, Math.min(36, Math.round(mw * 0.9)));
          const barY = sp.y - mh * 0.5 - 4;
          ctx.fillStyle = '#2b2a33';
          ctx.fillRect(sp.x - bw / 2, barY, bw, 4);
          ctx.fillStyle = m.isSummon ? '#c084fc' : m.team === 'blue' ? '#60a5fa' : '#f87171';
          ctx.fillRect(sp.x - bw / 2, barY, bw * (m.hp / m.maxHp), 4);
        }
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
        let customHeroSpriteKey: string | null = null;
        let lunge = 0;
        let walkBob = 0;
        let hScaleX = 1;
        let hScaleY = 1;
        let hRotRad = 0;
        let hOpacity = 1;
        let hExtraY = 0;

        const customHeroAnim =
          h.attackAnimTimer > 0
            ? findMapUnitFrameAnimation(
                [`hero_${h.heroId}_${h.team}_1`, `hero_${h.heroId}_blue_1`, h.heroId],
                'attack'
              )
            : isMoving
              ? findMapUnitFrameAnimation(
                  [`hero_${h.heroId}_${h.team}_1`, `hero_${h.heroId}_blue_1`, h.heroId],
                  'move'
                )
              : findMapUnitFrameAnimation(
                  [`hero_${h.heroId}_${h.team}_1`, `hero_${h.heroId}_blue_1`, h.heroId],
                  'idle'
                );

        if (customHeroAnim) {
          const t =
            h.attackAnimTimer > 0
              ? Math.max(0, 1 - h.attackAnimTimer / 0.3) * customHeroAnim.duration
              : isMoving
                ? h.walkAnimTimer
                : h.idleAnimTimer;
          const pose = evaluateFrameAnimationPose(
            customHeroAnim,
            t,
            `hero_${h.heroId}_${h.team}_1`
          );
          if (pose.spriteKey) {
            customHeroSpriteKey =
              h.team === 'red' ? pose.spriteKey.replace('_blue_', '_red_') : pose.spriteKey;
          }
          lunge = pose.offsetX;
          hExtraY = pose.offsetY;
          hScaleX = pose.scaleX;
          hScaleY = pose.scaleY;
          hRotRad = (pose.rotation * Math.PI) / 180;
          hOpacity = pose.opacity;
        } else if (h.attackAnimTimer > 0) {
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
        const spriteKey = customHeroSpriteKey || `hero_${h.heroId}_${h.team}${frameSuffix}`;
        const sprite = getSpriteCanvas(spriteKey) || getSpriteCanvas(baseHeroKey);
        if (sprite) {
          ctx.save();
          ctx.globalAlpha = hOpacity;
          ctx.translate(sp.x + lx, sp.y + ly - walkBob + hExtraY);
          if (h.facing < 0) ctx.scale(-1, 1);
          if (hRotRad !== 0) ctx.rotate(hRotRad);
          if (hScaleX !== 1 || hScaleY !== 1) ctx.scale(hScaleX, hScaleY);
          ctx.drawImage(sprite, -32, -40, 64, 72);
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

  const particlePool = engine.particlePool;
  if (particlePool.activeCount > 0 && getCachedOptionsPrefs().particlesEnabled !== false) {
    const spriteCache = new Map<string, HTMLCanvasElement | null>();
    const slots = particlePool.slots;
    const activeCount = particlePool.activeCount;
    let additiveCount = 0;
    ctx.imageSmoothingEnabled = false;

    const drawWorldParticle = (p: typeof slots[number]) => {
      if (fogEnabled && !engine.isWorldPosVisibleToPlayer(p.x, p.y)) return;
      const sp = worldToScreen(p.x, p.y, engine.camX, engine.camY, viewW, viewH);
      const half = p.size * 0.5;
      if (sp.x + half < 0 || sp.x - half > viewW || sp.y + half < 0 || sp.y - half > viewH) {
        return;
      }
      const t = Math.max(0, Math.min(1, 1 - p.life / Math.max(0.001, p.maxLife)));
      const a0 = typeof p.alphaStart === 'number' ? p.alphaStart : 1;
      const a1 = typeof p.alphaEnd === 'number' ? p.alphaEnd : 0;
      const alpha = Math.max(0, Math.min(1, a0 + (a1 - a0) * t));
      if (alpha <= 0.01) return;
      ctx.globalAlpha = alpha;
      let spriteCv: HTMLCanvasElement | null = null;
      if (p.spriteKey) {
        const cached = spriteCache.get(p.spriteKey);
        if (cached !== undefined) {
          spriteCv = cached;
        } else {
          spriteCv = getSpriteCanvas(p.spriteKey) ?? null;
          spriteCache.set(p.spriteKey, spriteCv);
        }
      }
      if (spriteCv) {
        ctx.drawImage(spriteCv, Math.round(sp.x - half), Math.round(sp.y - half), p.size, p.size);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(sp.x - half, sp.y - half, p.size, p.size);
      }
    };

    // Pass 1: standard source-over particles
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < activeCount; i++) {
      const p = slots[i];
      if (p.additive) {
        additiveCount++;
        continue;
      }
      drawWorldParticle(p);
    }

    // Pass 2: additive glow particles in a single composite switch
    if (additiveCount > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < activeCount; i++) {
        const p = slots[i];
        if (!p.additive) continue;
        drawWorldParticle(p);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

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

  engine.renderScriptWorld(ctx, viewW, viewH);

  if (fogEnabled) {
    renderFogOfWarLayer(ctx, engine, c0, c1, r0, r1, viewW, viewH, autotileSets);
  }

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
  engine.renderScriptScreen(ctx, viewW * mapScale, viewH * mapScale);
}
