import { DAYS, OPS, counted, num, rub } from '../format.js';
import { DISTRICT, PRODUCT, purchasePrice } from '../domain/catalog.js';
import { MODES, evaluateRule, setAllRules, setRule } from '../domain/automation.js';
import { deposit, orderSupply, quoteSupply, serveAll, serveCustomer, setPrice, transfer, withdraw } from '../domain/commands.js';
import { liveDays } from '../domain/day.js';
import { resetForecasts } from '../domain/forecast.js';
import { canExpand, expand, openShop } from '../domain/growth.js';
import { ownerPocket } from '../domain/reports.js';
import { createGame } from '../domain/state.js';
import { FACES } from '../domain/world.js';
import { adaptView } from './adapt.js';
import { autoView } from './auto.js';
import { dialogView, fillByForecast } from './dialogs.js';
import { parseNumber, render } from './dom.js';
import { goodsView } from './goods.js';
import { cashChange, coins, leave, truck } from './fx.js';
import { growthView } from './growth.js';
import { headerView, tabsView } from './header.js';
import { cashText, opText, periodText, serveAllText, serveText } from './messages.js';
import { opsView } from './ops.js';
import { sceneView } from './scene.js';
import { load, save } from './store.js';
import { hideTip, refreshTip } from './tips.js';
import { TASKS, coach, pointTo, reveal, spotlight, tutorView } from './tutor.js';

const FEED_LIMIT = 40;
const VIEWS = { shop: sceneView, goods: goodsView, ops: opsView, auto: autoView, adapt: adaptView, growth: growthView };
const $ = (id) => document.getElementById(id);

const newUi = () => ({ tab: 'shop', shop: 1, feed: [], tasks: {}, tutor: true, greeted: false });
const opsFilters = () => ({ q: '', type: '', shop: null, from: 1, to: null, auto: false, page: 0 });

function newSeed() {
  const fromUrl = parseNumber(new URLSearchParams(location.search).get('seed') ?? '');
  return Number.isNaN(fromUrl) ? Date.now() % 1_000_000 : fromUrl;
}

const app = {
  game: null,
  ui: newUi(),
  dialog: null,
  checked: false,
  openOps: new Set(),
  openAdapt: new Set(),
  forms: { perk: '', district: '', capital: 20000, transferTo: null, transferSum: 5000 },
  filters: {
    goods: { q: '', cat: '', low: false, sort: 'name', dir: 1 },
    ops: opsFilters(),
    report: { shop: null, from: 1, to: null },
    autoShown: 30,
    autoAll: false,
  },
  get growthReady() {
    return canExpand(this.game);
  },
};

const currentShop = () => app.game.shops.find((s) => s.id === app.ui.shop);

// Правка поля завершается в момент нажатия на другую кнопку. Если перерисовать страницу между
// нажатием и отпусканием, кнопка под курсором исчезнет и клик потеряется, поэтому ждём отпускания.
let pressed = false;
let postponed = 0;

function release() {
  pressed = false;
  clearTimeout(postponed);
  postponed = 0;
  draw();
}

document.addEventListener('mousedown', (event) => {
  pressed = !event.target.closest?.('select');
}, true);
document.addEventListener('mouseup', () => {
  pressed = false;
  if (postponed) setTimeout(release);
}, true);

let shownCash = null;
let opener = '';

function draw() {
  if (pressed) {
    if (!postponed) postponed = setTimeout(release, 500);
    return;
  }
  const guide = app.ui.tutor ? coach(app) : null;
  render($('header'), headerView(app));
  render($('tabs'), tabsView(app));
  render($('screen'), VIEWS[app.ui.tab](app));
  const dialog = $('dialog');
  if (app.dialog) {
    render(dialog, dialogView(app, guide));
    if (!dialog.open) {
      hideTip();
      opener = document.activeElement.id;
      dialog.showModal();
    }
  } else if (dialog.open) {
    dialog.close();
  }
  const card = $('tutor');
  const onPage = guide && !app.dialog;
  render(card, onPage ? tutorView(guide) : '');
  card.hidden = !onPage;
  document.body.classList.toggle('with-tutor', Boolean(onPage));
  pointTo(guide);
  refreshTip();

  const { id, cash } = currentShop();
  if (shownCash?.id === id && shownCash.cash !== cash) cashChange(shownCash.cash, cash);
  shownCash = { id, cash };
}

