import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  BLUE_TOWER_POS,
  getCreepBaseTemplate,
  getGameSettings,
  HERO_CONFIGS,
  HERO_RADIUS,
  MAP_DATA,
  MAX_HERO_ITEMS,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  RED_TOWER_POS,
  SHOP_INTERACT_RANGE,
  SHOP_ITEMS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { dist } from '../pathfinding';
import { sfx } from '../sound';
import type {
  CombatEntity,
  CreepKind,
  EffectiveStats,
  HeroConfig,
  HeroEntity,
  HeroId,
  Projectile,
  Team,
} from '../types';
import { isCreep, isHero, isTower } from './math';
import type { EngineInternals } from './types';

export function getCreepTemplate(kind: CreepKind) {
  const base = getCreepBaseTemplate(kind, MAP_DATA);
  const ov = MAP_DATA.unitOverrides?.[`creep_${kind}`];
  if (!ov) return base;
  return {
    ...base,
    hp: ov.hp ?? base.hp,
    ad: ov.ad ?? base.ad,
    armor: ov.armor ?? base.armor,
    attackSpeed: ov.attackSpeed ?? base.attackSpeed,
    attackRange: ov.attackRange ?? base.attackRange,
    sightRange: ov.sightRange ?? base.sightRange,
    moveSpeed: ov.moveSpeed ?? base.moveSpeed,
    turnRate: ov.turnRate ?? base.turnRate,
    respawnDuration: ov.respawnDuration ?? base.respawnDuration,
    goldReward: ov.goldReward ?? base.goldReward,
    xpReward: ov.xpReward ?? base.xpReward,
  };
}

export function getTeamSpawnAnchor(team: Team): { x: number; y: number } {
  const f = team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
  if (!f.deleted) {
    return {
      x: f.x + (team === 'blue' ? 85 : -85),
      y: f.y + (team === 'blue' ? -65 : 65),
    };
  }
  const forge = team === 'blue' ? BLUE_FORGE_POS : RED_FORGE_POS;
  if (!forge.deleted) {
    return {
      x: forge.x + (team === 'blue' ? 40 : -40),
      y: forge.y,
    };
  }
  const tower = team === 'blue' ? BLUE_TOWER_POS : RED_TOWER_POS;
  if (!tower.deleted) {
    return {
      x: tower.x + (team === 'blue' ? -60 : 60),
      y: tower.y + (team === 'blue' ? 60 : -60),
    };
  }
  const padX = Math.min(240, WORLD_WIDTH * 0.25);
  const padY = Math.min(240, WORLD_HEIGHT * 0.25);
  return {
    x: team === 'blue' ? padX : WORLD_WIDTH - padX,
    y: team === 'blue' ? WORLD_HEIGHT - padY : padY,
  };
}

function resolveHeroConfig(heroId: HeroId): HeroConfig {
  const exact = HERO_CONFIGS[heroId];
  if (exact) return exact;
  const first = Object.values(HERO_CONFIGS)[0];
  if (first) return first;
  return {
    id: heroId,
    name: heroId,
    role: 'Starter',
    rangeType: 'Melee',
    attackRange: 64,
    baseHp: 500,
    baseMana: 200,
    manaPerLevel: 20,
    baseAd: 40,
    adPerLevel: 4,
    attackSpeed: 1.0,
    moveSpeed: 240,
    turnRate: 12,
    armor: 10,
    sightRange: 520,
    passiveName: '',
    passiveDescription: '',
    portrait: '',
    abilities: {
      Q: { key: 'Q', name: 'Action 1', cooldown: 4, manaCost: 0, range: 120, description: '', icon: '' },
      W: { key: 'W', name: 'Action 2', cooldown: 6, manaCost: 0, range: 120, description: '', icon: '' },
      E: { key: 'E', name: 'Action 3', cooldown: 8, manaCost: 0, range: 120, description: '', icon: '' },
      R: { key: 'R', name: 'Action 4', cooldown: 12, manaCost: 0, range: 120, description: '', icon: '' },
    },
  };
}

