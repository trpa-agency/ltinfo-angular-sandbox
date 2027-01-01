// The Readings section of a site profile: the latest value of each thing a station measures,
// set against its standard, from one table that holds them all (Criteria Pollutants: the yearly
// statistics of five pollutants). These run in Node against the pure code, on rows made here.
import { expect, test } from '@playwright/test';

import type { ProfileSubject, ReadingsSection } from '../src/app/lib/site-profile';
import { readings, readingsParams, readingsWhere } from '../src/app/lib/site-profile';

const section: ReadingsSection = {
  type: 'readings',
  title: 'Latest readings',
  layer: 46,
  join: { from: 'code', to: 'Site', values: { STL: 'Stateline TRPA', TC: 'Tahoe City' } },
  by: 'Indicator',
  year: 'Year',
  value: 'Value',
  standard: 'Threshold_Value',
  rows: [
    { label: 'Ozone', note: 'highest 1-hour', is: 'O3 - HIGH 1 HR', unit: 'ppb', rescale: { below: 1, by: 1000 }, jump: 'Ozone (O3)' },
    { label: 'Fine particulate matter', note: 'annual average', is: 'PM2.5 - ANNUAL AVG.', unit: 'µg/m³', decimals: 1, jump: 'PM2.5' },
    { label: 'Nitrogen dioxide', note: 'annual average', is: 'NO2 - ANNUAL AVG.', unit: 'ppb', decimals: 1, standardValue: 30 },
    { label: 'Carbon monoxide', is: 'CO - HIGH 8 HR', unit: 'ppm', decimals: 1 },
  ],
};

const subject = (code: string, name: string): ProfileSubject => ({
  kind: 'site',
  key: code,
  name,
  code,
  status: 'Active',
  color: '#000',
  span: '',
  props: {},
  unit: 'station',
  basic: [],
});

test.describe('The Readings section of a site profile', () => {
  test('asks for the station by the name the readings table knows it by', () => {
    const where = readingsWhere(section, subject('STL', 'Stateline'));
    expect(where).toBe(
      "(Site = 'Stateline TRPA') AND (Indicator IN ('O3 - HIGH 1 HR', 'PM2.5 - ANNUAL AVG.', 'NO2 - ANNUAL AVG.', 'CO - HIGH 8 HR'))",
    );
  });

  test('asks by the station\'s own value when the join lists no other', () => {
    expect(readingsWhere(section, subject('BSP', 'DL Bliss State Park'))).toContain("Site = 'BSP'");
    expect(readingsWhere(section, subject('', 'No code'))).toBeNull();
  });

  test('asks only for the fields it reads', () => {
    expect(readingsParams(section, 'x = 1')).toEqual({
      where: 'x = 1',
      outFields: 'Indicator,Year,Value,Threshold_Value',
      orderByFields: 'Year',
      returnGeometry: false,
    });
  });

  test('shows the latest year that has a value, in the order the settings list the readings', () => {
    const out = readings(section, [
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2023, Value: 4.72, Threshold_Value: '9' },
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2024, Value: 4.81, Threshold_Value: '9' },
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2025, Value: null, Threshold_Value: '9' },
      { Indicator: 'CO - HIGH 8 HR', Year: 2025, Value: 0.3, Threshold_Value: '6' },
    ]);
    expect(out.map((r) => [r.label, r.value, r.year])).toEqual([
      ['Fine particulate matter', '4.8 µg/m³', 2024],
      ['Carbon monoxide', '0.3 ppm', 2025],
    ]);
  });

  test('sets the value against the standard of its row, or the fixed one', () => {
    const out = readings(section, [
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2021, Value: 13.2, Threshold_Value: '9' },
      { Indicator: 'CO - HIGH 8 HR', Year: 2025, Value: 0.3, Threshold_Value: '6' },
      { Indicator: 'NO2 - ANNUAL AVG.', Year: 2025, Value: 1.2, Threshold_Value: null },
    ]);
    const by = Object.fromEntries(out.map((r) => [r.label, r]));
    expect(by['Fine particulate matter'].against).toBe('Above the standard of 9 µg/m³');
    expect(by['Fine particulate matter'].over).toBe(true);
    expect(by['Carbon monoxide'].against).toBe('Below the standard of 6 ppm');
    expect(by['Carbon monoxide'].over).toBe(false);
    expect(by['Nitrogen dioxide'].against).toBe('Below the standard of 30 ppb');
  });

  test('uses the most recent standard the reading carries when its latest row has none', () => {
    // The 2024 and 2025 rows of the yearly table came without the standard the earlier rows hold.
    const out = readings(section, [
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2022, Value: 6.3, Threshold_Value: '12' },
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2023, Value: 4.7, Threshold_Value: '9' },
      { Indicator: 'PM2.5 - ANNUAL AVG.', Year: 2025, Value: 4.7, Threshold_Value: null },
      { Indicator: 'CO - HIGH 8 HR', Year: 2023, Value: 0.5, Threshold_Value: '6' },
    ]);
    expect(out[0].against).toBe('Below the standard of 9 µg/m³');
  });

  test('says nothing about a standard the row does not carry', () => {
    const out = readings({ ...section, rows: [{ label: 'Carbon monoxide', is: 'CO - HIGH 8 HR', unit: 'ppm' }] }, [
      { Indicator: 'CO - HIGH 8 HR', Year: 2025, Value: 0.3, Threshold_Value: null },
    ]);
    expect(out[0].against).toBe('');
    expect(out[0].over).toBeNull();
  });

  test('reads a value and a standard kept in the larger unit as the smaller one', () => {
    // The yearly ozone record is in parts per million through 2023 and parts per billion after.
    const older = readings(section, [{ Indicator: 'O3 - HIGH 1 HR', Year: 2023, Value: 0.067, Threshold_Value: '0.08' }]);
    expect(older[0].value).toBe('67 ppb');
    expect(older[0].against).toBe('Below the standard of 80 ppb');
    const newer = readings(section, [{ Indicator: 'O3 - HIGH 1 HR', Year: 2025, Value: 88, Threshold_Value: '0.08' }]);
    expect(newer[0].value).toBe('88 ppb');
    expect(newer[0].against).toBe('Above the standard of 80 ppb');
  });

  test('carries the note and the chart group a reading jumps to', () => {
    const out = readings(section, [{ Indicator: 'O3 - HIGH 1 HR', Year: 2025, Value: 70, Threshold_Value: null }]);
    expect(out[0].note).toBe('highest 1-hour');
    expect(out[0].jump).toBe('Ozone (O3)');
    expect(readings(section, [])).toEqual([]);
  });
});
