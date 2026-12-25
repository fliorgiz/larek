import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, encode } from '../src/domain/codec.js';
import { liveDays } from '../src/domain/day.js';
import { OPS_LIMIT, foldOldDays } from '../src/domain/periods.js';
import { allTime, reconcileAll, report } from '../src/domain/reports.js';
import { networkGame, startBot } from './helpers.js';

test('сохранение туда и обратно даёт то же состояние', () => {
  const state = networkGame();
  assert.deepEqual(decode(encode(state)), state);
});

test('игра после загрузки продолжается так же, как без неё', () => {
  const { state } = startBot(9);
  liveDays(state, 5);
  const loaded = decode(encode(state));
  liveDays(state, 5);
  liveDays(loaded, 5);
  assert.deepEqual(loaded, state);
});

test('чужая версия и битые данные отклоняются', () => {
  assert.throws(() => decode('{"version":99}'), /версия/);
  assert.throws(() => decode('не json'));
});

test('сворачивание периода сохраняет итоги и сверку', () => {
  const { state } = startBot(6);
  liveDays(state, 20);
  const before = allTime(state);
  const recent = report(state, { from: 18, to: 20 });
  const lastDay = state.day;
  assert.ok(foldOldDays(state, 100, 80));
  assert.ok(state.closedDay > 0 && state.closedDay < lastDay);
  assert.ok(state.ops.every((op) => op.day > state.closedDay), 'дни сворачиваются только целиком');
  assert.ok(reconcileAll(state));

  const after = allTime(state);
  assert.deepEqual({ ...after, includesClosed: false }, before);
  assert.ok(after.includesClosed);
  if (state.closedDay < 18) assert.deepEqual(report(state, { from: 18, to: 20 }), recent);
  assert.ok(report(state, { from: 2, to: 20 }).partial, 'неполный период помечен');
  assert.deepEqual(decode(encode(state)), state);
});

test('год игры сетью помещается в localStorage', () => {
  const state = networkGame();
  for (let i = 0; i < 12; i += 1) liveDays(state, 30);
  assert.ok(state.closedDay > 0);
  assert.ok(state.ops.length <= OPS_LIMIT);
  assert.ok(reconcileAll(state));
  const size = encode(state).length;
  assert.ok(size < 2_000_000, `размер ${size}`);
});
