# LT Info Angular sandbox

A practice copy of how ESA's apps are put together, small enough to read in one sitting. Use it to rehearse the edit, test, deploy, branch, and commit loop before working in ESA's repo. Nothing here is production code.

## What is in the box

| Folder | What it is |
|---|---|
| `Sandbox.Web` | Angular 21 app styled with Ecology, plus its browser tests in `e2e/` |
| `Sandbox.API` | .NET 10 API, the same JSON shape as the real LT Info API |
| `Sandbox.Database` | table scripts and seed data (84 real programs and indicators, 61 partners) |
| `Sandbox.Tests` | the container that runs the tests |
| `Build` | PowerShell scripts: database, one-time SQL Server setup, deploy |
| `docker-compose` | the files that start the containers |

The database is the **SQL Server installed on this machine** (database `LTInfoSandbox`), not a container. Angular and the API run in containers and reach it as `host.docker.internal`. This is the arrangement ESA's repos use, and the folder names copy their public apps (`esassoc/wadnrforesthealth`, `esassoc/neptune`).

## One-time setup on a new machine

1. Install Docker Desktop and SQL Server 2025 Developer (default instance, Windows login).
2. `copy docker-compose\.env.template docker-compose\.env` and choose a `SQL_PASSWORD`.
3. `powershell -File Build\Enable-SqlServerForDocker.ps1` turns on TCP/IP and mixed-mode login so containers can connect. It asks for administrator approval. ESA's setup needs the same two settings.

## Deploy and test, one command

```powershell
powershell -File Build\Deploy.ps1
```

It builds the database, builds the release images, starts the site, waits until it is healthy, and runs the 340 automated tests against it. About six minutes. The site is then at http://localhost:8080 and stays up, restarting with Docker.

The deploy puts the seed rows back first so the tests start from known data. Add `-KeepData` to leave your rows alone and skip the tests.

## Page templates

Every program page uses one of three layouts, stored per program in the database (`Template`):

| Layout | Leads with | Example |
|---|---|---|
| Map | a tall Leaflet map with the site list beside it | http://localhost:4200/programs/39 |
| Charts | the Vega-Lite measurement charts | http://localhost:4200/programs/67 |
| Content | the program story and photos | http://localhost:4200/programs/82 |

All three share the header and show the program's photos. The header is the name, the summary tiles, and the key photo: the tiles lead with the first measure's latest value, its standard, and a small trend line (when that measure is one record over time), then the site count and the record span. A program with no photo gives the text the full width. A breadcrumb above the header leads back to the category and the home page. Add `?template=map`, `charts`, or `context` to a program address to preview another layout; the Page layout control saves it.

The program page has a side navigation for its category: every program and indicator page in the category the page is in, with the page on screen marked, the category's own page above the list, and All topics below it (`pages/program-detail/program-nav.ts`). From 64rem wide it is a rail to the left of the page, 15rem wide, that stays in view under the nav row while the page scrolls; below that the same list folds into a button above the page that names the topic and says how many programs it has ("Air Quality: 2 programs"), and every row of the open list is at least 48 pixels tall, for a finger. It lists one category, not all 15, so it stays short (the longest has 11 pages) and the page keeps most of the width. Under the link of the page on screen it lists that page's sections and chart groups, titled On this page, so a long page can be jumped through: a section puts itself on the list with the `appOutline` directive (`shared/page-outline.ts`; the bands and the chart group headings carry it), a pick scrolls the section to the top clear of the nav row, moves focus to it, and puts its id in the address. A page of one section has no such list. Until Dec. 30, 2026 the list was only the button, beside the breadcrumb. The header then says what the program is before the page shows a chart: the first paragraph of the description sits under the name when it is a short statement (the rule is `leadParagraph` in `dashboard/templates/program-text.ts`; a first paragraph over 320 characters stays in the story below), with the links to the program's pages on the other dashboards under it. A program can list `filters` in its settings: each names a field of one layer and its options, and is shown once above the map and charts. Choosing an option adds a clause to the where of the map layer and of every measure on that layer, so one choice drives the whole page; an option can hold several spellings of one value. The rule is in `lib/page-filters.ts`, tested in `e2e/page-filters.spec.ts`. A chart card leads with its chart: Chart or Table, CSV, and the source share one line at the foot of the card. A measure's `span` can be `span-4` or `span-8` as well as `span-6` and `span-12`, so a chart of a few bars sits beside a wide one.

The charts and maps read live data from the TRPA LTInfo_Monitoring map service. What each program charts and maps is its `DashboardConfig` in the database, with the keys documented in the dashboard repo's `templates/README.md`. Two keys exist only here: `service` on a chart, map layer, sites layer, sites-per-year chart, or overlay reads that layer from another ArcGIS map service (LTInfo_Monitoring when omitted), and `csv` on a chart reads a CSV file instead of a layer, charting its rows as they are (no `where` or `stat`); `json` does the same for a JSON file of rows. `tools/extract-static-charts.py` writes the 2023 Threshold Evaluation charts (static Plotly pages and a few images) as JSON to `Sandbox.Web/public/data/threshold-evaluation/`, and `sourceHref` and `sourceLabel` credit the source under each chart. `xOrder`, `seriesOrder`, and `seriesColors` set the order of classes and fixed colors per series. `mirror` names the series a horizontal stacked chart draws to the left of zero, for a population pyramid. A map layer's `breaks` (each a `max`, `label`, and `color`) draws a numeric `colorBy` field as a choropleth, and `dotDensity` (`dotValue` and a color per count field) draws each polygon as seeded random dots, one per `dotValue`, as on the Demographics race map. A map layer's `url` draws a GeoJSON file instead of a service layer, with `sourceHref` and `sourceLabel` crediting the service it came from. `tools/build-fire-forest-data.py` writes the two that need geometry work first, to `Sandbox.Web/public/data/fire-history/` and `large-trees/`: CAL FIRE perimeters clipped to the TRPA boundary, with acres burned inside it by year, and the 84,373 large trees counted in 100-acre hexagons. It needs geopandas, so run it with the `arcgispro-py3-clone` environment.

