import { PRODUCT } from '../domain/catalog.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

const lastHtml = new WeakMap();

// Перерисовка куска страницы с сохранением фокуса, курсора и прокрутки внутренних списков.
export function render(el, html) {
  if (lastHtml.get(el) === html) return;
  lastHtml.set(el, html);
  const active = document.activeElement;
  const id = el.contains(active) ? active.id : '';
  const caret = id && active.type === 'text' ? [active.selectionStart, active.selectionEnd] : null;
  const scrolls = [...el.querySelectorAll('[data-scroll]')].map((node) => [node.dataset.scroll, node.scrollTop, node.scrollLeft]);
  el.innerHTML = html;
  for (const [key, top, left] of scrolls) {
    const node = el.querySelector(`[data-scroll="${key}"]`);
    if (node) {
      node.scrollTop = top;
      node.scrollLeft = left;
    }
  }
  if (id) {
    const next = document.getElementById(id);
    next?.focus({ preventScroll: true });
    if (caret && next) next.setSelectionRange(...caret);
  }
}

// Недоступная кнопка остаётся нажимаемой и объясняет причину, а не просто сереет.
export function btn(label, act, { cls = '', why = '', data = {}, id = '' } = {}) {
  const attrs = Object.entries(data).map(([key, value]) => ` data-${key}="${esc(value)}"`).join('');
  const key = id || `b-${act}-${Object.values(data).join('-')}`;
  const off = why ? ` aria-disabled="true" title="${esc(why)}" data-why="${esc(why)}"` : '';
  return `<button type="button" id="${esc(key)}" class="btn ${cls}" data-act="${act}"${attrs}${off}>${label}</button>`;
}

export function options(list, selected) {
  return list.map(([value, label]) => `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

export function numberField(id, value, label, change, data = {}, live = false) {
  const attrs = Object.entries(data).map(([key, v]) => ` data-${key}="${esc(v)}"`).join('');
  return `<input type="text" inputmode="numeric" autocomplete="off" class="num" id="${esc(id)}" value="${esc(value)}" aria-label="${esc(label)}" data-${live ? 'input' : 'change'}="${change}"${attrs}>`;
}

export const goods = (id) => `<span class="goods"><span class="goods__emoji" aria-hidden="true">${PRODUCT[id].emoji}</span>${PRODUCT[id].name}</span>`;

export const parseNumber = (text) => {
  const clean = String(text).replace(/[\s ₽]/g, '');
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

export const empty = (emoji, title, text) => `<div class="empty"><span aria-hidden="true">${emoji}</span><b>${title}</b><p>${text}</p></div>`;
