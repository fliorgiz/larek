import { DAYS, counted, num, rub } from '../format.js';
import { DISTRICT, PRODUCT, STAGES, purchasePrice } from '../domain/catalog.js';
import { evaluateRule } from '../domain/automation.js';
import { ownerPocket } from '../domain/reports.js';
import { FACES } from '../domain/world.js';
import { ask, btn, empty, esc, tip, tipFocus } from './dom.js';
import { TASKS } from './tutor.js';

const VISIBLE_QUEUE = 7;

const skyline = `<svg class="skyline" viewBox="0 0 1200 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path fill="#D9C7A3" d="M0 170V70h90V40h70v60h60V55h100v45h50V20h80v80h70V60h110v40h60V35h90v65h70V50h100v50h50V25h80v75h60V65h140v105z"/>
  <path fill="#C7B188" d="M0 170v-55h60V90h90v40h80v-30h120v35h70v-50h70v55h110v-35h100v30h90V95h80v40h110v-30h90v25h70v-45h60v85z"/>
  <g fill="#FBEFD3"><path d="M105 60h12v14h-12zM128 60h12v14h-12zM390 40h12v14h-12zM414 40h12v14h-12zM390 66h12v14h-12zM715 52h12v14h-12zM740 52h12v14h-12zM985 44h12v14h-12zM1010 44h12v14h-12z"/></g>
</svg>`;

function slot(game, shop, id) {
  const p = PRODUCT[id];
  const stock = shop.stock[id];
  const price = shop.prices[id];
  const cost = purchasePrice(game, id);
  const daily = shop.forecasts[id].value;
  const state = stock === 0 ? 'out' : stock <= daily ? 'low' : 'ok';
  const note = { out: 'Пусто!', low: 'мало', ok: '' }[state];
  const fill = Math.min(100, Math.round((stock / (daily * 3)) * 100));
  const text = `${p.name}: ${stock ? `на полке ${stock} шт, по прогнозу хватит на ${num(stock / daily)} дн.` : 'полка пустая, покупатели уходят ни с чем.'}
Цена ${rub(price)}, закупка ${rub(cost)}: ${price >= cost ? 'прибыль' : 'убыток'} ${rub(Math.abs(price - cost))} с каждой штуки.
Прогноз: берут ${num(daily)} шт в день.`;
  return `<li class="slot slot--${state}" id="slot-${id}"${tipFocus(text)}>
    ${note ? `<span class="slot__note">${note}</span>` : ''}
    <span class="slot__emoji" aria-hidden="true">${p.emoji}</span>
    <span class="slot__name">${p.name}</span>
    <span class="slot__qty">${stock} шт</span>
    <span class="slot__bar" aria-hidden="true"><i style="width:${fill}%"></i></span>
    <span class="tag">${price} ₽</span>
  </li>`;
}

function person(shop, customer, first) {
  const missing = customer.wants.filter((w) => (shop.stock[w.product] ?? 0) < w.qty);
  const lacking = missing.length > 0;
  const none = customer.wants.every((w) => !shop.stock[w.product]);
  const wants = customer.wants.map((w) => `${w.qty} × ${PRODUCT[w.product].name}`).join(', ');
  const sum = customer.wants.reduce((acc, w) => acc + w.qty * shop.prices[w.product], 0);
  const status = none ? 'нужного нет' : lacking ? 'есть не всё' : '';
  const text = `Хочет: ${wants}. Всего на ${rub(sum)}.\n${lacking ? `Не хватает: ${missing.map((w) => PRODUCT[w.product].name).join(', ')}. ${none ? 'Уйдёт без покупки' : 'Возьмёт то, что есть'}, а прогноз это запомнит.` : 'Всё есть на полке. Нажмите, чтобы продать.'}`;
  return `<li><button type="button" id="c-${customer.id}" class="person ${lacking ? 'person--lacking' : ''} ${first ? 'person--first' : ''}" data-act="serve" data-customer="${customer.id}"${tip(text)}
    aria-label="Продать${first ? ' первому в очереди' : ''}: ${esc(wants)}${status ? `, ${status}` : ''}">
    <span class="bubble">${customer.wants.map((w) => `<span>${w.qty}<i>${PRODUCT[w.product].emoji}</i></span>`).join('')}</span>
    <span class="person__face" aria-hidden="true">${FACES[customer.face]}</span>
    ${status ? `<span class="person__status">${status}</span>` : first ? '<span class="person__status person__status--first">первый</span>' : ''}
  </button></li>`;
}

function storefront(game, shop) {
  const kind = STAGES[game.stage].id;
  const title = kind === 'kiosk' ? 'Ларёк' : 'Магазин';
  return `<div class="store store--${kind}">
    <p class="store__sign">${title} <b>${esc(shop.name)}</b></p>
    <div class="awning" aria-hidden="true"></div>
    <div class="store__body">
      <ul class="shelves" aria-label="Полки">${Object.keys(shop.stock).map((id) => slot(game, shop, id)).join('')}</ul>
    </div>
    <div class="store__counter" aria-hidden="true"><span>🧑‍💼</span></div>
  </div>`;
}

