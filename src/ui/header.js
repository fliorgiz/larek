import { num, rub } from '../format.js';
import { STAGES, weekday } from '../domain/catalog.js';
import { stageProgress } from '../domain/growth.js';
import { allTime, ownerPocket, today } from '../domain/reports.js';
import { btn, esc, options, tip, tipFocus } from './dom.js';

export const STAGE_ICONS = ['⛺', '🏪', '🏙️'];
const SHORT_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const TABS = [
  ['shop', '🏪', 'Магазин', 'Магазин', 'Полки, очередь и главные действия: продажа, поставка, закрытие дня.'],
  ['goods', '📦', 'Товары', 'Товары', 'Остатки, цены и прогноз по каждому товару. Здесь меняют цены.'],
  ['ops', '🧾', 'Операции', 'Журнал', 'Отчёт о деньгах за любой период, сверка кассы и список всех операций.'],
  ['auto', '🤖', 'Автоматизация', 'Авто', 'Правила, по которым магазин сам заказывает товар вечером.'],
  ['adapt', '📈', 'Адаптация', 'Прогноз', 'Чему магазин научился: какой товар берут чаще, чем ожидалось.'],
  ['growth', '🏗️', 'Развитие', 'Рост', 'Переход на следующий этап, новые магазины и переводы денег.'],
];

export const tabsView = ({ ui, growthReady }) => TABS.map(([id, icon, name, short, text]) => {
  const ready = id === 'growth' && growthReady;
  return `
  <button type="button" id="tab-${id}" data-act="tab" data-tab="${id}" aria-label="${name}${ready ? ', можно расширяться' : ''}"${tip(ready ? `Условия выполнены, можно расширяться! ${text}` : text)}${ui.tab === id ? ' aria-current="page"' : ''}>
    <span class="tabs__icon" aria-hidden="true">${icon}</span><span class="tabs__full">${name}</span><span class="tabs__short">${short}</span>
    ${ready ? '<span class="tabs__dot" aria-hidden="true"></span>' : ''}
  </button>`;
}).join('');

function level(game, shop) {
  const progress = stageProgress(game, shop.id);
  const { name } = STAGES[game.stage];
  const part = progress ? Math.floor(Math.min(...progress.conditions.map((c) => Math.max(0, Math.min(1, c.value / c.need)))) * 100) : 100;
  const [revenue, cash] = progress?.conditions ?? [];
  const text = progress
    ? `Этап ${game.stage + 1} из ${STAGES.length}: ${name}.\nДо этапа «${progress.next.name}»: выручка ${num(revenue.value)} из ${rub(revenue.need)}, в кассе ${num(cash.value)} из ${rub(cash.need)}. ${part === 100 ? 'Всё готово, загляните в «Развитие»!' : 'Полоса показывает то условие, которое отстаёт.'}`
    : `Этап ${game.stage + 1} из ${STAGES.length}: ${name}. Это последний этап, теперь открывайте новые магазины в «Развитии».`;
  return `<div class="level ${part === 100 ? 'level--full' : ''}" id="hud-stage" role="group" aria-label="Этап"${tipFocus(text)}>
    <span class="level__icon" aria-hidden="true">${STAGE_ICONS[game.stage]}</span>
    <span class="level__text"><small>Уровень ${game.stage + 1}</small><b>${name}</b></span>
    <span class="level__bar" aria-hidden="true"><i style="width:${part}%"></i></span>
    <span class="sr">${progress ? `до следующего этапа готово ${part} %` : 'последний этап'}</span>
  </div>`;
}

