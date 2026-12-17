import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dailyNpcs, distance, parseNpcs, restorePlacements, targetCells } from '../src/npc.js';

const entries = parseNpcs(await readFile(new URL('../data/npc.csv', import.meta.url), 'utf8'));

test('the NPC catalog keeps city variants, quoted names and linked portraits or icons', () => {
  assert.equal(entries.length, 142);
  assert.equal(new Set(entries.map(npc => npc.city)).size, 6);
  assert.equal(entries.filter(npc => npc.name === 'Teleporter').length, 6);
  assert.ok(entries.some(npc => npc.name === 'Tiros, Anführer der Kreuzritter'));
  assert.ok(entries.every(npc => npc.image.startsWith('https://static.wikia.nocookie.net/')));
  assert.deepEqual(entries.find(npc => npc.name === 'Lehrmeisterin Ruby').targets, ['E5']);
  assert.throws(() => parseNpcs('Name,Stadt'));
});

test('coordinates include row J, column zero, all split formats and nearest targets', () => {
  assert.equal(distance('A0', ['J9']), 18);
  assert.equal(distance('E5', ['B3']), 5);
  for (const [source, expected] of Object.entries({
    'G2/3': ['G2', 'G3'], 'H0/1': ['H0', 'H1'], 'H/I1': ['H1', 'I1'],
    'C-D/6': ['C6', 'D6'], 'F/5-6': ['F5', 'F6'], 'I4/I5': ['I4', 'I5'],
  })) {
    assert.deepEqual(targetCells(source), expected);
    for (const target of expected) assert.equal(distance(target, targetCells(source)), 0);
  }
  assert.equal(distance('I8', targetCells('F/5-6')), 5);
  for (const bad of ['K4', 'F10', '']) assert.throws(() => targetCells(bad));
});

test('daily selection and restoration enforce three distinct NPCs and valid turns', () => {
  const rounds = dailyNpcs(entries, '2026-12-17');
  assert.deepEqual(rounds, dailyNpcs(entries, '2026-12-17'));
  assert.notDeepEqual(rounds, dailyNpcs(entries, '2026-12-18'));
  assert.equal(new Set(rounds.map(npc => npc.name)).size, 3);
  assert.throws(() => dailyNpcs(entries.filter(npc => npc.name === 'Teleporter'), '2026-12-17'));
  const all = rounds.map(({ name, city }) => ({ name, city, cell: 'B0', advanced: true }));
  assert.deepEqual(restorePlacements([...all, all[0]], rounds), all);
  for (const invalid of [{ cell: 'Z1' }, { cell: ['A0'] }, { city: 'unbekannt' }, { name: '' }]) {
    assert.deepEqual(restorePlacements([all[0], { ...all[1], ...invalid }, all[2]], rounds), all.slice(0, 1));
  }
  all[0].advanced = false;
  assert.deepEqual(restorePlacements(all, rounds), all.slice(0, 1));
});
