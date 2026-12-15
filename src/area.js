import { loadingScreens } from './area-images.js';
import { compareLevels, compareSets, createMonsterCatalog } from './monster.js';

// Curated from https://fiesta-online.fandom.com/de/wiki/Weltkarte.
// Keep only real maps, not quest pointers, coordinates or difficulty aliases.
const groups = {
  Stadt: ['Roumen', 'Uruga'],
  Feldgebiet: [
    'Wald der Gezeiten', 'Sandbucht', 'Nebelwald', 'Bucht der Gier', 'Brennender Hügel',
    'Mondscheingrab', 'Düsterer Durchgang I', 'Grab im Rebstock', 'Goblinlager',
    'Eingestürztes Gefängnis', 'Schafottplatz', 'Düsterer Durchgang II', 'Alte Elfenwälder',
    'Schlummerwald', 'Dunkles Land', 'Tal von Adelia', 'Kahal-Ebenen', 'Kahal Schneefelder', 'Kahal-Schlucht',
  ],
  Kriegslager: ['Sandige Hügel', 'Brennender Fels', 'Sumpf der Dämmerung', 'Ruinen von Alberstol'],
  Mine: ['Echohöhle', 'Windige Höhle', 'Goldene Höhle'],
  'Kleine Höhle': ['Höhle des Fiebers', 'Brennende Höhle', 'Höhle der Erinnerungen', 'Gefährliche Höhle'],
  Krypta: [
    'Pulsarenkammer I', 'Pulsarenkammer II', 'Verborgenes Gefängnis 1. Etage',
    'Verborgenes Gefängnis 2. Etage', 'Lodernde Mine', 'Seelentempel',
  ],
  Raidgebiet: [
    'Helgas Grab', 'Helgas Grab (Hölle)', 'Malephars Versteck', 'Malephars Versteck (Hölle)',
    'Psykens Anwesen', 'Dornenhöhle', 'König Albireos Versteck', 'König Albireos Versteck (Hölle)',
  ],
  Verlies: [
    'Versteck des Marloneclans', 'Friedhof der Toten', 'Verborgener Gipfel', 'Fesseln der Dunkelheit',
    'Land der Herausforderungen', 'Trumpftrümmer', 'Heiliger Schrein des Hüters', 'Moor der Tränen',
    'Wurzel des Baums des Lebens', 'Psykens Garten', 'Arkroute',
  ],
  Instanz: ['Turm von Iyzel', 'Kristallschloss', 'Drachengrab', 'Leviathans Nest'],
};

const aliases = new Map([
  ['Düsterer Durchgang 2', 'Düsterer Durchgang II'],
  ["Helga's Grab", 'Helgas Grab'],
  ['Leviathan Nest', 'Leviathans Nest'],
  ['Kahal Ebenen', 'Kahal-Ebenen'],
]);

function areaName(location) {
  const name = location.replace(/,$/, '')
    .replace(/ \[Hölle\]$/, ' (Hölle)')
    .replace(/ \(\d+\. Ebene\)$/, '')
    .replace(/ \(?[A-J]\s*\d[\dA-J, /+]*\)?$/, '');
  return aliases.get(name) ?? name;
}

function median(levels) {
  const sorted = levels.toSorted((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

export function createAreaCatalog(records) {
  const populations = new Map();
  for (const monster of createMonsterCatalog(records).monsters) {
    const names = new Set(monster.locations.map(areaName));
    if (names.has('Verborgenes Gefängnis') && names.has('1. & 2. Etage')) {
      names.add('Verborgenes Gefängnis 1. Etage');
      names.add('Verborgenes Gefängnis 2. Etage');
    }
    for (const name of names) {
      if (!populations.has(name)) populations.set(name, []);
      populations.get(name).push(monster);
    }
  }

  const areas = [];
  for (const [type, names] of Object.entries(groups)) {
    for (const name of names) {
      const monsters = populations.get(name) ?? [];
      const levels = monsters.filter(monster => monster.levels.length).map(monster => median(monster.levels));
      const types = [...new Set(monsters.map(monster => monster.type).filter(Boolean))].sort();
      if (levels.length < 3 || !types.length) continue;
      areas.push({ id: name, name, type, level: Math.round(median(levels)), types, monsters, image: loadingScreens.get(name) });
    }
  }
  return { entries: areas, byId: new Map(areas.map(area => [area.id, area])) };
}

export function commonMonsters(guess, target) {
  return guess.monsters.filter(monster => target.monsters.includes(monster));
}

export function compareArea(guess, target) {
  return {
    type: guess.type === target.type ? 'match' : 'different',
    level: compareLevels([guess.level], [target.level]),
    types: compareSets(guess.types, target.types),
    // Different maps can have identical lists (Schafottplatz and Eingestürztes Gefängnis).
    monsters: guess.id === target.id ? 'match' : commonMonsters(guess, target).length ? 'partial' : 'different',
  };
}
