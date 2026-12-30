import { HttpClient } from '@angular/common/http';
import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';

import { Category, MonitoringProgramSummary } from '../../api/models';
import { SandboxApiService } from '../../api/sandbox-api.service';
import { EsaBadge, EsaBadgeVariant } from '../../ecology/esa-badge';
import { EsaCard } from '../../ecology/esa-card';
import { EsaEmptyState } from '../../ecology/esa-empty-state';
import { EsaStat } from '../../ecology/esa-stat';
import {
  DISPOSITIONS_FILE,
  Dispositions,
  Likelihood,
  ProposedProgram,
  SandboxState,
  byCategory,
  leavingLabel,
  listTally,
  placementCounts,
  plainName,
  sandboxState,
  unlistedGroups,
} from '../../lib/proposed-programs';
import { Breadcrumb, Crumb } from '../../shared/breadcrumb';
import { PageContents } from '../../shared/page-contents';
import { OutlineMark } from '../../shared/page-outline';
import { TOUCH_QUERY, WIDE_SCREEN_QUERY, mediaSignal } from '../../lib/media';

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; list: Dispositions; programs: MonitoringProgramSummary[]; categories: Category[] };

/** A sandbox page: its name and category today, or just its id when the sandbox no longer has it. */
interface PageRef {
  id: number;
  name: string;
  category: string;
  exists: boolean;
}

interface ProgramRow {
  program: ProposedProgram;
  name: string;
  rename: string | null;
  state: SandboxState;
  page: PageRef | null;
  absorbs: PageRef[];
  /** "Socio-Economic (LT Info program 68)", for a program the list builds on an LT Info page. */
  ltinfo: string | null;
}

interface ProgramGroup {
  category: string;
  /** The sandbox category's address, when the sandbox has the category. */
  folder: string | null;
  rows: ProgramRow[];
}

const LIKELIHOOD_LABEL: Record<Likelihood, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No' };
const LIKELIHOOD_VARIANT: Record<Likelihood, EsaBadgeVariant> = { yes: 'success', maybe: 'info', no: 'neutral' };

const STATE_LABEL: Record<SandboxState, string> = {
  built: 'Page built',
  placeholder: 'Placeholder page, no data yet',
  'to-fold': 'Page built, others to fold in',
  'to-combine': 'Pages to combine',
  none: 'No page yet',
};

/**
 * The Proposed Programs page: the Draft Master List for the new Monitoring Dashboard, read
 * from public/data/master-list/program-dispositions.json, beside what the sandbox has for
 * each program. The proposed programs by category, then the pages leaving the dashboard, then
 * the sandbox pages the list has no row for. Page names and categories come from the
 * sandbox's own programs, so a page that is renamed or moved shows as it is now.
 */
@Component({
  selector: 'app-proposed-programs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Breadcrumb, OutlineMark, PageContents, RouterLink, EsaBadge, EsaCard, EsaEmptyState, EsaStat],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './proposed-programs.html',
  styleUrl: './proposed-programs.scss',
})
export class ProposedPrograms {
  private readonly http = inject(HttpClient);
  private readonly api = inject(SandboxApiService);

  /** The page is reached from the Redesign Plan. */
  protected readonly trail: readonly Crumb[] = [
    { label: 'Monitoring Programs', link: ['/'] },
    { label: 'Redesign Plan', link: ['/project-plan'] },
    { label: 'Proposed Programs' },
  ];

  protected readonly likelihoodLabel = LIKELIHOOD_LABEL;
  protected readonly likelihoodVariant = LIKELIHOOD_VARIANT;
  protected readonly stateLabel = STATE_LABEL;

  /** The list with the sandbox's programs and categories; one state for the page. */
  protected readonly loaded = toSignal(
    forkJoin({
      list: this.http.get<Dispositions>(DISPOSITIONS_FILE),
      programs: this.api.getPrograms(),
      categories: this.api.getCategories(),
    }).pipe(
      map((result): Loaded => ({ status: 'ready', ...result })),
      catchError(() => of<Loaded>({ status: 'error' })),
    ),
    { initialValue: { status: 'loading' } as Loaded },
  );

  private readonly ready = computed(() => {
    const loaded = this.loaded();
    return loaded.status === 'ready' ? loaded : null;
  });

  protected readonly list = computed(() => this.ready()?.list ?? null);

  /** Looks a sandbox page up by id. */
  private readonly pageRef = computed(() => {
    const byId = new Map((this.ready()?.programs ?? []).map((p) => [p.MonitoringProgramID, p]));
    return (id: number): PageRef => {
      const page = byId.get(id);
      return page
        ? { id, name: page.MonitoringProgramName, category: page.CategoryName, exists: true }
        : { id, name: `Page ${id}`, category: '', exists: false };
    };
  });

