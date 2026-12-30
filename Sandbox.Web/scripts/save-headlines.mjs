// Saves the headline figure of every program that has one into public/data/headlines.json.
//
//   node scripts/save-headlines.mjs        (npm run save:headlines)
//
// A headline is the latest value of a program's first chart, with its record for the trend
// line (src/app/lib/headline.ts). The home page and the program header read it live from the
// map service, which takes seconds to answer, so they show the saved figure at once and swap
// in the live one when it arrives. Run this after a chart's settings change and before a
// release: a saved figure is used only for the measure it was saved from (measureMark), so an
// old file costs speed, never a wrong number.
//
// It runs the app's own code, bundled for Node, against the same services the pages read, so a
// saved figure is worked out exactly as a live one is. Files a measure reads by a relative
// address (data/...) are read from public/. A program whose data does not load keeps the
// figure the file already has for it, when its measure has not changed.

import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'public', 'data', 'headlines.json');
/** How many programs are read at once: enough to be quick, few enough to be polite. */
const AT_ONCE = 4;

// The app's code, as one module Node can import.
const work = await mkdtemp(join(tmpdir(), 'save-headlines-'));
const bundle = join(work, 'headline.mjs');
await build({
  stdin: {
    contents: `
      export { hasHeadline, measureHeadline, measureMark, thinPoints } from './src/app/lib/headline';
      export { queryPanelRows } from './src/app/lib/measures';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
  logLevel: 'warning',
});
const lib = await import(pathToFileURL(bundle).href);

// A measure's own file (data/...json, a CSV) is served from public/ beside the app.
const webFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const address = typeof input === 'string' ? input : input.url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return webFetch(input, init);
  try {
    const body = await readFile(join(root, 'public', address.replace(/^\/+/, '').split('?')[0]));
    return new Response(body, { status: 200 });
  } catch {
    return new Response('', { status: 404 });
  }
};

const configs = JSON.parse(await readFile(join(root, 'static-api', 'dashboard-configs.json'), 'utf8'));
let before = { programs: {} };
try {
  before = JSON.parse(await readFile(outFile, 'utf8'));
} catch {
  // No file yet.
}

const listed = configs
  .map((entry) => ({ id: entry.MonitoringProgramID, measure: entry.DashboardConfig?.measures?.[0] ?? null }))
  .filter((entry) => entry.measure && lib.hasHeadline(entry.measure));

const programs = {};
const counts = { saved: 0, kept: 0, none: 0, failed: 0 };
const queue = [...listed];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, measure } = next;
      const mark = lib.measureMark(measure);
      try {
        const headline = lib.measureHeadline(measure, await lib.queryPanelRows(measure, null));
        if (!headline) {
          counts.none += 1;
          console.log(`  ${String(id).padStart(5)} no headline   ${measure.title}`);
          continue;
        }
        programs[id] = { ...headline, points: lib.thinPoints(headline.points), measure: mark };
        counts.saved += 1;
        console.log(`  ${String(id).padStart(5)} ${headline.value.padStart(12)}  ${headline.label}, ${headline.sub}`);
      } catch (error) {
        const old = before.programs?.[id];
        if (old && old.measure === mark) {
          programs[id] = old;
          counts.kept += 1;
        } else {
          counts.failed += 1;
        }
        console.warn(`  ${String(id).padStart(5)} did not load (${old && old.measure === mark ? 'kept the saved figure' : 'nothing saved'}): ${error?.message ?? error}`);
      }
    }
  }),
);
await rm(work, { recursive: true, force: true });

const now = new Date();
const savedOn = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const sorted = Object.fromEntries(Object.entries(programs).sort(([a], [b]) => Number(a) - Number(b)));
await writeFile(outFile, `${JSON.stringify({ savedOn, programs: sorted }, null, 1)}\n`);
console.log(
  `${counts.saved} saved, ${counts.kept} kept from the last run, ${counts.none} with no headline, ${counts.failed} failed, of ${listed.length} programs. Wrote public/data/headlines.json.`,
);
// The live-readings code may leave a timer running; the work is done.
process.exit(counts.failed > 0 && counts.saved === 0 ? 1 : 0);