export function createHero(
  engine: EngineInternals,
  heroId: HeroId,
  team: Team,
  isPlayer: boolean,
  overrideKey?: string
): HeroEntity {
  const cfg = resolveHeroConfig(heroId);
  const resolvedHeroId = cfg.id;
  const ov =
    (overrideKey ? MAP_DATA.unitOverrides?.[overrideKey] : undefined) ??
    MAP_DATA.unitOverrides?.[`hero_${resolvedHeroId}_${team}_1`];
  const baseHp = ov?.hp ?? cfg.baseHp;
  const baseMana = ov?.mana ?? cfg.baseMana;
  const anchor = getTeamSpawnAnchor(team);
  const spawnPos = engine.clampWalkable(anchor.x, anchor.y, HERO_RADIUS);

  const settings = getGameSettings(MAP_DATA);
  const hero: HeroEntity = {
    id: 'hero_' + team,
    heroId: resolvedHeroId,
    team,
    lane: engine.resolveNearestLane(spawnPos.x, spawnPos.y),
    isPlayer,
    x: spawnPos.x,
    y: spawnPos.y,
    vx: 0,
    vy: 0,
    radius: HERO_RADIUS,
    facing: team === 'blue' ? 1 : -1,
    headingAngle: team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35),
    turnRate: ov?.turnRate ?? cfg.turnRate,
    hp: baseHp,
    maxHp: baseHp,
    shield: 0,
    shieldTimer: 0,
    mana: baseMana,
    maxMana: baseMana,
    level: 1,
    xp: 0,
    xpToNext: 120,
    gold: settings.initialHeroGold,
    totalGold: settings.initialHeroGold,
    kills: 0,
    deaths: 0,
    cs: 0,
    towerDamage: 0,
    ad: ov?.ad ?? cfg.baseAd,
    attackSpeed: ov?.attackSpeed ?? cfg.attackSpeed,
    moveSpeed: ov?.moveSpeed ?? cfg.moveSpeed,
    armor: ov?.armor ?? cfg.armor,
    attackRange: ov?.attackRange ?? cfg.attackRange,
    sightRange: ov?.sightRange ?? cfg.sightRange,
    cdr: 0,
    manaRegen: 4.8,
    items: [],
    path: [],
    attackTargetId: null,
    attackMoveTarget: null,
    attackInPlace: false,
    attackCooldown: 0,
    attackAnimTimer: 0,
    attackAngle: 0,
    walkAnimTimer: 0,
    idleAnimTimer: team === 'blue' ? 0 : 0.45,
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    passiveStacks: 0,
    passiveTimer: 0,
    autoCounter: 0,
    wineCharges: 0,
    slowTimer: 0,
    slowFactor: 0,
    stunTimer: 0,
    rootTimer: 0,
    buffSpeedTimer: 0,
    buffSpeedFactor: 0,
    jungleBuffTimer: 0,
    jungleBuffAd: 0,
    jungleBuffArmor: 0,
    recallTimer: 0,
    dash: null,
    respawnTimer: 0,
    buybacksUsed: 0,
    hitFlash: 0,
    lastPathGoal: null,
    poisonStacks: 0,
    poisonTimer: 0,
    poisonTickTimer: 0,
    voidStacks: 0,
  };
  const startLvl = Math.max(1, Math.min(18, Math.round(ov?.startingLevel ?? cfg.startingLevel ?? 1)));
  for (let lvl = 1; lvl < startLvl; lvl++) {
    hero.level++;
    hero.xpToNext = Math.round(hero.xpToNext * 1.25);
    hero.maxHp *= 1.05;
    hero.hp = hero.maxHp;
    hero.maxMana += cfg.manaPerLevel;
    hero.mana = hero.maxMana;
    hero.ad += cfg.adPerLevel;
  }
  return hero;
}

export function getEffectiveStats(engine: EngineInternals, hero: HeroEntity): EffectiveStats {
  let bonusAd = hero.jungleBuffTimer > 0 ? hero.jungleBuffAd : 0;
  let bonusAs = 0;
  let bonusSpeed = 0;
  let bonusArmor = hero.jungleBuffTimer > 0 ? hero.jungleBuffArmor : 0;
  let bonusCdr = 0;
  let bonusManaRegen = 0;
  let bonusHpRegen = 0;

  for (const id of hero.items) {
    const it = SHOP_ITEMS.find((x) => x.id === id);
    if (!it) continue;
    bonusAd += it.bonusAd || 0;
    bonusAs += it.bonusAs || 0;
    bonusSpeed += it.bonusSpeed || 0;
    bonusArmor += it.bonusArmor || 0;
    bonusCdr += it.bonusCdr || 0;
    bonusManaRegen += it.bonusManaRegen || 0;
    bonusHpRegen += it.bonusHpRegen || 0;
  }

  const asMult = 1 + bonusAs;
  let spdMult = 1;
  if (hero.buffSpeedTimer > 0) spdMult += hero.buffSpeedFactor;
  if (hero.slowTimer > 0) spdMult *= 1 - hero.slowFactor;

  const stats: EffectiveStats = {
    ad: hero.ad + bonusAd,
    attackSpeed: hero.attackSpeed * asMult,
    moveSpeed: (hero.moveSpeed + bonusSpeed) * spdMult,
    armor: hero.armor + bonusArmor,
    attackRange: hero.attackRange,
    cdr: Math.min(0.4, hero.cdr + bonusCdr),
    manaRegen: hero.manaRegen + bonusManaRegen,
    hpRegen: bonusHpRegen,
    sightRange: hero.sightRange || resolveHeroConfig(hero.heroId).sightRange,
  };
  engine.scriptRuntime.onGetEffectiveStats(engine, hero, stats);
  return stats;
}

