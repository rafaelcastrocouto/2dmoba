import type { CombatEntity, HeroEntity, JungleCreepEntity, MinionEntity, Team, TowerEntity } from '../types';

let uid = 1;

export function nextId(prefix: string): string {
  return `${prefix}_${uid++}`;
}

export function getUid(): number {
  return uid;
}

export function setUid(nextValue: number): void {
  uid = nextValue;
}

export function enemyOf(team: Team): Team {
  return team === 'blue' ? 'red' : 'blue';
}

export function isHero(e: CombatEntity): e is HeroEntity {
  return 'heroId' in e;
}

export function isMinion(e: CombatEntity): e is MinionEntity {
  return 'type' in e && e.type === 'minion';
}

export function isCreep(e: CombatEntity): e is JungleCreepEntity {
  return 'type' in e && e.type === 'creep';
}

export function isTower(e: CombatEntity): e is TowerEntity {
  return e.id.startsWith('tower') || (!('heroId' in e) && !('type' in e));
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function shortestAngleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}

export function steerHeading(
  unit: { headingAngle: number; facing: 1 | -1; turnRate: number },
  targetAngle: number,
  dt: number
): number {
  const diff = shortestAngleDiff(unit.headingAngle, targetAngle);
  const maxStep = unit.turnRate * dt;
  if (Math.abs(diff) <= maxStep) {
    unit.headingAngle = normalizeAngle(targetAngle);
  } else {
    unit.headingAngle = normalizeAngle(unit.headingAngle + Math.sign(diff) * maxStep);
  }
  const cosH = Math.cos(unit.headingAngle);
  if (cosH > 0.12) unit.facing = 1;
  else if (cosH < -0.12) unit.facing = -1;
  return Math.abs(shortestAngleDiff(unit.headingAngle, targetAngle));
}

export function stepUnitWithTurn(
  unit: {
    x: number;
    y: number;
    headingAngle: number;
    facing: 1 | -1;
    turnRate: number;
    walkAnimTimer: number;
  },
  targetAngle: number,
  maxMoveDist: number,
  speed: number,
  dt: number,
  isWaypoint = false
): number {
  const angleDiff = steerHeading(unit, targetAngle, dt);
  // Traditional MOBA turn commitment: sharp reversals (> ~66 deg) pivot in place first,
  // and very close waypoints align before stepping so units never orbit a point.
  if (angleDiff > 1.15 || (isWaypoint && maxMoveDist < 36 && angleDiff > 0.45)) {
    unit.walkAnimTimer += dt * 0.65;
    return angleDiff;
  }
  const alignScale =
    angleDiff <= 0.22 ? 1 : Math.max(0.22, Math.cos((angleDiff - 0.22) * 0.85));
  const step = Math.min(speed * alignScale * dt, maxMoveDist);
  unit.x += Math.cos(unit.headingAngle) * step;
  unit.y += Math.sin(unit.headingAngle) * step;
  unit.walkAnimTimer += dt * (0.45 + 0.55 * alignScale);
  return angleDiff;
}
