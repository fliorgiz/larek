export const START_CASH = 5000;

export const CATEGORIES = {
  drinks: 'Напитки',
  food: 'Еда',
  snacks: 'Снеки и сладкое',
  dairy: 'Молочное',
  other: 'Прочее',
};

// base: средний по городу дневной спрос в штуках для ларька.
// tier: с какого этапа товар доступен (0 ларёк, 1 магазин, 2 сеть).
// Порядок важен: сохранение хранит номер товара в этом списке.
export const PRODUCTS = [
  { id: 'water', name: 'Вода', emoji: '💧', category: 'drinks', cost: 20, price: 45, base: 10, tier: 0 },
  { id: 'bread', name: 'Хлеб', emoji: '🍞', category: 'food', cost: 28, price: 50, base: 8, tier: 0 },
  { id: 'bar', name: 'Батончик', emoji: '🍫', category: 'snacks', cost: 35, price: 65, base: 7, tier: 0 },
  { id: 'coffee', name: 'Кофе с собой', emoji: '☕', category: 'drinks', cost: 45, price: 110, base: 6, tier: 0 },
  { id: 'gum', name: 'Жвачка', emoji: '🍬', category: 'snacks', cost: 18, price: 40, base: 6, tier: 0 },
  { id: 'chips', name: 'Чипсы', emoji: '🍟', category: 'snacks', cost: 60, price: 110, base: 5, tier: 0 },
  { id: 'milk', name: 'Молоко', emoji: '🥛', category: 'dairy', cost: 55, price: 88, base: 8, tier: 1 },
  { id: 'cookies', name: 'Печенье', emoji: '🍪', category: 'snacks', cost: 45, price: 80, base: 6, tier: 1 },
  { id: 'apples', name: 'Яблоки', emoji: '🍎', category: 'food', cost: 60, price: 100, base: 5, tier: 1 },
  { id: 'juice', name: 'Сок', emoji: '🧃', category: 'drinks', cost: 70, price: 120, base: 5, tier: 1 },
  { id: 'cheese', name: 'Сыр', emoji: '🧀', category: 'dairy', cost: 150, price: 240, base: 3, tier: 1 },
  { id: 'eggs', name: 'Яйца', emoji: '🥚', category: 'food', cost: 75, price: 120, base: 4, tier: 1 },
  { id: 'icecream', name: 'Мороженое', emoji: '🍦', category: 'dairy', cost: 45, price: 90, base: 6, tier: 2 },
  { id: 'pizza', name: 'Пицца', emoji: '🍕', category: 'food', cost: 170, price: 290, base: 3, tier: 2 },
  { id: 'flowers', name: 'Цветы', emoji: '💐', category: 'other', cost: 180, price: 350, base: 2, tier: 2 },
  { id: 'battery', name: 'Батарейки', emoji: '🔋', category: 'other', cost: 90, price: 180, base: 3, tier: 2 },
];

export const PRODUCT = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

// flow: во сколько раз поток покупателей больше, чем у ларька.
export const STAGES = [
  { id: 'kiosk', name: 'Ларёк', flow: 1, rent: 400, revenue: 0, cost: 0, unlocks: ['6 товаров', 'автозаказ и прогноз спроса'] },
  {
    id: 'shop', name: 'Магазин', flow: 1.7, rent: 1800, revenue: 30000, cost: 9000,
    unlocks: ['12 товаров вместо 6', 'поток покупателей примерно втрое больше', 'одно улучшение на выбор', 'аренда вырастет до 1 800 ₽ в день'],
  },
  {
    id: 'network', name: 'Сеть', flow: 1.7, rent: 2200, revenue: 320000, cost: 50000,
    unlocks: ['16 товаров', 'новые магазины в разных районах', 'переводы денег между магазинами', 'ещё одно улучшение на выбор', 'аренда 2 200 ₽ в день за каждый магазин'],
  },
];

export const OPEN_COST = 30000;
export const MIN_CAPITAL = 12000;

export const PERKS = [
  { id: 'sign', name: 'Яркая вывеска', emoji: '🪧', text: 'Поток покупателей больше на 12 %', demand: () => 1.12, cost: 1 },
  {
    id: 'fridge', name: 'Большой холодильник', emoji: '🧊', text: 'Напитки и молочное берут на 35 % чаще',
    demand: (p) => (p.category === 'drinks' || p.category === 'dairy' ? 1.35 : 1), cost: 1,
  },
  { id: 'wholesale', name: 'Оптовый договор', emoji: '🤝', text: 'Закупочные цены ниже на 8 %', demand: () => 1, cost: 0.92 },
];

// taste это скрытая часть мира: игрок её не видит, прогноз выучивает её по продажам.
export const DISTRICTS = [
  { id: 'metro', name: 'У метро', hint: 'Все спешат', taste: { water: 1.3, bread: 0.7, coffee: 1.7, gum: 1.4, chips: 0.8, milk: 0.6, juice: 1.3, eggs: 0.6, flowers: 1.8 } },
  { id: 'yards', name: 'Спальный район', hint: 'Семьи и пенсионеры', taste: { bread: 1.9, milk: 1.9, eggs: 1.8, cheese: 1.5, apples: 1.5, coffee: 0.45, gum: 0.6, battery: 1.4 } },
  { id: 'office', name: 'Деловой центр', hint: 'Обеды и кофе-паузы', taste: { coffee: 2.6, water: 1.5, bar: 1.6, juice: 1.5, pizza: 1.8, bread: 0.4, milk: 0.4, eggs: 0.3, flowers: 1.5 } },
  { id: 'campus', name: 'Студгородок', hint: 'Молодо и шумно', taste: { chips: 2.4, pizza: 2.3, bar: 1.8, gum: 1.8, cookies: 1.6, cheese: 0.5, flowers: 0.5, eggs: 0.8, battery: 1.6 } },
  { id: 'park', name: 'У парка', hint: 'Прогулки и дети', taste: { icecream: 2.8, water: 2.1, juice: 1.7, apples: 1.4, coffee: 1.3, eggs: 0.3, battery: 0.6, cheese: 0.5, flowers: 1.5 } },
];

export const DISTRICT = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

export const WEEKDAYS = [
  { name: 'Понедельник', factor: 0.95 },
  { name: 'Вторник', factor: 0.95 },
  { name: 'Среда', factor: 1 },
  { name: 'Четверг', factor: 1 },
  { name: 'Пятница', factor: 1.15 },
  { name: 'Суббота', factor: 1.1 },
  { name: 'Воскресенье', factor: 0.85 },
];

export const weekday = (day) => WEEKDAYS[(day - 1) % 7];
export const productsAt = (stage) => PRODUCTS.filter((p) => p.tier <= stage);
export const maxPrice = (productId) => PRODUCT[productId].price * 3;

export function purchasePrice(state, productId) {
  const factor = PERKS.reduce((acc, perk) => (state.perks.includes(perk.id) ? acc * perk.cost : acc), 1);
  return Math.max(1, Math.round(PRODUCT[productId].cost * factor));
}
