// Writes the generated parts of DATA-SOURCES.md at the repository root: the counts, the map
// services, the data files, and every program's charts, maps, and lists with their sources.
//
//   node scripts/save-data-sources.mjs                              (npm run save:data-sources)
//   node scripts/save-data-sources.mjs http://127.0.0.1:8080/api    read a running API instead
//
// Run it after a chart or map setting changes, and after scripts/export-static-api.mjs: by
// default it reads the settings from static-api/, the snapshot that script writes.
//
// It runs the app's own code, bundled for Node (src/app/lib/data-lineage.ts, which the panels'
// defaults are written into), so the file says what the pages read and not what a second copy
// of the rules thinks they read. Each map service is asked once, one at a time, for its layer
// names. When a service does not answer, nothing is written and the run exits 1: a file with
// some of its layer names missing would look finished.
//
// The prose in DATA-SOURCES.md is written by hand. This replaces only what sits between a
// pair of marks, <!-- generated:name --> and <!-- /generated:name -->, and stops if a pair is
// missing.

import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, '..', 'DATA-SOURCES.md');
const api = process.argv[2]?.replace(/\/$/, '');
const MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const SMALL_NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** A pause between services, so a run is one polite request at a time. */
const PAUSE_MS = 300;

// The app's code, as one module Node can import.
const work = await mkdtemp(join(tmpdir(), 'save-data-sources-'));
const bundle = join(work, 'lineage.mjs');
await build({
  stdin: {
    contents: `
      export { buildLineage, programUses, parseService, USE_LABELS } from './src/app/lib/data-lineage';
      export { SERVICE } from './src/app/lib/sites';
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
await rm(work, { recursive: true, force: true });

/** One API route: from the running API when an address was given, else from the snapshot. */
async function route(name) {
  if (!api) return JSON.parse(await readFile(join(root, 'static-api', `${name}.json`), 'utf8'));
  const response = await fetch(`${api}/${name}`);
  if (!response.ok) throw new Error(`${api}/${name} returned ${response.status}`);
  return response.json();
}

const configs = await route('dashboard-configs');
const programs = await route('monitoring-programs');
const configOf = new Map(configs.map((c) => [c.MonitoringProgramID, c.DashboardConfig]));
const nameOf = new Map(programs.map((p) => [p.MonitoringProgramID, p.MonitoringProgramName]));
const sources = lib.buildLineage(configs);
const services = sources.filter((s) => s.kind === 'service');
const files = sources.filter((s) => s.kind === 'file').sort((a, b) => a.key.localeCompare(b.key));

// Layer and table names, "<service>|<id>" to name.
const layerNames = new Map();
const silent = [];
for (const service of services) {
  try {
    const response = await fetch(`${service.key}?f=json`, { headers: { 'user-agent': 'ltinfo-angular-sandbox' } });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const body = await response.json();
    if (body.error) throw new Error(body.error.message ?? 'the service returned an error');
    for (const layer of [...(body.layers ?? []), ...(body.tables ?? [])]) layerNames.set(`${service.key}|${layer.id}`, layer.name);
  } catch (err) {
    silent.push(`${service.key}: ${err instanceof Error ? err.message : String(err)}`);
  }
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}
if (silent.length) {
  console.error(`No layer names from ${silent.length} of ${services.length} services, so nothing was written:\n  ${silent.join('\n  ')}`);
  process.exit(1);
}

/** Text for a table cell: one line, with no bar that would end the cell. */
const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const code = (text) => (text ? `\`${String(text).replace(/\|/g, '\\|').replace(/`/g, "'")}\`` : '');
const link = (label, href) => (label ? (href ? `[${cell(label)}](${href})` : cell(label)) : '');
const layerLink = (service, layer) => {
  const name = layerNames.get(`${service}|${layer}`);
  return `[${layer}${name ? `: ${cell(name)}` : ''}](${service}/${layer})`;
};
const serviceName = (service) => {
  const parsed = lib.parseService(service);
  return `${cell(parsed.name)} (${parsed.type})`;
};

const READ = { sum: 'Sum, grouped on the server', avg: 'Average, grouped on the server', count: 'Count, grouped on the server' };

