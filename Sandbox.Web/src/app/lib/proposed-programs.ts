/*
 * proposed-programs.ts: the Draft Master List for the new Monitoring Dashboard, as the
 * Proposed Programs page reads it. The list itself is data, in
 * public/data/master-list/program-dispositions.json: the proposed programs and what happens
 * to every page in this sandbox. This file types that data and holds the rules that turn it
 * into the page. Pure data and functions with no DOM types, so it is tested under Node.
 */

/** The list, relative to the page's base address. */
export const DISPOSITIONS_FILE = 'data/master-list/program-dispositions.json';

export type Likelihood = 'yes' | 'maybe' | 'no';

/** One proposed program, as the list has it. */
export interface ProposedProgram {
  key: string;
  name: string;
  category: string;
  onDashboard: 'yes' | 'maybe';
  featured: Likelihood;
  /** existing is an LT Info program today. */
  kind: 'new' | 'existing';
  /** True when the list marks the program as ended. */
  ended?: boolean;
  /** The sandbox page the program lives on, or null when no one page is it yet. */
  page: number | null;
  /** True when that page only says what it will show: no data is loaded on it yet. */
  placeholder?: boolean;
  /** The LT Info program the list reuses, when the sandbox has no page for it. */
  ltinfoId?: number;
  /** Sandbox pages combined into the program. */
  absorbs: number[];
  buildStatus: string;
  /** The name the list says the program will take later. */
  rename?: string;
  /** mine where the list does not say it and the mapping is a judgment made in the sandbox. */
  reading?: 'mine';
  note?: string;
}

/** A sandbox page the list takes off the dashboard without folding it into a program. */
export interface LeavingPage {
  action: 'remove' | 'move';
  /** Where a moved page goes. */
  to?: string;
  reason: string;
  /** Pages its indicators move to. */
  indicatorsTo?: number[];
}

/** A sandbox page the list has no row for. */
export interface UnlistedPage {
  group: string;
  reason: string;
}

/** LT Info's own category for one of its programs today. */
export interface LtinfoCategory {
  name: string;
  category: string | null;
  from?: 'program' | 'indicators';
  indicatorCategory?: string;
}

/** program-dispositions.json. Keys of the page records are program ids, as text. */
export interface Dispositions {
  _status: string;
  _sources: string[];
  programs: ProposedProgram[];
  leaving: Record<string, LeavingPage>;
  leavingLtinfoOnly: Record<string, string>;
  notOnList: Record<string, UnlistedPage>;
  ltinfoCategories: Record<string, LtinfoCategory>;
}

/** The writing rules: "and", never an ampersand. The list writes a few names with one. */
export function plainName(name: string): string {
  return name.replace(/\s*&\s*/g, ' and ');
}

export interface CategoryGroup {
  category: string;
  programs: ProposedProgram[];
}

/** The programs under their categories, both in the order the list has them. */
export function byCategory(programs: readonly ProposedProgram[]): CategoryGroup[] {
  const groups: CategoryGroup[] = [];
  for (const program of programs) {
    const category = plainName(program.category);
    let group = groups.find((g) => g.category === category);
    if (!group) groups.push((group = { category, programs: [] }));
    group.programs.push(program);
  }
  return groups;
}

export interface ListTally {
  programs: number;
  categories: number;
  onDashboard: Record<'yes' | 'maybe', number>;
  featured: Record<Likelihood, number>;
  kind: Record<'new' | 'existing', number>;
  ended: number;
  /** Programs with a sandbox page of their own. */
  withPage: number;
  /** Of those, the pages with no data on them yet. */
  placeholders: number;
}

export function listTally(programs: readonly ProposedProgram[]): ListTally {
  const tally: ListTally = {
    programs: programs.length,
    categories: byCategory(programs).length,
    onDashboard: { yes: 0, maybe: 0 },
    featured: { yes: 0, maybe: 0, no: 0 },
    kind: { new: 0, existing: 0 },
    ended: 0,
    withPage: 0,
    placeholders: 0,
  };
  for (const program of programs) {
    tally.onDashboard[program.onDashboard]++;
    tally.featured[program.featured]++;
    tally.kind[program.kind]++;
    if (program.ended) tally.ended++;
    if (program.page !== null) tally.withPage++;
    if (program.page !== null && program.placeholder) tally.placeholders++;
  }
  return tally;
}

/** What the sandbox has for a program today. */
export type SandboxState = 'built' | 'placeholder' | 'to-fold' | 'to-combine' | 'none';

/**
 * built: one page, nothing to fold in. placeholder: its page exists and has no data yet.
 * to-fold: its page exists and other pages fold into it. to-combine: no page is it yet, and
 * the pages that will make it up exist. none: nothing yet.
 */
export function sandboxState(program: ProposedProgram): SandboxState {
  if (program.page !== null && program.placeholder) return 'placeholder';
  if (program.page !== null) return program.absorbs.length ? 'to-fold' : 'built';
  return program.absorbs.length ? 'to-combine' : 'none';
}

/** How the list places a sandbox page. */
export type Placement = 'page' | 'absorbed' | 'leaving' | 'notOnList';

const ids = (record: Record<string, unknown>): number[] => Object.keys(record).map(Number);

/** Every place the list puts each sandbox page. A page placed once has one entry. */
export function placements(list: Dispositions): Map<number, Placement[]> {
  const placed = new Map<number, Placement[]>();
  const place = (id: number, how: Placement) => placed.set(id, [...(placed.get(id) ?? []), how]);
  for (const program of list.programs) {
    if (program.page !== null) place(program.page, 'page');
    for (const id of program.absorbs) place(id, 'absorbed');
  }
  for (const id of ids(list.leaving)) place(id, 'leaving');
  for (const id of ids(list.notOnList)) place(id, 'notOnList');
  return placed;
}

/** How many sandbox pages the list places each way. */
export function placementCounts(list: Dispositions): Record<Placement, number> {
  const counts: Record<Placement, number> = { page: 0, absorbed: 0, leaving: 0, notOnList: 0 };
  for (const how of placements(list).values()) for (const one of how) counts[one]++;
  return counts;
}

export interface PlacementCheck {
  /** Sandbox pages the list does not place. */
  missing: number[];
  /** Pages the list places more than once. */
  twice: number[];
  /** Pages the list places that the sandbox does not have. */
  unknown: number[];
}

/** Checks the list against the sandbox's pages: each should be placed exactly once. */
export function checkPlacements(list: Dispositions, pageIds: readonly number[]): PlacementCheck {
  const placed = placements(list);
  const pages = new Set(pageIds);
  return {
    missing: pageIds.filter((id) => !placed.has(id)),
    twice: [...placed].filter(([, how]) => how.length > 1).map(([id]) => id),
    unknown: [...placed.keys()].filter((id) => !pages.has(id)),
  };
}

/** What happens to a page that leaves: "Removed", or "Moves to the Threshold Dashboard". */
export function leavingLabel(page: LeavingPage): string {
  return page.action === 'move' && page.to ? `Moves to the ${page.to}` : 'Removed';
}

export interface UnlistedGroup {
  group: string;
  ids: number[];
}

/** The pages the list has no row for, under their groups, in the order the file has them. */
export function unlistedGroups(notOnList: Record<string, UnlistedPage>): UnlistedGroup[] {
  const groups: UnlistedGroup[] = [];
  // Object keys that are whole numbers come back in number order, which is the order wanted within a group.
  for (const [id, page] of Object.entries(notOnList)) {
    let group = groups.find((g) => g.group === page.group);
    if (!group) groups.push((group = { group: page.group, ids: [] }));
    group.ids.push(Number(id));
  }
  return groups;
}
