import {
  BLUE_FOUNTAIN,
  BLUE_TOWER_POS,
  HERO_CONFIGS,
  RED_FOUNTAIN,
  RED_TOWER_POS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { dist } from '../pathfinding';
import type { AbilityKey, HeroEntity, Point, TowerEntity } from '../types';
import { getTeamSpawnAnchor } from './combat';
import { isHero, isMinion, isTower } from './math';
import type { EngineInternals } from './types';

export function hasFriendlyMinionTankingTower(
  engine: EngineInternals,
  hero: HeroEntity,
  tower: TowerEntity
): boolean {
  if (tower.hp <= 0 || tower.team === hero.team) return false;
  if (tower.targetId === hero.id) return false;
  const friendlyMinionsInRange = engine.minions.filter(
    (m) =>
      m.hp > 0 &&
      m.team === hero.team &&
      dist(m.x, m.y, tower.x, tower.y) <= tower.range - 12
  );
  if (friendlyMinionsInRange.length === 0) return false;
  if (tower.targetId) {
    const tgt = engine.findById(tower.targetId);
    if (tgt && tgt.hp > 0 && tgt.team === hero.team && isMinion(tgt)) {
      return true;
    }
    if (tgt && isHero(tgt)) return false;
  }
  return true;
}

export function isPointInEnemyFountainDanger(hero: HeroEntity, x: number, y: number): boolean {
  const enemyFountain = hero.team === 'blue' ? RED_FOUNTAIN : BLUE_FOUNTAIN;
  if (enemyFountain.deleted) return false;
  return dist(x, y, enemyFountain.x, enemyFountain.y) <= enemyFountain.radius + 115;
}

export function isPointInUntankedEnemyTower(
  engine: EngineInternals,
  hero: HeroEntity,
  x: number,
  y: number
): boolean {
  for (const t of engine.towers) {
    if (t.hp <= 0 || t.team === hero.team) continue;
    if (
      dist(x, y, t.x, t.y) <= t.range + 42 &&
      !hasFriendlyMinionTankingTower(engine, hero, t)
    ) {
      return true;
    }
  }
  return false;
}

export function isPointUnsafeForAi(
  engine: EngineInternals,
  hero: HeroEntity,
  x: number,
  y: number
): boolean {
  return (
    isPointInEnemyFountainDanger(hero, x, y) ||
    isPointInUntankedEnemyTower(engine, hero, x, y)
  );
}

export function getSafeStagingOutsidePoint(
  engine: EngineInternals,
  fromX: number,
  fromY: number,
  safeDist: number
): Point {
  const anchor = !RED_TOWER_POS.deleted
    ? RED_TOWER_POS
    : !RED_FOUNTAIN.deleted
      ? RED_FOUNTAIN
      : { x: WORLD_WIDTH - 240, y: 240 };
  const vx = anchor.x - fromX;
  const vy = anchor.y - fromY;
  const len = Math.hypot(vx, vy) || 1;
  return engine.clampWalkable(fromX + (vx / len) * safeDist, fromY + (vy / len) * safeDist);
}

export function runAI(engine: EngineInternals): void {
  const ai = engine.getEnemy();
  if (!ai || ai.hp <= 0 || ai.respawnTimer > 0 || ai.stunTimer > 0) return;

  const p = engine.getPlayer();
  const difficulty = engine.difficulty;
  const aggroRange = difficulty === 'titan' ? 650 : difficulty === 'champion' ? 480 : 350;
  const skillChance = difficulty === 'titan' ? 0.65 : difficulty === 'champion' ? 0.4 : 0.22;

  const dPlayer = p && p.hp > 0 ? dist(ai.x, ai.y, p.x, p.y) : Infinity;
  const st = engine.getEffectiveStats(ai);
  const enemyTower = engine.towers.find((t) => t.team === 'blue' && t.hp > 0) || null;
  const targetedByEnemyTower = Boolean(enemyTower && enemyTower.targetId === ai.id);

  if (ai.hp < ai.maxHp * 0.24) {
    ai.attackTargetId = null;
    ai.attackMoveTarget = null;
    const retreatHome = !RED_FOUNTAIN.deleted
      ? { x: RED_FOUNTAIN.x - 40, y: RED_FOUNTAIN.y + 40 }
      : getTeamSpawnAnchor('red');
    if (ai.path.length === 0) engine.setHeroPath(ai, retreatHome.x, retreatHome.y);
    return;
  }

  // Immediately retreat if inside untanked enemy tower range, enemy fountain, or targeted by tower
  if (targetedByEnemyTower || isPointUnsafeForAi(engine, ai, ai.x, ai.y)) {
    ai.attackTargetId = null;
    ai.attackMoveTarget = null;
    const inFountainDanger = isPointInEnemyFountainDanger(ai, ai.x, ai.y) && !BLUE_FOUNTAIN.deleted;
    const dangerCenter = inFountainDanger
      ? BLUE_FOUNTAIN
      : enemyTower || (!BLUE_TOWER_POS.deleted ? BLUE_TOWER_POS : { x: ai.x, y: ai.y });
    const safeRadius = inFountainDanger
      ? BLUE_FOUNTAIN.radius + 160
      : (enemyTower ? enemyTower.range : 318) + 100;
    const retreatPt = getSafeStagingOutsidePoint(engine, dangerCenter.x, dangerCenter.y, safeRadius);
    if (ai.path.length === 0 || dist(ai.x, ai.y, retreatPt.x, retreatPt.y) > 40) {
      engine.setHeroPath(ai, retreatPt.x, retreatPt.y);
    }
    return;
  }

  const playerSafeToEngage =
    Boolean(p) &&
    p.hp > 0 &&
    !isPointInEnemyFountainDanger(ai, p.x, p.y) &&
    !isPointInUntankedEnemyTower(engine, ai, p.x, p.y);

  if (
    p &&
    p.hp > 0 &&
    dPlayer < HERO_CONFIGS[ai.heroId].abilities.Q.range + 100 &&
    Math.random() < skillChance
  ) {
    const keys = (['Q', 'W', 'E', 'R'] as AbilityKey[]).filter((k) => {
      const ab = HERO_CONFIGS[ai.heroId].abilities[k];
      if (ai.cooldowns[k] > 0 || ai.mana < ab.manaCost) return false;
      // Prevent AI from dashing (W) or leaping (Heracles R) into an untanked tower or enemy fountain
      const isGapCloser = k === 'W' || (ai.heroId === 'heracles' && k === 'R');
      if (isGapCloser) {
        const dx = p.x - ai.x;
        const dy = p.y - ai.y;
        const len = Math.hypot(dx, dy) || 1;
        const step = Math.min(ab.range, len);
        const landX = ai.x + (dx / len) * step;
        const landY = ai.y + (dy / len) * step;
        if (isPointUnsafeForAi(engine, ai, landX, landY) || !playerSafeToEngage) {
          return false;
        }
      }
      return true;
    });
    if (keys.length > 0) {
      const k = keys[Math.floor(Math.random() * keys.length)];
      engine.castAbility(ai, k, p.x, p.y);
      return;
    }
  }

  // Poke player only if within safe range from current safe spot, or if player isn't sheltered under untanked tower/fountain
  if (
    p &&
    p.hp > 0 &&
    dPlayer <= st.attackRange + p.radius + 16 &&
    !isPointInEnemyFountainDanger(ai, p.x, p.y) &&
    (playerSafeToEngage || !enemyTower || hasFriendlyMinionTankingTower(engine, ai, enemyTower))
  ) {
    ai.attackTargetId = p.id;
    ai.path = [];
    return;
  }

  const nearUnit = engine.findNearestEnemy(ai, st.attackRange + 80, true, false);
  if (nearUnit) {
    const canHitFromSafeSpot =
      dist(ai.x, ai.y, nearUnit.x, nearUnit.y) <= st.attackRange + (nearUnit.radius || 0) &&
      (!isTower(nearUnit) || hasFriendlyMinionTankingTower(engine, ai, nearUnit));
    const targetIsSafe =
      !isPointUnsafeForAi(engine, ai, nearUnit.x, nearUnit.y) &&
      (!isTower(nearUnit) || hasFriendlyMinionTankingTower(engine, ai, nearUnit));

    if (canHitFromSafeSpot || targetIsSafe) {
      ai.attackTargetId = nearUnit.id;
      return;
    }
  }

  ai.attackTargetId = null;
  if (
    p &&
    playerSafeToEngage &&
    (dPlayer < aggroRange || (p.hp < p.maxHp * 0.5 && dPlayer < 750))
  ) {
    if (ai.path.length === 0 || Math.random() < 0.2) engine.setHeroPath(ai, p.x, p.y);
  } else if (enemyTower) {
    if (hasFriendlyMinionTankingTower(engine, ai, enemyTower)) {
      if (ai.path.length === 0 || Math.random() < 0.1) {
        engine.setHeroPath(ai, enemyTower.x, enemyTower.y);
      }
    } else {
      // Hold safely outside enemy tower range until friendly minions step in and take tower aggro
      const waitPt = getSafeStagingOutsidePoint(
        engine,
        enemyTower.x,
        enemyTower.y,
        enemyTower.range + 95
      );
      if (dist(ai.x, ai.y, waitPt.x, waitPt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.15)) {
        engine.setHeroPath(ai, waitPt.x, waitPt.y);
      }
    }
  } else if (!BLUE_FOUNTAIN.deleted) {
    // Enemy tower is down: advance only to safe range outside enemy fountain
    const siegePt = getSafeStagingOutsidePoint(
      engine,
      BLUE_FOUNTAIN.x,
      BLUE_FOUNTAIN.y,
      BLUE_FOUNTAIN.radius + 145
    );
    if (dist(ai.x, ai.y, siegePt.x, siegePt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.12)) {
      engine.setHeroPath(ai, siegePt.x, siegePt.y);
    }
  } else if (p && p.hp > 0 && playerSafeToEngage) {
    if (ai.path.length === 0 || Math.random() < 0.12) {
      engine.setHeroPath(ai, p.x, p.y);
    }
  }
}
