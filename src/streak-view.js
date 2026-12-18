import { categories } from './day-result.js';
import { restorePlacements, roundCount } from './npc.js';
import { validDate } from './result-link.js';
import { loadPuzzle, outcome, restoreGuesses, roundKey, storedGuesses } from './round.js';
import { streakFor } from './streak.js';

const byId = id => document.getElementById(id);
const dayLabel = n => n + (n === 1 ? ' Tag' : ' Tage');
const weekday = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' });

function dayTile({ date, state }, today) {
  const tile = document.createElement('li');
  const label = date === today ? 'Heute' : weekday.format(new Date(date)).replace('.', '');
  const status = state === 'played' ? 'gespielt' : state === 'protected' ? 'geschützt'
    : date === today ? 'offen' : 'nicht gespielt';
  tile.className = state;
  tile.title = new Date(date).toLocaleDateString('de-DE', { timeZone: 'UTC' }) + ' · ' + status;
  tile.setAttribute('aria-label', label + ', ' + tile.title);
  const mark = document.createElement('span');
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = state === 'played' ? '✓' : state === 'protected' ? '❄︎' : '–';
  tile.append(label, mark);
  return tile;
}

// Old guesses predate the streak. Verify them against their actual daily puzzles
// once, then keep the earned day even if a future catalogue changes.
async function restoreHistory(keys, today, checked, save) {
  const partial = new Set();
  const unavailable = new Set();
  for (const category of categories) {
    const prefix = roundKey(category, '');
    for (const key of keys) {
      if (!key.startsWith(prefix)) continue;
      const date = key.slice(prefix.length);
      if (!validDate(date) || date >= today || checked.has(date)) continue;
      const saved = storedGuesses(key);
      if (!saved.length) continue;
      try {
        const puzzle = await loadPuzzle(category, date);
        const complete = category === 'npc'
          ? restorePlacements(saved, puzzle.rounds).length === roundCount
          : outcome(restoreGuesses(saved, puzzle), puzzle.answer);
        if (complete) save(date);
        else partial.add(date);
      } catch {
        unavailable.add(date);
      }
    }
  }
  for (const date of partial) {
    if (!checked.has(date) && !unavailable.has(date)) save(date, false);
  }
  return [...unavailable].some(date => !checked.has(date));
}

export function setupStreak(today) {
  const button = byId('streak');
  const dialog = byId('streak-dialog');
  const storage = byId('streak-storage');
  const prefix = roundKey('streak', '');
  const played = new Set();
  const checked = new Set();
  let keys = [];
  let temporary = false;
  try {
    keys = Object.keys(localStorage);
    for (const key of keys) {
      if (!key.startsWith(prefix)) continue;
      const state = localStorage.getItem(key);
      const date = key.slice(prefix.length);
      if (state === '1') played.add(date);
      if (state === '1' || state === '0') checked.add(date);
    }
  } catch {
    temporary = true;
  }

  function save(date, completed = true) {
    checked.add(date);
    if (completed) played.add(date);
    try {
      localStorage.setItem(prefix + date, completed ? '1' : '0');
    } catch {
      temporary = true;
    }
  }

  function render() {
    const { current, best, freeze, week, done } = streakFor(played, today);
    const count = dayLabel(current);
    const status = done ? 'Heute geschafft!' : 'Heute noch offen';
    button.classList.toggle('earned', done);
    button.setAttribute('aria-label', 'Tages-Serie anzeigen · ' + count + ' · ' + status);
    button.title = count + ' · ' + status;
    byId('streak-count').textContent = current;
    byId('streak-current').textContent = count;
    byId('streak-best').textContent = 'Rekord · ' + dayLabel(best);
    byId('streak-today').textContent = status;
    byId('streak-week').replaceChildren(...week.map(day => dayTile(day, today)));
    byId('streak-bridge').hidden = !week.some(day => day.state === 'protected');
    byId('streak-freeze').textContent = freeze ? 'Serienschutz aktiv · 1 von 1'
      : 'Noch ' + dayLabel(7 - current % 7) + ' bis zum Serienschutz';
    if (temporary) storage.textContent = 'Speichern ist nicht möglich. Deine Serie gilt nur auf dieser Seite.';
    byId('streak-reward').textContent = done ? count + ' in Serie · ' +
      (temporary ? 'Nicht gespeichert' : current % 7 === 0 ? 'Serienschutz aktiv!' : 'Heute geschafft!') : '';
  }

  button.addEventListener('click', () => dialog.showModal());
  window.addEventListener('storage', event => {
    if (event.key === prefix + today && event.newValue === '1' && !played.has(today)) {
      played.add(today);
      render();
    }
  });
  render();
  restoreHistory(keys, today, checked, save).then(unavailable => {
    if (unavailable) storage.textContent = 'Einige frühere Spielstände konnten nicht geprüft werden.';
    render();
  });

  return function completeDay() {
    if (played.has(today)) return;
    save(today);
    render();
    button.classList.add('ignite');
  };
}