function street(shop) {
  if (!shop.queue.length) {
    return `<p class="street__empty">🌇 На улице пусто: все покупатели обслужены. Закройте день, утром придут новые.</p>`;
  }
  const more = shop.queue.length - VISIBLE_QUEUE;
  return `<ul class="queue" aria-label="Очередь покупателей">${shop.queue.slice(0, VISIBLE_QUEUE).map((c, i) => person(shop, c, i === 0)).join('')}
    ${more > 0 ? `<li class="queue__more">и ещё ${more}</li>` : ''}</ul>`;
}

const branches = (game, ui) => `<ul class="branches" aria-label="Магазины сети">${game.shops.map((s) => `
  <li><button type="button" id="branch-${s.id}" class="branch" data-act="shop" data-shop="${s.id}"${tip(`Перейти в магазин «${s.name}»: полки, касса и очередь у каждого свои.`)}${s.id === ui.shop ? ' aria-current="true"' : ''}>
    <span class="branch__roof" aria-hidden="true"></span><b>${esc(s.name)}</b><span>${rub(s.cash)}</span><small>в очереди ${s.queue.length}</small>
  </button></li>`).join('')}</ul>`;

const big = (emoji, label, sub) => `<span class="big__emoji" aria-hidden="true">${emoji}</span><span class="big__label">${label}</span><small class="big__sub">${sub}</small>`;

function actions({ game }, shop) {
  const noQueue = shop.queue.length ? '' : 'Очередь пуста: закройте день, утром придут новые покупатели.';
  const inDebt = shop.cash < 0 ? `Касса в минусе (${rub(shop.cash)}): сначала верните её выше нуля продажами${game.stage === 2 ? ' или переводом' : ''}.` : '';
  const pocket = ownerPocket(game);
  const many = game.shops.length > 1;
  const units = Object.values(shop.stock).reduce((a, b) => a + b, 0);
  const stuck = units === 0 && shop.cash < 18;
  const { rent } = STAGES[game.stage];
  return `<section class="card actions" aria-labelledby="actions-title">
    <h2 id="actions-title">Что делаем</h2>
    <div class="actions__main">
      ${btn(big('💰', 'Продать', 'первому в очереди'), 'serve-next', { cls: 'btn--big btn--main', why: noQueue, hint: 'Обслужить первого в очереди: он возьмёт с полок то, что есть, и заплатит в кассу.' })}
      ${btn(big('🚚', 'Принять поставку', 'заказать товар на полки'), 'supply-open', { cls: 'btn--big btn--dark', why: inDebt, hint: 'Откроется заказ у поставщика. Количество уже подобрано по прогнозу, товар приедет сразу.' })}
      ${btn(big('🌙', 'Закрыть день', `аренда ${rub(rent)}${many ? ' за магазин' : ''}`), 'live', { cls: 'btn--big btn--evening', data: { days: 1 }, hint: `${many ? 'Все магазины обслужат' : 'Обслужим'} оставшуюся очередь (${shop.queue.length}), спишем аренду ${rub(rent)}${many ? ' за каждый магазин' : ''}, обновим прогноз и проверим автозаказ. Утром придут новые покупатели.` })}
    </div>
    ${inDebt ? `<p class="note note--warn"><b>Касса в минусе.</b> Заказы и изъятия закрыты. Выручайте продажами${game.stage === 2 ? ' или переводом из другого магазина' : ''}${pocket > 0 ? ', либо вложите часть забранных денег' : ''}.</p>` : ''}
    ${stuck && !pocket && !many ? '<p class="note note--warn">Товара нет, денег на закупку тоже. Выход один: начать игру заново (кнопка внизу экрана «Развитие»).</p>' : ''}
  </section>`;
}

