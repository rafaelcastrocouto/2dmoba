import { BLUE_FOUNTAIN, HERO_CONFIGS, MINION_RADIUS, RED_FOUNTAIN } from '../constants';
import { dist } from '../pathfinding';
import { sfx } from '../sound';
import type { AbilityKey, CombatEntity, EffectiveStats, HeroEntity, MinionEntity } from '../types';
import { isTower, nextId } from './math';
import type { EngineInternals } from './types';

export function castAbilityFromHud(engine: EngineInternals, hero: HeroEntity, key: AbilityKey): void {
  if (hero.respawnTimer > 0 || hero.stunTimer > 0 || hero.dash) return;
  const ab = HERO_CONFIGS[hero.heroId].abilities[key];
  if (!ab) return;

  // 0. Dedicated right-stick directional aim from gamepad if tilted
  if (
    hero.isPlayer &&
    engine.gamepadAim &&
    ab.range > 0 &&
    Math.hypot(engine.gamepadAim.dx, engine.gamepadAim.dy) > 0.25
  ) {
    const len = Math.hypot(engine.gamepadAim.dx, engine.gamepadAim.dy) || 1;
    castAbility(
      engine,
      hero,
      key,
      hero.x + (engine.gamepadAim.dx / len) * Math.max(120, ab.range),
      hero.y + (engine.gamepadAim.dy / len) * Math.max(120, ab.range)
    );
    return;
  }

  // 1. Movement skill (W) prefers active joystick / WASD direction
  if (key === 'W' && hero.isPlayer) {
    const km = engine.keyboardMove;
    const tm = engine.touchMove;
    const gm = engine.gamepadMove;
    const dx =
      (km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0) +
      (tm ? tm.dx : 0) +
      (gm ? gm.dx : 0);
    const dy =
      (km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0) +
      (tm ? tm.dy : 0) +
      (gm ? gm.dy : 0);
    if (Math.hypot(dx, dy) > 0.1) {
      const len = Math.hypot(dx, dy);
      castAbility(
        engine,
        hero,
        key,
        hero.x + (dx / len) * ab.range,
        hero.y + (dy / len) * ab.range
      );
      return;
    }
  }

  // 2. Active attack target or nearest enemy within extended cast reach
  let target: CombatEntity | null = null;
  if (hero.attackTargetId) {
    const found = engine.findById(hero.attackTargetId);
    if (found && found.hp > 0 && found.team !== hero.team) {
      target = found;
    }
  }
  if (!target) {
    target = engine.findNearestEnemy(hero, Math.max(ab.range + 160, 440), true, true);
  }
  if (target) {
    castAbility(engine, hero, key, target.x, target.y);
    return;
  }

  // 3. Fallback to movement direction or facing down lane
  const km = hero.isPlayer ? engine.keyboardMove : null;
  const tm = hero.isPlayer ? engine.touchMove : null;
  const gm = hero.isPlayer ? engine.gamepadMove : null;
  const dx =
    (km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0) +
    (tm ? tm.dx : 0) +
    (gm ? gm.dx : 0);
  const dy =
    (km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0) +
    (tm ? tm.dy : 0) +
    (gm ? gm.dy : 0);
  if (Math.hypot(dx, dy) > 0.1) {
    const len = Math.hypot(dx, dy);
    castAbility(
      engine,
      hero,
      key,
      hero.x + (dx / len) * Math.max(120, ab.range),
      hero.y + (dy / len) * Math.max(120, ab.range)
    );
  } else {
    castAbility(
      engine,
      hero,
      key,
      hero.x + hero.facing * 200,
      hero.y + (hero.team === 'blue' ? -60 : 60)
    );
  }
}

