import { num, rub } from '../format.js';
import { MODES, evaluateRule } from '../domain/automation.js';
import { autoCondition, autoResult } from './messages.js';
import { ask, btn, empty, esc, goods, mentorLine, numberField, options, td, th, tip } from './dom.js';

const STATUS = { done: ['ok', 'сработало'], cut: ['warn', 'урезано'], skipped: ['bad', 'пропущено'] };

const TIPS = {
  rule: 'Выключено: заказываете сами. По остатку: когда товара мало, закажет фиксированное количество. По прогнозу: дозакажет до запаса на несколько дней.',
  params: 'Порог: остаток, при котором пора заказывать. У правила «По прогнозу» он считается сам: полтора дня продаж.',
  now: 'Что сделало бы правило, если закрыть день прямо сейчас, до вечерних продаж.',
  why: 'Остаток вечером сравнили с порогом. Если он не больше порога, правило срабатывает.',
  result: 'Сработало: заказано всё, что нужно. Урезано: денег хватило только на часть. Пропущено: денег не хватило даже на одну штуку.',
  stock: 'Сколько было на полке до заказа и сколько стало.',
  cash: 'Сколько денег было в кассе до заказа и сколько осталось.',
  op: 'Номер поставки в журнале операций. Нажмите, чтобы посмотреть её целиком.',
};

function params(id, rule) {
  if (rule.mode === 'fixed') {
    return `<span class="params">остаток не больше ${numberField(`rt-${id}`, rule.threshold, 'Порог остатка', 'rule-threshold', { product: id })} шт: заказать ${numberField(`rq-${id}`, rule.qty, 'Сколько заказать', 'rule-qty', { product: id })} шт</span>`;
  }
  if (rule.mode === 'smart') {
    return `<span class="params">запаса меньше 1,5 дня: пополнить до ${numberField(`rd-${id}`, rule.days, 'Запас в днях', 'rule-days', { product: id })} дн. по прогнозу</span>`;
  }
  return '<span class="muted">товар заказываете вручную</span>';
}

function now(game, shop, id) {
  const c = evaluateRule(game, shop, id);
  if (c.mode === 'off') return `<span class="muted">остаток ${c.stock}</span>`;
  if (c.fires) return `<span class="badge badge--ok">сработает</span> остаток ${c.stock} ≤ ${c.threshold}: закажет ${c.want} шт`;
  return `остаток ${c.stock}, порог ${c.threshold}: вечером заказа не будет`;
}

export function autoView({ game, ui, filters }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const many = game.shops.length > 1;
  const log = game.autoLog.filter((e) => (!many || filters.autoAll || e.shop === shop.id));
  const shown = log.slice(-filters.autoShown).reverse();
  return `${mentorLine('Здесь вы поручаете закупку магазину. Каждый вечер он проверит полки и сам закажет то, что заканчивается.')}
  <section class="card">
    <h2>Правила автозаказа: ${esc(shop.name)} ${ask('как работают правила', 'Правила проверяются при закрытии дня, после продаж и аренды, товар приходит к утру. Если денег на всё не хватает, сначала покупается то, что закончится раньше, а заказ урезается до доступной суммы.')}</h2>
    <div class="bulk">
      ${btn('По прогнозу для всех товаров', 'rules-all', { cls: 'btn--dark', data: { mode: 'smart' }, hint: 'Лучший выбор для начала. Когда запаса меньше чем на 1,5 дня, магазин дозакажет до запаса на 3 дня по прогнозу.' })}
      ${btn('По остатку для всех', 'rules-all', { data: { mode: 'fixed' }, hint: 'Простое правило: когда остаток не больше порога, заказать фиксированное количество. Спрос не учитывает.' })}
      ${btn('Выключить все', 'rules-all', { data: { mode: 'off' }, hint: 'Магазин перестанет заказывать сам: весь товар придётся закупать вручную.' })}
    </div>
    <div class="table-wrap"><table class="table cards">
      <thead><tr><th scope="col">Товар</th>${th('Правило', TIPS.rule)}${th('Условие и заказ', TIPS.params)}${th('Прямо сейчас', TIPS.now)}</tr></thead>
      <tbody>${Object.entries(shop.rules).map(([id, rule]) => `<tr>
        <th scope="row">${goods(id)}</th>
        <td data-label="Правило"${tip(TIPS.rule)}><select id="rm-${id}" aria-label="Правило" data-change="rule-mode" data-product="${id}">${options(Object.entries(MODES), rule.mode)}</select></td>
        ${td('Условие и заказ', TIPS.params, params(id, rule))}
        ${td('Прямо сейчас', TIPS.now, now(game, shop, id))}</tr>`).join('')}</tbody></table></div>
  </section>
  <section class="card">
    <div class="head"><h2>Журнал автоматизации</h2>${many ? `<label class="check"><input type="checkbox" id="auto-all" data-change="auto-all"${filters.autoAll ? ' checked' : ''}> Все магазины</label>` : ''}</div>
    ${shown.length ? `<div class="table-wrap"><table class="table cards">
      <thead><tr><th scope="col">Товар</th><th scope="col">День</th>${many ? '<th scope="col">Магазин</th>' : ''}${th('Почему', TIPS.why)}${th('Что сделано', TIPS.result)}${th('Остаток', TIPS.stock, 'r')}${th('Касса', TIPS.cash, 'r')}${th('Операция', TIPS.op)}</tr></thead>
      <tbody>${shown.map((e) => `<tr>
        <th scope="row">${goods(e.product)}</th>
        <td data-label="День">${e.day}</td>${many ? `<td data-label="Магазин">${esc(game.shops.find((s) => s.id === e.shop).name)}</td>` : ''}
        ${td('Почему', TIPS.why, autoCondition(e))}
        <td data-label="Что сделано"${tip(TIPS.result)}><span class="badge badge--${STATUS[e.status][0]}">${STATUS[e.status][1]}</span> ${autoResult(e)}</td>
        ${td('Остаток', TIPS.stock, `${e.stock} → <b>${e.stockAfter}</b>`, 'r')}
        ${td('Касса', TIPS.cash, `${num(e.moneyBefore)} → ${rub(e.moneyAfter)}`, 'r')}
        <td data-label="Операция">${e.op ? btn(`№${e.op}`, 'op-show', { cls: 'btn--link', data: { op: e.op }, id: `al-${e.id}` }) : '<span class="muted">нет</span>'}</td></tr>`).join('')}</tbody></table></div>
      ${log.length > shown.length ? `<div class="pager">${btn(`Показать ещё (осталось ${num(log.length - shown.length)})`, 'auto-more', { cls: 'btn--small' })}</div>` : ''}`
    : empty('🤖', 'Автоматика ещё не срабатывала', 'Включите правило и закройте день: здесь появится запись, что и почему заказано.')}
  </section>`;
}
