import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { catchError, filter, map, merge, of, switchMap, timer } from 'rxjs';

import { LoadState, failed, ready } from './api/load-state';
import { HealthStatus } from './api/models';
import { SandboxApiService } from './api/sandbox-api.service';
import { StaffMode } from './staff-mode';
import { EsaBadge } from './ecology/esa-badge';
import { HOME_SECTIONS, HomeSectionId, HomeSections } from './pages/home/home-sections';
import {
  LTINFO_HOME,
  LTINFO_PAGES,
  LTINFO_SITES,
  SHELL_FOOTER,
  SHELL_SITE_NAME,
  SHELL_UTILITY_LINKS,
} from './lib/ltinfo-shell';

/** The home page answers / and /category/:folder. */
const isHomePath = (path: string): boolean => path === '/' || /^\/category\/[^/]+$/.test(path);

// The shell: the Lake Tahoe Info header (the photo band with the logo, this site's name, and
// the menu of the other LT Info sites), the navy nav row that stays at the top, the routed
// page, a line for staff that asks the API for /health so they can see that Angular, the API,
// and SQL Server are connected, and the Lake Tahoe Info footer.
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterOutlet, EsaBadge],
  // A wide page widens the header and footer column too, so their edges line up with it.
  // A click anywhere outside the sites menu closes it.
  host: { '[class.app--wide]': 'wide()', '(document:click)': 'onDocumentClick($event)' },
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly api = inject(SandboxApiService);
  private readonly router = inject(Router);
  private readonly sections = inject(HomeSections);
  protected readonly staff = inject(StaffMode);

  protected readonly siteName = SHELL_SITE_NAME;
  protected readonly ltinfoHome = LTINFO_HOME;
  protected readonly ltinfoSites = LTINFO_SITES;
  protected readonly ltinfoPages = LTINFO_PAGES;
  protected readonly utilityLinks = SHELL_UTILITY_LINKS;
  protected readonly footer = SHELL_FOOTER;
  protected readonly year = new Date().getFullYear();

  private readonly sitesMenu = viewChild.required<ElementRef<HTMLDetailsElement>>('sites');

  /** Closes the menu of LT Info sites; from the keyboard, focus goes back to its button. */
  protected closeSites(refocus = false): void {
    const menu = this.sitesMenu().nativeElement;
    if (!menu.open) return;
    menu.open = false;
    if (refocus) menu.querySelector('summary')?.focus();
  }

  protected onDocumentClick(event: Event): void {
    const menu = this.sitesMenu().nativeElement;
    if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
  }

  /** Moves focus to the page content without changing the address. */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    document.getElementById('main')?.focus();
  }

  protected readonly health = signal<LoadState<HealthStatus>>({ status: 'loading' });
  protected readonly navItems = HOME_SECTIONS;

  /** The path of the page on screen, without the query or the fragment. */
  private readonly path = signal('/');
  protected readonly fullBleed = signal(false);
  /** Program pages take a wider column, for the category menu beside the page. */
  protected readonly wide = signal(false);

  private readonly onHome = computed(() => isHomePath(this.path()));
  /** Nav links keep the current home address, so a selected category stays selected. */
  protected readonly homePath = computed(() => (this.onHome() ? this.path() : '/'));
  /** The section in view on the home page; nothing is marked on other pages. */
  protected readonly active = computed(() => (this.onHome() ? this.sections.active() : null));

  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');

  constructor() {
    const navigations = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    );

    // Track the page, give the home page its full width, and start a new page at the top
    // (a fragment or a category change within the home page does its own scrolling).
    navigations.pipe(takeUntilDestroyed()).subscribe((event) => {
      const previous = this.path();
      const tree = this.router.parseUrl(event.urlAfterRedirects);
      const path = `/${tree.root.children['primary']?.segments.map((s) => s.path).join('/') ?? ''}`;
      this.path.set(path);
      const data = this.deepest(this.router.routerState.snapshot.root).data;
      this.fullBleed.set(data['fullBleed'] === true);
      this.wide.set(data['wide'] === true);
      const samePage = previous === path || (isHomePath(previous) && isHomePath(path));
      if (!samePage && !tree.fragment) window.scrollTo(0, 0);
    });

    // Ask at start, on every route change, and every 30 seconds, so the line
    // recovers on its own after the API or the database comes back.
    merge(timer(0, 30_000), navigations)
      .pipe(
        switchMap(() =>
          this.api.getHealth().pipe(
            map((health) => ready(health)),
            catchError((error: unknown) => of(failed<HealthStatus>(error))),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.health.set(state));

    // The nav row's height, for every sticky offset and scroll margin on the page.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const nav = this.nav().nativeElement;
      const root = document.documentElement;
      const observer = new ResizeObserver(() =>
        root.style.setProperty('--app-nav-height', `${nav.offsetHeight}px`),
      );
      observer.observe(nav);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** A plain click on a nav item scrolls the home page; the router updates the address. */
  protected go(event: MouseEvent, id: HomeSectionId): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    this.sections.go(id);
  }

  private deepest(snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    let node = snapshot;
    while (node.firstChild) node = node.firstChild;
    return node;
  }
}
