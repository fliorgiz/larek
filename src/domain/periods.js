import { addOp } from './ledger.js';

export const OPS_LIMIT = 20000;
export const OPS_KEEP = 15000;

// Закрытие периода: самые старые полные дни сворачиваются во входящие остатки магазинов.
// Обороты по типам и товарам сохраняются в shop.closed, поэтому итоги за всё время не теряются.
export function foldOldDays(state, limit = OPS_LIMIT, keep = OPS_KEEP) {
  if (state.ops.length <= limit) return false;
  let cut = state.ops.length - keep;
  while (cut < state.ops.length && state.ops[cut].day === state.ops[cut - 1].day) cut += 1;
  // Текущий день не сворачиваем никогда.
  while (cut > 0 && state.ops[cut - 1].day >= state.day) cut -= 1;
  if (cut === 0) return false;

  const shops = new Map(state.shops.map((shop) => [shop.id, shop]));
  const folded = state.ops.splice(0, cut);
  for (const op of folded) {
    const shop = shops.get(op.shop);
    addOp(shop.closed, op);
    shop.opening.cash = op.moneyAfter;
    for (const { product, stockAfter } of op.items) shop.opening.stock[product] = stockAfter;
  }
  state.closedDay = folded.at(-1).day;
  return true;
}
