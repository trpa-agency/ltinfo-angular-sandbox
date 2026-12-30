import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, viewChild } from '@angular/core';

import { mediaSignal } from '../lib/media';
import { OutlineEntry, PageOutline } from './page-outline';

/** From this width the list stands beside the page. Below it, it folds into a row that stays in view. */
export const PAGE_CONTENTS_RAIL_QUERY = '(min-width: 80rem)';

/** A page needs this many sections before a list of them is worth the room. */
export const PAGE_CONTENTS_FROM_SECTIONS = 3;

/**
 * "On this page" for a long page that is not a program page: the Redesign Plan, the Data Model,
 * and Proposed Programs run 12 to 19 screens, and had no way to see what they hold or to jump
 * to it. It lists the sections the page marks with appOutline (shared/page-outline.ts), the same
 * list the program page's side navigation reads. On a wide screen it is a rail beside the page
 * that stays in view; on a narrow one it is a row under the site's nav row, also in view, that
 * opens to the list.
 *
 *   <div class="doc">                           a wrapper with the layout mixin
 *     <app-page-contents class="doc__contents" />
 *     <div class="plan">...</div>               sections carry [appOutline]="'Key Decisions'"
 *   </div>
 *
 * mon-lego-checked: a list of links and a native details disclosure; the vendored Ecology set
 * (badge, button, card, empty state, stat) has no side navigation or table of contents.
 */
@Component({
  selector: 'app-page-contents',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-rail]': 'rail()', '[class.is-empty]': 'items().length === 0' },
  template: `
    @if (items().length > 0) {
      <nav class="contents" aria-labelledby="page-contents-title">
        @if (rail()) {
          <p class="contents__title typography-meta" id="page-contents-title">On this page</p>
          <ul class="contents__list" role="list">
            @for (item of items(); track item.element) {
              <li>
                <a class="contents__jump typography-body-sm" [attr.href]="pageHref() + '#' + item.id" (click)="jump($event, item)">{{
                  item.label
                }}</a>
              </li>
            }
          </ul>
        } @else {
          <details #fold class="contents__fold">
            <summary class="contents__summary typography-label-md">
              <span id="page-contents-title">On this page</span>
              <span class="contents__count">{{ items().length }} sections</span>
            </summary>
            <ul class="contents__list contents__panel" role="list">
              @for (item of items(); track item.element) {
                <li>
                  <a class="contents__jump typography-body-sm" [attr.href]="pageHref() + '#' + item.id" (click)="jump($event, item)">{{
                    item.label
                  }}</a>
                </li>
              }
            </ul>
          </details>
        }
      </nav>
    }
  `,
  styleUrl: './page-contents.scss',
})
export class PageContents {
  private readonly pageOutline = inject(PageOutline);
  private readonly location = inject(Location);
  private readonly fold = viewChild<ElementRef<HTMLDetailsElement>>('fold');

  /** Whether the screen is wide enough for the list to stand beside the page. */
  protected readonly rail = mediaSignal(PAGE_CONTENTS_RAIL_QUERY);

  /** The page's sections, in page order; none for a page too short to need the list. */
  protected readonly items = computed(() => {
    const sections = this.pageOutline.items().filter((item) => item.level === 1);
    return sections.length >= PAGE_CONTENTS_FROM_SECTIONS ? sections : [];
  });

  /** This page's address as the browser has it, base path and query included, with no fragment. */
  protected readonly pageHref = computed(() => {
    this.items();
    return this.location.prepareExternalUrl(this.location.path());
  });

  /**
   * Goes to a section and puts it in the address. The address is set directly, not through the
   * router, as the program page's side navigation does: nothing about the page has changed.
   */
  protected jump(event: Event, entry: OutlineEntry): void {
    event.preventDefault();
    const fold = this.fold()?.nativeElement;
    if (fold) fold.open = false;
    this.pageOutline.jumpTo(entry);
    history.replaceState(history.state, '', `${this.location.prepareExternalUrl(this.location.path())}#${entry.id}`);
  }
}
