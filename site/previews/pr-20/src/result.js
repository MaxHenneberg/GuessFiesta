import { gameSuffix, guessCode, resultLabel } from './result-link.js';
import { formatDate, hintTable } from './result-markup.js';
import { gameCategories as categories, categoryLabel, readDay, steps } from './day-result.js';
import { cardLabels, taler } from './taler.js';
import { dayLabel, flameNames } from './streak.js';
import { loadPuzzle, outcome, restoreGuesses, roundKey, storedGuesses, variantDetail } from './round.js';

const shared = document.getElementById('shared-result');
const invalid = document.getElementById('invalid-result');
const day = readDay(new URL(location.href), document.body.dataset.category, categories);
shared.hidden = !day;
invalid.hidden = Boolean(day);

if (day) {
  const date = document.getElementById('result-date');
  date.hidden = false;
  date.dateTime = day.date;
  date.textContent = formatDate.format(new Date(day.date + 'T12:00:00Z'));
  if (day.streak) {
    const streak = document.getElementById('result-streak');
    streak.dataset.tier = day.tier;
    streak.querySelector('svg > use').setAttribute('href', '#flame-' + day.tier);
    streak.querySelector('strong').textContent = dayLabel(day.streak) + ' in Serie';
    streak.querySelector('span').textContent = 'Flammenstufe ' + flameNames[day.tier];
    streak.hidden = false;
  }
  const count = document.createElement('p');
  count.className = 'result-count';
  count.textContent = day.results.size + ' von ' + categories.length + ' Kategorien geteilt';
  shared.append(count);
  for (const key of categories) shared.append(resultRow(key, day.results.get(key)));
  for (const link of document.querySelectorAll('.brand, .result-action')) {
    link.href = '../' + gameSuffix(day.source);
  }
}

function resultRow(key, result) {
  const row = document.createElement(result ? 'details' : 'div');
  row.className = 'result-row';
  row.dataset.category = key;
  const summary = document.createElement(result ? 'summary' : 'div');
  summary.className = 'result-heading';
  const icon = new Image();
  icon.alt = '';
  icon.src = new URL('./' + key + '-static.svg', import.meta.url);
  const title = document.createElement('strong');
  title.textContent = categoryLabel(key);
  const score = document.createElement('span');
  const label = document.createElement('span');
  label.append(title, score);
  summary.append(icon, label);
  row.append(summary);
  if (!result) {
    score.textContent = 'Nicht geteilt';
    return row;
  }

  score.className = 'result-score';
  const toggle = document.createElement('span');
  toggle.className = 'result-toggle';
  toggle.textContent = 'Details';
  summary.append(toggle);
  const panel = document.createElement('div');
  panel.className = 'result-detail';
  row.append(panel);
  if (key === 'taler') {
    score.textContent = result.difference ? taler(result.difference) + ' Abstand' : 'Preis genau getroffen!';
    score.classList.add('distance');
    panel.textContent = 'All-In in Runde ' + result.stage + ' nach dem Hinweis „' + cardLabels[result.stage - 1] + '“.';
  } else if (key === 'npc') {
    score.textContent = steps(result.total) + ' Abstand' + (result.total === 0 ? ' · Perfekt!' : '');
    score.classList.add('distance');
    const list = document.createElement('ol');
    list.className = 'result-distances';
    for (const [index, n] of result.distances.entries()) {
      const item = document.createElement('li');
      const value = document.createElement('strong');
      value.textContent = steps(n);
      item.append('Runde ' + (index + 1), value);
      list.append(item);
    }
    const note = document.createElement('p');
    note.textContent = 'Je kleiner der Abstand, desto besser. Null ist perfekt!';
    panel.append(list, note);
  } else {
    score.textContent = resultLabel(result);
    score.classList.toggle('failed', result.solved === false);
    // Only validated booleans, row numbers and predefined labels enter the markup.
    panel.innerHTML = hintTable(result, key);
    if (key === 'skill') {
      for (const header of panel.querySelectorAll('thead th')) {
        const parts = header.textContent.split(/^(Buch|Lern|Abkling)/);
        if (parts.length === 3) header.replaceChildren(parts[1], document.createElement('wbr'), parts[2]);
      }
    }
    if (result.codes) {
      const status = document.createElement('p');
      status.className = 'guess-status';
      status.setAttribute('role', 'status');
      panel.append(status);
      watchGuesses(key, result, panel.querySelector('table'), status);
    }
  }
  return row;
}

function watchGuesses(category, result, table, status) {
  const headers = table.querySelectorAll('tbody th');
  const key = roundKey(category, result.date);
  let revision = 0;
  const locked = 'Die Tipps siehst du, sobald du dieses Tagesrätsel selbst beendet hast.';

  async function showGuesses() {
    const current = ++revision;
    table.classList.remove('named-guesses');
    headers.forEach((header, i) => { header.textContent = i + 1; });
    status.textContent = locked;
    if (!storedGuesses(key).length) return;
    status.textContent = 'Tipps werden geladen …';
    try {
      const puzzle = await loadPuzzle(category, result.date);
      if (current !== revision) return;
      status.textContent = locked;
      const own = restoreGuesses(storedGuesses(key), puzzle);
      if (!outcome(own, puzzle.answer)) return;
      const names = result.codes.map(code => {
        const matches = puzzle.entries.filter(entry => guessCode(entry.id) === code);
        const item = document.createElement('span');
        item.className = 'shared-guess';
        if (matches.length === 1) {
          const entry = matches[0];
          item.textContent = entry.name;
          const variants = puzzle.entries.filter(other => other.name === entry.name);
          if (variants.length > 1) {
            const info = document.createElement('small');
            info.textContent = variantDetail(entry, variants.indexOf(entry));
            item.append(info);
          }
        } else item.textContent = 'Tipp nicht mehr verfügbar';
        return item;
      });
      headers.forEach((header, i) => header.replaceChildren(names[i]));
      table.classList.add('named-guesses');
      status.textContent = '';
    } catch {
      if (current === revision) status.textContent = 'Die Tipps konnten nicht geladen werden. Lade die Seite erneut.';
    }
  }

  showGuesses();
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) showGuesses();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) showGuesses();
  });
}
