import { num, rub } from '../format.js';
import { MODES, evaluateRule } from '../domain/automation.js';
import { autoCondition, autoResult } from './messages.js';
import { btn, empty, esc, goods, numberField, options } from './dom.js';

const STATUS = { done: ['ok', 'сработало'], cut: ['warn', 'урезано'], skipped: ['bad', 'пропущено'] };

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
  return `<section class="card">
    <h2>Правила автозаказа: ${esc(shop.name)}</h2>
    <p class="hint">Правила проверяются вечером, при закрытии дня, после продаж и аренды. Товар приходит к утру. Если денег на всё не хватает, сначала покупается то, что закончится раньше, а заказ урезается до доступной суммы.</p>
    <div class="bulk">
      ${btn('По прогнозу для всех товаров', 'rules-all', { cls: 'btn--dark', data: { mode: 'smart' } })}
      ${btn('По остатку для всех', 'rules-all', { data: { mode: 'fixed' } })}
      ${btn('Выключить все', 'rules-all', { data: { mode: 'off' } })}
    </div>
    <div class="table-wrap"><table class="table cards">
      <thead><tr><th scope="col">Товар</th><th scope="col">Правило</th><th scope="col">Условие и заказ</th><th scope="col">Прямо сейчас</th></tr></thead>
      <tbody>${Object.entries(shop.rules).map(([id, rule]) => `<tr>
        <th scope="row">${goods(id)}</th>
        <td data-label="Правило"><select id="rm-${id}" aria-label="Правило" data-change="rule-mode" data-product="${id}">${options(Object.entries(MODES), rule.mode)}</select></td>
        <td data-label="Условие и заказ">${params(id, rule)}</td>
        <td data-label="Прямо сейчас">${now(game, shop, id)}</td></tr>`).join('')}</tbody></table></div>
  </section>
  <section class="card">
    <div class="head"><h2>Журнал автоматизации</h2>${many ? `<label class="check"><input type="checkbox" id="auto-all" data-change="auto-all"${filters.autoAll ? ' checked' : ''}> Все магазины</label>` : ''}</div>
    ${shown.length ? `<div class="table-wrap"><table class="table cards">
      <thead><tr><th scope="col">Товар</th><th scope="col">День</th>${many ? '<th scope="col">Магазин</th>' : ''}<th scope="col">Почему</th><th scope="col">Что сделано</th><th scope="col" class="r">Остаток</th><th scope="col" class="r">Касса</th><th scope="col">Операция</th></tr></thead>
      <tbody>${shown.map((e) => `<tr>
        <th scope="row">${goods(e.product)}</th>
        <td data-label="День">${e.day}</td>${many ? `<td data-label="Магазин">${esc(game.shops.find((s) => s.id === e.shop).name)}</td>` : ''}
        <td data-label="Почему">${autoCondition(e)}</td>
        <td data-label="Что сделано"><span class="badge badge--${STATUS[e.status][0]}">${STATUS[e.status][1]}</span> ${autoResult(e)}</td>
        <td data-label="Остаток" class="r">${e.stock} → <b>${e.stockAfter}</b></td>
        <td data-label="Касса" class="r">${num(e.moneyBefore)} → ${rub(e.moneyAfter)}</td>
        <td data-label="Операция">${e.op ? btn(`№${e.op}`, 'op-show', { cls: 'btn--link', data: { op: e.op }, id: `al-${e.id}` }) : '<span class="muted">нет</span>'}</td></tr>`).join('')}</tbody></table></div>
      ${log.length > shown.length ? `<div class="pager">${btn(`Показать ещё (осталось ${num(log.length - shown.length)})`, 'auto-more', { cls: 'btn--small' })}</div>` : ''}`
    : empty('🤖', 'Автоматика ещё не срабатывала', 'Включите правило и закройте день: здесь появится запись, что и почему заказано.')}
  </section>`;
}
