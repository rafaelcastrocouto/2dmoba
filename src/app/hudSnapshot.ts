import { HudSnapshot } from '../components/GameHud';
import { HERO_CONFIGS } from '../game/constants';
import { MobaEngine } from '../game/engine';
import { UserOptionsPrefs } from '../game/keybindings';
import { sfx } from '../game/sound';
import { HeroStatusBadge, ScriptHudState } from '../game/types';

export function syncAudioPrefs(prefs: UserOptionsPrefs) {
  sfx.muted = prefs.muted;
  sfx.masterVolume = prefs.masterVolume;
  sfx.sfxVolume = prefs.sfxVolume;
  sfx.musicVolume = prefs.musicVolume;
}

export function buildHudSnapshot(engine: MobaEngine): HudSnapshot {
  const rawScriptHud = engine.scriptState?.__hud;
  const scriptHud =
    rawScriptHud && typeof rawScriptHud === 'object'
      ? (rawScriptHud as ScriptHudState)
      : undefined;

  const p = engine.getPlayer();
  if (!p) {
    const heroId = engine.playerHeroId;
    const cfg = HERO_CONFIGS[heroId];
    return {
      phase: engine.phase,
      matchTime: engine.matchTime,
      hasHero: false,
      heroId,
      level: 1,
      gold: scriptHud?.resources?.gold ?? 0,
      totalGold: scriptHud?.resources?.gold ?? 0,
      kills: 0,
      deaths: 0,
      cs: 0,
      towerDamage: 0,
      hp: cfg?.baseHp ?? 100,
      maxHp: cfg?.baseHp ?? 100,
      mana: cfg?.baseMana ?? 0,
      maxMana: cfg?.baseMana ?? 0,
      ad: cfg?.baseAd ?? 0,
      armor: cfg?.armor ?? 0,
      attackSpeed: cfg?.attackSpeed ?? 1,
      items: [],
      cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
      passiveDisplay: '0',
      jungleBuffTimer: 0,
      recallTimer: 0,
      respawnTimer: 0,
      buybackCost: 135,
      nearShop: false,
      canShop: false,
      statuses: [],
      killFeed: engine.killFeed.map((k) => ({ ...k })),
      endTitle: engine.endTitle,
      endReason: engine.endReason,
      scriptHud,
    };
  }
  const st = engine.getEffectiveStats(p);

  let passiveDisplay = '0';
  if (p.heroId === 'artemis') passiveDisplay = `${p.passiveStacks || 0}/5`;
  else if (p.heroId === 'heracles') passiveDisplay = `${(p.autoCounter || 0) % 3}/3`;
  else if (p.heroId === 'dionysus') passiveDisplay = `${p.wineCharges || 0}`;
  else if (p.heroId === 'hades') passiveDisplay = `${p.voidStacks || 0}`;

  const statuses: HeroStatusBadge[] = [];
  if (p.respawnTimer <= 0 && p.hp > 0) {
    if (p.jungleBuffTimer > 0) {
      statuses.push({
        id: 'might',
        label: 'Nemean Might',
        detail: `+${p.jungleBuffAd} AD · +${p.jungleBuffArmor} Armor`,
        icon: 'ui_buff_might',
        kind: 'buff',
        badgeText: `${Math.ceil(p.jungleBuffTimer)}s`,
      });
    }
    if (p.shield > 0 && p.shieldTimer > 0) {
      statuses.push({
        id: 'shield',
        label: "Lion's Hide",
        detail: `${Math.round(p.shield)} Shield`,
        icon: 'ui_buff_shield',
        kind: 'buff',
        badgeText: `${Math.ceil(p.shieldTimer)}s`,
      });
    }
    if (p.buffSpeedTimer > 0) {
      statuses.push({
        id: 'speed',
        label: 'Swiftness',
        detail: `+${Math.round(p.buffSpeedFactor * 100)}% Move Speed`,
        icon: 'ui_buff_speed',
        kind: 'buff',
        badgeText: `${Math.ceil(p.buffSpeedTimer)}s`,
      });
    }
    if (p.heroId === 'artemis' && p.passiveStacks > 0 && p.passiveTimer > 0) {
      statuses.push({
        id: 'hunt_momentum',
        label: 'Hunt Momentum',
        detail: `+${p.passiveStacks * 8}% Atk Spd · +${p.passiveStacks * 5}% Spd`,
        icon: 'ui_buff_stack',
        kind: 'buff',
        badgeText: `x${p.passiveStacks}`,
      });
    }
    if (p.heroId === 'heracles' && p.autoCounter % 3 === 2) {
      statuses.push({
        id: 'twelve_labors',
        label: 'Twelve Labors',
        detail: 'Next club strike deals +45% dmg & heals',
        icon: 'ui_buff_might',
        kind: 'buff',
        badgeText: '3/3',
      });
    }
    if (p.wineCharges > 0) {
      statuses.push({
        id: 'wine',
        label: 'Wine of Madness',
        detail: `${p.wineCharges} empowered poison strikes`,
        icon: 'ui_buff_stack',
        kind: 'buff',
        badgeText: `x${p.wineCharges}`,
      });
    }
    if (p.recallTimer > 0) {
      statuses.push({
        id: 'recall',
        label: 'Base Teleport',
        detail: 'Channeling return to fountain',
        icon: 'ui_icon_recall',
        kind: 'buff',
        badgeText: `${p.recallTimer.toFixed(1)}s`,
      });
    }
    if (p.stunTimer > 0) {
      statuses.push({
        id: 'stun',
        label: 'Stunned',
        detail: 'Cannot move or act',
        icon: 'ui_status_stun',
        kind: 'debuff',
        badgeText: `${p.stunTimer.toFixed(1)}s`,
      });
    }
    if (p.rootTimer > 0) {
      statuses.push({
        id: 'root',
        label: 'Rooted',
        detail: 'Immobilized in place',
        icon: 'ui_status_root',
        kind: 'debuff',
        badgeText: `${p.rootTimer.toFixed(1)}s`,
      });
    }
    if (p.slowTimer > 0) {
      statuses.push({
        id: 'slow',
        label: 'Slowed',
        detail: `-${Math.round(p.slowFactor * 100)}% Move Speed`,
        icon: 'ui_status_slow',
        kind: 'debuff',
        badgeText: `${p.slowTimer.toFixed(1)}s`,
      });
    }
    if (p.poisonStacks > 0 && p.poisonTimer > 0) {
      statuses.push({
        id: 'poison',
        label: 'Intoxicated',
        detail: `${p.poisonStacks} poison stacks`,
        icon: 'ui_status_poison',
        kind: 'debuff',
        badgeText: `x${p.poisonStacks}`,
      });
    }
  }

  return {
    phase: engine.phase,
    matchTime: engine.matchTime,
    hasHero: true,
    heroId: p.heroId,
    level: p.level,
    gold: p.gold,
    totalGold: p.totalGold,
    kills: p.kills,
    deaths: p.deaths,
    cs: p.cs,
    towerDamage: p.towerDamage,
    hp: p.hp,
    maxHp: p.maxHp,
    mana: p.mana,
    maxMana: p.maxMana,
    ad: st.ad,
    armor: st.armor,
    attackSpeed: st.attackSpeed,
    items: [...p.items],
    cooldowns: { ...p.cooldowns },
    passiveDisplay,
    jungleBuffTimer: p.jungleBuffTimer,
    recallTimer: p.recallTimer,
    respawnTimer: p.respawnTimer,
    buybackCost: engine.getBuybackCost(p),
    nearShop: engine.isNearShop(p),
    canShop: engine.canUseShop(p),
    statuses,
    killFeed: engine.killFeed.map((k) => ({ ...k })),
    endTitle: engine.endTitle,
    endReason: engine.endReason,
    scriptHud,
  };
}
