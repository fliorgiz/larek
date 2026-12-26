// Одна всплывающая подсказка на всю страницу. Текст берётся из атрибута data-tip.
const HOVER_DELAY = 350;
const FOCUS_DELAY = 120;
const GAP = 10;
const EDGE = 8;

const box = document.getElementById('tip');
let anchor = null;
let waiting = null;
let timer = 0;
let keyboard = false;
let touch = false;
// Место последнего нажатия: пока мышь не сдвинулась, новая подсказка под ней не нужна.
let clicked = null;

// Ячейка подсказывает только на узком экране: на широком то же самое объясняет заголовок колонки.
function find(node) {
  const el = node?.closest?.('[data-tip]') ?? null;
  return el?.tagName === 'TD' && matchMedia('(min-width: 961px)').matches ? null : el;
}

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

function place() {
  const a = anchor.getBoundingClientRect();
  const { width, height } = box.getBoundingClientRect();
  const [w, h] = [document.documentElement.clientWidth, window.innerHeight];
  const center = a.left + a.width / 2;
  const left = clamp(center - width / 2, EDGE, w - width - EDGE);
  const above = a.top - height - GAP;
  const below = a.bottom + GAP;
  const up = above >= EDGE || below + height > h - EDGE;
  box.style.left = `${left}px`;
  box.style.top = `${clamp(up ? above : below, EDGE, h - height - EDGE)}px`;
  box.style.setProperty('--arrow', `${clamp(center - left, 14, width - 14)}px`);
  box.classList.toggle('tip--below', !up);
}

export function hideTip() {
  clearTimeout(timer);
  waiting = null;
  if (!anchor) return;
  anchor.removeAttribute('aria-describedby');
  anchor = null;
  if (box.matches(':popover-open')) box.hidePopover();
}

export function showTip(el) {
  hideTip();
  if (!el.isConnected) return;
  anchor = el;
  box.textContent = el.dataset.tip;
  // Верхний слой: показанная последней подсказка видна и поверх открытого окна.
  box.showPopover?.();
  el.setAttribute('aria-describedby', 'tip');
  place();
}

function plan(el, delay) {
  if (el === anchor || el === waiting) return;
  hideTip();
  waiting = el;
  timer = setTimeout(() => showTip(el), delay);
}

// После перерисовки старый элемент исчезает, а вместе с ним и повод для подсказки.
export function refreshTip() {
  if (anchor && !anchor.isConnected) hideTip();
}

document.addEventListener('pointerdown', (event) => {
  touch = event.pointerType !== 'mouse';
  keyboard = false;
}, true);

document.addEventListener('pointerover', (event) => {
  if (event.pointerType !== 'mouse') return;
  if (clicked && Math.hypot(clicked.x - event.clientX, clicked.y - event.clientY) < 2) return;
  const el = find(event.target);
  if (el) plan(el, HOVER_DELAY);
  else hideTip();
});

document.documentElement.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse') hideTip();
});

document.addEventListener('focusin', (event) => {
  const el = find(event.target);
  if (keyboard && el) plan(el, FOCUS_DELAY);
});
document.addEventListener('focusout', hideTip);
window.addEventListener('scroll', hideTip, true);
window.addEventListener('resize', hideTip);

document.addEventListener('keydown', (event) => {
  keyboard = !['Enter', ' '].includes(event.key);
  if (event.key === 'Escape' && anchor) {
    hideTip();
    event.preventDefault();
  }
}, true);

document.addEventListener('click', (event) => {
  clicked = { x: event.clientX, y: event.clientY };
  const el = find(event.target);
  const control = event.target.closest?.('button, input, select, label');
  const explains = el && (el.dataset.why || (el === control && !el.dataset.act) || (!control && touch));
  if (explains) {
    if (touch && el === anchor) hideTip();
    else showTip(el);
    return;
  }
  if (control || !el) hideTip();
});