function getHeroMaxItems(hero: HeroEntity): number {
  const ov = MAP_DATA.unitOverrides?.[`hero_${hero.heroId}_${hero.team}_1`];
  const cfg = resolveHeroConfig(hero.heroId);
  const raw = ov?.maxItems ?? cfg?.maxItems ?? MAX_HERO_ITEMS;
  return Math.max(0, Math.min(6, Math.round(raw)));
}

export function isNearShop(engine: EngineInternals, hero: HeroEntity): boolean {
  const fountain = hero.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
  const forge = hero.team === 'blue' ? BLUE_FORGE_POS : RED_FORGE_POS;
  const fountainOv = MAP_DATA.unitOverrides?.[hero.team === 'blue' ? 'fountainblue' : 'fountainred'];
  const forgeOv = MAP_DATA.unitOverrides?.[hero.team === 'blue' ? 'forgeblue' : 'forgered'];
  const fountainRange = fountainOv?.shopInteractRange ?? fountain.shopInteractRange ?? SHOP_INTERACT_RANGE;
  const forgeRange = forgeOv?.shopInteractRange ?? forge.shopInteractRange ?? SHOP_INTERACT_RANGE;
  if (
    (!fountain.deleted && dist(hero.x, hero.y, fountain.x, fountain.y) <= fountainRange) ||
    (!forge.deleted && dist(hero.x, hero.y, forge.x, forge.y) <= forgeRange)
  ) {
    return true;
  }
  return engine.obstacles.some((obs) => {
    if (obs.kind !== 'forgeBuilding') return false;
    if (obs.team && obs.team !== hero.team) return false;
    const teamForgeOv = MAP_DATA.unitOverrides?.[obs.team === 'red' ? 'forgered' : 'forgeblue'];
    const obsRange = obs.shopInteractRange ?? teamForgeOv?.shopInteractRange ?? SHOP_INTERACT_RANGE;
    return dist(hero.x, hero.y, obs.x, obs.y) <= obsRange;
  });
}

export function canUseShop(engine: EngineInternals, hero: HeroEntity): boolean {
  return hero.respawnTimer > 0 || isNearShop(engine, hero);
}

export function buyItem(engine: EngineInternals, hero: HeroEntity, itemId: string): boolean {
  if (!canUseShop(engine, hero)) {
    if (hero.isPlayer) {
      engine.addFloatingText(hero.x, hero.y - 40, 'Return to Forge / Base to buy!', '#fca5a5', 1.0);
    }
    return false;
  }
  const maxItems = getHeroMaxItems(hero);
  if (hero.items.length >= maxItems) {
    if (hero.isPlayer) {
      engine.addFloatingText(
        hero.x,
        hero.y - 40,
        `Inventory full (max ${maxItems} items)!`,
        '#fca5a5',
        1.0
      );
    }
    return false;
  }
  if (hero.items.includes(itemId)) return false;
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item || hero.gold < item.cost) return false;

  hero.gold -= item.cost;
  hero.items.push(item.id);
  if (item.bonusHp) {
    hero.maxHp += item.bonusHp;
    if (hero.respawnTimer <= 0 && hero.hp > 0) {
      hero.hp += item.bonusHp;
    }
  }
  if (hero.isPlayer) sfx.gold();
  engine.addFloatingText(hero.x, hero.y - 40, '+ ' + item.name, '#fde047', 1.05);
  engine.spawnBurst(hero.x, hero.y, '#fbbf24', 10);
  return true;
}

