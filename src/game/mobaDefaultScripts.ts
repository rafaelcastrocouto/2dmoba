export const MOBA_RULES_SCRIPT = `// MOBA Arena Rules Script (editable in Script Mode)
// Controls fountain healing, recall, legacy passive gold, tower targeting, jungle buffs, bounties, and buyback.

function getTeamTower(api, team) {
  return api.towers.find((t) => t.team === team && t.hp > 0) || null;
}

export function onUpdate(api, dt) {
  if (!api.map.actions) {
    const engine = api.engine;
    engine.passiveGoldTimer += dt;
    if (engine.passiveGoldTimer >= api.settings.passiveGoldInterval) {
      engine.passiveGoldTimer -= api.settings.passiveGoldInterval;
      if (api.settings.passiveGoldAmount > 0) {
        for (const h of api.heroes) {
          h.gold += api.settings.passiveGoldAmount;
          h.totalGold += api.settings.passiveGoldAmount;
        }
      }
    }
  }
}

export function onHeroUpdate(api, hero, dt) {
  if (hero.recallTimer > 0) {
    hero.recallTimer -= dt;
    if (hero.recallTimer <= 1e-6) {
      hero.recallTimer = 0;
      const anchor = api.getTeamSpawnAnchor(hero.team);
      const dest = api.clampWalkable(anchor.x, anchor.y, hero.radius || 20);
      hero.x = dest.x;
      hero.y = dest.y;
      api.spawnBurst(hero.x, hero.y, '#93c5fd', 12);
    }
  }

  const fountain = hero.team === 'blue' ? api.world.blueFountain : api.world.redFountain;
  if (fountain && !fountain.deleted && api.dist(hero.x, hero.y, fountain.x, fountain.y) <= fountain.radius) {
    hero.hp = Math.min(hero.maxHp, hero.hp + 60 * fountain.healingMultiplier * dt);
    hero.mana = Math.min(hero.maxMana, hero.mana + 30 * fountain.healingMultiplier * dt);
  }
}

export function onTowerSelectTarget(api, tower) {
  let target = null;
  if (tower.targetId) {
    const existing = api.findById(tower.targetId);
    if (
      existing &&
      existing.hp > 0 &&
      existing.team !== tower.team &&
      api.dist(tower.x, tower.y, existing.x, existing.y) <= tower.range
    ) {
      target = existing;
    }
  }
  if (!target) {
    let bestD = tower.range;
    for (const m of api.minions) {
      if (m.hp <= 0 || m.team === tower.team) continue;
      const d = api.dist(tower.x, tower.y, m.x, m.y);
      if (d < bestD) {
        bestD = d;
        target = m;
      }
    }
  }
  if (!target) {
    for (const h of api.heroes) {
      if (h.hp <= 0 || h.team === tower.team) continue;
      const d = api.dist(tower.x, tower.y, h.x, h.y);
      if (d < tower.range) {
        target = h;
        break;
      }
    }
  }
  return target;
}

export function onCreepAttack(api, creep, tgt) {
  if (creep.kind === 'snake' && !api.isTower(tgt)) {
    tgt.poisonStacks = Math.min(4, (tgt.poisonStacks || 0) + 1);
    tgt.poisonTimer = 2.5;
  }
}

export function onUnitDamaged(api, src, tgt) {
  if (api.isCreep(tgt) && src && 'heroId' in src) {
    tgt.aggroTargetId = src.id;
    for (const ally of api.creeps) {
      if (ally.hp > 0 && !ally.aggroTargetId && api.dist(ally.x, ally.y, tgt.x, tgt.y) < 180) {
        ally.aggroTargetId = src.id;
      }
    }
  }
}

export function onUnitDeath(api, unit, killer) {
  if (api.isCreep(unit)) {
    unit.respawnTimer = unit.respawnDuration;
    unit.aggroTargetId = null;
    unit.poisonStacks = 0;
    unit.poisonTimer = 0;

    const killerHero =
      killer && 'heroId' in killer
        ? killer
        : api.heroes.find((h) => h.hp > 0 && api.dist(h.x, h.y, unit.x, unit.y) < 320) || null;

    if (killerHero) {
      killerHero.cs++;
      killerHero.gold += unit.goldReward;
      killerHero.totalGold += unit.goldReward;
      killerHero.xp += unit.xpReward;
      if (killerHero.isPlayer) api.sfx.gold();

      if (unit.kind === 'wolf') {
        killerHero.buffSpeedTimer = Math.max(killerHero.buffSpeedTimer, 6);
        killerHero.buffSpeedFactor = Math.max(killerHero.buffSpeedFactor, 0.18);
        api.addFloatingText(killerHero.x, killerHero.y - 42, 'Wolf Swiftness!', '#cbd5e1', 1.0);
      } else if (unit.kind === 'snake') {
        killerHero.mana = Math.min(killerHero.maxMana, killerHero.mana + 45);
        api.addFloatingText(killerHero.x, killerHero.y - 42, '+45 MP', '#4ade80', 1.0);
      } else if (unit.kind === 'lion') {
        killerHero.hp = Math.min(killerHero.maxHp, killerHero.hp + 120);
        killerHero.jungleBuffTimer = 20;
        killerHero.jungleBuffAd = 15;
        killerHero.jungleBuffArmor = 10;
        api.addFloatingText(killerHero.x, killerHero.y - 44, 'Nemean Might!', '#fbbf24', 1.15);
        api.addKillFeed(api.heroConfigs[killerHero.heroId].name + ' slayed the Nemean Lion!');
      }
    }
    api.spawnBurst(unit.x, unit.y, unit.kind === 'lion' ? '#fbbf24' : '#94a3b8', 12);
    return { skipDefault: true };
  }

  if (api.isMinion(unit)) {
    if (unit.isSummon) {
      api.spawnBurst(unit.x, unit.y, '#a855f7', 8);
      return { handled: true };
    }
    const killerIsHero = killer && 'heroId' in killer;
    const teamBeneficiary =
      unit.team === 'red'
        ? api.player
        : api.enemy || api.heroes.find((h) => h.team !== unit.team);
    if (killerIsHero && (!teamBeneficiary || killer.team === teamBeneficiary.team)) {
      killer.cs++;
      killer.gold += 25;
      killer.totalGold += 25;
      killer.xp += 35;
      if (killer.isPlayer) api.sfx.gold();
    } else if (teamBeneficiary && api.dist(teamBeneficiary.x, teamBeneficiary.y, unit.x, unit.y) <= 520) {
      teamBeneficiary.gold += 12;
      teamBeneficiary.totalGold += 12;
      teamBeneficiary.xp += 25;
    }
    api.spawnBurst(unit.x, unit.y, '#fbbf24', 6);
    return { handled: true };
  }

  if (api.isHero(unit)) {
    unit.deaths++;
    unit.respawnTimer = (5 + unit.level * 1.5) * api.settings.respawnTimeScale;
    const k =
      (unit.team === 'blue' ? api.enemy : api.player) ||
      api.heroes.find((h) => h.team !== unit.team);
    if (k) {
      k.kills++;
      k.gold += 300;
      k.totalGold += 300;
      k.xp += 150;
      api.addKillFeed(api.heroConfigs[k.heroId].name + ' slayed ' + api.heroConfigs[unit.heroId].name + '!');
      if (k.isPlayer) api.sfx.kill();
    } else {
      api.addKillFeed(api.heroConfigs[unit.heroId].name + ' fell!');
    }
    api.spawnBurst(unit.x, unit.y, '#ef4444', 20);
    if (unit.isPlayer) api.sfx.impact();
    return { handled: true };
  }
}

export function onGetBuybackCost(_api, hero) {
  return Math.round(100 + hero.level * 35 + hero.buybacksUsed * 40);
}

export function onBuyback(api, hero) {
  if (!hero || hero.respawnTimer <= 0) return false;
  const cost = onGetBuybackCost(api, hero);
  if (hero.gold < cost) return false;
  hero.gold -= cost;
  hero.buybacksUsed += 1;
  api.respawnHeroAtFountain(hero);
  api.sfx.levelUp();
  api.spawnBurst(hero.x, hero.y, '#fde047', 18);
  api.addFloatingText(hero.x, hero.y - 44, 'BUYBACK (-' + cost + 'g)!', '#fde047', 1.15);
  api.addKillFeed(api.heroConfigs[hero.heroId].name + ' bought back into battle!');
  return true;
}

export { getTeamTower };
`;