export function castAbility(
  engine: EngineInternals,
  hero: HeroEntity,
  key: AbilityKey,
  wx: number,
  wy: number
): void {
  if (hero.respawnTimer > 0 || hero.stunTimer > 0 || hero.dash) return;
  const ab = HERO_CONFIGS[hero.heroId].abilities[key];
  if (!ab) return;
  const st = engine.getEffectiveStats(hero);
  if (hero.cooldowns[key] > 0 || hero.mana < ab.manaCost) return;

  hero.mana -= ab.manaCost;
  hero.cooldowns[key] = ab.cooldown * (1 - st.cdr);
  engine.cancelRecall(hero);
  hero.stopped = false;
  if (hero.isPlayer) sfx.skill(key);

  const dirX = wx - hero.x;
  const dirY = wy - hero.y;
  const dLen = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / dLen;
  const dy = dirY / dLen;
  if (ab.range > 0) {
    hero.headingAngle = Math.atan2(dy, dx);
    if (Math.abs(dirX) > 1) hero.facing = dirX >= 0 ? 1 : -1;
  }
  hero.attackAnimTimer = 0.28;
  hero.attackAngle = ab.range > 0 ? Math.atan2(dy, dx) : hero.headingAngle;

  if (hero.heroId === 'heracles') {
    if (key === 'Q') {
      const targets = engine.unitsInRadius(hero.x, hero.y, ab.range, hero.team);
      for (const t of targets) {
        engine.dealDamage(hero, t, st.ad * 1.3 + 30, 'physical');
        if (!isTower(t)) engine.knockback(t, hero.x, hero.y, 90);
      }
      engine.slashes.push({
        x: hero.x,
        y: hero.y,
        angle: Math.atan2(dy, dx),
        radius: ab.range,
        color: '#f97316',
        life: 0.24,
        maxLife: 0.24,
      });
      engine.spawnBurst(hero.x, hero.y, '#e67e22', 14);
    } else if (key === 'W') {
      const dest = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'slam', radius: 95 };
    } else if (key === 'E') {
      hero.shield = 180 + hero.level * 15;
      hero.shieldTimer = 3;
      hero.buffSpeedTimer = 3;
      hero.buffSpeedFactor = 0.3;
      engine.spawnBurst(hero.x, hero.y, '#fde047', 12);
    } else if (key === 'R') {
      const dest = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.32, type: 'wrath', radius: 130 };
    }
  } else if (hero.heroId === 'artemis') {
    if (key === 'Q') {
      engine.projectiles.push({
        type: 'moonshot',
        x: hero.x,
        y: hero.y,
        dx,
        dy,
        speed: 900,
        dmg: st.ad * 1.4 + 40,
        team: hero.team,
        srcId: hero.id,
        radius: 14,
        life: 1.2,
        pierce: true,
        hitIds: new Set(),
      });
    } else if (key === 'W') {
      const dest = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.2, type: 'dash', radius: 0 };
      engine.projectiles.push({
        type: 'arrow',
        x: hero.x,
        y: hero.y,
        dx,
        dy,
        speed: 800,
        dmg: st.ad * 0.8 + 20,
        team: hero.team,
        srcId: hero.id,
        radius: 10,
        life: 0.6,
        pierce: false,
      });
    } else if (key === 'E') {
      const t = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      engine.traps.push({ x: t.x, y: t.y, team: hero.team, srcId: hero.id, radius: 34, life: 12, armTime: 0.4 });
    } else if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      for (let i = 0; i < 5; i++) {
        engine.zones.push({
          type: 'volley',
          x: cx,
          y: cy,
          radius: 90,
          team: hero.team,
          srcId: hero.id,
          dmg: st.ad * 0.5 + 15,
          delay: i * 0.2,
          life: 0.5,
          tickTimer: 0,
        });
      }
    }
  } else if (hero.heroId === 'hades') {
    if (key === 'Q') {
      engine.projectiles.push({
        type: 'soulbolt',
        x: hero.x,
        y: hero.y,
        dx,
        dy,
        speed: 620,
        dmg: st.ad * 1.1 + 35,
        team: hero.team,
        srcId: hero.id,
        radius: 14,
        life: 1.2,
        pierce: false,
      });
    } else if (key === 'W') {
      const dest = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'wraith', radius: 0 };
      engine.zones.push({
        type: 'miasma',
        x: hero.x,
        y: hero.y,
        radius: 70,
        team: hero.team,
        srcId: hero.id,
        dmg: st.ad * 0.3 + 8,
        delay: 0,
        life: 2.5,
        tickTimer: 0,
      });
    } else if (key === 'E') {
      // Remove previous summons from this Hades so max 2 active shades exist
      engine.minions = engine.minions.filter(
        (m) => !(m.isSummon && m.summonOwnerId === hero.id)
      );
      const spawnBase = engine.clampWalkable(
        hero.x + dx * Math.min(72, dLen),
        hero.y + dy * Math.min(72, dLen)
      );
      for (let i = 0; i < 2; i++) {
        const offsetAngle = Math.atan2(dy, dx) + (i === 0 ? -0.6 : 0.6);
        const pos = engine.clampWalkable(
          spawnBase.x + Math.cos(offsetAngle) * 26,
          spawnBase.y + Math.sin(offsetAngle) * 26
        );
        const shade: MinionEntity = {
          id: nextId('shade'),
          type: 'minion',
          kind: i === 0 ? 'melee' : 'ranged',
          team: hero.team,
          lane: engine.resolveNearestLane(pos.x, pos.y),
          x: pos.x,
          y: pos.y,
          radius: MINION_RADIUS,
          facing: hero.facing,
          headingAngle: hero.headingAngle,
          turnRate: 7.5,
          hp: 165 + hero.level * 22,
          maxHp: 165 + hero.level * 22,
          ad: 20 + Math.round(st.ad * 0.22),
          armor: 5 + hero.level,
          attackSpeed: 1.25,
          attackCooldown: 0,
          attackAnimTimer: 0,
          attackAngle: 0,
          walkAnimTimer: 0,
          idleAnimTimer: Math.random() * 1.5,
          attackRange: i === 0 ? 52 : 170,
          sightRange: 260,
          moveSpeed: 132,
          path: [],
          lastPathGoal: null,
          attackTargetId: null,
          hitFlash: 0,
          poisonStacks: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          rootTimer: 0,
          stunTimer: 0,
          isSummon: true,
          lifeTimer: 12,
          summonOwnerId: hero.id,
        };
        engine.assignMinionLanePath(shade);
        engine.minions.push(shade);
        engine.spawnBurst(pos.x, pos.y, '#a855f7', 10);
      }
      engine.addFloatingText(hero.x, hero.y - 42, 'Raise Shades!', '#c084fc', 1.0);
    } else if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      engine.zones.push({
        type: 'underworld',
        x: cx,
        y: cy,
        radius: 130,
        team: hero.team,
        srcId: hero.id,
        dmg: st.ad * 1.5 + 40,
        delay: 0.2,
        life: 0.8,
        tickTimer: 0,
        pull: true,
      });
    }
  } else if (hero.heroId === 'dionysus') {
    if (key === 'Q') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      engine.projectiles.push({
        type: 'grape',
        x: hero.x,
        y: hero.y,
        tx: cx,
        ty: cy,
        dmg: st.ad * 0.9 + 25,
        team: hero.team,
        srcId: hero.id,
        radius: 80,
        speed: 520,
        life: 1.5,
      });
    } else if (key === 'W') {
      const dest = engine.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.24, type: 'charge', radius: 55 };
      engine.zones.push({
        type: 'poisontrail',
        x: hero.x,
        y: hero.y,
        radius: 50,
        team: hero.team,
        srcId: hero.id,
        dmg: st.ad * 0.2 + 6,
        delay: 0,
        life: 2.5,
        tickTimer: 0,
        poison: true,
      });
    } else if (key === 'E') {
      hero.wineCharges = 3;
      hero.buffSpeedTimer = 2;
      hero.buffSpeedFactor = 0.15;
      engine.addFloatingText(hero.x, hero.y - 40, 'Wine of Madness!', '#e67e22', 1.0);
    } else if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      engine.zones.push({
        type: 'bacchanalia',
        x: cx,
        y: cy,
        radius: 150,
        team: hero.team,
        srcId: hero.id,
        dmg: st.ad * 0.35 + 8,
        delay: 0.1,
        life: 3,
        tickTimer: 0,
        poison: true,
      });
    }
  }
}

