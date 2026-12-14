import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { parseMonsters } from '../src/monster.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = ['index.html', 'styles.css', 'favicon.png', 'src', 'data'];
const monsters = parseMonsters(await readFile(new URL('data/monster.csv', root), 'utf8'));
if (!monsters.length) throw new Error('Monster data must contain at least one entry.');

const sha = process.env.BUILD_SHA ?? 'local';
if (!/^(?:local|[0-9a-f]{40})$/.test(sha)) throw new Error('Invalid build commit SHA.');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const path of files) {
  await cp(new URL(path, root), new URL(path, dist), { recursive: true });
}

await writeFile(new URL('commit.txt', dist), sha + '\n');
console.log('Built ' + monsters.length + ' monster records.');
