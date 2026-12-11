import { getMapScale } from '../camera';
import {
  BLUE_FOUNTAIN,
  CELL_SIZE,
  DEFAULT_RANGE,
  getMapSettings,
  HERO_RADIUS,
  MAP_DATA,
  MELEE_RANGE,
  RED_FOUNTAIN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { clamp, dist } from '../pathfinding';
import { sfx } from '../sound';
import type {
  AbilityKey,
  CombatEntity,
  HeroEntity,
  JungleCreepEntity,
  MinionEntity,
  Projectile,
  Team,
  TowerEntity,
} from '../types';
import { isHero, isTower, steerHeading, stepUnitWithTurn } from './math';
import type { EngineInternals } from './types';

export function updateCamera(
  engine: EngineInternals,
  dt: number,
  viewW = 1280,
  viewH = 720
): void {
  const p = engine.getPlayer();
  if (!p) return;
  const mapScale = getMapScale(viewW, viewH);
  const worldViewW = viewW / mapScale;
  const worldViewH = viewH / mapScale;
  const cameraMode = getMapSettings(MAP_DATA).cameraMode;
  const allowLookOffset = engine.cameraPanEnabled && cameraMode === 'moba';
  if (!allowLookOffset) {
    engine.camLookOffsetX = 0;
    engine.camLookOffsetY = 0;
  }
  const maxOffsetX = allowLookOffset
    ? Math.max(30, Math.min(viewW * 0.4, Math.min(180, viewW * 0.22) * engine.cameraPanAmount)) /
      mapScale
    : 0;
  const maxOffsetY = allowLookOffset
    ? Math.max(24, Math.min(viewH * 0.38, Math.min(130, viewH * 0.22) * engine.cameraPanAmount)) /
      mapScale
    : 0;
  const clampedOx = clamp(engine.camLookOffsetX, -maxOffsetX, maxOffsetX);
  const clampedOy = clamp(engine.camLookOffsetY, -maxOffsetY, maxOffsetY);
  const minCamX = Math.min(worldViewW / 2, WORLD_WIDTH / 2);
  const maxCamX = Math.max(WORLD_WIDTH - worldViewW / 2, WORLD_WIDTH / 2);
  const minCamY = Math.min(worldViewH / 2, WORLD_HEIGHT / 2);
  const maxCamY = Math.max(WORLD_HEIGHT - worldViewH / 2, WORLD_HEIGHT / 2);
  const leadX = cameraMode === 'side_scroller' ? p.facing * Math.min(110, worldViewW * 0.1) : 0;
  const targetX = clamp(p.x + leadX + clampedOx, minCamX, maxCamX);
  const targetY = clamp(p.y + clampedOy, minCamY, maxCamY);
  const maxStep = (cameraMode === 'side_scroller' ? 1400 : 900) * dt;
  const moveTowardTarget = (current: number, target: number) => {
    if (dt <= 0) return target;
    const easedDelta = (target - current) * Math.min(1, dt * 10);
    return current + clamp(easedDelta, -maxStep, maxStep);
  };
  const lockMarginX = cameraMode === 'side_scroller' ? Math.max(120, Math.abs(leadX) + 20) : maxOffsetX;
  const minHeroCamX = clamp(p.x - lockMarginX, minCamX, maxCamX);
  const maxHeroCamX = clamp(p.x + lockMarginX, minCamX, maxCamX);
  const minHeroCamY = clamp(p.y - maxOffsetY, minCamY, maxCamY);
  const maxHeroCamY = clamp(p.y + maxOffsetY, minCamY, maxCamY);
  engine.camX = clamp(
    moveTowardTarget(engine.camX, targetX),
    minHeroCamX,
    maxHeroCamX
  );
  engine.camY = clamp(
    moveTowardTarget(engine.camY, targetY),
    minHeroCamY,
    maxHeroCamY
  );
}

export function resolveUnitCollisions(engine: EngineInternals): void {
  type Collider = {
    entity: HeroEntity | MinionEntity | JungleCreepEntity;
    radius: number;
    mass: number;
  };

  const colliders: Collider[] = [];
  for (const h of engine.heroes) {
    if (h.hp <= 0 || h.respawnTimer > 0) continue;
    // Airborne leaps (Heracles R) and underground blinks (Hades W) pass over units cleanly
    if (h.dash && (h.dash.type === 'wrath' || h.dash.type === 'wraith')) continue;
    colliders.push({ entity: h, radius: h.radius, mass: h.dash ? 4.5 : 3.0 });
  }
  for (const m of engine.minions) {
    if (m.hp <= 0) continue;
    colliders.push({
      entity: m,
      radius: m.radius,
      mass: m.kind === 'melee' ? 1.2 : 1.0,
    });
  }
  for (const c of engine.creeps) {
    if (c.hp <= 0) continue;
    colliders.push({
      entity: c,
      radius: c.radius,
      mass: c.kind === 'lion' ? 3.5 : 1.4,
    });
  }

  const n = colliders.length;
  if (n < 2) return;
  const displaced = new Uint8Array(n);

  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < n; i++) {
      const a = colliders[i];
      for (let j = i + 1; j < n; j++) {
        const b = colliders[j];
        const minDist = a.radius + b.radius + 1.5;
        const dx = b.entity.x - a.entity.x;
        const dy = b.entity.y - a.entity.y;
        const d = Math.hypot(dx, dy);
        if (d < minDist) {
          const overlap = minDist - d;
          const nx = d > 0.001 ? dx / d : Math.cos(i * 1.7 + j);
          const ny = d > 0.001 ? dy / d : Math.sin(i * 1.7 + j);
          const totalMass = a.mass + b.mass;
          const pushA = overlap * (b.mass / totalMass);
          const pushB = overlap * (a.mass / totalMass);
          a.entity.x -= nx * pushA;
          a.entity.y -= ny * pushA;
          b.entity.x += nx * pushB;
          b.entity.y += ny * pushB;
          displaced[i] = 1;
          displaced[j] = 1;
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    if (displaced[i]) {
      engine.resolveWorldCollisions(colliders[i].entity);
    }
  }
}

export function updateCreep(engine: EngineInternals, c: JungleCreepEntity, dt: number): void {
  if (c.hp <= 0) {
    c.respawnTimer -= dt;
    if (c.respawnTimer <= 0) {
      c.x = c.homeX;
      c.y = c.homeY;
      c.hp = c.maxHp;
      c.aggroTargetId = null;
      c.poisonStacks = 0;
      c.poisonTimer = 0;
      c.slowTimer = 0;
      c.rootTimer = 0;
      c.stunTimer = 0;
      engine.spawnBurst(c.x, c.y, '#86efac', 8);
    }
    return;
  }

  c.idleAnimTimer += dt;
  if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
  if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - dt);
  if (c.attackAnimTimer > 0) c.attackAnimTimer = Math.max(0, c.attackAnimTimer - dt);
  if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
  if (c.rootTimer > 0) c.rootTimer = Math.max(0, c.rootTimer - dt);

  if (c.poisonTimer > 0 && c.poisonStacks > 0) {
    c.poisonTimer -= dt;
    c.poisonTickTimer += dt;
    if (c.poisonTickTimer >= 0.5) {
      c.poisonTickTimer -= 0.5;
      const dionysus = engine.heroes.find((x) => x.heroId === 'dionysus') || null;
      engine.dealDamage(dionysus, c, c.poisonStacks * 2, 'true');
      if (c.hp <= 0) return;
    }
    if (c.poisonTimer <= 0) c.poisonStacks = 0;
  }

  if (c.stunTimer > 0) {
    c.stunTimer = Math.max(0, c.stunTimer - dt);
    return;
  }

  if (c.aggroTargetId) {
    const tgt = engine.findById(c.aggroTargetId);
    const tooFarFromHome = dist(c.x, c.y, c.homeX, c.homeY) > 360;
    if (!tgt || tgt.hp <= 0 || tooFarFromHome) {
      c.aggroTargetId = null;
    } else {
      const reach = c.attackRange + (tgt.radius || 16) + 4;
      const d = dist(c.x, c.y, tgt.x, tgt.y);
      const targetAngle = Math.atan2(tgt.y - c.y, tgt.x - c.x);

      if (d <= reach) {
        const angleDiff = steerHeading(c, targetAngle, dt);
        if (angleDiff <= 0.42 && c.attackCooldown <= 0) {
          c.attackCooldown = 1 / c.attackSpeed;
          c.attackAnimTimer = 0.3;
          c.attackAngle = c.headingAngle;
          engine.dealDamage(null, tgt, c.ad, 'physical');
          engine.slashes.push({
            x: c.x,
            y: c.y,
            angle: c.attackAngle,
            radius: c.attackRange + 8,
            color: c.kind === 'lion' ? '#f59e0b' : c.kind === 'snake' ? '#4ade80' : '#cbd5e1',
            life: 0.16,
            maxLife: 0.16,
          });
          if (c.kind === 'snake' && !isTower(tgt)) {
            tgt.poisonStacks = Math.min(4, (tgt.poisonStacks || 0) + 1);
            tgt.poisonTimer = 2.5;
          }
        } else if (angleDiff > 0.42) {
          c.walkAnimTimer += dt * 0.55;
        }
      } else if (c.rootTimer <= 0) {
        const spd = c.slowTimer > 0 ? c.moveSpeed * (1 - c.slowFactor) : c.moveSpeed;
        stepUnitWithTurn(c, targetAngle, d, spd, dt, false);
      } else {
        steerHeading(c, targetAngle, dt);
      }
    }
  } else {
    const dHome = dist(c.x, c.y, c.homeX, c.homeY);
    if (dHome > 10 && c.rootTimer <= 0) {
      const homeAngle = Math.atan2(c.homeY - c.y, c.homeX - c.x);
      stepUnitWithTurn(c, homeAngle, dHome, c.moveSpeed, dt, true);
    }
    if (c.hp < c.maxHp) {
      c.hp = Math.min(c.maxHp, c.hp + 25 * dt);
    }
  }

  engine.resolveWorldCollisions(c);
}

export function updateHero(engine: EngineInternals, h: HeroEntity, dt: number): void {
  if (h.hp <= 0 || h.respawnTimer > 0) {
    const wasCounting = h.respawnTimer > 0;
    if (wasCounting) {
      h.respawnTimer = Math.max(0, h.respawnTimer - dt);
    }
    if (wasCounting && h.respawnTimer <= 0) {
      engine.dispatchActionTrigger('hero_respawn_ready', { unit: h, team: h.team, dt });
    }
    return;
  }

  h.idleAnimTimer += dt;
  for (const k of ['Q', 'W', 'E', 'R'] as AbilityKey[]) {
    if (h.cooldowns[k] > 0) h.cooldowns[k] = Math.max(0, h.cooldowns[k] - dt);
  }
  if (h.hitFlash > 0) h.hitFlash -= dt;
  if (h.attackAnimTimer > 0) h.attackAnimTimer = Math.max(0, h.attackAnimTimer - dt);
  if (h.attackCooldown > 0) h.attackCooldown = Math.max(0, h.attackCooldown - dt);
  if (h.slowTimer > 0) h.slowTimer = Math.max(0, h.slowTimer - dt);
  if (h.rootTimer > 0) h.rootTimer = Math.max(0, h.rootTimer - dt);
  if (h.buffSpeedTimer > 0) h.buffSpeedTimer = Math.max(0, h.buffSpeedTimer - dt);
  if (h.jungleBuffTimer > 0) h.jungleBuffTimer = Math.max(0, h.jungleBuffTimer - dt);
  if (h.shieldTimer > 0) {
    h.shieldTimer -= dt;
    if (h.shieldTimer <= 0) h.shield = 0;
  }
  if (h.passiveTimer > 0) {
    h.passiveTimer -= dt;
    if (h.passiveTimer <= 0) h.passiveStacks = 0;
  }

  if (h.poisonTimer > 0 && h.poisonStacks > 0) {
    h.poisonTimer -= dt;
    h.poisonTickTimer += dt;
    if (h.poisonTickTimer >= 0.5) {
      h.poisonTickTimer -= 0.5;
      const dionysus = engine.heroes.find((x) => x.heroId === 'dionysus' && x.team !== h.team) || null;
      engine.dealDamage(dionysus, h, h.poisonStacks * 2, 'true');
    }
    if (h.poisonTimer <= 0) h.poisonStacks = 0;
  }

  if (h.stunTimer > 0) {
    h.stunTimer = Math.max(0, h.stunTimer - dt);
    return;
  }

  const settings = getMapSettings(MAP_DATA);
  const st = engine.getEffectiveStats(h);
  const km = h.isPlayer && settings.allowWasdMove ? engine.keyboardMove : null;
  const tm = h.isPlayer ? engine.touchMove : null;
  const gm = h.isPlayer ? engine.gamepadMove : null;
  const kbDx = km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0;
  const kbDy = km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0;
  const touchDx = tm ? tm.dx : 0;
  const touchDy = tm ? tm.dy : 0;
  const gpDx = gm ? gm.dx : 0;
  const gpDy = gm ? gm.dy : 0;
  const rawMoveDx = kbDx + touchDx + gpDx;
  const rawMoveDy = settings.gravityEnabled ? 0 : kbDy + touchDy + gpDy;
  const isDirectMoving = settings.gravityEnabled
    ? Math.abs(rawMoveDx) > 0.08
    : Math.hypot(rawMoveDx, rawMoveDy) > 0.08;

  if (settings.gravityEnabled) {
    if (h.rootTimer <= 0 && !h.dash) {
      const horizMag = clamp(rawMoveDx, -1, 1);
      if (Math.abs(horizMag) > 0.08) {
        const moveStep = st.moveSpeed * horizMag * dt;
        h.x += moveStep;
        h.facing = horizMag >= 0 ? 1 : -1;
        h.headingAngle = horizMag >= 0 ? 0 : Math.PI;
        h.walkAnimTimer += Math.abs(moveStep) * 0.06;
        h.path = [];
        h.attackTargetId = null;
        h.attackMoveTarget = null;
        h.attackInPlace = false;
        engine.cancelRecall(h);
        h.stopped = false;
      }
      const wantsJump = (km?.up ?? false) || gpDy < -0.5 || touchDy < -0.5;
      if (wantsJump && engine.heroGrounded.has(h.id)) {
        h.vy = -settings.jumpImpulse;
        engine.heroGrounded.delete(h.id);
        engine.cancelRecall(h);
      }
    }
  } else if (h.rootTimer <= 0 && !h.dash && isDirectMoving) {
    const mag = Math.hypot(rawMoveDx, rawMoveDy) || 1;
    const scale = Math.min(1, mag);
    const desiredAngle = Math.atan2(rawMoveDy, rawMoveDx);
    stepUnitWithTurn(h, desiredAngle, 9999, st.moveSpeed * scale, dt, false);
    h.path = [];
    h.attackTargetId = null;
    h.attackMoveTarget = null;
    h.attackInPlace = false;
    engine.cancelRecall(h);
    h.stopped = false;
  } else if (h.dash || (h.rootTimer <= 0 && h.path.length > 0)) {
    engine.cancelRecall(h);
  }

  if (h.recallTimer > 0) {
    h.recallTimer -= dt;
    if (h.recallTimer <= 1e-6) {
      h.recallTimer = 0;
      const f = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
      const dest = engine.clampWalkable(
        f.x + (h.team === 'blue' ? 85 : -85),
        f.y + (h.team === 'blue' ? -65 : 65),
        h.radius || HERO_RADIUS
      );
      h.x = dest.x;
      h.y = dest.y;
      engine.spawnBurst(h.x, h.y, '#93c5fd', 12);
    }
  }

  if (h.dash) {
    h.dash.t += dt;
    const t = Math.min(1, h.dash.t / h.dash.dur);
    const rate = Math.min(1, dt / Math.max(0.05, h.dash.dur - h.dash.t + dt));
    if (Math.hypot(h.dash.tx - h.x, h.dash.ty - h.y) > 2) {
      h.headingAngle = Math.atan2(h.dash.ty - h.y, h.dash.tx - h.x);
    }
    h.x += (h.dash.tx - h.x) * rate;
    h.y += (h.dash.ty - h.y) * rate;
    if (t >= 1) {
      engine.finishDash(h);
      h.dash = null;
    }
  }

  if (!h.dash && !isDirectMoving) {
    let target: CombatEntity | null = null;
    if (h.attackTargetId) {
      const found = engine.findById(h.attackTargetId);
      if (found && found.hp > 0 && (!h.isPlayer || engine.isEntityVisibleToPlayer(found))) {
        target = found;
      } else {
        h.attackTargetId = null;
      }
    }

    if (!target && (h.attackMoveTarget || (h.isPlayer && h.attackInPlace))) {
      const near = engine.findLowestHpEnemy(h, st.attackRange + 160, true, true);
      if (near) {
        target = near;
        h.attackTargetId = near.id;
      }
    }

    if (!target && !h.stopped && h.path.length === 0 && h.recallTimer <= 0) {
      const near = engine.findLowestHpEnemy(h, st.attackRange + 12, !h.isPlayer, false);
      if (near) target = near;
    }

    if (target) {
      const reach = st.attackRange + (target.radius || 0) + 4;
      const d = dist(h.x, h.y, target.x, target.y);
      const aiInDanger = !h.isPlayer && engine.isPointUnsafeForAi(h, h.x, h.y);
      const targetInDangerForAi =
        !h.isPlayer && d > reach && engine.isPointUnsafeForAi(h, target.x, target.y);

      if (aiInDanger || targetInDangerForAi) {
        h.attackTargetId = null;
        h.attackMoveTarget = null;
      } else if (d <= reach) {
        h.path = [];
        const targetAngle = Math.atan2(target.y - h.y, target.x - h.x);
        const angleDiff = steerHeading(h, targetAngle, dt);
        if (angleDiff <= 0.35 && h.attackCooldown <= 0) {
          engine.performAutoAttack(h, target, st);
        } else if (angleDiff > 0.35) {
          h.walkAnimTimer += dt * 0.55;
        }
      } else if (h.rootTimer <= 0 && (h.attackTargetId === target.id || !h.isPlayer)) {
        if (
          h.path.length === 0 ||
          !h.lastPathGoal ||
          dist(h.lastPathGoal.x, h.lastPathGoal.y, target.x, target.y) > 28
        ) {
          engine.setHeroPath(h, target.x, target.y);
        }
      }
    } else if (
      h.isPlayer &&
      h.attackInPlace &&
      h.path.length === 0 &&
      h.recallTimer <= 0 &&
      h.attackCooldown <= 0
    ) {
      engine.performAttackInPlace(h, st);
    }
  }

  if (h.rootTimer <= 0 && !h.dash && !isDirectMoving && h.path.length > 0) {
    const wp = h.path[0];
    const dx = wp.x - h.x;
    const dy = wp.y - h.y;
    const d = Math.hypot(dx, dy);
    if (d < 12) {
      h.path.shift();
      if (h.path.length === 0) h.attackMoveTarget = null;
    } else {
      const wpAngle = Math.atan2(dy, dx);
      stepUnitWithTurn(h, wpAngle, d, st.moveSpeed, dt, true);
    }
  }

  if (settings.gravityEnabled && !h.dash) {
    h.vy = Math.min(1400, h.vy + settings.gravityStrength * dt);
    const predictedY = h.y + h.vy * dt;
    h.y = predictedY;
    engine.resolveWorldCollisions(h);
    if (h.vy >= 0 && (h.y < predictedY - 0.1 || h.y >= WORLD_HEIGHT - (h.radius || HERO_RADIUS) - 0.5)) {
      h.vy = 0;
      engine.heroGrounded.add(h.id);
    } else if (h.vy < 0 && h.y > predictedY + 0.1) {
      h.vy = 0;
      engine.heroGrounded.delete(h.id);
    } else {
      engine.heroGrounded.delete(h.id);
    }
  } else {
    engine.resolveWorldCollisions(h);
  }

  const f = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
  if (dist(h.x, h.y, f.x, f.y) <= f.radius) {
    h.hp = Math.min(h.maxHp, h.hp + 60 * f.healingMultiplier * dt);
    h.mana = Math.min(h.maxMana, h.mana + 30 * f.healingMultiplier * dt);
  }
  if (st.hpRegen > 0 && h.hp > 0) {
    h.hp = Math.min(h.maxHp, h.hp + st.hpRegen * dt);
  }
  h.mana = Math.min(h.maxMana, h.mana + st.manaRegen * dt);
  if (h.xp >= h.xpToNext) engine.levelUp(h);

  if (h.isPlayer && engine.autoCastThirdSkill) {
    engine.tryAutoCastThirdSkill(h, st);
  }
}

export function updateMinion(engine: EngineInternals, m: MinionEntity, dt: number): void {
  if (m.hp <= 0) return;
  if (m.isSummon && m.lifeTimer !== undefined) {
    m.lifeTimer -= dt;
    if (m.lifeTimer <= 0) {
      m.hp = 0;
      engine.spawnBurst(m.x, m.y, '#a855f7', 6);
      return;
    }
  }
  m.idleAnimTimer += dt;
  if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
  if (m.attackCooldown > 0) m.attackCooldown = Math.max(0, m.attackCooldown - dt);
  if (m.attackAnimTimer > 0) m.attackAnimTimer = Math.max(0, m.attackAnimTimer - dt);
  if (m.slowTimer > 0) m.slowTimer = Math.max(0, m.slowTimer - dt);
  if (m.rootTimer > 0) m.rootTimer = Math.max(0, m.rootTimer - dt);

  if (m.poisonTimer > 0 && m.poisonStacks > 0) {
    m.poisonTimer -= dt;
    m.poisonTickTimer += dt;
    if (m.poisonTickTimer >= 0.5) {
      m.poisonTickTimer -= 0.5;
      const dionysus = engine.heroes.find((x) => x.heroId === 'dionysus' && x.team !== m.team) || null;
      engine.dealDamage(dionysus, m, m.poisonStacks * 2, 'true');
      if (m.hp <= 0) return;
    }
    if (m.poisonTimer <= 0) m.poisonStacks = 0;
  }

  if (m.stunTimer > 0) {
    m.stunTimer = Math.max(0, m.stunTimer - dt);
    return;
  }

  // Minions target opposing lane units only (never neutral jungle creeps)
  let target: CombatEntity | null = null;
  const nearbyEnemy = engine.findNearestEnemy(m, 260, false, false);
  if (nearbyEnemy) {
    target = nearbyEnemy;
    m.attackTargetId = nearbyEnemy.id;
  } else {
    if (m.attackTargetId) {
      const cur = engine.findById(m.attackTargetId);
      if (
        cur &&
        cur.hp > 0 &&
        cur.team !== 'neutral' &&
        dist(m.x, m.y, cur.x, cur.y) - (cur.radius || 0) <= DEFAULT_RANGE
      ) {
        target = cur;
      } else {
        m.attackTargetId = null;
      }
    }
    if (!target) {
      let bestTower: TowerEntity | null = null;
      let bestTowerD = DEFAULT_RANGE;
      for (const t of engine.towers) {
        if (t.hp <= 0 || t.team === m.team) continue;
        const dTower = dist(m.x, m.y, t.x, t.y) - t.radius;
        if (dTower <= bestTowerD) {
          bestTowerD = dTower;
          bestTower = t;
        }
      }
      if (bestTower) {
        target = bestTower;
        m.attackTargetId = bestTower.id;
      }
    }
  }

  if (target) {
    const reach = m.attackRange + (target.radius || 0) + 4;
    const d = dist(m.x, m.y, target.x, target.y);
    if (d <= reach) {
      m.path = [];
      const targetAngle = Math.atan2(target.y - m.y, target.x - m.x);
      const angleDiff = steerHeading(m, targetAngle, dt);
      if (angleDiff <= 0.38 && m.attackCooldown <= 0) {
        m.attackCooldown = 1 / m.attackSpeed;
        m.attackAnimTimer = 0.28;
        m.attackAngle = m.headingAngle;
        if (m.kind === 'ranged') {
          engine.projectiles.push({
            type: m.isSummon ? 'orbPurple' : 'arrow',
            x: m.x,
            y: m.y,
            tx: target.x,
            ty: target.y,
            tgtId: target.id,
            srcId: m.id,
            dmg: m.ad,
            speed: 540,
            team: m.team,
            radius: 6,
            life: 1.4,
          });
        } else {
          engine.dealDamage(m, target, m.ad, m.isSummon ? 'magic' : 'physical');
          engine.slashes.push({
            x: m.x,
            y: m.y,
            angle: m.attackAngle,
            radius: m.attackRange + 4,
            color: m.isSummon ? '#c084fc' : m.team === 'blue' ? '#93c5fd' : '#fca5a5',
            life: 0.14,
            maxLife: 0.14,
          });
        }
      } else if (angleDiff > 0.38) {
        m.walkAnimTimer += dt * 0.55;
      }
    } else if (m.rootTimer <= 0) {
      if (
        m.path.length === 0 ||
        !m.lastPathGoal ||
        dist(m.lastPathGoal.x, m.lastPathGoal.y, target.x, target.y) > 40
      ) {
        m.lastPathGoal = { x: target.x, y: target.y };
        m.path = [engine.getMinionWaypoint(m, target)];
      }
      if (m.path.length > 0) {
        const wp = m.path[0];
        const dx = wp.x - m.x;
        const dy = wp.y - m.y;
        const dd = Math.hypot(dx, dy);
        if (dd < 12) {
          m.path.shift();
        } else {
          const spd = m.slowTimer > 0 ? m.moveSpeed * (1 - m.slowFactor) : m.moveSpeed;
          const wpAngle = Math.atan2(dy, dx);
          stepUnitWithTurn(m, wpAngle, dd, spd, dt, true);
        }
      }
    }
  } else if (m.rootTimer <= 0 && m.lanePointIndex !== undefined) {
    // Lane march follows precomputed cached Vector Flow Fields without per-minion pathfinding
    m.path = [];
    m.lastPathGoal = null;
    const flowEntry = engine.getMinionFlowField(m);
    const spd = m.slowTimer > 0 ? m.moveSpeed * (1 - m.slowFactor) : m.moveSpeed;
    if (flowEntry) {
      const { field, isFinalPoint } = flowEntry;
      const distToGoal = dist(m.x, m.y, field.targetX, field.targetY);
      if (isFinalPoint && distToGoal <= MELEE_RANGE) {
        const fallbackTower = engine.towers.find((t) => t.team !== m.team && t.hp > 0);
        const fallbackTarget =
          fallbackTower || engine.heroes.find((h) => h.team !== m.team && h.hp > 0) || null;
        if (fallbackTarget) {
          const wp = engine.getMinionWaypoint(m, fallbackTarget);
          const dx = wp.x - m.x;
          const dy = wp.y - m.y;
          const dd = Math.hypot(dx, dy);
          if (dd > 1) stepUnitWithTurn(m, Math.atan2(dy, dx), dd, spd, dt, true);
        }
      } else {
        const cellIdx = field.getCellIndex(m.x, m.y);
        const vx = field.dirX[cellIdx];
        const vy = field.dirY[cellIdx];
        if (vx !== 0 || vy !== 0) {
          stepUnitWithTurn(m, Math.atan2(vy, vx), CELL_SIZE, spd, dt, true);
        }
      }
    }
  }

  engine.resolveWorldCollisions(m);
}

export function updateTower(engine: EngineInternals, t: TowerEntity, dt: number): void {
  if (t.hp <= 0) {
    t.targetId = null;
    return;
  }
  if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
  if (t.attackCooldown > 0) t.attackCooldown = Math.max(0, t.attackCooldown - dt);
  if (t.aggroHeroTimer > 0) t.aggroHeroTimer = Math.max(0, t.aggroHeroTimer - dt);

  let target: CombatEntity | null = null;
  if (t.targetId) {
    const existing = engine.findById(t.targetId);
    if (
      existing &&
      existing.hp > 0 &&
      existing.team !== t.team &&
      dist(t.x, t.y, existing.x, existing.y) <= t.range
    ) {
      target = existing;
    }
  }
  if (!target) {
    let bestD = t.range;
    for (const m of engine.minions) {
      if (m.hp <= 0 || m.team === t.team) continue;
      const d = dist(t.x, t.y, m.x, m.y);
      if (d < bestD) {
        bestD = d;
        target = m;
      }
    }
  }
  if (!target) {
    for (const h of engine.heroes) {
      if (h.hp <= 0 || h.team === t.team) continue;
      const d = dist(t.x, t.y, h.x, h.y);
      if (d < t.range) {
        target = h;
        break;
      }
    }
  }
  t.targetId = target ? target.id : null;

  if (t.attackCooldown <= 0 && target) {
    t.attackCooldown = 1 / t.attackSpeed;
    engine.projectiles.push({
      type: t.team === 'blue' ? 'orbBlue' : 'orbRed',
      x: t.x,
      y: t.y - 10,
      tx: target.x,
      ty: target.y,
      tgtId: target.id,
      srcId: t.id,
      dmg: t.ad,
      speed: 600,
      team: t.team,
      radius: 8,
      life: 1.5,
    });
    sfx.tower();
  }
}

function explodeGrape(
  engine: EngineInternals,
  p: Projectile,
  tx: number,
  ty: number,
  src: CombatEntity | { team: Team }
): void {
  const targets = engine.unitsInRadius(tx, ty, 80, p.team);
  for (const t of targets) {
    engine.dealDamage(src, t, p.dmg, 'magic');
    engine.applySlow(t, 0.25, 2);
    if (!isTower(t)) {
      t.poisonStacks = Math.min(8, (t.poisonStacks || 0) + 1);
      t.poisonTimer = 3;
    }
  }
  engine.spawnBurst(tx, ty, '#e67e22', 14);
}

export function updateProjectiles(engine: EngineInternals, dt: number): void {
  for (let i = engine.projectiles.length - 1; i >= 0; i--) {
    const p = engine.projectiles[i];
    p.life -= dt;
    if (p.life <= 0) {
      engine.projectiles.splice(i, 1);
      continue;
    }

    const srcEntity = (p.srcId ? engine.findById(p.srcId) : undefined) || { team: p.team };

    if (p.tgtId) {
      const tgt = engine.findById(p.tgtId);
      if (!tgt || tgt.hp <= 0) {
        engine.projectiles.splice(i, 1);
        continue;
      }
      const dx = tgt.x - p.x;
      const dy = tgt.y - p.y;
      const d = Math.hypot(dx, dy);
      p.dx = d > 0.001 ? dx / d : 1;
      p.dy = d > 0.001 ? dy / d : 0;
      const step = p.speed * dt;

      if (d <= step + (tgt.radius || 8) * 0.45) {
        if (p.type === 'grape') {
          explodeGrape(engine, p, tgt.x, tgt.y, srcEntity);
        } else if (p.type === 'grape_auto') {
          engine.dealDamage(srcEntity, tgt, p.dmg, 'physical');
          engine.spawnBurst(tgt.x, tgt.y, '#a855f7', 5);
          if (!isTower(tgt)) {
            const stacksToAdd =
              srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0 ? 2 : 1;
            tgt.poisonStacks = Math.min(8, (tgt.poisonStacks || 0) + stacksToAdd);
            tgt.poisonTimer = 3;
          }
          if (srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0) {
            srcEntity.wineCharges--;
            srcEntity.hp = Math.min(srcEntity.maxHp, srcEntity.hp + 15);
            engine.addFloatingText(srcEntity.x, srcEntity.y - 36, '+15 HP', '#34d399', 2.55);
          }
        } else if (p.type === 'soulbolt') {
          engine.dealDamage(srcEntity, tgt, p.dmg, 'magic');
          engine.applyStun(tgt, 0.8);
        } else {
          const dmgType = p.type === 'orbPurple' ? 'magic' : 'physical';
          engine.dealDamage(srcEntity, tgt, p.dmg, dmgType);
          if (srcEntity && 'heroId' in srcEntity && srcEntity.heroId === 'artemis' && isHero(tgt)) {
            srcEntity.passiveStacks = Math.min(5, (srcEntity.passiveStacks || 0) + 1);
            srcEntity.passiveTimer = 5.0;
          }
        }
        engine.projectiles.splice(i, 1);
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    } else if (p.tx !== undefined && p.ty !== undefined) {
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      p.dx = d > 0.001 ? dx / d : 1;
      p.dy = d > 0.001 ? dy / d : 0;
      const step = p.speed * dt;
      if (d <= step) {
        if (p.type === 'grape') explodeGrape(engine, p, p.tx, p.ty, srcEntity);
        engine.projectiles.splice(i, 1);
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    } else if (p.dx !== undefined && p.dy !== undefined) {
      p.x += p.dx * p.speed * dt;
      p.y += p.dy * p.speed * dt;
      for (const e of [...engine.heroes, ...engine.minions, ...engine.creeps]) {
        if (e.hp <= 0 || e.team === p.team) continue;
        if (p.hitIds && p.hitIds.has(e.id)) continue;
        if (dist(p.x, p.y, e.x, e.y) < (e.radius || 16) + p.radius) {
          if (p.hitIds) p.hitIds.add(e.id);
          if (p.type === 'soulbolt') {
            engine.dealDamage(srcEntity, e, p.dmg, 'magic');
            engine.applyStun(e, 0.8);
          } else if (p.type === 'grape_auto') {
            engine.dealDamage(srcEntity, e, p.dmg, 'physical');
            engine.spawnBurst(e.x, e.y, '#a855f7', 5);
            if (!isTower(e)) {
              const stacksToAdd =
                srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0 ? 2 : 1;
              e.poisonStacks = Math.min(8, (e.poisonStacks || 0) + stacksToAdd);
              e.poisonTimer = 3;
            }
            if (srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0) {
              srcEntity.wineCharges--;
              srcEntity.hp = Math.min(srcEntity.maxHp, srcEntity.hp + 15);
              engine.addFloatingText(srcEntity.x, srcEntity.y - 36, '+15 HP', '#34d399', 2.55);
            }
          } else if (p.type === 'moonshot' || p.type === 'arrow') {
            engine.dealDamage(srcEntity, e, p.dmg, 'physical');
            if (srcEntity && 'heroId' in srcEntity && srcEntity.heroId === 'artemis' && isHero(e)) {
              srcEntity.passiveStacks = Math.min(5, (srcEntity.passiveStacks || 0) + 1);
              srcEntity.passiveTimer = 5.0;
            }
          } else {
            engine.dealDamage(srcEntity, e, p.dmg, 'magic');
          }
          if (!p.pierce) {
            engine.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }
}

export function updateZones(engine: EngineInternals, dt: number): void {
  for (let i = engine.zones.length - 1; i >= 0; i--) {
    const z = engine.zones[i];
    if (z.delay && z.delay > 0) {
      z.delay -= dt;
      continue;
    }
    z.life -= dt;
    z.tickTimer = (z.tickTimer || 0) + dt;
    if (z.tickTimer >= 0.4) {
      z.tickTimer -= 0.4;
      const srcEntity = engine.findById(z.srcId) || { team: z.team };
      const targets = engine.unitsInRadius(z.x, z.y, z.radius, z.team);
      for (const t of targets) {
        if (z.dmg > 0) engine.dealDamage(srcEntity, t, z.dmg, 'magic');
        if (z.poison && !isTower(t)) {
          t.poisonStacks = Math.min(8, (t.poisonStacks || 0) + 1);
          t.poisonTimer = 3;
        }
        if (z.type === 'volley' || z.type === 'miasma') engine.applySlow(t, 0.4, 1);
        if (z.pull && !isTower(t)) {
          const dx = z.x - t.x;
          const dy = z.y - t.y;
          const d = Math.hypot(dx, dy) || 1;
          t.x += (dx / d) * 60 * dt * 2.5;
          t.y += (dy / d) * 60 * dt * 2.5;
        }
      }
    }
    if (z.life <= 0) engine.zones.splice(i, 1);
  }
}

export function updateTraps(engine: EngineInternals, dt: number): void {
  for (let i = engine.traps.length - 1; i >= 0; i--) {
    const tr = engine.traps[i];
    tr.life -= dt;
    if (tr.armTime > 0) {
      tr.armTime -= dt;
      continue;
    }
    const srcEntity = engine.findById(tr.srcId) || { team: tr.team };
    for (const e of [...engine.heroes, ...engine.minions, ...engine.creeps]) {
      if (e.hp <= 0 || e.team === tr.team) continue;
      if (dist(tr.x, tr.y, e.x, e.y) < tr.radius) {
        engine.applyRoot(e, 1.5);
        engine.dealDamage(srcEntity, e, 30, 'magic');
        engine.addFloatingText(e.x, e.y - 30, 'Rooted!', '#a3e4d7', 1.0);
        engine.traps.splice(i, 1);
        break;
      }
    }
    if (tr.life <= 0 && engine.traps[i] === tr) engine.traps.splice(i, 1);
  }
}

export function updateTransientEffects(engine: EngineInternals, dt: number): void {
  for (let i = engine.slashes.length - 1; i >= 0; i--) {
    engine.slashes[i].life -= dt;
    if (engine.slashes[i].life <= 0) engine.slashes.splice(i, 1);
  }
  for (let i = engine.particles.length - 1; i >= 0; i--) {
    const p = engine.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 200 * dt;
    if (p.life <= 0) engine.particles.splice(i, 1);
  }
  for (let i = engine.floatingTexts.length - 1; i >= 0; i--) {
    const ft = engine.floatingTexts[i];
    ft.life -= dt;
    ft.y -= 30 * dt;
    if (ft.life <= 0) engine.floatingTexts.splice(i, 1);
  }
  for (let i = engine.killFeed.length - 1; i >= 0; i--) {
    engine.killFeed[i].life -= dt;
    if (engine.killFeed[i].life <= 0) engine.killFeed.splice(i, 1);
  }
}
