import { DAYS, counted, num, rub } from '../format.js';
import { DISTRICT, PRODUCT, STAGES, weekday } from '../domain/catalog.js';
import { evaluateRule } from '../domain/automation.js';
import { ownerPocket } from '../domain/reports.js';
import { FACES } from '../domain/world.js';
import { btn, empty, esc } from './dom.js';

const VISIBLE_QUEUE = 8;

export const TASKS = [
  ['supply', 'Принять поставку', 'Полки пустые: без товара продавать нечего.', 'supply-open', {}],
  ['sale', 'Провести продажу', 'Нажмите на покупателя в очереди: остаток уменьшится, деньги вырастут.', 'tab', { tab: 'shop' }],
  ['rule', 'Настроить правило автозаказа', 'Вечером правило само закажет товар.', 'tab', { tab: 'auto' }],
  ['live', 'Прожить 7 дней', 'Появится большой поток операций.', 'tab', { tab: 'shop' }],
  ['check', 'Сверить итоги с журналом', 'Касса и остатки пересчитываются по записям.', 'tab', { tab: 'ops' }],
  ['adapt', 'Посмотреть, как изменился прогноз', 'После закрытия дня прогноз сдвигается к реальному спросу.', 'tab', { tab: 'adapt' }],
  ['grow', 'Расшириться до магазина', 'Условия и новые возможности на экране «Развитие».', 'tab', { tab: 'growth' }],
];

const skyline = `<svg class="skyline" viewBox="0 0 1200 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path fill="#D9C7A3" d="M0 170V70h90V40h70v60h60V55h100v45h50V20h80v80h70V60h110v40h60V35h90v65h70V50h100v50h50V25h80v75h60V65h140v105z"/>
  <path fill="#C7B188" d="M0 170v-55h60V90h90v40h80v-30h120v35h70v-50h70v55h110v-35h100v30h90V95h80v40h110v-30h90v25h70v-45h60v85z"/>
  <g fill="#FBEFD3"><path d="M105 60h12v14h-12zM128 60h12v14h-12zM390 40h12v14h-12zM414 40h12v14h-12zM390 66h12v14h-12zM715 52h12v14h-12zM740 52h12v14h-12zM985 44h12v14h-12zM1010 44h12v14h-12z"/></g>
</svg>`;

function slot(shop, id) {
  const p = PRODUCT[id];
  const stock = shop.stock[id];
  const daily = shop.forecasts[id].value;
  const state = stock === 0 ? 'out' : stock <= daily ? 'low' : 'ok';
  const note = { out: 'нет', low: 'мало', ok: '' }[state];
  const fill = Math.min(100, Math.round((stock / (daily * 3)) * 100));
  return `<li class="slot slot--${state}">
    ${note ? `<span class="slot__note">${note}</span>` : ''}
    <span class="slot__emoji" aria-hidden="true">${p.emoji}</span>
    <span class="slot__name">${p.name}</span>
    <span class="slot__qty">${stock} шт</span>
    <span class="slot__bar" aria-hidden="true"><i style="width:${fill}%"></i></span>
    <span class="tag">${shop.prices[id]} ₽</span>
  </li>`;
}

function person(shop, customer) {
  const lacking = customer.wants.some((w) => (shop.stock[w.product] ?? 0) < w.qty);
  const none = customer.wants.every((w) => !shop.stock[w.product]);
  const wants = customer.wants.map((w) => `${w.qty} × ${PRODUCT[w.product].name}`).join(', ');
  const status = none ? 'нужного нет' : lacking ? 'есть не всё' : '';
  return `<li><button type="button" id="c-${customer.id}" class="person ${lacking ? 'person--lacking' : ''}" data-act="serve" data-customer="${customer.id}"
    aria-label="Продать: ${esc(wants)}${status ? `, ${status}` : ''}">
    <span class="bubble">${customer.wants.map((w) => `<span>${w.qty}<i>${PRODUCT[w.product].emoji}</i></span>`).join('')}</span>
    <span class="person__face" aria-hidden="true">${FACES[customer.face]}</span>
    ${status ? `<span class="person__status">${status}</span>` : ''}
  </button></li>`;
}

function storefront(game, shop) {
  const kind = STAGES[game.stage].id;
  const title = kind === 'kiosk' ? 'Ларёк' : 'Магазин';
  return `<div class="store store--${kind}">
    <p class="store__sign">${title} <b>${esc(shop.name)}</b></p>
    <div class="awning" aria-hidden="true"></div>
    <div class="store__body">
      <ul class="shelves" aria-label="Полки">${Object.keys(shop.stock).map((id) => slot(shop, id)).join('')}</ul>
    </div>
    <div class="store__counter" aria-hidden="true"><span>🧑‍💼</span></div>
  </div>`;
}

function street(shop) {
  if (!shop.queue.length) {
    return `<p class="street__empty">На улице пусто: все покупатели обслужены. Закройте день, утром придут новые.</p>`;
  }
  const more = shop.queue.length - VISIBLE_QUEUE;
  return `<ul class="queue" aria-label="Очередь покупателей">${shop.queue.slice(0, VISIBLE_QUEUE).map((c) => person(shop, c)).join('')}
    ${more > 0 ? `<li class="queue__more">и ещё ${more}</li>` : ''}</ul>`;
}

const branches = (game, ui) => `<ul class="branches" aria-label="Магазины сети">${game.shops.map((s) => `
  <li><button type="button" id="branch-${s.id}" class="branch" data-act="shop" data-shop="${s.id}"${s.id === ui.shop ? ' aria-current="true"' : ''}>
    <span class="branch__roof" aria-hidden="true"></span><b>${esc(s.name)}</b><span>${rub(s.cash)}</span><small>в очереди ${s.queue.length}</small>
  </button></li>`).join('')}</ul>`;

