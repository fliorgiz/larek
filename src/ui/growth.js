import { num, rub } from '../format.js';
import { DISTRICTS, MIN_CAPITAL, OPEN_COST, PERKS, STAGES } from '../domain/catalog.js';
import { availablePerks, stageProgress } from '../domain/growth.js';
import { ask, btn, esc, mentorLine, numberField, options, tip, tipFocus } from './dom.js';
import { STAGE_ICONS } from './header.js';

const stageCard = (stage, i, game) => {
  const status = i < game.stage ? 'пройден' : i === game.stage ? 'вы здесь' : 'впереди';
  return `<li class="stage-card ${i === game.stage ? 'stage-card--now' : ''} ${i > game.stage ? 'stage-card--next' : ''}">
    <span class="stage-card__icon" aria-hidden="true">${STAGE_ICONS[i]}</span><b>${i + 1}. ${stage.name}</b><small>${status}</small>
    <ul>${stage.unlocks.map((u) => `<li>${u}</li>`).join('')}</ul></li>`;
};

const CONDITION_TIPS = {
  revenue: 'Сумма всех продаж с первого дня. Она только растёт: рано или поздно условие выполнится.',
  cash: 'Живые деньги в кассе: ими вы заплатите за расширение. Если всё ушло на товар, подождите пару дней продаж.',
};

function nextStage({ game, ui, forms }, shop) {
  const progress = stageProgress(game, shop.id);
  if (!progress) return '';
  const { next, conditions } = progress;
  const missing = conditions.find((c) => !c.done);
  const why = missing ? `${missing.label}: ${rub(missing.value)} из ${rub(missing.need)}.` : forms.perk ? '' : 'Выберите одно улучшение.';
  return `<section class="card">
    <h2>Следующий этап: ${next.name}</h2>
    <div class="goals">${conditions.map((c) => `<div class="goal ${c.done ? 'goal--done' : ''}"${tipFocus(CONDITION_TIPS[c.id])}>
      <p><b>${c.done ? '✓ ' : ''}${c.label}</b><span>${rub(c.value)} из ${rub(c.need)}</span></p>
      <div class="progress" role="progressbar" aria-label="${c.label}" aria-valuemin="0" aria-valuemax="${c.need}" aria-valuenow="${Math.max(0, Math.min(c.value, c.need))}"><i style="width:${Math.max(0, Math.min(100, (c.value / c.need) * 100))}%"></i></div></div>`).join('')}</div>
    <p class="hint">Расширение стоит ${rub(next.cost)} и оплачивается из кассы${game.shops.length > 1 ? ` «${esc(shop.name)}»` : ''}. Оставьте деньги на товар: спрос вырастет на следующее утро.</p>
    <fieldset class="perks" id="perks"><legend>Одно улучшение на выбор, навсегда</legend>
      ${availablePerks(game).map((p) => `<label class="perk"><input type="radio" name="perk" id="perk-${p.id}" value="${p.id}" data-change="perk"${forms.perk === p.id ? ' checked' : ''}><span class="perk__emoji" aria-hidden="true">${p.emoji}</span><span><b>${p.name}</b><small>${p.text}</small></span></label>`).join('')}
    </fieldset>
    ${btn(`Перейти на этап «${next.name}» за ${rub(next.cost)}`, 'expand', { cls: 'btn--main', why, hint: `Спишем ${rub(next.cost)} из кассы. Завтра придёт больше покупателей, а аренда станет ${rub(next.rent)} в день.` })}
    ${why ? `<p class="hint">Пока нельзя. ${why}</p>` : ''}
  </section>`;
}

