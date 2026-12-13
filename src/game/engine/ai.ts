import type { HeroEntity } from '../types';
import type { EngineInternals } from './types';

export function isPointUnsafeForAi(
  engine: EngineInternals,
  hero: HeroEntity,
  x: number,
  y: number
): boolean {
  const scripted = engine.scriptRuntime.onPointUnsafeForAi(engine, hero, x, y);
  return scripted.handled ? scripted.unsafe : false;
}

export function runAI(engine: EngineInternals): void {
  if (engine.scriptRuntime.onTickAI(engine, 0.25)) {
    return;
  }

  const ai = engine.getEnemy();
  if (!ai || ai.hp <= 0 || ai.respawnTimer > 0 || ai.stunTimer > 0) return;

  const st = engine.getEffectiveStats(ai);
  const near = engine.findNearestEnemy(ai, st.attackRange + 260, true, false);
  if (near) {
    ai.attackTargetId = near.id;
    return;
  }

  const p = engine.getPlayer();
  if (p && p.hp > 0 && ai.path.length === 0) {
    engine.setHeroPath(ai, p.x, p.y);
  }
}