export const MOBA_HEROES_SCRIPT = `// MOBA Hero Kits & Passives Script (editable in Script Mode)
// Implements Heracles, Artemis, Hades, and Dionysus abilities, passives, auto-attacks, and poison DOTs.

function tickPoisonList(api, list, dt, teamCheck) {
  for (const unit of list) {
    if (unit.hp <= 0) continue;
    if (unit.poisonTimer > 0 && unit.poisonStacks > 0) {
      unit.poisonTimer -= dt;
      unit.poisonTickTimer = (unit.poisonTickTimer || 0) + dt;
      if (unit.poisonTickTimer >= 0.5) {
        unit.poisonTickTimer -= 0.5;
        const dionysus =
          api.heroes.find((x) => x.heroId === 'dionysus' && (!teamCheck || x.team !== unit.team)) ||
          null;
        api.dealDamage(dionysus, unit, unit.poisonStacks * 2, 'true');
      }
      if (unit.poisonTimer <= 0) unit.poisonStacks = 0;
    }
  }
}

function explodeGrape(api, p, tx, ty, src) {
  const targets = api.unitsInRadius(tx, ty, 80, p.team);
  for (const t of targets) {
    api.dealDamage(src, t, p.dmg, 'magic');
    api.applySlow(t, 0.25, 2);
    if (!api.isTower(t)) {
      t.poisonStacks = Math.min(8, (t.poisonStacks || 0) + 1);
      t.poisonTimer = 3;
    }
  }
  api.spawnBurst(tx, ty, '#e67e22', 14);
}

export function onUpdate(api, dt) {
  tickPoisonList(api, api.creeps, dt, false);
  tickPoisonList(api, api.heroes, dt, true);
  tickPoisonList(api, api.minions, dt, true);
}

export function onGetEffectiveStats(_api, hero, stats) {
  if (hero.heroId === 'artemis' && hero.passiveStacks > 0) {
    stats.attackSpeed += hero.attackSpeed * (hero.passiveStacks * 0.08);
    stats.moveSpeed *= 1 + hero.passiveStacks * 0.05;
  }
}

export function onUnitDeath(api, unit) {
  for (const h of api.heroes) {
    if (
      h.hp > 0 &&
      h.heroId === 'hades' &&
      unit.team !== h.team &&
      api.dist(h.x, h.y, unit.x, unit.y) <= 420
    ) {
      if (api.isMinion(unit) || api.isCreep(unit)) {
        h.hp = Math.min(h.maxHp, h.hp + 8);
        h.mana = Math.min(h.maxMana, h.mana + 3);
      } else if (api.isHero(unit)) {
        h.hp = Math.min(h.maxHp, h.hp + 25);
        h.mana = Math.min(h.maxMana, h.mana + 8);
      }
      h.voidStacks = (h.voidStacks || 0) + 1;
    }
  }
}

export function onAutoAttack(api, src, tgt, st, isAttackInPlace) {
  const isMelee = api.heroConfigs[src.heroId].rangeType === 'Melee';
  if (isAttackInPlace) {
    if (isMelee) {
      api.slashes.push({
        x: src.x,
        y: src.y,
        angle: src.attackAngle,
        radius: st.attackRange + 8,
        color: '#fde047',
        life: 0.16,
        maxLife: 0.16,
      });
      if (src.isPlayer) api.sfx.melee();
      return true;
    }
    const type =
      src.heroId === 'dionysus' ? 'grape_auto' : src.heroId === 'hades' ? 'orbPurple' : 'arrow';
    const dx = Math.cos(src.headingAngle);
    const dy = Math.sin(src.headingAngle);
    api.projectiles.push({
      type,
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
    if (src.isPlayer) {
      if (src.heroId === 'artemis') api.sfx.bow();
      else api.sfx.spellBolt();
    }
    return true;
  }

  if (!tgt) return false;

  if (isMelee) {
    api.dealDamage(src, tgt, st.ad, 'physical');
    api.slashes.push({
      x: src.x,
      y: src.y,
      angle: src.attackAngle,
      radius: st.attackRange + 8,
      color: '#fde047',
      life: 0.16,
      maxLife: 0.16,
    });
    api.spawnBurst(tgt.x, tgt.y, '#fef08a', 4);
    if (src.isPlayer) api.sfx.melee();

    if (src.heroId === 'heracles') {
      src.autoCounter = (src.autoCounter || 0) + 1;
      if (src.autoCounter % 3 === 0) {
        api.dealDamage(src, tgt, st.ad * 0.45, 'physical');
        const healAmt = Math.round(st.ad * 0.25);
        src.hp = Math.min(src.maxHp, src.hp + healAmt);
        api.addFloatingText(src.x, src.y - 40, '+' + healAmt + ' HP', '#34d399', 2.7);
      }
    }
    return true;
  }

  const projType =
    src.heroId === 'dionysus' ? 'grape_auto' : src.heroId === 'hades' ? 'orbPurple' : 'arrow';
  api.projectiles.push({
    type: projType,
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
  if (src.isPlayer) {
    if (src.heroId === 'artemis') api.sfx.bow();
    else api.sfx.spellBolt();
  }
  return true;
}

export function onProjectileHit(api, p, tgt, srcEntity, impactPoint) {
  if (!tgt && impactPoint) {
    if (p.type === 'grape') {
      explodeGrape(api, p, impactPoint.x, impactPoint.y, srcEntity);
      return true;
    }
    return false;
  }
  if (!tgt) return false;

  if (p.type === 'grape') {
    explodeGrape(api, p, tgt.x, tgt.y, srcEntity);
    return true;
  }
  if (p.type === 'grape_auto') {
    api.dealDamage(srcEntity, tgt, p.dmg, 'physical');
    api.spawnBurst(tgt.x, tgt.y, '#a855f7', 5);
    if (!api.isTower(tgt)) {
      const stacksToAdd =
        srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0 ? 2 : 1;
      tgt.poisonStacks = Math.min(8, (tgt.poisonStacks || 0) + stacksToAdd);
      tgt.poisonTimer = 3;
    }
    if (srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0) {
      srcEntity.wineCharges--;
      srcEntity.hp = Math.min(srcEntity.maxHp, srcEntity.hp + 15);
      api.addFloatingText(srcEntity.x, srcEntity.y - 36, '+15 HP', '#34d399', 2.55);
    }
    return true;
  }
  if (p.type === 'soulbolt') {
    api.dealDamage(srcEntity, tgt, p.dmg, 'magic');
    api.applyStun(tgt, 0.8);
    return true;
  }
  if (p.type === 'moonshot' || p.type === 'arrow') {
    api.dealDamage(srcEntity, tgt, p.dmg, 'physical');
    if (srcEntity && 'heroId' in srcEntity && srcEntity.heroId === 'artemis' && api.isHero(tgt)) {
      srcEntity.passiveStacks = Math.min(5, (srcEntity.passiveStacks || 0) + 1);
      srcEntity.passiveTimer = 5.0;
    }
    return true;
  }
  return false;
}

export function onCastAbility(api, hero, key, wx, wy, st) {
  const ab = api.heroConfigs[hero.heroId]?.abilities[key];
  if (!ab) return false;

  const dirX = wx - hero.x;
  const dirY = wy - hero.y;
  const dLen = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / dLen;
  const dy = dirY / dLen;

  if (hero.heroId === 'heracles') {
    if (key === 'Q') {
      const targets = api.unitsInRadius(hero.x, hero.y, ab.range, hero.team);
      for (const t of targets) {
        api.dealDamage(hero, t, st.ad * 1.3 + 30, 'physical');
        if (!api.isTower(t)) api.knockback(t, hero.x, hero.y, 90);
      }
      api.slashes.push({
        x: hero.x,
        y: hero.y,
        angle: Math.atan2(dy, dx),
        radius: ab.range,
        color: '#f97316',
        life: 0.24,
        maxLife: 0.24,
      });
      api.spawnBurst(hero.x, hero.y, '#e67e22', 14);
      return true;
    }
    if (key === 'W') {
      const dest = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'slam', radius: 95 };
      return true;
    }
    if (key === 'E') {
      hero.shield = 180 + hero.level * 15;
      hero.shieldTimer = 3;
      hero.buffSpeedTimer = 3;
      hero.buffSpeedFactor = 0.3;
      api.spawnBurst(hero.x, hero.y, '#fde047', 12);
      return true;
    }
    if (key === 'R') {
      const dest = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.32, type: 'wrath', radius: 130 };
      return true;
    }
  } else if (hero.heroId === 'artemis') {
    if (key === 'Q') {
      api.projectiles.push({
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
      return true;
    }
    if (key === 'W') {
      const dest = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.2, type: 'dash', radius: 0 };
      api.projectiles.push({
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
      return true;
    }
    if (key === 'E') {
      const t = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      api.traps.push({
        x: t.x,
        y: t.y,
        team: hero.team,
        srcId: hero.id,
        radius: 34,
        life: 12,
        armTime: 0.4,
      });
      return true;
    }
    if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      for (let i = 0; i < 5; i++) {
        api.zones.push({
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
      return true;
    }
  } else if (hero.heroId === 'hades') {
    if (key === 'Q') {
      api.projectiles.push({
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
      return true;
    }
    if (key === 'W') {
      const dest = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'wraith', radius: 0 };
      api.zones.push({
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
      return true;
    }
    if (key === 'E') {
      api.engine.minions = api.minions.filter(
        (m) => !(m.isSummon && m.summonOwnerId === hero.id)
      );
      const spawnBase = api.clampWalkable(
        hero.x + dx * Math.min(72, dLen),
        hero.y + dy * Math.min(72, dLen)
      );
      for (let i = 0; i < 2; i++) {
        const offsetAngle = Math.atan2(dy, dx) + (i === 0 ? -0.6 : 0.6);
        const pos = api.clampWalkable(
          spawnBase.x + Math.cos(offsetAngle) * 26,
          spawnBase.y + Math.sin(offsetAngle) * 26
        );
        const shade = {
          id: api.nextId('shade'),
          type: 'minion',
          kind: i === 0 ? 'melee' : 'ranged',
          team: hero.team,
          lane: api.resolveNearestLane(pos.x, pos.y),
          x: pos.x,
          y: pos.y,
          radius: 12,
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
        api.assignMinionLanePath(shade);
        api.engine.minions.push(shade);
        api.spawnBurst(pos.x, pos.y, '#a855f7', 10);
      }
      api.addFloatingText(hero.x, hero.y - 42, 'Raise Shades!', '#c084fc', 1.0);
      return true;
    }
    if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      api.zones.push({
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
      return true;
    }
  } else if (hero.heroId === 'dionysus') {
    if (key === 'Q') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      api.projectiles.push({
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
      return true;
    }
    if (key === 'W') {
      const dest = api.clampWalkable(
        hero.x + dx * Math.min(ab.range, dLen),
        hero.y + dy * Math.min(ab.range, dLen)
      );
      hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.24, type: 'charge', radius: 55 };
      api.zones.push({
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
      return true;
    }
    if (key === 'E') {
      hero.wineCharges = 3;
      hero.buffSpeedTimer = 2;
      hero.buffSpeedFactor = 0.15;
      api.addFloatingText(hero.x, hero.y - 40, 'Wine of Madness!', '#e67e22', 1.0);
      return true;
    }
    if (key === 'R') {
      const cx = hero.x + dx * Math.min(ab.range, dLen);
      const cy = hero.y + dy * Math.min(ab.range, dLen);
      api.zones.push({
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
      return true;
    }
  }
  return false;
}

export function onFinishDash(api, h, d, st) {
  if (d.type === 'slam') {
    const targets = api.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      api.dealDamage(h, t, st.ad * 1.2 + 40, 'physical');
      api.applySlow(t, 0.35, 2);
    }
    api.spawnBurst(h.x, h.y, '#e67e22', 18);
    return true;
  }
  if (d.type === 'wrath') {
    const targets = api.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      api.dealDamage(h, t, st.ad * 1.8 + 60, 'physical');
      api.applyStun(t, 1.1);
    }
    api.spawnBurst(h.x, h.y, '#f1c40f', 24);
    return true;
  }
  if (d.type === 'charge') {
    const targets = api.unitsInRadius(h.x, h.y, d.radius, h.team);
    for (const t of targets) {
      api.dealDamage(h, t, st.ad * 1.0 + 20, 'physical');
    }
    api.spawnBurst(h.x, h.y, '#e67e22', 12);
    return true;
  }
  return false;
}

export function onTryAutoCast(api, h, st) {
  if (h.respawnTimer > 0 || h.stunTimer > 0 || h.dash || h.recallTimer > 0) return true;
  const ab = api.heroConfigs[h.heroId]?.abilities.E;
  if (!ab || h.cooldowns.E > 0 || h.mana < ab.manaCost) return true;

  const fountain = h.team === 'blue' ? api.world.blueFountain : api.world.redFountain;
  if (fountain && !fountain.deleted && api.dist(h.x, h.y, fountain.x, fountain.y) <= fountain.radius + 15) {
    return true;
  }

  let target = null;
  if (h.attackTargetId) {
    const found = api.findById(h.attackTargetId);
    if (found && found.hp > 0 && found.team !== h.team) target = found;
  }

  if (h.heroId === 'heracles') {
    const threat =
      target && api.dist(h.x, h.y, target.x, target.y) <= 260
        ? target
        : api.findNearestEnemy(h, 250, true, false);
    if (threat) api.castAbility(h, 'E', threat.x, threat.y);
    return true;
  }
  if (h.heroId === 'artemis') {
    const prey =
      target && api.dist(h.x, h.y, target.x, target.y) <= ab.range
        ? target
        : api.findNearestEnemy(h, ab.range, false, true);
    if (prey) api.castAbility(h, 'E', prey.x, prey.y);
    return true;
  }
  if (h.heroId === 'hades') {
    const prey =
      target && api.dist(h.x, h.y, target.x, target.y) <= 420
        ? target
        : api.findNearestEnemy(h, 390, true, false);
    if (prey) api.castAbility(h, 'E', prey.x, prey.y);
    return true;
  }
  if (h.heroId === 'dionysus') {
    if (h.wineCharges > 0) return true;
    const prey =
      target && api.dist(h.x, h.y, target.x, target.y) <= st.attackRange + 120
        ? target
        : api.findNearestEnemy(h, st.attackRange + 110, true, true);
    if (prey) api.castAbility(h, 'E', prey.x, prey.y);
    return true;
  }
  return false;
}
`;