function extras({ game }, shop) {
  const noQueue = shop.queue.length ? '' : 'Очередь пуста: закройте день, утром придут новые покупатели.';
  const noCash = shop.cash < 0 ? `Касса в минусе (${rub(shop.cash)}): забирать нечего.` : shop.cash === 0 ? 'В кассе 0 ₽.' : '';
  const pocket = ownerPocket(game);
  const anyRule = game.shops.some((s) => Object.values(s.rules).some((r) => r.mode !== 'off'));
  const skip = (days) => `Промотать ${days} дней: продажи, аренда, прогноз и автозаказ пройдут сами. Если касса уйдёт в минус, остановимся раньше.`;
  return `<section class="card extras" aria-label="Другие действия">
    <div class="extras__grid">
      ${btn(`<span aria-hidden="true">👥</span> Обслужить всех (${shop.queue.length})`, 'serve-all', { why: noQueue, hint: `Продать сразу всей очереди: ${shop.queue.length} чел. Кому товара не хватит, уйдёт, а прогноз это учтёт.` })}
      ${btn('<span aria-hidden="true">👛</span> Забрать себе', 'withdraw-open', { why: noCash, hint: 'Забрать часть денег из кассы. Это не расход магазина, но закупать товар на них уже нельзя.' })}
      ${btn('<span aria-hidden="true">⏩</span> Прожить 7 дней', 'live', { data: { days: 7 }, hint: skip(7) })}
      ${btn('<span aria-hidden="true">⏭️</span> Прожить 30 дней', 'live', { data: { days: 30 }, hint: skip(30) })}
      ${pocket > 0 ? btn('<span aria-hidden="true">↩️</span> Вложить обратно', 'deposit-open', { hint: `Вернуть в кассу часть забранных денег (у вас ${rub(pocket)}). Это не выручка.` }) : ''}
    </div>
    ${anyRule ? '' : `<p class="note note--warn">⚠️ <b>Автозаказ выключен:</b> без поставок полки опустеют. ${ask('автозаказ', 'Пока правил нет, товар заказываете только вы. Если промотать много дней, полки опустеют, и прогон остановится на первом долге. Включить автозаказ можно в разделе «Автоматизация».')}</p>`}
  </section>`;
}

function evening(game, shop) {
  const fires = Object.keys(shop.rules).map((id) => evaluateRule(game, shop, id)).filter((c) => c.fires);
  if (!fires.length) return '';
  return `<p class="evening">🤖 Вечером автозаказ привезёт: ${fires.slice(0, 4).map((c) => `${PRODUCT[c.product].emoji} ${c.want}`).join(', ')}${fires.length > 4 ? ` и ещё ${counted(fires.length - 4, ['товар', 'товара', 'товаров'])}` : ''}.</p>`;
}

function quests(ui) {
  const done = TASKS.filter((t) => ui.tasks[t.id]).length;
  const active = TASKS.find((t) => !ui.tasks[t.id]);
  return `<section class="card quests" aria-labelledby="tasks-title">
  <h2 id="tasks-title"><span aria-hidden="true">📜</span> Журнал заданий <small>⭐ ${done} из ${TASKS.length}</small></h2>
  <div class="progress" aria-hidden="true"><i style="width:${(done / TASKS.length) * 100}%"></i></div>
  ${active ? '' : '<p class="note note--ok"><b>Все задания выполнены.</b> Дальше цель одна: построить сеть.</p>'}
  <ol>${TASKS.map((t, i) => {
    const state = ui.tasks[t.id] ? 'done' : t === active ? 'now' : 'next';
    return `<li class="quest quest--${state}"><span class="quest__mark" aria-hidden="true">${state === 'done' ? '⭐' : i + 1}</span>
      <div><b>${t.name}</b>${state === 'done' ? '<span class="sr"> (выполнено)</span>' : ''}${state === 'now' ? `<p>${t.why}</p>${btn('Показать, где', 'guide', { cls: 'btn--small btn--gold', id: 'quest-guide' })}` : ''}</div></li>`;
  }).join('')}</ol>
</section>`;
}

export const feedView = (ui) => `<section class="card feed" aria-labelledby="feed-title">
  <h2 id="feed-title"><span aria-hidden="true">🗞️</span> Что произошло</h2>
  ${ui.feed.length ? `<ol data-scroll="feed" tabindex="0" aria-label="Лента событий">${ui.feed.map((e) => `<li class="ev ev--${e.kind}"><span class="ev__day">день ${e.day}</span><span>${esc(e.text)}</span></li>`).join('')}</ol>`
    : empty('📭', 'Пока тихо', 'Здесь появится запись о каждом действии: что изменилось в кассе и на полках.')}
</section>`;

// Две колонки на широком экране. На узком они распадаются, порядок карточек задаёт CSS.
export function sceneView(app) {
  const { game, ui } = app;
  const shop = game.shops.find((s) => s.id === ui.shop);
  return `<div class="play">
    <div class="col">
      <section class="scene" aria-label="Торговая точка">
        ${skyline}
        <p class="scene__place"${tipFocus('Район влияет на то, что берут. Точных чисел никто не знает: прогноз выучит их по продажам.')}>${esc(DISTRICT[shop.district].hint)} · ${counted(game.day - shop.openedDay + 1, DAYS)} работы</p>
        ${game.stage === 2 ? branches(game, ui) : ''}
        ${storefront(game, shop)}
        <div class="street">${street(shop)}${evening(game, shop)}</div>
      </section>
      ${feedView(ui)}
    </div>
    <div class="col">
      ${actions(app, shop)}
      ${extras(app, shop)}
      ${quests(ui)}
    </div>
  </div>`;
}
