import { compareMonster, createMonsterCatalog, dailyAnswer, dayKey, parseMonsters, searchKey } from './monster.js';
import { createResultLink, maxSharedAttempts, readResultLink, solvedLabel } from './result-link.js';
import { shareEndpoint } from './result-config.js';
import { discordMessage, twitterIntent } from './social-share.js';

const categories = {
  monster: {
    source: new URL('../data/monster.csv', import.meta.url),
    read: parseMonsters,
    catalog: createMonsterCatalog,
    answer: dailyAnswer,
    compare: compareMonster,
    fields: [
      { key: 'rank', label: 'Klasse', value: monster => monster.rank },
      { key: 'type', label: 'Typ', value: monster => monster.type },
      { key: 'level', label: 'Level', value: monster => monster.levels.join(', ') },
      { key: 'location', label: 'Fundort', value: monster => monster.locations.join(' · ') },
    ],
  },
};

const hints = {
  match: ['✓', 'Stimmt'],
  partial: ['◐', 'Teiltreffer'],
  different: ['×', 'Abweichend'],
  unknown: ['–', 'Unbekannt'],
  higher: ['↑', 'Höher'],
  lower: ['↓', 'Niedriger'],
  'near-higher': ['↑', 'Leicht höher'],
  'near-lower': ['↓', 'Leicht niedriger'],
  mixed: ['↕', 'Dazwischen'],
};

function byId(id) {
  return document.getElementById(id);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function portrait(monster) {
  const frame = element('div', 'portrait');
  const placeholder = element('span', 'image-placeholder', '?');
  placeholder.setAttribute('role', 'img');
  placeholder.setAttribute('aria-label', 'Kein Bild verfügbar');
  frame.append(placeholder);

  if (monster.image) {
    const image = element('img');
    image.alt = 'Porträt von ' + monster.name;
    image.decoding = 'async';
    image.referrerPolicy = 'origin';
    image.hidden = true;
    image.addEventListener('load', () => {
      placeholder.hidden = true;
      image.hidden = false;
    }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    frame.append(image);
    image.src = monster.image;
  }

  return frame;
}

function storedGuesses(key, entriesById) {
  try {
    const guesses = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(guesses)) {
      return [...new Set(guesses.map(id => entriesById.get(id)?.id).filter(Boolean))];
    }
  } catch {
    // The game remains playable when browser storage is unavailable.
  }
  return [];
}

function saveGuesses(key, guesses) {
  try {
    localStorage.setItem(key, JSON.stringify(guesses));
  } catch {
    // Browser storage is optional.
  }
}

function createGuessRow(category, monster, answer) {
  const row = element('tr');
  const title = element('th');
  title.scope = 'row';
  const heading = element('div', 'guess-title');
  heading.append(portrait(monster), element('span', 'guess-name', monster.name));
  title.append(heading);
  row.append(title);

  const comparison = category.compare(monster, answer);
  for (const field of category.fields) {
    const result = comparison[field.key];
    const cell = element('td', result);
    const label = element('span', 'cell-label', field.label);
    label.setAttribute('aria-hidden', 'true');
    const hint = element('span', 'cell-hint');
    const [sign, message] = hints[result];
    const indicator = element('span', null, sign);
    indicator.setAttribute('aria-hidden', 'true');
    hint.append(indicator, message);
    cell.append(label, element('span', 'cell-value', field.value(monster) || '–'), hint);
    row.append(cell);
  }

  return row;
}

const categoryKey = 'monster';
const category = categories[categoryKey];
const date = dayKey();
const preview = location.pathname.match(/\/previews\/pr-\d+(?=\/|$)/)?.[0] ?? '';
const storageKey = 'guessfiesta:v1' + preview + ':' + categoryKey + ':' + date;
const dateLabel = byId('puzzle-date');
dateLabel.dateTime = date;
dateLabel.textContent = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeZone: 'Europe/Berlin',
}).format(new Date(date + 'T12:00:00Z'));

const form = byId('guess-form');
const input = byId('monster-search');
const button = byId('guess-button');
const options = byId('monster-options');
const variantField = byId('variant-field');
const variantInput = byId('monster-variant');
const message = byId('search-message');
const gameStatus = byId('game-status');
const guessRows = byId('guess-rows');
const attemptCount = byId('attempt-count');
const table = byId('guesses');
const emptyBoard = byId('empty-board');
const win = byId('win');
const shareStatus = byId('share-status');
const shareFallback = byId('share-fallback');
const fallbackLabel = byId('share-fallback-label');
const fallbackText = byId('share-fallback-text');
let resultLink;
let discordText;

