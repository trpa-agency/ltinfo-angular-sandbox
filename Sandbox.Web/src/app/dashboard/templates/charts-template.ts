import { ChangeDetectionStrategy, Component, computed } from '@angular/core';

import { EsaCard } from '../../ecology/esa-card';
import { PhotoGallery } from '../photos/photo-gallery';
import {
  Band,
  EmbedsBlock,
  FilterBar,
  HeaderLinks,
  MeasurementsBlock,
  PerYearBlock,
  ProgramPartners,
  ProgramStory,
  SitesBlock,
} from './blocks';
import { ProgramHeader } from './program-header';
import { TemplateBase } from './template-base';

// The charts layout, for programs with long data records.
//
//   1. the compact header
//   2. Measurements: the charts, in pairs and full rows from panelSpans
//   3. Sites: the map and site list at normal height, above the
//      sites-monitored-each-year chart
//   4. About this program: the story beside the partners
//   5. Photos
//
// A page whose legend is tied to its map (DashboardConfig.pageLegend with sites) puts the Sites
// section first, so the reader picks a station on the map and then reads the charts for it; the
// sites-monitored-each-year chart then closes the Measurements section.
@Component({
  selector: 'app-charts-template',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Band,
    EmbedsBlock,
    FilterBar,
    HeaderLinks,
    EsaCard,
    MeasurementsBlock,
    PerYearBlock,
    PhotoGallery,
    ProgramHeader,
    ProgramPartners,
    ProgramStory,
    SitesBlock,
  ],
  host: { 'data-template': 'charts' },
  templateUrl: './charts-template.html',
  styleUrl: './charts-template.scss',
})
export class ChartsTemplate extends TemplateBase {
  /** The map leads: the page legend has items on the map, and there is a map. */
  protected readonly mapFirst = computed(() => {
    const data = this.data();
    return !!data.sites && !!data.legend?.items.some((item) => item.site);
  });
}
