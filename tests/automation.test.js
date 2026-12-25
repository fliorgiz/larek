import assert from 'node:assert/strict';
import test from 'node:test';
import { runRules, setRule } from '../src/domain/automation.js';
import { orderSupply, sell, withdraw } from '../src/domain/commands.js';
import { reconcile } from '../src/domain/reports.js';
import { createGame } from '../src/domain/state.js';

test('фиксированное правило срабатывает только при остатке не выше порога', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  orderSupply(state, 1, { water: 6 });
  setRule(state, 1, 'water', { mode: 'fixed', threshold: 5, qty: 20 });
  assert.equal(runRules(state, shop).length, 0);
  sell(state, 1, [{ product: 'water', qty: 1 }]);
  const [entry] = runRules(state, shop);
  assert.equal(entry.status, 'done');
  assert.equal(entry.ordered, 20);
  assert.equal(shop.stock.water, 25);
  const op = state.ops.at(-1);
  assert.equal(entry.op, op.id);
  assert.equal(op.auto, true);
  assert.deepEqual(op.rules, { water: 'fixed' });
  assert.equal(entry.moneyBefore - entry.moneyAfter, 20 * 20);
  assert.ok(reconcile(state, 1).ok);
});

test('правило по прогнозу дозаказывает до запаса на K дней', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  shop.forecasts.water.value = 12;
  orderSupply(state, 1, { water: 18 });
  setRule(state, 1, 'water', { mode: 'smart', days: 4 });
  const [entry] = runRules(state, shop);
  assert.equal(entry.threshold, 18);
  assert.equal(entry.ordered, 12 * 4 - 18);
  assert.equal(entry.wantByPrior, 10 * 4 - 18, 'для сравнения считается заказ по начальной оценке');
});

test('при нехватке денег автозаказ урезается, потом пропускается, и это видно в журнале', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  withdraw(state, 1, shop.cash - 100);
  setRule(state, 1, 'water', { mode: 'fixed', threshold: 5, qty: 50 });
  setRule(state, 1, 'chips', { mode: 'fixed', threshold: 5, qty: 10 });
  const entries = runRules(state, shop);
  const byProduct = Object.fromEntries(entries.map((e) => [e.product, e]));
  assert.equal(byProduct.water.status, 'cut');
  assert.equal(byProduct.water.ordered, 5);
  assert.equal(byProduct.chips.status, 'skipped');
  assert.equal(byProduct.chips.op, null);
  assert.equal(shop.cash, 0);
  assert.ok(reconcile(state, 1).ok);
  assert.equal(state.autoLog.length, 2);
});

test('некорректные параметры правила отклоняются', () => {
  const state = createGame(1);
  for (const patch of [{ threshold: -1 }, { qty: 0 }, { days: 1 }, { mode: 'magic' }, { qty: 2.5 }]) {
    assert.equal(setRule(state, 1, 'water', patch).ok, false);
  }
  assert.equal(state.shops[0].rules.water.mode, 'off');
});
