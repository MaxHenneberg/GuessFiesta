import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createSkillCatalog } from '../src/skill.js';
import { parseMonsters } from '../src/monster.js';
import { gameCategories as categories } from '../src/day-result.js';
import { talerPuzzle } from '../src/taler.js';
import { dailyNpcs, parseNpcs } from '../src/npc.js';
import { gameSuffix, maxAttempts, resultCategories } from '../src/result-link.js';
import { renderPreviewImage } from '../worker/preview-image.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = ['index.html', 'styles.css', 'favicon.png', 'src', 'data'];
const monsters = parseMonsters(await readFile(new URL('data/monster.csv', root), 'utf8'));
if (!monsters.length) throw new Error('Monster data must contain at least one entry.');

const { entries: skills } = createSkillCatalog(await readFile(new URL('data/skills.csv', root), 'utf8'));
const npcs = parseNpcs(await readFile(new URL('data/npc.csv', root), 'utf8'));
dailyNpcs(npcs, 'build');
const shop = JSON.parse(await readFile(new URL('data/taler.json', root), 'utf8'));
talerPuzzle(shop, 'build');

const sha = process.env.BUILD_SHA ?? 'local';
if (!/^(?:local|[0-9a-f]{40})$/.test(sha)) throw new Error('Invalid build commit SHA.');
const shareEndpoint = process.env.RESULT_SHARE_ENDPOINT || '';
if (shareEndpoint) {
  const url = new URL(shareEndpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('RESULT_SHARE_ENDPOINT must be an HTTPS URL without credentials, query or fragment.');
  }
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const path of files) {
  await cp(new URL(path, root), new URL(path, dist), { recursive: true });
}

// Embedded SVGs do not consistently inherit the page's reduced-motion preference.
for (const category of categories) {
  const icon = await readFile(new URL('src/' + category + '.svg', root), 'utf8');
  const still = icon.replace(/<style id="motion">[\s\S]*?<\/style>/, '');
  if (still === icon) throw new Error('Missing motion styles for ' + category);
  await writeFile(new URL('src/' + category + '-static.svg', dist), still);
}

await mkdir(new URL('ergebnis/', dist), { recursive: true });
await writeFile(new URL('result-card.png', dist), new Uint8Array(await (await renderPreviewImage([])).arrayBuffer()));
const preview = /^[1-9]\d*$/.test(process.env.PR_NUMBER) ? 'previews/pr-' + process.env.PR_NUMBER + '/' : '';
const home = 'https://maxhenneberg.github.io/GuessFiesta/' + preview;
const flames = (await readFile(new URL('index.html', root), 'utf8')).match(/<defs>[\s\S]*?<\/defs>/)[0];
const template = (await readFile(new URL('result.template.html', root), 'utf8'))
  .replaceAll('{{home}}', home).replace('{{flames}}', flames);
// Social crawlers cannot read the query string from static HTML. Publish one title per score.
const scores = new Map([['', ''], ['-l', ' · Nicht gelöst']]);
for (let n = 1; n <= maxAttempts; n++) scores.set('-w' + n, ' · ' + n + '/' + maxAttempts);
for (const [category, { label }] of Object.entries(resultCategories)) {
  const game = '../' + gameSuffix(category);
  const page = template.replaceAll('{{label}}', label).replaceAll('{{category}}', category).replaceAll('{{game}}', game);
  for (const [suffix, score] of scores) {
    await writeFile(new URL('ergebnis/' + category + suffix + '.html', dist), page.replaceAll('{{score}}', score));
  }
}
await writeFile(new URL('ergebnis/tag.html', dist), template
  .replaceAll('Geteiltes {{label}}-Ergebnis', 'Geteilte Tagesübersicht')
  .replaceAll('{{label}}', 'Tagesübersicht').replaceAll('{{score}}', '')
  .replaceAll('{{category}}', 'tag').replaceAll('{{game}}', '../'));
await writeFile(new URL('src/result-config.js', dist),
  'export const shareEndpoint = ' + JSON.stringify(shareEndpoint) + ';\n');

await writeFile(new URL('commit.txt', dist), sha + '\n');
console.log('Built ' + monsters.length + ' monster, ' + skills.length + ' skill, ' + npcs.length + ' NPC and ' + shop.items.length + ' shop records.');
