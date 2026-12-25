// Журнал операций: единственное место, где меняются касса и остатки магазина.

export const TYPES = {
  supply: { name: 'Поставка', money: -1, stock: 1 },
  sale: { name: 'Продажа', money: 1, stock: -1 },
  rent: { name: 'Аренда', money: -1 },
  expansion: { name: 'Расширение', money: -1 },
  withdraw: { name: 'Изъятие владельцем', money: -1 },
  deposit: { name: 'Вложение владельца', money: 1 },
  transfer_out: { name: 'Перевод из магазина', money: -1 },
  transfer_in: { name: 'Перевод в магазин', money: 1 },
};

export const TYPE_IDS = Object.keys(TYPES);

export function post(state, shop, { type, items = [], amount, auto = false, rules = null, note = null, peer = null }) {
  const kind = TYPES[type];
  const lines = items.map(({ product, qty, price }) => ({ product, qty, price, sum: qty * price }));
  const total = lines.length ? lines.reduce((acc, line) => acc + line.sum, 0) : amount;
  if (!Number.isInteger(total) || total <= 0) throw new Error(`Некорректная сумма операции: ${total}`);

  for (const line of lines) {
    const before = shop.stock[line.product];
    if (!Number.isInteger(line.qty) || line.qty <= 0) throw new Error('Количество должно быть целым и больше нуля');
    line.stockBefore = before;
    line.stockAfter = before + kind.stock * line.qty;
    if (line.stockAfter < 0) throw new Error(`Нельзя продать ${line.qty} шт: на полке ${before}`);
  }

  const op = {
    id: state.nextOp,
    day: state.day,
    shop: shop.id,
    type,
    items: lines,
    money: kind.money * total,
    moneyBefore: shop.cash,
    moneyAfter: shop.cash + kind.money * total,
    auto,
    rules,
    note,
    peer,
  };
  for (const line of lines) shop.stock[line.product] = line.stockAfter;
  shop.cash = op.moneyAfter;
  state.ops.push(op);
  state.nextOp += 1;
  return op;
}

export function emptyTotals() {
  const totals = { count: 0, supplied: {}, sold: {} };
  for (const type of TYPE_IDS) totals[type] = 0;
  return totals;
}

export function addOp(totals, op) {
  totals.count += 1;
  totals[op.type] += Math.abs(op.money);
  if (op.type === 'supply' || op.type === 'sale') {
    const units = op.type === 'supply' ? totals.supplied : totals.sold;
    for (const { product, qty } of op.items) units[product] = (units[product] ?? 0) + qty;
  }
  return totals;
}

export function addTotals(target, source) {
  target.count += source.count;
  for (const type of TYPE_IDS) target[type] += source[type];
  for (const key of ['supplied', 'sold']) {
    for (const [product, qty] of Object.entries(source[key])) target[key][product] = (target[key][product] ?? 0) + qty;
  }
  return target;
}
