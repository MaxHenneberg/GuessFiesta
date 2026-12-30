import { gameCategories as categories } from './day-result.js';
import { restoreBets } from './taler.js';
import { restorePlacements, roundCount } from './npc.js';
import { validDate } from './result-link.js';
import { loadPuzzle, outcome, restoreGuesses, roundKey, storedGuesses } from './round.js';
import { completedCategories, dayLabel, flameNames, streakFor } from './streak.js';

const byId = id => document.getElementById(id);
const weekday = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' });

function readFlame(saved) {
  const completed = completedCategories(saved?.split(',') ?? []);
  return completed.join(',') === saved ? completed : [];
}

function flame(tier) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 40');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#flame-' + tier);
  svg.append(use);
  return svg;
}

function levelTile(name, tier) {
  const tile = document.createElement('li');
  tile.dataset.tier = tier;
  const label = document.createElement('div');
  const threshold = document.createElement('span');
  threshold.textContent = tier + ' · ';
  label.append(threshold, name);
  tile.setAttribute('aria-label', threshold.textContent + name);
  tile.append(flame(tier), label);
  return tile;
}

function dayTile({ date, state }, today, tier) {
  const tile = document.createElement('li');
  const label = date === today ? 'Heute' : weekday.format(new Date(date)).replace('.', '');
  const status = state === 'played' ? 'gespielt' : state === 'protected' ? 'geschützt'
    : date === today ? 'offen' : 'nicht gespielt';
  tile.className = state;
  tile.title = new Date(date).toLocaleDateString('de-DE', { timeZone: 'UTC' }) + ' · ' + (flameNames[tier] || status);
  tile.setAttribute('aria-label', label + ', ' + tile.title);
  const mark = document.createElement('span');
  mark.setAttribute('aria-hidden', 'true');
  if (tier) {
    tile.dataset.tier = tier;
    mark.append(flame(tier));
  } else {
    mark.textContent = state === 'played' ? '✓' : state === 'protected' ? '❄︎' : '–';
  }
  tile.append(label, mark);
  return tile;
}

// Old guesses predate the streak. Verify them against their actual daily puzzles
// once, then keep the earned day even if a future catalogue changes.
async function restoreHistory(keys, today, checked, save) {
  const history = new Map();
  const unavailable = new Set();
  for (const category of categories) {
    const prefix = roundKey(category, '');
    for (const key of keys) {
      if (!key.startsWith(prefix)) continue;
      const date = key.slice(prefix.length);
      if (!validDate(date) || date >= today || checked.has(date)) continue;
      const saved = storedGuesses(key);
      if (!saved.length) continue;
      if (!history.has(date)) history.set(date, []);
      try {
        const puzzle = await loadPuzzle(category, date);
        const complete = category === 'taler' ? restoreBets(saved, puzzle.answer).at(-1)?.allIn
          : category === 'npc'
          ? restorePlacements(saved, puzzle.rounds).length === roundCount
          : outcome(restoreGuesses(saved, puzzle), puzzle.answer);
        if (complete) history.get(date).push(category);
      } catch {
        unavailable.add(date);
      }
    }
  }
  for (const [date, completed] of history) {
    if (!unavailable.has(date) || completed.length) save(date, completed, !unavailable.has(date));
  }
  return unavailable.size > 0;
}

