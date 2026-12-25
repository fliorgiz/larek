import { decode, encode } from '../domain/codec.js';
import { foldOldDays } from '../domain/periods.js';

const KEY = 'larek-save';
const BROKEN_KEY = 'larek-save-broken';

const isQuota = (error) => error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22);

export function load() {
  let text = null;
  try {
    text = localStorage.getItem(KEY);
    if (!text) return { status: 'empty' };
    const { game, ui } = JSON.parse(text);
    return { status: 'ok', game: decode(game), ui };
  } catch (error) {
    try {
      if (text) localStorage.setItem(BROKEN_KEY, text);
    } catch { /* копия битого сохранения не обязательна */ }
    return { status: 'broken', error };
  }
}

const write = (game, ui) => localStorage.setItem(KEY, JSON.stringify({ game: encode(game), ui }));

// Возвращает: saved, folded (пришлось свернуть старые дни), failed.
export function save(game, ui) {
  try {
    write(game, ui);
    return 'saved';
  } catch (error) {
    if (!isQuota(error)) return 'failed';
  }
  try {
    if (!foldOldDays(game, 2000, 1500)) return 'failed';
    write(game, ui);
    return 'folded';
  } catch {
    return 'failed';
  }
}
