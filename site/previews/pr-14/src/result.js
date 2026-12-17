import { guessCode, readResultLink } from './result-link.js';
import { resultMarkup } from './result-markup.js';
import { loadPuzzle, outcome, restoreGuesses, roundKey, storedGuesses, variantDetail } from './round.js';

const shared = document.getElementById('shared-result');
const invalid = document.getElementById('invalid-result');
const result = readResultLink(new URL(location.href));
const category = document.body.dataset.category;
shared.hidden = !result;
invalid.hidden = Boolean(result);
// The markup uses only the validated date, row count and booleans from the URL.
if (result) shared.innerHTML = resultMarkup(result, category);

if (result?.codes) {
  const key = roundKey(category, result.date);
  const details = document.getElementById('shared-guesses');
  const locked = 'Die Tipps siehst du, sobald du dieses Tagesrätsel selbst beendet hast.';

  async function showGuesses() {
    details.textContent = locked;
    if (!storedGuesses(key).length) return;
    try {
      const puzzle = await loadPuzzle(category, result.date);
      const own = restoreGuesses(storedGuesses(key), puzzle);
      if (!outcome(own, puzzle.answer)) return;
      const list = document.createElement('ol');
      for (const code of result.codes) {
        const matches = puzzle.entries.filter(entry => guessCode(entry.id) === code);
        const item = document.createElement('li');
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
        list.append(item);
      }
      const heading = document.createElement('h2');
      heading.textContent = 'Geteilte Tipps';
      details.replaceChildren(heading, list);
    } catch {
      details.textContent = 'Die Tipps konnten nicht geladen werden. Lade die Seite erneut.';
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