function actions({ game, ui }, shop) {
  const noQueue = shop.queue.length ? '' : 'Очередь пуста: закройте день, утром придут новые покупатели.';
  const inDebt = shop.cash < 0 ? `Касса в минусе (${rub(shop.cash)}): сначала верните её выше нуля продажами${game.stage === 2 ? ' или переводом' : ''}.` : '';
  const noCash = inDebt || (shop.cash === 0 ? 'В кассе 0 ₽.' : '');
  const pocket = ownerPocket(game);
  const anyRule = game.shops.some((s) => Object.values(s.rules).some((r) => r.mode !== 'off'));
  const units = Object.values(shop.stock).reduce((a, b) => a + b, 0);
  const stuck = units === 0 && shop.cash < 18;
  return `<section class="card actions" aria-labelledby="actions-title">
    <h2 id="actions-title">Что делаем</h2>
    ${inDebt ? `<p class="note note--warn"><b>Касса в минусе.</b> Аренда списывается всегда, даже без денег. Пока минус, заказы и изъятия недоступны: выручайте продажами${game.stage === 2 ? ' или переводом из другого магазина' : ''}${pocket > 0 ? ', либо вложите часть забранных денег' : ''}.</p>` : ''}
    ${stuck && !pocket && game.shops.length === 1 ? '<p class="note note--warn">Товара нет, денег на закупку тоже. Выход один: начать игру заново (кнопка внизу экрана «Развитие»).</p>' : ''}
    <div class="actions__main">
      ${btn('<span aria-hidden="true">💰</span> Продать первому', 'serve-next', { cls: 'btn--main', why: noQueue })}
      ${btn('<span aria-hidden="true">🚚</span> Принять поставку', 'supply-open', { cls: 'btn--main btn--dark', why: inDebt })}
    </div>
    <div class="actions__grid">
      ${btn(`Обслужить всех (${shop.queue.length})`, 'serve-all', { why: noQueue })}
      ${btn('Закрыть день', 'live', { data: { days: 1 } })}
      ${btn('Прожить 7 дней', 'live', { data: { days: 7 } })}
      ${btn('Прожить 30 дней', 'live', { data: { days: 30 } })}
    </div>
    <p class="hint">Закрытие дня: ${game.shops.length > 1 ? 'все магазины обслужат' : 'обслужим'} оставшуюся очередь, спишем аренду ${rub(STAGES[game.stage].rent)}${game.shops.length > 1 ? ' за каждый магазин' : ''}, обновим прогноз и проверим автозаказ.
      ${anyRule ? '' : ' <b>Автозаказ выключен:</b> за несколько дней полки опустеют, и прогон остановится на первом долге.'}</p>
    <div class="actions__own">
      ${btn('<span aria-hidden="true">👛</span> Забрать себе', 'withdraw-open', { why: noCash })}
      ${pocket > 0 ? btn('Вложить обратно', 'deposit-open') : ''}
    </div>
  </section>`;
}

function evening(game, shop) {
  const fires = Object.keys(shop.rules).map((id) => evaluateRule(game, shop, id)).filter((c) => c.fires);
  if (!fires.length) return '';
  return `<p class="hint">Если закрыть день сейчас, правила закажут: ${fires.slice(0, 4).map((c) => `${PRODUCT[c.product].name} ${c.want} шт`).join(', ')}${fires.length > 4 ? ` и ещё ${fires.length - 4}` : ''}.</p>`;
}

const tasks = (ui) => {
  const done = TASKS.filter(([id]) => ui.tasks[id]).length;
  return `<section class="card tasks" aria-labelledby="tasks-title">
  <h2 id="tasks-title">Задачи <small>${done} из ${TASKS.length}</small></h2>
  <ol>${TASKS.map(([id, name, why, act, data]) => `
    <li class="${ui.tasks[id] ? 'done' : ''}"><span class="tick" aria-hidden="true">${ui.tasks[id] ? '✓' : ''}</span>
      <div><b>${name}</b>${ui.tasks[id] ? '<span class="sr"> (выполнено)</span>' : `<p>${why}</p>${act === 'tab' && data.tab === 'shop' ? '' : btn('Показать', act, { cls: 'btn--link', data, id: `task-${id}` })}`}</div></li>`).join('')}</ol>
</section>`;
};

export const feedView = (ui) => `<section class="card feed" aria-labelledby="feed-title">
  <h2 id="feed-title">Что произошло</h2>
  ${ui.feed.length ? `<ol data-scroll="feed" tabindex="0" aria-label="Лента событий">${ui.feed.map((e) => `<li class="ev ev--${e.kind}"><span class="ev__day">день ${e.day}</span><span>${esc(e.text)}</span></li>`).join('')}</ol>`
    : empty('📭', 'Пока тихо', 'Здесь появится запись о каждом действии: что изменилось в кассе и на полках.')}
</section>`;

export function sceneView(app) {
  const { game, ui } = app;
  const shop = game.shops.find((s) => s.id === ui.shop);
  return `<div class="play">
    <section class="scene" aria-label="Торговая точка">
      ${skyline}
      <p class="scene__place">${esc(DISTRICT[shop.district].hint)} · ${weekday(game.day).name.toLowerCase()} · ${counted(game.day - shop.openedDay + 1, DAYS)} работы</p>
      ${game.stage === 2 ? branches(game, ui) : ''}
      ${storefront(game, shop)}
      <div class="street">${street(shop)}${evening(game, shop)}</div>
    </section>
    ${actions(app, shop)}
    ${feedView(ui)}
    ${tasks(ui)}
  </div>`;
}