let saveTimer = 0;
let saveFailed = false;

function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const status = save(app.game, app.ui);
  if (status === 'folded') {
    say('info', `Хранилище браузера заполнено: старые дни (по ${app.game.closedDay}-й) свёрнуты во входящие остатки, итоги сохранены.`);
    draw();
  }
  if (status === 'failed' && !saveFailed) {
    say('bad', 'Браузер не дал сохранить игру: хранилище заполнено или запрещено. Играть можно, но после перезагрузки прогресс вернётся к последнему сохранению.');
    draw();
  }
  saveFailed = status === 'failed';
}

function touch() {
  draw();
  if (!saveTimer) saveTimer = setTimeout(saveNow, 200);
}

function toast(kind, text) {
  const item = document.createElement('p');
  item.className = `toast toast--${kind}`;
  const line = document.createElement('span');
  line.textContent = text;
  item.append(line);
  const box = $('toasts');
  box.append(item);
  // Верхний слой: сообщение должно быть видно и поверх открытого окна.
  if (box.showPopover) {
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  while (box.children.length > 2) box.firstElementChild.remove();
  setTimeout(() => item.remove(), { bad: 8000, star: 3500 }[kind] ?? 5000);
}

// Каждое действие попадает и в ленту, и во всплывающее сообщение (его читает экранный диктор).
function say(kind, text, { day = app.game.day, quiet = false } = {}) {
  app.ui.feed.unshift({ day, kind, text });
  app.ui.feed.length = Math.min(app.ui.feed.length, FEED_LIMIT);
  if (!quiet) toast(kind, text);
}

function task(id) {
  if (app.ui.tasks[id]) return;
  app.ui.tasks[id] = true;
  toast('star', `⭐ Задание выполнено: ${TASKS.find((t) => t.id === id).name.toLowerCase()}`);
  if (!app.ui.tutor || TASKS.some((t) => !app.ui.tasks[t.id])) return;
  app.ui.tutor = false;
  app.dialog = { type: 'party', kind: 'tutor', graduated: true };
}

const rectOf = (selector) => document.querySelector(selector)?.getBoundingClientRect();

function openTab(tab) {
  const changed = app.ui.tab !== tab;
  app.ui.tab = tab;
  app.dialog = null;
  touch();
  if (changed) window.scrollTo({ top: 0 });
}

// Общая обработка результата команды: ошибка объясняется, успех описывается.
function apply(result, success) {
  if (!result.ok) {
    say('bad', result.message);
    touch();
    return false;
  }
  success(result);
  touch();
  return true;
}

function serve(customerId) {
  const { face } = currentShop().queue.find((c) => c.id === customerId);
  const from = rectOf(`#c-${customerId}`);
  let sold = false;
  apply(serveCustomer(app.game, app.ui.shop, customerId), (result) => {
    if (result.op) {
      task('sale');
      sold = true;
    }
    say(result.op ? 'sale' : 'bad', serveText(result));
  });
  leave(from, FACES[face], sold);
  if (sold) coins(from);
}

function editRule(productId, patch) {
  apply(setRule(app.game, app.ui.shop, productId, patch), ({ rule }) => {
    if (rule.mode !== 'off') task('rule');
    const check = evaluateRule(app.game, currentShop(), productId);
    const name = PRODUCT[productId].name;
    const text = {
      off: `Автозаказ «${name}» выключен.`,
      fixed: `Правило «${name}»: если вечером остаток не больше ${rule.threshold}, заказать ${rule.qty} шт.`,
      smart: `Правило «${name}»: если запаса меньше чем на 1,5 дня, дозаказать до ${rule.days} дн. по прогнозу.`,
    }[rule.mode];
    say('auto', check.fires ? `${text} При остатке ${check.stock} сработает сегодня вечером: ${check.want} шт.` : text);
  });
}

const actions = {
  tab: ({ tab }) => openTab(tab),
  shop: ({ shop }) => {
    app.ui.shop = Number(shop);
    app.openAdapt.clear();
    touch();
  },
  serve: ({ customer }) => serve(Number(customer)),
  'serve-next': () => serve(currentShop().queue[0].id),
  'serve-all': () => {
    const from = rectOf('.queue');
    const result = serveAll(app.game, app.ui.shop);
    if (result.ops) task('sale');
    say(result.ops ? 'sale' : 'bad', serveAllText(result));
    touch();
    if (result.ops) coins(from, 6);
  },
  live: ({ days }) => {
    const count = Number(days);
    const summary = liveDays(app.game, count);
    task('day');
    if (summary.days >= 7) task('live');
    say(summary.debt.length ? 'bad' : 'info', periodText(summary), { day: summary.to, quiet: true });
    if (summary.folded) say('info', `Журнал большой: дни по ${app.game.closedDay}-й свёрнуты во входящие остатки. Итоги за всё время сохранены.`, { day: summary.to });
    app.dialog = { type: 'summary', s: summary };
    touch();
  },

  'supply-open': () => {
    app.dialog = { type: 'supply', days: 2, qty: fillByForecast(currentShop(), 2) };
    draw();
  },
  fill: () => {
    const { days } = app.dialog;
    if (!(days >= 1 && days <= 30)) return toast('bad', 'Запас: от 1 до 30 дней.');
    app.dialog.qty = fillByForecast(currentShop(), days);
    return draw();
  },
  'fill-clear': () => {
    app.dialog.qty = {};
    draw();
  },
  'fill-fit': () => {
    const { total } = quoteSupply(app.game, app.ui.shop, app.dialog.qty);
    const part = Math.max(0, currentShop().cash) / total;
    for (const id of Object.keys(app.dialog.qty)) app.dialog.qty[id] = Math.floor(app.dialog.qty[id] * part);
    draw();
  },
  supply: () => {
    const ok = apply(orderSupply(app.game, app.ui.shop, app.dialog.qty), ({ op }) => {
      task('supply');
      app.dialog = null;
      say('supply', opText(op));
    });
    if (ok) truck();
  },

  'withdraw-open': () => {
    app.dialog = { type: 'withdraw', sum: 0 };
    draw();
  },
  'deposit-open': () => {
    app.dialog = { type: 'deposit', sum: 0 };
    draw();
  },
  'money-part': ({ part }) => {
    const limit = app.dialog.type === 'withdraw' ? currentShop().cash : ownerPocket(app.game);
    app.dialog.sum = Math.floor(limit * Number(part));
    draw();
  },
  withdraw: () => apply(withdraw(app.game, app.ui.shop, app.dialog.sum), ({ op }) => {
    app.dialog = null;
    say('money', `Вы забрали себе ${rub(-op.money)}. ${cashText(op.moneyBefore, op.moneyAfter)}. Всего забрано: ${rub(ownerPocket(app.game))}. Это не расход магазина.`);
  }),
  deposit: () => apply(deposit(app.game, app.ui.shop, app.dialog.sum, ownerPocket(app.game)), ({ op }) => {
    app.dialog = null;
    say('money', `Вы вложили ${rub(op.money)}. ${cashText(op.moneyBefore, op.moneyAfter)}. Это не выручка.`);
  }),

  sort: ({ key }) => {
    const f = app.filters.goods;
    f.dir = f.sort === key ? -f.dir : 1;
    f.sort = key;
    draw();
  },

  check: () => {
    app.checked = true;
    task('check');
    touch();
  },
  'report-last': ({ days }) => {
    const n = Number(days);
    app.filters.report.from = n ? Math.max(1, app.game.day - n + 1) : 1;
    app.filters.report.to = null;
    draw();
  },
  page: ({ page }) => {
    app.filters.ops.page = Number(page);
    draw();
  },
  'ops-clear': () => {
    app.filters.ops = opsFilters();
    draw();
  },
  'op-toggle': ({ op }) => {
    const id = Number(op);
    if (!app.openOps.delete(id)) app.openOps.add(id);
    draw();
  },
  'op-show': ({ op }) => {
    app.filters.ops = { ...opsFilters(), q: `№${op}` };
    app.openOps.add(Number(op));
    openTab('ops');
    $('ops-title').scrollIntoView({ block: 'start' });
  },
  'summary-ops': () => {
    const { from, to } = app.dialog.s;
    app.filters.ops = { ...opsFilters(), from, to };
    Object.assign(app.filters.report, { shop: null, from, to });
    openTab('ops');
  },

  'rules-all': ({ mode }) => apply(setAllRules(app.game, app.ui.shop, { mode }), () => {
    if (mode !== 'off') task('rule');
    say('auto', `Автозаказ для всех товаров магазина «${currentShop().name}»: ${MODES[mode].toLowerCase()}.`);
  }),
  'auto-more': () => {
    app.filters.autoShown += 50;
    draw();
  },

  'adapt-toggle': ({ product }) => {
    if (!app.openAdapt.delete(product)) {
      app.openAdapt.add(product);
      if (currentShop().forecasts[product].history.length) task('adapt');
    }
    touch();
  },
  'reset-open': ({ scope }) => {
    app.dialog = {
      type: 'confirm', title: 'Сбросить адаптацию?', yes: 'Сбросить', act: 'reset', data: { scope },
      text: `Прогнозы ${scope === 'all' ? 'всех магазинов' : `магазина «${currentShop().name}»`} вернутся к начальным оценкам, история обновлений очистится. Журнал операций, деньги и остатки не изменятся.`,
    };
    draw();
  },
  reset: ({ scope }) => apply(resetForecasts(app.game, scope === 'all' ? null : app.ui.shop), () => {
    app.dialog = null;
    say('info', `Адаптация сброшена${scope === 'all' ? ' во всей сети' : ` в магазине «${currentShop().name}»`}: прогнозы снова равны начальным оценкам. Операций в журнале по-прежнему ${num(app.game.nextOp - 1)}.`);
  }),

  expand: () => apply(expand(app.game, app.ui.shop, app.forms.perk), ({ op, stage }) => {
    app.forms.perk = '';
    app.dialog = null;
    task('grow');
    app.dialog = { type: 'party', kind: 'stage', graduated: Boolean(app.dialog) };
    app.ui.tab = 'shop';
    say('money', `Новый этап: ${stage.name}. ${opText(op)} Открылись новые товары: их полки пока пустые, правила для них выключены.`);
    window.scrollTo({ top: 0 });
  }),
  'open-shop': () => apply(openShop(app.game, app.ui.shop, app.forms.district, app.forms.capital), ({ shop, expansion }) => {
    app.forms.district = '';
    app.ui.shop = shop.id;
    app.ui.tab = 'shop';
    app.dialog = { type: 'party', kind: 'shop', shop: shop.name };
    say('money', `Открыт магазин «${DISTRICT[shop.district].name}»: расход ${rub(-expansion.money)}, стартовый капитал ${rub(shop.cash)} переведён в его кассу. Правила автозаказа скопированы из «${app.game.shops.find((s) => s.id === expansion.shop).name}». Полки пока пустые: примите первую поставку.`);
    window.scrollTo({ top: 0 });
  }),
  transfer: () => {
    const to = app.forms.transferTo && app.forms.transferTo !== app.ui.shop
      ? app.forms.transferTo : app.game.shops.find((s) => s.id !== app.ui.shop).id;
    apply(transfer(app.game, app.ui.shop, to, app.forms.transferSum), ({ out, into }) => {
      say('money', `Перевод ${rub(into.money)}. «${currentShop().name}»: ${num(out.moneyBefore)} → ${rub(out.moneyAfter)}. «${app.game.shops.find((s) => s.id === to).name}»: ${num(into.moneyBefore)} → ${rub(into.moneyAfter)}.`);
    });
  },

  'restart-open': () => {
    app.dialog = {
      type: 'confirm', title: 'Начать игру заново?', yes: 'Начать заново', act: 'restart',
      text: `Будут удалены ${counted(app.game.day - 1, DAYS)} игры и ${counted(app.game.nextOp - 1, OPS)}. Вернуть их нельзя.`,
    };
    draw();
  },
  restart: () => {
    start(createGame(newSeed()), { ...newUi(), greeted: true });
    say('info', 'Новая игра: пустой ларёк, 5 000 ₽ в кассе. Обучение снова включено, начните с поставки.');
    touch();
    window.scrollTo({ top: 0 });
  },
  'dialog-close': () => closeDialog(),

  welcome: ({ tutor }) => {
    app.ui.tutor = tutor === 'on';
    closeDialog();
    if (!app.ui.tutor) toast('info', 'Обучение выключено. Включить его можно кнопкой 🎓 в шапке, памятка под кнопкой ❓.');
  },
  help: () => {
    app.dialog = { type: 'help' };
    draw();
  },
  'tutor-toggle': () => {
    app.dialog = null;
    if (!app.ui.tutor && TASKS.every((t) => app.ui.tasks[t.id])) {
      toast('info', 'Обучение уже пройдено, подсказывать больше нечего. Памятка под кнопкой ❓, а начать всё сначала можно в разделе «Развитие».');
    } else {
      app.ui.tutor = !app.ui.tutor;
      toast('info', app.ui.tutor ? 'Обучение включено: следуйте за подсказками наставника.' : 'Обучение выключено. Включить его снова можно кнопкой 🎓 в шапке.');
    }
    touch();
  },
  // Работает и при выключенном обучении: журнал заданий тоже умеет показать, куда нажать.
  guide: () => {
    pointTo(coach(app));
    spotlight(true);
    reveal();
    document.querySelector('.is-target')?.focus({ preventScroll: true });
  },
};

function closeDialog() {
  if (app.dialog?.type === 'welcome') app.ui.greeted = true;
  app.dialog = null;
  touch();
}

const dayValue = (text, fallback) => {
  const value = parseNumber(text);
  return Number.isNaN(value) ? fallback : Math.max(1, value);
};

const setOps = (patch) => {
  Object.assign(app.filters.ops, patch, { page: 0 });
  draw();
};

const setReport = (patch) => {
  Object.assign(app.filters.report, patch);
  draw();
};

const setGoods = (patch) => {
  Object.assign(app.filters.goods, patch);
  draw();
};

const setForm = (patch) => {
  Object.assign(app.forms, patch);
  draw();
};

const fields = {
  shop: (el) => actions.shop({ shop: el.value }),
  'goods-q': (el) => setGoods({ q: el.value }),
  'goods-cat': (el) => setGoods({ cat: el.value }),
  'goods-sort': (el) => {
    const [sort, dir] = el.value.split(':');
    setGoods({ sort, dir: Number(dir) });
  },
  'goods-low': (el) => setGoods({ low: el.checked }),
  'ops-q': (el) => setOps({ q: el.value }),
  'ops-type': (el) => setOps({ type: el.value }),
  'ops-shop': (el) => setOps({ shop: el.value ? Number(el.value) : null }),
  'ops-from': (el) => setOps({ from: dayValue(el.value, 1) }),
  'ops-to': (el) => setOps({ to: dayValue(el.value, null) }),
  'ops-auto': (el) => setOps({ auto: el.checked }),
  'report-shop': (el) => setReport({ shop: el.value ? Number(el.value) : null }),
  'report-from': (el) => setReport({ from: dayValue(el.value, 1) }),
  'report-to': (el) => setReport({ to: dayValue(el.value, null) }),
  'auto-all': (el) => {
    app.filters.autoAll = el.checked;
    draw();
  },
  price: (el) => apply(setPrice(app.game, app.ui.shop, el.dataset.product, parseNumber(el.value)), ({ before, after }) => {
    const name = PRODUCT[el.dataset.product].name;
    const cost = purchasePrice(app.game, el.dataset.product);
    if (after < cost) say('bad', `Цена «${name}» с утра ${rub(after)}: это ниже закупки (${rub(cost)}), каждая продажа будет в убыток.`);
    else say('info', before === after ? `Цена «${name}» остаётся ${rub(before)}.` : `Цена «${name}»: сегодня ${rub(before)}, со следующего утра ${rub(after)}. ${after > before ? 'Покупать станут реже, но с каждой штуки заработаете больше.' : 'Покупать станут чаще, но с каждой штуки заработаете меньше.'}`);
  }),
  'rule-mode': (el) => editRule(el.dataset.product, { mode: el.value }),
  'rule-threshold': (el) => editRule(el.dataset.product, { threshold: parseNumber(el.value) }),
  'rule-qty': (el) => editRule(el.dataset.product, { qty: parseNumber(el.value) }),
  'rule-days': (el) => editRule(el.dataset.product, { days: parseNumber(el.value) }),
  'supply-qty': (el) => {
    app.dialog.qty[el.dataset.product] = parseNumber(el.value) || 0;
    draw();
  },
  'fill-days': (el) => {
    app.dialog.days = parseNumber(el.value) || '';
    draw();
  },
  'money-sum': (el) => {
    app.dialog.sum = parseNumber(el.value);
    draw();
  },
  perk: (el) => setForm({ perk: el.value }),
  district: (el) => setForm({ district: el.value }),
  capital: (el) => setForm({ capital: parseNumber(el.value) }),
  'transfer-to': (el) => setForm({ transferTo: Number(el.value) }),
  'transfer-sum': (el) => setForm({ transferSum: parseNumber(el.value) }),
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  // Причину недоступности показывает tips.js.
  if (!button.dataset.why) actions[button.dataset.act](button.dataset);
});

