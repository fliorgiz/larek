import { DAYS, OPS, counted, num, rub, signedRub } from '../format.js';
import { PRODUCT, purchasePrice } from '../domain/catalog.js';
import { quoteSupply } from '../domain/commands.js';
import { targetStock } from '../domain/automation.js';
import { ownerPocket, reconcileAll } from '../domain/reports.js';
import { btn, esc, goods, numberField } from './dom.js';

const frame = (title, body, footer) => `<div class="dlg"><div class="dlg__head"><h2 id="dialog-title">${title}</h2>${btn('✕', 'dialog-close', { cls: 'btn--icon', id: 'dialog-x' }).replace('<button', '<button aria-label="Закрыть"')}</div>
  <div class="dlg__body" data-scroll="dialog">${body}</div><div class="dlg__foot">${footer}</div></div>`;

const cancel = btn('Отмена', 'dialog-close', { id: 'dialog-cancel' });

export function fillByForecast(shop, days) {
  return Object.fromEntries(Object.entries(shop.forecasts).map(([id, f]) => [id, Math.max(0, targetStock(f.value, days) - shop.stock[id])]));
}

function supply({ game, ui, dialog }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const quote = quoteSupply(game, shop.id, dialog.qty);
  const why = quote.shortage ? `Не хватает ${rub(quote.shortage)}. Уменьшите количество: заказ проводится только целиком.` : quote.total ? '' : 'Укажите количество хотя бы одного товара.';
  const body = `<div class="fill"><span>Заполнить по прогнозу на</span>${numberField('fill-days', dialog.days, 'Дней запаса', 'fill-days', {}, true)}<span>дн.</span>${btn('Заполнить', 'fill', { cls: 'btn--small' })}${btn('Очистить', 'fill-clear', { cls: 'btn--small' })}</div>
    <ul class="supply">${Object.keys(shop.stock).map((id) => {
      const price = purchasePrice(game, id);
      const qty = dialog.qty[id] ?? 0;
      return `<li><div>${goods(id)}<small>на полке ${shop.stock[id]}, прогноз ${num(shop.forecasts[id].value)} в день, закупка ${rub(price)}</small></div>
        ${numberField(`sq-${id}`, qty || '', `Заказать: ${PRODUCT[id].name}`, 'supply-qty', { product: id }, true)}
        <b>${rub(qty * price)}</b></li>`;
    }).join('')}</ul>`;
  const foot = `<dl class="totals"><div><dt>Сумма заказа</dt><dd>${rub(quote.total)}</dd></div><div class="${quote.shortage ? 'bad' : ''}"><dt>Касса после</dt><dd>${rub(quote.cashAfter)}</dd></div></dl>
    ${quote.shortage ? `<p class="note note--bad" role="alert">${why} ${btn('Уложиться в кассу', 'fill-fit', { cls: 'btn--link' })}</p>` : ''}
    <div class="dlg__buttons">${cancel}${btn('Принять поставку', 'supply', { cls: 'btn--main', why })}</div>`;
  return frame('Поставщик', body, foot);
}

function money({ game, ui, dialog }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const out = dialog.type === 'withdraw';
  const limit = out ? shop.cash : ownerPocket(game);
  const sum = Number.isNaN(dialog.sum) ? 0 : dialog.sum;
  const after = shop.cash + (out ? -sum : sum);
  const why = !sum ? 'Введите сумму целым числом рублей.' : sum > limit ? (out ? `В кассе только ${rub(limit)}.` : `Вы забрали себе ${rub(limit)}: вложить больше нельзя.`) : '';
  const body = `<p>${out ? 'Деньги уйдут из кассы магазина вам. Это не расход: на результат магазина они не влияют, но закупать товар на них уже нельзя.' : 'Вернуть в кассу часть забранных денег. Это не выручка: на результат магазина не влияет.'}</p>
    <label class="field">Сумма, ₽ (доступно ${rub(limit)})${numberField('money-sum', Number.isNaN(dialog.sum) ? '' : dialog.sum || '', 'Сумма', 'money-sum', {}, true)}</label>
    <div class="chips">${[0.25, 0.5, 1].map((part) => btn(part === 1 ? 'Всё' : `${part * 100} %`, 'money-part', { cls: 'btn--small', data: { part } })).join('')}</div>`;
  const foot = `<dl class="totals"><div><dt>Касса сейчас</dt><dd>${rub(shop.cash)}</dd></div><div><dt>Касса после</dt><dd>${rub(after)}</dd></div></dl>
    ${sum && why ? `<p class="note note--bad" role="alert">${why}</p>` : ''}
    <div class="dlg__buttons">${cancel}${btn(out ? 'Забрать' : 'Вложить', dialog.type, { cls: 'btn--main', why })}</div>`;
  return frame(out ? 'Забрать себе' : 'Вложить обратно', body, foot);
}

