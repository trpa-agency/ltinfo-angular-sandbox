// Builds the GitHub Pages copy of the app into dist/sandbox-web/browser.
//
//   node scripts/build-pages.mjs [base path, default /ltinfo-angular-sandbox/]
//
// The base path is the repository name between slashes, because a project site is served
// at https://<owner>.github.io/<repo>/. The workflow passes it in; locally the default fits
// a repository with this folder's name.
//
// GitHub Pages has no rewrite rules, so a deep link such as /<repo>/programs/41 would 404.
// Every address the app links to gets its own copy of index.html (programs/41/index.html),
// so it loads with status 200, and the Angular router takes the address from there.
// 404.html, also a copy, catches anything else; it works but loads with status 404.
//
// The Pages copy is public, so it sits behind a passphrase gate: scripts/pages-gate.js is
// copied in as gate.js and loaded first in <head> of index.html before the copies are made,
// so every address asks. See the notes at the top of that file.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

let base = process.argv[2] ?? '/ltinfo-angular-sandbox/';
if (!base.startsWith('/')) base = `/${base}`;
if (!base.endsWith('/')) base = `${base}/`;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'sandbox-web', 'browser');

const build = spawnSync('npx', ['ng', 'build', '--configuration', 'pages', '--base-href', base], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (build.status !== 0) process.exit(build.status ?? 1);

const index = join(out, 'index.html');

// The gate: a plain script, first in <head>, so the page is covered before it draws. The
// address carries a short hash of the file, so a new passphrase is not held back by a cache.
const gate = await readFile(join(root, 'scripts', 'pages-gate.js'));
await writeFile(join(out, 'gate.js'), gate);
const gateTag = `<script src="${base}gate.js?v=${createHash('sha256').update(gate).digest('hex').slice(0, 8)}"></script>`;
const html = await readFile(index, 'utf8');
if (!/<head>/.test(html)) {
  console.error('No <head> in the built index.html, so the passphrase gate was not added.');
  process.exit(1);
}
await writeFile(index, html.replace(/<head>/, `<head>${gateTag}`));

const snapshot = async (name) => JSON.parse(await readFile(join(root, 'static-api', `${name}.json`), 'utf8'));
const routes = [
  'programs',
  'about',
  'data-model',
  'project-plan',
  'proposed-programs',
  ...(await snapshot('monitoring-programs')).map((p) => `programs/${p.MonitoringProgramID}`),
  ...(await snapshot('categories')).map((c) => `category/${c.Folder}`),
];
for (const route of routes) {
  await mkdir(join(out, route), { recursive: true });
  await copyFile(index, join(out, route, 'index.html'));
}
await copyFile(index, join(out, '404.html'));
// Serve files and folders that start with an underscore as they are.
await writeFile(join(out, '.nojekyll'), '');
console.log(`Pages build in dist/sandbox-web/browser, base ${base}, ${routes.length} addresses.`);
