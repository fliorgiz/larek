import { DISTRICT, START_CASH, productsAt } from './catalog.js';
import { prior } from './forecast.js';
import { makeQueue } from './world.js';
import { emptyTotals } from './ledger.js';

export const VERSION = 1;

export function createGame(seed = 1) {
  const state = {
    version: VERSION,
    seed,
    rng: seed >>> 0,
    day: 1,
    stage: 0,
    perks: [],
    shops: [],
    ops: [],
    nextOp: 1,
    closedDay: 0,
    autoLog: [],
    nextAuto: 1,
    nextCustomer: 1,
    resets: [],
  };
  const shop = addShop(state, 'metro', START_CASH);
  shop.queue = makeQueue(state, shop);
  return state;
}

export function addShop(state, districtId, cash) {
  const shop = {
    id: state.shops.length + 1,
    district: districtId,
    name: DISTRICT[districtId].name,
    openedDay: state.day,
    cash,
    stock: {},
    // Входящий остаток: с него начинается пересчёт по журналу.
    opening: { cash, stock: {} },
    // Обороты свёрнутых (закрытых) дней.
    closed: emptyTotals(),
    prices: {},
    nextPrices: {},
    rules: {},
    forecasts: {},
    queue: [],
    today: {},
  };
  state.shops.push(shop);
  unlockProducts(state, shop);
  return shop;
}

export function unlockProducts(state, shop) {
  for (const p of productsAt(state.stage)) {
    if (p.id in shop.stock) continue;
    shop.stock[p.id] = 0;
    shop.opening.stock[p.id] = 0;
    shop.prices[p.id] = p.price;
    shop.rules[p.id] = { mode: 'off', threshold: 5, qty: 20, days: 3 };
    shop.forecasts[p.id] = { value: prior(state, p.id), history: [] };
  }
}

export function getShop(state, shopId) {
  const shop = state.shops.find((s) => s.id === shopId);
  if (!shop) throw new Error(`Нет магазина ${shopId}`);
  return shop;
}
