// Prints the hash scripts/pages-gate.js expects for a new passphrase.
//
//   node scripts/gate-hash.mjs "new passphrase"
//
// Paste the output into HASH in scripts/pages-gate.js. The salt is read from that file, so
// the two cannot drift apart. Keep the passphrase itself out of the repo.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const phrase = process.argv[2];
if (!phrase || process.argv.length !== 3) {
  console.error('Usage: node scripts/gate-hash.mjs "new passphrase"');
  process.exit(1);
}

const gate = await readFile(join(dirname(fileURLToPath(import.meta.url)), 'pages-gate.js'), 'utf8');
const salt = gate.match(/var SALT = '([^']+)';/)?.[1];
if (!salt) {
  console.error('No SALT found in scripts/pages-gate.js.');
  process.exit(1);
}

console.log(createHash('sha256').update(salt + phrase.trim(), 'utf8').digest('hex'));
