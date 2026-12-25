import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateRule, setRule } from '../src/domain/automation.js';
import { closeDay } from '../src/domain/day.js';
import { HISTORY, learn, nextForecast, prior, resetForecasts } from '../src/domain/forecast.js';
import { createGame } from '../src/domain/state.js';
import { networkGame, startBot } from './helpers.js';

test('формула: прогноз сдвигается на 30 % разницы со спросом дня', () => {
  assert.equal(nextForecast(10, 20, 10), 13);
  assert.equal(nextForecast(10, 10, 10), 10);
  assert.equal(nextForecast(10, 0, 10), 7);
});

test('прогноз не выходит за границы 0,2 и 5 начальных оценок', () => {
  assert.equal(nextForecast(2.1, 0, 10), 2);
  assert.equal(nextForecast(49, 1000, 10), 50);
});

test('спрос дня это проданное плюс упущенное, история ограничена', () => {
  const state = createGame(1);
  const [shop] = state.shops;
  shop.today = { water: { sold: 5, missed: 15 } };
  learn(state, shop);
  assert.equal(shop.forecasts.water.value, 13);
  assert.deepEqual(shop.forecasts.water.history, [{ day: 1, sold: 5, missed: 15, before: 10, after: 13 }]);
  for (let i = 0; i < 30; i += 1) learn(state, shop);
  assert.equal(shop.forecasts.water.history.length, HISTORY);
});

test('обучение меняет будущий заказ, но не проведённые операции', () => {
  const { state, shop } = startBot(5);
  for (let i = 0; i < 6; i += 1) closeDay(state);
  const operations = structuredClone(state.ops);
  setRule(state, 1, 'coffee', { mode: 'smart', days: 3 });
  shop.stock.coffee = 0;
  const before = evaluateRule(state, shop, 'coffee').want;
  shop.today = { coffee: { sold: 40, missed: 20 } };
  learn(state, shop);
  assert.ok(evaluateRule(state, shop, 'coffee').want > before);
  assert.deepEqual(state.ops, operations);
});

test('сброс возвращает начальные значения и не трогает журнал', () => {
  const { state, shop } = startBot(5);
  for (let i = 0; i < 6; i += 1) closeDay(state);
  const operations = structuredClone(state.ops);
  const { cash } = shop;
  assert.notEqual(shop.forecasts.coffee.value, prior(state, 'coffee'));
  resetForecasts(state, 1);
  assert.equal(shop.forecasts.coffee.value, prior(state, 'coffee'));
  assert.deepEqual(shop.forecasts.coffee.history, []);
  assert.deepEqual(state.ops, operations);
  assert.equal(shop.cash, cash);
  assert.deepEqual(state.resets, [{ day: 7, shop: 1 }]);
});

test('магазины в разных районах выучивают разный спрос', () => {
  const state = networkGame();
  for (let i = 0; i < 10; i += 1) closeDay(state);
  const [, yards, office] = state.shops;
  const base = prior(state, 'coffee');
  assert.ok(yards.forecasts.coffee.value < base * 0.8);
  assert.ok(office.forecasts.coffee.value > base * 1.5);
});
