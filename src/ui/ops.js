import { OPS, counted, num, rub, signedRub } from '../format.js';
import { PRODUCT } from '../domain/catalog.js';
import { MODES } from '../domain/automation.js';
import { TYPES } from '../domain/ledger.js';
import { filterOps, reconcile, report, selectionTotals } from '../domain/reports.js';
import { autoCondition, autoResult, itemsText } from './messages.js';
import { ask, btn, empty, esc, goods, mentorLine, numberField, options, td, th, tip } from './dom.js';

const PAGE = 25;
const TIPS = {
  sum: 'На сколько изменилась касса. Плюс: деньги пришли, минус: ушли.',
  cash: 'Сколько денег было в кассе перед операцией и сколько стало после.',
};

function reportView({ game, filters }) {
  const f = filters.report;
  const to = f.to ?? game.day;
  const r = report(game, { shop: f.shop, from: f.from, to });
  const row = (name, value, cls = '', note = '') => `<div class="line ${cls}"><dt>${name}${note ? `<small>${note}</small>` : ''}</dt><dd>${rub(value)}</dd></div>`;
  return `<section class="card" aria-labelledby="report-title">
    <h2 id="report-title">Отчёт за период ${ask('отчёт', 'Выбираете дни, и мы складываем все операции за них. Результат: выручка минус расходы. Если он отрицательный, возможно, вы просто закупились впрок.')}</h2>
    <div class="filters">
      ${game.shops.length > 1 ? `<label>Магазин<select id="r-shop" data-change="report-shop">${options([['', 'Вся сеть'], ...game.shops.map((s) => [s.id, s.name])], f.shop ?? '')}</select></label>` : ''}
      <label>С дня${numberField('r-from', f.from, 'Отчёт с дня', 'report-from')}</label>
      <label>По день${numberField('r-to', to, 'Отчёт по день', 'report-to')}</label>
      <div class="chips">${btn('Сегодня', 'report-last', { cls: 'btn--small', data: { days: 1 } })}${btn('7 дней', 'report-last', { cls: 'btn--small', data: { days: 7 } })}${btn('Всё время', 'report-last', { cls: 'btn--small', data: { days: 0 } })}</div>
    </div>
    ${r.partial ? `<p class="note note--warn">Дни по ${game.closedDay}-й закрыты и свёрнуты во входящие остатки. В этот период они не вошли: выберите «Всё время» или начните с дня ${game.closedDay + 1}.</p>` : ''}
    <dl class="lines">
      ${row('Выручка', r.revenue, 'line--in', 'сумма всех продаж')}
      ${row('Закупки товара', -r.purchases)}
      ${row('Аренда', -r.rent)}
      ${row('Расширение и открытие магазинов', -r.expansion)}
      ${row('Все расходы', -r.expenses, 'line--sum')}
      ${row('Результат', r.result, `line--total ${r.result < 0 ? 'line--minus' : ''}`, 'выручка минус расходы, по движению денег')}
    </dl>
    <dl class="lines lines--aside">
      ${row('Забрано владельцем', r.withdrawn, '', 'не расход магазина, в результат не входит')}
      ${r.deposited ? row('Вложено владельцем', r.deposited, '', 'не выручка') : ''}
      ${game.shops.length > 1 && f.shop ? row('Переводы: пришло', r.transferIn) + row('Переводы: ушло', r.transferOut, '', 'между своими магазинами, в результат не входят') : ''}
    </dl>
    <p class="hint">Закупка попадает в расходы сразу, в день поставки, даже если товар ещё лежит на полке. Поэтому в день большой закупки результат может быть отрицательным.</p>
  </section>`;
}