export const MOBA_AI_SCRIPT = `// MOBA Bot Decision Script (editable in Script Mode)
// Controls fountain/tower safety checks, retreat thresholds, skill usage, and lane/siege staging.

function hasFriendlyMinionTankingTower(api, hero, tower) {
  if (tower.hp <= 0 || tower.team === hero.team) return false;
  if (tower.targetId === hero.id) return false;
  const friendlyMinionsInRange = api.minions.filter(
    (m) =>
      m.hp > 0 &&
      m.team === hero.team &&
      api.dist(m.x, m.y, tower.x, tower.y) <= tower.range - 12
  );
  if (friendlyMinionsInRange.length === 0) return false;
  if (tower.targetId) {
    const tgt = api.findById(tower.targetId);
    if (tgt && tgt.hp > 0 && tgt.team === hero.team && api.isMinion(tgt)) {
      return true;
    }
    if (tgt && api.isHero(tgt)) return false;
  }
  return true;
}

function isPointInEnemyFountainDanger(api, hero, x, y) {
  const enemyFountain = hero.team === 'blue' ? api.world.redFountain : api.world.blueFountain;
  if (!enemyFountain || enemyFountain.deleted) return false;
  return api.dist(x, y, enemyFountain.x, enemyFountain.y) <= enemyFountain.radius + 115;
}

function isPointInUntankedEnemyTower(api, hero, x, y) {
  for (const t of api.towers) {
    if (t.hp <= 0 || t.team === hero.team) continue;
    if (
      api.dist(x, y, t.x, t.y) <= t.range + 42 &&
      !hasFriendlyMinionTankingTower(api, hero, t)
    ) {
      return true;
    }
  }
  return false;
}

function getSafeStagingOutsidePoint(api, fromX, fromY, safeDist) {
  const redTower = api.world.redTower;
  const redFountain = api.world.redFountain;
  const anchor = !redTower.deleted
    ? redTower
    : !redFountain.deleted
      ? redFountain
      : { x: api.world.width - 240, y: 240 };
  const vx = anchor.x - fromX;
  const vy = anchor.y - fromY;
  const len = Math.hypot(vx, vy) || 1;
  return api.clampWalkable(fromX + (vx / len) * safeDist, fromY + (vy / len) * safeDist);
}

export function onPointUnsafeForAi(api, hero, x, y) {
  return (
    isPointInEnemyFountainDanger(api, hero, x, y) ||
    isPointInUntankedEnemyTower(api, hero, x, y)
  );
}

export function onTickAI(api) {
  const ai = api.enemy;
  if (!ai || ai.hp <= 0 || ai.respawnTimer > 0 || ai.stunTimer > 0) return true;

  const p = api.player;
  const difficulty = api.difficulty;
  const aggroRange = difficulty === 'titan' ? 650 : difficulty === 'champion' ? 480 : 350;
  const skillChance = difficulty === 'titan' ? 0.65 : difficulty === 'champion' ? 0.4 : 0.22;

  const dPlayer = p && p.hp > 0 ? api.dist(ai.x, ai.y, p.x, p.y) : Infinity;
  const st = api.getEffectiveStats(ai);
  const enemyTower = api.towers.find((t) => t.team === 'blue' && t.hp > 0) || null;
  const targetedByEnemyTower = Boolean(enemyTower && enemyTower.targetId === ai.id);

  if (ai.hp < ai.maxHp * 0.24) {
    ai.attackTargetId = null;
    ai.attackMoveTarget = null;
    const rf = api.world.redFountain;
    const retreatHome = !rf.deleted ? { x: rf.x - 40, y: rf.y + 40 } : api.getTeamSpawnAnchor('red');
    if (ai.path.length === 0) api.setHeroPath(ai, retreatHome.x, retreatHome.y);
    return true;
  }

  if (targetedByEnemyTower || onPointUnsafeForAi(api, ai, ai.x, ai.y)) {
    ai.attackTargetId = null;
    ai.attackMoveTarget = null;
    const bf = api.world.blueFountain;
    const bt = api.world.blueTower;
    const inFountainDanger = isPointInEnemyFountainDanger(api, ai, ai.x, ai.y) && !bf.deleted;
    const dangerCenter = inFountainDanger
      ? bf
      : enemyTower || (!bt.deleted ? bt : { x: ai.x, y: ai.y });
    const safeRadius = inFountainDanger
      ? bf.radius + 160
      : (enemyTower ? enemyTower.range : 318) + 100;
    const retreatPt = getSafeStagingOutsidePoint(api, dangerCenter.x, dangerCenter.y, safeRadius);
    if (ai.path.length === 0 || api.dist(ai.x, ai.y, retreatPt.x, retreatPt.y) > 40) {
      api.setHeroPath(ai, retreatPt.x, retreatPt.y);
    }
    return true;
  }

  const playerSafeToEngage =
    Boolean(p) &&
    p.hp > 0 &&
    !isPointInEnemyFountainDanger(api, ai, p.x, p.y) &&
    !isPointInUntankedEnemyTower(api, ai, p.x, p.y);

  if (
    p &&
    p.hp > 0 &&
    dPlayer < api.heroConfigs[ai.heroId].abilities.Q.range + 100 &&
    Math.random() < skillChance
  ) {
    const keys = ['Q', 'W', 'E', 'R'].filter((k) => {
      const ab = api.heroConfigs[ai.heroId].abilities[k];
      if (ai.cooldowns[k] > 0 || ai.mana < ab.manaCost) return false;
      const isGapCloser = k === 'W' || (ai.heroId === 'heracles' && k === 'R');
      if (isGapCloser) {
        const dx = p.x - ai.x;
        const dy = p.y - ai.y;
        const len = Math.hypot(dx, dy) || 1;
        const step = Math.min(ab.range, len);
        const landX = ai.x + (dx / len) * step;
        const landY = ai.y + (dy / len) * step;
        if (onPointUnsafeForAi(api, ai, landX, landY) || !playerSafeToEngage) {
          return false;
        }
      }
      return true;
    });
    if (keys.length > 0) {
      const k = keys[Math.floor(Math.random() * keys.length)];
      api.castAbility(ai, k, p.x, p.y);
      return true;
    }
  }

  if (
    p &&
    p.hp > 0 &&
    dPlayer <= st.attackRange + p.radius + 16 &&
    !isPointInEnemyFountainDanger(api, ai, p.x, p.y) &&
    (playerSafeToEngage || !enemyTower || hasFriendlyMinionTankingTower(api, ai, enemyTower))
  ) {
    ai.attackTargetId = p.id;
    ai.path = [];
    return true;
  }

  const nearUnit = api.findNearestEnemy(ai, st.attackRange + 80, true, false);
  if (nearUnit) {
    const canHitFromSafeSpot =
      api.dist(ai.x, ai.y, nearUnit.x, nearUnit.y) <= st.attackRange + (nearUnit.radius || 0) &&
      (!api.isTower(nearUnit) || hasFriendlyMinionTankingTower(api, ai, nearUnit));
    const targetIsSafe =
      !onPointUnsafeForAi(api, ai, nearUnit.x, nearUnit.y) &&
      (!api.isTower(nearUnit) || hasFriendlyMinionTankingTower(api, ai, nearUnit));

    if (canHitFromSafeSpot || targetIsSafe) {
      ai.attackTargetId = nearUnit.id;
      return true;
    }
  }

  ai.attackTargetId = null;
  const bf = api.world.blueFountain;
  if (
    p &&
    playerSafeToEngage &&
    (dPlayer < aggroRange || (p.hp < p.maxHp * 0.5 && dPlayer < 750))
  ) {
    if (ai.path.length === 0 || Math.random() < 0.2) api.setHeroPath(ai, p.x, p.y);
  } else if (enemyTower) {
    if (hasFriendlyMinionTankingTower(api, ai, enemyTower)) {
      if (ai.path.length === 0 || Math.random() < 0.1) {
        api.setHeroPath(ai, enemyTower.x, enemyTower.y);
      }
    } else {
      const waitPt = getSafeStagingOutsidePoint(
        api,
        enemyTower.x,
        enemyTower.y,
        enemyTower.range + 95
      );
      if (api.dist(ai.x, ai.y, waitPt.x, waitPt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.15)) {
        api.setHeroPath(ai, waitPt.x, waitPt.y);
      }
    }
  } else if (!bf.deleted) {
    const siegePt = getSafeStagingOutsidePoint(api, bf.x, bf.y, bf.radius + 145);
    if (api.dist(ai.x, ai.y, siegePt.x, siegePt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.12)) {
      api.setHeroPath(ai, siegePt.x, siegePt.y);
    }
  } else if (p && p.hp > 0 && playerSafeToEngage) {
    if (ai.path.length === 0 || Math.random() < 0.12) {
      api.setHeroPath(ai, p.x, p.y);
    }
  }
  return true;
}
`;

