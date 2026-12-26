import { TIMES, counted, num, rub } from '../format.js';
import { STAGES } from '../domain/catalog.js';
import { quoteSupply } from '../domain/commands.js';
import { stageProgress } from '../domain/growth.js';
import { MENTOR, btn } from './dom.js';


const toShop = (text) => ({ target: '#tab-shop', text: `${text} Вернитесь в раздел 🏪 «Магазин».` });

// Шаг обучения это задание из журнала. guide по состоянию игры говорит, что сделать сейчас и куда нажать.
export const TASKS = [
  {
    id: 'supply', name: 'Принять поставку', why: 'Полки пустые: без товара продавать нечего.',
    guide: ({ tab }) => (tab !== 'shop' ? toShop('Начнём с товара.') : {
      target: '#b-supply-open-', text: 'Полки пустые, продавать нечего. Нажмите «Принять поставку»: товар сразу приедет, деньги спишутся из кассы.',
    }),
  },
  {
    id: 'sale', name: 'Продать покупателю', why: 'Остаток на полке уменьшится, касса вырастет.',
    guide: ({ tab, shop }) => {
      if (tab !== 'shop') return toShop('Очередь ждёт!');
      if (!Object.values(shop.stock).some(Boolean)) return { target: '#b-supply-open-', text: 'На полках ничего не осталось. Сначала примите поставку, потом продадим.' };
      if (!shop.queue.length) return { target: '#b-live-1', text: 'Очередь закончилась. Закройте день: утром придут новые покупатели.' };
      return { target: '#b-serve-next-', text: 'Товар на полках, очередь ждёт! Нажмите «Продать» (или на самого покупателя): остаток уменьшится, касса вырастет.' };
    },
  },
  {
    id: 'day', name: 'Закрыть день', why: 'Вечером платим аренду, а утром приходят новые покупатели.',
    guide: ({ tab, game }) => (tab !== 'shop' ? toShop('Пора заканчивать день.') : {
      target: '#b-live-1', text: `Первые деньги есть! Продавайте дальше или закройте день: остальных обслужим сами, спишем аренду ${rub(STAGES[game.stage].rent)}, утром придут новые люди.`,
    }),
  },
  {
    id: 'rule', name: 'Включить автозаказ', why: 'Вечером магазин сам закажет то, что заканчивается.',
    guide: ({ tab }) => (tab !== 'auto' ? {
      target: '#tab-auto', text: 'Закупать руками каждый день утомительно. Откройте раздел 🤖 «Автоматизация»: поручим закупку магазину.',
    } : {
      target: '#b-rules-all-smart', text: 'Нажмите «По прогнозу для всех товаров»: каждый вечер магазин сам дозакажет то, что скоро закончится.',
    }),
  },
  {
    id: 'live', name: 'Прожить 7 дней', why: 'Посмотрите, как магазин работает сам.',
    guide: ({ tab }) => (tab !== 'shop' ? toShop('Автозаказ включён, магазин справится сам.') : {
      target: '#b-live-7', text: 'Промотаем неделю: магазин сам продаёт, платит аренду и заказывает товар. Нажмите «Прожить 7 дней».',
    }),
  },
  {
    id: 'check', name: 'Сверить итоги с журналом', why: 'Убедитесь, что ни один рубль не потерялся.',
    guide: ({ tab }) => (tab !== 'ops' ? {
      target: '#tab-ops', text: 'Неделя позади! Проверим, что деньги не потерялись: откройте раздел 🧾 «Операции».',
    } : {
      target: '#b-check-', text: 'Нажмите «Показать расчёт»: кассу и остатки пересчитаем заново по журналу, всё должно сойтись.',
    }),
  },
  {
    id: 'adapt', name: 'Посмотреть, как изменился прогноз', why: 'Магазин выучил, что берут именно у вас.',
    guide: ({ tab, shop }) => {
      if (tab !== 'adapt') return { target: '#tab-adapt', text: `${tab === 'ops' ? 'Расчёт готов: журнал и касса сходятся. ' : ''}Теперь посмотрим, чему магазин научился: откройте раздел 📈 «Адаптация».` };
      if (!Object.values(shop.forecasts)[0].history.length) return { target: '#tab-shop', text: 'Здесь пока нет данных: прогноз учится при закрытии дня. Вернитесь в 🏪 «Магазин» и закройте день.' };
      return { target: '[data-act="adapt-toggle"]', text: 'Слева средняя оценка по городу, рядом то, что берут именно у вас. Нажмите «Дни»: увидите, на каких продажах прогноз учился.' };
    },
  },
  {
    id: 'grow', name: 'Расшириться до магазина', why: 'Больше товаров, больше покупателей и одно улучшение на выбор.',
    guide: ({ tab, game, shop, forms }) => {
      const { conditions, next } = stageProgress(game, shop.id);
      const [revenue, cash] = conditions;
      if (!conditions.every((c) => c.done)) {
        const need = `Для этапа «${next.name}» нужны выручка ${rub(revenue.need)} (есть ${num(revenue.value)}) и ${rub(cash.need)} в кассе (есть ${num(cash.value)}).`;
        return tab !== 'shop' ? toShop(need) : { target: '#b-live-7', text: `${need} Проживите ещё 7 дней.` };
      }
      if (tab !== 'growth') return { target: '#tab-growth', text: 'Денег хватает, пора расти! Откройте раздел 🏗️ «Развитие».' };
      if (!forms.perk) return { target: '#perks .perk', text: 'Выберите одно улучшение из трёх, оно останется навсегда. Для начала хороша «Яркая вывеска»: придёт больше людей.' };
      return { target: '#b-expand-', text: `Отличный выбор! Осталось заплатить ${rub(next.cost)} и открыть настоящий магазин.` };
    },
  },
];

