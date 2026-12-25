// Компактное сохранение. Операция хранится массивом [день, магазин, тип, товары или сумма, доп. поля],
// а касса и остатки «до» и «после» восстанавливаются проигрыванием журнала от входящего остатка.
import { PRODUCTS } from './catalog.js';
import { TYPES, TYPE_IDS } from './ledger.js';
import { VERSION } from './state.js';

const INDEX = Object.fromEntries(PRODUCTS.map((p, i) => [p.id, i]));

function packOp(op) {
  const body = op.items.length ? op.items.flatMap((i) => [INDEX[i.product], i.qty, i.price]) : Math.abs(op.money);
  const packed = [op.day, op.shop, TYPE_IDS.indexOf(op.type), body];
  const extra = {};
  if (op.auto) extra.a = 1;
  if (op.rules) extra.r = op.rules;
  if (op.note) extra.n = op.note;
  if (op.peer) extra.p = op.peer;
  if (Object.keys(extra).length) packed.push(extra);
  return packed;
}

export function encode(state) {
  return JSON.stringify({ ...state, ops: state.ops.map(packOp) });
}

export function decode(text) {
  const state = JSON.parse(text);
  if (state?.version !== VERSION) throw new Error(`Неподдерживаемая версия сохранения: ${state?.version}`);
  const running = new Map(state.shops.map((s) => [s.id, { cash: s.opening.cash, stock: { ...s.opening.stock } }]));
  let id = state.nextOp - state.ops.length;
  state.ops = state.ops.map(([day, shop, typeIndex, body, extra = {}]) => {
    const type = TYPE_IDS[typeIndex];
    const kind = TYPES[type];
    const now = running.get(shop);
    const items = [];
    if (Array.isArray(body)) {
      for (let i = 0; i < body.length; i += 3) {
        const product = PRODUCTS[body[i]].id;
        const qty = body[i + 1];
        const price = body[i + 2];
        const stockBefore = now.stock[product];
        now.stock[product] += kind.stock * qty;
        items.push({ product, qty, price, sum: qty * price, stockBefore, stockAfter: now.stock[product] });
      }
    }
    const total = items.length ? items.reduce((acc, item) => acc + item.sum, 0) : body;
    const moneyBefore = now.cash;
    now.cash += kind.money * total;
    const op = {
      id, day, shop, type, items, money: kind.money * total, moneyBefore, moneyAfter: now.cash,
      auto: Boolean(extra.a), rules: extra.r ?? null, note: extra.n ?? null, peer: extra.p ?? null,
    };
    id += 1;
    return op;
  });
  return state;
}