function checkView({ game, ui, checked }) {
  const checks = game.shops.map((shop) => [shop, reconcile(game, shop.id)]);
  const ok = checks.every(([, c]) => c.ok);
  const [shop, c] = checks.find(([s]) => s.id === ui.shop);
  const m = c.cash;
  const line = (name, value, sign = '') => `<div class="line"><dt>${name}</dt><dd>${sign}${rub(value)}</dd></div>`;
  return `<section class="card" aria-labelledby="check-title">
    <h2 id="check-title">Сверка с журналом ${ask('сверка', 'Берём деньги и остатки на старте и заново прибавляем и вычитаем каждую операцию. Если получилось столько же, сколько в кассе и на полках, учёт верный.')}</h2>
    <p class="verdict ${ok ? 'verdict--ok' : 'verdict--bad'}">${ok ? '✓ Сходится' : '✗ Есть расхождение'}<small>${game.shops.length > 1 ? `проверено магазинов: ${game.shops.length}` : 'касса и остатки равны пересчёту по операциям'}</small></p>
    ${ok ? '' : `<p class="note note--bad">Не сошлись: ${checks.filter(([, x]) => !x.ok).map(([s, x]) => `«${esc(s.name)}», касса на ${rub(x.cash.diff)}${x.broken.length ? `, операции ${x.broken.slice(0, 5).map((id) => `№${id}`).join(', ')}` : ''}`).join('; ')}.</p>`}
    ${checked ? `
    <h3>Касса${game.shops.length > 1 ? `: ${esc(shop.name)}` : ''}</h3>
    <dl class="lines">
      ${line(game.closedDay ? `Входящий остаток после дня ${game.closedDay}` : 'Начальные деньги', m.opening)}
      ${line('Выручка', m.revenue, '+ ')}${line('Закупки', m.purchases, '− ')}${line('Аренда', m.rent, '− ')}
      ${m.expansion ? line('Расширение', m.expansion, '− ') : ''}${line('Забрано владельцем', m.withdrawn, '− ')}
      ${m.deposited ? line('Вложено владельцем', m.deposited, '+ ') : ''}
      ${m.transferIn ? line('Переводы пришли', m.transferIn, '+ ') : ''}${m.transferOut ? line('Переводы ушли', m.transferOut, '− ') : ''}
      <div class="line line--sum"><dt>Должно быть</dt><dd>${rub(m.expected)}</dd></div>
      <div class="line line--sum"><dt>В кассе</dt><dd>${rub(m.actual)}</dd></div>
      <div class="line line--total ${m.diff ? 'line--minus' : ''}"><dt>Разница</dt><dd>${rub(m.diff)}</dd></div>
    </dl>
    <h3>Остатки, шт</h3>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Сверка остатков" data-scroll="check"><table class="table table--tight">
      <thead><tr><th scope="col">Товар</th><th scope="col" class="r">Было</th><th scope="col" class="r">+ Пришло</th><th scope="col" class="r">− Продано</th><th scope="col" class="r">= Должно</th><th scope="col" class="r">Факт</th></tr></thead>
      <tbody>${c.stock.map((s) => `<tr class="${s.diff ? 'bad' : ''}"><th scope="row">${PRODUCT[s.product].name}</th><td class="r">${num(s.opening)}</td><td class="r">${num(s.supplied)}</td><td class="r">${num(s.sold)}</td><td class="r">${num(s.expected)}</td><td class="r"><b>${num(s.actual)}</b> ${s.diff ? '✗' : '✓'}</td></tr>`).join('')}</tbody></table></div>`
    : btn('Показать расчёт', 'check', { cls: 'btn--dark', hint: 'Покажем пересчёт по шагам: с чего начали, что пришло, что ушло и сколько должно получиться.' })}
    ${game.closedDay ? `<p class="hint">Период по день ${game.closedDay} закрыт: старые операции свёрнуты во входящие остатки, их обороты входят в итоги «за всё время».</p>` : ''}
  </section>`;
}

function detail(game, op) {
  const log = game.autoLog.filter((e) => e.op === op.id);
  return `<div class="detail">
    ${op.items.length ? `<div class="table-wrap"><table class="table table--tight"><thead><tr><th scope="col">Товар</th><th scope="col" class="r">Кол-во</th><th scope="col" class="r">${op.type === 'supply' ? 'Закупка' : 'Цена'}</th><th scope="col" class="r">Сумма</th><th scope="col" class="r">Остаток</th></tr></thead>
      <tbody>${op.items.map((i) => `<tr><th scope="row">${goods(i.product)}</th><td class="r">${i.qty}</td><td class="r">${rub(i.price)}</td><td class="r">${rub(i.sum)}</td><td class="r">${i.stockBefore} → <b>${i.stockAfter}</b></td></tr>`).join('')}</tbody></table></div>` : ''}
    <p>Касса: ${rub(op.moneyBefore)} → <b>${rub(op.moneyAfter)}</b> (${signedRub(op.money)}).${op.items.length ? '' : ' Остатки товаров не изменились.'}</p>
    ${op.auto ? `<p><span class="badge badge--auto">🤖 автозаказ</span> ${log.length ? log.map((e) => `${PRODUCT[e.product].name}: ${autoCondition(e)}, ${autoResult(e)}`).join('; ') : Object.entries(op.rules ?? {}).map(([id, mode]) => `${PRODUCT[id].name}: правило «${MODES[mode].toLowerCase()}»`).join('; ')}.</p>` : ''}
  </div>`;
}

function describe(game, op) {
  if (op.items.length) return itemsText(op.items);
  if (op.note) return esc(op.note);
  if (op.peer) return `${op.type === 'transfer_out' ? 'в' : 'из'} «${esc(game.shops.find((s) => s.id === op.peer).name)}»`;
  return '';
}

