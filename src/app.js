import { compareMonster, createMonsterCatalog, dailyAnswer, dayKey, parseMonsters, searchKey } from './monster.js';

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
const message = byId('search-message');
const gameStatus = byId('game-status');
const guessRows = byId('guess-rows');
const attemptCount = byId('attempt-count');
const table = byId('guesses');
const emptyBoard = byId('empty-board');
const win = byId('win');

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

  const labels = new Map();
  for (const monster of monsters) {
    const key = searchKey(monster.name);
    labels.set(key, (labels.get(key) ?? 0) + 1);
  }
  const searchable = monsters.map(monster => ({ monster, key: searchKey(monster.name) }));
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
        element('p', 'win-detail', 'Gelöst in ' + guesses.length + (guesses.length === 1 ? ' Versuch.' : ' Versuchen.')),
      );
      win.replaceChildren(portrait(answer), result);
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
    return searchable.filter(entry => !guesses.includes(entry.monster.id) && entry.key.includes(query))
      .sort((a, b) => Number(b.key.startsWith(query)) - Number(a.key.startsWith(query)) ||
        collator.compare(a.monster.name, b.monster.name) ||
        (a.monster.levels[0] ?? 0) - (b.monster.levels[0] ?? 0))
      .slice(0, 8)
      .map(entry => entry.monster);
  }

  function optionDetail(monster) {
    const level = monster.levels.length ? 'Level ' + monster.levels.join(', ') : '';
    if (labels.get(searchKey(monster.name)) === 1) return [level, monster.type].filter(Boolean).join(' · ');
    return [level, monster.locations.join(' · '), monster.rank].filter(Boolean).join(' · ');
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
      const guessed = searchable.some(entry => entry.key === query && guesses.includes(entry.monster.id));
      showMessage(guessed ? 'Dieses Monster hast du bereits geraten.' : 'Kein passendes Monster gefunden.');
      return;
    }

    matching.forEach((monster, index) => {
      const entry = element('li');
      entry.id = 'monster-option-' + index;
      entry.setAttribute('role', 'option');
      entry.setAttribute('aria-selected', 'false');
      entry.append(element('span', 'option-name', monster.name));
      const detail = optionDetail(monster);
      if (detail) entry.append(element('span', 'option-detail', detail));
      entry.addEventListener('pointerdown', event => event.preventDefault());
      entry.addEventListener('click', () => choose(monster));
      options.append(entry);
    });

    options.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    showMessage('');
  }

  function choose(monster) {
    selected = monster.id;
    input.value = monster.name;
    closeOptions();
    button.disabled = false;
    const detail = labels.get(searchKey(monster.name)) > 1 ? optionDetail(monster) : '';
    showMessage(detail);
    input.focus();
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
    refreshOptions();
  });

  input.addEventListener('blur', closeOptions);

  input.addEventListener('keydown', event => {
    if (event.isComposing) return;

    if (event.key === 'Escape' && !options.hidden) {
      event.preventDefault();
      closeOptions();
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.hidden && !selected) refreshOptions();
      if (!matching.length) return;
      event.preventDefault();
      const last = matching.length - 1;
      const next = event.key === 'ArrowDown' ? activeIndex + 1 : activeIndex - 1;
      highlight(next > last ? 0 : next < 0 ? last : next);
    }

    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      choose(matching[activeIndex]);
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (guesses.includes(answer.id) || !searchKey(input.value)) return;

    let monster = entriesById.get(selected);
    if (!monster) {
      const query = searchKey(input.value);
      const exact = searchable.filter(entry => entry.key === query && !guesses.includes(entry.monster.id));
      if (exact.length === 1) monster = exact[0].monster;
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