export function finishDash(engine: EngineInternals, h: HeroEntity): void {
  if (!h.dash) return;
  const d = h.dash;
  const st = engine.getEffectiveStats(h);
  if (d.type === 'slam') {
    const targets = engine.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      engine.dealDamage(h, t, st.ad * 1.2 + 40, 'physical');
      engine.applySlow(t, 0.35, 2);
    }
    engine.spawnBurst(h.x, h.y, '#e67e22', 18);
  } else if (d.type === 'wrath') {
    const targets = engine.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      engine.dealDamage(h, t, st.ad * 1.8 + 60, 'physical');
      engine.applyStun(t, 1.1);
    }
    engine.spawnBurst(h.x, h.y, '#f1c40f', 24);
  } else if (d.type === 'charge') {
    const targets = engine.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      engine.dealDamage(h, t, st.ad * 1.0 + 20, 'physical');
    }
    engine.spawnBurst(h.x, h.y, '#e67e22', 12);
  }
}

export function tryAutoCastThirdSkill(
  engine: EngineInternals,
  h: HeroEntity,
  st: EffectiveStats
): void {
  if (h.respawnTimer > 0 || h.stunTimer > 0 || h.dash || h.recallTimer > 0) return;
  const ab = HERO_CONFIGS[h.heroId].abilities.E;
  if (!ab || h.cooldowns.E > 0 || h.mana < ab.manaCost) return;

  const fountain = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
  if (!fountain.deleted && dist(h.x, h.y, fountain.x, fountain.y) <= fountain.radius + 15) return;

  let target: CombatEntity | null = null;
  if (h.attackTargetId) {
    const found = engine.findById(h.attackTargetId);
    if (found && found.hp > 0 && found.team !== h.team) target = found;
  }

  if (h.heroId === 'heracles') {
    const threat = target && dist(h.x, h.y, target.x, target.y) <= 260
      ? target
      : engine.findNearestEnemy(h, 250, true, false);
    if (threat) castAbility(engine, h, 'E', threat.x, threat.y);
  } else if (h.heroId === 'artemis') {
    const prey = target && dist(h.x, h.y, target.x, target.y) <= ab.range
      ? target
      : engine.findNearestEnemy(h, ab.range, false, true);
    if (prey) castAbility(engine, h, 'E', prey.x, prey.y);
  } else if (h.heroId === 'hades') {
    const prey = target && dist(h.x, h.y, target.x, target.y) <= 420
      ? target
      : engine.findNearestEnemy(h, 390, true, false);
    if (prey) castAbility(engine, h, 'E', prey.x, prey.y);
  } else if (h.heroId === 'dionysus') {
    if (h.wineCharges > 0) return;
    const prey = target && dist(h.x, h.y, target.x, target.y) <= st.attackRange + 120
      ? target
      : engine.findNearestEnemy(h, st.attackRange + 110, true, true);
    if (prey) castAbility(engine, h, 'E', prey.x, prey.y);
  }
}
