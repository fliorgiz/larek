import { DISTRICT, PERKS, PRODUCT, STAGES, productsAt, weekday } from './catalog.js';
import { random, randomInt, shuffle } from './rng.js';

export const FACES = ['👩', '👨', '🧑', '👵', '👴', '👧', '👦', '👷', '👮', '🧔', '👱', '🧕'];
const ELASTICITY = 2;

export function priceFactor(productId, price) {
  return Math.min(1.8, Math.max(0.05, (PRODUCT[productId].price / price) ** ELASTICITY));
}

// Истинный спрос. Интерфейс его не показывает: игрок и прогноз видят только продажи и отказы.
export function expectedDemand(state, shop, productId) {
  const product = PRODUCT[productId];
  const taste = DISTRICT[shop.district].taste[productId] ?? 1;
  const perks = PERKS.reduce((acc, perk) => (state.perks.includes(perk.id) ? acc * perk.demand(product) : acc), 1);
  return product.base * STAGES[state.stage].flow * taste * perks
    * priceFactor(productId, shop.prices[productId]) * weekday(state.day).factor;
}

function chunkSize(state) {
  const r = random(state);
  if (r < 0.65) return 1;
  return r < 0.92 ? 2 : 3;
}

export function makeQueue(state, shop) {
  const chunks = [];
  for (const { id } of productsAt(state.stage)) {
    const noisy = expectedDemand(state, shop, id) * (0.8 + 0.4 * random(state));
    let left = Math.floor(noisy + random(state));
    while (left > 0) {
      const qty = Math.min(left, chunkSize(state));
      chunks.push({ product: id, qty });
      left -= qty;
    }
  }
  shuffle(state, chunks);

  const queue = [];
  let i = 0;
  while (i < chunks.length) {
    const size = 1 + randomInt(state, 3);
    const wants = [];
    while (wants.length < size && i < chunks.length && !wants.some((w) => w.product === chunks[i].product)) {
      wants.push(chunks[i]);
      i += 1;
    }
    queue.push({ id: state.nextCustomer, face: randomInt(state, FACES.length), wants });
    state.nextCustomer += 1;
  }
  return queue;
}