export function sellItem(engine: EngineInternals, hero: HeroEntity, itemId: string): boolean {
  if (!canUseShop(engine, hero)) {
    if (hero.isPlayer) {
      engine.addFloatingText(hero.x, hero.y - 40, 'Return to Forge / Base to sell!', '#fca5a5', 1.0);
    }
    return false;
  }
  const idx = hero.items.indexOf(itemId);
  if (idx === -1) return false;
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return false;

  const refund = Math.floor(item.cost * 0.5);
  hero.items.splice(idx, 1);
  hero.gold += refund;
  if (item.bonusHp) {
    hero.maxHp = Math.max(100, hero.maxHp - item.bonusHp);
    if (hero.respawnTimer <= 0 && hero.hp > 0) {
      hero.hp = Math.min(hero.maxHp, hero.hp);
    }
  }
  if (hero.isPlayer) sfx.gold();
  engine.addFloatingText(hero.x, hero.y - 40, `+${refund}g Sold ${item.name}`, '#fde047', 1.05);
  engine.spawnBurst(hero.x, hero.y, '#fbbf24', 8);
  return true;
}

export function getBuybackCost(engine: EngineInternals, hero: HeroEntity): number {
  const scripted = engine.scriptRuntime.onGetBuybackCost(engine, hero);
  if (scripted !== null) return scripted;
  return Math.round(100 + hero.level * 35 + hero.buybacksUsed * 40);
}

export function respawnHeroAtPosition(
  engine: EngineInternals,
  h: HeroEntity,
  x: number,
  y: number
): void {
  const spawnPos = engine.clampWalkable(x, y, h.radius || HERO_RADIUS);
  h.respawnTimer = 0;
  h.x = spawnPos.x;
  h.y = spawnPos.y;
  h.facing = h.team === 'blue' ? 1 : -1;
  h.headingAngle = h.team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35);
  h.hp = h.maxHp;
  h.mana = h.maxMana;
  h.path = [];
  h.dash = null;
  h.recallTimer = 0;
  h.attackTargetId = null;
  h.attackMoveTarget = null;
  h.attackInPlace = false;
  h.poisonStacks = 0;
  h.poisonTimer = 0;
  h.poisonTickTimer = 0;
  h.stunTimer = 0;
  h.rootTimer = 0;
  h.slowTimer = 0;
  h.hitFlash = 0;
  h.shield = 0;
  h.shieldTimer = 0;
}

export function respawnHeroAtFountain(engine: EngineInternals, h: HeroEntity): void {
  const anchor = getTeamSpawnAnchor(h.team);
  respawnHeroAtPosition(engine, h, anchor.x, anchor.y);
}

export function buybackPlayer(engine: EngineInternals): boolean {
  if (engine.phase !== 'PLAYING') return false;
  const p = engine.getPlayer();
  if (!p || p.respawnTimer <= 0) return false;
  const scripted = engine.scriptRuntime.onBuyback(engine, p);
  if (scripted !== null) return scripted;

  const cost = getBuybackCost(engine, p);
  if (p.gold < cost) return false;
  p.gold -= cost;
  p.buybacksUsed += 1;
  respawnHeroAtFountain(engine, p);
  sfx.levelUp();
  engine.spawnBurst(p.x, p.y, '#fde047', 18);
  engine.addFloatingText(p.x, p.y - 44, `BUYBACK (-${cost}g)!`, '#fde047', 1.15);
  engine.addKillFeed(`${HERO_CONFIGS[p.heroId].name} bought back into battle!`);
  return true;
}

export function unitsInRadius(
  engine: EngineInternals,
  x: number,
  y: number,
  r: number,
  friendlyTeam?: Team
): CombatEntity[] {
  const out: CombatEntity[] = [];
  const consider = (e: CombatEntity) => {
    if (e.hp <= 0 || ('hidden' in e && e.hidden)) return;
    if (friendlyTeam && e.team === friendlyTeam) return;
    const reach = r + (e.radius || 16);
    const dx = e.x - x;
    const dy = e.y - y;
    if (dx * dx + dy * dy <= reach * reach) out.push(e);
  };
  for (const e of engine.heroes) consider(e);
  for (const e of engine.minions) consider(e);
  for (const e of engine.creeps) consider(e);
  for (const e of engine.towers) consider(e);
  return out;
}

