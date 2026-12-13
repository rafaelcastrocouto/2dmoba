import { HERO_CONFIGS } from '../constants';
import { sfx } from '../sound';
import type { AbilityKey, CombatEntity, EffectiveStats, HeroEntity } from '../types';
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

  engine.scriptRuntime.onCastAbility(engine, hero, key, wx, wy, st);
}

export function finishDash(engine: EngineInternals, h: HeroEntity): void {
  if (!h.dash) return;
  const st = engine.getEffectiveStats(h);
  engine.scriptRuntime.onFinishDash(engine, h, h.dash, st);
}

export function tryAutoCastThirdSkill(
  engine: EngineInternals,
  h: HeroEntity,
  st: EffectiveStats
): void {
  engine.scriptRuntime.onTryAutoCast(engine, h, st);
}
