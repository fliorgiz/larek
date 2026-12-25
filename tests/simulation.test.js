import assert from 'node:assert/strict';
import test from 'node:test';
import { transfer } from '../src/domain/commands.js';
import { closeDay, liveDays } from '../src/domain/day.js';
import { canExpand, expand, openShop } from '../src/domain/growth.js';
import { allTime, filterOps, reconcile, reconcileAll, report, selectionTotals } from '../src/domain/reports.js';
import { createGame } from '../src/domain/state.js';
import { botDay, networkGame, playUntilStage, startBot } from './helpers.js';

test('баланс: умный автозаказ доходит до магазина за 8-15 дней и до сети за 28-45', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { state, order } = startBot(seed);
    assert.ok(order.ok, 'стартовых денег хватает на первую поставку на 2,5 дня');
    const shopDay = playUntilStage(state, 1);
    const networkDay = playUntilStage(state, 2);
    assert.ok(shopDay >= 8 && shopDay <= 15, `магазин на день ${shopDay}`);
    assert.ok(networkDay >= 28 && networkDay <= 45, `сеть на день ${networkDay}`);
    assert.ok(reconcileAll(state));
  }
});

test('сверка сходится каждый день на длинной дистанции', () => {
  const { state } = startBot(11);
  for (let i = 0; i < 60; i += 1) {
    botDay(state);
    assert.ok(reconcileAll(state), `день ${state.day}`);
  }
});

test('сеть из трёх магазинов, 60 дней: сверка сходится, переводы взаимно гасятся', () => {
  const state = networkGame();
  assert.equal(liveDays(state, 10).days, 10);
  assert.ok(transfer(state, 1, 2, 500).ok);
  assert.equal(liveDays(state, 50).days, 50, 'ни один магазин не ушёл в долг');
  assert.equal(state.shops.length, 3);
  assert.ok(reconcileAll(state));
  const r = allTime(state);
  assert.equal(r.transferIn, r.transferOut);
  assert.equal(r.result, r.revenue - r.purchases - r.rent - r.expansion);
  const byShops = state.shops.map((s) => allTime(state, s.id).result).reduce((a, b) => a + b, 0);
  assert.equal(byShops, r.result, 'итог сети равен сумме магазинов');
});

test('сверка ловит внесённое расхождение в кассе, остатках и операции', () => {
  const { state } = startBot(2);
  liveDays(state, 5);
  assert.ok(reconcile(state, 1).ok);

  const wrongCash = structuredClone(state);
  wrongCash.shops[0].cash += 1;
  assert.equal(reconcile(wrongCash, 1).cash.diff, 1);
  assert.equal(reconcile(wrongCash, 1).ok, false);

  const wrongStock = structuredClone(state);
  wrongStock.shops[0].stock.water -= 2;
  assert.equal(reconcile(wrongStock, 1).stock.find((r) => r.product === 'water').diff, -2);

  const wrongOp = structuredClone(state);
  wrongOp.ops[3].money += 10;
  const result = reconcile(wrongOp, 1);
  assert.equal(result.ok, false);
  assert.ok(result.broken.includes(wrongOp.ops[3].id));

  const lostOp = structuredClone(state);
  lostOp.ops.splice(4, 1);
  assert.equal(reconcile(lostOp, 1).ok, false);
});

test('итоги выборки и отчёт за период считаются по одним и тем же операциям', () => {
  const { state } = startBot(4);
  liveDays(state, 7);
  const period = { from: 2, to: 4 };
  const sales = selectionTotals(filterOps(state, { ...period, type: 'sale' }));
  const supplies = selectionTotals(filterOps(state, { ...period, type: 'supply' }));
  const r = report(state, period);
  assert.equal(sales.income, r.revenue);
  assert.equal(supplies.outcome, r.purchases);
  assert.equal(filterOps(state, { q: '№5' })[0].id, 5);
  assert.ok(filterOps(state, { q: 'вода' }).every((op) => op.items.some((i) => i.product === 'water')));
  assert.ok(filterOps(state, { auto: true }).every((op) => op.auto));
  assert.equal(filterOps(state, { q: 'нет такого' }).length, 0);
});

test('этапы: условия, оплата, новые товары, одно улучшение на выбор', () => {
  const { state, shop } = startBot(1);
  assert.equal(expand(state, 1, 'sign').code, 'conditions');
  while (!canExpand(state)) closeDay(state);
  assert.equal(expand(state, 1, 'нет').code, 'perk');
  const { cash } = shop;
  const { op } = expand(state, 1, 'sign');
  assert.equal(op.type, 'expansion');
  assert.equal(shop.cash, cash - 9000);
  assert.equal(Object.keys(shop.stock).length, 12);
  assert.deepEqual(state.perks, ['sign']);
  assert.equal(openShop(state, 1, 'park', 12000).code, 'stage');
});

test('без денег и товара прогон останавливается на первом дне с долгом', () => {
  const state = createGame(1);
  state.shops[0].cash = state.shops[0].opening.cash = 500;
  const summary = liveDays(state, 30);
  assert.equal(summary.days, 2);
  assert.deepEqual(summary.debt, [1]);
});

test('одинаковый сид и действия дают одинаковую игру', () => {
  const play = (seed) => {
    const { state } = startBot(seed);
    liveDays(state, 15);
    return state;
  };
  assert.deepEqual(play(42), play(42));
  assert.notDeepEqual(play(42).ops, play(43).ops);
});