export function dealDamage(
  engine: EngineInternals,
  src: CombatEntity | { team: Team } | null,
  tgt: CombatEntity,
  amount: number,
  type: 'physical' | 'magic' | 'true'
): void {
  if (tgt.hp <= 0) return;
  if (isHero(tgt) && amount > 0) {
    engine.cancelRecall(tgt, 'Recall Interrupted');
  }
  let dmg = amount;
  if (type === 'physical') {
    const baseArmor = isHero(tgt) ? getEffectiveStats(engine, tgt).armor : tgt.armor || 0;
    const effectiveArmor = Math.max(
      0,
      engine.scriptRuntime.onModifyArmor(engine, tgt, baseArmor, type)
    );
    dmg = amount * (100 / (100 + effectiveArmor));
  }
  if (isHero(tgt) && tgt.shield > 0) {
    const absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    dmg -= absorbed;
  }

  const actualDmg = Math.min(tgt.hp, dmg);
  tgt.hp = Math.max(0, tgt.hp - dmg);
  tgt.hitFlash = 0.15;

  if (
    isHero(tgt) &&
    tgt.isPlayer &&
    src &&
    'id' in src &&
    src.team !== tgt.team &&
    (!tgt.attackTargetId || !engine.hasLivingEnemyTarget(tgt))
  ) {
    tgt.attackTargetId = src.id;
  }

  if (src && 'heroId' in src && isTower(tgt)) {
    src.towerDamage += actualDmg;
  }

  engine.scriptRuntime.onUnitDamaged(engine, src, tgt, amount, type, actualDmg);

  engine.addFloatingText(
    tgt.x,
    tgt.y - 30,
    Math.max(1, Math.round(dmg)).toString(),
    type === 'magic' ? '#c084fc' : type === 'true' ? '#f87171' : '#fff',
    0.9
  );

  if (tgt.hp <= 0) {
    onUnitDeath(engine, tgt, src);
    if (src && 'heroId' in src && src.isPlayer && tgt.team !== src.team) {
      const stats = getEffectiveStats(engine, src);
      const nextTarget = engine.findLowestHpEnemy(src, stats.attackRange + 160, true, true);
      src.attackTargetId = nextTarget?.id ?? null;
      src.attackInPlace = true;
    }
  }
}

export function applySlow(t: CombatEntity, amt: number, dur: number): void {
  if (isTower(t)) return;
  t.slowTimer = Math.max(t.slowTimer || 0, dur);
  t.slowFactor = Math.max(t.slowFactor || 0, amt);
}

export function applyRoot(t: CombatEntity, dur: number): void {
  if (isTower(t)) return;
  t.rootTimer = Math.max(t.rootTimer || 0, dur);
}

export function applyStun(engine: EngineInternals, t: CombatEntity, dur: number): void {
  if (isTower(t)) return;
  if (isHero(t)) engine.cancelRecall(t, 'Recall Interrupted');
  t.stunTimer = Math.max(t.stunTimer || 0, dur);
}

export function knockback(
  engine: EngineInternals,
  t: CombatEntity,
  fx: number,
  fy: number,
  power: number
): void {
  if (isTower(t)) return;
  if (isHero(t)) engine.cancelRecall(t, 'Recall Interrupted');
  const dx = t.x - fx;
  const dy = t.y - fy;
  const d = Math.hypot(dx, dy) || 1;
  t.x += (dx / d) * power * 0.4;
  t.y += (dy / d) * power * 0.4;
}

export function onUnitDeath(
  engine: EngineInternals,
  unit: CombatEntity,
  killer: CombatEntity | { team: Team } | null
): void {
  if (isHero(unit)) {
    unit.poisonStacks = 0;
    unit.poisonTimer = 0;
    unit.poisonTickTimer = 0;
    unit.slowTimer = 0;
    unit.rootTimer = 0;
    unit.stunTimer = 0;
    unit.hitFlash = 0;
    unit.shield = 0;
    unit.shieldTimer = 0;
    unit.recallTimer = 0;
    unit.dash = null;
    unit.path = [];
    unit.attackTargetId = null;
    unit.attackMoveTarget = null;
    unit.attackInPlace = false;
  }

  const scriptOutcome = engine.scriptRuntime.onUnitDeath(engine, unit, killer);

  if (!scriptOutcome.handled) {
    if (isCreep(unit)) {
      unit.respawnTimer = unit.respawnDuration;
      unit.aggroTargetId = null;
      unit.poisonStacks = 0;
      unit.poisonTimer = 0;
      engine.spawnBurst(unit.x, unit.y, '#94a3b8', 12);
    } else if (isHero(unit)) {
      unit.deaths++;
      const heroOv = MAP_DATA.unitOverrides?.[`hero_${unit.heroId}_${unit.team}_1`];
      const heroCfg = HERO_CONFIGS[unit.heroId];
      const respawnScale = heroOv?.respawnTimeScale ?? heroCfg?.respawnTimeScale ?? 1;
      unit.respawnTimer = 5 * Math.max(0.1, respawnScale);
      engine.spawnBurst(unit.x, unit.y, '#ef4444', 20);
      if (unit.isPlayer) sfx.impact();
    } else {
      engine.spawnBurst(unit.x, unit.y, '#fbbf24', 6);
    }
  }

  if (!scriptOutcome.skipDefault && !isCreep(unit)) {
    engine.dispatchActionTrigger('unit_destroyed', {
      unit,
      killer,
      team: unit.team,
    });
  }
}

