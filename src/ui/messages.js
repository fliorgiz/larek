import { OPS, DAYS, counted, num, rub, signedRub } from '../format.js';
import { PRODUCT } from '../domain/catalog.js';
import { TYPES } from '../domain/ledger.js';

export const itemsText = (items) => items.map(({ product, qty }) => `${qty} × ${PRODUCT[product].name}`).join(', ');

const stockText = (op) => op.items.map((i) => `${PRODUCT[i.product].name}: ${i.stockBefore} → ${i.stockAfter}`).join(', ');

export const cashText = (before, after) => `Касса: ${num(before)} → ${rub(after)}`;

export function opText(op) {
  const what = op.items.length ? `: ${itemsText(op.items)}` : '';
  const stock = op.items.length ? ` ${stockText(op)}.` : '';
  return `${TYPES[op.type].name} №${op.id}${what}, ${signedRub(op.money)}.${stock} ${cashText(op.moneyBefore, op.moneyAfter)}.`;
}

export function serveText({ op, missed }) {
  const miss = missed.length ? ` Не хватило: ${itemsText(missed)} (записано в упущенный спрос).` : '';
  if (!op) return `Покупатель ушёл без покупки: нет нужного товара.${miss} Деньги и остатки не изменились.`;
  return opText(op) + miss;
}

export function serveAllText(result) {
  if (!result.ops && !result.refused) return 'Очередь пуста: обслуживать некого.';
  const refused = result.refused ? ` Ушли без покупки: ${result.refused}.` : '';
  const missed = result.missedUnits ? ` Упущено ${result.missedUnits} шт: этого товара не было на полке.` : '';
  return `Обслужена вся очередь: ${counted(result.ops, ['продажа', 'продажи', 'продаж'])}, ${result.units} шт, ${signedRub(result.revenue)}. ${cashText(result.cashBefore, result.cashAfter)}.${refused}${missed}`;
}

export function autoCondition(entry) {
  if (entry.mode === 'fixed') return `остаток ${entry.stock} ≤ порог ${entry.threshold}`;
  return `остаток ${entry.stock} ≤ ${entry.threshold} (прогноз ${num(entry.forecast)} × 1,5 дня)`;
}

export function autoResult(entry) {
  if (entry.status === 'done') return `заказано ${entry.ordered} шт`;
  if (entry.status === 'cut') return `нужно ${entry.want} шт, денег хватило на ${entry.ordered}`;
  return `нужно ${entry.want} шт, денег не хватило даже на одну: заказ пропущен`;
}

export function periodText(summary) {
  const { totals, auto } = summary;
  const orders = auto.done + auto.cut;
  return `Прошло ${counted(summary.days, DAYS)}: создано ${counted(totals.count, OPS)}, выручка ${rub(totals.sale)}, закупки ${rub(totals.supply)}, аренда ${rub(totals.rent)}. Правила автозаказа сработали: ${orders}${auto.skipped ? `, пропущено без денег: ${auto.skipped}` : ''}.`;
}
