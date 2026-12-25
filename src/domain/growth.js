import { rub } from '../format.js';
import { DISTRICT, MIN_CAPITAL, OPEN_COST, PERKS, STAGES } from './catalog.js';
import { fail } from './commands.js';
import { post } from './ledger.js';
import { allTime } from './reports.js';
import { addShop, getShop, unlockProducts } from './state.js';
import { makeQueue } from './world.js';

// Условия следующего этапа: выручка всей игры и деньги в кассе одного магазина.
export function stageProgress(state, shopId = null) {
  const next = STAGES[state.stage + 1];
  if (!next) return null;
  const revenue = allTime(state).revenue;
  const cash = shopId ? getShop(state, shopId).cash : Math.max(...state.shops.map((s) => s.cash));
  return {
    next,
    conditions: [
      { id: 'revenue', label: 'Выручка за всё время', value: revenue, need: next.revenue, done: revenue >= next.revenue },
      { id: 'cash', label: 'Деньги в кассе на расширение', value: cash, need: next.cost, done: cash >= next.cost },
    ],
  };
}

export const canExpand = (state) => stageProgress(state)?.conditions.every((c) => c.done) ?? false;

export const availablePerks = (state) => PERKS.filter((perk) => !state.perks.includes(perk.id));

export function expand(state, shopId, perkId) {
  const progress = stageProgress(state, shopId);
  if (!progress) return fail('last_stage', 'Это последний этап: теперь можно открывать новые магазины.');
  const missing = progress.conditions.find((c) => !c.done);
  if (missing) return fail('conditions', `Условие не выполнено. ${missing.label}: ${rub(missing.value)} из ${rub(missing.need)}.`);
  if (!availablePerks(state).some((perk) => perk.id === perkId)) return fail('perk', 'Выберите одно улучшение.');
  const { next } = progress;
  const op = post(state, getShop(state, shopId), { type: 'expansion', amount: next.cost, note: `Переход на этап «${next.name}»` });
  state.stage += 1;
  state.perks.push(perkId);
  for (const shop of state.shops) unlockProducts(state, shop);
  return { ok: true, op, stage: next };
}

export function openShop(state, fromId, districtId, capital) {
  if (state.stage < 2) return fail('stage', 'Новые магазины открываются на этапе «Сеть».');
  if (!DISTRICT[districtId] || state.shops.some((s) => s.district === districtId)) {
    return fail('district', 'Выберите свободный район.');
  }
  if (!Number.isInteger(capital) || capital < MIN_CAPITAL) {
    return fail('bad_input', `Стартовый капитал: целое число не меньше ${rub(MIN_CAPITAL)}.`);
  }
  const from = getShop(state, fromId);
  const need = OPEN_COST + capital;
  if (from.cash < need) {
    return fail('no_money', `Не хватает ${rub(need - from.cash)}: нужно ${rub(need)}, в кассе «${from.name}» ${rub(from.cash)}.`);
  }
  const expansion = post(state, from, { type: 'expansion', amount: OPEN_COST, note: `Открытие магазина «${DISTRICT[districtId].name}»` });
  const shop = addShop(state, districtId, 0);
  // Новый магазин работает по правилам автозаказа того, кто его открыл: иначе первые дни он стоит с пустыми полками.
  for (const id of Object.keys(shop.rules)) if (from.rules[id]) shop.rules[id] = { ...from.rules[id] };
  post(state, from, { type: 'transfer_out', amount: capital, peer: shop.id });
  post(state, shop, { type: 'transfer_in', amount: capital, peer: from.id });
  shop.queue = makeQueue(state, shop);
  return { ok: true, shop, expansion };
}
