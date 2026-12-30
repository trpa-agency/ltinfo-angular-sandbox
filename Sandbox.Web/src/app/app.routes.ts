import { inject } from '@angular/core';
import { Router, Routes, UrlMatchResult, UrlSegment } from '@angular/router';

import { HOME_TITLE } from './lib/home-page';
import { Home } from './pages/home/home';
import { ProgramDetail } from './pages/program-detail/program-detail';

/**
 * The home page answers both / and /category/:folder through one route, so selecting a
 * category (which rewrites the address) reuses the page and its map instead of rebuilding them.
 */
export function homeMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length === 0) return { consumed: [] };
  if (segments.length === 2 && segments[0].path === 'category') {
    return { consumed: segments, posParams: { folder: segments[1] } };
  }
  return null;
}

/** The old separate views are sections of the home page now; their addresses still work. */
const toSection = (fragment: string) => () => inject(Router).createUrlTree(['/'], { fragment });

/**
 * Categories renamed or merged on Dec. 29, 2026, when they were matched to the Draft Master
 * List: the old address goes to the category that holds its programs now.
 */
const MOVED_CATEGORIES: Readonly<Record<string, string>> = {
  'soil-conservation': 'soils',
  'transportation-and-sustainable-communities': 'transportation',
  demographics: 'demographics-and-socioeconomics',
  'housing-and-economy': 'demographics-and-socioeconomics',
};

/**
 * The combined pages of Dec. 30, 2026: the page that stayed, and the pages it took in.
 * Visibility (43), the Lake Tahoe Aquatic Plant Monitoring Program (78), Fire Dynamics (9797),
 * Stream Habitat Condition (63), Seral Stage and Canopy Cover (9790), Travel Behavior (69),
 * Transit (36), Uncommon and Sensitive Plants (54), Pelagic Water Clarity (66), Bald Eagle
 * Population (4), and Demographics (68).
 */
export const COMBINED_PAGES: Readonly<Record<number, readonly number[]>> = {
  43: [44],
  78: [9034],
  9797: [9796, 9798],
  63: [32],
  9790: [58, 9794, 17, 21, 18, 20, 19],
  69: [9935],
  36: [9934],
  54: [56, 57, 55, 53, 22, 52, 51, 50, 25, 24, 23],
  66: [11],
  4: [3],
  68: [9901, 9902, 9903],
};

export const routes: Routes = [
  // Before the home page's matcher, which would take these addresses as unknown categories.
  ...Object.entries(MOVED_CATEGORIES).map(([from, to]) => ({
    path: `category/${from}`,
    pathMatch: 'full' as const,
    redirectTo: `category/${to}`,
  })),
  // Biodiversity was split four ways (Fisheries, Wildlife, Uncommon and Sensitive Plants, and Forest Structure).
  { path: 'category/biodiversity', pathMatch: 'full', redirectTo: toSection('categories') },
  {
    matcher: homeMatcher,
    component: Home,
    title: HOME_TITLE,
    // The hero runs edge to edge; the shell drops its column for this route.
    data: { fullBleed: true },
  },
  { path: 'programs', pathMatch: 'full', redirectTo: toSection('all-programs') },
  { path: 'about', pathMatch: 'full', redirectTo: toSection('about') },
  // SMART Traffic Cameras was its own page until Dec. 29, 2026; it is part of Traffic Volumes now.
  { path: 'programs/9931', pathMatch: 'full', redirectTo: 'programs/64' },
  // Lake Level and Lake Surface Temperature were their own pages until Dec. 29, 2026; both are on Lake Conditions now.
  { path: 'programs/9913', pathMatch: 'full', redirectTo: 'programs/9939' },
  { path: 'programs/9914', pathMatch: 'full', redirectTo: 'programs/9939' },
  // The six pollutant pages (ozone, PM2.5, PM10, carbon monoxide, nitrogen dioxide, and oxides of
  // nitrogen) were their own pages until Dec. 30, 2026; all are on Criteria Pollutants now.
  ...[41, 46, 45, 26, 73, 42].map((id) => ({ path: `programs/${id}`, pathMatch: 'full' as const, redirectTo: 'programs/67' })),
  // The pages the Draft Master List of Dec. 11, 2026 combines were their own pages until
  // Dec. 30, 2026; each old address goes to the page that took it in.
  ...Object.entries(COMBINED_PAGES).flatMap(([to, from]) =>
    from.map((id) => ({ path: `programs/${id}`, pathMatch: 'full' as const, redirectTo: `programs/${to}` })),
  ),
  { path: 'programs/:id', component: ProgramDetail, title: 'Program | LT Info sandbox', data: { wide: true } },
  {
    path: 'data-model',
    title: 'Data Model | Monitoring Dashboard | LT Info sandbox',
    data: { wide: true },
    loadComponent: () => import('./pages/data-model/data-model').then((m) => m.DataModel),
  },
  {
    path: 'project-plan',
    title: 'Redesign Plan | Monitoring Dashboard | LT Info sandbox',
    data: { wide: true },
    loadComponent: () => import('./pages/project-plan/project-plan').then((m) => m.ProjectPlan),
  },
  {
    path: 'proposed-programs',
    title: 'Proposed Programs | Monitoring Dashboard | LT Info sandbox',
    data: { wide: true },
    loadComponent: () => import('./pages/proposed-programs/proposed-programs').then((m) => m.ProposedPrograms),
  },
  // Test pages for the two data panels, loaded only when visited.
  {
    path: 'dev/charts',
    title: 'Chart panel test page | LT Info sandbox',
    loadComponent: () => import('./dashboard/chart-panel/chart-panel-demo').then((m) => m.ChartPanelDemo),
  },
  {
    path: 'dev/map',
    title: 'Map panel test page | LT Info sandbox',
    loadComponent: () => import('./dashboard/sites-panel/sites-panel-demo').then((m) => m.SitesPanelDemo),
  },
  // An address that is no page says so, with the way back; it no longer lands on the home page silently.
  {
    path: '**',
    title: 'Page not found | LT Info sandbox',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
