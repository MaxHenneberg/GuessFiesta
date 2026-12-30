import { dailyAnswer, parseCsv, portraitUrl } from './monster.js';

export const rows = 'ABCDEFGHIJ';
export const columns = '0123456789';
export const roundCount = 3;

export function targetCells(value) {
  if (/^[A-J]\d$/.test(value)) return [value];
  if (/^[A-J]\d\/[A-J]\d$/.test(value)) return value.split('/');
  const across = /^([A-J])[/-]([A-J])\/?(\d)$/.exec(value);
  if (across) return [across[1] + across[3], across[2] + across[3]];
  const down = /^([A-J])\/?(\d)[/-](\d)$/.exec(value);
  if (down) return [down[1] + down[2], down[1] + down[3]];
  throw new Error('Unbekannte NPC-Koordinaten: ' + value);
}

export function parseNpcs(csv) {
  const [header, ...records] = parseCsv(csv.replace(/^\uFEFF/, ''));
  if (header?.slice(0, 6).join(',') !== 'Name,Stadt,Koordinaten,Beruf,Iconlink,Bildlink') {
    throw new Error('Die NPC-Tabelle hat ein unbekanntes Format.');
  }
  return records.filter(row => row.some(Boolean)).map(row => {
    const [name, city, location, , icon, image] = row.map(field => field.trim());
    if (!name || !city) throw new Error('Name oder Stadt fehlt.');
    const picture = portraitUrl(image);
    return { name, city, targets: targetCells(location), image: picture || portraitUrl(icon), iconOnly: !picture };
  });
}

export function dailyNpcs(entries, date) {
  const rounds = [];
  for (let index = 0; index < roundCount; index++) {
    if (!entries.length) throw new Error('Zu wenige verschiedene NPCs.');
    const npc = dailyAnswer(entries, date, 'npc-' + index);
    rounds.push(npc);
    entries = entries.filter(entry => entry.name !== npc.name);
  }
  return rounds;
}

export function distance(guess, targets) {
  return Math.min(...targets.map(target =>
    Math.abs(rows.indexOf(guess[0]) - rows.indexOf(target[0])) + Math.abs(guess[1] - target[1])));
}

// Only accept a contiguous sequence of confirmed guesses for today's NPCs.
// Scores and targets always come from the current catalog.
export function restorePlacements(saved, rounds) {
  const placements = [];
  for (const npc of rounds) {
    const guess = saved[placements.length];
    if (guess?.name !== npc.name || guess.city !== npc.city ||
        typeof guess.cell !== 'string' || !/^[A-J]\d$/.test(guess.cell)) break;
    placements.push(guess);
    if (guess.advanced !== true) break;
  }
  return placements;
}
