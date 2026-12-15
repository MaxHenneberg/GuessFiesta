import { compareLevels, compareSets } from './monster.js';
import { skills } from './skills.js';
import { createClue, skillIcon } from './skill-art.js';

const seconds = new Intl.NumberFormat('de-DE');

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

export const skillCategory = {
  noun: 'Skill',
  catalog() {
    return { entries: skills, byId: new Map(skills.map(entry => [entry.id, entry])) };
  },
  icon(entry) {
    const frame = document.createElement('div');
    frame.className = 'portrait';
    const image = new Image();
    image.alt = '';
    image.src = skillIcon(entry.art);
    frame.append(image);
    return frame;
  },
  compare: compareSkill,
  fields: [
    { key: 'classes', label: 'Klasse', value: entry => entry.classes.join(' · ') },
    { key: 'kind', label: 'Art', value: entry => entry.kind },
    { key: 'level', label: 'Lernlevel', value: entry => entry.level },
    { key: 'cooldown', label: 'Abklingzeit', value: entry =>
      entry.cooldown === null ? 'Keine' : seconds.format(entry.cooldown) + ' s' },
  ],
  createClue,
};
