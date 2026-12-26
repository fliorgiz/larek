import { DAYS, OPS, TIMES, counted, num, rub, signedRub } from '../format.js';
import { PERKS, PRODUCT, STAGES, purchasePrice } from '../domain/catalog.js';
import { quoteSupply } from '../domain/commands.js';
import { targetStock } from '../domain/automation.js';
import { ownerPocket, reconcileAll } from '../domain/reports.js';
import { MENTOR, ask, btn, esc, goods, numberField, tipFocus } from './dom.js';
import { STAGE_ICONS } from './header.js';
import { TASKS } from './tutor.js';

const frame = ({ emoji, title, body, foot, plain = false, extra = '' }, guide) => `${extra}<div class="dlg"><div class="dlg__head"><h2 id="dialog-title"><span class="dlg__emoji" aria-hidden="true">${emoji}</span> ${title}</h2>${plain ? '' : btn('✕', 'dialog-close', { cls: 'btn--icon', id: 'dialog-x' }).replace('<button', '<button aria-label="Закрыть"')}</div>
  <div class="dlg__body" data-scroll="dialog">${body}</div>
  ${guide ? `<p class="dlg__coach"><span class="tutor__face" aria-hidden="true">${MENTOR.face}</span><span><b>${MENTOR.name}:</b> ${guide.text}</span></p>` : ''}
  <div class="dlg__foot">${foot}</div></div>`;

const cancel = btn('Отмена', 'dialog-close', { id: 'dialog-cancel' });

export function fillByForecast(shop, days) {
  return Object.fromEntries(Object.entries(shop.forecasts).map(([id, f]) => [id, Math.max(0, targetStock(f.value, days) - shop.stock[id])]));
}

function supply({ game, ui, dialog }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const quote = quoteSupply(game, shop.id, dialog.qty);
  const why = quote.shortage ? `Не хватает ${rub(quote.shortage)}. Уменьшите количество: заказ проводится только целиком.` : quote.total ? '' : 'Укажите количество хотя бы одного товара.';
  const body = `<div class="fill"><span>Запас по прогнозу на</span>${numberField('fill-days', dialog.days, 'Дней запаса', 'fill-days', {}, true)}<span>дн.</span>${btn('Заполнить', 'fill', { cls: 'btn--small', hint: 'Подобрать количество заново: столько, чтобы товара хватило на указанное число дней.' })}${btn('Очистить', 'fill-clear', { cls: 'btn--small' })}${ask('заказ по прогнозу', 'Прогноз на день умножаем на число дней и вычитаем то, что уже лежит на полке. Любое количество можно поправить руками.')}</div>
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
  return { emoji: '🚚', title: 'Поставщик', body, foot };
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
  return { emoji: out ? '👛' : '↩️', title: out ? 'Забрать себе' : 'Вложить обратно', body, foot };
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
      <div${tipFocus('Сколько записей появилось в журнале: продажи, поставки и аренда.')}><span>Операций</span><b>${num(t.count)}</b></div>
      <div class="in"><span>Выручка</span><b>${rub(t.sale)}</b></div>
      <div class="out"><span>Закупки</span><b>${rub(t.supply)}</b></div>
      <div class="out"><span>Аренда</span><b>${rub(t.rent)}</b></div>
      <div${tipFocus('Выручка минус закупки и аренда. Большая закупка впрок может увести результат в минус, хотя товар ещё лежит на полках.')}><span>Результат</span><b>${signedRub(t.sale - t.supply - t.rent)}</b></div>
      <div${tipFocus('Столько штук покупатели спросили, но на полке их не было. Прогноз это учитывает и в следующий раз закажет больше.')}><span>Упущено, шт</span><b>${num(s.missedUnits)}</b></div>
    </div>
    <h3>🤖 Автоматика</h3>
    <p>${s.auto.done + s.auto.cut + s.auto.skipped ? `Правила сработали ${counted(s.auto.done + s.auto.cut, TIMES)}${s.auto.cut ? `, из них урезано из-за денег: ${s.auto.cut}` : ''}${s.auto.skipped ? `. Пропущено без денег: ${s.auto.skipped}` : ''}.` : 'Ни одно правило не сработало.'}</p>
    <h3>📈 Прогноз изменился</h3>
    ${moved.length ? `<ul class="moves">${moved.map((f) => `<li>${goods(f.product)}${name(f.shop)}: ${num(f.before)} → <b>${num(f.after)}</b> в день</li>`).join('')}</ul>` : '<p>Прогнозы остались прежними.</p>'}
    <p class="verdict ${reconcileAll(game) ? 'verdict--ok' : 'verdict--bad'}">${reconcileAll(game) ? '✓ Сверка сходится' : '✗ Сверка не сходится'}<small>касса и остатки равны пересчёту по журналу</small></p>`;
  return {
    emoji: s.days === 1 ? '🌙' : '📅', title: s.days === 1 ? `Итоги дня ${s.to}` : `Прошло ${counted(s.days, DAYS)}`, body,
    foot: `<div class="dlg__buttons">${btn(`К журналу (${counted(t.count, OPS)})`, 'summary-ops')}${btn('Продолжить', 'dialog-close', { cls: 'btn--main', id: 'dialog-ok' })}</div>`,
  };
}

function confirm({ dialog }) {
  return { emoji: '⚠️', title: dialog.title, body: `<p>${esc(dialog.text)}</p>`, foot: `<div class="dlg__buttons">${cancel}${btn(dialog.yes, dialog.act, { cls: 'btn--danger', data: dialog.data ?? {} })}</div>` };
}

