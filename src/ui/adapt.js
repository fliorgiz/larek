import { num } from '../format.js';
import { PRODUCT } from '../domain/catalog.js';
import { targetStock } from '../domain/automation.js';
import { ALPHA, HISTORY, MAX_FACTOR, MIN_FACTOR, prior } from '../domain/forecast.js';
import { ask, btn, empty, esc, goods, mentorLine, td, th, tip } from './dom.js';

const TIPS = {
  prior: 'С чего магазин начинал: сколько такого товара в среднем берут по городу за день.',
  now: 'Сколько, по расчёту магазина, возьмут за день именно у вас.',
  dev: 'На сколько прогноз ушёл от начальной оценки. Плюс: у вас берут чаще, чем в среднем по городу. Минус: реже.',
  effect: 'Сколько штук нужно держать на полке по начальной оценке и по выученному прогнозу.',
  days: 'Продажи по дням, на которых прогноз учился.',
  missed: 'Покупатель спросил, а на полке не было.',
  demand: 'Продано плюс упущено: сколько на самом деле хотели купить.',
};

function trend(history) {
  const top = Math.max(1, ...history.flatMap((h) => [h.sold + h.missed, h.after]));
  return `<div class="trend" aria-hidden="true">${history.map((h) => `<span${tip(`День ${h.day}: спросили ${h.sold + h.missed}, из них продано ${h.sold}. Прогноз после дня: ${num(h.after)}.`)}>
    <i class="trend__missed" style="height:${(h.missed / top) * 100}%"></i><i class="trend__sold" style="height:${(h.sold / top) * 100}%"></i><b style="bottom:${(h.after / top) * 100}%"></b><em>${h.day}</em></span>`).join('')}</div>
    <p class="legend"><span class="k k--sold"></span>продано <span class="k k--missed"></span>упущено <span class="k k--line"></span>прогноз после дня</p>`;
}

function details(id, forecast) {
  if (!forecast.history.length) return empty('🌱', 'Данных ещё нет', 'Прогноз обновится при первом закрытии дня.');
  return `${trend(forecast.history)}
    <div class="table-wrap" tabindex="0" role="region" aria-label="История прогноза: ${PRODUCT[id].name}"><table class="table table--tight">
    <thead><tr><th scope="col">День</th><th scope="col" class="r">Продано</th>${th('Упущено', TIPS.missed, 'r')}${th('Спрос', TIPS.demand, 'r')}<th scope="col" class="r">Прогноз до</th><th scope="col" class="r">Прогноз после</th></tr></thead>
    <tbody>${[...forecast.history].reverse().map((h) => `<tr><th scope="row">${h.day}</th><td class="r">${h.sold}</td><td class="r">${h.missed}</td><td class="r"><b>${h.sold + h.missed}</b></td><td class="r">${num(h.before)}</td><td class="r"><b>${num(h.after)}</b></td></tr>`).join('')}</tbody></table></div>`;
}

