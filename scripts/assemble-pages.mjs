import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [stateWorktree, artifact, pr] = process.argv.slice(2);
if (!stateWorktree || !artifact || (pr && !/^[1-9]\d*$/.test(pr))) {
  throw new Error('Usage: assemble-pages.mjs STATE_WORKTREE ARTIFACT [PR_NUMBER]');
}

const site = resolve(stateWorktree, 'site');
const destination = pr ? join(site, 'previews', 'pr-' + pr) : site;
await mkdir(destination, { recursive: true });

for (const entry of await readdir(destination)) {
  if (pr || entry !== 'previews') await rm(join(destination, entry), { recursive: true });
}

await cp(resolve(artifact), destination, { recursive: true });