export function headerView({ game, ui }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const many = game.shops.length > 1;
  const [now, all] = [today(game, shop.id), allTime(game, shop.id)];
  const [netNow, netAll] = many ? [today(game), allTime(game)] : [];
  const pocket = ownerPocket(game);
  const metric = (id, name, value, cls, text, net) => `<div class="metric ${cls}" id="m-${id}"${tipFocus(text)}><dt>${name}</dt><dd>${rub(value)}${net === undefined ? '' : `<small>сеть: ${rub(net)}</small>`}</dd></div>`;
  const cashNet = game.shops.reduce((acc, s) => acc + s.cash, 0);
  const { rent } = STAGES[game.stage];

  return `
  <div class="topbar">
    <div class="topbar__in">
      <h1><span class="brand">От ларька до сети</span></h1>
      ${level(game, shop)}
      <p class="day" id="hud-day"${tipFocus(`Игровой день. Он заканчивается, когда вы нажимаете «Закрыть день», спешить некуда. Больше всего покупателей в пятницу и субботу, меньше всего в воскресенье.`)}><b>День ${game.day}</b><span class="day__full">${weekday(game.day).name}</span><span class="day__short" aria-hidden="true">${SHORT_DAYS[(game.day - 1) % 7]}</span></p>
      <p class="cash ${shop.cash < 0 ? 'cash--debt' : ''}" id="hud-cash"${tipFocus(`Касса: деньги магазина${many ? ` «${shop.name}»` : ''}, которые есть прямо сейчас. Из неё платят за товар и аренду (${rub(rent)} в день), в неё падает выручка.`)}><span class="cash__label">Касса${many ? `<span class="cash__shop"> «${esc(shop.name)}»</span>` : ''}</span><span class="cash__coin" aria-hidden="true">🪙</span><b id="cash-value">${rub(shop.cash)}</b>${many ? `<small>вся сеть: ${num(cashNet)} ₽</small>` : ''}</p>
      <div class="hud-buttons">
        <button type="button" id="tutor-toggle" class="hud-btn" data-act="tutor-toggle" aria-pressed="${ui.tutor}" aria-label="Обучение"${tip(ui.tutor ? 'Обучение включено: наставник подсказывает следующий шаг. Нажмите, чтобы выключить.' : 'Обучение выключено. Нажмите, чтобы наставник снова подсказывал, что делать.')}><span aria-hidden="true">🎓</span><span class="hud-btn__name">Обучение</span><span class="hud-btn__state">${ui.tutor ? 'вкл' : 'выкл'}</span></button>
        <button type="button" id="help-open" class="hud-btn" data-act="help" aria-label="Как играть"${tip('Короткая памятка: из чего состоит день и что значат слова.')}><span aria-hidden="true">❓</span><span class="hud-btn__name">Как играть</span></button>
      </div>
    </div>
  </div>
  <div class="metrics-row">
    ${many ? `<label class="switcher"${tip('Чьи показатели и полки вы сейчас видите. Действия тоже относятся к этому магазину.')}>Магазин
      <select id="shop-switch" data-change="shop">${options(game.shops.map((s) => [s.id, s.name]), shop.id)}</select></label>` : ''}
    <div class="metrics">
      <div class="metrics__group"><b>Сегодня</b><dl>
        ${metric('rev-now', 'выручка', now.revenue, 'metric--in', 'Выручка сегодня: сумма всех продаж за этот день.', netNow?.revenue)}
        ${metric('exp-now', 'расходы', now.expenses, 'metric--out', `Расходы сегодня: закупка товара, аренда и расширение. Аренда (${rub(rent)}) спишется, когда закроете день.`, netNow?.expenses)}</dl></div>
      <div class="metrics__group"><b>За всё время</b><dl>
        ${metric('rev-all', 'выручка', all.revenue, 'metric--in', 'Выручка за всё время: все продажи с первого дня. По ней открывается следующий этап.', netAll?.revenue)}
        ${metric('exp-all', 'расходы', all.expenses, 'metric--out', 'Расходы за всё время: закупки, аренда и расширения с первого дня. Деньги, которые вы забрали себе, сюда не входят.', netAll?.expenses)}</dl></div>
      <div class="metrics__group metrics__group--own"><dl>${metric('own', 'Забрано владельцем', pocket, 'metric--own', 'Сколько вы забрали из кассы себе. Это не расход магазина: на его результат эти деньги не влияют.')}</dl></div>
    </div>
  </div>`;
}
