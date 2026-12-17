export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === '') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      rows.push([...row, field]);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error('Das CSV enthält ein nicht geschlossenes Feld.');
  if (row.length || field) rows.push([...row, field]);
  return rows;
}

function clean(value) {
  const trimmed = value.trim().replaceAll('\u00ad', '');
  return trimmed === '-' || trimmed === 'Bitte eintragen !' ? '' : trimmed;
}

function values(field, normalize = clean) {
  return [...new Set(field.split('|').map(normalize).filter(Boolean))];
}

// Grid references can follow a map or occupy their own pipe-separated field.
// Require a grid letter and a number so floor names and difficulty labels survive.
const gridSuffix = /(?:^|[\s,])\(?(?:zwischen\s+)?[A-J](?:\/[A-J])?\s*\d(?:[\dA-J,\s/+&-]|und)*\)?,?$/;

function cleanLocation(value) {
  return clean(value).replace(gridSuffix, '').replace(/,$/, '').trimEnd();
}

export function portraitUrl(link) {
  try {
    const url = new URL(link);
    if (url.protocol === 'https:' && url.hostname === 'static.wikia.nocookie.net') return url.href;
  } catch {
    // The source can omit the portrait.
  }
  return '';
}

export function parseMonsters(text) {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!header || header.join(',') !== 'Name,Klasse,Typ,Level,Fundort,Bildlink') {
    throw new Error('Die Monstertabelle hat ein unbekanntes Format.');
  }

  const identities = new Map();
  return rows.filter(row => row.some(Boolean)).map(row => {
    if (row.length !== header.length || !row[0].trim()) {
      throw new Error('Die Monstertabelle enthält einen unvollständigen Eintrag.');
    }

    const [name, rank, type, levels, locations, image] = row.map(clean);
    const identity = JSON.stringify([name, levels, locations, rank, type]);
    const occurrence = (identities.get(identity) ?? 0) + 1;
    identities.set(identity, occurrence);

    return {
      id: JSON.stringify([identity, occurrence]),
      name,
      rank,
      type,
      levels: values(levels).filter(level => /^\d+$/.test(level)).map(Number),
      locations: values(locations, cleanLocation),
      image: portraitUrl(image),
    };
  });
}

export function createMonsterCatalog(records) {
  const identities = new Map();
  for (const monster of records) {
    const key = JSON.stringify([
      monster.name,
      monster.rank,
      monster.type,
      [...monster.levels].sort((a, b) => a - b),
      [...monster.locations].sort(),
    ]);
    if (!identities.has(key)) identities.set(key, []);
    identities.get(key).push(monster);
  }

  const monsters = [];
  const byId = new Map();
  for (const variants of identities.values()) {
    const image = variants.find(variant => variant.image)?.image || '';
    const choice = { ...variants[0], image };
    monsters.push(choice);
    for (const variant of variants) byId.set(variant.id, choice);
  }
  return { monsters, byId };
}

// Match the Fundort of each variant, never the monster's name.
// https://fiesta-online.fandom.com/de/wiki/Kingdom_Quests
const kingdomQuests = new Set([
  'Versteckte Mine', 'Seine Schleimheit', 'Marapiraten', 'Goldene Hügel', 'Sorahs Katakomben',
  'Millenium Robo', 'Riesenbiene', 'Drachenjagd', 'Drachenjagd (Schwer)', 'Spinnenangriff',
  'Phinochaos', 'Gordon', 'Henneath-Rebellionskrieg', 'Erben von Bijou', 'Zorn des Schleimkaisers',
  'Bijous Heiligtum', 'Collisios Heiligtum', 'Schlachtfeld des Frühlings',
]);

export function createMonsterPuzzle(records, day) {
  const regular = records.filter(monster => !monster.locations.some(location => kingdomQuests.has(location)))
    .filter(monster => !monster.levels.length || monster.levels.some(level => level <= 100))
    .map(monster => ({ ...monster, levels: monster.levels.filter(level => level <= 100) }));
  const { monsters: entries, byId } = createMonsterCatalog(regular);
  // Keep the existing daily sequence wherever the scheduled variant is still playable.
  const scheduled = dailyAnswer(records, day);
  const answer = byId.get(scheduled?.id) ?? dailyAnswer(entries, day);
  return { entries, byId, answer };
}

export function searchKey(value) {
  return value.toLocaleLowerCase('de')
    .replaceAll('ß', 'ss')
    .replace(/[äöü]/g, character => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[character])
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim();
}

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function dayKey(date = new Date()) {
  return dateFormatter.format(date);
}

export function hashText(text) {
  let hash = 2166136261;
  for (const character of text) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

export function dailyAnswer(entries, day, category = 'monster') {
  return entries[hashText(category + ':' + day) % entries.length];
}

function compareText(guess, target) {
  if (!guess || !target) return 'unknown';
  return guess === target ? 'match' : 'different';
}

export function compareSets(guess, target) {
  if (!guess.length || !target.length) return 'unknown';
  const shared = guess.filter(location => target.includes(location)).length;
  if (shared === guess.length && shared === target.length) return 'match';
  return shared ? 'partial' : 'different';
}

export function compareLevels(guess, target) {
  if (!guess.length || !target.length) return 'unknown';
  const shared = guess.filter(level => target.includes(level)).length;
  if (shared === guess.length && shared === target.length) return 'match';
  if (shared) return 'partial';

  const closest = Math.min(...guess.flatMap(value => target.map(level => Math.abs(level - value))));
  const targetLevels = new Set();
  const directions = new Set();
  for (const value of guess) {
    for (const level of target) {
      if (Math.abs(level - value) === closest) {
        targetLevels.add(level);
        directions.add(Math.sign(level - value));
      }
    }
  }

  if (directions.size > 1) return 'mixed';
  const direction = directions.has(1) ? 'higher' : 'lower';
  const withinRange = closest * 10 <= Math.max(...targetLevels);
  return withinRange ? 'near-' + direction : direction;
}

export function compareMonster(guess, target) {
  return {
    rank: compareText(guess.rank, target.rank),
    type: compareText(guess.type, target.type),
    level: compareLevels(guess.levels, target.levels),
    location: compareSets(guess.locations, target.locations),
  };
}