async function copyShare(text, label, confirmation, manualHint, rows) {
  try {
    await navigator.clipboard.writeText(text);
    shareFallback.hidden = true;
    shareStatus.textContent = confirmation;
  } catch {
    fallbackLabel.textContent = label;
    fallbackText.value = text;
    fallbackText.rows = rows;
    shareFallback.hidden = false;
    shareStatus.textContent = manualHint;
    fallbackText.focus();
    fallbackText.select();
  }
}

byId('copy-result').addEventListener('click', () =>
  copyShare(resultLink, 'Ergebnislink', 'Ergebnislink kopiert.', 'Kopiere den markierten Link.', 1));
byId('copy-discord').addEventListener('click', () =>
  copyShare(discordText, 'Discord-Nachricht', 'Discord-Nachricht kopiert. Füge sie in Discord ein.',
    'Kopiere die markierte Nachricht und füge sie in Discord ein.', 6));

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle('error', isError);
  if (isError) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function attemptLabel(count) {
  return count + (count === 1 ? ' Versuch' : ' Versuche');
}

async function start() {
  const response = await fetch(category.source);
  if (!response.ok) throw new Error('Monsterdaten konnten nicht geladen werden.');
  const records = category.read(await response.text());
  if (!records.length) throw new Error('Die Monstertabelle ist leer.');
  const { monsters, byId: entriesById } = category.catalog(records);

  const grouped = new Map();
  for (const monster of monsters) {
    const key = searchKey(monster.name);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(monster);
  }
  const searchable = [...grouped].map(([key, variants]) => ({ key, name: variants[0].name, variants }));
  const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
  const answer = entriesById.get(category.answer(records, date).id);
  const guesses = storedGuesses(storageKey, entriesById);
  let matching = [];
  let activeIndex = -1;
  let selected = null;

  for (const field of category.fields) {
    const column = element('th', null, field.label);
    column.scope = 'col';
    byId('column-headings').append(column);
  }

  function showBoard() {
    table.hidden = guesses.length === 0;
    emptyBoard.hidden = guesses.length > 0;
    attemptCount.textContent = attemptLabel(guesses.length);

    if (guesses.includes(answer.id)) {
      closeOptions();
      form.hidden = true;
      const result = element('div');
      result.append(
        element('h2', null, 'Richtig geraten!'),
        element('p', 'answer', answer.name),
        element('p', 'win-detail', solvedLabel(guesses.length)),
      );
      byId('win-summary').replaceChildren(portrait(answer), result);
      const hints = guesses.map(id => {
        const comparison = category.compare(entriesById.get(id), answer);
        return category.fields.map(field => comparison[field.key]);
      });
      byId('share-result').hidden = hints.length > maxSharedAttempts;
      if (hints.length <= maxSharedAttempts) {
        resultLink = createResultLink(new URL('../', import.meta.url), date, hints, shareEndpoint);
        const sharedResult = readResultLink(new URL(resultLink));
        discordText = discordMessage(sharedResult, resultLink);
        byId('share-twitter').href = twitterIntent(sharedResult, resultLink);
      }
      win.hidden = false;
    }
  }

  function closeOptions() {
    matching = [];
    activeIndex = -1;
    options.hidden = true;
    options.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function findMatches(query) {
    return searchable.filter(entry => entry.key.includes(query) && availableVariants(entry.variants).length)
      .sort((a, b) => Number(b.key.startsWith(query)) - Number(a.key.startsWith(query)) ||
        collator.compare(a.name, b.name))
      .slice(0, 8);
  }

  function availableVariants(variants) {
    return variants.filter(monster => !guesses.includes(monster.id));
  }

  function variantDetail(monster, index) {
    const level = monster.levels.length ? 'Level ' + monster.levels.join(', ') : '';
    return [level, monster.locations.join(' · '), monster.rank, monster.type]
      .filter(Boolean).join(' · ') || 'Variante ' + (index + 1);
  }

  function closeVariants() {
    variantField.hidden = true;
    variantInput.replaceChildren();
  }

  function refreshOptions() {
    closeOptions();
    const query = searchKey(input.value);
    button.disabled = !query;
    if (!query) {
      showMessage('');
      return;
    }

    matching = findMatches(query);
    if (!matching.length) {
      const guessed = grouped.has(query);
      showMessage(guessed ? 'Dieses Monster hast du bereits geraten.' : 'Kein passendes Monster gefunden.');
      return;
    }

    matching.forEach((group, index) => {
      const entry = element('li', 'option-name', group.name);
      entry.id = 'monster-option-' + index;
      entry.setAttribute('role', 'option');
      entry.setAttribute('aria-selected', 'false');
      entry.addEventListener('pointerdown', event => event.preventDefault());
      entry.addEventListener('click', () => choose(group.name, availableVariants(group.variants)));
      options.append(entry);
    });

    options.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    showMessage('');
  }

  function choose(name, variants) {
    input.value = name;
    closeOptions();
    closeVariants();
    showMessage('');

    if (variants.length === 1) {
      selected = variants[0].id;
      button.disabled = false;
      input.focus();
      return;
    }

    const placeholder = new Option('Variante auswählen', '', true, true);
    placeholder.disabled = true;
    const ordered = [...variants].sort((a, b) => (a.levels[0] ?? 0) - (b.levels[0] ?? 0));
    variantInput.append(placeholder, ...ordered.map((monster, index) =>
      new Option(variantDetail(monster, index), monster.id)));
    selected = null;
    button.disabled = true;
    variantField.hidden = false;
    variantInput.focus();
  }

  function highlight(index) {
    activeIndex = index;
    [...options.children].forEach((option, position) => {
      option.setAttribute('aria-selected', String(position === index));
    });
    const option = options.children[index];
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  guessRows.replaceChildren(...guesses.toReversed()
    .map(id => createGuessRow(category, entriesById.get(id), answer)));
  showBoard();
  input.disabled = false;
  showMessage('');

  input.addEventListener('input', () => {
    selected = null;
    closeVariants();
    refreshOptions();
  });

  variantInput.addEventListener('change', () => {
    selected = variantInput.value;
    button.disabled = !selected;
  });

  input.addEventListener('blur', closeOptions);

  input.addEventListener('keydown', event => {
    if (event.isComposing) return;

    if (event.key === 'Escape' && !options.hidden) {
      event.preventDefault();
      closeOptions();
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.hidden && !selected && variantField.hidden) refreshOptions();
      if (!matching.length) return;
      event.preventDefault();
      const last = matching.length - 1;
      const next = event.key === 'ArrowDown' ? activeIndex + 1 : activeIndex - 1;
      highlight(next > last ? 0 : next < 0 ? last : next);
    }

    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      const group = matching[activeIndex];
      choose(group.name, availableVariants(group.variants));
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (guesses.includes(answer.id) || !searchKey(input.value)) return;

    let monster = entriesById.get(selected);
    if (!monster) {
      const query = searchKey(input.value);
      const group = grouped.get(query);
      const exact = group ? availableVariants(group) : [];
      if (exact.length === 1) monster = exact[0];
      else if (exact.length) {
        choose(group[0].name, exact);
        return;
      }
    }

    if (!monster || guesses.includes(monster.id)) {
      input.focus();
      refreshOptions();
      const error = matching.length ? 'Wähle ein Monster aus den Vorschlägen.' : message.textContent;
      showMessage(error, true);
      gameStatus.textContent = error;
      return;
    }

    guesses.push(monster.id);
    saveGuesses(storageKey, guesses);
    guessRows.prepend(createGuessRow(category, monster, answer));
    input.value = '';
    selected = null;
    button.disabled = true;
    closeOptions();
    closeVariants();
    showMessage('');
    showBoard();

    if (monster.id === answer.id) {
      win.tabIndex = -1;
      win.focus();
    } else {
      gameStatus.textContent = monster.name + ' wurde eingetragen. ' + attemptLabel(guesses.length) + '.';
      input.focus();
    }
  });
}

start().catch(error => {
  console.error(error);
  showMessage('Monsterdaten konnten nicht geladen werden. Lade die Seite erneut.', true);
  emptyBoard.textContent = 'Das Tagesrätsel ist gerade nicht verfügbar.';
  gameStatus.textContent = message.textContent;
});