function network({ game, forms }, shop) {
  if (game.stage < 2) return '';
  const others = game.shops.filter((s) => s.id !== shop.id);
  const free = DISTRICTS.filter((d) => !game.shops.some((s) => s.district === d.id));
  const need = OPEN_COST + (Number.isNaN(forms.capital) ? 0 : forms.capital);
  const why = !forms.district ? 'Выберите район.' : shop.cash < need ? `Нужно ${rub(need)}, в кассе «${shop.name}» ${rub(shop.cash)}.` : '';
  return `<section class="card">
    <h2>Новый магазин</h2>
    ${free.length ? `<p class="hint">Открытие стоит ${rub(OPEN_COST)} (это расход). Стартовый капитал не меньше ${rub(MIN_CAPITAL)} переводится новому магазину на первую закупку (это не расход, деньги остаются в сети). Платит магазин «${esc(shop.name)}». Новый магазин начинает со средней оценки спроса и выучивает свой район за несколько дней.</p>
    <fieldset class="perks"><legend>Район</legend>
      ${free.map((d) => `<label class="perk"><input type="radio" name="district" id="district-${d.id}" value="${d.id}" data-change="district"${forms.district === d.id ? ' checked' : ''}><span class="perk__emoji" aria-hidden="true">📍</span><span><b>${d.name}</b><small>${d.hint}</small></span></label>`).join('')}
    </fieldset>
    <div class="filters"><label${tip('Эти деньги переедут в кассу нового магазина: на первую закупку и аренду.')}>Стартовый капитал, ₽${numberField('capital', Number.isNaN(forms.capital) ? '' : forms.capital, 'Стартовый капитал', 'capital')}</label></div>
    ${btn(`Открыть магазин, всего ${rub(need)}`, 'open-shop', { cls: 'btn--main', why, hint: 'Новый магазин откроется сразу: своя касса, полки и очередь. Правила автозаказа скопируются.' })}
    ${why ? `<p class="hint">Пока нельзя. ${why}</p>` : ''}` : '<p>Все районы города заняты вашими магазинами.</p>'}
  </section>
  <section class="card">
    <h2>Перевод между магазинами ${ask('перевод', 'Деньги просто переезжают из одной вашей кассы в другую. Выручка и расходы не меняются.')}</h2>
    ${others.length ? `<p class="hint">Деньги остаются в сети: перевод не выручка и не расход.</p>
    <div class="filters">
      <label>Откуда<output>${esc(shop.name)}, ${rub(shop.cash)}</output></label>
      <label>Куда<select id="t-to" data-change="transfer-to">${options(others.map((s) => [s.id, `${s.name}, ${rub(s.cash)}`]), forms.transferTo ?? others[0].id)}</select></label>
      <label>Сумма, ₽${numberField('t-sum', Number.isNaN(forms.transferSum) ? '' : forms.transferSum, 'Сумма перевода', 'transfer-sum')}</label>
      ${btn('Перевести', 'transfer', { cls: 'btn--dark', hint: 'Деньги сразу окажутся в кассе другого магазина.', why: shop.cash <= 0 ? 'В кассе нет денег для перевода.' : '' })}
    </div>` : '<p class="hint">Переводы появятся, когда откроете второй магазин.</p>'}
  </section>`;
}

export function growthView(app) {
  const { game, ui } = app;
  const shop = game.shops.find((s) => s.id === ui.shop);
  return `${mentorLine('Здесь видно, сколько осталось до следующего уровня и что он даст. Выполните условия, выберите улучшение и растите.')}
  <section class="card"><h2>Путь к сети</h2><ol class="stages">${STAGES.map((s, i) => stageCard(s, i, game)).join('')}</ol>
    ${game.perks.length ? `<p class="hint">Ваши улучшения: ${PERKS.filter((p) => game.perks.includes(p.id)).map((p) => `${p.emoji} ${p.name} (${p.text.toLowerCase()})`).join('; ')}.</p>` : ''}</section>
  ${nextStage(app, shop)}${network(app, shop)}
  <section class="card card--quiet"><h2>Начать заново</h2><p class="hint">Удалит все магазины, журнал операций и прогнозы. Номер мира сейчас: ${num(game.seed)}.</p>${btn('Начать игру заново', 'restart-open', { cls: 'btn--danger', hint: 'Сначала спросим подтверждение. Обучение включится снова с первого шага.' })}</section>`;
}
