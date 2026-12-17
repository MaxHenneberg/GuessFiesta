import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compareLevels, compareMonster, createMonsterCatalog, createMonsterPuzzle, dailyAnswer, dayKey, parseCsv, parseMonsters, searchKey } from '../src/monster.js';

const monsters = parseMonsters(await readFile(new URL('../data/monster.csv', import.meta.url), 'utf8'));

test('CSV parses line breaks, escaping, separators, and CRLF', () => {
  assert.deepEqual(parseCsv('A,B\r\n"one,\n two","quote ""here"""\r\n'), [
    ['A', 'B'], ['one,\n two', 'quote "here"'],
  ]);
  assert.throws(() => parseCsv('"open'));
  assert.throws(() => parseMonsters('Something else'));
});

test('the Crawler snapshot retains duplicates, multiple levels and source portraits', () => {
  assert.equal(monsters.length, 738);
  assert.equal(new Set(monsters.map(monster => monster.id)).size, monsters.length);
  const variants = monsters.filter(monster => monster.name === 'Skelettbogenschütze');
  assert.deepEqual(variants.map(variant => variant.levels[0]), [25, 30, 38, 103]);
  assert.deepEqual(monsters.find(monster => monster.name === 'Oberfolterer').levels, [57, 58, 59]);
  assert.equal(monsters.find(monster => monster.name === 'Königskrabbe' && monster.levels[0] === 8).image, '');
  assert.match(monsters.find(monster => monster.name === 'Schleim').image, /^https:\/\/static\.wikia\.nocookie\.net\//);
  assert.equal(searchKey('SKELETTBOGENSCHÜTZE'), searchKey('Skelettbogenschuetze'));
});

test('location hints use map names while saved IDs retain the source coordinates', () => {
  const { answer, byId } = createMonsterPuzzle(monsters, '2026-12-17');
  const oldId = JSON.stringify([JSON.stringify([
    'Verfluchter Ritter', '92', 'Lodernde Mine F6/7', 'Gewöhnliches Monster', 'Elementar Monster',
  ]), 1]);
  assert.equal(byId.get(oldId), answer);
  assert.deepEqual(answer.locations, ['Lodernde Mine']);
  const find = name => monsters.find(monster => monster.name === name);
  for (const name of ['Lavavivi', 'Verfluchter Ritterfürst']) {
    assert.equal(compareMonster(find(name), answer).location, 'match');
  }
  assert.deepEqual(find('Schildieritter').locations, ['Nebelwald', 'Bucht der Gier']);
  assert.deepEqual(find('Riesiger Findling').locations, ['Verborgenes Gefängnis 2. Etage', 'Schlummerwald']);
  assert.deepEqual(find('Lavagargoyle').locations, ['Brennende Höhle', 'Brennender Fels', 'Sumpf der Dämmerung']);
  assert.deepEqual(find('Mechaniker der Arkroute').locations, ['Arkroute', 'Kahal Schneefelder']);
  for (const location of monsters.flatMap(monster => monster.locations)) {
    assert.doesNotMatch(location, /[A-J]\s*\d|,$/);
  }
});

test('locations deduplicate after stripping grids and preserve distinct floors and modes', () => {
  const [mine, multiple, missing, floors] = parseMonsters([
    'Name,Klasse,Typ,Level,Fundort,Bildlink',
    'A,,,1,Lodernde Mine F6/7 | Lodernde Mine G1/2 | Lodernde Mine,',
    'B,,,1,"Lodernde Mine (D3, E4) | Schlummerwald C 3/4/5",',
    'C,,,1,A5 & D5 | F/G 3/4,',
    'D,,,1,Verborgenes Gefängnis 1. Etage I7 | Verborgenes Gefängnis 2. Etage | Helgas Grab (Hölle),',
  ].join('\n'));
  assert.deepEqual(mine.locations, ['Lodernde Mine']);
  assert.deepEqual(multiple.locations, ['Lodernde Mine', 'Schlummerwald']);
  assert.deepEqual(missing.locations, []);
  assert.deepEqual(floors.locations, ['Verborgenes Gefängnis 1. Etage', 'Verborgenes Gefängnis 2. Etage', 'Helgas Grab (Hölle)']);
  assert.equal(compareMonster(mine, multiple).location, 'partial');
  assert.equal(compareMonster(mine, missing).location, 'unknown');
  assert.equal(compareMonster(mine, floors).location, 'different');
});

test('only the monster puzzle excludes Kingdom Quest variants from choices and saved IDs', () => {
  const { entries, byId } = createMonsterPuzzle(monsters, '2026-04-06');
  assert.equal(byId.size, 447);
  assert.equal(entries.length, 446);
  assert.ok(entries.every(entry => entry.levels.every(level => level <= 100)));
  assert.ok(entries.some(entry => entry.levels.includes(100)));
  const locations = new Set(entries.flatMap(entry => entry.locations));
  for (const quest of [
    'Versteckte Mine', 'Seine Schleimheit', 'Marapiraten', 'Goldene Hügel', 'Millenium Robo',
    'Riesenbiene', 'Drachenjagd', 'Drachenjagd (Schwer)', 'Spinnenangriff', 'Phinochaos',
    'Gordon', 'Henneath-Rebellionskrieg', 'Erben von Bijou',
  ]) assert.equal(locations.has(quest), false, quest);
  assert.deepEqual(entries.filter(entry => entry.name === 'Skelettbogenschütze').map(entry => entry.levels), [[25]]);
  assert.deepEqual(entries.filter(entry => entry.name === 'Orkjäger').map(entry => entry.levels), [[63], [69]]);
  assert.equal(entries.some(entry => entry.name === 'Powerschleim'), false);
  assert.equal(monsters.length, 738);
});

test('only excluded daily answers are replaced, using the playable choices', () => {
  const day = '2026-12-15';
  const old = dailyAnswer(monsters, day);
  assert.deepEqual(old.locations, ['Seine Schleimheit']);
  const { entries, byId, answer } = createMonsterPuzzle(monsters, day);
  assert.equal(byId.has(old.id), false);
  assert.equal(answer, dailyAnswer(entries, day));
  assert.equal(answer.name, 'Lavavivi');
  for (const regularDay of ['2026-04-06', '2026-01-14', '2026-12-11']) {
    const puzzle = createMonsterPuzzle(monsters, regularDay);
    assert.equal(puzzle.answer, puzzle.byId.get(dailyAnswer(monsters, regularDay).id));
  }
});

test('level direction and inclusive ten percent are relative to the target', () => {
  for (const [guess, expected] of [[89, 'higher'], [90, 'near-higher'], [100, 'match'], [110, 'near-lower'], [111, 'lower']]) {
    assert.equal(compareLevels([guess], [100]), expected);
  }
  assert.equal(compareLevels([102], [113]), 'near-higher');
  assert.equal(compareLevels([101], [113]), 'higher');
  assert.equal(compareLevels([57, 58, 59], [59, 60]), 'partial');
  assert.equal(compareLevels([58, 57], [57, 58]), 'match');
  assert.equal(compareLevels([59], [57, 61]), 'mixed');
  assert.equal(compareLevels([55], [57, 58, 59]), 'near-higher');
  assert.equal(compareLevels([], [99]), 'unknown');
});

test('text and multi-location hints distinguish exact, overlapping and unavailable data', () => {
  const slime = monsters.find(monster => monster.name === 'Schleim');
  const mushroom = monsters.find(monster => monster.name === 'Pilz');
  assert.deepEqual(compareMonster(slime, mushroom), {
    rank: 'match', type: 'different', level: 'higher', location: 'partial',
  });
  assert.equal(compareMonster(slime, { ...mushroom, locations: [] }).location, 'unknown');
});

test('the Berlin calendar day determines the same daily monster for all players', () => {
  assert.equal(dayKey(new Date('2026-04-06T21:59:59Z')), '2026-04-06');
  assert.equal(dayKey(new Date('2026-04-06T22:00:00Z')), '2026-04-07');
  assert.equal(dailyAnswer(monsters, '2026-04-06').name, 'Schnecke');
  assert.notEqual(dailyAnswer(monsters, '2026-04-07').id, dailyAnswer(monsters, '2026-04-06').id);
});

test('indistinguishable CSV entries map to one choice while the daily schedule and distinct variants survive', () => {
  const variants = monsters.filter(monster => monster.name === 'Dunkler Findling');
  const catalog = createMonsterCatalog(monsters);
  const choices = catalog.monsters.filter(monster => monster.name === 'Dunkler Findling');
  assert.deepEqual(choices.map(choice => choice.levels), [[80], [69]]);
  assert.equal(variants.length, 3);
  assert.notEqual(variants[1].image, variants[2].image);
  assert.deepEqual(catalog.byId.get(variants[1].id), catalog.byId.get(variants[2].id));
  const laterRecord = dailyAnswer(monsters, '2026-01-14');
  assert.equal(laterRecord.id, variants[2].id);
  assert.equal(catalog.byId.get(laterRecord.id).id, variants[1].id);
});