export function setupStreak(today) {
  const button = byId('streak');
  const dialog = byId('streak-dialog');
  const storage = byId('streak-storage');
  const prefix = roundKey('streak', '');
  const flamePrefix = roundKey('flame', '');
  const played = new Set();
  const checked = new Set();
  const flames = new Map();
  let keys = [];
  let temporary = false;
  try {
    keys = Object.keys(localStorage);
    for (const key of keys) {
      if (!key.startsWith(prefix)) continue;
      const state = localStorage.getItem(key);
      const date = key.slice(prefix.length);
      if (state === '0') checked.add(date);
      if (state !== '1') continue;
      played.add(date);
      const completed = readFlame(localStorage.getItem(flamePrefix + date));
      if (completed.length) {
        flames.set(date, completed);
        checked.add(date);
      }
    }
  } catch {
    temporary = true;
  }

  function save(date, completed, known = true) {
    if (completed.length) played.add(date);
    if (completed.length && known) flames.set(date, completed);
    try {
      localStorage.setItem(prefix + date, played.has(date) ? '1' : '0');
      if (flames.has(date)) localStorage.setItem(flamePrefix + date, completed.join(','));
    } catch {
      temporary = true;
    }
  }

  const levels = byId('streak-levels');
  levels.append(...flameNames.slice(1).map((name, i) => levelTile(name, i + 1)));

  let snapshot;
  function render() {
    const { current, best, freeze, week, done } = streakFor(played, today);
    const count = dayLabel(current);
    const status = done ? 'Heute geschafft!' : 'Heute noch offen';
    const tier = flames.get(today)?.length ?? 0;
    snapshot = { current, tier };
    const progress = done && !tier ? 'Flammenstufe unbekannt'
      : (tier ? flameNames[tier] + ' · ' : '') + tier + ' von ' + categories.length + ' Kategorien';
    for (const target of [button, dialog]) {
      target.dataset.tier = tier;
      target.querySelector('svg > use').setAttribute('href', '#flame-' + (tier || 1));
    }
    for (const tile of levels.children) {
      const level = Number(tile.dataset.tier);
      tile.setAttribute('aria-current', level === tier ? 'true' : 'false');
      tile.classList.toggle('reached', level <= tier);
    }
    button.classList.toggle('earned', tier > 0);
    button.title = count + ' · ' + status + ' · ' + progress;
    button.setAttribute('aria-label', 'Tages-Serie anzeigen · ' + button.title);
    byId('streak-count').textContent = current;
    byId('streak-current').textContent = count;
    byId('streak-best').textContent = 'Rekord · ' + dayLabel(best);
    byId('streak-today').textContent = status;
    byId('streak-progress').textContent = progress;
    byId('streak-week').replaceChildren(...week.map(day => dayTile(day, today, flames.get(day.date)?.length)));
    byId('streak-bridge').hidden = !week.some(day => day.state === 'protected');
    byId('streak-freeze').textContent = freeze ? 'Serienschutz aktiv · 1 von 1'
      : 'Noch ' + dayLabel(7 - current % 7) + ' bis zum Serienschutz';
    if (temporary) storage.textContent = 'Speichern ist nicht möglich. Deine Serie gilt nur auf dieser Seite.';
    const reward = byId('streak-reward');
    reward.dataset.tier = tier;
    if (tier) {
      const info = temporary ? ' · Nicht gespeichert' : current % 7 === 0 ? ' · Serienschutz aktiv!' : '';
      reward.replaceChildren(flame(tier), progress + ' · ' + count + ' in Serie' + info);
    }
  }

  button.addEventListener('click', () => {
    dialog.showModal();
    dialog.querySelector('.streak-body').scrollTop = 0;
  });
  button.addEventListener('animationend', () => button.classList.remove('ignite'));
  window.addEventListener('storage', event => {
    if (event.key === flamePrefix + today) updateStreak(readFlame(event.newValue));
  });
  render();
  const ready = restoreHistory(keys, today, checked, save).then(unavailable => {
    if (unavailable) storage.textContent = 'Einige frühere Spielstände konnten nicht geprüft werden.';
    render();
  });

  function updateStreak(finished) {
    const previous = flames.get(today) ?? [];
    const completed = completedCategories([...previous, ...finished]);
    if (completed.length === previous.length) return;
    save(today, completed);
    render();
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      button.classList.add('ignite');
      for (const animation of button.querySelector('svg').getAnimations()) animation.currentTime = 0;
    }
  }
  return { ready, updateStreak, get snapshot() { return snapshot; } };
}
