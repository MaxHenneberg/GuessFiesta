import { compareLevels, compareSets, parseCsv } from './monster.js';
import { skillImages } from './skill-images.js';

export function createSkillCatalog(text) {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (header?.join(',') !== 'ID,Skill,Klasse,Art,Lernlevel,Abklingzeit_Sekunden,Alternativname,WikiLink') {
    throw new Error('Die Skilltabelle hat ein unbekanntes Format.');
  }

  const byId = new Map();
  for (const row of rows.filter(row => row.some(Boolean))) {
    const [id, name, groups, kind, level, seconds, alias, links] = row.map(field => field.trim());
    if (row.length !== header.length || !id || byId.has(id) || !name || !groups ||
      !['Aktiv', 'Passiv'].includes(kind) || !/^\d+$/.test(level) ||
      (kind === 'Aktiv' ? !/^\d+(\.\d+)?$/.test(seconds) : seconds !== '')) {
      throw new Error('Ungültiger oder doppelter Skill ' + id);
    }
    const urls = links.split('|').map(link => link.trim()).filter(Boolean);
    if (urls.some(link => !skillImages.has(link))) {
      throw new Error('Fehlende Bildzuordnung für ' + name + '. Bitte scripts/skill-images.mjs ausführen.');
    }
    byId.set(id, {
      id, name, alias, kind,
      classes: groups.split('|').map(group => group.trim()),
      level: Number(level),
      cooldown: seconds ? Number(seconds) : null,
      image: skillImages.get(urls[0]) || '',
    });
  }
  if (!byId.size) throw new Error('Die Skilltabelle ist leer.');
  return { entries: [...byId.values()], byId };
}

export function compareSkill(guess, target) {
  return {
    classes: compareSets(guess.classes, target.classes),
    kind: guess.kind === target.kind ? 'match' : 'different',
    level: compareLevels([guess.level], [target.level]),
    cooldown: guess.cooldown === null || target.cooldown === null
      ? (guess.cooldown === target.cooldown ? 'match' : 'different')
      : compareLevels([guess.cooldown], [target.cooldown]),
  };
}

const seconds = new Intl.NumberFormat('de-DE');

export const skillCategory = {
  noun: 'Skill',
  catalog: createSkillCatalog,
  compare: compareSkill,
  fields: [
    { key: 'classes', label: 'Klasse', value: entry => entry.classes.join(' · ') },
    { key: 'kind', label: 'Art', value: entry => entry.kind },
    { key: 'level', label: 'Lernlevel', value: entry => entry.level },
    { key: 'cooldown', label: 'Abklingzeit', value: entry =>
      entry.cooldown === null ? 'Keine' : seconds.format(entry.cooldown) + ' s' },
  ],
};
