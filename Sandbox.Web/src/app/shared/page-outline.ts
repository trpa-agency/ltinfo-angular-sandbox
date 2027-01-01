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

  /** Ends the watch the last jump left on the page, if it is still on. */
  private release: () => void = () => {};

  /** Brings an entry to the top of the window, under the sticky nav row, and moves focus to it. */
  jumpTo(entry: OutlineEntry): void {
    this.release();
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    entry.element.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    if (!entry.element.hasAttribute('tabindex')) entry.element.setAttribute('tabindex', '-1');
    entry.element.focus({ preventScroll: true });
    this.release = holdAtTop(entry.element, !still);
  }
}

/** How long after a jump the page is watched for charts and maps above the section filling in. */
const HOLD_MS = 10_000;
/** What a reader does to take the page back: after any of these the page is theirs to scroll. */
const READER_INPUTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Keeps a section the reader jumped to at the top while the page above it is still loading. A
 * chart or map that fills in changes the page's height, which stops the browser's smooth scroll
 * part way (110 px into a 5,000 px jump, on Dec. 30, 2026) or leaves the section pushed off
 * screen. Each change of height, and each scroll that ends short, puts the section back, until
 * the reader touches the page or HOLD_MS passes. `smooth` is whether the jump itself was a
 * smooth scroll. Returns the function that ends the watch.
 */
function holdAtTop(element: HTMLElement, smooth: boolean): () => void {
  if (typeof ResizeObserver !== 'function') return () => {};
  let pending: ReturnType<typeof setTimeout> | undefined;
  // Whether the page is on the move: from a scroll's first step until the browser says it ended.
  let moving = false;
  /** How far down the page the section stands, wherever the window is. */
  const place = (): number => element.getBoundingClientRect().top + scrollY;
  // Where the section stood when the page was last sent to it.
  let aim = place();
  const send = (behavior: ScrollBehavior): void => {
    aim = place();
    element.scrollIntoView({ block: 'start', behavior });
  };
  const realign = (): void => {
    // A smooth scroll still under way is steered to where the section now stands, and left alone
    // when the section has not moved. It is never cut short by a move made at once: the browser
    // adds one more step of the scroll on top of such a move, which put the section 39 to 367 px
    // above its place for a sixth of a second (Chrome, traces of Jan. 1, 2027).
    if (moving && smooth) {
      if (Math.abs(place() - aim) > 2) send('smooth');
      return;
    }
    // Where the section rests: its scroll margin below the top of the window.
    const rest = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
    if (Math.abs(element.getBoundingClientRect().top - rest) > 2) send('auto');
  };
  // A short wait, so a run of changes is answered once.
  const soon = (): void => {
    clearTimeout(pending);
    pending = setTimeout(realign, 150);
  };
  // A ResizeObserver reports once when it starts watching; that first report is not a change.
  let started = false;
  const heights = new ResizeObserver(() => {
    if (started) soon();
    started = true;
  });
  heights.observe(document.body);
  const moved = (): void => {
    moving = true;
  };
  const ended = (): void => {
    moving = false;
    soon();
  };
  const stop = (): void => {
    clearTimeout(pending);
    clearTimeout(end);
    heights.disconnect();
    removeEventListener('scroll', moved);
    removeEventListener('scrollend', ended);
    for (const type of READER_INPUTS) removeEventListener(type, stop, true);
  };
  const end = setTimeout(stop, HOLD_MS);
  addEventListener('scroll', moved, { passive: true });
  addEventListener('scrollend', ended);
  for (const type of READER_INPUTS) addEventListener(type, stop, { capture: true, passive: true });
  return stop;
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
