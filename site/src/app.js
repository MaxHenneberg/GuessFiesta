import { compareMonster, createMonsterPuzzle, dailyAnswer, dayKey, parseMonsters, searchKey } from './monster.js';
import { commonMonsters, compareArea, createAreaCatalog } from './area.js';
import { createResultLink, maxSharedAttempts, readResultLink, solvedLabel } from './result-link.js';
import { shareEndpoint } from './result-config.js';
import { twitterIntent } from './social-share.js';

const categories = {
  monster: {
    noun: 'Monster',
    icon: monster => portrait(monster, 'Porträt von '),
    catalog: createMonsterPuzzle,
    compare: compareMonster,
    fields: [
      { key: 'rank', label: 'Klasse', value: monster => monster.rank },
      { key: 'type', label: 'Typ', value: monster => monster.type },
      { key: 'level', label: 'Level', value: monster => monster.levels.join(', ') },
      { key: 'location', label: 'Fundort', value: monster => monster.locations.join(' · ') },
    ],
  },
  gebiete: {
    noun: 'Gebiet',
    icon: area => portrait(area, 'Ladebildschirm von ', 'load-screen'),
    catalog: createAreaCatalog,
    compare: compareArea,
    fields: [
      { key: 'type', label: 'Gebietstyp', value: area => area.type },
      { key: 'level', label: 'Monsterlevel', value: area => area.level },
      { key: 'types', label: 'Monstertypen', value: area =>
        area.types.map(type => type.replace('Beschworenes Monster', 'Beschworen').replace('Elementar Monster', 'Elementar')).join(' · ') },
      { key: 'monsters', label: 'Gemeinsame Monster', value: sharedPopulation },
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

function portrait(entry, label, style) {
  const frame = element('div', 'portrait');
  if (style) frame.classList.add(style);
  const placeholder = element('span', 'image-placeholder', '?');
  placeholder.setAttribute('role', 'img');
  placeholder.setAttribute('aria-label', 'Kein Bild verfügbar');
  frame.append(placeholder);

  if (entry.image) {
    const image = element('img');
    image.alt = label + entry.name;
    image.decoding = 'async';
    image.referrerPolicy = 'origin';
    image.hidden = true;
    image.addEventListener('load', () => {
      placeholder.hidden = true;
      image.hidden = false;
    }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    frame.append(image);
    image.src = entry.image;
  }

  return frame;
}

function sharedPopulation(guess, answer) {
  const shared = commonMonsters(guess, answer);
  const label = shared.length + ' von ' + guess.monsters.length;
  if (!shared.length) return label;
  const details = element('details');
  const summary = element('summary', null, label);
  summary.setAttribute('aria-label', label + ' gemeinsame Monster in ' + guess.name);
  details.append(summary, element('p', null, shared.map(monster => monster.name).join(' · ')));
  return details;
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

function createGuessRow(category, entry, answer) {
  const row = element('tr');
  const title = element('th');
  title.scope = 'row';
  const heading = element('div', 'guess-title');
  heading.append(category.icon(entry), element('span', 'guess-name', entry.name));
  title.append(heading);
  row.append(title);

  const comparison = category.compare(entry, answer);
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
    const value = element('div', 'cell-value');
    value.append(field.value(entry, answer) || '–');
    cell.append(label, value, hint);
    row.append(cell);
  }

  return row;
}

const requested = new URL(location.href).searchParams.get('kategorie');
const isArea = requested === 'gebiete';
const isSkill = requested === 'skill';
const categoryKey = isArea || isSkill ? requested : 'monster';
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
const selectedVariant = byId('selected-variant');
const message = byId('search-message');
const gameStatus = byId('game-status');
const guessRows = byId('guess-rows');
const attemptCount = byId('attempt-count');
const table = byId('guesses');
const emptyBoard = byId('empty-board');
const win = byId('win');
const shareStatus = byId('share-status');
const shareFallback = byId('share-fallback');
const fallbackLink = byId('share-fallback-link');

byId(categoryKey).setAttribute('aria-current', 'page');
byId('static-emblem').srcset = new URL('./' + categoryKey + '-static.svg', import.meta.url).href;
byId('category-emblem').src = new URL('./' + categoryKey + '.svg', import.meta.url).href;
for (const [key, id] of Object.entries({ monster: 'monster-rules', gebiete: 'area-rules', skill: 'skill-rules' })) {
  if (key !== categoryKey) byId(id).remove();
  else byId(id).hidden = false;
}
if (isSkill) {
  document.title = 'GuessFiesta – Skill';
  byId('category').textContent = 'Skill';
  byId('page-title').replaceChildren('Der Skill ', element('br'), 'des Tages');
  byId('description').textContent = 'Errate den Skill aus Fiesta Online. Mit jedem Fehlversuch wird sein Symbol klarer.';
  byId('play').setAttribute('aria-label', 'Skill raten');
  input.placeholder = 'Skillname';
  options.setAttribute('aria-label', 'Passende Skills');
  message.textContent = 'Skills werden geladen …';
  byId('entry-heading').textContent = 'Skill';
  const source = document.querySelector('.site-footer a');
  source.href = 'https://fiesta-online.fandom.com/de/';
  source.textContent = 'Skillbilder aus dem Fiesta-Online-Wiki ↗';
} else if (isArea) {
  document.title = 'GuessFiesta – Gebiete';
  byId('category').textContent = 'Gebiete';
  byId('page-title').replaceChildren('Das Gebiet ', element('br'), 'des Tages');
  byId('description').textContent = 'Errate ein Gebiet aus Fiesta Online. Vergleiche Gebietstyp, Monsterlevel, Monstertypen und gemeinsame Monster.';
  byId('play').setAttribute('aria-label', 'Gebiet raten');
  input.placeholder = 'Gebietsname';
  options.setAttribute('aria-label', 'Passende Gebiete');
  message.textContent = 'Gebietsdaten werden geladen …';
  byId('entry-heading').textContent = 'Gebiet';
  table.classList.add('areas');
}

byId('show-rules').addEventListener('click', () => {
  const rules = byId('rules');
  rules.open = true;
  rules.querySelector('summary').focus();
  rules.scrollIntoView({ block: 'nearest' });
});

byId('copy-discord').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(fallbackLink.value);
    shareFallback.hidden = true;
    shareStatus.textContent = 'Discord-Link kopiert.';
  } catch {
    shareFallback.hidden = false;
    shareStatus.textContent = 'Kopiere den markierten Link und füge ihn in Discord ein.';
    fallbackLink.focus();
    fallbackLink.select();
  }
});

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
  const category = isSkill
    ? { ...(await import('./skill.js')).skillCategory, icon: entry => portrait(entry, 'Symbol von ', 'skill-icon') }
    : categories[categoryKey];
  const duplicate = `${isSkill ? 'Diesen' : 'Dieses'} ${category.noun} hast du bereits geraten.`;
  const missing = `${isSkill ? 'Kein passender' : 'Kein passendes'} ${category.noun} gefunden.`;
  const source = isSkill ? '../data/skills.csv' : '../data/monster.csv';
  const response = await fetch(new URL(source, import.meta.url));
  if (!response.ok) throw new Error('Daten konnten nicht geladen werden.');
  const text = await response.text();
  const records = isSkill ? text : parseMonsters(text);
  const { entries, byId: entriesById, answer = dailyAnswer(entries, date, categoryKey) } = category.catalog(records, date);
  if (!entries.length) throw new Error('Keine Einträge für ' + categoryKey);

  const grouped = new Map();
  for (const entry of entries) {
    const key = searchKey(entry.name);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(entry);
  }
  const searchable = [...grouped].map(([key, variants]) => ({ key, name: variants[0].name, variants }));
  for (const entry of entries) {
    if (!entry.alias) continue;
    const key = searchKey(entry.alias);
    grouped.set(key, [entry]);
    searchable.push({ key, name: entry.alias, variants: [entry] });
  }
  const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
  const guesses = storedGuesses(storageKey, entriesById);
  const revealClue = category.createClue?.(byId('skill-clue'), answer);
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

    const solved = guesses.includes(answer.id);
    if (isSkill) {
      revealClue(guesses.length, solved);
      const last = entriesById.get(guesses.at(-1));
      byId('same-hints').hidden = solved || !last ||
        !Object.values(category.compare(last, answer)).every(value => value === 'match');
    }
    if (solved) {
      closeOptions();
      form.hidden = true;
      const result = element('div');
      result.append(
        element('h2', null, 'Richtig geraten!'),
        element('p', 'answer', answer.name),
        element('p', 'win-detail', solvedLabel(guesses.length)),
      );
      byId('win-summary').replaceChildren(category.icon(answer), result);
      const hints = guesses.map(id => {
        const comparison = category.compare(entriesById.get(id), answer);
        return category.fields.map(field => comparison[field.key]);
      });
      byId('share-result').hidden = hints.length > maxSharedAttempts;
      if (hints.length <= maxSharedAttempts) {
        const resultLink = createResultLink(new URL('../', import.meta.url), date, hints, shareEndpoint, categoryKey);
        fallbackLink.value = resultLink;
        const sharedResult = readResultLink(new URL(resultLink));
        byId('share-twitter').href = twitterIntent(sharedResult, resultLink, categoryKey);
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
    if (isSkill) return monster.classes.join(' · ') + ' · Lernlevel ' + monster.level;
    const level = monster.levels.length ? 'Level ' + monster.levels.join(', ') : '';
    return [level, monster.locations.join(' · '), monster.rank, monster.type]
      .filter(Boolean).join(' · ') || 'Variante ' + (index + 1);
  }

  function closeVariants() {
    variantField.hidden = true;
    variantInput.replaceChildren();
    selectedVariant.textContent = '';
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
      showMessage(guessed ? duplicate : missing);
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
    const level = entry => isSkill ? entry.level : (entry.levels[0] ?? 0);
    const ordered = [...variants].sort((a, b) => level(a) - level(b));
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
    selectedVariant.textContent = variantInput.selectedOptions[0].text;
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

    let entry = entriesById.get(selected);
    if (!entry) {
      const query = searchKey(input.value);
      const group = grouped.get(query);
      const exact = group ? availableVariants(group) : [];
      if (exact.length === 1) entry = exact[0];
      else if (exact.length) {
        choose(group[0].name, exact);
        return;
      }
    }

    if (!entry || guesses.includes(entry.id)) {
      input.focus();
      refreshOptions();
      const error = grouped.has(searchKey(input.value)) ? duplicate :
        matching.length ? `Wähle ${isSkill ? 'einen' : 'ein'} ${category.noun} aus den Vorschlägen.` : message.textContent;
      showMessage(error, true);
      gameStatus.textContent = error;
      return;
    }

    guesses.push(entry.id);
    saveGuesses(storageKey, guesses);
    guessRows.prepend(createGuessRow(category, entry, answer));
    input.value = '';
    selected = null;
    button.disabled = true;
    closeOptions();
    closeVariants();
    showMessage('');
    showBoard();

    if (entry.id === answer.id) {
      win.tabIndex = -1;
      win.focus();
    } else {
      gameStatus.textContent = entry.name + ' wurde eingetragen. ' + attemptLabel(guesses.length) + '.';
      input.focus();
    }
  });
}

start().catch(error => {
  console.error(error);
  const source = isSkill ? 'Skilldaten' : isArea ? 'Gebietsdaten' : 'Monsterdaten';
  showMessage(source + ' konnten nicht geladen werden. Lade die Seite erneut.', true);
  emptyBoard.textContent = 'Das Tagesrätsel ist gerade nicht verfügbar.';
  gameStatus.textContent = message.textContent;
});
