import { DestroyRef, Directive, ElementRef, Injectable, computed, effect, inject, input, signal } from '@angular/core';

/** One place on the page a reader can jump to: a section, or a group of charts inside one. */
export interface OutlineEntry {
  /** The element's id, which is also the fragment of its address. */
  id: string;
  label: string;
  /** 1 for a section of the page, 2 for a group inside a section. */
  level: 1 | 2;
  element: HTMLElement;
}

/** "Rare plants" to "rare-plants", for an id a reader can share. */
export function outlineSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * The sections of the page on screen, in page order. A section puts itself on the list with
 * appOutline and takes itself off when it leaves the page; the program page's side navigation
 * reads the list to offer "On this page" jumps. One list for the app: one page is on screen.
 */
@Injectable({ providedIn: 'root' })
export class PageOutline {
  private readonly entries = signal<readonly OutlineEntry[]>([]);

  /** The entries in the order they stand on the page, whatever order they arrived in. */
  readonly items = computed(() =>
    [...this.entries()].sort((a, b) =>
      a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    ),
  );

  set(entry: OutlineEntry): void {
    this.entries.update((list) => [...list.filter((other) => other.element !== entry.element), entry]);
  }

  remove(element: HTMLElement): void {
    this.entries.update((list) => list.filter((entry) => entry.element !== element));
  }

  /** Brings an entry to the top of the window, under the sticky nav row, and moves focus to it. */
  jumpTo(entry: OutlineEntry): void {
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    entry.element.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    if (!entry.element.hasAttribute('tabindex')) entry.element.setAttribute('tabindex', '-1');
    entry.element.focus({ preventScroll: true });
  }
}

/**
 * Puts its element on the page outline under a label, and gives it an id made from the label
 * ("section-rare-plants") when it has none. The space it keeps clear of the sticky nav row when
 * jumped to is the scroll-margin-top its own stylesheet sets.
 *
 *   <section [appOutline]="title()">            a section
 *   <h4 [appOutline]="heading" [outlineLevel]="2">  a group inside one
 */
@Directive({ selector: '[appOutline]' })
export class OutlineMark {
  /** What the outline calls this place. An empty label keeps it off the outline. */
  readonly appOutline = input.required<string | null | undefined>();
  readonly outlineLevel = input<1 | 2>(1);

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const outline = inject(PageOutline);
    const hadId = !!element.id;
    effect(() => {
      const label = (this.appOutline() ?? '').trim();
      if (!label) {
        outline.remove(element);
        return;
      }
      if (!hadId) element.id = `section-${outlineSlug(label)}`;
      outline.set({ id: element.id, label, level: this.outlineLevel(), element });
    });
    inject(DestroyRef).onDestroy(() => outline.remove(element));
  }
}
