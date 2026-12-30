// Copy the client build to a dist/ folder at the repository root.
//
// Vercel failed a deployment with "No Output Directory named dist found"
// even though the build succeeded: it was looking for dist at the repo
// root, while Vite writes apps/client/dist. Publishing the same build in
// both places makes the deployment work whether the project's Root
// Directory is the repo root or apps/client.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'apps', 'client', 'dist');
const to = join(root, 'dist');

if (!existsSync(join(from, 'index.html'))) {
  console.error(`copy-client-dist: no build found at ${from} - run the client build first`);
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });

if (!existsSync(join(to, 'index.html'))) {
  console.error(`copy-client-dist: copy to ${to} did not produce index.html`);
  process.exit(1);
}

console.log(`copy-client-dist: ${from} -> ${to}`);