export function adaptView({ game, ui, openAdapt }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const ids = Object.keys(shop.forecasts);
  const lastReset = game.resets.filter((r) => r.shop === null || r.shop === shop.id).at(-1);
  const learned = shop.forecasts[ids[0]].history.length;
  const change = (id) => shop.forecasts[id].value / prior(game, id) - 1;
  const strongest = learned ? ids.reduce((a, b) => (Math.abs(change(b)) > Math.abs(change(a)) ? b : a)) : null;
  const pct = (x) => `${x > 0 ? '+' : ''}${num(Math.round(x * 100))} %`;

  return `${mentorLine('Здесь видно, чему магазин научился на ваших продажах. От прогноза зависит, сколько он закажет в следующий раз.')}
  <section class="card">
    <div class="head"><h2>Прогноз спроса: ${esc(shop.name)} ${ask('прогноз', 'Прогноз это ожидаемые продажи товара за день. Сначала берём среднее по городу, а потом каждый вечер понемногу сдвигаем к тому, что спросили у вас.')}</h2>
      <div class="bulk">${btn(game.shops.length > 1 ? 'Сбросить для магазина' : 'Сбросить адаптацию', 'reset-open', { data: { scope: 'shop' }, hint: 'Забыть выученное и вернуться к средним оценкам по городу. Деньги, остатки и журнал не изменятся.' })}${game.shops.length > 1 ? btn('Сбросить всё', 'reset-open', { data: { scope: 'all' } }) : ''}</div></div>
    <p class="lead">${strongest ? `Сильнее всего изменился прогноз на «${PRODUCT[strongest].name}»: было ${num(prior(game, strongest))} шт в день по городу, стало ${num(shop.forecasts[strongest].value)} (${pct(change(strongest))}).` : 'Пока магазин работает по средней оценке для города. Закройте день, и прогноз начнёт учиться на реальном спросе.'}</p>
    <div class="how">
      <div><b>1. Сигнал</b><p>Спрос за закрытый день: продано плюс упущено (спросили, но на полке не было).</p></div>
      <div><b>2. Правило ${ask('сглаживание', `Это называется сглаживание. Пример: прогноз 10, а спросили 20. Новый прогноз: 10 + ${num(ALPHA)} × 10 = ${num(10 + ALPHA * 10)}. Прогноз догоняет спрос за несколько дней и не скачет от одного удачного.`)}</b><p>Новый прогноз = прогноз + ${num(ALPHA)} × (спрос дня − прогноз). Один шумный день не ломает картину.</p></div>
      <div><b>3. Границы</b><p>От ${num(MIN_FACTOR)} до ${num(MAX_FACTOR)} начальных оценок. Меняется только при закрытии дня.</p></div>
      <div><b>4. На что влияет</b><p>Подсказка в поставке и заказ по правилу «По прогнозу». Проведённые операции не меняются.</p></div>
    </div>
    ${lastReset ? `<p class="note">Последний сброс: день ${lastReset.day}${lastReset.shop === null ? ', вся сеть' : ''}. Прогнозы начали учиться заново с начальных оценок.</p>` : ''}
    <div class="table-wrap"><table class="table cards">
      <thead><tr><th scope="col">Товар</th>${th('Начальная оценка', TIPS.prior, 'r')}${th('Прогноз сейчас', TIPS.now, 'r')}${th('Отклонение', TIPS.dev)}${th('Что это меняет', TIPS.effect)}${th('Данные', TIPS.days)}</tr></thead>
      <tbody>${ids.map((id) => {
        const f = shop.forecasts[id];
        const base = prior(game, id);
        const d = change(id);
        const width = Math.min(50, Math.abs(d) * 50);
        const { days } = shop.rules[id];
        const open = openAdapt.has(id);
        return `<tr class="${open ? 'is-open' : ''}">
          <th scope="row">${goods(id)}</th>
          ${td('Начальная оценка', TIPS.prior, num(base), 'r')}
          ${td('Прогноз сейчас', TIPS.now, `<b>${num(f.value)}</b>`, 'r')}
          <td data-label="Отклонение"${tip(TIPS.dev)}><span class="dev"><span class="dev__bar" aria-hidden="true"><i class="${d < 0 ? 'neg' : ''}" style="width:${width}%;${d < 0 ? 'right' : 'left'}:50%"></i></span>${pct(d)}</span></td>
          <td data-label="Что это меняет"${tip(TIPS.effect)}>запас на ${days} дн.: было бы ${targetStock(base, days)} шт, сейчас <b>${targetStock(f.value, days)} шт</b></td>
          <td data-label="Данные">${btn(open ? 'Скрыть' : `Дни (${f.history.length})`, 'adapt-toggle', { cls: 'btn--link', data: { product: id }, hint: TIPS.days })}</td></tr>
          ${open ? `<tr class="detail-row"><td colspan="6"><div class="detail">${details(id, f)}</div></td></tr>` : ''}`;
      }).join('')}</tbody></table></div>
    <p class="hint">Хранится до ${HISTORY} последних дней по каждому товару. После перехода на новый этап начальная оценка становится больше (поток вырос), а выученный прогноз догоняет её по факту продаж.</p>
  </section>`;
}
