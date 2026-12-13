import type { ShopItem } from '../types';
import type { MapData } from './types';

export const DEFAULT_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'hermes_sandals',
    name: 'Sandals of Hermes',
    cost: 220,
    icon: 'icon_boots',
    summary: '+35 Speed · +10% Atk Spd',
    bonusSpeed: 35,
    bonusAs: 0.1,
  },
  {
    id: 'bronze_xiphos',
    name: 'Bronze Xiphos',
    cost: 300,
    icon: 'icon_sword',
    summary: '+24 Atk Dmg · +18% Atk Spd',
    bonusAd: 24,
    bonusAs: 0.18,
  },
  {
    id: 'aegis_plate',
    name: 'Aegis Breastplate',
    cost: 320,
    icon: 'icon_shield',
    summary: '+190 Max HP · +12 Armor',
    bonusHp: 190,
    bonusArmor: 12,
  },
  {
    id: 'apollos_lyre',
    name: "Apollo's Lyre",
    cost: 280,
    icon: 'icon_lyre',
    summary: '+20% Cooldown · +6 MP/s',
    bonusCdr: 0.2,
    bonusManaRegen: 6,
  },
  {
    id: 'poseidons_trident',
    name: "Poseidon's Trident",
    cost: 650,
    icon: 'icon_trident',
    summary: '+38 Atk Dmg · +25% Atk Spd · +20 Spd',
    bonusAd: 38,
    bonusAs: 0.25,
    bonusSpeed: 20,
  },
  {
    id: 'chronos_hourglass',
    name: 'Chronos Hourglass',
    cost: 720,
    icon: 'icon_hourglass',
    summary: '+25% CDR · +150 HP · +10 MP/s',
    bonusCdr: 0.25,
    bonusHp: 150,
    bonusManaRegen: 10,
  },
  {
    id: 'golden_fleece',
    name: 'Golden Fleece',
    cost: 820,
    icon: 'icon_fleece',
    summary: '+360 HP · +24 Armor · +6 HP/s',
    bonusHp: 360,
    bonusArmor: 24,
    bonusHpRegen: 6,
  },
  {
    id: 'zeus_thunderbolt',
    name: 'Zeus Thunderbolt',
    cost: 950,
    icon: 'icon_thunderbolt',
    summary: '+58 Atk Dmg · +30% Atk Spd · +15% CDR',
    bonusAd: 58,
    bonusAs: 0.3,
    bonusCdr: 0.15,
  },
];

export const SHOP_ITEMS: ShopItem[] = DEFAULT_SHOP_ITEMS.map((item) => ({ ...item }));

export function syncShopItemsFromMapData(
  mapData?: Pick<MapData, 'shopItems'> | null
): void {
  const source =
    Array.isArray(mapData?.shopItems) && mapData.shopItems.length > 0
      ? mapData.shopItems
      : DEFAULT_SHOP_ITEMS;
  SHOP_ITEMS.splice(
    0,
    SHOP_ITEMS.length,
    ...source.map((item) => ({ ...item }))
  );
}