function supplyGuide({ game, shop, dialog }) {
  const quote = quoteSupply(game, shop.id, dialog.qty);
  if (quote.shortage) return { target: '#b-fill-fit-', text: 'Денег не хватает. Нажмите «Уложиться в кассу».' };
  if (!quote.total) return { target: '#b-fill-', text: 'Заказ пустой. Нажмите «Заполнить»: количество подберём по прогнозу спроса.' };
  return { target: '#b-supply-', text: `Количество уже подобрано по прогнозу спроса, менять ничего не нужно. Закупка на ${rub(quote.total)}, в кассе останется ${rub(quote.cashAfter)}. Подтверждайте!` };
}

function summaryGuide({ dialog: { s } }) {
  const orders = s.auto.done + s.auto.cut;
  const text = s.debt.length ? 'Денег на аренду не хватило, касса ушла в минус. Продайте остатки, и всё наладится.'
    : s.expandReady ? 'Условия следующего этапа выполнены, можно расширяться!'
      : s.days === 1 ? 'Это итог дня: сколько продали и сколько ушло на товар и аренду. «Упущено»: это спросили, а на полке не было.'
        : `Магазин работал сам: автозаказ сработал ${counted(orders, TIMES)}, а прогноз подстроился под ваших покупателей. «Упущено»: это спросили, а на полке не было.`;
  return { target: '#dialog-ok', text: `${text} Нажмите «Продолжить».` };
}

const DIALOG_GUIDES = { supply: supplyGuide, summary: summaryGuide };

// Текущий шаг: номер, реплика и селектор цели. null: подсказывать нечего.
export function coach({ game, ui, dialog, forms }) {
  const index = TASKS.findIndex((t) => !ui.tasks[t.id]);
  if (index < 0) return null;
  const shop = game.shops.find((s) => s.id === ui.shop);
  const state = { game, shop, tab: ui.tab, dialog, forms };
  const guide = dialog ? DIALOG_GUIDES[dialog.type]?.(state) : TASKS[index].guide(state);
  return guide ? { ...guide, id: TASKS[index].id, step: index + 1 } : null;
}