function welcome({ game }) {
  return {
    emoji: '⛺', title: 'Добро пожаловать в ларёк!', plain: true,
    body: `<div class="hello"><span class="hello__face" aria-hidden="true">${MENTOR.face}</span>
      <div class="hello__text"><p><b>Я ${MENTOR.name}, тридцать лет за прилавком.</b></p>
      <p>У вас пустой ларёк и ${rub(game.shops[0].cash)} в кассе. Закупайте товар, продавайте дороже, платите аренду.</p>
      <p>Дорастёте до магазина, а там и до целой сети!</p></div></div>
      <ul class="path" aria-label="Ваш путь">${STAGES.map((stage, i) => `<li><span aria-hidden="true">${STAGE_ICONS[i]}</span>${stage.name}</li>`).join('')}</ul>`,
    foot: `<div class="dlg__buttons dlg__buttons--stack">${btn('Показать первые шаги', 'welcome', { cls: 'btn--main btn--wide', data: { tutor: 'on' }, id: 'welcome-yes' }).replace('<button', '<button autofocus')}${btn('Играть без подсказок', 'welcome', { data: { tutor: 'off' }, id: 'welcome-no' })}</div>`,
  };
}

const DAY_CYCLE = [
  ['🚚', 'Поставка', 'Закупите товар на полки.'],
  ['💰', 'Продажа', 'Обслужите очередь.'],
  ['🌙', 'Закрыть день', 'Платим аренду, считаем итог.'],
  ['☀️', 'Утро', 'Приходят новые покупатели.'],
];

function help({ game, ui }) {
  const words = [
    ['🪙', 'Касса', 'деньги магазина прямо сейчас. На них закупают товар.'],
    ['🏠', 'Аренда', `${rub(STAGES[game.stage].rent)} за день. Списывается всегда, даже если касса уйдёт в минус.`],
    ['🤖', 'Автозаказ', 'вечером магазин сам докупает то, что заканчивается.'],
    ['📈', 'Прогноз', 'сколько штук берут за день. Учится на ваших продажах.'],
    ['🏗️', 'Этапы', 'ларёк, магазин, сеть. Нужны выручка и деньги в кассе.'],
  ];
  const left = TASKS.some((t) => !ui.tasks[t.id]);
  return {
    emoji: '❓', title: 'Как играть',
    body: `<ol class="cycle">${DAY_CYCLE.map(([emoji, name, text]) => `<li><span aria-hidden="true">${emoji}</span><b>${name}</b><small>${text}</small></li>`).join('')}</ol>
      <dl class="words">${words.map(([emoji, name, text]) => `<div><dt><span aria-hidden="true">${emoji}</span> ${name}</dt><dd>${text}</dd></div>`).join('')}</dl>
      <p class="hint">Наведите мышь на любую цифру или кнопку (на телефоне коснитесь цифры), и появится подсказка.</p>`,
    foot: `<div class="dlg__buttons">${left && !ui.tutor ? btn('🎓 Включить обучение', 'tutor-toggle', { id: 'help-tutor' }) : ''}${btn('Понятно', 'dialog-close', { cls: 'btn--main', id: 'dialog-ok' })}</div>`,
  };
}

const CONFETTI = ['🎉', '🪙', '⭐', '🎈', '🍬', '✨'];
const confetti = `<div class="confetti" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i * 130) % 1500}ms;animation-duration:${2200 + ((i * 311) % 1600)}ms">${CONFETTI[i % CONFETTI.length]}</i>`).join('')}</div>`;

// Праздник: новый этап, новый магазин или конец обучения.
function party({ game, dialog }) {
  const { kind, shop, graduated } = dialog;
  const stage = STAGES[game.stage];
  const views = {
    stage: () => ({
      emoji: STAGE_ICONS[game.stage], title: `Новый уровень: ${stage.name}!`,
      body: `<ul class="unlocks">${stage.unlocks.filter((u) => !/улучшение|аренда/.test(u)).map((u) => `<li>${u}</li>`).join('')}<li>ваше улучшение: ${PERKS.find((p) => p.id === game.perks.at(-1)).name.toLowerCase()}</li></ul>
        <p>Аренда теперь ${rub(stage.rent)} в день${game.stage === 2 ? ' за каждый магазин' : ''}. Полки новых товаров пока пустые: примите поставку и включите для них автозаказ.</p>`,
    }),
    shop: () => ({
      emoji: '🎀', title: `Открыт магазин «${esc(shop)}»!`,
      body: '<p>Правила автозаказа уже скопированы, но полки пустые: примите первую поставку. За несколько дней прогноз выучит, что любят в этом районе.</p>',
    }),
    tutor: () => ({ emoji: '🎓', title: 'Обучение пройдено!', body: '' }),
  };
  const view = views[kind]();
  return {
    ...view, extra: confetti,
    body: `<p class="party" aria-hidden="true">${view.emoji}</p>${view.body}
      ${graduated ? `<p class="note note--ok"><b>${MENTOR.name}:</b> поздравляю, обучение пройдено! Дальше вы справитесь сами. Памятка всегда под кнопкой ❓.</p>` : ''}`,
    foot: `<div class="dlg__buttons">${btn('Вперёд!', 'dialog-close', { cls: 'btn--main', id: 'dialog-ok' })}</div>`,
  };
}

const VIEWS = { supply, withdraw: money, deposit: money, summary, confirm, welcome, help, party };
export const dialogView = (app, guide) => frame(VIEWS[app.dialog.type](app), guide);
