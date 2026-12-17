import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createMonsterPuzzle, parseMonsters } from '../src/monster.js';
import { createAreaCatalog } from '../src/area.js';
import { createSkillCatalog } from '../src/skill.js';
import { createResultLink, guessCode, readResultLink } from '../src/result-link.js';
import { outcome, restoreGuesses } from '../src/round.js';
import worker from '../worker/index.js';

const date = '2026-04-06';
const base = 'https://maxhenneberg.github.io/GuessFiesta/previews/pr-12/';

test('all supported variants have unambiguous compact codes', async () => {
  const monsters = parseMonsters(await readFile(new URL('../data/monster.csv', import.meta.url), 'utf8'));
  const skills = createSkillCatalog(await readFile(new URL('../data/skills.csv', import.meta.url), 'utf8'));
  for (const { entries } of [createMonsterPuzzle(monsters, date), createAreaCatalog(monsters), skills]) {
    assert.equal(new Set(entries.map(entry => guessCode(entry.id))).size, entries.length);
  }
});

test('restore only valid distinct guesses until the answer or the sixth attempt', () => {
  const byId = new Map(Array.from('abcdefg', id => [id, { id }]));
  byId.set('alias', byId.get('a'));
  const answer = byId.get('g');
  for (const [saved, expected, state] of [
    [['a', 'alias', 'invalid', 'b', 'c', 'd', 'e'], 'abcde', null],
    [['a', 'g', 'b'], 'ag', 'solved'],
    [['a', 'b', 'c', 'd', 'e', 'g'], 'abcdeg', 'solved'],
    [['a', 'b', 'c', 'd', 'e', 'f', 'g'], 'abcdef', 'failed'],
  ]) {
    const restored = restoreGuesses(saved, { byId, answer });
    assert.deepEqual(restored, [...expected]);
    assert.equal(outcome(restored, answer), state);
  }
});

test('a failed share preserves the last comparison even when all clues match', async () => {
  const guesses = [...'abcdef'];
  const rows = guesses.map(() => Array(4).fill('different'));
  const share = () => createResultLink(base, date, rows, 'https://example.test/', 'skill', { guesses, solved: false });
  assert.deepEqual(readResultLink(new URL(share())).rows.at(-1), [false, false, false, false]);
  rows[5].fill('match');
  const result = readResultLink(new URL(share()));
  assert.deepEqual(result.codes, guesses.map(guessCode));
  assert.equal(result.solved, false);
  assert.deepEqual(result.rows.at(-1), [true, true, true, true]);
  const html = await worker.fetch(new Request(share())).text();
  assert.match(html, /Nicht gelöst nach 6 Versuchen/);
  assert.ok(html.includes('content="0;url=' + base + 'ergebnis/skill.html?r=v2.'));
  assert.doesNotMatch(html, /Gelöst in/);
});

test('malformed round links are rejected', () => {
  for (const score of ['w0.a', 'l00000.a.b.c.d.e', 'wff.a.a', 'wf.a.b', 'wf.<bad>', 'w000000f.a.b.c.d.e.f.g']) {
    assert.equal(readResultLink(new URL(base + '?r=v2.' + date + '.' + score)), null, score);
  }
});
