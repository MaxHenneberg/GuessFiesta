import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { commonMonsters, compareArea, createAreaCatalog } from '../src/area.js';
import { dailyAnswer, parseMonsters, searchKey } from '../src/monster.js';
import { createResultLink } from '../src/result-link.js';

const records = parseMonsters(await readFile(new URL('../data/monster.csv', import.meta.url), 'utf8'));
const { entries, byId } = createAreaCatalog(records);
const forest = byId.get('Nebelwald');
const beach = byId.get('Sandbucht');

test('only unique playable maps appear and the selection has its own daily seed', () => {
  assert.equal(entries.length, 54);
  assert.equal(new Set(entries.map(area => searchKey(area.name))).size, entries.length);
  for (const area of entries) {
    assert.ok(area.types.length && area.monsters.length >= 3 && area.level > 0);
    assert.deepEqual(Object.values(compareArea(area, area)), Array(4).fill('match'));
    assert.doesNotMatch(area.name, /[A-J]\d|Jobwechsel|,$/);
  }
  assert.equal(dailyAnswer(entries, '2026-12-08', 'gebiete'), forest);
  assert.notEqual(dailyAnswer(entries, '2026-12-09', 'gebiete'), forest);
});

test('coordinates, spelling variants, floors and duplicate references resolve to the right map', () => {
  assert.equal(forest.monsters.length, 20);
  assert.ok(forest.monsters.some(m => m.name === 'Schildieritter'));
  assert.equal(byId.get('Düsterer Durchgang II').monsters.length, 6);
  assert.equal(byId.get('Helgas Grab').monsters.length, 9);
  assert.equal(byId.get('Helgas Grab (Hölle)').monsters.length, 3);
  assert.equal(byId.get('Kristallschloss').monsters.length, 55);
  const first = byId.get('Verborgenes Gefängnis 1. Etage');
  const second = byId.get('Verborgenes Gefängnis 2. Etage');
  assert.deepEqual(commonMonsters(first, second).map(m => m.name), ['Findling', 'Navar']);
});

test('the median gives each distinct variant one vote and ignores missing levels', () => {
  const csv = [
    'Name,Klasse,Typ,Level,Fundort,Bildlink',
    'A,,Geist,1 | 2 | 4 | 5 | 7,Nebelwald | Sandbucht,',
    'A,,Geist,1 | 2 | 4 | 5 | 7,Nebelwald | Sandbucht,',
    'B,,Geist,10,Nebelwald,',
    'C,,Geist,11,Nebelwald,',
    'D,,Geist,100,Nebelwald,',
    'E,,Geist,,Nebelwald | Sandbucht,',
    'B,,Geist,12,Sandbucht,',
    'F,,Geist,3,Sandbucht,',
    'Extra,,Geist,1,Unbekannt,',
  ].join('\n');
  const catalog = createAreaCatalog(parseMonsters(csv));
  assert.equal(catalog.entries.length, 2);
  const woods = catalog.byId.get('Nebelwald');
  const sand = catalog.byId.get('Sandbucht');
  assert.equal(woods.level, 11);
  assert.equal(sand.level, 4);
  assert.deepEqual(commonMonsters(woods, sand).map(m => m.name), ['A', 'E']);
});

test('overlap, level direction and even identical populations distinguish different maps', () => {
  assert.deepEqual(commonMonsters(beach, forest).map(m => m.name), ['Hungriger Wolf', 'Kleiner Grünling', 'Schnelle Schildie']);
  assert.deepEqual(compareArea(beach, forest), {
    type: 'match', level: 'higher', types: 'match', monsters: 'partial',
  });
  assert.deepEqual(compareArea(byId.get('Helgas Grab'), forest), {
    type: 'different', level: 'lower', types: 'different', monsters: 'different',
  });
  assert.equal(compareArea(byId.get('Wald der Gezeiten'), forest).types, 'partial');
  assert.equal(compareArea(byId.get('Schafottplatz'), byId.get('Eingestürztes Gefängnis')).monsters, 'partial');
});

test('area shares select the correct category with or without a configured worker', () => {
  const base = 'https://example.test/previews/pr-5/';
  const rows = [Array(4).fill('match')];
  assert.equal(createResultLink(base, '2026-12-08', rows, '', 'gebiete'),
    base + 'ergebnis/gebiete.html?r=v1.2026-12-08.f');
  assert.equal(createResultLink(base, '2026-12-08', rows, 'https://external.test/', 'gebiete'),
    'https://external.test/?p=5&kategorie=gebiete&r=v1.2026-12-08.f&card=3');
});

test('all maps have a separate Wiki loading screen, including names with special characters and aliases', () => {
  assert.equal(new Set(entries.map(area => area.image)).size, entries.length);
  for (const { name, image } of entries) {
    const url = new URL(image);
    assert.equal(url.origin, 'https://static.wikia.nocookie.net');
    assert.equal(url.searchParams.get('path-prefix'), 'de');
    assert.match(url.pathname, /^\/monsterag\/images\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+_Load\.png\/revision\/latest\/scale-to-width-down\/320$/);
    const title = name === 'Leviathans Nest' ? 'Leviathan Nest' : name;
    assert.equal(decodeURIComponent(url.pathname.split('/')[5]).replaceAll('_', ' '), title + ' Load.png');
  }
});