function summary({ game, dialog }) {
  const { s } = dialog;
  const t = s.totals;
  const many = game.shops.length > 1;
  const moved = s.forecasts.filter((f) => f.before !== f.after).slice(0, 4);
  const name = (id) => (many ? ` (${esc(game.shops.find((x) => x.id === id).name)})` : '');
  const body = `
    ${s.debt.length ? `<p class="note note--warn"><b>Остановились на дне ${s.to}:</b> касса ушла в минус${many ? ` («${s.debt.map((id) => esc(game.shops.find((x) => x.id === id).name)).join('», «')}»)` : ''}, потому что аренда списывается всегда. Продайте остатки${many ? ', переведите деньги' : ''} или вложите свои.</p>` : ''}
    ${s.expandReady ? '<p class="note note--ok"><b>Условия следующего этапа выполнены.</b> Загляните в «Развитие».</p>' : ''}
    <div class="sum-grid">
      <div><span>Операций</span><b>${num(t.count)}</b></div>
      <div class="in"><span>Выручка</span><b>${rub(t.sale)}</b></div>
      <div class="out"><span>Закупки</span><b>${rub(t.supply)}</b></div>
      <div class="out"><span>Аренда</span><b>${rub(t.rent)}</b></div>
      <div><span>Результат</span><b>${signedRub(t.sale - t.supply - t.rent)}</b></div>
      <div><span>Упущено, шт</span><b>${num(s.missedUnits)}</b></div>
    </div>
    <h3>🤖 Автоматика</h3>
    <p>${s.auto.done + s.auto.cut + s.auto.skipped ? `Правила сработали ${s.auto.done + s.auto.cut} раз${s.auto.cut ? `, из них урезано из-за денег: ${s.auto.cut}` : ''}${s.auto.skipped ? `. Пропущено без денег: ${s.auto.skipped}` : ''}.` : 'Ни одно правило не сработало.'}</p>
    <h3>📈 Прогноз изменился</h3>
    ${moved.length ? `<ul class="moves">${moved.map((f) => `<li>${goods(f.product)}${name(f.shop)}: ${num(f.before)} → <b>${num(f.after)}</b> в день</li>`).join('')}</ul>` : '<p>Прогнозы остались прежними.</p>'}
    <p class="verdict ${reconcileAll(game) ? 'verdict--ok' : 'verdict--bad'}">${reconcileAll(game) ? '✓ Сверка сходится' : '✗ Сверка не сходится'}<small>касса и остатки равны пересчёту по журналу</small></p>`;
  return frame(s.days === 1 ? `Итоги дня ${s.to}` : `Прошло ${counted(s.days, DAYS)}`, body,
    `<div class="dlg__buttons">${btn(`К журналу (${counted(t.count, OPS)})`, 'summary-ops')}${btn('Продолжить', 'dialog-close', { cls: 'btn--main', id: 'dialog-ok' })}</div>`);
}

function confirm({ dialog }) {
  return frame(dialog.title, `<p>${esc(dialog.text)}</p>`, `<div class="dlg__buttons">${cancel}${btn(dialog.yes, dialog.act, { cls: 'btn--danger', data: dialog.data ?? {} })}</div>`);
}

export const dialogView = (app) => ({ supply, withdraw: money, deposit: money, summary, confirm })[app.dialog.type](app);