  protected readonly tally = computed(() => {
    const list = this.list();
    return list ? listTally(list.programs) : null;
  });

  /**
   * What the sandbox itself features, beside the list's count of sure ones: it features the
   * maybes too, so its number is larger than the tile's, and the tile says why.
   */
  protected readonly featuredNote = computed(() => {
    const ready = this.ready();
    const tally = this.tally();
    if (!ready || !tally) return '';
    const featured = ready.programs.filter((p) => p.IsFeatured).length;
    return featured === tally.featured.yes + tally.featured.maybe
      ? `The sandbox features all ${featured}, the yes and the maybe`
      : `The sandbox features ${featured} ${featured === 1 ? 'page' : 'pages'}`;
  });

  /** How the list places the sandbox's pages, and how many pages the sandbox has. */
  protected readonly pages = computed(() => {
    const ready = this.ready();
    return ready ? { total: ready.programs.length, ...placementCounts(ready.list) } : null;
  });

  /** The proposed programs under the list's categories. */
  protected readonly groups = computed<ProgramGroup[]>(() => {
    const ready = this.ready();
    if (!ready) return [];
    const ref = this.pageRef();
    const folder = new Map(ready.categories.map((c) => [c.CategoryName, c.Folder]));
    return byCategory(ready.list.programs).map((group) => ({
      category: group.category,
      folder: folder.get(group.category) ?? null,
      rows: group.programs.map((program): ProgramRow => {
        const ltinfo = program.ltinfoId === undefined ? null : ready.list.ltinfoCategories[String(program.ltinfoId)];
        return {
          program,
          name: plainName(program.name),
          rename: program.rename ? plainName(program.rename) : null,
          state: sandboxState(program),
          page: program.page === null ? null : ref(program.page),
          absorbs: program.absorbs.map(ref),
          ltinfo: ltinfo ? `${ltinfo.name} (LT Info program ${program.ltinfoId})` : null,
        };
      }),
    }));
  });

  /** The build status the table is held to; '' shows every program. */
  protected readonly status = signal('');

  /** Every build status on the list with its count, most programs first, after the choice that filters nothing. */
  protected readonly statusOptions = computed(() => {
    const counts = new Map<string, number>();
    for (const group of this.groups()) {
      for (const row of group.rows) counts.set(row.program.buildStatus, (counts.get(row.program.buildStatus) ?? 0) + 1);
    }
    const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
    return [
      { label: `All build statuses (${total})`, value: '' },
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([status, n]) => ({ label: `${status} (${n})`, value: status })),
    ];
  });

  /** The categories with the programs of the chosen build status; a category with none is left out. */
  protected readonly shownGroups = computed<ProgramGroup[]>(() => {
    const status = this.status();
    if (!status) return this.groups();
    return this.groups()
      .map((group) => ({ ...group, rows: group.rows.filter((row) => row.program.buildStatus === status) }))
      .filter((group) => group.rows.length > 0);
  });

  protected readonly shownCount = computed(() => this.shownGroups().reduce((sum, group) => sum + group.rows.length, 0));
  protected readonly totalCount = computed(() => this.groups().reduce((sum, group) => sum + group.rows.length, 0));

  /** A screen where the select is hit with a finger, or may be: it takes the large size. */
  private readonly touch = mediaSignal(TOUCH_QUERY);
  private readonly wide = mediaSignal(WIDE_SCREEN_QUERY);
  protected readonly large = computed(() => this.touch() || !this.wide());

  protected onStatus(event: Event): void {
    const value = (event as CustomEvent<{ value?: string | string[] }>).detail?.value;
    if (typeof value === 'string' && value !== this.status()) this.status.set(value);
  }

  /** Sandbox pages the list takes off the dashboard. */
  protected readonly leaving = computed(() => {
    const list = this.list();
    if (!list) return [];
    const ref = this.pageRef();
    return Object.entries(list.leaving).map(([id, page]) => ({
      page: ref(Number(id)),
      what: leavingLabel(page),
      reason: page.reason,
    }));
  });

  /** LT Info programs the list removes that the sandbox never carried. */
  protected readonly ltinfoOnly = computed(() => {
    const list = this.list();
    return list ? Object.entries(list.leavingLtinfoOnly).map(([id, text]) => ({ id: Number(id), text })) : [];
  });

  /** Sandbox pages the list has no row for, under the groups the file gives them. */
  protected readonly unlisted = computed(() => {
    const list = this.list();
    if (!list) return [];
    const ref = this.pageRef();
    return unlistedGroups(list.notOnList).map((group) => ({
      group: group.group,
      rows: group.ids.map((id) => ({ page: ref(id), reason: list.notOnList[String(id)].reason })),
    }));
  });
}
