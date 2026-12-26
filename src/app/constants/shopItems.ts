import type { ShopItem } from '../types';
import type { MapData } from './types';

/**
 * Empty default — shop items are defined inside each game's JSON file
 * (e.g. `games/moba/moba.json` -> `shopItems`).
 */
export const DEFAULT_SHOP_ITEMS: ShopItem[] = [];

export const SHOP_ITEMS: ShopItem[] = [];

export function syncShopItemsFromGameData(
  gameData?: Pick<MapData, 'shopItems'> | null
): void {
  const source = Array.isArray(gameData?.shopItems) ? gameData.shopItems : DEFAULT_SHOP_ITEMS;
  SHOP_ITEMS.splice(
    0,
    SHOP_ITEMS.length,
    ...source.map((item) => ({ ...item }))
  );
}
