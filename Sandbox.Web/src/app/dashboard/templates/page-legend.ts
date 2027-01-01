import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';

import type { PageLegendConfig } from '../../lib/page-legend';
import { legendColor, legendEntries } from '../../lib/page-legend';
import { shapePathAt } from '../../lib/series-marks';
import { plural } from '../../lib/sites';

interface LegendChip {
  name: string;
  /** The item's color, as the token every chart reads for its place. */
  color: string;
  /** The item's point shape, as an SVG path in a 12 by 12 box. */
  path: string;
}

// The page's own legend: every station the charts draw, named and colored once, above the charts
// and in view while they scroll, in place of a legend under each chart. Each item is a button:
// a pick brings that station forward in every chart (and selects it on the map, when it is
// there), a second pick of it lets go. Current stations first, then the ones no longer monitored.
//
// mon-lego-checked: Ecology has no legend or chip lego in the vendored set (badge, button, card,
// empty state, stat), so the items are native buttons, tokens only.
@Component({
  selector: 'app-page-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-focus]': 'focus()' },
  template: `
    <div class="plegend" role="group" [attr.aria-label]="'Highlight one ' + unit() + ' in every chart'">
      @for (group of groups(); track group.label) {
        <div class="plegend__group">
          <span class="plegend__label typography-label-sm-strong">{{ group.label }}</span>
          <ul class="plegend__items" role="list" [attr.aria-label]="group.label">
            @for (chip of group.chips; track chip.name) {
              <li>
                <button
                  type="button"
                  class="plegend__item typography-body-sm"
                  [class.is-faded]="focus() !== null && focus() !== chip.name"
                  [attr.aria-pressed]="focus() === chip.name"
                  (click)="pick.emit(chip.name)"
                >
                  <svg class="plegend__mark" viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true" focusable="false">
                    <path [attr.d]="chip.path" [style.fill]="chip.color" />
                  </svg>
                  {{ chip.name }}
                </button>
              </li>
            }
          </ul>
        </div>
      }
      <p class="plegend__hint typography-body-xs">
        @if (focus(); as name) {
          {{ name }} is highlighted in every chart.
          <button type="button" class="plegend__clear" (click)="pick.emit(name)">Show all {{ units() }}</button>
        } @else {
          Pick a {{ unit() }}<span class="plegend__more"> here or on the map</span> to highlight it in every chart.
        }
      </p>
    </div>
  `,
  styleUrl: './page-legend.scss',
})
export class PageLegend {
  readonly config = input.required<PageLegendConfig>();
  /** The item in focus, or null. */
  readonly focus = input<string | null>(null);
  /** An item was picked: its name. The page decides whether that takes the focus or lets go of it. */
  readonly pick = output<string>();

  protected readonly unit = computed(() => this.config().label.toLowerCase());
  protected readonly units = computed(() => plural(2, this.unit()));
  protected readonly groups = computed(() => {
    const config = this.config();
    const chips = legendEntries(config).map((entry) => ({
      past: entry.past,
      chip: {
        name: entry.name,
        color: legendColor(entry.slot),
        path: shapePathAt(entry.slot),
      } satisfies LegendChip,
    }));
    const units = this.units();
    const title = units ? units[0].toUpperCase() + units.slice(1) : units;
    return [
      { label: title, chips: chips.filter((c) => !c.past).map((c) => c.chip) },
      { label: config.pastLabel || `Past ${units}`, chips: chips.filter((c) => c.past).map((c) => c.chip) },
    ].filter((group) => group.chips.length > 0);
  });

  constructor() {
    // The legend stays under the nav row while the charts scroll, so a chart group jumped to must
    // land below both. The legend's height varies with the window, so it is measured and handed
    // to the chart grid beside it as a custom property.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let observer: ResizeObserver | null = null;
    afterNextRender(() => {
      if (typeof ResizeObserver !== 'function') return;
      observer = new ResizeObserver(() => {
        host.parentElement?.style.setProperty('--page-legend-height', `${Math.ceil(host.getBoundingClientRect().height)}px`);
      });
      observer.observe(host);
    });
    inject(DestroyRef).onDestroy(() => observer?.disconnect());
  }
}
