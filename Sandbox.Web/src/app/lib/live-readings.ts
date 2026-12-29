/*
 * live-readings.ts: recent readings from an outside service, added to the end of a chart whose
 * history comes from a file (Measure.live).
 *
 * The file holds the long record and is what the chart falls back to: when the service does not
 * answer, the chart shows the file alone and the failure is logged, so a page never breaks
 * because someone else's server is down. One kind so far:
 *
 *   usgs-daily   U.S. Geological Survey daily values, from the Water Data APIs
 *                (api.waterdata.usgs.gov, the "daily" collection). The older
 *                waterservices.usgs.gov is shut down on Feb. 22, 2027; do not build on it.
 */
import type { Attributes } from './map-service';

/** Set under `live` on a measure that reads a json or csv file. */
export interface MeasureLive {
  kind: 'usgs-daily';
  /** The monitoring location, as the service names it: "USGS-10337000". */
  site: string;
  /** The parameter code: "00065" is gage height in feet. */
  parameter: string;
  /** The statistic code of the daily value: "32400" is the observation at 24:00, "00003" the daily mean. */
  statistic?: string;
  /** The y field of the measure that the readings fill. */
  field: string;
  /** Added to every reading. A gauge reports height above its datum: 6220 makes Tahoe City's an elevation. */
  add?: number;
  /**
   * "week" when the file holds weekly means: each new row is the mean of the seven days ending
   * on its date, on the file's own run of dates. The week in progress gets a row dated its latest
   * reading. Omit for a file of daily values: one row per reading.
   */
  every?: 'week';
  /** Fields copied to each new row from the file's last row (a threshold stored as a column, say). */
  carry?: string[];
  /** Decimal places kept. Default 2. */
  decimals?: number;
}

/** One reading: an ISO date (YYYY-MM-DD) and its value. */
export interface DailyReading {
  date: string;
  value: number;
}

const USGS_DAILY = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items';
const PAGE_SIZE = 10000;
/** A record longer than this many pages is cut off: a chart's recent tail is far shorter. */
const MAX_PAGES = 5;
const TIMEOUT_MS = 15000;

const isoDate = (value: unknown): string | null => {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? ''));
  return match ? match[1] : null;
};

/** The date `days` after an ISO date. */
export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

interface UsgsPage {
  features?: { properties?: { time?: string; value?: string | number | null } }[];
  links?: { rel?: string; href?: string }[];
}

/** USGS daily values on or after `from`, oldest first. The service returns them in no fixed order. */
export async function queryUsgsDaily(live: MeasureLive, from: string): Promise<DailyReading[]> {
  const params = new URLSearchParams({
    f: 'json',
    monitoring_location_id: live.site,
    parameter_code: live.parameter,
    time: `${from}/..`,
    limit: String(PAGE_SIZE),
    properties: 'time,value',
    skipGeometry: 'true',
  });
  if (live.statistic) params.set('statistic_id', live.statistic);
  const byDate = new Map<string, number>();
  let url: string | undefined = `${USGS_DAILY}?${params.toString()}`;
  for (let page = 0; url && page < MAX_PAGES; page += 1) {
    const response: Response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`USGS daily values returned ${response.status}`);
    const body = (await response.json()) as UsgsPage;
    for (const feature of body.features ?? []) {
      const date = isoDate(feature.properties?.time);
      const raw = feature.properties?.value;
      const value = raw == null || raw === '' ? NaN : Number(raw);
      if (date && Number.isFinite(value)) byDate.set(date, value);
    }
    const next: string | undefined = (body.links ?? []).find((link) => link.rel === 'next')?.href;
    // Only a next page on the same service is followed.
    url = next && next.startsWith(USGS_DAILY) ? next : undefined;
  }
  return [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The file's rows with the readings after its last date added. `x` is the measure's date field.
 * Readings on or before the file's last date are left out: the file is the record for its span.
 */
export function appendReadings(live: MeasureLive, x: string, rows: Attributes[], readings: DailyReading[]): Attributes[] {
  const dates = rows.map((row) => isoDate(row[x])).filter((date): date is string => !!date);
  if (!dates.length) return rows;
  const last = dates.reduce((a, b) => (a > b ? a : b));
  const fresh = readings.filter((reading) => reading.date > last);
  if (!fresh.length) return rows;

  const lastRow = rows.find((row) => isoDate(row[x]) === last) ?? {};
  const carried: Attributes = {};
  for (const field of live.carry ?? []) carried[field] = lastRow[field];
  const places = live.decimals ?? 2;
  const shaped = (value: number): number => Number((value + (live.add ?? 0)).toFixed(places));
  const row = (date: string, value: number): Attributes => ({ ...carried, [x]: date, [live.field]: shaped(value) });

  if (live.every !== 'week') return [...rows, ...fresh.map((reading) => row(reading.date, reading.value))];

  const latest = fresh[fresh.length - 1].date;
  const added: Attributes[] = [];
  for (let end = addDays(last, 7); ; end = addDays(end, 7)) {
    const start = addDays(end, -6);
    const week = fresh.filter((reading) => reading.date >= start && reading.date <= end);
    if (week.length) {
      const mean = week.reduce((sum, reading) => sum + reading.value, 0) / week.length;
      // The week in progress is dated its latest reading, so the chart never shows a date ahead of the data.
      added.push(row(end > latest ? latest : end, mean));
    }
    if (end >= latest) break;
  }
  return [...rows, ...added];
}

/** The file's rows plus the live readings after them. Throws when the service does not answer. */
export async function withLiveReadings(live: MeasureLive, x: string, rows: Attributes[]): Promise<Attributes[]> {
  const dates = rows.map((row) => isoDate(row[x])).filter((date): date is string => !!date);
  if (!dates.length) return rows;
  const last = dates.reduce((a, b) => (a > b ? a : b));
  return appendReadings(live, x, rows, await queryUsgsDaily(live, addDays(last, 1)));
}
