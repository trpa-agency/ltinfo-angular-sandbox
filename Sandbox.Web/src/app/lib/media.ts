import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** From this width the program list stands beside the page as a rail; below it the page is one column. */
export const WIDE_SCREEN_QUERY = '(min-width: 64rem)';

/** Below this width a row of long options no longer fits, so a chooser becomes a select. */
export const PHONE_QUERY = '(max-width: 47.99rem)';

/** A screen worked by finger: controls take the large size there. */
export const TOUCH_QUERY = '(pointer: coarse)';

/**
 * Whether a media query matches, kept current as the window changes. Call it where inject()
 * works (a constructor or a field initializer). False where there is no matchMedia.
 */
export function mediaSignal(query: string): Signal<boolean> {
  const matches = signal(false);
  if (typeof matchMedia !== 'function') return matches.asReadonly();
  const media = matchMedia(query);
  const read = (): void => matches.set(media.matches);
  read();
  media.addEventListener('change', read);
  inject(DestroyRef).onDestroy(() => media.removeEventListener('change', read));
  return matches.asReadonly();
}