export const tutorView = (guide) => `<div class="tutor__card">
  <span class="tutor__face" aria-hidden="true">${MENTOR.face}</span>
  <div class="tutor__head"><b>${MENTOR.name}</b><span class="tutor__step">Шаг ${guide.step} из ${TASKS.length}</span></div>
  <p class="tutor__text">${guide.text}</p>
  <div class="tutor__foot">${btn('Показать, где', 'guide', { cls: 'btn--small btn--gold' })}${btn('Выключить обучение', 'tutor-toggle', { cls: 'btn--link', id: 'tutor-off' })}</div>
</div>`;

const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const target = () => document.querySelector('.is-target');
const card = document.getElementById('tutor');

// На телефоне всплывающие сообщения встают над карточкой, для этого им нужен её верхний край.
const setToastEdge = () => document.body.style.setProperty('--tutor-edge', card.hidden ? '' : `${innerHeight - card.getBoundingClientRect().top}px`);

// Карточка стоит справа внизу и переходит налево, если справа она закрыла бы цель.
function placeCard() {
  document.body.classList.remove('tutor-left');
  setToastEdge();
  const el = target();
  if (card.hidden || !el || innerWidth <= 720 || !hits(card.getBoundingClientRect(), el.getBoundingClientRect())) return;
  document.body.classList.add('tutor-left');
  if (hits(card.getBoundingClientRect(), el.getBoundingClientRect())) document.body.classList.remove('tutor-left');
}

export function reveal() {
  const el = target();
  if (!el || el.closest('.tabs, dialog')) return;
  const rect = el.getBoundingClientRect();
  const sticky = document.querySelector(innerWidth <= 720 ? '.topbar' : '.tabs').getBoundingClientRect();
  const top = Math.max(0, sticky.bottom) + 12;
  const bottom = (card.hidden ? innerHeight - (innerWidth <= 720 ? 70 : 0) : card.getBoundingClientRect().top) - 24;
  if (rect.top >= top && rect.bottom <= bottom) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Высокую цель показываем с начала, остальные ставим в середину свободного места.
  const shift = rect.height > bottom - top ? rect.top - top : (rect.top + rect.bottom - top - bottom) / 2;
  window.scrollBy({ top: shift, behavior: smooth ? 'smooth' : 'auto' });
}

// Затемнение вокруг цели: появляется на новом шаге и по «Показать, где», уходит с первым же действием игрока.
// Нажатия оно не перехватывает: это только свет, играть можно и сквозь него.
const spot = document.getElementById('spot');
const SPOT_PAD = 12;

function placeSpot() {
  if (!document.body.classList.contains('spot-on')) return;
  const el = target();
  if (!el || el.closest('dialog')) {
    document.body.classList.remove('spot-on');
    return;
  }
  const r = el.getBoundingClientRect();
  // На телефоне вкладки стоят вплотную: широкое окно света задело бы соседние.
  const tab = innerWidth <= 720 && Boolean(el.closest('.tabs'));
  const pad = tab ? 3 : SPOT_PAD;
  spot.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
  spot.classList.toggle('spot--tab', tab);
}

export function spotlight(on) {
  document.body.classList.toggle('spot-on', on);
  placeSpot();
}

let shown = '';

// Страница рисуется заново целиком, поэтому подсветка ставится после каждой перерисовки.
export function pointTo(guide) {
  target()?.classList.remove('is-target');
  if (guide) document.querySelector(guide.target)?.classList.add('is-target');
  placeCard();
  const key = guide ? `${guide.id} ${guide.target}` : '';
  if (key && key !== shown) {
    requestAnimationFrame(reveal);
    spotlight(true);
  } else if (key) placeSpot();
  else spotlight(false);
  shown = key;
}

addEventListener('scroll', placeCard, { passive: true });
addEventListener('resize', placeCard);
addEventListener('scroll', placeSpot, { passive: true, capture: true });
addEventListener('resize', placeSpot);
for (const type of ['pointerdown', 'keydown', 'wheel']) addEventListener(type, () => spotlight(false), { passive: true, capture: true });
