import { STAGES } from '../src/domain/catalog.js';
import { setAllRules } from '../src/domain/automation.js';
import { orderSupply } from '../src/domain/commands.js';
import { closeDay } from '../src/domain/day.js';
import { expand, openShop, stageProgress } from '../src/domain/growth.js';
import { createGame } from '../src/domain/state.js';

// Бот: первая поставка на 2,5 дня, дальше умный автозаказ на всё и расширение при первой возможности.
export function startBot(seed = 7) {
  const state = createGame(seed);
  const shop = state.shops[0];
  const first = Object.fromEntries(Object.entries(shop.forecasts).map(([id, f]) => [id, Math.ceil(f.value * 2.5)]));
  const order = orderSupply(state, 1, first);
  setAllRules(state, 1, { mode: 'smart' });
  return { state, shop, order };
}

export function botDay(state) {
  const day = closeDay(state);
  const progress = stageProgress(state, 1);
  if (progress?.conditions.every((c) => c.done)) {
    expand(state, 1, state.stage === 0 ? 'sign' : 'fridge');
    setAllRules(state, 1, { mode: 'smart' });
  }
  return day;
}

export function playUntilStage(state, stage, limit = 100) {
  while (state.stage < stage && state.day < limit) botDay(state);
  return state.day;
}

// Быстрый путь к сети для тестов, которым не важен баланс.
export function networkGame(seed = 3) {
  const { state } = startBot(seed);
  playUntilStage(state, STAGES.length - 1);
  while (state.shops.length < 3) {
    const district = ['yards', 'office'][state.shops.length - 1];
    const opened = openShop(state, 1, district, 15000);
    if (opened.ok) setAllRules(state, opened.shop.id, { mode: 'smart' });
    else closeDay(state);
  }
  return state;
}