function tableView({ game, filters, openOps }) {
  const f = filters.ops;
  const many = game.shops.length > 1;
  const found = filterOps(game, { ...f, to: f.to ?? Infinity });
  const totals = selectionTotals(found);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const page = Math.min(f.page, pages - 1);
  const end = found.length - page * PAGE;
  const rows = found.slice(Math.max(0, end - PAGE), end).reverse();
  const pager = pages > 1 ? `<div class="pager">
      ${btn('← Новее', 'page', { cls: 'btn--small', data: { page: page - 1 }, id: 'page-prev', why: page === 0 ? 'Это самые новые операции.' : '' })}
      <span>Страница ${num(page + 1)} из ${num(pages)}</span>
      ${btn('Старше →', 'page', { cls: 'btn--small', data: { page: page + 1 }, id: 'page-next', why: page >= pages - 1 ? 'Это самые старые операции.' : '' })}
    </div>` : '';
  return `<section class="card" aria-labelledby="ops-title">
    <h2 id="ops-title">История операций</h2>
    <div class="filters">
      <label>Поиск<input type="text" id="o-q" value="${esc(f.q)}" placeholder="Товар или № операции" data-input="ops-q"></label>
      <label>Тип<select id="o-type" data-change="ops-type">${options([['', 'Все'], ...Object.entries(TYPES).map(([id, t]) => [id, t.name])], f.type)}</select></label>
      ${many ? `<label>Магазин<select id="o-shop" data-change="ops-shop">${options([['', 'Все'], ...game.shops.map((s) => [s.id, s.name])], f.shop ?? '')}</select></label>` : ''}
      <label>С дня${numberField('o-from', f.from, 'Операции с дня', 'ops-from')}</label>
      <label>По день${numberField('o-to', f.to ?? '', 'Операции по день', 'ops-to')}</label>
      <label class="check"><input type="checkbox" id="o-auto" data-change="ops-auto"${f.auto ? ' checked' : ''}> Только автоматика</label>
      ${btn('Сбросить', 'ops-clear', { cls: 'btn--small', hint: 'Убрать все условия и показать операции целиком.' })}
    </div>
    <p class="selection" aria-live="polite"><b>${counted(totals.count, OPS)}</b> <span class="in">приход ${rub(totals.income)}</span> <span class="out">расход кассы ${rub(totals.outcome)}</span>${totals.withdrawn ? ` <span>из него забрано владельцем ${rub(totals.withdrawn)}</span>` : ''} <span>итог ${signedRub(totals.balance)}</span></p>
    ${game.closedDay ? `<p class="hint">В журнале подробные записи с дня ${game.closedDay + 1}. Более ранние дни закрыты и свёрнуты.</p>` : ''}
    ${rows.length ? `<div class="table-wrap"><table class="table cards ops">
      <thead><tr>${th('№', 'Номер операции по порядку. Нажмите на номер в строке, чтобы раскрыть подробности.')}<th scope="col">День</th>${many ? '<th scope="col">Магазин</th>' : ''}<th scope="col">Операция</th>${th('Состав', 'Какой товар и сколько штук, или пояснение к операции.')}${th('Сумма', TIPS.sum, 'r')}${th('Касса до и после', TIPS.cash, 'r')}</tr></thead>
      <tbody>${rows.map((op) => {
        const open = openOps.has(op.id);
        return `<tr class="${open ? 'is-open' : ''}">
          <th scope="row"><button type="button" id="op-${op.id}" class="row-toggle" data-act="op-toggle" data-op="${op.id}" aria-expanded="${open}" aria-label="Операция ${op.id}: подробности">${open ? '▾' : '▸'} ${op.id}</button></th>
          <td data-label="День">${op.day}</td>${many ? `<td data-label="Магазин">${esc(game.shops.find((s) => s.id === op.shop).name)}</td>` : ''}
          <td data-label="Операция"><span><span class="type type--${op.type}">${TYPES[op.type].name}</span>${op.auto ? ` <span class="badge badge--auto"${tip('Эту поставку заказало правило автозаказа.')}>🤖 авто</span>` : ''}</span></td>
          <td data-label="Состав" class="what">${describe(game, op)}</td>
          ${td('Сумма', TIPS.sum, `<b>${signedRub(op.money)}</b>`, `r ${op.money > 0 ? 'in' : 'out'}`)}
          ${td('Касса', TIPS.cash, `${num(op.moneyBefore)} → ${num(op.moneyAfter)}`, 'r')}
        </tr>${open ? `<tr class="detail-row"><td colspan="${many ? 7 : 6}">${detail(game, op)}</td></tr>` : ''}`;
      }).join('')}</tbody></table></div>${pager}`
    : game.ops.length ? empty('🔎', 'Ничего не найдено', 'Под такие условия не подходит ни одна операция. Измените или сбросьте фильтры.')
      : empty('🧾', 'Операций ещё нет', 'Примите поставку на экране «Магазин»: первая запись появится здесь.')}
  </section>`;
}

export const opsView = (app) => `${mentorLine('Здесь видно, куда ушли деньги. Каждая продажа, поставка и аренда записана, поэтому любую цифру можно проверить.')}
  <div class="two">${reportView(app)}${checkView(app)}</div>${tableView(app)}`;
