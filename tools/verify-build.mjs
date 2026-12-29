// Verify a production build is deployable before it reaches Vercel.
//
// Checks that both published locations contain an index.html and that
// every script/style the page references actually exists on disk, so a
// missing output directory fails here instead of in a deployment log.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputs = [join(root, 'dist'), join(root, 'apps', 'client', 'dist')];
let failed = false;

for (const out of outputs) {
  const index = join(out, 'index.html');
  if (!existsSync(index)) {
    console.error(`verify-build: missing ${index}`);
    failed = true;
    continue;
  }
  const html = readFileSync(index, 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    const file = join(out, ref);
    if (!existsSync(file)) {
      console.error(`verify-build: ${index} references missing ${ref}`);
      failed = true;
    } else {
      console.log(`verify-build: ok ${ref} (${(statSync(file).size / 1024).toFixed(1)} kB) in ${out}`);
    }
  }
}

if (failed) process.exit(1);
console.log('verify-build: both dist outputs are deployable');
