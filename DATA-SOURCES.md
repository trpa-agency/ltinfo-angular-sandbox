# Charts, maps, and their data sources

Where every chart, map, and site list on a program page reads its data, and how that data reaches the page.

<!-- generated:note -->

The tables were generated on Dec. 31, 2026 from the settings snapshot in `Sandbox.Web/static-api/`, walked with the app's own lineage code (`Sandbox.Web/src/app/lib/data-lineage.ts`). Layer names were read from each map service on the same day. The settings are the record; when they change, run `npm run save:data-sources` in `Sandbox.Web` to write the tables again.

<!-- /generated:note -->

<!-- generated:counts -->

| | Count |
|---|---:|
| Programs in the sandbox | 84 |
| Programs with at least one chart, map, or list | 76 |
| Charts | 196 |
| Maps | 31 |
| Map overlays | 12 |
| Site lists | 23 |
| Sites per year charts | 18 |
| Site profile reads | 11 |
| Map services read | 27 |
| Data files read | 41 |

<!-- /generated:counts -->

Contents:

- [How the data pipeline works](#how-the-data-pipeline-works)
- [Map services at a glance](#map-services-at-a-glance)
- [Data files and the scripts that write them](#data-files-and-the-scripts-that-write-them)
- [By program](#by-program)
- [Programs with no chart, map, or list](#programs-with-no-chart-map-or-list)

## How the data pipeline works

There are two pipelines, and they meet in the browser. One carries a program's **settings**: which layer a chart reads, which fields, and how to draw it. The other carries the **numbers**, which the page reads itself, live, from a map service or from a small file. The sandbox database holds settings and program text. It holds no measurements.

```mermaid
flowchart TD
  subgraph Settings
    A[programs.json in the Monitoring Dashboard repo] --> M[make-seed.py]
    B[LT Info API: descriptions, partners, photos] --> M
    C[extra-categories.json and site-profiles.json] --> M
    M --> S[seed.sql]
    S --> D[(SQL Server: MonitoringProgram.DashboardConfig)]
    D --> API[Sandbox.API: GET /dashboard-configs]
  end
  subgraph Numbers
    T[TRPA and partner map services] 
    F[Files in Sandbox.Web/public/data]
    X[tools scripts and the daily lake temperature job] --> F
  end
  API --> P[Program page in the browser]
  T -- live query on each visit --> P
  F --> P
```

### 1. Settings: from source files to the page

1. **Sources.** `Sandbox.Database/Scripts/make-seed.py` builds the seed from four places: `programs.json` in the LT Info Monitoring Dashboard repo (categories, programs, page template, and chart and map settings), the LT Info API (description, monitoring approach, partners, and photos), and two files beside the script. `extra-categories.json` adds, renames, and removes categories and pages, and extends pages that already exist. `site-profiles.json` holds each program's site profile settings.
2. **Seed.** The script writes `seed.sql`. Each program's settings are one JSON value with up to ten keys: `measures` (charts), `mapLayer`, `moreMaps`, `overlays`, `sitesLayer`, `moreSites`, `sitesPerYear`, `filters`, `embeds`, and `pageLegend`, plus `siteProfile`.
3. **Database.** `Build\Deploy.ps1` loads the seed into the `LTInfoSandbox` database on this machine's SQL Server. The settings live in `dbo.MonitoringProgram.DashboardConfig`, a text column checked to be valid JSON.
4. **API.** `Sandbox.API` serves seven read routes: `categories`, `monitoring-programs`, `monitoring-programs/{id}`, `dashboard-configs`, `monitoring-sites`, `summary`, and `health`.
5. **Page.** The Angular app reads a program and its settings, picks one of three templates (charts, map, or context), and builds the page from blocks. Nothing about a chart is written in code for one program: a new chart is a new entry in `measures`.

### 2. Numbers: how a chart gets its rows

The browser asks for the numbers directly. There is no proxy and no server cache in between, so a chart shows what the source holds at the moment of the visit. One function, `queryMeasure` in `Sandbox.Web/src/app/lib/measures.ts`, reads every chart by one of four paths, which the "How it is read" column below names:

| Path | When | What happens |
|---|---|---|
| Rows | The setting names a `layer` and no statistic | The layer's rows are read with only the fields the chart needs, sorted by the x field on the server, in pages of 2,000 rows until the layer runs out. |
| Sum, average, or count, grouped on the server | The setting has `stat` | The service does the arithmetic (`outStatistics`) grouped by the x field, the series field, and the pick field. Large answers are read in pages. |
| Rows, wide year columns turned into rows | The setting has `unpivot` | Every row is read, then the columns that share a prefix (one per year) become one row per year. |
| File | The setting has `json` or `csv` | A small file under `Sandbox.Web/public/data` is read. One chart (Lake Tahoe water level) then adds the latest readings from the USGS daily values service; when that service is down, the chart shows the file alone. |

A layer with no `service` in its setting is read from the default service, [LTInfo_Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer). After the rows arrive they are filtered to the chart's pick (one site, one statistic), sorted, and drawn with Vega-Lite. A chart's CSV download is the same rows.

### 3. Maps, site lists, and profiles

- **Map** (`mapLayer`, `moreMaps`): the features of one layer, or a GeoJSON file when the source needed geometry work first (fire perimeters clipped to the Basin, large trees counted in hexagons).
- **Map overlay** (`overlays`): a second layer drawn under the program's own, for context.
- **Site list** (`sitesLayer`, `moreSites`): the named sites of a layer, with their status, listed beside the map of the same sites.
- **Sites per year** (`sitesPerYear`): a count of distinct sites in each year of a record layer, from one grouped request.
- **Site profile** (`siteProfile`): the card that opens for one site. It reads that site's rows from the program's sites or map layer, or from a layer the profile names.
- **Page filter** (`filters`): one choice above the page that adds a where clause to every panel reading the filter's layer.
- **Framed page** (`embeds`): a page hosted elsewhere, shown in a frame. It brings its own data.

### 4. Files, and what refreshes them

A file is used only when no service can answer in one plain query. Each is written by a script in `tools/`, run by hand, and committed. The table of files below names the script for each.

| Script | What it does | Refresh |
|---|---|---|
| `tools/extract-static-charts.py` | Reads the numbers out of the 2023 Threshold Evaluation, Tahoe Open Data demographics, and Climate Resilience Dashboard chart pages on GitHub Pages | By hand, when those pages change |
| `tools/build-fire-forest-data.py` | Clips CAL FIRE perimeters to the TRPA boundary and counts large trees in 100-acre hexagons (needs geopandas) | By hand |
| `tools/extract-housing-inventory.py` | Groups the affordable and workforce housing inventory from the Planning repository | By hand |
| `tools/extract-plot-network-design.py` | Reads plot counts from the Forest Health plot network design | By hand |
| `tools/make-sample-plot-results.py` | Writes made-up forest plot results, labeled as sample data, to show how results will read | By hand |
| `tools/pull-lake-temperature.py` | Appends the daily mean mid-lake surface temperature from the UC Davis TERC buoys | **Daily**, by the job below |

The one scheduled job is `.github/workflows/lake-temperature.yml`. Every day at 13:25 UTC it runs the lake temperature script, commits the file to `main` when there are new days, and starts the Pages build. The TERC service keeps only a recent record, so the file, not the service, is the record.

### 5. Saved headlines

The home page and each program header show a headline figure: the latest value of the program's first chart. Reading it live takes seconds, so `npm run save:headlines` (in `Sandbox.Web`) works every headline out with the app's own code and saves them to `public/data/headlines.json`. A page shows the saved figure at once and swaps in the live one when it arrives. A saved figure is used only for the chart it was saved from, so a stale file costs speed, never a wrong number.

### 6. The GitHub Pages copy

GitHub Pages serves files only, so that copy has no API and no database. `node scripts/export-static-api.mjs` saves each API route to `Sandbox.Web/static-api/`, and the Pages build serves that folder as `api/`. Charts and maps still query the map services live. `.github/workflows/pages.yml` builds and publishes on every push to `main`.

### 7. After changing a chart or map

1. Edit the setting in `extra-categories.json` or `site-profiles.json` (or upstream in `programs.json`).
2. `python Sandbox.Database/Scripts/make-seed.py` to write `seed.sql`. It expects the Monitoring Dashboard repo cloned beside this one.
3. `powershell -File Build\Deploy.ps1` to load it, start the site, and run the tests.
4. `npm run save:headlines` in `Sandbox.Web` when a program's first chart changed.
5. `node scripts/export-static-api.mjs` in `Sandbox.Web`, and commit `static-api/`, so the Pages copy matches.

## Map services at a glance

Most used first. "Layers read" counts the layers and tables of the service that at least one page reads.

<!-- generated:glance -->

| Source | Type | Layers read | Charts, maps, and lists | Programs |
|---|---|---:|---:|---:|
| [LTInfo_Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer) (the default when a setting names no service) | MapServer | 66 | 154 | 42 |
| [LTinfo_Climate_Resilience_Dashboard](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer) | MapServer | 11 | 16 | 9 |
| [DataDownloader_Transportation](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer) | MapServer | 3 | 11 | 2 |
| [Demographics](https://maps.trpa.org/server/rest/services/Demographics/MapServer) | MapServer | 3 | 10 | 4 |
| [Transportation_SMART](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer) | FeatureServer | 6 | 7 | 1 |
| [Fire](https://maps.trpa.org/server/rest/services/Fire/MapServer) | MapServer | 3 | 6 | 2 |
| [Vegetation (FeatureServer)](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer) | FeatureServer | 3 | 6 | 3 |
| [DataDownloader_SoilsandHydro](https://maps.trpa.org/server/rest/services/DataDownloader_SoilsandHydro/MapServer) | MapServer | 3 | 4 | 2 |
| [Soils_and_Land_Capability](https://maps.trpa.org/server/rest/services/Soils_and_Land_Capability/MapServer) | MapServer | 2 | 4 | 2 |
| [Wildlife_Activity](https://maps.trpa.org/server/rest/services/Wildlife_Activity/MapServer) | MapServer | 4 | 4 | 4 |
| [Calcium_Survey](https://maps.trpa.org/server/rest/services/Calcium_Survey/MapServer) | MapServer | 1 | 3 | 1 |
| [Transportation_Planning](https://maps.trpa.org/server/rest/services/Transportation_Planning/MapServer) | MapServer | 1 | 3 | 1 |
| [Vegetation (MapServer)](https://maps.trpa.org/server/rest/services/Vegetation/MapServer) | MapServer | 1 | 3 | 1 |
| [Wildlife_Habitat](https://maps.trpa.org/server/rest/services/Wildlife_Habitat/MapServer) | MapServer | 3 | 3 | 3 |
| [eDNA_Samples](https://maps.trpa.org/server/rest/services/eDNA_Samples/MapServer) | MapServer | 1 | 2 | 1 |
| [SEZ_Viewer_Base_Data](https://maps.trpa.org/server/rest/services/SEZ_Viewer_Base_Data/MapServer) | MapServer | 1 | 2 | 2 |
| [ACS_Population_by_Race_and_Hispanic_Origin_Boundaries](https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/ACS_Population_by_Race_and_Hispanic_Origin_Boundaries/FeatureServer) | FeatureServer | 1 | 1 | 1 |
| [Calcium_Sites](https://maps.trpa.org/server/rest/services/Calcium_Sites/MapServer) | MapServer | 1 | 1 | 1 |
| [California_NSHH_beaches_v3](https://services.arcgis.com/Wvy1i2QPQwOxNumH/arcgis/rest/services/California_NSHH_beaches_v3/FeatureServer) | FeatureServer | 1 | 1 | 1 |
| [Datadownloader_PlanningandJurisdictions](https://maps.trpa.org/server/rest/services/Datadownloader_PlanningandJurisdictions/MapServer) | MapServer | 1 | 1 | 1 |
| [Impervious_Surface_2010](https://maps.trpa.org/server/rest/services/Impervious_Surface_2010/MapServer) | MapServer | 1 | 1 | 1 |
| [Impervious_Surface_2019](https://maps.trpa.org/server/rest/services/Impervious_Surface_2019/MapServer) | MapServer | 1 | 1 | 1 |
| [Impervious_Surface_Change_2010_to_2019](https://maps.trpa.org/server/rest/services/Impervious_Surface_Change_2010_to_2019/MapServer) | MapServer | 1 | 1 | 1 |
| [NEVADA_NSHH_beach_data](https://services.arcgis.com/Wvy1i2QPQwOxNumH/arcgis/rest/services/NEVADA_NSHH_beach_data/FeatureServer) | FeatureServer | 1 | 1 | 1 |
| [Recreation](https://maps.trpa.org/server/rest/services/Recreation/MapServer) | MapServer | 1 | 1 | 1 |
| [Shoreline_Resources](https://maps.trpa.org/server/rest/services/Shoreline_Resources/MapServer) | MapServer | 1 | 1 | 1 |
| [Vegetation_Late_Seral](https://maps.trpa.org/server/rest/services/Vegetation_Late_Seral/MapServer) | MapServer | 1 | 1 | 1 |

<!-- /generated:glance -->

## Data files and the scripts that write them

<!-- generated:files -->

| File under `Sandbox.Web/public/` | Written by | Where the numbers come from | Program |
|---|---|---|---|
| `data/climate/air-quality-index.json` | `tools/extract-static-charts.py` | [Climate Resilience Dashboard](https://trpa-agency.github.io/ClimateResilienceDashboard/html/1.2.a_Purple_Air_v2.html) | Air Quality and Wildfire Smoke |
| `data/climate/lake-level.json` | `tools/extract-static-charts.py` | [U.S. Geological Survey gauge 10337000, Lake Tahoe at Tahoe City](https://waterdata.usgs.gov/monitoring-location/USGS-10337000/) | Lake Conditions |
| `data/climate/lake-temperature.json` | `tools/pull-lake-temperature.py` | [UC Davis Tahoe Environmental Research Center, mid-lake buoys](https://tahoe.ucdavis.edu/lake-conditions) | Lake Conditions |
| `data/climate/snow-and-rain.json` | `tools/extract-static-charts.py` | [Climate Resilience Dashboard](https://trpa-agency.github.io/ClimateResilienceDashboard/html/1.3.d_Precip.html) | Precipitation and Snow |
| `data/demographics/age-profile-counties.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_County_AgeProfile.html) | Demographics |
| `data/demographics/age-profile.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_AgeProfile.html) | Demographics |
| `data/demographics/housing-occupancy.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_HousingUnits.html) | Housing |
| `data/demographics/median-income-by-county.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_County_Median_Income_Line.html) | Income |
| `data/demographics/population-over-65.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_Senior_Population.html) | Demographics |
| `data/demographics/race-and-ethnicity.json` | `tools/extract-static-charts.py` | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_RaceDistribution.html) | Demographics |
| `data/fire-history/area-burned-by-year.json` | `tools/build-fire-forest-data.py` | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | Fire Dynamics |
| `data/fire-history/fire-perimeters.geojson` | `tools/build-fire-forest-data.py` | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | Fire Dynamics |
| `data/fire-history/largest-fires.json` | `tools/build-fire-forest-data.py` | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | Fire Dynamics |
| `data/forest-plots/frame-acres.json` | `tools/extract-plot-network-design.py` | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | Forest Plot Network |
| `data/forest-plots/margin-of-error.json` | `tools/extract-plot-network-design.py` | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | Forest Plot Network |
| `data/forest-plots/planned-plots.json` | `tools/extract-plot-network-design.py` | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | Forest Plot Network |
| `data/forest-plots/sample-canopy-cover.json` | `tools/make-sample-plot-results.py` | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | Forest Plot Network |
| `data/forest-plots/sample-seral-stage.json` | `tools/make-sample-plot-results.py` | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | Forest Plot Network |
| `data/forest-plots/sample-stand-density.json` | `tools/make-sample-plot-results.py` | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | Forest Plot Network |
| `data/forest-plots/sample-trees-per-acre.json` | `tools/make-sample-plot-results.py` | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | Forest Plot Network |
| `data/housing/existing-units-by-type.json` | `tools/extract-housing-inventory.py` | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | Affordable and Workforce Housing |
| `data/housing/units-built-by-year.json` | `tools/extract-housing-inventory.py` | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | Affordable and Workforce Housing |
| `data/housing/units-by-jurisdiction.json` | `tools/extract-housing-inventory.py` | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | Affordable and Workforce Housing |
| `data/large-trees/large-tree-hexagons.geojson` | `tools/build-fire-forest-data.py` | [TRPA Large_Trees_Reference map service, layer 0, counted in 100-acre hexagons](https://maps.trpa.org/server/rest/services/Large_Trees_Reference/FeatureServer/0) | Seral Stage and Canopy Cover |
| `data/large-trees/trees-by-diameter.json` | `tools/build-fire-forest-data.py` | [TRPA Large_Trees_Reference map service, layer 0](https://maps.trpa.org/server/rest/services/Large_Trees_Reference/FeatureServer/0) | Seral Stage and Canopy Cover |
| `data/threshold-evaluation/aircraft-noise-exceedances.json` | `tools/extract-static-charts.py` | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/100) | Aircraft Noise |
| `data/threshold-evaluation/ais-site-status.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/AIS_Infestation.html) | No Active Aquatic Invasive Plant Infestations |
| `data/threshold-evaluation/cup-lake-draba-subpopulations.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_CupDraba.html) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/deep-water-plants.json` | `tools/extract-static-charts.py` | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/94) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/fine-sediment-load-reduction.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Fine_Sediment_Load_Reduction.html) | Fine Sediment Load Reduction |
| `data/threshold-evaluation/forest-fuel-treatment.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/ForestFuelTreatment.html) | Appropriate Forest Management Practices |
| `data/threshold-evaluation/freel-peak-species-richness.json` | `tools/extract-static-charts.py` | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/97) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/grass-lake-fen-cover.json` | `tools/extract-static-charts.py` | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/95) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/land-coverage-by-district.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/SoilConservation/Chart/Final/SoilConservation_1A.html) | Land Coverage |
| `data/threshold-evaluation/long-petaled-lewisia-subpopulations.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_Lewisia.html) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/nitrogen-load-reduction.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Nitrogen_Load_Reduction.html) | Nitrogen Load Reduction |
| `data/threshold-evaluation/phosphorus-load-reduction.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Phosphorous_Load_Reduction.html) | Phosphorus Load Reduction |
| `data/threshold-evaluation/seral-stage-by-zone.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_SeralStage.html) | Seral Stage and Canopy Cover |
| `data/threshold-evaluation/stand-composition.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_Composition.html) | Stand Composition and Age |
| `data/threshold-evaluation/tahoe-draba-subpopulations.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_TahoeDraba.html) | Uncommon and Sensitive Plants |
| `data/threshold-evaluation/tahoe-keys-aquatic-plants.json` | `tools/extract-static-charts.py` | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Tahoe_Keys_Infestation.html) | Aquatic Invasive Plants in the Tahoe Keys |

<!-- /generated:files -->

## By program

Grouped by category. The filter is the where clause sent to the service, exactly as the setting has it.

<!-- generated:programs -->

### Air Quality

#### Criteria Pollutants

Page `/programs/67`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Nitrogen dioxide at Stateline (Yearly average view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Indicator = 'NO2 - ANNUAL AVG.'` |
| Chart | Peak 1-hour nitrogen dioxide (Yearly peak view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'NO2' AND Indicator <> 'NO2 - ANNUAL AVG.'` |
| Chart | Daily maximum nitrogen dioxide (Daily view) | LTInfo_Monitoring (MapServer) | [17: Air Quality Daily Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/17) | Rows | `variable LIKE 'N_2 - 1 hr max%'` |
| Chart | Ozone by station (Yearly view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'O3'` |
| Chart | Daily ozone by station (Daily view) | LTInfo_Monitoring (MapServer) | [17: Air Quality Daily Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/17) | Rows | `variable LIKE 'O3%'` |
| Chart | Fine particulate matter by station (Yearly view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'PM2.5'` |
| Chart | Daily fine particulate matter by station (Daily view) | LTInfo_Monitoring (MapServer) | [17: Air Quality Daily Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/17) | Rows | `variable LIKE 'PM 2.5%' OR variable LIKE 'PM2.5%'` |
| Chart | Particulate matter by station (Yearly view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'PM10'` |
| Chart | Daily particulate matter by station (Daily view) | LTInfo_Monitoring (MapServer) | [17: Air Quality Daily Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/17) | Rows | `variable LIKE 'PM 10%' OR variable LIKE 'PM10%'` |
| Chart | Carbon monoxide by station (Yearly view) | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'CO'` |
| Chart | Daily carbon monoxide by station (Daily view) | LTInfo_Monitoring (MapServer) | [17: Air Quality Daily Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/17) | Rows | `variable LIKE 'CO%'` |
| Chart | Nitrogen oxide emissions | LTInfo_Monitoring (MapServer) | [72: NOX Emissions](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/72) | Rows |  |
| Site list | Monitoring stations | LTInfo_Monitoring (MapServer) | [16: Air Quality Station](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/16) | Rows |  |
| Sites per year | Stations monitored each year | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant IN ('O3', 'PM2.5', 'PM10', 'CO', 'NO2')` |
| Site profile | Latest yearly readings | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows for the open site |  |

#### Visibility

Page `/programs/43`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Regional visibility | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'Regional Visibility'` |
| Chart | Sub-regional visibility | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant = 'Sub-Regional Visibility'` |
| Site list | Monitoring stations | LTInfo_Monitoring (MapServer) | [16: Air Quality Station](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/16) | Rows | `id IN ('BSP', 'LTC')` |
| Sites per year | Stations monitored each year | LTInfo_Monitoring (MapServer) | [46: Air Quality Yearly Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/46) | Rows | `Pollutant IN ('Regional Visibility', 'Sub-Regional Visibility') AND Value IS NOT NULL` |

### Aquatic Invasive Species

#### Aquatic Invasive Plants

Page `/programs/14`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Invasive plant acres by location | LTInfo_Monitoring (MapServer) | [95: Water Quality_AIS_Plants](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/95) | Rows |  |
| Chart | Control sites by status | LTInfo_Monitoring (MapServer) | [114: Aquatic Invasive Plants Control Sites](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/114) | Count, grouped on the server |  |
| Chart | Control sites by infestation status | LTInfo_Monitoring (MapServer) | [114: Aquatic Invasive Plants Control Sites](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/114) | Count, grouped on the server |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [114: Aquatic Invasive Plants Control Sites](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/114) | Rows |  |

#### Aquatic Invasive Plants in the Tahoe Keys

Page `/programs/9787`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Aquatic invasive plant volume in the Tahoe Keys | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Tahoe_Keys_Infestation.html) | `data/threshold-evaluation/tahoe-keys-aquatic-plants.json` | File |  |

#### Calcium and eDNA Sampling

Page `/programs/9932`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Sites with the highest calcium, 2025 | Calcium_Survey (MapServer) | [0: Calcium_Survey](https://maps.trpa.org/server/rest/services/Calcium_Survey/MapServer/0) | Average, grouped on the server | `SURVEY_SITE IS NOT NULL AND CALCIUM_READING IS NOT NULL AND SURVEY_DATE >= DATE '2025-01-01'` |
| Chart | Average calcium by survey day | Calcium_Survey (MapServer) | [0: Calcium_Survey](https://maps.trpa.org/server/rest/services/Calcium_Survey/MapServer/0) | Average, grouped on the server | `SURVEY_DATE IS NOT NULL AND CALCIUM_READING IS NOT NULL` |
| Chart | eDNA samples by agency | eDNA_Samples (MapServer) | [0: eDNA_Sample](https://maps.trpa.org/server/rest/services/eDNA_Samples/MapServer/0) | Count, grouped on the server |  |
| Site list | Monitoring sites | Calcium_Sites (MapServer) | [0: Calcium Sites](https://maps.trpa.org/server/rest/services/Calcium_Sites/MapServer/0) | Rows |  |
| Sites per year | Sites monitored each year | Calcium_Survey (MapServer) | [0: Calcium_Survey](https://maps.trpa.org/server/rest/services/Calcium_Survey/MapServer/0) | Rows |  |
| Map overlay | eDNA samples, 2024 | eDNA_Samples (MapServer) | [0: eDNA_Sample](https://maps.trpa.org/server/rest/services/eDNA_Samples/MapServer/0) | Rows |  |

#### Lake Tahoe Aquatic Plant Monitoring Program

Page `/programs/78`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Survey zone acres by stratum | LTInfo_Monitoring (MapServer) | [42: Aquatic Vegetation Survey Zone](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/42) | Sum, grouped on the server |  |
| Chart | Survey zones by stratum | LTInfo_Monitoring (MapServer) | [42: Aquatic Vegetation Survey Zone](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/42) | Count, grouped on the server |  |
| Map | Aquatic vegetation survey zones | LTInfo_Monitoring (MapServer) | [42: Aquatic Vegetation Survey Zone](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/42) | Rows |  |
| Map | Targeted submerged aquatic vegetation | LTInfo_Monitoring (MapServer) | [34: Sub Surface Aquatic Vegetation](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/34) | Rows |  |

#### No Active Aquatic Invasive Plant Infestations

Page `/programs/9786`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Aquatic invasive plant sites by status | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/AIS_Infestation.html) | `data/threshold-evaluation/ais-site-status.json` | File |  |

#### Watercraft Inspections

Page `/programs/9093`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Watercraft inspected | LTInfo_Monitoring (MapServer) | [93: Watercraft Inspections](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/93) | Rows |  |
| Site list | Monitoring stations | LTInfo_Monitoring (MapServer) | [103: Inspection Station](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/103) | Rows |  |

### Climate and Lake Conditions

#### Air Quality and Wildfire Smoke

Page `/programs/9912`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Daily air quality index | [Climate Resilience Dashboard](https://trpa-agency.github.io/ClimateResilienceDashboard/html/1.2.a_Purple_Air_v2.html) | `data/climate/air-quality-index.json` | File |  |

#### Greenhouse Gas Emissions

Page `/programs/9911`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Greenhouse gas emissions by sector | LTinfo_Climate_Resilience_Dashboard (MapServer) | [127: GHG Emissions Summary](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/127) | Sum, grouped on the server |  |

#### Lake Conditions

Page `/programs/9939`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Lake Tahoe water level | [U.S. Geological Survey gauge 10337000, Lake Tahoe at Tahoe City](https://waterdata.usgs.gov/monitoring-location/USGS-10337000/) | `data/climate/lake-level.json` | File, extended with live readings (USGS daily values) |  |
| Chart | Mid-lake surface temperature | [UC Davis Tahoe Environmental Research Center, mid-lake buoys](https://tahoe.ucdavis.edu/lake-conditions) | `data/climate/lake-temperature.json` | File |  |
| Framed page | Lake Tahoe Currents | [trpa-agency.github.io](https://trpa-agency.github.io/Monitoring/Currents/) | | Shown in a frame; the page hosts its own data | |

#### Precipitation and Snow

Page `/programs/9915`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Share of precipitation as snow and rain | [Climate Resilience Dashboard](https://trpa-agency.github.io/ClimateResilienceDashboard/html/1.3.d_Precip.html) | `data/climate/snow-and-rain.json` | File |  |
| Chart | Total precipitation | LTinfo_Climate_Resilience_Dashboard (MapServer) | [145: Central Sierra Snow Lab All Data](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/145) | Sum, grouped on the server |  |
| Chart | New snowfall | LTinfo_Climate_Resilience_Dashboard (MapServer) | [145: Central Sierra Snow Lab All Data](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/145) | Sum, grouped on the server |  |

#### Renewable Energy

Page `/programs/9916`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Electricity from renewable sources | LTinfo_Climate_Resilience_Dashboard (MapServer) | [144: Energy Mix](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/144) | Sum, grouped on the server |  |

### Demographics and Socioeconomics

#### Affordable and Workforce Housing

Page `/programs/9926`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Units by jurisdiction and status | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | `data/housing/units-by-jurisdiction.json` | File |  |
| Chart | Units built each year since 2012 | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | `data/housing/units-built-by-year.json` | File |  |
| Chart | Existing units by housing type | [TRPA Housing Progress page](https://trpa-agency.github.io/Planning/LongRange/html/multifamily-housing.html) | `data/housing/existing-units-by-type.json` | File |  |

#### Deed-Restricted Housing

Page `/programs/9921`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Deed-restricted units by type | LTinfo_Climate_Resilience_Dashboard (MapServer) | [148: Deed Restricted Housing Units](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/148) | Sum, grouped on the server |  |
| Map | Deed-restricted parcels | LTinfo_Climate_Resilience_Dashboard (MapServer) | [20: Housing Deed Restrictions](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/20) | Rows | `DeedRestrictionStatus = 'Recorded'` |

#### Demographics

Page `/programs/68`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Population at each census | Demographics (MapServer) | [18: Demographic Summaries](https://maps.trpa.org/server/rest/services/Demographics/MapServer/18) | Rows | `Geography = 'Basin' AND Category = 'Total Population' AND Source LIKE '%Decennial%'` |
| Chart | Population estimates between censuses | Demographics (MapServer) | [18: Demographic Summaries](https://maps.trpa.org/server/rest/services/Demographics/MapServer/18) | Rows | `Geography = 'Basin' AND Category = 'Total Population' AND (Source = 'acs/acs5' OR Source LIKE '%ACS%')` |
| Chart | Population change by community, 2010 to 2020 | Demographics (MapServer) | [31: Tahoe Census Community 2010 to 2020 Change](https://maps.trpa.org/server/rest/services/Demographics/MapServer/31) | Rows | `1=1` |
| Chart | Age profile, Tahoe Basin | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_AgeProfile.html) | `data/demographics/age-profile.json` | File |  |
| Chart | Age profile, five surrounding counties | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_County_AgeProfile.html) | `data/demographics/age-profile-counties.json` | File |  |
| Chart | Residents 65 and older | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_Senior_Population.html) | `data/demographics/population-over-65.json` | File |  |
| Chart | Race and Hispanic origin | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_RaceDistribution.html) | `data/demographics/race-and-ethnicity.json` | File |  |
| Map | Population change, 2010 to 2020 | Demographics (MapServer) | [31: Tahoe Census Community 2010 to 2020 Change](https://maps.trpa.org/server/rest/services/Demographics/MapServer/31) | Rows |  |
| Map | Race and Hispanic origin, one dot for 25 people | ACS_Population_by_Race_and_Hispanic_Origin_Boundaries (FeatureServer) | [2: Tract](https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/ACS_Population_by_Race_and_Hispanic_Origin_Boundaries/FeatureServer/2) | Rows | `GEOID IN ('06017030201','06017030202','06017030301','06017030302','06017030402','06017030403','06017030404','06017030502','06017030504','06017030506','06017030507','06017031601','06017031602','06017032001','06017032002','06061020104','06061020105','06061020106','06061020107','06061022100','06061022200','06061022300','32005001600','32005001700','32005001800','32031003305','32031003306','32031003307','32031003308','32031003310','32031003311')` |

#### Home Prices and Rents

Page `/programs/9922`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Average home sale price | LTinfo_Climate_Resilience_Dashboard (MapServer) | [147: Real Estate Sale Price Monthly Average](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/147) | Average, grouped on the server |  |
| Chart | Asking rent per unit | LTinfo_Climate_Resilience_Dashboard (MapServer) | [146: Rental Rates All Beds](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/146) | Rows |  |

#### Housing

Page `/programs/9904`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Housing units by occupancy | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_HousingUnits.html) | `data/demographics/housing-occupancy.json` | File |  |
| Chart | Housing units and seasonal homes at each census | Demographics (MapServer) | [18: Demographic Summaries](https://maps.trpa.org/server/rest/services/Demographics/MapServer/18) | Rows | `Geography = 'Basin' AND Category IN ('Total Housing Units','Vacant Housing Units: Seasonal, recreational, or occasional use') AND Source LIKE 'dec/%' AND Code <> 'H0060003'` |
| Chart | Change in seasonal homes by community, 2010 to 2020 | Demographics (MapServer) | [31: Tahoe Census Community 2010 to 2020 Change](https://maps.trpa.org/server/rest/services/Demographics/MapServer/31) | Rows | `1=1` |
| Map | Change in seasonal homes, 2010 to 2020 | Demographics (MapServer) | [31: Tahoe Census Community 2010 to 2020 Change](https://maps.trpa.org/server/rest/services/Demographics/MapServer/31) | Rows |  |

#### Income

Page `/programs/9905`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Median household income | Demographics (MapServer) | [18: Demographic Summaries](https://maps.trpa.org/server/rest/services/Demographics/MapServer/18) | Rows | `Geography = 'Basin' AND Category = 'Household Income (2021 Inflation Adjusted Dollars)'` |
| Chart | Median household income by county | [Tahoe Open Data demographics](https://trpa-agency.github.io/Demographics/Open_Data_Figures/Demographics_Tahoe_County_Median_Income_Line.html) | `data/demographics/median-income-by-county.json` | File |  |

#### Jobs and Wages

Page `/programs/9925`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Jobs in the Basin by monthly earnings | LTinfo_Climate_Resilience_Dashboard (MapServer) | [142: Work Locations LODES Data](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/142) | Sum, grouped on the server | `Year <= 2021` |

#### Transient Occupancy Tax

Page `/programs/9924`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Transient occupancy tax collected | LTinfo_Climate_Resilience_Dashboard (MapServer) | [137: Transient Occupancy Tax Revenue](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/137) | Sum, grouped on the server | `Duration = 'FY'` |

#### Visitation and Lodging

Page `/programs/9933`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Room nights rented each year, by jurisdiction | Transportation_Planning (MapServer) | [13: Occupancy Rates](https://maps.trpa.org/server/rest/services/Transportation_Planning/MapServer/13) | Sum, grouped on the server | `RoomsRented IS NOT NULL` |
| Chart | Room nights rented each year, by lodging type | Transportation_Planning (MapServer) | [13: Occupancy Rates](https://maps.trpa.org/server/rest/services/Transportation_Planning/MapServer/13) | Sum, grouped on the server | `RoomsRented IS NOT NULL` |
| Chart | Hotel and motel occupancy by month | Transportation_Planning (MapServer) | [13: Occupancy Rates](https://maps.trpa.org/server/rest/services/Transportation_Planning/MapServer/13) | Average, grouped on the server | `MonthNum IS NOT NULL AND OccupancyRate IS NOT NULL AND Category <> 'VHR'` |
| Chart | Sand Harbor visitors by season | Demographics (MapServer) | [33: Visitation Numbers](https://maps.trpa.org/server/rest/services/Demographics/MapServer/33) | Sum, grouped on the server |  |
| Chart | Sand Harbor visitors by month | Demographics (MapServer) | [33: Visitation Numbers](https://maps.trpa.org/server/rest/services/Demographics/MapServer/33) | Average, grouped on the server |  |

### Fire Dynamics

#### Fire Dynamics

Page `/programs/9797`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Most likely fire severity by management zone | Fire (MapServer) | [3: Fire Severity Probability by Management Zone](https://maps.trpa.org/server/rest/services/Fire/MapServer/3) | Sum, grouped on the server | `ManagementZone <> ''` |
| Chart | WUI Defense Zone by most likely fire severity | Fire (MapServer) | [3: Fire Severity Probability by Management Zone](https://maps.trpa.org/server/rest/services/Fire/MapServer/3) | Sum, grouped on the server | `ManagementZone = 'WUI Defense Zone'` |
| Chart | Most likely high severity fire by management zone | Fire (MapServer) | [3: Fire Severity Probability by Management Zone](https://maps.trpa.org/server/rest/services/Fire/MapServer/3) | Sum, grouped on the server | `MostLikelyFireSeverity = 'High Severity' AND ManagementZone <> ''` |
| Chart | Acres burned in the Basin by year | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | `data/fire-history/area-burned-by-year.json` | File |  |
| Chart | Largest fires in the Basin | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | `data/fire-history/largest-fires.json` | File |  |
| Map | Forest management zones | Datadownloader_PlanningandJurisdictions (MapServer) | [26: Forest Managment Zones](https://maps.trpa.org/server/rest/services/Datadownloader_PlanningandJurisdictions/MapServer/26) | Rows |  |
| Map | Fire perimeters in the Basin | [CAL FIRE California Historic Fire Perimeters, clipped to the TRPA boundary](https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0) | `data/fire-history/fire-perimeters.geojson` | File |  |

### Fisheries

#### Fish Habitat Mapping

Page `/programs/27`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Lake Tahoe fish habitat by type | LTInfo_Monitoring (MapServer) | [104: Fish Habitat - Lake Tahoe](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/104) | Sum, grouped on the server |  |
| Chart | Lakebed substrate | LTInfo_Monitoring (MapServer) | [104: Fish Habitat - Lake Tahoe](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/104) | Sum, grouped on the server |  |

#### Stream Habitat Condition

Page `/programs/63`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Average condition score at trend sites | LTInfo_Monitoring (MapServer) | [84: Stream CSCI Score Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/84) | Rows |  |
| Chart | Streams by condition class | LTInfo_Monitoring (MapServer) | [83: Stream CSCI Condition Class](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/83) | Rows |  |
| Chart | Average stream condition score | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Average, grouped on the server |  |
| Chart | Sites sampled each year | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Count, grouped on the server |  |
| Chart | Condition score by site | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Rows | `STATION_TYPE IN ('Trend', 'Trend Panel A', 'Trend Panel B', 'Reference')` |
| Chart | Stream miles by rating | LTInfo_Monitoring (MapServer) | [32: Fish Habitat - Streams](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/32) | Sum, grouped on the server |  |
| Map | Stream habitat condition | LTInfo_Monitoring (MapServer) | [32: Fish Habitat - Streams](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/32) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [8: Stream Habitat CSCI](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/8) | Rows |  |

#### Stream Intakes Diverted to Lake Sources

Page `/programs/9622`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Site list | Monitoring intakes | Shoreline_Resources (MapServer) | [4: Water Intake](https://maps.trpa.org/server/rest/services/Shoreline_Resources/MapServer/4) | Rows |  |

### Forest Structure

#### Appropriate Forest Management Practices

Page `/programs/9684`, context template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Forest fuel treatment acres by zone | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/ForestFuelTreatment.html) | `data/threshold-evaluation/forest-fuel-treatment.json` | File |  |
| Chart | Forest fuel treatment acres | LTInfo_Monitoring (MapServer) | [90: Vegetation Fuel Treatment](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/90) | Rows | `Year IS NOT NULL` |

#### EcObject Forest Monitoring

Page `/programs/81`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Acres by vegetation type | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `TRPA_VegType <> ''` |
| Chart | Forest acres by horizontal pattern | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `TRPA_VegType IN ('Yellow Pine Forest','Red Fir Forest','Subalpine Forest')` |

#### Forest Plot Network

Page `/programs/9938`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Planned plots by forest type | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | `data/forest-plots/planned-plots.json` | File |  |
| Chart | Forest the plots represent | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | `data/forest-plots/frame-acres.json` | File |  |
| Chart | Expected margin of error for a forest type | [TRPA forest plot network design record, Oct. 19, 2026](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/docs/SAMPLE-DESIGN-2026-10-19.md) | `data/forest-plots/margin-of-error.json` | File |  |
| Chart | Sample data: plots by seral stage and canopy cover | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | `data/forest-plots/sample-seral-stage.json` | File |  |
| Chart | Sample data: plots within the stand density limits | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | `data/forest-plots/sample-stand-density.json` | File |  |
| Chart | Sample data: average trees per acre by seral stage | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | `data/forest-plots/sample-trees-per-acre.json` | File |  |
| Chart | Sample data: canopy cover measured two ways | [Sample data for layout, not measurements; calculated as the TRPA plot data schema sets out](https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md) | `data/forest-plots/sample-canopy-cover.json` | File |  |

#### Limit Size of New Forest Openings

Page `/programs/9680`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Caldor Fire vegetation burn severity | Fire (MapServer) | [5: Caldor Fire Vegetation Burn Severity](https://maps.trpa.org/server/rest/services/Fire/MapServer/5) | Sum, grouped on the server | `gridcode IN (1,2,3,4)` |
| Map | Caldor Fire high severity burn (2021) | Fire (MapServer) | [5: Caldor Fire Vegetation Burn Severity](https://maps.trpa.org/server/rest/services/Fire/MapServer/5) | Rows | `gridcode = 4` |
| Map overlay | Fire history (LTBMU, 1967 to 2016) | Fire (MapServer) | [6: Fire History](https://maps.trpa.org/server/rest/services/Fire/MapServer/6) | Rows | `UNIT_ID = 'TMU'` |

#### Native Vegetation and Land Capability

Page `/programs/9683`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Land capability district acres | Soils_and_Land_Capability (MapServer) | [6: Land Capability - NRCS 2007](https://maps.trpa.org/server/rest/services/Soils_and_Land_Capability/MapServer/6) | Sum, grouped on the server | `Land_Capab <> ' '` |
| Chart | Impervious cover by land capability district, 2019 | LTInfo_Monitoring (MapServer) | [81: Soil Conservation Impervious Overlay Analysis 2019](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/81) | Sum, grouped on the server | `Feature IS NOT NULL AND Land_Capab IS NOT NULL` |
| Chart | Coverage allowed under Bailey (1974) coefficients | LTInfo_Monitoring (MapServer) | [81: Soil Conservation Impervious Overlay Analysis 2019](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/81) | Sum, grouped on the server | `Land_Capab IS NOT NULL` |

#### Seral Stage and Canopy Cover

Page `/programs/9790`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Conifer forest acres by seral stage and canopy cover | Vegetation (FeatureServer) | [3: Composition](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/3) | Sum, grouped on the server |  |
| Chart | Seral stage by elevation zone | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_SeralStage.html) | `data/threshold-evaluation/seral-stage-by-zone.json` | File |  |
| Chart | Large trees by diameter | [TRPA Large_Trees_Reference map service, layer 0](https://maps.trpa.org/server/rest/services/Large_Trees_Reference/FeatureServer/0) | `data/large-trees/trees-by-diameter.json` | File |  |
| Chart | Undisturbed acres by vegetation community | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `Development = 'Undeveloped' AND TRPA_VegType <> ''` |
| Chart | Habitat types within each community | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `Development = 'Undeveloped' AND TRPA_VegType <> ''` |
| Chart | Yellow pine and red fir forest by successional stage | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `TRPA_VegType IN ('Yellow Pine Forest','Red Fir Forest') AND Top_Succes <> ''` |
| Chart | Jeffrey pine and red fir dominated stands outside the mature stage | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `REGIONAL_DOMINANCE_TYPE_1 IN ('JP','RF') AND Top_Succes NOT IN ('Mature','')` |
| Chart | Meadow and wetland acres | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `TRPA_VegType IN ('Meadow','Wetland')` |
| Chart | Shrub acres | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `TRPA_VegType = 'Shrub'` |
| Chart | Deciduous riparian acres | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `TRPA_VegType = 'Deciduous Riparian'` |
| Map | Late seral forest (2010) | Vegetation_Late_Seral (MapServer) | [0: Late Seral](https://maps.trpa.org/server/rest/services/Vegetation_Late_Seral/MapServer/0) | Rows |  |
| Map | Large trees per 100 acres | [TRPA Large_Trees_Reference map service, layer 0, counted in 100-acre hexagons](https://maps.trpa.org/server/rest/services/Large_Trees_Reference/FeatureServer/0) | `data/large-trees/large-tree-hexagons.geojson` | File |  |

#### Stand Composition and Age

Page `/programs/9681`, context template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Seral stage by canopy class | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_Composition.html) | `data/threshold-evaluation/stand-composition.json` | File |  |

#### Stand Density

Page `/programs/9789`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Conifer forest acres within the recommended density | Vegetation (FeatureServer) | [4: Stand Density Classified](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/4) | Sum, grouped on the server |  |

#### Stream Environment Zone Vegetation

Page `/programs/9682`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Riparian, meadow, and wetland acres by condition | LTInfo_Monitoring (MapServer) | [91: Vegetation Type Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/91) | Sum, grouped on the server | `TRPA_VegType IN ('Deciduous Riparian','Meadow','Wetland')` |
| Chart | SEZ acres restored by project year | LTInfo_Monitoring (MapServer) | [77: SEZ Restoration](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/77) | Sum, grouped on the server |  |
| Map | Riparian areas | SEZ_Viewer_Base_Data (MapServer) | [7: Riparian Area](https://maps.trpa.org/server/rest/services/SEZ_Viewer_Base_Data/MapServer/7) | Rows |  |
| Map overlay | Aspen stands (USFS) | DataDownloader_SoilsandHydro (MapServer) | [42: Aspen Stand - USFS](https://maps.trpa.org/server/rest/services/DataDownloader_SoilsandHydro/MapServer/42) | Rows |  |
| Map overlay | Meadows (UC Davis and USFS) | DataDownloader_SoilsandHydro (MapServer) | [40: Meadow - UC Davis USFS](https://maps.trpa.org/server/rest/services/DataDownloader_SoilsandHydro/MapServer/40) | Rows |  |
| Map overlay | Fens (USFS) | DataDownloader_SoilsandHydro (MapServer) | [41: Fen Meadow - USFS](https://maps.trpa.org/server/rest/services/DataDownloader_SoilsandHydro/MapServer/41) | Rows |  |

#### Subalpine Conifer

Page `/programs/83`, context template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Subalpine conifer acres by dominant tree | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `WHRTYPE = 'SCN'` |
| Chart | Subalpine conifer acres by tree size | LTInfo_Monitoring (MapServer) | [98: Vegetation EcObject 2010](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/98) | Sum, grouped on the server | `WHRTYPE = 'SCN'` |

#### Tree Mortality

Page `/programs/9795`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Acres with tree mortality by host tree | Vegetation (FeatureServer) | [2: Tree Mortality Aerial Detection Survey 2023](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/2) | Sum, grouped on the server | `WITHIN_TRPA_BNDY = 1` |
| Chart | Trees killed by agent | Vegetation (FeatureServer) | [2: Tree Mortality Aerial Detection Survey 2023](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/2) | Sum, grouped on the server | `WITHIN_TRPA_BNDY = 1` |
| Chart | Acres by share of trees affected | Vegetation (FeatureServer) | [2: Tree Mortality Aerial Detection Survey 2023](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/2) | Sum, grouped on the server | `WITHIN_TRPA_BNDY = 1 AND PCT_AFFECTED IS NOT NULL` |
| Map | Tree mortality, 2023 aerial survey | Vegetation (FeatureServer) | [2: Tree Mortality Aerial Detection Survey 2023](https://maps.trpa.org/server/rest/services/Vegetation/FeatureServer/2) | Rows | `WITHIN_TRPA_BNDY = 1` |

### Noise

#### Aircraft Noise

Page `/programs/60`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Airport single noise event exceedances | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/100) | `data/threshold-evaluation/aircraft-noise-exceedances.json` | File |  |

#### Cumulative Noise Events

Page `/programs/9`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Noise in critical wildlife habitat | LTInfo_Monitoring (MapServer) | [74: Plan Area Noise Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/74) | Rows | `Category = 'Critical Wildlife Habitat'` |
| Chart | Critical wildlife habitat noise by site | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows | `CNEL_LAND_USE = 'CRITICAL WILDLIFE HABITAT'` |
| Chart | Noise in transportation corridors | LTInfo_Monitoring (MapServer) | [11: Transportation Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/11) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows | `CNEL_LAND_USE = 'CRITICAL WILDLIFE HABITAT'` |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows | `CNEL_LAND_USE = 'CRITICAL WILDLIFE HABITAT'` |

#### Noise - Highways

Page `/programs/65`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Highway noise by year | LTInfo_Monitoring (MapServer) | [11: Transportation Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/11) | Average, grouped on the server |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [11: Transportation Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/11) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [11: Transportation Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/11) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [11: Transportation Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/11) | Rows |  |

#### Noise - Plan Areas

Page `/programs/61`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Noise by land use | LTInfo_Monitoring (MapServer) | [74: Plan Area Noise Average](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/74) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [6: Plan Area Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/6) | Rows |  |

#### Noise - Shorezone

Page `/programs/62`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Shorezone noise exceedances | LTInfo_Monitoring (MapServer) | [78: Shoreline Noise Average Exceedances Per Day](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/78) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |

#### Watercraft Noise

Page `/programs/8`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Watercraft noise exceedances by site | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [7: Shoreline Noise Monitoring](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/7) | Rows |  |

### Recreation

#### Recreation Threshold Monitoring

Page `/programs/1`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | PAOT allocations by category | LTInfo_Monitoring (MapServer) | [57: Cumulative Accounting PAOT Allocations](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/57) | Rows |  |
| Chart | PAOTs assigned each year | LTInfo_Monitoring (MapServer) | [59: Cumulative Accounting Recreation PAOT](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/59) | Rows |  |
| Site list | Monitoring recreation sites | Recreation (MapServer) | [1: Recreation Sites](https://maps.trpa.org/server/rest/services/Recreation/MapServer/1) | Rows |  |

### Scenic Resources

#### Scenic Monitoring

Page `/programs/59`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Corridor units in attainment | LTInfo_Monitoring (MapServer) | [23: Scenic Corridor Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/23) | Count, grouped on the server |  |
| Chart | Average corridor rating | LTInfo_Monitoring (MapServer) | [23: Scenic Corridor Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/23) | Average, grouped on the server |  |
| Chart | Viewpoint ratings in attainment | LTInfo_Monitoring (MapServer) | [25: Scenic Viewpoint Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/25) | Count, grouped on the server |  |
| Chart | Average viewpoint rating | LTInfo_Monitoring (MapServer) | [25: Scenic Viewpoint Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/25) | Average, grouped on the server |  |
| Chart | Corridor rating by corridor | LTInfo_Monitoring (MapServer) | [23: Scenic Corridor Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/23) | Rows |  |
| Map | Scenic corridors | LTInfo_Monitoring (MapServer) | [22: Scenic Corridor](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/22) | Rows |  |
| Sites per year | Corridor units monitored each year | LTInfo_Monitoring (MapServer) | [23: Scenic Corridor Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/23) | Rows |  |
| Map overlay | Scenic viewpoints | LTInfo_Monitoring (MapServer) | [24: Scenic Viewpoint](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/24) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [23: Scenic Corridor Ratings](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/23) | Rows |  |

### Soils

#### Land Coverage

Page `/programs/48`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Coverage against the allowance, 2023 | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/SoilConservation/Chart/Final/SoilConservation_1A.html) | `data/threshold-evaluation/land-coverage-by-district.json` | File |  |
| Chart | Impervious surface, 2019 | Impervious_Surface_2019 (MapServer) | [0: Impervious Surface 2019](https://maps.trpa.org/server/rest/services/Impervious_Surface_2019/MapServer/0) | Sum, grouped on the server |  |
| Chart | Impervious surface, 2010 | Impervious_Surface_2010 (MapServer) | [0: Impervious Surface - 2010](https://maps.trpa.org/server/rest/services/Impervious_Surface_2010/MapServer/0) | Sum, grouped on the server |  |
| Chart | Coverage change, 2010 to 2019 | Impervious_Surface_Change_2010_to_2019 (MapServer) | [0: Impervious Surface Change - 2010 to 2019](https://maps.trpa.org/server/rest/services/Impervious_Surface_Change_2010_to_2019/MapServer/0) | Sum, grouped on the server | `General_Status IN ('New Coverage','Removed Coverage','Changed Coverage Type')` |
| Chart | Land capability district acres | Soils_and_Land_Capability (MapServer) | [4: Land Capability - Bailey](https://maps.trpa.org/server/rest/services/Soils_and_Land_Capability/MapServer/4) | Sum, grouped on the server | `CAPABILITY IN ('1A','1B','1C','2','3','4','5','6','7')` |
| Chart | Coverage allowed by district | Soils_and_Land_Capability (MapServer) | [4: Land Capability - Bailey](https://maps.trpa.org/server/rest/services/Soils_and_Land_Capability/MapServer/4) | Sum, grouped on the server | `CAPABILITY IN ('1A','1B','1C','2','3','4','5','6','7')` |
| Map | Land capability (Bailey 1974) | Soils_and_Land_Capability (MapServer) | [4: Land Capability - Bailey](https://maps.trpa.org/server/rest/services/Soils_and_Land_Capability/MapServer/4) | Rows | `CAPABILITY IN ('1A','1B','1C','2','3','4','5','6','7')` |

#### SEZ Basin-wide Monitoring and Assessment Plan

Page `/programs/49`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | SEZ acres enhanced and restored | LTInfo_Monitoring (MapServer) | [76: SEZ Enhanced Restored](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/76) | Rows |  |
| Chart | SEZ assessment units by rating | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Count, grouped on the server |  |
| Chart | SEZ acres restored by project year | LTInfo_Monitoring (MapServer) | [77: SEZ Restoration](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/77) | Sum, grouped on the server |  |
| Map | SEZ assessment units | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Rows |  |
| Sites per year | Assessment units monitored each year | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Rows |  |

### Transportation

#### Bicycle and Pedestrian

Page `/programs/33`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Busiest counters | LTInfo_Monitoring (MapServer) | [1: Bike and Pedestrian Counts](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/1) | Sum, grouped on the server |  |
| Chart | Counts by month | LTInfo_Monitoring (MapServer) | [1: Bike and Pedestrian Counts](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/1) | Sum, grouped on the server |  |
| Site list | Monitoring counters | LTInfo_Monitoring (MapServer) | [5: Bike and Pedestrian Counter Location](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/5) | Rows |  |
| Sites per year | Counters monitored each year | LTInfo_Monitoring (MapServer) | [1: Bike and Pedestrian Counts](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/1) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [1: Bike and Pedestrian Counts](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/1) | Rows |  |

#### Bicycle and Pedestrian Network

Page `/programs/9937`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Miles by type of facility | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Sum, grouped on the server |  |
| Chart | Miles by the agency that maintains them | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Rows | `MAINT_JURS IS NOT NULL` |
| Chart | Miles built each year, by type | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Rows | `YR_OF_CONS LIKE '20%' OR YR_OF_CONS LIKE ' 20%'` |
| Chart | Snow removal on paths and sidewalks | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Rows | `CLASS IN ('1', 'PED') AND WNTR_MAINT IS NOT NULL` |
| Chart | Proposed miles by type of facility | DataDownloader_Transportation (MapServer) | [4: Proposed Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/4) | Sum, grouped on the server |  |
| Map | Bicycle and pedestrian facilities | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Rows |  |
| Map overlay | Proposed facilities | DataDownloader_Transportation (MapServer) | [4: Proposed Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/4) | Rows |  |
| Page filter | Type | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Adds a where clause on `CLASS` to every panel on that layer | |
| Page filter | Maintained by | DataDownloader_Transportation (MapServer) | [3: Existing Active Transportation Facilities](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/3) | Adds a where clause on `MAINT_JURS` to every panel on that layer | |

#### Congestion-Travel Time

Page `/programs/77`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Travel time by season | LTInfo_Monitoring (MapServer) | [110: Travel Times](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/110) | Rows |  |
| Map | Travel time segments | LTInfo_Monitoring (MapServer) | [109: Travel Time Segments](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/109) | Rows |  |
| Sites per year | Segments monitored each year | LTInfo_Monitoring (MapServer) | [110: Travel Times](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/110) | Rows |  |
| Map overlay | Congestion road segments | LTInfo_Monitoring (MapServer) | [18: Congestion](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/18) | Rows |  |

#### Effective Population

Page `/programs/9936`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | People in the Region on an average day | DataDownloader_Transportation (MapServer) | [27: Average Daily People](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/27) | Rows | `Daily_Persons IS NOT NULL` |
| Chart | Average day by month of the year | DataDownloader_Transportation (MapServer) | [27: Average Daily People](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/27) | Rows | `Daily_Persons IS NOT NULL` |
| Chart | Average day in July, the busiest month | DataDownloader_Transportation (MapServer) | [27: Average Daily People](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/27) | Rows | `Month = 'Jul'` |
| Chart | Average day in each year | DataDownloader_Transportation (MapServer) | [27: Average Daily People](https://maps.trpa.org/server/rest/services/DataDownloader_Transportation/MapServer/27) | Average, grouped on the server | `Year < 2025` |

#### Safety

Page `/programs/34`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Crashes by severity | LTInfo_Monitoring (MapServer) | [108: Crashes](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/108) | Count, grouped on the server |  |

#### Traffic Volumes

Page `/programs/64`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Winter traffic volume | LTInfo_Monitoring (MapServer) | [97: Winter Traffic Volume](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/97) | Rows |  |
| Chart | Vehicles counted each day | Transportation_SMART (FeatureServer) | [5: Daily Vehicle Counts](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/5) | Rows |  |
| Chart | Vehicles by time of day | Transportation_SMART (FeatureServer) | [3: Vehicle Counts](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/3) | Sum, grouped on the server |  |
| Chart | Vehicles by class | Transportation_SMART (FeatureServer) | [3: Vehicle Counts](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/3) | Sum, grouped on the server |  |
| Chart | Vehicle speeds | Transportation_SMART (FeatureServer) | [2: Speed](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/2) | Sum, grouped on the server |  |
| Chart | People walking and biking each day | Transportation_SMART (FeatureServer) | [4: VRU Counts](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/4) | Sum, grouped on the server |  |
| Chart | Safety events by type | Transportation_SMART (FeatureServer) | [1: Safety Insights](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/1) | Count, grouped on the server |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [10: Traffic Volumes](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/10) | Rows |  |
| Site list | Monitoring cameras | Transportation_SMART (FeatureServer) | [0: SMART Traffic Camera](https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer/0) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [10: Traffic Volumes](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/10) | Rows |  |
| Map overlay | Winter traffic count site | LTInfo_Monitoring (MapServer) | [105: Winter Traffic Volume Count Location](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/105) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [10: Traffic Volumes](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/10) | Rows |  |

#### Transit

Page `/programs/36`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Transit routes by provider | LTInfo_Monitoring (MapServer) | [2: Tahoe Transit Routes (Consolidated)](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/2) | Count, grouped on the server |  |
| Chart | Rides each month, by service | LTinfo_Climate_Resilience_Dashboard (MapServer) | [131: Transit Monthly Ridership by Route](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/131) | Rows | `TTD_Fixed_Route > 0` |
| Chart | Rides each year, by service | LTinfo_Climate_Resilience_Dashboard (MapServer) | [131: Transit Monthly Ridership by Route](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/131) | Rows | `MONTH NOT LIKE '%-17' AND MONTH NOT LIKE '%-23'` |
| Chart | Rides by month of the year | LTinfo_Climate_Resilience_Dashboard (MapServer) | [131: Transit Monthly Ridership by Route](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/131) | Rows | `TTD_Fixed_Route > 0` |
| Map | Transit routes | LTInfo_Monitoring (MapServer) | [2: Tahoe Transit Routes (Consolidated)](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/2) | Rows |  |

#### Travel Behavior

Page `/programs/69`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Vehicle miles traveled | LTInfo_Monitoring (MapServer) | [92: Vehicle Miles Traveled](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/92) | Rows |  |
| Chart | Mode share in TRPA travel surveys | LTinfo_Climate_Resilience_Dashboard (MapServer) | [136: Mode Share](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/136) | Rows | `Source = 'Survey'` |
| Chart | Mode share in Replica | LTinfo_Climate_Resilience_Dashboard (MapServer) | [136: Mode Share](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/136) | Rows | `Source = 'Replica'` |
| Chart | Mode share in LOCUS | LTinfo_Climate_Resilience_Dashboard (MapServer) | [136: Mode Share](https://maps.trpa.org/server/rest/services/LTinfo_Climate_Resilience_Dashboard/MapServer/136) | Rows | `Source = 'LOCUS'` |

#### Vehicle Miles Traveled

Page `/programs/47`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Vehicle miles traveled | LTInfo_Monitoring (MapServer) | [92: Vehicle Miles Traveled](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/92) | Rows |  |

#### Winter Traffic Volume, Presidents' Weekend

Page `/programs/40`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Presidents' Weekend traffic volume | LTInfo_Monitoring (MapServer) | [97: Winter Traffic Volume](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/97) | Rows |  |
| Site list | Monitoring count sites | LTInfo_Monitoring (MapServer) | [105: Winter Traffic Volume Count Location](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/105) | Rows |  |

### Uncommon and Sensitive Plants

#### Tahoe Yellow Cress Monitoring

Page `/programs/39`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Occupied Tahoe yellow cress sites | LTInfo_Monitoring (MapServer) | [86: Tahoe Yellowcress Occupied Sites by Year](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/86) | Rows |  |
| Chart | Lake level during surveys | LTInfo_Monitoring (MapServer) | [86: Tahoe Yellowcress Occupied Sites by Year](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/86) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [9: Tahoe Yellowcress](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/9) | Rows | `STATUS = 'Surveyed'` |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [9: Tahoe Yellowcress](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/9) | Rows | `STATUS = 'Surveyed'` |
| Map overlay | Lake level in 2024 | LTInfo_Monitoring (MapServer) | [117: Yellow Cress Lake Levels](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/117) | Rows | `Year = 2024` |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [9: Tahoe Yellowcress](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/9) | Rows |  |

#### Uncommon and Sensitive Plants

Page `/programs/54`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Tahoe draba subpopulations over time | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_TahoeDraba.html) | `data/threshold-evaluation/tahoe-draba-subpopulations.json` | File |  |
| Chart | Cup Lake draba subpopulations over time | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_CupDraba.html) | `data/threshold-evaluation/cup-lake-draba-subpopulations.json` | File |  |
| Chart | Long-petaled lewisia subpopulations over time | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/Vegetation/Chart/Final/Vegetation_Lewisia.html) | `data/threshold-evaluation/long-petaled-lewisia-subpopulations.json` | File |  |
| Chart | Subpopulation sites by population | Vegetation (MapServer) | [1: USFS - Sensitive Plants](https://maps.trpa.org/server/rest/services/Vegetation/MapServer/1) | Count, grouped on the server | `USDA_Code IN ('DRASA2', 'DRASM', 'ARRID', 'LELO2')` |
| Chart | Plants by population | Vegetation (MapServer) | [1: USFS - Sensitive Plants](https://maps.trpa.org/server/rest/services/Vegetation/MapServer/1) | Sum, grouped on the server | `USDA_Code IN ('DRASA2', 'DRASM', 'ARRID', 'LELO2')` |
| Chart | Species richness on the Freel Peak summits | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/97) | `data/threshold-evaluation/freel-peak-species-richness.json` | File |  |
| Chart | Deepwater plants by depth | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/94) | `data/threshold-evaluation/deep-water-plants.json` | File |  |
| Chart | Overall condition score | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Average, grouped on the server | `(Assessment_Unit_Name IN ('Grass Lake meadow') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Hell Hole meadows - 1', 'Hell Hole Meadows - 2') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Osgood Swamp') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Pope marsh meadow') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Taylor Creek marsh') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('UTR marsh - Trout Creek side', 'UTR Marsh - UTR side') AND SEZ_Type LIKE '%Meadow%')` |
| Chart | Vegetation indicator scores | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Rows | `(Assessment_Unit_Name IN ('Grass Lake meadow') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Hell Hole meadows - 1', 'Hell Hole Meadows - 2') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Osgood Swamp') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Pope marsh meadow') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('Taylor Creek marsh') AND SEZ_Type LIKE '%Meadow%') OR (Assessment_Unit_Name IN ('UTR marsh - Trout Creek side', 'UTR Marsh - UTR side') AND SEZ_Type LIKE '%Meadow%')` |
| Chart | Grass Lake moss cover classes | [Threshold Dashboard chart (image)](https://thresholds.laketahoeinfo.org/ThresholdIndicator/Detail/95) | `data/threshold-evaluation/grass-lake-fen-cover.json` | File |  |
| Map | Rare plant subpopulations | Vegetation (MapServer) | [1: USFS - Sensitive Plants](https://maps.trpa.org/server/rest/services/Vegetation/MapServer/1) | Rows | `USDA_Code IN ('DRASA2', 'DRASM', 'ARRID', 'LELO2')` |
| Map | Fen, marsh, and swamp assessment units | LTInfo_Monitoring (MapServer) | [106: SEZ Assessment Unit](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/106) | Rows | `(Assessment_Unit_Name IN ('Grass Lake meadow')) OR (Assessment_Unit_Name IN ('Hell Hole meadows - 1', 'Hell Hole Meadows - 2')) OR (Assessment_Unit_Name IN ('Osgood Swamp')) OR (Assessment_Unit_Name IN ('Pope marsh meadow')) OR (Assessment_Unit_Name IN ('Taylor Creek marsh')) OR (Assessment_Unit_Name IN ('UTR marsh - Trout Creek side', 'UTR Marsh - UTR side'))` |
| Map overlay | USFS fen mapping | DataDownloader_SoilsandHydro (MapServer) | [41: Fen Meadow - USFS](https://maps.trpa.org/server/rest/services/DataDownloader_SoilsandHydro/MapServer/41) | Rows | `(LOCATION_N = 'Grass Lake') OR (LOCATION_N LIKE '%Hell Hole%') OR (LOCATION_N = 'Osgood Swamp')` |
| Map overlay | Aquatic vegetation survey zones | LTInfo_Monitoring (MapServer) | [42: Aquatic Vegetation Survey Zone](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/42) | Rows | `(Location_1 = 'Pope Marsh') OR (Location_1 = 'Taylor Creek Marsh') OR (Location_1 LIKE 'Upper Truckee Marsh%')` |

### Water Quality

#### Fine Sediment Load Reduction

Page `/programs/9779`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Fine sediment load reduction achieved | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Fine_Sediment_Load_Reduction.html) | `data/threshold-evaluation/fine-sediment-load-reduction.json` | File |  |

#### LTIMP

Page `/programs/15`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Suspended sediment | LTInfo_Monitoring (MapServer) | [85: Suspended Sediment Concentration](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/85) | Rows |  |
| Chart | Total phosphorus | LTInfo_Monitoring (MapServer) | [88: Total Phosphorous Concentration](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/88) | Rows |  |
| Chart | Total nitrogen | LTInfo_Monitoring (MapServer) | [87: Total Nitrogen Concentration](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/87) | Rows |  |
| Chart | Total phosphorus samples | LTInfo_Monitoring (MapServer) | [100: Total Phosphorous Concentration Daily Stats](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/100) | Rows |  |
| Chart | Total nitrogen samples | LTInfo_Monitoring (MapServer) | [101: Total Nitrogen Concentration Daily Stats](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/101) | Rows |  |
| Site list | Monitoring stations | LTInfo_Monitoring (MapServer) | [33: LTIMP Monitoring Sites](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/33) | Rows |  |
| Sites per year | Stations monitored each year | LTInfo_Monitoring (MapServer) | [99: Suspended Sediment Concentration Daily Stats](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/99) | Rows |  |
| Site profile | Site profile record | LTInfo_Monitoring (MapServer) | [100: Total Phosphorous Concentration Daily Stats](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/100) | Rows |  |

#### Nearshore Human Health, E. coli Monitoring

Page `/programs/76`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Site list | Monitoring beachs | California_NSHH_beaches_v3 (FeatureServer) | [0: California_NSHH_beaches_v3](https://services.arcgis.com/Wvy1i2QPQwOxNumH/arcgis/rest/services/California_NSHH_beaches_v3/FeatureServer/0) | Rows | `Latitude IS NOT NULL` |
| Site list | Monitoring beachs | NEVADA_NSHH_beach_data (FeatureServer) | [0: NEVADA_NSHH_beach_data](https://services.arcgis.com/Wvy1i2QPQwOxNumH/arcgis/rest/services/NEVADA_NSHH_beach_data/FeatureServer/0) | Rows | `Latitude IS NOT NULL` |

#### Nearshore Turbidity Monitoring

Page `/programs/12`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Nearshore turbidity by location | LTInfo_Monitoring (MapServer) | [111: Nearshore Nephelometric Turbidity Units (NTU)](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/111) | Rows, wide year columns turned into rows |  |
| Chart | Turbidity at one location | LTInfo_Monitoring (MapServer) | [111: Nearshore Nephelometric Turbidity Units (NTU)](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/111) | Rows, wide year columns turned into rows |  |

#### Nitrogen Load Reduction

Page `/programs/9778`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Nitrogen load reduction achieved | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Nitrogen_Load_Reduction.html) | `data/threshold-evaluation/nitrogen-load-reduction.json` | File |  |

#### Pelagic Water Clarity

Page `/programs/66`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Lake clarity | LTInfo_Monitoring (MapServer) | [14: Secchi Depth Yearly Summary](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/14) | Rows |  |
| Chart | Primary productivity | LTInfo_Monitoring (MapServer) | [75: Primary Productivity](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/75) | Rows |  |
| Chart | Mid-lake dissolved nitrogen | LTInfo_Monitoring (MapServer) | [71: Mid Lake Dissolved Nitrogen](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/71) | Rows |  |
| Chart | Secchi depth readings | LTInfo_Monitoring (MapServer) | [13: Secchi Depth All Values](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/13) | Rows |  |
| Chart | Vertical extinction coefficient | LTInfo_Monitoring (MapServer) | [89: VEC Historical](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/89) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [12: Water Clarity Monitoring Location](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/12) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [12: Water Clarity Monitoring Location](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/12) | Rows |  |

#### Periphyton

Page `/programs/13`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Periphyton at routine sites | LTInfo_Monitoring (MapServer) | [21: Periphyton Routine Site Values](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/21) | Rows |  |
| Site list | Monitoring sites | LTInfo_Monitoring (MapServer) | [102: All Periphyton Monitoring Sites](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/102) | Rows |  |
| Sites per year | Sites monitored each year | LTInfo_Monitoring (MapServer) | [21: Periphyton Routine Site Values](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/21) | Rows |  |

#### Phosphorus Load Reduction

Page `/programs/9777`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Phosphorus load reduction achieved | [2023 Threshold Evaluation](https://trpa-agency.github.io/ThresholdEvaluation/2023/WaterQuality/Chart/Final/Phosphorous_Load_Reduction.html) | `data/threshold-evaluation/phosphorus-load-reduction.json` | File |  |

#### Phytoplankton Primary Productivity

Page `/programs/10`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Phytoplankton primary productivity | LTInfo_Monitoring (MapServer) | [75: Primary Productivity](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/75) | Rows |  |

### Wildlife

#### Bald Eagle Population

Page `/programs/4`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Active bald eagle nests | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Bald Eagle - nesting'` |
| Chart | Wintering bald eagles | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Bald Eagle - winter'` |
| Map | Bald eagle nest buffers | Wildlife_Activity (MapServer) | [0: Bald Eagle - Nest Buffer](https://maps.trpa.org/server/rest/services/Wildlife_Activity/MapServer/0) | Rows |  |
| Map | Bald eagle winter habitat | Wildlife_Habitat (MapServer) | [1: Bald Eagle - Winter Habitat](https://maps.trpa.org/server/rest/services/Wildlife_Habitat/MapServer/1) | Rows |  |

#### Deer Disturbance-Free Zone

Page `/programs/9765`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Fawning habitat by vegetation type | LTInfo_Monitoring (MapServer) | [45: Deer Fawning Habitat](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/45) | Sum, grouped on the server |  |
| Map | Deer fawning habitat | LTInfo_Monitoring (MapServer) | [45: Deer Fawning Habitat](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/45) | Rows |  |

#### Golden Eagle

Page `/programs/5`, map template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Map | Golden eagle nest buffers | Wildlife_Activity (MapServer) | [1: Golden Eagle - Nest Buffer](https://maps.trpa.org/server/rest/services/Wildlife_Activity/MapServer/1) | Rows |  |

#### Northern Goshawk

Page `/programs/29`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Reproductively active goshawk territories | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Northern Goshawk'` |
| Map | Goshawk threshold zones | Wildlife_Habitat (MapServer) | [0: Goshawk - Threshold Zone](https://maps.trpa.org/server/rest/services/Wildlife_Habitat/MapServer/0) | Rows |  |

#### Osprey

Page `/programs/2`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Active osprey nests | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Osprey'` |
| Map | Osprey nest buffers | Wildlife_Activity (MapServer) | [3: Osprey - Nest Buffer](https://maps.trpa.org/server/rest/services/Wildlife_Activity/MapServer/3) | Rows |  |

#### Peregrine Falcon

Page `/programs/6`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Active peregrine falcon nests | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Peregrine Falcon'` |
| Map | Peregrine falcon nest buffers | Wildlife_Activity (MapServer) | [2: Perigrine Falcon - Nest Buffer](https://maps.trpa.org/server/rest/services/Wildlife_Activity/MapServer/2) | Rows |  |

#### Riparian Habitat

Page `/programs/9756`, context template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Map | Riparian areas | SEZ_Viewer_Base_Data (MapServer) | [7: Riparian Area](https://maps.trpa.org/server/rest/services/SEZ_Viewer_Base_Data/MapServer/7) | Rows |  |

#### Waterfowl

Page `/programs/7`, charts template.

| Shows as | Title | Source | Layer or file | How it is read | Filter |
|---|---|---|---|---|---|
| Chart | Average human activity rating | LTInfo_Monitoring (MapServer) | [96: Wildlife](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/96) | Rows | `Wildlife_Species = 'Waterfowl'` |
| Chart | Human activity rating by site | LTInfo_Monitoring (MapServer) | [94: Waterfowl](https://maps.trpa.org/server/rest/services/LTInfo_Monitoring/MapServer/94) | Rows, wide year columns turned into rows |  |
| Map | Waterfowl habitat | Wildlife_Habitat (MapServer) | [2: Waterfowl - Habitat](https://maps.trpa.org/server/rest/services/Wildlife_Habitat/MapServer/2) | Rows |  |

<!-- /generated:programs -->

## Programs with no chart, map, or list

<!-- generated:without -->

These eight pages show program text, partners, and photos only:

- AIS Fish Ecological Impact Study (Aquatic Invasive Species)
- Eyes on the Lake and Early Detection (Aquatic Invasive Species)
- Forest Treatments (Fire Dynamics)
- Instream Flow (Fisheries)
- Lahontan Cutthroat Trout Recovery (Fisheries)
- East Shore Parking Counts (Transportation)
- Harmful Algae Bloom (HAB) Monitoring (Water Quality)
- Regional Stormwater Monitoring (Water Quality)

<!-- /generated:without -->
