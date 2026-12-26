const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

export function num(value) {
  const text = number.format(Math.abs(value));
  return value < 0 ? `−${text}` : text;
}

export const rub = (value) => `${num(value)} ₽`;

export const signedRub = (value) => (value > 0 ? `+${rub(value)}` : rub(value));

export function plural(count, [one, few, many]) {
  const n = Math.abs(count) % 100;
  const last = n % 10;
  if (n > 10 && n < 20) return many;
  if (last === 1) return one;
  if (last > 1 && last < 5) return few;
  return many;
}

export const counted = (count, forms) => `${num(count)} ${plural(count, forms)}`;
export const DAYS = ['день', 'дня', 'дней'];
export const TIMES = ['раз', 'раза', 'раз'];
export const OPS = ['операция', 'операции', 'операций'];
