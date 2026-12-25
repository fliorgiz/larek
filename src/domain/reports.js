import { PRODUCT } from './catalog.js';
import { TYPES, addOp, addTotals, emptyTotals } from './ledger.js';

export function summarize(totals) {
  const expenses = totals.supply + totals.rent + totals.expansion;
  return {
    count: totals.count,
    revenue: totals.sale,
    purchases: totals.supply,
    rent: totals.rent,
    expansion: totals.expansion,
    expenses,
    result: totals.sale - expenses,
    withdrawn: totals.withdraw,
    deposited: totals.deposit,
    transferIn: totals.transfer_in,
    transferOut: totals.transfer_out,
    supplied: totals.supplied,
    sold: totals.sold,
  };
}

// Отчёт за период. Свёрнутые дни входят только целиком, то есть когда период начинается с первого дня.
export function report(state, { shop = null, from = 1, to = state.day } = {}) {
  const totals = emptyTotals();
  const wholeClosed = state.closedDay > 0 && from <= 1 && to >= state.closedDay;
  if (wholeClosed) {
    for (const s of state.shops) if (shop === null || s.id === shop) addTotals(totals, s.closed);
  }
  for (const op of state.ops) {
    if (op.day >= from && op.day <= to && (shop === null || op.shop === shop)) addOp(totals, op);
  }
  return {
    ...summarize(totals),
    includesClosed: wholeClosed,
    partial: state.closedDay > 0 && !wholeClosed && from <= state.closedDay,
  };
}

export const allTime = (state, shop = null) => report(state, { shop });

export function today(state, shop = null) {
  const totals = emptyTotals();
  for (let i = state.ops.length - 1; i >= 0 && state.ops[i].day === state.day; i -= 1) {
    if (shop === null || state.ops[i].shop === shop) addOp(totals, state.ops[i]);
  }
  return summarize(totals);
}

export const ownerPocket = (state) => {
  const { withdrawn, deposited } = allTime(state);
  return withdrawn - deposited;
};

// Сверка: заново складываем журнал от входящего остатка и сравниваем с фактом.
export function reconcile(state, shopId) {
  const shop = state.shops.find((s) => s.id === shopId);
  const totals = emptyTotals();
  const running = { cash: shop.opening.cash, stock: { ...shop.opening.stock } };
  const broken = [];

  for (const op of state.ops) {
    if (op.shop !== shopId) continue;
    addOp(totals, op);
    const kind = TYPES[op.type];
    let ok = op.moneyBefore === running.cash && op.moneyAfter === op.moneyBefore + op.money;
    if (op.items.length) ok &&= op.money === kind.money * op.items.reduce((acc, i) => acc + i.qty * i.price, 0);
    running.cash += op.money;
    for (const item of op.items) {
      ok &&= item.stockBefore === running.stock[item.product];
      running.stock[item.product] += kind.stock * item.qty;
      ok &&= item.stockAfter === running.stock[item.product];
    }
    if (!ok) broken.push(op.id);
  }

  const t = summarize(totals);
  const expectedCash = shop.opening.cash + t.revenue - t.purchases - t.rent - t.expansion
    - t.withdrawn + t.deposited - t.transferOut + t.transferIn;
  const cash = { opening: shop.opening.cash, ...t, expected: expectedCash, actual: shop.cash, diff: shop.cash - expectedCash };
  const stock = Object.keys(shop.stock).map((product) => {
    const opening = shop.opening.stock[product];
    const supplied = t.supplied[product] ?? 0;
    const sold = t.sold[product] ?? 0;
    const expected = opening + supplied - sold;
    return { product, opening, supplied, sold, expected, actual: shop.stock[product], diff: shop.stock[product] - expected };
  });
  return { ok: cash.diff === 0 && broken.length === 0 && stock.every((row) => row.diff === 0), cash, stock, broken };
}

export const reconcileAll = (state) => state.shops.every((shop) => reconcile(state, shop.id).ok);

export function filterOps(state, { q = '', type = '', shop = null, from = 1, to = Infinity, auto = false } = {}) {
  const query = q.trim().toLowerCase().replace(/^[№#]\s*/, '');
  const byId = /^\d+$/.test(query) ? Number(query) : null;
  const products = new Set(Object.values(PRODUCT).filter((p) => p.name.toLowerCase().includes(query)).map((p) => p.id));
  return state.ops.filter((op) => {
    if (type && op.type !== type) return false;
    if (shop !== null && op.shop !== shop) return false;
    if (op.day < from || op.day > to) return false;
    if (auto && !op.auto) return false;
    if (!query) return true;
    return byId !== null ? op.id === byId : op.items.some((item) => products.has(item.product));
  });
}

export function selectionTotals(ops) {
  const totals = { count: ops.length, income: 0, outcome: 0, withdrawn: 0, balance: 0 };
  for (const op of ops) {
    if (op.money > 0) totals.income += op.money;
    else totals.outcome -= op.money;
    if (op.type === 'withdraw') totals.withdrawn -= op.money;
  }
  totals.balance = totals.income - totals.outcome;
  return totals;
}
