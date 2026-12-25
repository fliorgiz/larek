import { num, rub } from '../format.js';
import { STAGES, weekday } from '../domain/catalog.js';
import { allTime, ownerPocket, today } from '../domain/reports.js';
import { esc, options } from './dom.js';

export const TABS = [
  ['shop', '🏪', 'Магазин', 'Магазин'],
  ['goods', '📦', 'Товары', 'Товары'],
  ['ops', '🧾', 'Операции', 'Журнал'],
  ['auto', '🤖', 'Автоматизация', 'Авто'],
  ['adapt', '📈', 'Адаптация', 'Прогноз'],
  ['growth', '🏗️', 'Развитие', 'Рост'],
];

export const tabsView = ({ ui, growthReady }) => TABS.map(([id, icon, name, short]) => `
  <button type="button" id="tab-${id}" data-act="tab" data-tab="${id}" aria-label="${name}"${ui.tab === id ? ' aria-current="page"' : ''}>
    <span class="tabs__icon" aria-hidden="true">${icon}</span><span class="tabs__full">${name}</span><span class="tabs__short">${short}</span>
    ${id === 'growth' && growthReady ? '<span class="tabs__dot" title="Можно расширяться"></span>' : ''}
  </button>`).join('');

export function headerView({ game, ui }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const many = game.shops.length > 1;
  const [now, all] = [today(game, shop.id), allTime(game, shop.id)];
  const [netNow, netAll] = many ? [today(game), allTime(game)] : [];
  const pocket = ownerPocket(game);
  const net = (text) => (many ? `<small>сеть: ${text}</small>` : '');
  const metric = (name, value, cls, sub) => `<div class="metric ${cls}"><dt>${name}</dt><dd>${rub(value)}${sub}</dd></div>`;
  const cashNet = game.shops.reduce((acc, s) => acc + s.cash, 0);

  return `
  <div class="topbar">
    <div class="topbar__in">
      <h1><span aria-hidden="true">🏪</span> <span class="brand">От ларька до сети</span></h1>
      <p class="day"><b>День ${game.day}</b><span>${weekday(game.day).name}</span></p>
      <p class="stage"><span>Этап</span><b>${STAGES[game.stage].name}</b></p>
      <p class="cash ${shop.cash < 0 ? 'cash--debt' : ''}"><span>Касса${many ? ` «${esc(shop.name)}»` : ''}</span><b>${rub(shop.cash)}</b>${many ? `<small>вся сеть: ${num(cashNet)} ₽</small>` : ''}</p>
    </div>
  </div>
  <div class="metrics-row">
    ${many ? `<label class="switcher">Показатели и действия магазина
      <select id="shop-switch" data-change="shop">${options(game.shops.map((s) => [s.id, s.name]), shop.id)}</select></label>` : ''}
    <dl class="metrics">
      ${metric('Выручка сегодня', now.revenue, 'metric--in', net(rub(netNow?.revenue ?? 0)))}
      ${metric('Расходы сегодня', now.expenses, 'metric--out', net(rub(netNow?.expenses ?? 0)))}
      ${metric('Выручка за всё время', all.revenue, 'metric--in', net(rub(netAll?.revenue ?? 0)))}
      ${metric('Расходы за всё время', all.expenses, 'metric--out', net(rub(netAll?.expenses ?? 0)))}
      ${metric('Забрано владельцем', pocket, 'metric--own', '<small>не входит в расходы</small>')}
    </dl>
  </div>`;
}
