import test from 'node:test';
import assert from 'node:assert/strict';
import { skills } from '../src/skills.js';
import { skillIcon } from '../src/skill-art.js';
import { compareSkill, skillCategory } from '../src/skill.js';
import { dailyAnswer } from '../src/monster.js';
import { createResultLink } from '../src/result-link.js';
import worker from '../worker/index.js';

const { byId } = skillCategory.catalog();

test('the first ranks cover six class lines, with individual illustrations and unambiguous ids', () => {
  assert.equal(byId.size, 210);
  assert.equal(skills.length, 210);
  assert.equal(skills.filter(entry => entry.kind === 'Aktiv').length, 178);
  assert.equal(new Set(skills.map(entry => skillIcon(entry.art))).size, 210);
  for (const kind of ['Aktiv', 'Passiv']) {
    assert.deepEqual([...new Set(skills.filter(s => s.kind === kind).flatMap(s => s.classes))].sort(),
      ['Joker', 'Jäger', 'Kreuzritter', 'Krieger', 'Magier', 'Priester']);
  }
  for (const entry of skills) {
    assert.ok(entry.name && entry.classes.length && entry.level > 0);
    assert.ok(entry.kind === 'Aktiv' ? entry.cooldown > 0 : entry.cooldown === null);
    assert.deepEqual(Object.values(compareSkill(entry, entry)), Array(4).fill('match'));
  }
  assert.deepEqual(skills.filter(s => s.name === 'Rückendeckung').map(s => s.level), [100, 20, 60]);
  assert.equal(byId.get('WeaponBlast').level, 60);
  assert.equal(byId.get('WeaponBlast').cooldown, 20);
  assert.equal(byId.get('MagicMissile').cooldown, 1.8);
  assert.equal(byId.get('HeroStrike').cooldown, 2.5);
  assert.equal(dailyAnswer(skills, '2026-12-15', 'skill').name, 'Einfallsreichtum');
});

test('direction points to the target, shared classes overlap and passive skills have no cooldown', () => {
  assert.deepEqual(compareSkill(byId.get('MagicMissile'), byId.get('MagicBurst')),
    { classes: 'match', kind: 'match', level: 'higher', cooldown: 'higher' });
  assert.deepEqual(compareSkill(byId.get('FireBall'), byId.get('MagicBurst')),
    { classes: 'match', kind: 'match', level: 'lower', cooldown: 'lower' });
  assert.deepEqual(compareSkill(byId.get('MagicMissile'), byId.get('CleaveMastery')),
    { classes: 'different', kind: 'different', level: 'higher', cooldown: 'different' });
  assert.equal(compareSkill(byId.get('BraveMastery'), byId.get('CleaveMastery')).cooldown, 'match');
  assert.equal(compareSkill(byId.get('Deeper'), byId.get('TripleHit')).classes, 'partial');
});

test('the skill link delivers an anonymous four-column card with a category-specific return link', async () => {
  const hints = [['match', 'match', 'higher', 'higher'], Array(4).fill('match')];
  const base = 'https://maxhenneberg.github.io/GuessFiesta/previews/pr-9/';
  const link = createResultLink(base, '2026-12-18', hints, 'https://results.example/', 'skill');
  assert.equal(link, 'https://results.example/?p=9&kategorie=skill&r=v1.2026-12-18.cf&card=4');
  const response = worker.fetch(new Request(link));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /property="og:title" content="GuessFiesta · Skill"/);
  assert.match(html, /property="og:image" content="https:\/\/results.example\/preview.png\?r=v1.2026-12-18.cf&amp;card=4"/);
  assert.ok(html.includes('href="' + base + '?kategorie=skill"'));
  for (const word of ['Klasse', 'Art', 'Lernlevel', 'Abklingzeit']) assert.ok(html.includes('>' + word + '<'));
  assert.doesNotMatch(html, /Magiegeschoss|Magieexplosion|MagicBurst|skill-art/);
  assert.equal(worker.fetch(new Request(link.replace('=skill', '=constructor'))).status, 400);
});