Every page sits in the Lake Tahoe Info shell, copied from monitoring.laketahoeinfo.org on Dec. 30, 2026 (`src/app/app.html` and `app.scss`). The header is the one all seven LT Info sites share: the Monitoring Dashboard's photo, the white logo (to the LT Info home page), this site's name, a menu of the other sites, and Data Center at the top right. In ESA's app that header is one shared component (`header-nav`), so nothing about it is changed here; the dashboard's own part is the navy row under it (`area-nav` in ESA's app), and that is where this copy differs from the live site:

- **The navy row stays at the top** while the header scrolls away, and its items are the home page's sections (Topics, Sites, All Programs, and About), with the section in view marked in the accent green. The live row has About and a Monitoring Programs menu of 18 programs and does not stay.
- **There is no Monitoring Programs menu.** With 48 proposed programs it would be too long to read; the home page's topic cards and the side navigation on a program page do its job.
- **The footer is navy**, as section 18 of the design system has it, with the live footer's credits in white and light gray. The live footer is a white box with gray text at 10 to 12 px, about 2.3 to 1, which does not meet the 4.5 to 1 that WCAG AA asks of text. A first line says this copy is a practice copy and links to the live dashboard.
- **Kept from the sandbox:** the skip link, a white focus ring on every control set on the photo or the navy, and the dark gray page title (the live title is blue).

What the header and footer link to is `src/app/lib/ltinfo-shell.ts`, and the shell's colors are the `--mon-shell-*` tokens in `src/styles/_ltinfo-monitoring.scss` (navy `#0b1f41`, menu blue `#4d7096`). Left out, because the sandbox has nothing behind them or the file was not copied: Log In and Request Support, the small icon beside each site in the menu, and the TRPA logo in the footer, which is a text link. The two images are in `Sandbox.Web/public/shell/`: the header photo, saved as a 208 KB JPEG from the live site's 1.9 MB PNG, and the white logo.

Visitors see no staff controls. Add `?staff=1` to any address for staff mode (remembered in that browser; `?staff=0` turns it off): it shows the Page layout control, Program Settings, the Layout column and filter in All Programs, and the connection line above the footer. It hides controls rather than securing them; in LT Info they sit behind the admin role. The tests run in staff mode except `e2e/visitor.spec.ts`.

`Sandbox.Web/src/styles/_access.scss` re-points two of Ecology's roles for accessibility: links use grass 11 (4.9:1 on white, where the default brand green is 3.0:1), and text roles never fall below 16 px for prose and 13 px for small text on narrow screens. Both are worth raising with ESA, since the design system is theirs.

Data colors come from `Sandbox.Web/src/styles/_palettes.scss`: Phosphor palettes (Turbid sequential, Chlorophyll and Frostfire diverging, Stevens 4 and Stevens 9 qualitative, Gold-Purple bivariate, and Greens for seral stage) as `--mon-*` tokens, with Ecology's dataviz roles re-pointed to them. Configs name the tokens, for example `var(--mon-greens-3)`. Charts with four series or fewer use Stevens 4. Under the LT Info theme, `Sandbox.Web/src/styles/_ltinfo-monitoring.scss` points the same token names at the Monitoring Dashboard palettes of the TRPA design system (section 19: the qualitative set that leads with the accent green `#789440`, sequential green, diverging blue to orange and teal to brown, and gold-purple bivariate), so configs do not change. Land capability, fire severity, Caldor burn severity, and the WUI zones copy the map service's own symbology. To regenerate the seed from that repo and LT Info, run `python Sandbox.Database/Scripts/make-seed.py`, then `Build\DatabaseBuild.ps1 -Reseed`.

The categories follow the Draft Master List of Dec. 11, 2026 (Monitoring Dashboard, Proposed Program Changes by Category), not the dashboard repo's. The list has 12: Air Quality, Aquatic Invasive Species, Demographics and Socioeconomics, Fire Dynamics, Fisheries, Forest Structure, Noise, Soils, Transportation, Uncommon and Sensitive Plants (the list writes it with an ampersand), Water Quality, and Wildlife. Three more are kept that the list has no category for, until their pages are decided: Recreation and Scenic Resources, each with one page the list drops, and Climate and Lake Conditions, whose five pages wait on the list's open question about measures stored twice with the Climate Resilience Dashboard. That makes 15. `Sandbox.Database/Scripts/extra-categories.json` sets them on top of the dashboard repo's `programs.json`: `remove` drops Vegetation Preservation, Fisheries, and Wildlife as that repo fills them; `rename` gives Soil Conservation and Transportation and Sustainable Communities the list's names and the addresses `soils` and `transportation` (`add` still names the folder `programs.json` uses); and `categories` writes Forest Structure, Fire Dynamics, Fisheries, Wildlife, Uncommon and Sensitive Plants, Demographics and Socioeconomics, Climate and Lake Conditions, and Aquatic Invasive Species. A page sits under the category of the list program it is the page of or is folded into (`Sandbox.Web/public/data/master-list/program-dispositions.json`); a page the list has no row for sits where the list puts its nearest kin, so the two instream flow pages are under Fisheries, the two deer and disturbance-free zone pages under Wildlife, and the common vegetation pages under Forest Structure with seral stage and canopy cover. Category ids are LT Info's `ThresholdCategory` ids where it has the category (Fisheries 2, Soils 5, Wildlife 8, Transportation 10) and 11 and up for the rest. Until Dec. 29, 2026 the sandbox had 14 categories of its own grouping: Biodiversity held what is now Fisheries, Wildlife, Uncommon and Sensitive Plants, and six Forest Structure pages; Housing and Economy and Demographics were separate; and Winter Traffic Volume was under Air Quality, where LT Info's indicators put it. The old category addresses still work (`MOVED_CATEGORIES` in `app.routes.ts`); `/category/biodiversity` goes to the topics on the home page. The home page's five topics (`lib/home-page.ts`) group the 15 for the home page only. The demographics pages follow the Tahoe Open Data demographics page and read the TRPA Demographics map service. `drop` leaves programs out by id. Socio-Economic (68) was left out until Dec. 30, 2026 and is now the Demographics page. Their pages are the old categories' programs, the LT Info programs that cover the same threshold indicators, pages built from Threshold Dashboard records for indicators with no program (ids 9600 plus the threshold indicator id), and the four forest health standards written from the Forest Health Threshold Standards Update story maps. Forest Structure leads with three indicators (seral stage and canopy cover, which holds large trees since Dec. 30, 2026, stand density, and tree mortality), and the three fire indicators (annual burn probability, likely fire severity, and area burned) are one Fire Dynamics page. Annual burn probability is text only until Vibrant Planet's assessment is published. Climate and Lake Conditions and the housing and economy pages of Demographics and Socioeconomics read the TRPA LTinfo_Climate_Resilience_Dashboard map service, plus the Climate Resilience Dashboard charts no table publishes (lake level, the air quality index, and snow and rain shares), extracted by `tools/extract-static-charts.py`, and lake temperature, which started as one of those charts and is now added to daily (see Lake Conditions below). Aquatic Invasive Species takes its four programs from Water Quality and adds two threshold standards.

Two pages show the two ways data that is not TRPA's own, or not yet published, gets in. Traffic Volumes (Transportation) takes in the SMART cameras, which were their own page (9931) until Dec. 29, 2026: Tahoe Transportation District cameras, read by Derq's software and loaded to the Transportation_SMART feature service on maps.trpa.org by the SMART_Phase1 script in TRPA's Transportation repository. The page draws two sets of sites on one map, the state count stations (its `sitesLayer`) and the cameras (`moreSites`), each with its own group in the list and legend, its own source link, and its own site profile, and its charts sit under two headings (`heading` on a measure). The `extend` key of `extra-categories.json` is where a page that programs.json or LT Info already defines takes on more: there, the cameras, their six charts, and their description and partners are added to program 64. The cameras are seeded as mapped sites from the service's camera layer, which `make-seed.py` does for every `moreSites` entry and for any page written in `extra-categories.json` that has a `sitesLayer`. The old address `/programs/9931` goes to Traffic Volumes. Lake Conditions (9939, Climate and Lake Conditions) was made the same way on Dec. 29, 2026: it holds the lake level and lake surface temperature charts, which were two pages (9913 and 9914, whose addresses now go to it), and it frames Lake Tahoe Currents, a tool TRPA hosts on GitHub Pages from the Monitoring repo. A framed page is set under `embeds` in a program's settings (`lib/embeds.ts`), which is how LT Info's Dashboard card works; only hosts listed in `EMBED_HOSTS` are framed, and any other address is shown as a link. Its lake level chart is the one chart that reads a live outside service: the file `data/climate/lake-level.json` holds the weekly record through Jan. 5, 2025, and the `live` setting on the measure (`lib/live-readings.ts`) adds the weeks since from the U.S. Geological Survey gauge at Tahoe City (10337000), whose daily height plus the gauge datum of 6,220 feet is the lake's elevation. The datum was checked against the file: over all 901 weeks the file's level less the gauge's mean for the seven days ending on that date averages 6,220.00 feet, with a standard deviation of 0.02 and a largest difference of 0.15. When the gauge does not answer, the chart shows the file alone. It reads the Survey's Water Data APIs (`api.waterdata.usgs.gov`), not the older `waterservices.usgs.gov`, which the Survey shuts down on Feb. 22, 2027. Its temperature chart takes the other route, a file that a scheduled job adds to: `data/climate/lake-temperature.json` holds the Climate Resilience Dashboard chart's values through Jan. 12, 2025, and `python -I tools/pull-lake-temperature.py` adds the daily mean of the four mid-lake buoys since, read from the data service behind the UC Davis Tahoe Environmental Research Center's lake conditions page (`tepfsail50.execute-api.us-west-2.amazonaws.com/v1/report/nasa-tb`, water temperature at 0.5 meters). `.github/workflows/lake-temperature.yml` runs it each morning, commits the file when it has new days, and starts the Pages build. The chart is not read live for three reasons: the service is undocumented and small (16 requests at once made it time out for about ten minutes on Dec. 31, 2026, so the script asks for one buoy at a time), it keeps only the recent record (the 2024 readings the Climate Resilience Dashboard charted are no longer served), and the chart needs a seven-day average that the file carries. The script's header has the method. Two of the camera charts read the 15-minute counts table, 1.5 million rows that the service cannot total across every camera in one request, so they carry `pickQuery`: the chart asks for one camera at a time, and again when the reader picks another, with the list of cameras counted on the smaller daily table (`pickQuery.layer`). Affordable and Workforce Housing (Demographics and Socioeconomics) charts TRPA Long Range Planning's parcel inventory, a spreadsheet no service publishes: `python -I tools/extract-housing-inventory.py` reads the copy behind the Housing Progress page and writes three files to `Sandbox.Web/public/data/housing/`, printing the checks it ran on the source. Rerun it when the inventory changes.

Nearshore Human Health, E. coli Monitoring (76, Water Quality) maps the beaches from two feature services the Lahontan Water Board publishes on ArcGIS Online (account `rwqcb6`): `California_NSHH_beaches_v3` (23 beaches, its `sitesLayer`) and `NEVADA_NSHH_beach_data` (6 beaches, `moreSites`), the two layers behind the Water Board's public E. coli map. It is the first page to read a service that is not on maps.trpa.org, so each layer names its own source line with `sourceLabel`, which a sites layer can now carry. Its settings are the `76` entry under `extend` in `extra-categories.json`, with the California profile in `site-profiles.json`; it is a Map page since Dec. 30, 2026 (`template` in the entry), so the map leads and the story follows. A beach's profile shows the advisory status as its badge, then the latest and previous sample. Four things about the data are worth knowing:

- **There is no record over time.** Each row holds the latest sample and the one before it, so the page has no chart. The full record is in the spreadsheet the layers are published from, which the services do not expose.
- **The first two rows of each layer are the spreadsheet's instructions,** with no location. `where: "Latitude IS NOT NULL"` leaves them out.
- **Every value is text.** Dates, results, and geometric means are strings, a hyphen stands for no value (the profile leaves those facts out), and a beach with no recent sample carries a year in the date field. Results are in MPN per 100 mL, as the Water Board's story map says.
- **The map groups the beaches by advisory status, not by state.** Both layers name `Current_Status` as their `status` field. A layer that has a status field groups by it, and its `group` then only names the set in the source line (`layerGroup` in `lib/sites.ts`). The `colors` of the sites layer give each status its color and its place in the list and legend: Use Caution first in the warning color, No E. coli Advisory in blue, and No Recent Data in gray. A status with no color there takes a chart color.
- **"Use Caution" is the wording of the Water Board's earlier map, not a value seen in these layers.** No beach had an advisory when the page was built (25 with no advisory, four with no recent data). If the Water Board words an advisory another way it shows in a chart color, not the warning color, and the page test for 76 fails on the unknown status, which is the prompt to add it to `colors`.

Criteria Pollutants (67, Air Quality) is the Draft Master List's featured air quality program: LT Info's Air Quality program renamed, so its description, approach, eight partners, two photos, and Threshold Dashboard links come from LT Info, and its settings are written in the `add` list of `extra-categories.json`. On Dec. 30, 2026 it took in the six pollutant pages (Ozone 41, PM2.5 46, PM10 45, Carbon Monoxide 26, Nitrogen Dioxide 73, and Oxides of Nitrogen 42), whose addresses now go to it. `drop` leaves out the five of them that `programs.json` defines, and 73, which was written in `add`, was taken out of it. Its 12 charts sit under a heading for each pollutant, and it leads with nitrogen dioxide. Three things about its data are worth knowing:

- **The daily table files one statistic under several names.** Layer 17 holds a spelling for each stretch of years ("N02" and "NO2"; "PM 2.5 - 24 hr average", then "PM 2.5 - 24 hr max" for 2024, then "PM2.5 - 24 hr avg" for 2025), with no overlap. The `merge` setting on each daily chart reads the spellings of one statistic as one name, so the reader picks "24-hour average", not a spelling. The 2024 particulate values are filed as the 24-hour maximum and are left under that name, so the 24-hour average shows 2024 as No Data.
- **The daily table's unit labels are a thousand times too large for ozone and the particulates.** It labels ozone "ppm" and the particulates "mg/m3", and the values (ozone near 50, PM2.5 near 7) are parts per billion and micrograms per cubic meter, which the yearly table (layer 46) bears out. The charts name the unit the values are in. Carbon monoxide is in parts per million as labeled.
- **The yearly ozone records mix units.** Layer 46 holds ozone in parts per million for most years and parts per billion for some older ones, as its chart's subtitle says. That is in the source and is not corrected here.

Nitrogen dioxide leads because of the headline. A page's headline figure, in its header and among the home page's Headline Measures, is the latest value of its first chart, and annual average nitrogen dioxide against the California standard is the page's one chart with a single latest value: the others are split by station or sit behind a choice of statistic. It is the figure the Nitrogen Dioxide page showed on the home page. Putting another pollutant first would take the tile away. A daily nitrogen dioxide series the source names "annual mean" was on the Oxides of Nitrogen page and is not carried over.

The other pages the Draft Master List combines were combined on Dec. 30, 2026, which took the sandbox from 109 pages to 84. Thirty pages were folded into ten, Demographics was built on LT Info's Socio-Economic program (68) from three pages, and every old address goes to the page that took it in (`COMBINED_PAGES` in `app.routes.ts`).

| Page | Took in |
|---|---|
| Visibility (43) | Sub-Regional Visibility (44) |
| Lake Tahoe Aquatic Plant Monitoring Program (78) | Submerged Aquatic Vegetation (9034) |
| Fire Dynamics (9797) | Annual Burn Probability (9796) and Area Burned (9798) |
| Stream Habitat Condition (63) | the stream reach ratings page (32) |
| Seral Stage and Canopy Cover (9790) | Late Seral and Old Growth Forest (58), Large Trees (9794), Vegetation Type (17), Yellow Pine and Red Fir Abundance (21), Meadow and Wetland Vegetation (18), Shrub Abundance (20), and Deciduous Riparian Vegetation (19) |
| Travel Behavior (69) | Travel Mode Share (9935) |
| Transit (36) | Transit Ridership (9934) |
| Uncommon and Sensitive Plants (54) | Cup Lake Draba (56), Galena Creek Rockcress (57), Long-Petaled Lewisia (55), Freel Peak Cushion Plant Community (53), Deep Water Plants (22), and the six fens, marshes, and swamps (52, 51, 50, 25, 24, and 23) |
| Pelagic Water Clarity (66) | Vertical Extinction Coefficient (11) |
| Bald Eagle Population (4) | Wintering Bald Eagle (3) |
| Demographics (68) | Population (9901), Age (9902), and Race and Ethnicity (9903) |

A combined page is built the same way each time:

- **Charts** sit under a heading for each part (`heading` on a measure). A chart two pages shared is kept once: the wintering eagle chart with its threshold, and one "Streams by condition class".
- **Maps** stay whole. A page that maps more than one thing lists the others under `moreMaps` in its settings, each with its own `mapLayer` or `sitesLayer`, `overlays`, and optional `title`, and the page shows one map at a time behind a chooser, so each keeps its colors, legend, list, and year pick. The chooser is a row of buttons where the map names fit in a row and a select below 48rem, where they do not; below 64rem and on a touch screen it takes the large size. The header tiles count the first map only, and on a page of more than one map the site count says so by name ("Rare plant subpopulations map only"). The rule is in `programData` in `dashboard/templates/program-data.ts` and `SitesBlock` in `blocks.ts`.
- **Text** is in parts. A paragraph that is only two number signs, a space, and a name is a label line (`partLabel` in `program-text.ts`). The page's own text comes first, then each part as a disclosure under its name, holding the part's description and, under it, its monitoring approach, so a name is on the page once (`splitStory` in `program-text.ts`). A page of four or more parts shows them closed, with one control that opens or closes them all; a page of fewer shows them open. Part names are in sentence case and match the chart group headings where both name the same thing (Population, Age, Race and ethnicity). A paragraph two parts shared is said once.
- **Partners, photos, and links to the other dashboards** are the page's own, then each part's, with repeats left out.

In `extra-categories.json` a combined page LT Info or `programs.json` defines is an `extend` entry: `intro` opens the page before LT Info's text, `label` is the name LT Info's own text goes under, `description`, `approach`, `partners`, `images` (`[guid, caption, credit]` each), and `relatedIndicators` follow LT Info's, and `moreMaps` and `measures` are added. A page written there whole (Fire Dynamics, Seral Stage and Canopy Cover) holds everything in its entry. The intros and the part names are written here, from the pages' own text; they are not LT Info's or the list's.

Uncommon and Sensitive Plants is the largest: eleven pages on one. Its four rare plants share one map, colored by plant, and one chooser on the two population charts (`pick` on `USDA_Code`, with `merge` reading each code as the plant's name); the six fens, marshes, and swamps share the second map and two charts. The list does not feature it.

Four list programs had no page and no data, and each has a Content page that says so and charts nothing: AIS Fish Ecological Impact Study (9940), Eyes on the Lake and Early Detection (9941), Forest Treatments (9942), and East Shore Parking Counts (28, LT Info's program, with its approach text). The Proposed Programs page calls them placeholders. LT Info's text for East Shore says the counts are taken every August, while the list calls it a one-off study; that is open.

The featured pages are the programs the list marks Yes or Maybe under Featured: 34 pages, set in one place, the `featured` list of `extra-categories.json`, which overrides what `programs.json` and the entries say. Regional Stormwater (16) was featured and is not, since the list says No. Forest Treatments is featured while it is a placeholder, because the list says Maybe; so that a featured page is not a dead end, its header links to the EIP Project Tracker measure its numbers are on today (Acres of Forest Fuels Reduction Treatment). That link is the page's own: an entry can list `links`, each a `dashboard` (a key of `DASHBOARDS` in `make-seed.py`), a `label`, and a `url`, and they are written after the links found from the page's indicators. The Proposed Programs page says beside the list's count of featured programs that the sandbox features the maybes too.

Two more pages read raw monitoring records that sat on maps.trpa.org with no page. Calcium and eDNA Sampling (Aquatic Invasive Species) maps the 77 calcium sites from the Calcium_Sites service, draws the 2024 eDNA samples over them, and charts the Calcium_Survey and eDNA_Samples services. Visitation and Lodging (Demographics and Socioeconomics, beside Transient Occupancy Tax) charts the lodging reports TRPA compiles in the Occupancy Rates table of the Transportation_Planning service and the Sand Harbor visitor counts in the Demographics service.

Two sets of Transportation charts read tables published with the Climate Resilience Dashboard's that the server cannot shape for a chart; each was a page of its own until Dec. 30, 2026. The ridership charts on Transit read table 131 of the LTinfo_Climate_Resilience_Dashboard service: a row a month, a column a service, and the month as text ("Jul-17"). The mode share charts on Travel Behavior read table 136: counts from three sources (TRPA travel surveys, Replica, and LOCUS), charted apart and as shares. Five measure settings do the shaping in the browser, in `shapeRows` in `lib/measures.ts`: a date axis reads a month and a year in words as the first of that month, and `dateStep: "month"` labels it "July 2017"; `dateParts` names a date field and adds `<field>_year` and `<field>_month` to each row, to chart by year or by month of the year; `combine: "sum"` adds up the rows that share x, series, and pick, where `stat` cannot because the server cannot group by a derived year; `share: true` charts each count as its share of the total at its x and pick, and keeps the count in the table under `yName`; and `xWith` joins a second field to x, so Year and Season make "2021 Fall". `format: ".1%"` keeps a decimal for shares under one percent. `merge` names values of a field to read as one, for the spelling and case variants a hand-kept layer collects ("PLACER COUNTY" and "Placer County"); with `combine` the variants add up. On a date axis the text `xWith` joins is read as the date, so a Year column and a Month column make a month. They are tested in `e2e/measure-shape.spec.ts`, which runs in Node.

Three more pages use them. Effective Population (Transportation) reads table 27 of the DataDownloader_Transportation service, monthly averages TRPA takes from Placer.ai, with a Year column and a Month column. Bicycle and Pedestrian Network (Transportation) maps the existing facilities in layer 3 of the same service as lines colored by type, draws the proposed network (layer 4) over them, and charts miles by type, by maintaining agency, by year built, and by winter snow removal. Forest Plot Network (Forest Structure) reports a design, not measurements: no plot is installed and the site list is not final, so `python -I tools/extract-plot-network-design.py` reads the design's config.yaml from TRPA's ForestHealth repository on GitHub and writes three count files to `Sandbox.Web/public/data/forest-plots/`. It writes counts only; plot coordinates are not published until the field contract is signed. Under a second heading, Sample results, the page shows four charts of made-up numbers, so the layout of the results can be reviewed before a plot is measured: `python -I tools/make-sample-plot-results.py` draws 150 pretend plots from fixed random numbers and works out seral stage and canopy cover class, stand density against the limits, trees per acre, and crown and effective cover the way the plot data schema in the ForestHealth repository sets out, then writes four files of counts and averages by forest type. The two charts split by seral stage use the greens the Seral Stage and Canopy Cover page (9790) gives the stages, so a stage is one color on both pages; with canopy cover, the closed class takes its stage's green and the open class is one step lighter. Every one of those charts says it is sample data in its title, its subtitle, and its source line, and the monitoring approach says so too; the Pages copy is public, so keep those labels. Delete the script, the files, and the four measures when the first season's measurements are published.

A chart on a date axis or a year axis marks a hole in its record with a gray block that says No Data, and a line stops at the hole instead of running across it. A hole is measured against the record's own usual step (the median step between values), and a record needs at least five values to have one.

- **Dates:** a hole counts when it is at least four times the usual step and at least four percent of the axis: two months missing from a daily record, not a five-day outage.
- **Years:** a hole counts when it is at least twice the usual step, whatever its share of the axis: one year missing from a yearly record, or one round missing from a survey kept every five years. A census every ten years has no hole. This covers year line charts and year bar charts, including a year field set as `xType: "category"`, as long as every band is a year and the years run in order.
- **Not marked:** text categories, months of the year, ranked horizontal bars, and the small charts on a site profile, which work out a site's missing years against the years the other sites were surveyed.

A line chart shades the missing values only, half a usual step in from the value on each side, so two holes in a row leave the value between them standing clear; a block too narrow for the words is shaded without them. A bar chart has no empty axis to shade, so it gets one placeholder band for the hole, whatever the hole's length. `gaps: false` on a measure turns the marking off for that chart, for a record that is sparse by design in a way the usual step does not catch (two census years ahead of a yearly series). `gaps: true` turns it on for a linear axis that is not years. The rule and what is drawn are in `chartGaps` and `vegaLiteSpec` in `lib/vega-spec.ts`, tested in `e2e/chart-gaps.spec.ts`, which runs in Node with no browser; the test image copies `src/app/lib` for it.

Every program page lists its pages on the other LT Info dashboards (Threshold Dashboard, Climate Resilience Dashboard, Lake Clarity Tracker, and Transportation Tracker) in the header, under the name. One or two are a line of links. From three (`FOLD_LINKS_FROM` in `dashboard/templates/blocks.ts`) they fold into one row, "On other dashboards (11)", that opens to the list: 11 pages have that many, and the stack pushed the tiles and the first chart down the page. `make-seed.py` builds them from the LT Info indicators each program reports, using each indicator's dashboard flags, and stores them in the program's `RelatedLinks` column. `relatedIndicators` on an entry in `extra-categories.json`, or `related` (program id to LT Info indicator ids), adds indicators LT Info does not link the program to. The other direction, the links those dashboards should carry back to monitoring pages, is written to `Sandbox.Database/Scripts/cross-links.csv` for ESA.

Test pages for the two building blocks: http://localhost:4200/dev/charts (every chart shape) and http://localhost:4200/dev/map (sites, areas with a year pick, a layer with no list).

## Look and feel

The app uses Ecology's LT Info theme (`data-theme="ltinfo"` in `index.html`: Lexend Deca, the `#789440` accent green, a `#f7f7f7` page with white cards), with the Monitoring Dashboard chart and map colors of the TRPA design system over it (`Sandbox.Web/src/styles/_ltinfo-monitoring.scss`). Removing the attribute goes back to Ecology's default theme (DM Sans) and the Phosphor palettes. Category colors from the Threshold Dashboard are not used: containers stay neutral and one data color carries the sites. Every map opens on light gray terrain (`Sandbox.Web/src/app/dashboard/basemaps.ts`).

Touch targets are 44 pixels or more on a touch screen and on any screen narrower than the wide layout: site list rows, the rows of the side navigation, and the "On this page" lists. A map of sites on a touch screen is drawn on the canvas with 16 pixels of reach around each point (`TOUCH_TOLERANCE` in `sites-map.ts`), so a tap beside a 12 pixel point still selects it; the list beside the map is the other way to pick a site.

The Redesign Plan, the Data Model, and Proposed Programs run 12 to 19 screens, so each has an "On this page" list (`shared/page-contents.ts`): a rail beside the page from 1280 pixels wide, and below that one row under the nav row that opens to the list. Both stay in view. A page puts `[appOutline]="'Section Name'"` on each section and wraps itself with the `layout` mixin of `shared/_contents-layout.scss`; the list is the same `PageOutline` the program page's side navigation reads. `e2e/page-contents.spec.ts` checks it on all three pages.

## Site profiles

Clicking a site on a program map, or its row in the list, opens its profile in the list column: the site's record chart against the median of all sites and any standard, its facts, rank, and program-specific detail (SEZ indicators, invasive plant status by year, LTIMP samples). What each program shows is set in `Sandbox.Database/Scripts/site-profiles.json`; rerun `make-seed.py`, then `Build\DatabaseBuild.ps1 -Reseed`. A site's record and its attached photos are read from the map service its own layer is in, unless the settings name another with `service`. A second set of sites (`moreSites`) carries its own profile settings in its `profile` key, read against its own layer: the SMART cameras on Traffic Volumes use this for their status and the aerial view attached to each camera.

Scenic Monitoring shows three things no other profile does. A `yearCards` section takes the chart's place: one card per evaluation year, colored by that year's `STATUS` with the map's own colors, and a click shows the year's rating, component scores, and the evaluator's comments from the ratings table. The viewpoint photos are a carousel (`layout: "panorama"`). And `popup: true` on the photos makes the map overlay drawn from the same layer show each viewpoint's photo in its popup; a point overlay is drawn over a program layer of areas so the pointer can reach it. Photos are never loaded as stored (the panoramas run 13 to 86 MB): the card and the popup ask the map service for a scaled copy with `?w=`, and the larger view links to the full file.

## Develop

```bash
cd docker-compose
docker compose up --build          # Angular http://localhost:4200, API http://localhost:3211/health
docker compose run --rm sandbox.e2e   # the same tests, against the dev stack
docker compose down
```

- **Angular:** edit anything in `Sandbox.Web/src`. The page reloads in a few seconds.
- **API:** edit a `.cs` file in `Sandbox.API`. The API restarts itself.
- **Database:** edit the scripts, then `powershell -File Build\DatabaseBuild.ps1 -Reset`. Look at the tables in SSMS: server `localhost`, Windows Authentication.
- **Packages:** after changing `package.json` or the `.csproj`, run `docker compose build`.
- **Tests:** specs are in `Sandbox.Web/e2e`. The report is `Sandbox.Tests/results/html-report/index.html`.

The dev stack and the deployed site can run at the same time. They share the one database.

## The git loop to rehearse

```bash
git switch -c my-change      # branch
# edit, look at localhost:4200, run the tests
git add -A
git commit -m "Describe the change"
git switch main && git merge my-change
```

In ESA's repo the last step becomes `git push` and a pull request.

## Data Model page

`/data-model` (linked from About Monitoring) is a copy of the Data Model page in LT Info's Monitoring Dashboard redesign (esassoc/ltinfo, `LtInfo.Web/src/app/areas/monitoring-new/data-model`), published here so ESA and TRPA staff can read it without an LT Info login. LT Info's page is the working one; change it there first, then copy it here.

- **What it says.** The rule (every chart is an indicator in LT Info whose numbers are read live from a TRPA or partner map service), the exception (transit ridership and stormwater load reductions, which LT Info collects, are read from LT Info through named readers), the LT Info tables with the two proposed ones (IndicatorDataSource and MonitoringProgramLayer), the six ingestion paths with their acceptance criteria, the indicator register, and every planned source with Run Checks.
- **The logic** is in `lib/ltinfo-model/`: `ingest.ts`, `lineage.ts`, `bindings.ts`, and `register.ts` are LT Info's files with only their import paths changed. `ltinfo-dto.ts` holds the response shapes. The page and the diagram in `pages/data-model/` are LT Info's, with its page header, grid, and buttons swapped for the breadcrumb, plain tables with a CSV download, and Ecology buttons. `_ltinfo-tokens.scss` maps LT Info's style tokens onto Ecology's.
- **The data** is a snapshot, not the sandbox seed: `Sandbox.Web/public/data/ltinfo/` holds LT Info's `monitoring-new/programs` and `monitoring-new/data-model` responses, the planned charts and maps (`planned-sources.json`, from LT Info's assets), and the date of the copy (`snapshot.json`). Refresh it with `bash tools/snapshot-ltinfo-data-model.sh ../ltinfo` while the LT Info API runs in its devcontainer, then set `takenOn`.

## Home page

The home page is one scrolling page: the search and the three totals, Headline Measures, Programs by Topic, Monitoring Sites, All Programs, and About Monitoring. The nav row scrolls to the last four. A category address (`/category/water-quality`) is this page with that category open, and the browser tab leads with the category's name (`homeTitle` in `lib/home-page.ts`); the page heading stays Monitoring Programs, because every category is still on the page.

- **Topics:** `lib/home-page.ts` lists the five topics, the category folders in each (in the order their cards show), and the data color of each topic's sites on the map. A category no topic lists shows under Other Topics, so a new category is never hidden. The topics are a proposal for this page; the categories themselves are unchanged.
- **Headline Measures:** `HOME_HEADLINE_PROGRAMS` in the same file lists the programs, by ID. Each tile is the latest value of the program's first chart, read live, the same figure the program's own header leads with. A program whose first chart has no single latest value, or whose data does not load and has no saved figure, is left out, so pick programs whose record is current. On a phone the tiles sit two to a row, and the whole tile is the link to its program.
- **Saved headline figures:** the map services take seconds to answer, so the home tiles and a program's header open with the figure saved in `Sandbox.Web/public/data/headlines.json` and swap in the live one when it arrives. `npm run save:headlines` (in `Sandbox.Web`) writes the file: it runs the app's own headline code against the live services for every program with a headline, 26 today, and takes under a minute. Run it after a first chart's settings change and before a release. A saved figure is used only for the chart settings it was saved from, so an old file costs speed and never shows a figure worked out another way; `e2e/home.spec.ts` fails when a home tile's file entry is out of step. If the live figure cannot be loaded, a home tile keeps the saved one and says when it was saved; a program header drops it, because the chart beside it shows the error.
- **The map:** every site takes its topic's color. An open category holds the map, then a search, then the topic checkboxes beside it.

`e2e/home.spec.ts` checks the topic grouping in Node, then the page in the browser.

## Redesign Plan page

`/project-plan` (linked from About Monitoring) is the working plan for the Monitoring Dashboard redesign under ESA Work Order 004: the key decisions, status by workstream, vision, roles, the four workstreams and how they feed each other, the timeline and milestones, the meeting cadence, the action items, and the data stewards.

The page holds no wording of its own. Everything is in `lib/project-plan.ts`, so updating the plan is editing that file:

- **A status update:** add an entry at the top of a workstream's `log`, and change its `health` and `next` if they moved.
- **An action item:** change its `status` (`done`, `scheduled`, `drafted`, or `todo`) in `ACTION_GROUPS`. The Action Items Done tile counts them.
- **A milestone date:** change `date` in `MILESTONES`. The timeline marker, the workstream cards, the workflow steps, and the milestones table all follow, and the timeline moves a label to another lane if it would collide with a neighbor.
- **A steward:** add a name to the organization's `people` in the category's list in `STEWARDS`, or add an organization. An empty list reads "Steward to assign".
- **A decision:** edit `DECISIONS`. A decision has a paragraph, a list of points, or both.

Specific dates are ISO (`2027-01-14`) and the page writes them in TRPA style (Jan. 14, 2027) through `lib/plan-dates.ts`, which also places the timeline markers. A target that is not one date ("December", "This week") is typed as it should read. Keep to the TRPA writing rules when editing: no dashes between dates (write "April 1 to 20"), Oxford commas, and percent spelled out. `e2e/project-plan.spec.ts` checks the dates, the milestone order, and those wording rules in Node, then the page in the browser.

The plan names staff and carries working notes, and the Pages copy of this site is public. Read `lib/project-plan.ts` with that in mind before pushing a change to `main`.

## Proposed Programs page

`/proposed-programs` (linked from the Redesign Plan's header) is the Draft Master List for the new Monitoring Dashboard beside what the sandbox has for each program: the proposed programs under the list's categories, with the list's yes, maybe, or no for the dashboard and for featured, whether each is an LT Info program today, its build status, the sandbox page it lives on, and the pages the list folds into it; then the pages leaving the dashboard; then the sandbox pages the list has no row for.

The Programs by Category table has one filter, Build status, with the count of programs under each status and a line that says how many the choice left; a category with no program of that status is left out. The four counts at the top of the page stay the list's own.

The list is data, `Sandbox.Web/public/data/master-list/program-dispositions.json`, and the page reads it as it is, so updating the list is editing that file. It was in `Sandbox.Database/Scripts` until Dec. 29, 2026; it moved because the web app is built from `Sandbox.Web` alone.

- **A program:** an entry in `programs`, in the list's order. `page` is the sandbox page it lives on (or `null`), `absorbs` the pages still to be combined into it, `ltinfoId` the LT Info program it builds on when the sandbox has no page for it, and `placeholder` is true when its page has no data yet. Since Dec. 30, 2026 every program has a page, nothing is left to combine, and four pages are placeholders.
- **A page that leaves:** an entry in `leaving`, keyed by its id, with `action` (`remove`, or `move` with `to`).
- **A page with no row:** an entry in `notOnList`, with the `group` it is listed under and the `reason` it is open.

Page names and categories are not in the file: the page takes them from the sandbox's own programs, so a renamed or moved page shows as it is now. Names are shown in house style ("and" for the list's ampersand). The rules are in `lib/proposed-programs.ts`. `e2e/proposed-programs.spec.ts` checks that the list places every sandbox page exactly once and that every page with a list row sits under the list's category, then the page in the browser. When a page is added to or folded out of the sandbox, the file has to say where it went, or that check fails.

The file carries working notes, and like the plan it is published on the Pages copy. Read the notes with that in mind before pushing a change to `main`.

## A read-only copy on GitHub Pages

GitHub Pages serves files only, so the Pages copy has no API and no database. The app reads a JSON snapshot instead, and the two save buttons (Featured and Save layout) say the copy is read-only. Charts and maps that read TRPA map services still query them live.

1. With the stack running, take the snapshot: `node Sandbox.Web/scripts/export-static-api.mjs`. It writes one file per API route to `Sandbox.Web/static-api/`. Commit that folder; the Pages build cannot reach the database.
2. Build: `docker build --target pages-out --build-arg BASE_HREF=/<repo>/ --output dist/pages .` from `Sandbox.Web`. The base path is the repository name, because a project site lives at `https://<owner>.github.io/<repo>/`.
3. Check it: `node Sandbox.Web/scripts/serve-pages.mjs`, then open http://127.0.0.1:4340/ltinfo-angular-sandbox/. It serves files the way Pages does, with no rewrites.
4. Publish: push to a GitHub repository with Settings > Pages > Source set to GitHub Actions. `.github/workflows/pages.yml` builds and deploys on every push to `main`.

### The passphrase gate

The Pages copy is public and carries working notes, so every address of it asks for a shared passphrase first (since Dec. 31, 2026). It is the same setup as the apps in development at TRPA Tools (`assets/qa-gate.js` in `trpa-agency/tools`), in LT Info colors. The Docker app on localhost has no gate, so the tests do not meet it.

- **How it works:** `scripts/build-pages.mjs` copies `scripts/pages-gate.js` into the build as `gate.js` and loads it first in `<head>` of `index.html`, before it makes the copies for each address, so deep links and `404.html` are covered too. The script hides the page behind a sign-in card, hashes the salt plus what was typed with SHA-256, and compares it with `HASH`. A match is kept in the browser (localStorage, `ltinfo-sandbox-gate`) for 30 days.
- **The passphrase** is shared with reviewers directly and is not written in the repo. Only its hash is.
- **To change it:** from `Sandbox.Web`, run `node scripts/gate-hash.mjs "new passphrase"` and paste the output into `HASH` in `scripts/pages-gate.js`. Everyone is asked again on their next visit.
- **To lock a browser again:** `sandboxGate.lock()` in the console.
- **It is not security.** The repo is public and the files are served whether or not the card is up. It keeps a draft out of casual view and nothing more, so the note above about staff names and working notes still holds.

How it fits together: `angular.json` has a `pages` configuration that swaps `src/environments/environment.ts` for `environment.pages.ts` (which sets `staticApi`) and serves `static-api/` as `api/`. `SandboxApiService` then asks for `api/<route>.json` relative to the base path instead of `/api/<route>`. Pages has no SPA fallback, so `scripts/build-pages.mjs` writes a copy of `index.html` at every program and category address, plus `404.html` for anything else.

## How Ecology gets into Angular

Ecology cannot be installed from npm into an Angular build yet, so the sandbox shows the three ways it is used:

1. **Tokens and theme (plain CSS).** `Sandbox.Web/src/ecology/css`, loaded in `styles.scss`, with the LT Info theme switched on by `data-theme="ltinfo"` in `index.html`.
2. **Real Ecology elements (search box, select, toggle).** Pre-bundled into `src/ecology/ecology-elements.js` and used in `program-filters`. Read values from `$event.detail`, and pass lists with `[options]`.
3. **Angular versions of the rest (card, stat, badge, button, empty state).** `src/app/ecology`, rebuilt to match Ecology's markup and tokens. Writing `<esa-badge>` without one of these renders nothing.

`tools/sync-ecology.mjs` refreshes items 1 and 2 from the Ecology repo at the commit in `ecology.ref`.

## What will differ in ESA's repo

- The database is restored from a backup by their `Build\DatabaseRestore.ps1`, then updated by `Build\DatabaseBuild.ps1`, instead of being seeded from a script.
- Angular usually runs on your machine with `npm start`, not in a container.
- The API's connection string lives in a gitignored `appsecrets.json`, not in `.env`. Ask a teammate for a copy.
- There is login (Auth0), an Angular client generated from the API's contract, GeoServer, and far more code.
- Real deployment goes through Azure pipelines to their servers. `Deploy.ps1` here only stands a release build up on this machine.

## Check on the first day

- Does their Angular app already have its own Ecology components, or raw SCSS?
- Does `proxy.conf` point at `localhost`? On this machine Node needs `127.0.0.1`.
- Which branch do they want work based on, and do they want pull requests or pushes?
