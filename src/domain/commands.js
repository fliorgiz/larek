// Действия игрока. Каждая команда либо проводится целиком, либо возвращает
// { ok: false, message } и ничего не меняет.
import { rub } from '../format.js';
import { PRODUCT, maxPrice, purchasePrice } from './catalog.js';
import { post } from './ledger.js';
import { getShop } from './state.js';

export const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

export function quoteSupply(state, shopId, quantities) {
  const shop = getShop(state, shopId);
  const items = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([product, qty]) => ({ product, qty, price: purchasePrice(state, product) }));
  const total = items.reduce((acc, item) => acc + item.qty * item.price, 0);
  return { items, total, cashAfter: shop.cash - total, shortage: Math.max(0, total - shop.cash) };
}

export function orderSupply(state, shopId, quantities) {
  const shop = getShop(state, shopId);
  if (Object.entries(quantities).some(([product, qty]) => !(product in shop.stock) || !Number.isInteger(qty) || qty < 0)) {
    return fail('bad_input', 'Количество должно быть целым числом не меньше нуля.');
  }
  const { items, total, shortage } = quoteSupply(state, shopId, quantities);
  if (!items.length) return fail('empty', 'Заказ пустой: укажите количество хотя бы одного товара.');
  if (shortage > 0) {
    return fail('no_money', `Не хватает ${rub(shortage)}: заказ стоит ${rub(total)}, в кассе ${rub(shop.cash)}. Заказ не проведён, деньги и остатки не изменились.`, { shortage });
  }
  return { ok: true, op: post(state, shop, { type: 'supply', items }) };
}

// Строгая продажа: больше остатка продать нельзя.
export function sell(state, shopId, wants) {
  const shop = getShop(state, shopId);
  if (!wants.length) return fail('empty', 'Нечего продавать.');
  for (const { product, qty } of wants) {
    const stock = shop.stock[product] ?? 0;
    if (!Number.isInteger(qty) || qty <= 0) return fail('bad_input', 'Количество должно быть целым числом больше нуля.');
    if (qty > stock) {
      return fail('no_stock', `Нельзя продать ${qty} шт «${PRODUCT[product].name}»: на полке ${stock}.`);
    }
  }
  const items = wants.map(({ product, qty }) => ({ product, qty, price: shop.prices[product] }));
  return { ok: true, op: post(state, shop, { type: 'sale', items }) };
}

// Покупатель берёт то, что есть. Недостающее уходит в упущенный спрос дня.
export function serveCustomer(state, shopId, customerId) {
  const shop = getShop(state, shopId);
  const index = shop.queue.findIndex((c) => c.id === customerId);
  if (index < 0) return fail('no_customer', 'Этого покупателя уже нет в очереди.');
  const [customer] = shop.queue.splice(index, 1);
  const sold = [];
  const missed = [];
  for (const { product, qty } of customer.wants) {
    const take = Math.min(qty, shop.stock[product] ?? 0);
    const day = (shop.today[product] ??= { sold: 0, missed: 0 });
    day.sold += take;
    day.missed += qty - take;
    if (take > 0) sold.push({ product, qty: take });
    if (take < qty) missed.push({ product, qty: qty - take });
  }
  const op = sold.length ? sell(state, shopId, sold).op : null;
  return { ok: true, op, missed, customer };
}

export function serveAll(state, shopId) {
  const shop = getShop(state, shopId);
  const result = { ok: true, ops: 0, refused: 0, revenue: 0, units: 0, missedUnits: 0, cashBefore: shop.cash };
  while (shop.queue.length) {
    const { op, missed } = serveCustomer(state, shopId, shop.queue[0].id);
    if (op) {
      result.ops += 1;
      result.revenue += op.money;
      result.units += op.items.reduce((acc, item) => acc + item.qty, 0);
    } else {
      result.refused += 1;
    }
    result.missedUnits += missed.reduce((acc, item) => acc + item.qty, 0);
  }
  result.cashAfter = shop.cash;
  return result;
}

const badAmount = (amount) => !Number.isInteger(amount) || amount <= 0;

export function withdraw(state, shopId, amount) {
  const shop = getShop(state, shopId);
  if (badAmount(amount)) return fail('bad_input', 'Введите сумму целым числом рублей больше нуля.');
  if (amount > shop.cash) return fail('no_money', `В кассе ${rub(shop.cash)}: забрать ${rub(amount)} нельзя.`);
  return { ok: true, op: post(state, shop, { type: 'withdraw', amount }) };
}

// Владелец возвращает в кассу часть того, что забрал: выход из долга без перезапуска игры.
export function deposit(state, shopId, amount, pocket) {
  const shop = getShop(state, shopId);
  if (badAmount(amount)) return fail('bad_input', 'Введите сумму целым числом рублей больше нуля.');
  if (amount > pocket) return fail('no_money', `Вы забрали себе ${rub(pocket)}: вложить больше нельзя.`);
  return { ok: true, op: post(state, shop, { type: 'deposit', amount }) };
}

export function transfer(state, fromId, toId, amount) {
  if (state.stage < 2) return fail('stage', 'Переводы между магазинами доступны на этапе «Сеть».');
  if (fromId === toId) return fail('bad_input', 'Выберите два разных магазина.');
  if (badAmount(amount)) return fail('bad_input', 'Введите сумму целым числом рублей больше нуля.');
  const from = getShop(state, fromId);
  const to = getShop(state, toId);
  if (amount > from.cash) return fail('no_money', `В кассе «${from.name}» ${rub(from.cash)}: перевести ${rub(amount)} нельзя.`);
  const out = post(state, from, { type: 'transfer_out', amount, peer: toId });
  const into = post(state, to, { type: 'transfer_in', amount, peer: fromId });
  return { ok: true, out, into };
}

// Ценник меняется ночью: сегодняшняя очередь пришла на сегодняшние цены.
export function setPrice(state, shopId, productId, price) {
  const shop = getShop(state, shopId);
  const max = maxPrice(productId);
  if (!Number.isInteger(price) || price < 1 || price > max) {
    return fail('bad_input', `Цена «${PRODUCT[productId].name}»: целое число от 1 до ${max} ₽.`);
  }
  if (price === shop.prices[productId]) delete shop.nextPrices[productId];
  else shop.nextPrices[productId] = price;
  return { ok: true, before: shop.prices[productId], after: price };
}
