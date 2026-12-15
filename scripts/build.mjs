import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { parseMonsters } from '../src/monster.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = ['index.html', 'styles.css', 'favicon.png', 'src', 'data'];
const monsters = parseMonsters(await readFile(new URL('data/monster.csv', root), 'utf8'));
if (!monsters.length) throw new Error('Monster data must contain at least one entry.');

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

await mkdir(new URL('ergebnis/', dist), { recursive: true });
const template = await readFile(new URL('result.template.html', root), 'utf8');
for (const [category, label, game] of [['monster', 'Monster', '../'], ['gebiete', 'Gebiete', '../?kategorie=gebiete']]) {
  const page = template.replaceAll('{{label}}', label).replaceAll('{{category}}', category).replaceAll('{{game}}', game);
  await writeFile(new URL('ergebnis/' + category + '.html', dist), page);
}
await writeFile(new URL('src/result-config.js', dist),
  'export const shareEndpoint = ' + JSON.stringify(shareEndpoint) + ';\n');

await writeFile(new URL('commit.txt', dist), sha + '\n');
console.log('Built ' + monsters.length + ' monster records.');
