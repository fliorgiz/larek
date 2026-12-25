import assert from 'node:assert/strict';
import test from 'node:test';
import { START_CASH } from '../src/domain/catalog.js';
import { deposit, orderSupply, sell, serveCustomer, setPrice, transfer, withdraw } from '../src/domain/commands.js';
import { closeDay } from '../src/domain/day.js';
import { ownerPocket, reconcile, report } from '../src/domain/reports.js';
import { createGame } from '../src/domain/state.js';
import { priceFactor } from '../src/domain/world.js';

test('поставка увеличивает остаток и уменьшает деньги', () => {
  const state = createGame(1);
  const { ok, op } = orderSupply(state, 1, { water: 10, bread: 5 });
  const [shop] = state.shops;
  assert.ok(ok);
  assert.equal(shop.stock.water, 10);
  assert.equal(shop.stock.bread, 5);
  assert.equal(shop.cash, START_CASH - 10 * 20 - 5 * 28);
  assert.equal(op.money, -340);
  assert.deepEqual([op.moneyBefore, op.moneyAfter], [START_CASH, START_CASH - 340]);
  assert.deepEqual(op.items[0], { product: 'water', qty: 10, price: 20, sum: 200, stockBefore: 0, stockAfter: 10 });
});

test('продажа уменьшает остаток и увеличивает деньги', () => {
  const state = createGame(1);
  orderSupply(state, 1, { water: 10 });
  const cash = state.shops[0].cash;
  const { op } = sell(state, 1, [{ product: 'water', qty: 3 }]);
  assert.equal(state.shops[0].stock.water, 7);
  assert.equal(state.shops[0].cash, cash + 135);
  assert.equal(op.money, 135);
});

test('нельзя продать больше остатка, отказ ничего не меняет', () => {
  const state = createGame(1);
  orderSupply(state, 1, { water: 2 });
  const before = structuredClone(state);
  const result = sell(state, 1, [{ product: 'water', qty: 3 }]);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'no_stock');
  assert.deepEqual(state, before);
});

test('покупатель берёт то, что есть, остальное уходит в упущенный спрос', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  orderSupply(state, 1, { water: 1 });
  shop.queue.unshift({ id: 9001, face: 0, wants: [{ product: 'water', qty: 3 }, { product: 'bread', qty: 1 }] });
  const { op, missed } = serveCustomer(state, 1, 9001);
  assert.deepEqual(op.items.map((i) => [i.product, i.qty]), [['water', 1]]);
  assert.deepEqual(missed, [{ product: 'water', qty: 2 }, { product: 'bread', qty: 1 }]);
  assert.deepEqual(shop.today.water, { sold: 1, missed: 2 });

  shop.queue.unshift({ id: 9002, face: 0, wants: [{ product: 'water', qty: 1 }] });
  const count = state.ops.length;
  assert.equal(serveCustomer(state, 1, 9002).op, null);
  assert.equal(state.ops.length, count, 'отказ не создаёт операцию');
});

test('заказ без денег отклоняется целиком и называет, сколько не хватает', () => {
  const state = createGame(1);
  const before = structuredClone(state);
  const result = orderSupply(state, 1, { water: 300 });
  assert.equal(result.code, 'no_money');
  assert.equal(result.shortage, 300 * 20 - START_CASH);
  assert.match(result.message, /Не хватает/);
  assert.deepEqual(state, before);
  assert.equal(orderSupply(state, 1, {}).code, 'empty');
  assert.equal(orderSupply(state, 1, { water: 1.5 }).code, 'bad_input');
  assert.equal(orderSupply(state, 1, { pizza: 1 }).code, 'bad_input', 'товар ещё не открыт');
});

test('изъятие не входит в расходы и не превышает кассу', () => {
  const state = createGame(1);
  assert.equal(withdraw(state, 1, START_CASH + 1).ok, false);
  assert.equal(withdraw(state, 1, 0).ok, false);
  assert.ok(withdraw(state, 1, 1200).ok);
  const r = report(state);
  assert.equal(r.withdrawn, 1200);
  assert.equal(r.expenses, 0);
  assert.equal(r.result, 0);
  assert.equal(state.shops[0].cash, START_CASH - 1200);
  assert.ok(reconcile(state, 1).ok);
});

test('вложить обратно можно не больше, чем забрано', () => {
  const state = createGame(1);
  withdraw(state, 1, 1000);
  assert.equal(deposit(state, 1, 1001, ownerPocket(state)).ok, false);
  assert.ok(deposit(state, 1, 400, ownerPocket(state)).ok);
  assert.equal(ownerPocket(state), 600);
  assert.equal(report(state).revenue, 0, 'вложение это не выручка');
  assert.ok(reconcile(state, 1).ok);
});

test('аренда может увести кассу в минус, после этого заказ и изъятие недоступны', () => {
  const state = createGame(1);
  withdraw(state, 1, START_CASH);
  closeDay(state);
  assert.equal(state.shops[0].cash, -400);
  assert.equal(orderSupply(state, 1, { gum: 1 }).code, 'no_money');
  assert.equal(withdraw(state, 1, 1).code, 'no_money');
});

test('новая цена действует со следующего утра и меняет спрос', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  assert.ok(setPrice(state, 1, 'water', 60).ok);
  assert.equal(shop.prices.water, 45);
  closeDay(state);
  assert.equal(shop.prices.water, 60);
  assert.ok(priceFactor('water', 60) < 1);
  assert.ok(priceFactor('water', 40) > 1);
  assert.equal(setPrice(state, 1, 'water', 0).ok, false);
  assert.equal(setPrice(state, 1, 'water', 99999).ok, false);
});

test('перевод недоступен до этапа сети', () => {
  assert.equal(transfer(createGame(1), 1, 2, 100).code, 'stage');
});