for (const type of ['input', 'change']) {
  document.addEventListener(type, (event) => {
    const name = event.target.dataset?.[type];
    if (name) fields[name](event.target);
  });
}

// После ошибки ввода поле должно снова показать действующее значение.
document.addEventListener('focusout', (event) => {
  if (event.target.matches?.('input.num') && event.target.dataset.change) event.target.value = event.target.defaultValue;
});

$('dialog').addEventListener('close', () => {
  if ($('dialog').open) return;
  if (app.dialog) closeDialog();
  // Кнопка, с которой открыли окно, могла быть нарисована заново: возвращаем фокус по id.
  if (document.activeElement === document.body) document.getElementById(opener)?.focus({ preventScroll: true });
});

window.addEventListener('pagehide', () => {
  if (saveTimer) saveNow();
});

function start(game, ui) {
  app.game = game;
  app.ui = ui;
  app.dialog = ui.greeted ? null : { type: 'welcome' };
  app.checked = false;
  shownCash = null;
  app.openOps.clear();
  app.openAdapt.clear();
  app.filters.ops = opsFilters();
  app.filters.report = { shop: null, from: 1, to: null };
}

const saved = load();
if (saved.status === 'ok') {
  // Сохранение без поля greeted сделано до появления обучения: здороваться с таким игроком не нужно.
  start(saved.game, { ...newUi(), greeted: true, ...saved.ui });
  if (saved.game.day > 1) app.ui.tasks.day = true;
  if (TASKS.every((t) => app.ui.tasks[t.id])) app.ui.tutor = false;
} else {
  start(createGame(newSeed()), newUi());
  if (saved.status === 'broken') say('bad', 'Сохранение повреждено или сделано другой версией. Началась новая игра, копия старых данных осталась в хранилище браузера.');
}
touch();
