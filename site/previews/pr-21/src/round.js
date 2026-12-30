import { createMonsterPuzzle, dailyAnswer, parseMonsters } from './monster.js';
import { createAreaCatalog } from './area.js';
import { maxAttempts } from './result-link.js';

export function variantDetail(entry, index) {
  if (entry.classes) return entry.classes.join(' · ') + ' · Lernlevel ' + entry.level;
  const level = entry.levels.length ? 'Level ' + entry.levels.join(', ') : '';
  return [level, entry.locations.join(' · '), entry.rank, entry.type]
    .filter(Boolean).join(' · ') || 'Variante ' + (index + 1);
}

export function roundKey(category, date) {
  const preview = location.pathname.match(/\/previews\/pr-\d+(?=\/|$)/)?.[0] ?? '';
  return 'guessfiesta:v1' + preview + ':' + category + ':' + date;
}

export function storedGuesses(key) {
  try {
    const guesses = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(guesses)) return guesses;
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
  return [];
}

export function restoreGuesses(saved, { byId, answer }) {
  const guesses = [];
  for (const id of saved) {
    const entry = byId.get(id);
    if (!entry || guesses.includes(entry.id)) continue;
    guesses.push(entry.id);
    if (entry.id === answer.id || guesses.length === maxAttempts) break;
  }
  return guesses;
}

export function outcome(guesses, answer) {
  if (guesses.includes(answer.id)) return 'solved';
  return guesses.length >= maxAttempts ? 'failed' : null;
}

let monsters, npcs, skills, areas, shop;
async function loadTable(name, extension = '.csv') {
  const response = await fetch(new URL('../data/' + name + extension, import.meta.url));
  if (!response.ok) throw new Error('Daten konnten nicht geladen werden.');
  return response.text();
}

export async function loadPuzzle(category, date) {
  if (category === 'taler') {
    const { talerPuzzle } = await import('./taler.js');
    shop ??= loadTable('taler', '.json').then(JSON.parse);
    return talerPuzzle(await shop, date);
  }
  if (category === 'npc') {
    const { dailyNpcs, parseNpcs } = await import('./npc.js');
    npcs ??= loadTable('npc').then(parseNpcs);
    return { rounds: dailyNpcs(await npcs, date) };
  }
  if (category === 'skill') {
    const { skillCategory } = await import('./skill.js');
    skills ??= loadTable('skills');
    return skillCategory.catalog(await skills, date);
  }
  monsters ??= loadTable('monster').then(parseMonsters);
  if (category === 'monster') return createMonsterPuzzle(await monsters, date);
  areas ??= createAreaCatalog(await monsters);
  return { ...areas, answer: dailyAnswer(areas.entries, date, category) };
}
