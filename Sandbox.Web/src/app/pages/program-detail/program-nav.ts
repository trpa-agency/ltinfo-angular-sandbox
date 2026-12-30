import { Location, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import type { Category, MonitoringProgramSummary } from '../../api/models';
import { SandboxApiService } from '../../api/sandbox-api.service';
import { WIDE_SCREEN_QUERY, mediaSignal } from '../../lib/media';
import { OutlineEntry, PageOutline } from '../../shared/page-outline';

export interface ProgramNavGroup {
  category: Category;
  programs: MonitoringProgramSummary[];
}

/** Categories with programs, alphabetical, each with its programs alphabetical. */
export function programNavGroups(
  categories: readonly Category[],
  programs: readonly MonitoringProgramSummary[],
): ProgramNavGroup[] {
  const byName = (a: string, b: string): number => a.localeCompare(b, 'en');
  return [...categories]
    .sort((a, b) => byName(a.CategoryName, b.CategoryName))
    .map((category) => ({
      category,
      programs: programs
        .filter((p) => p.CategoryID === category.CategoryID)
        .sort((a, b) => byName(a.MonitoringProgramName, b.MonitoringProgramName)),
    }))
    .filter((group) => group.programs.length > 0);
}

/** The width from which the list stands beside the page. Below it, the list folds into a button. */
export const PROGRAM_NAV_RAIL_QUERY = WIDE_SCREEN_QUERY;

/** A page needs this many sections before "On this page" is worth a list. */
export const OUTLINE_FROM_SECTIONS = 2;

/**
 * The side navigation of a program page: every program and indicator page in the current
 * page's category, with the current one marked, the category's own page above them, and the
 * way out to every topic below. Under the current page it lists that page's sections and chart
 * groups ("On this page"), so a long page can be jumped through. On a wide screen it is a rail
 * beside the page that stays in view while the page scrolls; on a narrow one the same list
 * folds into a button that names the topic and says how many pages it has. It lists one
 * category, not all 15: the breadcrumb and the home page move between topics. It sits outside
 * the page's loading states, so it stays put between programs.
 *
 *   <app-program-nav [currentId]="id" />
 */
@Component({
  selector: 'app-program-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './program-nav.html',
  styleUrl: './program-nav.scss',
  host: { '[class.is-rail]': 'rail()' },
})
export class ProgramNav {
  /** The program on screen. */
  readonly currentId = input.required<number>();

  private readonly pageOutline = inject(PageOutline);
  private readonly location = inject(Location);
  private readonly categories = signal<Category[]>([]);
  private readonly programs = signal<MonitoringProgramSummary[]>([]);
  protected readonly failed = signal(false);
  /** Whether the screen is wide enough for the list to stand beside the page. */
  protected readonly rail = mediaSignal(PROGRAM_NAV_RAIL_QUERY);
  private readonly fold = viewChild<ElementRef<HTMLDetailsElement>>('fold');

  protected readonly groups = computed(() => programNavGroups(this.categories(), this.programs()));
  /** The current program's group and the program itself, once both lists are in. */
  protected readonly current = computed(() => {
    const id = this.currentId();
    const group = this.groups().find((g) => g.programs.some((p) => p.MonitoringProgramID === id));
    return group ? { category: group.category, program: group.programs.find((p) => p.MonitoringProgramID === id)!, programs: group.programs } : null;
  });
  /** The programs in the current program's category, itself included, alphabetical. */
  protected readonly siblings = computed(() => this.current()?.programs ?? []);

  /** The sections and chart groups of the page on screen; empty for a page of one section. */
  protected readonly outline = computed(() => {
    const items = this.pageOutline.items();
    return items.filter((item) => item.level === 1).length >= OUTLINE_FROM_SECTIONS ? items : [];
  });

  constructor() {
    forkJoin([inject(SandboxApiService).getCategories(), inject(SandboxApiService).getPrograms()])
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ([categories, programs]) => {
          this.categories.set(categories);
          this.programs.set(programs);
        },
        error: () => this.failed.set(true),
      });
  }

  /** Closes the folded list after a link in it is followed. The rail has nothing to close. */
  protected close(): void {
    const fold = this.fold()?.nativeElement;
    if (fold) fold.open = false;
  }

  /** This page's address as the browser has it, base path and query included, with no fragment. */
  protected readonly pageHref = computed(() => {
    this.currentId();
    return this.location.prepareExternalUrl(this.location.path());
  });

  /**
   * Goes to a section of this page and puts it in the address. The address is set directly, not
   * through the router: a router navigation would reset the tab title to the route's own, and
   * nothing about the page has changed.
   */
  protected jump(event: Event, entry: OutlineEntry): void {
    event.preventDefault();
    this.close();
    this.pageOutline.jumpTo(entry);
    const here = this.location.prepareExternalUrl(this.location.path());
    history.replaceState(history.state, '', `${here}#${entry.id}`);
  }
}
