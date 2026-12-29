import { dailyAnswer } from './monster.js';
import { validDate } from './result-link.js';

export const cardLabels = ['Kategorie', 'Bild', 'Name'];
export const taler = amount => amount.toLocaleString('de-DE') + ' Taler';
const validAmount = n => Number.isSafeInteger(n) && n > 0 && n <= 999999;

export function readAmount(value) {
  const amount = Number(value.trim().replaceAll('.', ''));
  return /^(?:\d{1,6}|\d{1,3}\.\d{3})$/.test(value.trim()) && validAmount(amount) ? amount : null;
}

export function talerPuzzle({ asOf, items }, date) {
  const ids = new Set();
  if (!validDate(asOf) || !Array.isArray(items) || !items.length) throw new Error('Ungültiger Preisstand');
  for (const { id, category, name, image, price } of items) {
    if (!Number.isSafeInteger(id) || id < 1 || ids.has(id) || !validAmount(price) ||
        typeof category !== 'string' || !category.trim() || typeof name !== 'string' || !name.trim() ||
        !image.startsWith('https://assets.frontend.gamigo.com/itemshop-article/')) {
      throw new Error('Ungültiger Shopartikel');
    }
    ids.add(id);
  }
  return { asOf, answer: dailyAnswer(items, date, 'taler') };
}

export function restoreBets(saved, answer) {
  const bets = [];
  for (const bet of saved) {
    if (bet?.id !== answer.id || !validAmount(bet.amount) || typeof bet.allIn !== 'boolean') break;
    if (bets.length === cardLabels.length - 1 && !bet.allIn) break;
    bets.push(bet);
    if (bet.allIn) break;
  }
  return bets;
}
