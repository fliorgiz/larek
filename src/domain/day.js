import { STAGES } from './catalog.js';
import { runRules } from './automation.js';
import { serveAll } from './commands.js';
import { learn } from './forecast.js';
import { canExpand } from './growth.js';
import { addOp, emptyTotals, post } from './ledger.js';
import { foldOldDays } from './periods.js';
import { makeQueue } from './world.js';

export function closeDay(state) {
  const couldExpand = canExpand(state);
  const result = { day: state.day, totals: emptyTotals(), auto: [], forecasts: [], refused: 0, missedUnits: 0 };
  const firstOp = state.ops.length;

  for (const shop of state.shops) {
    const served = serveAll(state, shop.id);
    result.refused += served.refused;
    result.missedUnits += served.missedUnits;
    // Аренда обязательна: это единственная операция, которая может увести кассу в минус.
    post(state, shop, { type: 'rent', amount: STAGES[state.stage].rent });
    result.forecasts.push(...learn(state, shop));
    result.auto.push(...runRules(state, shop));
  }
  for (let i = firstOp; i < state.ops.length; i += 1) addOp(result.totals, state.ops[i]);

  state.day += 1;
  for (const shop of state.shops) {
    Object.assign(shop.prices, shop.nextPrices);
    shop.nextPrices = {};
    shop.today = {};
    shop.queue = makeQueue(state, shop);
  }
  result.folded = foldOldDays(state);
  result.debt = state.shops.filter((shop) => shop.cash < 0).map((shop) => shop.id);
  result.expandReady = !couldExpand && canExpand(state);
  return result;
}

// Прожить несколько дней подряд. Останавливаемся, если касса ушла в минус,
// чтобы долг по аренде не рос незаметно для игрока.
export function liveDays(state, count) {
  const summary = {
    from: state.day, days: 0, totals: emptyTotals(), auto: { done: 0, cut: 0, skipped: 0 },
    missedUnits: 0, refused: 0, forecasts: [], debt: [], folded: false, expandReady: false,
  };
  const first = new Map();
  while (summary.days < count) {
    const day = closeDay(state);
    summary.days += 1;
    summary.to = day.day;
    summary.missedUnits += day.missedUnits;
    summary.refused += day.refused;
    summary.folded ||= day.folded;
    summary.expandReady ||= day.expandReady;
    for (const type of Object.keys(summary.totals)) {
      if (typeof summary.totals[type] === 'number') summary.totals[type] += day.totals[type];
    }
    for (const entry of day.auto) summary.auto[entry.status] += 1;
    for (const change of day.forecasts) {
      const key = `${change.shop}:${change.product}`;
      if (!first.has(key)) first.set(key, { ...change });
      first.get(key).after = change.after;
    }
    if (day.debt.length) {
      summary.debt = day.debt;
      break;
    }
  }
  summary.forecasts = [...first.values()]
    .sort((a, b) => Math.abs(b.after / b.before - 1) - Math.abs(a.after / a.before - 1));
  return summary;
}
