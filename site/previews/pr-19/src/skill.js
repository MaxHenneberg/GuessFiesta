import { compareLevels, compareSets, dailyAnswer, parseCsv } from './monster.js';
import { skillImages } from './skill-images.js';
import { skillTargets } from './skill-targets.js';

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
    if (kind === 'Passiv') continue;
    const urls = links.split('|').map(link => link.trim()).filter(Boolean);
    if (urls.some(link => !skillImages.has(link))) {
      throw new Error('Fehlende Bildzuordnung für ' + name + '. Bitte scripts/skill-images.mjs ausführen.');
    }
    const targetType = skillTargets.get(id);
    if (!targetType) throw new Error('Fehlende Zielart für ' + id);
    byId.set(id, {
      id, name, alias, kind, targetType,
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
    targetType: guess.targetType === target.targetType ? 'match' : 'different',
    level: compareLevels([guess.level], [target.level]),
    cooldown: guess.cooldown === null || target.cooldown === null
      ? (guess.cooldown === target.cooldown ? 'match' : 'different')
      : compareLevels([guess.cooldown], [target.cooldown]),
  };
}

const seconds = new Intl.NumberFormat('de-DE');

export const skillCategory = {
  noun: 'Skill',
  catalog(text, day) {
    const { entries, byId } = createSkillCatalog(text);
    const scheduled = dailyAnswer(entries, day, 'skill');
    // Keep scheduled answers with icons. All active skills remain valid guesses.
    const answer = scheduled.image ? scheduled : dailyAnswer(entries.filter(entry => entry.image), day, 'skill');
    if (!answer) throw new Error('Keine Skills mit Bild verfügbar.');
    return { entries, byId, answer };
  },
  createClue,
  compare: compareSkill,
  fields: [
    { key: 'classes', label: 'Klasse', value: entry => entry.classes.join(' · ') },
    { key: 'targetType', label: 'Zielart', value: entry => entry.targetType },
    { key: 'level', label: 'Lernlevel', value: entry => entry.level },
    { key: 'cooldown', label: 'Abklingzeit', value: entry =>
      entry.cooldown === null ? 'Keine' : seconds.format(entry.cooldown) + ' s' },
  ],
};

function createClue(frame, answer) {
  const canvas = frame.querySelector('canvas');
  const progress = frame.querySelector('.clue-progress');
  const sizes = [4, 6, 9, 14, 21, 34];
  const icon = new Image();
  icon.referrerPolicy = 'origin';
  let step = 0;
  let loaded = false;

  function draw() {
    const size = sizes[step];
    const sharp = step === sizes.length - 1;
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    // Cross-origin images can be drawn directly. No pixel readback or export is needed.
    context.drawImage(icon, 0, 0, size, size);
    canvas.classList.toggle('pixelated', !sharp);
    canvas.setAttribute('aria-label', sharp ? 'Skill-Symbol vollständig aufgedeckt' :
      'Verpixeltes Skill-Symbol, Stufe ' + (step + 1) + ' von ' + sizes.length);
    for (const [index, dot] of [...progress.children].entries()) dot.classList.toggle('lit', index <= step);
    frame.hidden = false;
  }

  icon.onload = () => {
    loaded = true;
    progress.replaceChildren(...sizes.map(() => document.createElement('span')));
    draw();
  };
  icon.onerror = () => {
    document.getElementById('description').textContent =
      'Das Skill-Symbol ist gerade nicht verfügbar. Vergleiche Klasse, Zielart, Lernlevel und Abklingzeit.';
  };
  icon.src = answer.image;
  return (attempts, solved) => {
    const next = solved ? sizes.length - 1 : Math.min(attempts, sizes.length - 1);
    if (step === next) return;
    step = next;
    if (loaded) draw();
  };
}
