// Grouped statistics from a map service, when there are more groups than the layer returns at
// once. A layer answers with its record limit of groups (2,000 on most of TRPA's) and the flag
// exceededTransferLimit; until Dec. 30, 2026 that first answer was taken as the whole record,
// and the chart of people walking and biking by camera stopped in August 2025 with 16 months
// of counts left out. These run in Node against the pure query code, on a service made here,
// so they do not depend on what a live service holds today.
import { expect, test } from '@playwright/test';

import type { Attributes, FetchLike } from '../src/app/lib/map-service';
import { queryStatistics } from '../src/app/lib/map-service';

/** A layer of `total` groups that returns `limit` at a time, as ArcGIS Server does. */
function fakeLayer(total: number, limit: number): { fetch: FetchLike; calls: URLSearchParams[] } {
  const groups: Attributes[] = Array.from({ length: total }, (_, i) => ({ Day: i, value: i * 10 }));
  const calls: URLSearchParams[] = [];
  const fetch: FetchLike = async (url) => {
    const params = new URL(url).searchParams;
    calls.push(params);
    const offset = Number(params.get('resultOffset') ?? 0);
    const count = Math.min(Number(params.get('resultRecordCount') ?? limit), limit);
    // Without an order the server may return any groups; this one returns them backwards, so
    // a caller that kept the unordered first answer would be found out.
    const source = params.has('orderByFields') ? groups : [...groups].reverse();
    const page = source.slice(offset, offset + count);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        features: page.map((attributes) => ({ attributes })),
        ...(offset + page.length < total ? { exceededTransferLimit: true } : {}),
      }),
    };
  };
  return { fetch, calls };
}

const query = { groupBy: ['Day'], statisticType: 'sum' as const, onField: 'counts' };

test.describe('Grouped statistics from a map service', () => {
  test('a result under the record limit is one request, as before', async () => {
    const layer = fakeLayer(3, 5);
    const rows = await queryStatistics(4, query, { fetch: layer.fetch, service: 'https://example.test/FeatureServer' });
    expect(rows.map((row) => row['Day'])).toEqual([2, 1, 0]);
    expect(layer.calls).toHaveLength(1);
    expect(layer.calls[0].has('resultOffset')).toBe(false);
  });

  test('a result over the record limit is read in pages, every group once and in order', async () => {
    const layer = fakeLayer(12, 5);
    const rows = await queryStatistics(4, query, { fetch: layer.fetch, service: 'https://example.test/FeatureServer' });
    expect(rows.map((row) => row['Day'])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    // The first answer, then three pages of five, five, and two, ordered by the group field.
    expect(layer.calls).toHaveLength(4);
    expect(layer.calls.slice(1).map((call) => call.get('resultOffset'))).toEqual(['0', '5', '10']);
    for (const call of layer.calls.slice(1)) {
      expect(call.get('orderByFields')).toBe('Day');
      expect(call.get('resultRecordCount')).toBe('5');
    }
  });

  test('a result of exactly the record limit ends on a page with nothing more to come', async () => {
    const layer = fakeLayer(10, 5);
    const rows = await queryStatistics(4, query, { fetch: layer.fetch, service: 'https://example.test/FeatureServer' });
    expect(rows).toHaveLength(10);
    // The second page is full, and the server does not flag it, so no third page is asked for.
    expect(layer.calls).toHaveLength(3);
  });
});
