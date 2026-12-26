import { num, rub } from '../format.js';
import { CATEGORIES, PRODUCT, PRODUCTS, STAGES, maxPrice, purchasePrice } from '../domain/catalog.js';
import { MODES } from '../domain/automation.js';
import { btn, empty, goods, mentorLine, numberField, options, td, th, tip } from './dom.js';

const daysLeft = (shop, id) => shop.stock[id] / shop.forecasts[id].value;

const SORTS = {
  name: (g, s, id) => PRODUCT[id].name,
  stock: (g, s, id) => s.stock[id],
  days: (g, s, id) => daysLeft(s, id),
  cost: (g, s, id) => purchasePrice(g, id),
  price: (g, s, id) => s.prices[id],
  forecast: (g, s, id) => s.forecasts[id].value,
};

// На узком экране шапки таблицы нет, поэтому сортировка вынесена в список.
const SORT_OPTIONS = [['name:1', 'По названию'], ['days:1', 'Сначала заканчиваются'], ['stock:-1', 'Сначала большой остаток'], ['forecast:-1', 'Сначала ходовые'], ['price:-1', 'Сначала дорогие']];

const MODES_TIP = 'Выключено: заказываете сами. По остатку: когда товара мало, закажет фиксированное количество. По прогнозу: дозакажет до запаса на несколько дней.';

const TIPS = {
  name: 'Название и категория товара.',
  stock: 'Сколько штук сейчас лежит на полке.',
  days: 'На сколько дней хватит остатка, если будут брать по прогнозу.',
  cost: 'Сколько вы платите поставщику за одну штуку.',
  price: 'Сколько платит покупатель. Новая цена начнёт действовать со следующего утра: сегодняшние покупатели пришли на сегодняшние ценники. Чем цена выше рекомендованной, тем реже берут.',
  forecast: 'Сколько штук, по расчёту магазина, купят за день. Уточняется каждый вечер по продажам.',
  auto: MODES_TIP,
};

export function goodsView({ game, ui, filters }) {
  const shop = game.shops.find((s) => s.id === ui.shop);
  const f = filters.goods;
  const all = Object.keys(shop.stock);
  const q = f.q.trim().toLowerCase();
  const value = SORTS[f.sort];
  const rows = all
    .filter((id) => (!q || PRODUCT[id].name.toLowerCase().includes(q)) && (!f.cat || PRODUCT[id].category === f.cat) && (!f.low || shop.stock[id] <= shop.forecasts[id].value))
    .sort((a, b) => {
      const [x, y] = [value(game, shop, a), value(game, shop, b)];
      return (typeof x === 'string' ? x.localeCompare(y, 'ru') : x - y) * f.dir;
    });
  const units = all.reduce((acc, id) => acc + shop.stock[id], 0);
  const worth = all.reduce((acc, id) => acc + shop.stock[id] * purchasePrice(game, id), 0);
  const locked = PRODUCTS.filter((p) => p.tier > game.stage);
  const head = (key, label, cls = '') => `<th scope="col" class="${cls}" aria-sort="${f.sort === key ? (f.dir > 0 ? 'ascending' : 'descending') : 'none'}">
    <button type="button" id="sort-${key}" data-act="sort" data-key="${key}"${tip(`${TIPS[key]} Нажмите, чтобы отсортировать.`)}>${label}<span aria-hidden="true">${f.sort === key ? (f.dir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`;

  return `${mentorLine('Здесь видно, что скоро закончится, и здесь меняют цены. Дешевле: берут чаще. Дороже: больше прибыль с каждой штуки.')}
  <section class="card">
    <div class="head"><h2>Товары: ${shop.name}</h2>${btn('<span aria-hidden="true">🚚</span> Принять поставку', 'supply-open', { cls: 'btn--dark', why: shop.cash < 0 ? 'Касса в минусе: заказы недоступны.' : '', hint: 'Откроется заказ у поставщика, количество уже подобрано по прогнозу.' })}</div>
    <p class="hint">На полках ${num(units)} шт, по закупочным ценам это ${rub(worth)}. Новая цена действует со следующего утра.</p>
    <div class="filters">
      <label>Поиск<input type="text" id="g-q" value="${f.q.replace(/"/g, '&quot;')}" placeholder="Название товара" data-input="goods-q"></label>
      <label>Категория<select id="g-cat" data-change="goods-cat">${options([['', 'Все'], ...Object.entries(CATEGORIES)], f.cat)}</select></label>
      <label class="sorting">Сортировка<select id="g-sort" data-change="goods-sort">${options(SORT_OPTIONS, `${f.sort}:${f.dir}`)}</select></label>
      <label class="check"${tip('Показать только товары, которых осталось меньше, чем берут за день.')}><input type="checkbox" id="g-low" data-change="goods-low"${f.low ? ' checked' : ''}> Мало на складе</label>
    </div>
    ${rows.length ? `<div class="table-wrap"><table class="table cards">
      <thead><tr>${head('name', 'Товар')}${head('stock', 'Остаток', 'r')}${head('days', 'Хватит на', 'r')}${head('cost', 'Закупка', 'r')}${head('price', 'Цена', 'r')}${head('forecast', 'Прогноз в день', 'r')}${th('Автозаказ', TIPS.auto)}</tr></thead>
      <tbody>${rows.map((id) => {
        const p = PRODUCT[id];
        const stock = shop.stock[id];
        const low = stock <= shop.forecasts[id].value;
        const next = shop.nextPrices[id];
        return `<tr>
          <th scope="row">${goods(id)}<small>${CATEGORIES[p.category]}</small></th>
          <td data-label="Остаток" class="r"${tip(TIPS.stock)}>${low ? `<span class="badge badge--warn">${stock === 0 ? 'нет' : 'мало'}</span> ` : ''}<b>${stock}</b> шт</td>
          ${td('Хватит на', TIPS.days, `${num(daysLeft(shop, id))} дн.`, 'r')}
          ${td('Закупка', TIPS.cost, rub(purchasePrice(game, id)), 'r')}
          <td data-label="Цена" class="r"${tip(TIPS.price)}><span class="price">${numberField(`price-${id}`, next ?? shop.prices[id], `Цена: ${p.name}`, 'price', { product: id })} ₽</span>
            <small>${next ? `сегодня ${shop.prices[id]}, с утра ${next}` : `рекомендуем ${p.price}, до ${maxPrice(id)}`}</small></td>
          ${td('Прогноз в день', TIPS.forecast, `${num(shop.forecasts[id].value)} шт`, 'r')}
          <td data-label="Автозаказ"${tip(TIPS.auto)}><select id="gm-${id}" aria-label="Автозаказ: ${p.name}" data-change="rule-mode" data-product="${id}">${options(Object.entries(MODES), shop.rules[id].mode)}</select></td>
        </tr>`;
      }).join('')}</tbody></table></div>` : empty('🔎', 'Ничего не найдено', 'Измените поиск или снимите фильтры.')}
    ${locked.length ? `<p class="hint locked">Откроются позже: ${[1, 2].filter((t) => t > game.stage).map((t) => `${STAGES[t].name.toLowerCase()}: ${locked.filter((p) => p.tier === t).map((p) => `${p.emoji} ${p.name.toLowerCase()}`).join(', ')}`).join('; ')}.</p>` : ''}
  </section>`;
}