export function performAutoAttack(
  engine: EngineInternals,
  src: HeroEntity,
  tgt: CombatEntity,
  st: EffectiveStats
): void {
  engine.cancelRecall(src);
  src.attackCooldown = 1 / st.attackSpeed;
  src.attackAnimTimer = 0.3;
  src.attackAngle = Math.atan2(tgt.y - src.y, tgt.x - src.x);
  if (Math.abs(tgt.x - src.x) > 1) src.facing = tgt.x >= src.x ? 1 : -1;

  if (engine.scriptRuntime.onAutoAttack(engine, src, tgt, st, false)) {
    return;
  }

  const isMelee = resolveHeroConfig(src.heroId).rangeType === 'Melee';
  if (isMelee) {
    dealDamage(engine, src, tgt, st.ad, 'physical');
    engine.slashes.push({
      x: src.x,
      y: src.y,
      angle: src.attackAngle,
      radius: st.attackRange + 8,
      color: '#fde047',
      life: 0.16,
      maxLife: 0.16,
    });
    engine.spawnBurst(tgt.x, tgt.y, '#fef08a', 4);
    if (src.isPlayer) sfx.melee();
  } else {
    engine.projectiles.push({
      type: 'arrow',
      x: src.x + Math.cos(src.attackAngle) * 14,
      y: src.y + Math.sin(src.attackAngle) * 14,
      tx: tgt.x,
      ty: tgt.y,
      tgtId: tgt.id,
      srcId: src.id,
      dmg: st.ad,
      speed: 720,
      team: src.team,
      radius: 8,
      life: 1.4,
    });
    if (src.isPlayer) sfx.bow();
  }
}

export function performAttackInPlace(
  engine: EngineInternals,
  src: HeroEntity,
  st: EffectiveStats
): void {
  engine.cancelRecall(src);
  src.attackCooldown = 1 / st.attackSpeed;
  src.attackAnimTimer = 0.3;
  src.attackAngle = src.headingAngle;

  if (engine.scriptRuntime.onAutoAttack(engine, src, null, st, true)) {
    return;
  }

  if (resolveHeroConfig(src.heroId).rangeType === 'Melee') {
    engine.slashes.push({
      x: src.x,
      y: src.y,
      angle: src.attackAngle,
      radius: st.attackRange + 8,
      color: '#fde047',
      life: 0.16,
      maxLife: 0.16,
    });
    if (src.isPlayer) sfx.melee();
    return;
  }

  const dx = Math.cos(src.headingAngle);
  const dy = Math.sin(src.headingAngle);
  engine.projectiles.push({
    type: 'arrow',
    x: src.x + dx * 14,
    y: src.y + dy * 14,
    dx,
    dy,
    srcId: src.id,
    dmg: st.ad,
    speed: 720,
    team: src.team,
    radius: 8,
    life: 1.4,
  });
  if (src.isPlayer) sfx.bow();
}

export function levelUpHero(engine: EngineInternals, h: HeroEntity): void {
  h.xp -= h.xpToNext;
  h.level++;
  h.xpToNext = Math.round(h.xpToNext * 1.25);
  const cfg = resolveHeroConfig(h.heroId);
  h.maxHp *= 1.05;
  h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.1);
  h.maxMana += cfg.manaPerLevel;
  h.mana = h.maxMana;
  h.ad += cfg.adPerLevel;
  if (h.isPlayer) {
    sfx.levelUp();
    engine.addFloatingText(h.x, h.y - 50, 'LEVEL UP!', '#fde047', 1.2);
  }
}
