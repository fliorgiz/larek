import { num } from '../format.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function spawn(parent, cls, text, style = {}) {
  const node = document.createElement('span');
  node.className = `fx fx--${cls}`;
  node.setAttribute('aria-hidden', 'true');
  node.textContent = text;
  for (const [key, value] of Object.entries(style)) node.style.setProperty(key, value);
  node.addEventListener('animationend', () => node.remove());
  parent.append(node);
}

const middle = (rect) => [rect.left + rect.width / 2, rect.top + rect.height / 2];

export function truck() {
  const scene = document.querySelector('.scene');
  if (scene && !calm()) spawn(scene, 'truck', '🚚');
}

// Монеты летят от места продажи к счётчику кассы.
export function coins(from, count = 1) {
  const cash = document.getElementById('cash-value');
  if (!from || !cash || calm()) return;
  const [x, y] = middle(from);
  const [toX, toY] = middle(cash.getBoundingClientRect());
  for (let i = 0; i < count; i += 1) {
    spawn(document.body, 'coin', '🪙', {
      left: `${x}px`, top: `${y}px`, '--dx': `${toX - x}px`, '--dy': `${toY - y}px`, 'animation-delay': `${i * 70}ms`,
    });
  }
}

export function leave(from, face, happy) {
  if (!from || calm()) return;
  spawn(document.body, 'leave', `${face}${happy ? '🛍️' : '💢'}`, { left: `${from.left}px`, top: `${from.bottom - 56}px` });
}

let roll = 0;

// Счётчик кассы докручивается до нового значения, рядом всплывает разница.
export function cashChange(before, after) {
  const value = document.getElementById('cash-value');
  if (!value || calm()) return;
  const rect = value.getBoundingClientRect();
  const diff = after - before;
  spawn(document.body, `delta ${diff > 0 ? 'fx--up' : 'fx--down'}`, `${diff > 0 ? '+' : ''}${num(diff)}`, {
    right: `${document.documentElement.clientWidth - rect.right}px`, top: `${rect.bottom}px`,
  });
  value.parentElement.classList.add('is-bump');
  cancelAnimationFrame(roll);
  const start = performance.now();
  const step = (now) => {
    const part = Math.min(1, Math.max(0, (now - start) / 600));
    value.textContent = `${num(Math.round(before + diff * (1 - (1 - part) ** 3)))} ₽`;
    if (part < 1) roll = requestAnimationFrame(step);
  };
  roll = requestAnimationFrame(step);
}
