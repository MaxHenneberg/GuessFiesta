import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createSkillCatalog } from '../src/skill.js';
import { parseMonsters } from '../src/monster.js';
import { gameSuffix, resultCategories } from '../src/result-link.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = ['index.html', 'styles.css', 'favicon.png', 'src', 'data'];
const monsters = parseMonsters(await readFile(new URL('data/monster.csv', root), 'utf8'));
if (!monsters.length) throw new Error('Monster data must contain at least one entry.');

const { entries: skills } = createSkillCatalog(await readFile(new URL('data/skills.csv', root), 'utf8'));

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
for (const category of Object.keys(resultCategories)) {
  const icon = await readFile(new URL('src/' + category + '.svg', root), 'utf8');
  const still = icon.replace(/<style id="motion">[\s\S]*?<\/style>/, '');
  if (still === icon) throw new Error('Missing motion styles for ' + category);
  await writeFile(new URL('src/' + category + '-static.svg', dist), still);
}

await mkdir(new URL('ergebnis/', dist), { recursive: true });
const template = await readFile(new URL('result.template.html', root), 'utf8');
for (const [category, { label }] of Object.entries(resultCategories)) {
  const game = '../' + gameSuffix(category);
  const page = template.replaceAll('{{label}}', label).replaceAll('{{category}}', category).replaceAll('{{game}}', game);
  await writeFile(new URL('ergebnis/' + category + '.html', dist), page);
}
await writeFile(new URL('src/result-config.js', dist),
  // The existing share service labels the second Skill clue as a letter count.
  "export const shareEndpoint = new URLSearchParams(location.search).get('kategorie') === 'skill' ? '' : " +
  JSON.stringify(shareEndpoint) + ';\n');

await writeFile(new URL('commit.txt', dist), sha + '\n');
console.log('Built ' + monsters.length + ' monster and ' + skills.length + ' skill records.');