export const DEFAULT_MOBA_SCRIPTS: Record<string, string> = {
  'moba_rules.js': MOBA_RULES_SCRIPT,
  'moba_heroes.js': MOBA_HEROES_SCRIPT,
  'moba_ai.js': MOBA_AI_SCRIPT,
};

export const STARTER_MAP_SCRIPT_TEMPLATE = `// Custom Map Script — Runs inside this map only!
// Return { skipDefaultUpdate: true } from onUpdate(api, dt) to run completely custom game genres (Chess, Sudoku, Tetris, etc.).

export function onMapStart(api) {
  api.state.score = 0;
}

export function onUpdate(api, dt) {
  // Per-frame logic
}

export function onGroundClick(api, wx, wy, button, isAttackMove) {
  // Return true to override default hero movement/attack click
  return false;
}

export function onKeyDown(api, key, event) {
  // Return true to override default key handling
  return false;
}

export function onRenderWorld(api, ctx, viewW, viewH) {
  // Draw custom board, grid, or entities in world coordinates (worldToScreen available on api)
}

export function onRenderScreen(api, ctx, canvasW, canvasH) {
  // Draw custom HUD/overlays in screen coordinates
}
`;

export function cloneMapScripts(
  scripts?: Record<string, string>
): Record<string, string> | undefined {
  if (!scripts) return undefined;
  const out: Record<string, string> = {};
  for (const [name, code] of Object.entries(scripts)) {
    const key = name.trim();
    if (key.length > 0 && typeof code === 'string') {
      out[key] = code;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