/** The script that writes a file under public/data. A new folder of files needs a line here. */
function writer(path) {
  if (path.includes('climate/lake-temperature')) return 'tools/pull-lake-temperature.py';
  if (/threshold-evaluation\/|demographics\/|climate\//.test(path)) return 'tools/extract-static-charts.py';
  if (path.includes('housing/')) return 'tools/extract-housing-inventory.py';
  if (/forest-plots\/sample-/.test(path)) return 'tools/make-sample-plot-results.py';
  if (path.includes('forest-plots/')) return 'tools/extract-plot-network-design.py';
  if (/fire-history\/|large-trees\//.test(path)) return 'tools/build-fire-forest-data.py';
  return '';
}

/** Where a file's numbers came from, as the chart or map that reads it says. */
function upstreamOf(path) {
  for (const config of configOf.values()) {
    for (const m of config?.measures ?? []) {
      if (m.json === path || m.csv === path) return { label: m.sourceLabel, href: m.sourceHref };
    }
    for (const map of [config?.mapLayer, ...(config?.moreMaps ?? []).map((more) => more.mapLayer)]) {
      if (map?.url === path) return { label: map.sourceLabel, href: map.sourceHref };
    }
  }
  return {};
}

// ---- Map services at a glance ----
const glance = ['| Source | Type | Layers read | Charts, maps, and lists | Programs |', '|---|---|---:|---:|---:|'];
for (const s of services) {
  const note = s.key === lib.SERVICE ? ' (the default when a setting names no service)' : '';
  glance.push(`| [${cell(s.name)}](${s.key})${note} | ${s.type} | ${s.layers.length} | ${s.useCount} | ${s.programIds.length} |`);
}

// ---- Data files ----
const fileRows = ['| File under `Sandbox.Web/public/` | Written by | Where the numbers come from | Program |', '|---|---|---|---|'];
const unowned = [];
for (const f of files) {
  const up = upstreamOf(f.key);
  if (!writer(f.key)) unowned.push(f.key);
  fileRows.push(
    `| \`${f.key}\` | ${writer(f.key) ? `\`${writer(f.key)}\`` : ''} | ${link(up.label, up.href)} | ${f.programIds.map((id) => cell(nameOf.get(id) ?? id)).join(', ')} |`,
  );
}

// ---- By program ----
const byProgram = [];
const counts = { chart: 0, map: 0, sites: 0, 'sites-per-year': 0, overlay: 0, profile: 0 };
const without = [];
const ordered = [...programs].sort(
  (a, b) => a.CategoryName.localeCompare(b.CategoryName) || a.MonitoringProgramName.localeCompare(b.MonitoringProgramName),
);
let category = '';
for (const p of ordered) {
  const config = configOf.get(p.MonitoringProgramID) ?? null;
  const uses = lib.programUses(p.MonitoringProgramID, config);
  if (uses.length + (config?.embeds?.length ?? 0) + (config?.filters?.length ?? 0) === 0) {
    without.push(p);
    continue;
  }
  if (p.CategoryName !== category) {
    category = p.CategoryName;
    byProgram.push('', `### ${category}`);
  }
  byProgram.push(
    '',
    `#### ${p.MonitoringProgramName}`,
    '',
    `Page \`/programs/${p.MonitoringProgramID}\`, ${p.Template} template.`,
    '',
    '| Shows as | Title | Source | Layer or file | How it is read | Filter |',
    '|---|---|---|---|---|---|',
  );
  // programUses lists the charts first, in the order of measures, so the two walk together.
  const measures = config?.measures ?? [];
  let chartIndex = 0;
  for (const use of uses) {
    counts[use.kind] += 1;
    let title = use.title;
    let read = 'Rows';
    if (use.kind === 'chart') {
      const m = measures[chartIndex++];
      if (m?.view) title = `${title} (${m.view} view)`;
      if (m?.json || m?.csv) read = m.live ? 'File, extended with live readings (USGS daily values)' : 'File';
      else if (m?.stat) read = READ[m.stat] ?? m.stat;
      else if (m?.unpivot) read = 'Rows, wide year columns turned into rows';
    }
    let source;
    let layer;
    if (use.sourceKind === 'file') {
      const up = upstreamOf(use.source);
      source = link(up.label, up.href) || 'File';
      layer = `\`${use.source}\``;
      read = use.kind === 'chart' ? read : 'File';
    } else {
      source = serviceName(use.source);
      layer = use.layer === null ? 'No layer named' : layerLink(use.source, use.layer);
    }
    byProgram.push(`| ${lib.USE_LABELS[use.kind]} | ${cell(title)} | ${source} | ${layer} | ${read} | ${code(use.where)} |`);
  }
  // A site profile section that reads a layer of its own: data-lineage.ts lists only the record.
  const profile = config?.siteProfile;
  for (const section of [...(profile?.sections ?? []), ...(profile?.section ? [profile.section] : [])]) {
    if (section.layer == null) continue;
    counts.profile += 1;
    const service = section.service || lib.SERVICE;
    byProgram.push(
      `| Site profile | ${cell(section.title || 'Profile section')} | ${serviceName(service)} | ${layerLink(service, section.layer)} | Rows for the open site | ${code(section.where)} |`,
    );
  }
  for (const filter of config?.filters ?? []) {
    const service = filter.service || lib.SERVICE;
    byProgram.push(
      `| Page filter | ${cell(filter.label)} | ${serviceName(service)} | ${layerLink(service, filter.layer)} | Adds a where clause on \`${filter.field}\` to every panel on that layer | |`,
    );
  }
  for (const embed of config?.embeds ?? []) {
    byProgram.push(
      `| Framed page | ${cell(embed.title)} | [${cell(new URL(embed.url).host)}](${embed.openUrl || embed.url}) | | Shown in a frame; the page hosts its own data | |`,
    );
  }
}

// ---- The note, the counts, and the programs with nothing to list ----
const now = new Date();
const today = `${MONTHS[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
const from = api ? `the settings the API at \`${api}\` serves` : 'the settings snapshot in `Sandbox.Web/static-api/`';
const note =
  `The tables were generated on ${today} from ${from}, walked with the app's own lineage code ` +
  '(`Sandbox.Web/src/app/lib/data-lineage.ts`). Layer names were read from each map service on the same day. ' +
  'The settings are the record; when they change, run `npm run save:data-sources` in `Sandbox.Web` to write the tables again.';

const countRows = [
  '| | Count |',
  '|---|---:|',
  `| Programs in the sandbox | ${programs.length} |`,
  `| Programs with at least one chart, map, or list | ${programs.length - without.length} |`,
  `| Charts | ${counts.chart} |`,
  `| Maps | ${counts.map} |`,
  `| Map overlays | ${counts.overlay} |`,
  `| Site lists | ${counts.sites} |`,
  `| Sites per year charts | ${counts['sites-per-year']} |`,
  `| Site profile reads | ${counts.profile} |`,
  `| Map services read | ${services.length} |`,
  `| Data files read | ${files.length} |`,
];

const howMany = SMALL_NUMBERS[without.length] ?? String(without.length);
const withoutLines = without.length
  ? [
      `${without.length === 1 ? 'This one page shows' : `These ${howMany} pages show`} program text, partners, and photos only:`,
      '',
      ...without.map((p) => `- ${p.MonitoringProgramName} (${p.CategoryName})`),
    ]
  : ['Every program has at least one.'];

// ---- Write ----
const parts = {
  note,
  counts: countRows.join('\n'),
  glance: glance.join('\n'),
  files: fileRows.join('\n'),
  programs: byProgram.join('\n').trim(),
  without: withoutLines.join('\n'),
};
let text = await readFile(outFile, 'utf8');
for (const [name, body] of Object.entries(parts)) {
  const open = `<!-- generated:${name} -->`;
  const close = `<!-- /generated:${name} -->`;
  const start = text.indexOf(open);
  const end = text.indexOf(close);
  if (start < 0 || end < start) {
    console.error(`DATA-SOURCES.md has no ${open} ... ${close} pair, so nothing was written.`);
    process.exit(1);
  }
  // A blank line each side, so a table or list beside a mark still reads as one.
  text = `${text.slice(0, start + open.length)}\n\n${body}\n\n${text.slice(end)}`;
}
await writeFile(outFile, text);

console.log(
  `${programs.length - without.length} of ${programs.length} programs, ${counts.chart} charts, ${counts.map} maps, ` +
    `${services.length} services, ${files.length} files. Wrote DATA-SOURCES.md.`,
);
if (unowned.length) console.warn(`No script is named for: ${unowned.join(', ')}. Add it to writer() in this script.`);
