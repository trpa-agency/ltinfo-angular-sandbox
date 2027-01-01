// The building blocks every page template is made of. A template is only an
// order and a set of proportions for these; none of them knows which template
// it is in.
//
//   app-band                a titled section of the page
//   app-measurements-block  one chart card per measure (or per set of views), paired by panelSpans
//   app-page-legend         one legend for every chart of the page, when the program has one
//   app-sites-block         the map and site list, for a program that has sites or areas
//   app-per-year-block      the "sites monitored each year" chart, when it is configured
//   app-embeds-block        pages hosted elsewhere, each in a frame, when the program has any
//   app-program-story      description and monitoring approach
//   app-program-partners    the partner organizations
//   app-header-links        the program's pages on the other dashboards, in the header; many fold into one row
//   app-filter-bar          the page filters, shown once above the map and charts
//
// A block with nothing to show renders the house empty state: what is absent,
// then what the section will show. The two site blocks are the exception: a program with no
// sites has no Sites section, so the templates leave them out instead of showing them empty.
import {
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';

import type { Partner, RelatedLink } from '../../api/models';
import type { EmbedConfig } from '../../lib/embeds';
import { EMBED_HEIGHT, embedAddress, embedLink } from '../../lib/embeds';
import type { FilterState, PageFilter } from '../../lib/page-filters';
import { EsaBadge } from '../../ecology/esa-badge';
import { EsaCard } from '../../ecology/esa-card';
import { EsaEmptyState } from '../../ecology/esa-empty-state';
import { ChartPanel } from '../chart-panel/chart-panel';
import { SitesPanel } from '../sites-panel/sites-panel';
import { TileTracker } from '../summary-tiles/tile-tracker';
import { PHONE_QUERY, TOUCH_QUERY, WIDE_SCREEN_QUERY, mediaSignal } from '../../lib/media';
import { OutlineMark } from '../../shared/page-outline';
import { PageLegend } from './page-legend';
import { EMPTY_TEXT, ProgramData, SITES_PER_YEAR_KEY, measureKey } from './program-data';
import { FOLD_PARTS_FROM, splitStory } from './program-text';

/** The change event of an Ecology control. */
type EcologyChange = CustomEvent<{ value?: string | string[] }>;

let bandCount = 0;

// A band is one titled section: a small heading on the page, then its cards.
// The templates put data-section on it so the order of a page can be read
// from the document. The band a template leads with passes `lead`: its heading
// stays in the outline for screen readers but is not drawn, so the lead cards
// sit straight under the header. Each band is on the page outline, so the side navigation's
// "On this page" list can jump to it.
@Component({
  selector: 'app-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [OutlineMark],
  host: { '[attr.data-lead]': 'lead() ? "" : null' },
  template: `
    <section class="band" [appOutline]="title()" [attr.aria-labelledby]="id">
      <h2
        class="band__title typography-title-sm-strong"
        [class.visually-hidden]="lead()"
        [id]="id"
      >
        {{ title() }}
      </h2>
      <div class="band__body"><ng-content /></div>
    </section>
  `,
  styleUrl: './blocks.scss',
})
export class Band {
  readonly title = input.required<string>();
  /** The first band of a template: the heading is kept for the outline and hidden from view. */
  readonly lead = input(false, { transform: booleanAttribute });
  protected readonly id = `band-${++bandCount}`;
}

@Component({
  selector: 'app-measurements-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartPanel, EsaCard, EsaEmptyState, OutlineMark, PageLegend],
  template: `
    @if (data().cards.length > 0) {
      <div class="measures-wrap">
        @if (data().legend; as legend) {
          <app-page-legend class="measures__legend" [config]="legend" [focus]="focus()" (pick)="focusChange.emit($event)" />
        }
        <div class="measures">
          @for (card of data().cards; track card.first) {
            @let measure = data().measures[card.first];
            @if (measure.heading) {
              <h4
                class="measures__heading typography-label-md-strong"
                [appOutline]="measure.heading"
                [outlineLevel]="2"
              >
                {{ measure.heading }}
              </h4>
            }
            <app-chart-panel
              [class]="data().spans[$index]"
              [measure]="measure"
              [views]="views()[$index]"
              [legend]="data().legend"
              [focus]="focus()"
              [programName]="programName()"
              (loaded)="tracker().chartLoaded($event)"
              (settled)="tracker().chartSettled(key(card.first), $event)"
            />
          }
        </div>
      </div>
    } @else {
      <esa-card>
        <div class="empty">
          <esa-empty-state
            size="sm"
            [title]="empty.title"
            [description]="empty.description"
          />
        </div>
      </esa-card>
    }
  `,
  styleUrl: './blocks.scss',
})
export class MeasurementsBlock {
  readonly data = input.required<ProgramData>();
  readonly programName = input.required<string>();
  readonly tracker = input.required<TileTracker>();
  /** The page legend item in focus, or null; every chart under the legend follows it. */
  readonly focus = input<string | null>(null);
  /** An item was picked on the legend: its name. */
  readonly focusChange = output<string>();

  /** The measures each card shows, by card; empty for a card of one measure. */
  protected readonly views = computed(() => {
    const { cards, measures } = this.data();
    return cards.map((card) => (card.views.length > 1 ? card.views.map((index) => measures[index]) : []));
  });

  protected readonly empty = EMPTY_TEXT.measurements;
  protected readonly key = measureKey;
}

// The map and its list. A page that maps more than one thing (moreMaps) shows one map at a
// time behind a chooser, so each keeps its own colors, legend, and list. The header tiles count
// the first map only, and say so: it is the program's own.
//
// The chooser shows every map's name at once where the names fit in a row. On a phone they do
// not, so it is a select there; on any screen worked by finger, and below the wide layout, the
// control takes the large size, which is tall enough to hit.
//
// Lego: esa-button-toggle or esa-select (Ecology web components) above the panel.
@Component({
  selector: 'app-sites-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SitesPanel],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @if (options().length > 1) {
      @if (phone()) {
        <esa-select
          class="map-choice map-choice--select"
          size="lg"
          label="Map"
          [options]="options()"
          [value]="shown()"
          (change)="onChoose($event)"
        ></esa-select>
      } @else {
        <esa-button-toggle
          class="map-choice"
          label="Map"
          [size]="large() ? 'lg' : 'sm'"
          [options]="options()"
          [value]="shown()"
          (change)="onChoose($event)"
        ></esa-button-toggle>
      }
    }
    @if (current(); as map) {
      <app-sites-panel
        [config]="map.config"
        [tall]="tall()"
        [select]="first() ? select() : null"
        (subjectChange)="first() && subjectChange.emit($event)"
        (loaded)="first() && tracker().sitesLoaded($event)"
        (settled)="first() && tracker().sitesSettled($event)"
      />
    }
  `,
  styleUrl: './blocks.scss',
})
export class SitesBlock {
  readonly data = input.required<ProgramData>();
  readonly tracker = input.required<TileTracker>();
  /** A taller map, for the map template. */
  readonly tall = input(false, { transform: booleanAttribute });
  /** The site the page has in focus, by its code or name, for the program's own map to select; null for none. */
  readonly select = input<string | null>(null);
  /** The program's own map opened a site's profile, or closed it (null). */
  readonly subjectChange = output<{ code: string; name: string } | null>();

  /** Too narrow for the map names in a row. */
  protected readonly phone = mediaSignal(PHONE_QUERY);
  private readonly wide = mediaSignal(WIDE_SCREEN_QUERY);
  private readonly touch = mediaSignal(TOUCH_QUERY);
  /** A screen where the chooser is hit with a finger, or may be. */
  protected readonly large = computed(() => this.touch() || !this.wide());

  protected readonly options = computed(() =>
    this.data().maps.map((map, index) => ({ label: map.title, value: String(index) })),
  );
  // The titles stay the same when a filter changes, so a choice holds until the page changes.
  private readonly titles = computed(() => this.data().maps.map((map) => map.title).join('\n'));
  /** Which map is shown, as its place in the list; the first one again when the page changes. */
  protected readonly shown = linkedSignal<string, string>({ source: this.titles, computation: () => '0' });
  protected readonly current = computed(() => this.data().maps[Number(this.shown())] ?? null);
  protected readonly first = computed(() => this.shown() === '0');

  protected onChoose(event: Event): void {
    const value = (event as EcologyChange).detail?.value;
    if (typeof value === 'string' && value !== this.shown()) this.shown.set(value);
  }
}

@Component({
  selector: 'app-per-year-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartPanel],
  template: `
    <!-- Nothing is drawn without a per-year source: a page with no sites has none to count. -->
    @if (data().perYear; as perYear) {
      <app-chart-panel
        [measure]="perYear.measure"
        [source]="perYear.source"
        [programName]="programName()"
        [emptyText]="empty"
        (loaded)="tracker().chartLoaded($event)"
        (settled)="tracker().chartSettled(key, $event)"
      />
    }
  `,
  styleUrl: './blocks.scss',
})
export class PerYearBlock {
  readonly data = input.required<ProgramData>();
  readonly programName = input.required<string>();
  readonly tracker = input.required<TileTracker>();

  protected readonly empty = EMPTY_TEXT.sitesPerYear;
  protected readonly key = SITES_PER_YEAR_KEY;
}

// One card per framed page: the frame, and beside it what it shows, any cautions, a link that
// opens the page on its own, and its source. A page that may not be framed (lib/embeds.ts keeps
// the list of hosts) is offered as the link alone. The frame loads when it nears the viewport.
@Component({
  selector: 'app-embeds-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EsaCard],
  template: `
    @for (view of views(); track view.embed.url) {
      <esa-card [title]="view.embed.title">
        <div class="embed">
          @if (view.frame) {
            <div class="embed__frame" [style.max-width.px]="view.embed.maxWidth ?? null">
              <iframe
                class="embed__page"
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads"
                allow="fullscreen"
                referrerpolicy="strict-origin-when-cross-origin"
                [title]="view.embed.title"
                [style.height.px]="view.embed.height ?? defaultHeight"
                [src]="view.frame"
              ></iframe>
            </div>
          }
          <div class="embed__text typography-body-md">
            @if (view.embed.sub; as sub) {
              <p>{{ sub }}</p>
            }
            @for (note of view.embed.notes ?? []; track $index) {
              <p class="embed__note typography-body-sm">{{ note }}</p>
            }
            @if (view.link; as link) {
              <p>
                <a [href]="link" target="_blank" rel="noopener">Open {{ view.embed.title }} in a new tab</a>
              </p>
            }
            @if (view.embed.sourceLabel; as label) {
              <p class="embed__source typography-meta">
                Source:
                @if (view.embed.sourceHref; as href) {
                  <a [href]="href" target="_blank" rel="noopener">{{ label }}</a
                  >.
                } @else {
                  {{ label }}.
                }
              </p>
            }
          </div>
        </div>
      </esa-card>
    }
  `,
  styleUrl: './blocks.scss',
})
export class EmbedsBlock {
  readonly embeds = input.required<readonly EmbedConfig[]>();

  private readonly sanitizer = inject(DomSanitizer);
  protected readonly defaultHeight = EMBED_HEIGHT;
  /** Each embed with the address to frame (trusted only after embedAddress has checked its host) and its link. */
  protected readonly views = computed(() =>
    this.embeds().map((embed) => {
      const address = embedAddress(embed.url);
      return {
        embed,
        frame: address ? this.sanitizer.bypassSecurityTrustResourceUrl(address) : null,
        link: embedLink(embed),
      };
    }),
  );
}

// The story: the program description, then the monitoring approach, each as
// the paragraphs the author typed. The content template shows the first
// paragraph of the description in its header and passes the rest here.
@Component({
  selector: 'app-program-story',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EsaCard, EsaEmptyState],
  template: `
    <esa-card [title]="'Program Description'">
      @if (description().length > 0 || approach().length > 0) {
        @let text = story();
        <div class="prose">
          @for (paragraph of text.description; track $index) {
            <p>{{ paragraph }}</p>
          }
          @if (text.approach.length > 0) {
            <h4 class="prose__heading typography-label-md-strong">Monitoring Approach</h4>
            @for (paragraph of text.approach; track $index) {
              <p>{{ paragraph }}</p>
            }
          }
          <!-- A combined page names each part it took in. Each part is a disclosure holding what
               it is and how it is monitored; on a page of many parts they start closed, so the
               reader sees the names and opens the one they came for. -->
          @if (text.parts.length > 0) {
            <div class="parts">
              @if (text.parts.length >= foldFrom) {
                <button type="button" class="parts__all typography-body-sm" (click)="open.set(!open())">
                  {{ open() ? 'Close all parts' : 'Open all ' + text.parts.length + ' parts' }}
                </button>
              }
              @for (part of text.parts; track part.name) {
                <details class="part" [open]="open()">
                  <summary class="part__summary">
                    <h4 class="prose__part typography-label-md-strong">{{ part.name }}</h4>
                  </summary>
                  <div class="part__text">
                    @for (paragraph of part.description; track $index) {
                      <p>{{ paragraph }}</p>
                    }
                    @if (part.approach.length > 0) {
                      @if (part.description.length > 0) {
                        <h5 class="part__approach typography-label-md">Monitoring approach</h5>
                      }
                      @for (paragraph of part.approach; track $index) {
                        <p>{{ paragraph }}</p>
                      }
                    }
                  </div>
                </details>
              }
            </div>
          }
        </div>
      } @else {
        <div class="empty empty--short">
          <esa-empty-state
            size="sm"
            [title]="empty.title"
            [description]="empty.description"
          />
        </div>
      }
    </esa-card>
  `,
  styleUrl: './blocks.scss',
})
export class ProgramStory {
  /** Paragraphs of the description to show. */
  readonly description = input.required<readonly string[]>();
  /** Paragraphs of the monitoring approach. */
  readonly approach = input.required<readonly string[]>();

  protected readonly empty = EMPTY_TEXT.about;
  protected readonly foldFrom = FOLD_PARTS_FROM;
  /** The page's own text, and each named part with its description and approach together. */
  protected readonly story = computed(() => splitStory(this.description(), this.approach()));
  /** Whether the parts are open: a few start open, many start closed. Open all and Close all set it. */
  protected readonly open = linkedSignal<number, boolean>({
    source: () => this.story().parts.length,
    computation: (count) => count < FOLD_PARTS_FROM,
  });
}

@Component({
  selector: 'app-program-partners',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EsaBadge, EsaCard, EsaEmptyState],
  template: `
    <div class="side-stack">
    <esa-card [title]="'Partners'">
      <!-- A block with one root element is projected into the slot its root names. -->
      @if (partners().length > 0) {
        <span slot="actions" class="count">
          <esa-badge [value]="partners().length" size="sm" />
          <span class="visually-hidden">partner organizations</span>
        </span>
      }
      @if (partners().length > 0) {
        <ul class="partners">
          @for (partner of partners(); track partner.OrganizationID) {
            <li>
              {{ partner.OrganizationName }}
              @if (partner.OrganizationShortName) {
                <span class="partners__short">({{ partner.OrganizationShortName }})</span>
              }
            </li>
          }
        </ul>
      } @else {
        <div class="empty empty--short">
          <esa-empty-state
            size="sm"
            [title]="empty.title"
            [description]="empty.description"
          />
        </div>
      }
    </esa-card>
    </div>
  `,
  styleUrl: './blocks.scss',
})
export class ProgramPartners {
  readonly partners = input.required<readonly Partner[]>();

  protected readonly empty = EMPTY_TEXT.partners;
}

/** From this many links, the header shows their count and opens to the list. */
export const FOLD_LINKS_FROM = 3;

// The program's pages on the other LT Info dashboards, under the lead in the header: the
// Threshold Dashboard has the status against the standard, which a monitoring page does not
// repeat, so the way to it sits at the top and not in a card at the foot. One or two links are
// a line. A page that took in many indicators has a link for each, and a stack of them pushed
// the tiles and the first chart down the page, so from three they fold into one row that says
// how many there are and opens to the list.
//
// mon-lego-checked: Ecology has no link-list or disclosure lego in the vendored set (badge,
// button, card, empty state, stat), so the links and the native details are custom, tokens only.
@Component({
  selector: 'app-header-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { '[attr.data-folded]': 'folded() ? "" : null' },
  template: `
    <ng-template #list>
      <ul class="hlinks typography-body-sm" [class.hlinks--stacked]="folded()" aria-label="On other dashboards">
        @for (link of links(); track link.Url) {
          <li>
            <a [href]="link.Url" target="_blank" rel="noopener">{{ link.Dashboard }}: {{ link.Label }}</a>
          </li>
        }
      </ul>
    </ng-template>
    @if (folded()) {
      <details class="hfold">
        <summary class="hfold__summary typography-body-sm">On other dashboards ({{ links().length }})</summary>
        <ng-container [ngTemplateOutlet]="list" />
      </details>
    } @else if (links().length > 0) {
      <ng-container [ngTemplateOutlet]="list" />
    }
  `,
  styleUrl: './blocks.scss',
})
export class HeaderLinks {
  readonly links = input.required<readonly RelatedLink[]>();
  /** Many links: one row that opens, in place of the stack. */
  protected readonly folded = computed(() => this.links().length >= FOLD_LINKS_FROM);
}

interface FilterView {
  filter: PageFilter;
  /** Every option, with the choice that filters nothing first. Its value is the empty string. */
  options: { label: string; value: string }[];
  value: string;
}

// The page filters: one control a filter, shown once above the map and the charts, so a
// choice is made in one place and every panel on the filter's layer follows it. A filter of
// a few options is a button toggle, so the reader sees them all; a long one is a select.
//
// Lego: esa-button-toggle and esa-select (Ecology web components), in a plain flex row.
@Component({
  selector: 'app-filter-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  host: { '[attr.data-active]': 'active()' },
  template: `
    <div class="filters" role="group" aria-label="Filter the map and charts">
      @for (view of views(); track view.filter.field) {
        @if (view.filter.style === 'buttons') {
          <esa-button-toggle
            class="filters__control"
            size="sm"
            [attr.data-field]="view.filter.field"
            [label]="view.filter.label"
            [options]="view.options"
            [value]="view.value"
            (change)="onChange(view.filter, $event)"
          ></esa-button-toggle>
        } @else {
          <esa-select
            class="filters__control filters__control--select"
            size="sm"
            [attr.data-field]="view.filter.field"
            [label]="view.filter.label"
            [options]="view.options"
            [value]="view.value"
            (change)="onChange(view.filter, $event)"
          ></esa-select>
        }
      }
    </div>
  `,
  styleUrl: './blocks.scss',
})
export class FilterBar {
  readonly filters = input.required<readonly PageFilter[]>();
  readonly chosen = input.required<FilterState>();
  /** A filter changed: its field, and the label of the option chosen ('' for all). */
  readonly choose = output<{ field: string; label: string }>();

  protected readonly views = computed<FilterView[]>(() =>
    this.filters().map((filter) => ({
      filter,
      options: [
        { label: filter.allLabel ?? 'All', value: '' },
        ...filter.options.map((option) => ({ label: option.label, value: option.label })),
      ],
      value: this.chosen()[filter.field] ?? '',
    })),
  );

  /** How many filters have an option chosen, for the tests. */
  protected readonly active = computed(() => this.views().filter((view) => view.value !== '').length);

  protected onChange(filter: PageFilter, event: Event): void {
    const value = (event as EcologyChange).detail?.value;
    if (typeof value !== 'string' || value === (this.chosen()[filter.field] ?? '')) return;
    this.choose.emit({ field: filter.field, label: value });
  }
}
