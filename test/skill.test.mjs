import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { sectionFiles } from '../scripts/skill-images.mjs';
import { createSkillCatalog, compareSkill, skillCategory } from '../src/skill.js';
import { skillImages } from '../src/skill-images.js';
import { skillTargets } from '../src/skill-targets.js';
import { createResultLink } from '../src/result-link.js';

const csv = await readFile(new URL('../data/skills.csv', import.meta.url), 'utf8');
const { entries, byId } = createSkillCatalog(csv);

test('only active skills remain playable, with icons only for linked sections', () => {
  assert.equal(entries.length, 178);
  assert.equal(byId.size, 178);
  assert.equal(entries.filter(entry => entry.image).length, 166);
  assert.equal(skillImages.size, 199);
  for (const url of skillImages.values()) {
    assert.equal(new URL(url).origin, 'https://static.wikia.nocookie.net');
  }
  assert.match(byId.get('TripleHit').image, /Dreifachschlag_%2801%29\.png/);
  assert.ok(entries.every(entry => entry.kind === 'Aktiv'));
  assert.equal(byId.has('BackgroundDefenseJ'), false);
  assert.deepEqual(byId.get('Deeper').classes, ['Krieger', 'Jäger']);
});

test('only scheduled skills without icons are replaced and they remain guessable', () => {
  const ordinary = skillCategory.catalog(csv, '2026-12-15');
  assert.equal(ordinary.answer.name, 'Befehl des Killers');
  const replacement = skillCategory.catalog(csv, '2026-12-12');
  assert.equal(replacement.answer.name, 'Bindender Hieb');
  assert.ok(replacement.answer.image);
  assert.equal(replacement.entries.length, 178);
  assert.equal(replacement.byId.get('LegelsBlessing').name, 'Legels Segen');
  assert.equal(replacement.byId.get('LegelsBlessing').image, '');
});

test('missing or stale CSV inputs fail the build', () => {
  assert.throws(() => createSkillCatalog(''), /Format/);
  assert.throws(() => createSkillCatalog(csv.replace('TripleHit,', 'Unknown,')), /Fehlende Zielart/);
  assert.throws(() => createSkillCatalog(csv.replace('SeverBone,', 'TripleHit,')), /doppelter/);
  assert.throws(() => createSkillCatalog(csv.replace('#Dreifachschlag', '#Unbekannt')), /Bildzuordnung/);
  assert.throws(() => createSkillCatalog(csv.replace(',3,5,,', ',3,,,')), /Ungültiger/);
});

test('rank one is resolved inside the requested section only', () => {
  const sections = ['A', 'B', 'C'].map(line => ({ line, anchor: line, level: '4' }));
  const files = sectionFiles({
    sections,
    wikitext: '<h4>A</h4>[02] [[Datei:Zwei.png]]<h4>B</h4>[01] [[Bild:Eins.png|34px]]<h4>C</h4>',
  });
  assert.equal(files.get('A'), undefined);
  assert.equal(files.get('B'), 'Datei:Eins.png');
  assert.equal(files.get('C'), undefined);
});

test('skill hints handle shared classes, fractional seconds and target types', () => {
  const warrior = byId.get('TripleHit');
  assert.deepEqual(compareSkill(byId.get('Deeper'), warrior), {
    classes: 'partial', targetType: 'match', level: 'lower', cooldown: 'lower',
  });
  assert.equal(byId.get('MagicMissile').cooldown, 1.8);
  assert.equal(compareSkill(byId.get('MagicMissile'), warrior).cooldown, 'higher');
  assert.equal(compareSkill(byId.get('LightArmor'), warrior).targetType, 'different');
});

test('all active IDs have one explicit rank-one target including exceptions to simple radius checks', () => {
  assert.deepEqual(new Set(skillTargets.keys()), new Set(byId.keys()));
  for (const [type, ids] of Object.entries({
    Einzelziel: ['TripleHit', 'Judge', 'Heal', 'LightningWave', 'BombShot', 'Blind'],
    Fläche: ['MagicBurst', 'WeaponBlast', 'BurnPain', 'WolfClaw'],
    Selbst: ['Hide', 'Blink', 'LightArmor', 'NatureCasting'],
    Gruppe: ['LegelsBlessing', 'Blessing', 'WindCharge', 'SilverLining'],
    Beschwörung: ['Summon'],
  })) {
    for (const id of ids) assert.equal(byId.get(id).targetType, type, id);
  }
});

test('skill shares stay in their own preview when no external worker is configured', () => {
  const home = 'https://example.org/GuessFiesta/previews/pr-123/';
  const link = createResultLink(home, '2026-12-10', [Array(4).fill('match')], '', 'skill');
  assert.equal(link, home + 'ergebnis/skill.html?r=v1.2026-12-10.f&hinweis=zielart');
});
