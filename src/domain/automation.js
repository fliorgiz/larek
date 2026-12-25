import { purchasePrice } from './catalog.js';
import { prior } from './forecast.js';
import { fail } from './commands.js';
import { post } from './ledger.js';
import { getShop } from './state.js';

export const MODES = { off: 'Выключено', fixed: 'По остатку', smart: 'По прогнозу' };
export const SMART_THRESHOLD_DAYS = 1.5;
export const AUTO_LOG_LIMIT = 1500;

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function setRule(state, shopId, productId, patch) {
  const shop = getShop(state, shopId);
  const rule = { ...shop.rules[productId], ...patch };
  if (!(rule.mode in MODES)) return fail('bad_input', 'Неизвестный вид правила.');
  if (!isInt(rule.threshold, 0, 999)) return fail('bad_input', 'Порог остатка: целое число от 0 до 999.');
  if (!isInt(rule.qty, 1, 999)) return fail('bad_input', 'Размер заказа: целое число от 1 до 999.');
  if (!isInt(rule.days, 2, 10)) return fail('bad_input', 'Запас: целое число дней от 2 до 10.');
  shop.rules[productId] = rule;
  return { ok: true, rule };
}

export function setAllRules(state, shopId, patch) {
  for (const productId of Object.keys(getShop(state, shopId).rules)) {
    const result = setRule(state, shopId, productId, patch);
    if (!result.ok) return result;
  }
  return { ok: true };
}

export const targetStock = (forecast, days) => Math.ceil(forecast * days);

// Что сделало бы правило прямо сейчас. Этой же функцией пользуется интерфейс для подсказок.
export function evaluateRule(state, shop, productId) {
  const rule = shop.rules[productId];
  const stock = shop.stock[productId];
  const forecast = shop.forecasts[productId].value;
  const base = { product: productId, mode: rule.mode, stock, forecast };
  if (rule.mode === 'off') return { ...base, fires: false, threshold: 0, want: 0 };
  if (rule.mode === 'fixed') return { ...base, fires: stock <= rule.threshold, threshold: rule.threshold, want: rule.qty };
  const threshold = Math.ceil(forecast * SMART_THRESHOLD_DAYS);
  const want = Math.max(0, targetStock(forecast, rule.days) - stock);
  const wantByPrior = Math.max(0, targetStock(prior(state, productId), rule.days) - stock);
  return { ...base, fires: stock <= threshold && want > 0, threshold, want, wantByPrior, days: rule.days };
}

// Вечерняя проверка: все сработавшие правила магазина собираются в одну поставку.
export function runRules(state, shop) {
  const due = Object.keys(shop.rules)
    .map((id) => evaluateRule(state, shop, id))
    .filter((check) => check.fires)
    // Если денег на всё не хватит, первым покупаем то, что закончится раньше.
    .sort((a, b) => a.stock / a.forecast - b.stock / b.forecast);

  let cash = shop.cash;
  const items = [];
  const entries = due.map(({ fires, ...check }) => {
    const price = purchasePrice(state, check.product);
    const ordered = Math.min(check.want, Math.max(0, Math.floor(cash / price)));
    const entry = {
      id: state.nextAuto,
      day: state.day,
      shop: shop.id,
      ...check,
      price,
      ordered,
      status: ordered === check.want ? 'done' : ordered > 0 ? 'cut' : 'skipped',
      stockAfter: check.stock + ordered,
      moneyBefore: cash,
      moneyAfter: cash - ordered * price,
      op: null,
    };
    state.nextAuto += 1;
    cash = entry.moneyAfter;
    if (ordered > 0) items.push({ product: check.product, qty: ordered, price });
    return entry;
  });

  if (items.length) {
    const rules = Object.fromEntries(items.map(({ product }) => [product, shop.rules[product].mode]));
    const op = post(state, shop, { type: 'supply', items, auto: true, rules });
    for (const entry of entries) if (entry.ordered > 0) entry.op = op.id;
  }
  state.autoLog.push(...entries);
  if (state.autoLog.length > AUTO_LOG_LIMIT) state.autoLog.splice(0, state.autoLog.length - AUTO_LOG_LIMIT);
  return entries;
}
