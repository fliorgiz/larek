import { PRODUCT, STAGES } from './catalog.js';

export const ALPHA = 0.3;
export const MIN_FACTOR = 0.2;
export const MAX_FACTOR = 5;
export const HISTORY = 14;

const round2 = (x) => Math.round(x * 100) / 100;

// Начальная оценка: средний спрос по городу для формата магазина.
export const prior = (state, productId) => round2(PRODUCT[productId].base * STAGES[state.stage].flow);

export function nextForecast(current, demand, base) {
  const moved = current + ALPHA * (demand - current);
  return round2(Math.min(base * MAX_FACTOR, Math.max(base * MIN_FACTOR, moved)));
}

// Вызывается только при закрытии дня. Операции журнала здесь не участвуют и не меняются.
export function learn(state, shop) {
  const changes = [];
  for (const [productId, forecast] of Object.entries(shop.forecasts)) {
    const { sold = 0, missed = 0 } = shop.today[productId] ?? {};
    const before = forecast.value;
    forecast.value = nextForecast(before, sold + missed, prior(state, productId));
    forecast.history.push({ day: state.day, sold, missed, before, after: forecast.value });
    if (forecast.history.length > HISTORY) forecast.history.shift();
    changes.push({ shop: shop.id, product: productId, before, after: forecast.value });
  }
  return changes;
}

export function resetForecasts(state, shopId = null) {
  for (const shop of state.shops) {
    if (shopId !== null && shop.id !== shopId) continue;
    for (const productId of Object.keys(shop.forecasts)) {
      shop.forecasts[productId] = { value: prior(state, productId), history: [] };
    }
  }
  const reset = { day: state.day, shop: shopId };
  state.resets.push(reset);
  return { ok: true, reset };
}
