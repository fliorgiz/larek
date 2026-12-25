// mulberry32: состояние (одно 32-битное число) лежит в state.rng,
// поэтому игра с тем же сидом и теми же действиями всегда проходит одинаково.
export function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (state, max) => Math.floor(random(state) * max);

export function shuffle(state, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(state, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
